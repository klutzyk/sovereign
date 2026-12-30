import { createServer } from "node:http"
import { once } from "node:events"
import { landFish } from "./px1e2-sql-scenarios.mjs"

// Local PostgREST and Auth stand-ins for browser QA. All game RPCs still run as
// the matching authenticated role in the fresh isolated PostgreSQL cluster.
export async function serveFixture({ citizen, call, key, port, anonymous, prepareSociety, civicPhase, competitionPhase }) {
  const sessions = new Map()
  for (const [id, alias] of [[7, "angler"], [8, "buyer"], [9, "visitor"]]) {
    const client = await citizen(id)
    const user = { id: "10000000-1000-0000-0000-" + String(id).padStart(12, "0"), email: alias + "@fixture.local", user_metadata: {} }
    sessions.set(alias, { user, client })
  }
  const angler = sessions.get("angler").client
  const visitor = sessions.get("visitor").client
  for (let i = 0; i < 3; i++) {
    const landed = await landFish(angler, call, key)
    await call(angler, "settle_fishing", landed, true, key())
  }
  const inventory = (await call(angler, "get_fish_exchange")).inventory
  await call(angler, "list_fish_for_resale", inventory[0].id, 955, key())
  await call(angler, "set_fishing_collection_visibility", true, key())
  const state = await call(visitor, "get_geography_state")
  const starts = new Date(Date.now() + 7200000)
  const ends = new Date(starts.getTime() + 3600000)
  await call(visitor, "create_community_event", state.location.current_region_id, "art_exhibition", "River print exhibition", "Original regional prints on display at the riverside workshop.", starts.toISOString(), ends.toISOString(), key())
  await prepareSociety(sessions)

  const server = createServer(async (request, response) => {
    const url = new URL(request.url, "http://127.0.0.1")
    response.setHeader("Access-Control-Allow-Origin", "*")
    response.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS")
    response.setHeader("Access-Control-Allow-Headers", request.headers["access-control-request-headers"] ?? "authorization,apikey,content-type")
    response.setHeader("Content-Type", "application/json")
    const reply = (status, data) => { response.writeHead(status); response.end(JSON.stringify(data)) }
    if (request.method === "OPTIONS") return reply(204)
    try {
      const chunks = []
      for await (const chunk of request) chunks.push(chunk)
      const fields = chunks.length ? JSON.parse(Buffer.concat(chunks).toString()) : {}
      if (request.method === "POST" && url.pathname === "/fixture/civic-phase" && civicPhase) {
        return reply(200, await civicPhase(fields.phase))
      }
      if (request.method === "POST" && url.pathname === "/fixture/competition-phase" && competitionPhase) {
        return reply(200, await competitionPhase(fields.phase))
      }
      if (url.pathname === "/auth/v1/token" && url.searchParams.get("grant_type") === "password") {
        const alias = fields.email?.split("@")[0]
        const identity = sessions.get(alias)
        if (!identity || fields.email !== identity.user.email || fields.password !== "local-fixture") {
          return reply(400, { message: "Invalid development fixture credentials" })
        }
        return reply(200, { access_token: "fixture-" + alias, refresh_token: "refresh-" + alias, token_type: "bearer", expires_in: 3600, user: identity.user })
      }
      if (url.pathname === "/auth/v1/logout") return reply(200, {})
      const token = request.headers.authorization?.match(/^Bearer fixture-(\w+)$/)?.[1]
      const identity = sessions.get(token)
      const rpc = url.pathname.match(/^\/rest\/v1\/rpc\/([a-z][a-z0-9_]+)$/)?.[1]
      const caller = identity?.client ?? anonymous
      if (!rpc || (!identity && !['get_s1_citizen', 'get_s1_accomplishment', 'get_s2_campaign', 'get_s2_election', 'get_s2_decision', 'get_s3_business', 'get_s3_competition'].includes(rpc))) {
        return reply(404, { message: "Fixture endpoint unavailable" })
      }
      const fieldsList = Object.entries(fields)
      if (fieldsList.some(([name]) => !/^[a-z_]+$/.test(name))) return reply(400, { message: "Invalid RPC argument name" })
      const args = fieldsList.map(([name], index) => name + " => $" + (index + 1)).join(",")
      const values = fieldsList.map(([name, value]) => Array.isArray(value) && !["p_priorities", "p_plan"].includes(name)
        ? JSON.stringify(value) : value)
      const result = await caller.query("select public." + rpc + "(" + args + ") as value", values)
      return reply(200, result.rows[0]?.value ?? null)
    } catch (error) {
      return reply(400, { code: error.code ?? "FIXTURE", message: error.message })
    }
  })
  server.listen(port, "127.0.0.1")
  await once(server, "listening")
  console.log("Isolated browser fixture available on http://127.0.0.1:" + port)
  const stop = () => server.close()
  process.once("SIGINT", stop)
  process.once("SIGTERM", stop)
  await once(server, "close")
}
