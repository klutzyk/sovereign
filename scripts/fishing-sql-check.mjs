// Run against an isolated PGlite installation. This is migration/invariant coverage,
// not a substitute for hosted Supabase authentication, RLS or advisor verification.
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

if (!process.argv[2]) throw new Error("Supply the directory of the PGlite package");
const packagePath = resolve(process.argv[2], "dist");
const { PGlite } = await import(pathToFileURL(resolve(packagePath, "index.js")));
const { citext } = await import(pathToFileURL(resolve(packagePath, "contrib/citext.js")));
const db = new PGlite({ extensions: { citext } });
const migrations = new URL("../supabase/migrations/", import.meta.url);
const one = async (sql, params = []) => (await db.query(sql, params)).rows[0]?.value;
const user = (id) => `10000000-0000-0000-0000-${String(id).padStart(12, "0")}`;
let sequence = 0;
const key = () => `fishing-check-${++sequence}`;

try {
  await db.exec(`
    create role anon; create role authenticated; create role service_role;
    create schema extensions; grant usage on schema extensions to authenticated, anon;
    create schema auth; create table auth.users(id uuid primary key);
    create table auth.identities(provider_id text not null,user_id uuid not null,provider text not null,identity_data jsonb not null,created_at timestamptz);
    create function auth.uid() returns uuid language sql stable as
      'select nullif(current_setting(''request.jwt.claim.sub'',true),'''')::uuid';
    grant usage on schema auth to authenticated, anon;
    create schema cron; create table cron.job(jobname text);
    create function cron.schedule(text,text,text) returns bigint language sql as 'select 1::bigint';
  `);
  for (const file of (await readdir(migrations)).filter((name) => name.endsWith(".sql")).sort()) {
    const sql = await readFile(new URL(file, migrations), "utf8");
    try { await db.exec(sql.replace(/^create extension if not exists pg_cron;\s*$/m, "")); }
    catch (error) { throw new Error(`${file}: ${error.message}`); }
  }
  const asUser = async (id) => {
    await db.exec("reset role");
    await one("select set_config('request.jwt.claim.sub',$1,false) as value", [user(id)]);
    await db.exec("set role authenticated");
  };
  for (const id of [1, 2]) {
    await db.exec("reset role");
    await db.query("insert into auth.users values ($1)", [user(id)]);
    await asUser(id);
    await one("select public.onboard_citizen($1,$2) as value", [`FishTester${id}`, key()]);
  }
  await asUser(1);
  const initial = await one("select public.get_fishing_state() as value");
  assert.equal(initial.current_region, "aster_crown");
  assert.equal(initial.session, null);
  await assert.rejects(one("select public.begin_fishing($1,$2) as value", ["not_a_spot", key()]), /unavailable/);
  const begun = await one("select public.begin_fishing($1,$2) as value", ["reeds", key()]);
  assert.equal(begun.session.status, "bite");
  assert.equal(begun.session.catch, null, "hidden catch must not be revealed before reeling");
  const sessionId = begun.session.id;
  await assert.rejects(one("select public.begin_fishing($1,$2) as value", ["arch", key()]), /active fishing session/);
  await asUser(2);
  await assert.rejects(one("select public.hook_fish($1,$2) as value", [sessionId, key()]), /no longer available/);
  await assert.rejects(db.query("select * from private.fishing_sessions"), /permission denied/);
  await asUser(1);
  let state = await one("select public.hook_fish($1,$2) as value", [sessionId, key()]);
  assert.equal(state.session.status, "reeling");
  const choice = { left: "ease", steady: "hold", right: "lift" };
  while (state.session.status === "reeling") state = await one("select public.reel_fish($1,$2,$3) as value", [sessionId, choice[state.session.cue], key()]);
  assert.equal(state.session.status, "caught");
  assert.equal(typeof state.session.catch.species_id, "string");
  assert.equal(state.session.catch.new_discovery, true);
  const settleKey = key();
  const settled = await one("select public.settle_fishing($1,true,$2) as value", [sessionId, settleKey]);
  assert.equal(settled.session, null);
  assert.equal(settled.collection.length, 1);
  assert.deepEqual(await one("select public.settle_fishing($1,true,$2) as value", [sessionId, settleKey]), settled);
  await assert.rejects(one("select public.settle_fishing($1,true,$2) as value", [sessionId, key()]), /unavailable/);
  await db.exec("reset role");
  assert.equal(await one("select sum(quantity)::int as value from private.fish_inventory"), 1);
  assert.equal(await one("select count(*)::int as value from private.fishing_discoveries"), 1);
  assert.equal(await one("select count(*)::int as value from private.fishing_catches"), 1);

  await asUser(1);
  const geography = await one("select public.get_geography_state() as value");
  const destination = geography.regions.find((region) => region.code === "willowmere").id;
  await one("select public.begin_travel($1,'public_coach',$2) as value", [destination, key()]);
  await assert.rejects(one("select public.begin_fishing($1,$2) as value", ["reeds", key()]), /Arrive in a region/);

  await db.exec("reset role");
  const citizen = await one("select id as value from public.citizens where user_id=$1", [user(2)]);
  const region = await one("select current_region_id as value from public.citizen_locations where citizen_id=$1", [citizen]);
  const species = await one("select id as value from public.fishing_species where code='crown_dace'");
  await db.query("insert into private.fishing_sessions(citizen_id,region_id,spot_id,species_id,status,expires_at) values($1,$2,'reeds',$3,'bite',now()-interval '1 second')", [citizen, region, species]);
  await asUser(2);
  await assert.rejects(one("select public.hook_fish((select id from private.fishing_sessions where citizen_id=$1),$2) as value", [citizen, key()]), /permission denied|no longer available/);
  const replacement = await one("select public.begin_fishing('reeds',$1) as value", [key()]);
  assert.equal(replacement.session.status, "bite");
  await db.exec("reset role");
  assert.equal(await one("select count(*)::int as value from private.fishing_sessions where status='expired'"), 1);
  console.log("Fishing SQL passed in isolated PostgreSQL: location/travel eligibility, hidden outcome, ownership, lifecycle, cue validation, discovery, inventory creation, replay protection and expiry.");
} finally {
  await db.close();
}
