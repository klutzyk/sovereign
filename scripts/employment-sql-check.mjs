// Run with a path to a separately installed @electric-sql/pglite package.
// The database is in memory. Auth and Cron are local stand-ins.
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
const user = (id) => `00000000-0000-0000-0000-${String(id).padStart(12, "0")}`;
let count = 0;
const key = () => `employment-check-${++count}`;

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
  const begin = (profession) => one("select public.begin_work_assignment($1,$2) as value", [profession, key()]);
  const finish = (id, plan, token = key()) => one("select public.finish_work_assignment($1,$2,$3) as value", [id, plan, token]);
  const standard = () => one("select public.work_shift($1) as value", [key()]);
  const totals = async () => {
    await db.exec("reset role");
    return one(`select jsonb_build_array((select sum(balance_cents) from public.accounts),
      (select sum(quantity) from public.inventories),
      (select sum(quantity) from public.business_product_stock)) as value`);
  };
  const boss = await one("select id as value from public.businesses where business_type='public_works'");
  for (const id of [1, 2, 3, 4, 5, 6]) {
    await db.exec("reset role");
    await db.query("insert into auth.users values ($1)", [user(id)]);
    await asUser(id);
    await assert.rejects(begin("unknown"), /unavailable/);
    await one("select public.onboard_citizen($1,$2) as value", [`WorkTester${id}`, key()]);
    if (id !== 6) await one("select public.take_job($1,$2) as value", [boss, key()]);
  }
  await asUser(6);
  await assert.rejects(begin("farm"), /unavailable/);
  await assert.rejects(db.query("select * from private.work_assignments"), /permission denied/);
  await db.exec("set role anon");
  await assert.rejects(begin("farm"), /permission denied/);
  const baseline = await totals();
  for (const [id, profession, invalid, plan, craft, pace] of [
    [1, "farm", [3, 2, 1], [1, 2, 1], 7, 2],
    [2, "wood", [0, 0, 2], [0, 1, 2], 6, 6],
    [3, "retail", [2, 2, 0], [2, 1, 1], 6, 4],
  ]) {
    await asUser(id);
    const { assignment } = await begin(profession);
    assert.equal(assignment.profession, profession);
    assert.equal((await begin(profession)).assignment.id, assignment.id);
    await asUser(4);
    await assert.rejects(finish(assignment.id, plan), /unavailable/);
    await asUser(id);
    await assert.rejects(finish(assignment.id, invalid), /limits|distinct|allowance/);
    const token = key();
    const receipt = await finish(assignment.id, plan, token);
    assert.equal(receipt.gross_cents, receipt.tax_cents + receipt.net_cents);
    assert.equal(receipt.experience_points, 10);
    assert.equal(receipt.craft, craft);
    assert.equal(receipt.pace, pace);
    const workplace = await one("select public.get_workplace() as value");
    assert.equal(workplace.paid, false);
    assert.equal(workplace.shifts_today, 1);
    assert.equal(workplace.pay_slip.net_cents, receipt.net_cents);
    assert.deepEqual(await finish(assignment.id, invalid, token), receipt);
    assert.deepEqual(await finish(assignment.id, plan), receipt);
    const second = await begin(profession);
    await finish(second.assignment.id, plan);
    assert.equal((await one("select public.get_workplace() as value")).paid, true);
    await assert.rejects(standard(), /Both paid shifts|allowance/);
  }
  await asUser(4);
  const first = await begin("wood");
  await standard();
  await finish(first.assignment.id, [0, 1, 2]);
  await assert.rejects(standard(), /Both paid shifts|allowance/);
  await asUser(5);
  const stale = await begin("farm");
  await db.exec("reset role");
  await db.query("update private.work_assignments set expires_at=now()-interval '1 second' where id=$1", [stale.assignment.id]);
  await asUser(5);
  await assert.rejects(finish(stale.assignment.id, [3, 1, 0]), /expired/);
  await db.exec("reset role");
  await db.exec(`insert into private.work_skills
    select id,'farm',30,0 from public.citizens where user_id='${user(5)}'`);
  await asUser(5);
  const advanced = await begin("farm");
  assert.equal(advanced.assignment.advanced, true);
  assert.notEqual(advanced.assignment.id, stale.assignment.id);
  assert.deepEqual(await totals(), baseline);
  await db.exec(await readFile(new URL("../supabase/tests/multiplayer_invariants.sql", import.meta.url), "utf8"));
  await db.query("update public.accounts set balance_cents=0 where owner_business_id=$1", [boss]);
  await asUser(5);
  await assert.rejects(finish(advanced.assignment.id, [1, 1, 2]), /cannot cover/);
  await one("select public.resign_job($1) as value", [key()]);
  await one("select public.take_job($1,$2) as value", [boss, key()]);
  await assert.rejects(finish(advanced.assignment.id, [1, 1, 2]), /contract changed/);
  await db.exec("reset role");
  assert.equal(await one("select count(*)::int as value from public.work_shifts"), 8);
  assert.equal(await one("select count(*)::int as value from private.work_assignments where receipt is not null"), 4);
  assert.equal(await one(`select count(*)::int as value from (
    select transaction_id from public.ledger_entries group by transaction_id having sum(amount_cents)<>0
  ) unbalanced`), 0);
  console.log("Employment SQL passed in isolated PostgreSQL for all professions, validation, ownership, replay, the two-daily/eight-weekly allowance, expiry, skill unlock, insufficient funds, stock and currency conservation.");
} finally {
  await db.close();
}
