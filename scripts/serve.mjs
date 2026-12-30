import { createServer } from 'node:http'
import { readFile, stat } from 'node:fs/promises'
import { dirname, extname, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createXUserInfo } from './x-userinfo.mjs'

const project = dirname(dirname(fileURLToPath(import.meta.url)))
try { process.loadEnvFile(resolve(project, '.env.local')) }
catch (error) { if (error.code !== 'ENOENT') throw error }

const port = Number(process.env.PORT ?? 4173)
const origin = new URL(process.env.SOVEREIGN_PUBLIC_ORIGIN ?? `http://127.0.0.1:${port}`).origin
const supabaseUrl = process.env.VITE_SUPABASE_URL
const publishableKey = process.env.VITE_SUPABASE_PUBLISHABLE_KEY
const simulated = publishableKey === 'local-browser-fixture'
const xUserInfo = createXUserInfo(process.env.SOVEREIGN_X_USERINFO_SECRET)
const dist = resolve(project, 'dist')
const template = await readFile(resolve(dist, 'index.html'), 'utf8')
const types = {
  '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png',
  '.webp': 'image/webp', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.ico': 'image/x-icon',
  '.woff2': 'font/woff2', '.txt': 'text/plain',
}
let pendingReads = 0

const escape = (value) => String(value).replace(/[&<>"']/g, (character) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[character])
const meta = (attribute, name, value) => `<meta ${attribute}="${name}" content="${escape(value)}">`

const publicRpcs = {
  citizens: 'get_s1_citizen', accomplishments: 'get_s1_accomplishment',
  campaigns: 'get_s2_campaign', elections: 'get_s2_election', decisions: 'get_s2_decision',
  businesses: 'get_s3_business', competitions: 'get_s3_competition',
}
const publicRoute = new RegExp(`^/(${Object.keys(publicRpcs).join('|')})(?:/|$)`)
const publicRecord = new RegExp(`^/(${Object.keys(publicRpcs).join('|')})/([1-9][0-9]{0,18})/?$`)

function formatRecord(data, kind) {
  if (kind === 'competitions') {
    const champion = data.outcome === 'winner' ? data.standings.find(({ rank }) => rank === 1) : null
    const status = {
      empty: 'No qualifying catches.',
      uncontested: 'An uncontested result.',
      insufficient: 'The field was below the minimum for a title.',
      shared: 'Joint champions certified.',
      winner: 'Results certified.',
    }[data.outcome] ?? 'Follow the challenge and verified standings.'
    return {
      name: champion?.citizen.name ?? data.nation, title: data.name,
      detail: champion ? `Fishing champion with ${champion.score} points. ${data.participants} qualifying anglers.` : status,
      x_handle: champion?.citizen.x_handle ?? null,
    }
  }
  if (kind === 'businesses') return {
    name: data.name, title: data.region,
    detail: data.description ?? `A player-owned ${data.industry.replaceAll('_', ' ')} in ${data.region}.`,
    x_handle: null,
  }
  if (kind === 'campaigns') return {
    name: data.citizen.name, title: data.slogan ?? 'Presidential campaign',
    detail: data.manifesto, x_handle: data.citizen.x_handle,
  }
  if (kind === 'elections') return {
    name: data.nation, title: data.winner ? data.winner.name + ' elected president' : data.title,
    detail: data.status === 'closed' ? data.turnout + ' ballots cast in the certified election.' : 'Follow the presidential race in ' + data.nation + '.',
    x_handle: null,
  }
  if (kind === 'decisions') return {
    name: data.nation, title: data.title, detail: data.summary, x_handle: null,
  }
  return data
}

function shareHtml(data, kind, path) {
  const fishing = kind === 'competitions' || (kind === 'accomplishments' && Boolean(data.competition_id))
  data = formatRecord(data, kind)
  const recordTitle = kind === 'citizens' || kind === 'businesses' ? data.name : `${data.title} · ${data.name}`
  const title = `${recordTitle} | Sovereign${simulated ? ' (Simulated QA)' : ''}`
  const handle = data.x_handle ? ` (@${data.x_handle})` : ''
  const description = kind === 'citizens' ? `${data.name}${handle}, a citizen in ${data.nation ?? data.world}.` : `${data.name}${handle} · ${data.detail}`
  const canonical = `${origin}${path}`
  const tags = [
    `<link rel="canonical" href="${escape(canonical)}">`,
    meta('name', 'description', description),
    meta('property', 'og:type', 'website'), meta('property', 'og:site_name', 'Sovereign'),
    meta('property', 'og:title', title), meta('property', 'og:description', description),
    meta('property', 'og:url', canonical), meta('property', 'og:image', `${origin}/${fishing ? 'sovereign-anglers-cup.png' : 'sovereign-social.png'}`),
    meta('property', 'og:image:width', 1200), meta('property', 'og:image:height', 630),
    meta('property', 'og:image:alt', fishing ? 'Sovereign · The Anglers’ Cup' : 'Sovereign · The Public Register of Aster'),
    meta('name', 'twitter:card', 'summary_large_image'),
  ].join('\n')
  return template.replace(/<title>.*?<\/title>/, () => `<title>${escape(title)}</title>`)
    .replace(/<meta name="description"[^>]*>\s*/, '')
    .replace('</head>', () => `${tags}\n${simulated ? '<meta name="robots" content="noindex">\n' : ''}</head>`)
    .replace('<div id="root"></div>', () => `<div id="root"><noscript><h1>${escape(title)}</h1><p>${escape(description)}</p><p><a href="/?mode=multiplayer">Enter Aster</a></p></noscript></div>`)
}

async function readPublicRecord(kind, id) {
  if (!supabaseUrl || !publishableKey || pendingReads >= 24) return { status: 503 }
  const profile = kind === 'citizens'
  pendingReads++
  try {
    const endpoint = new URL(`/rest/v1/rpc/${publicRpcs[kind]}`, supabaseUrl)
    const response = await fetch(endpoint, {
      method: 'POST', headers: { apikey: publishableKey, 'Content-Type': 'application/json' },
      body: JSON.stringify(profile ? { p_citizen: id } : { p_id: id }), signal: AbortSignal.timeout(4000),
    })
    if (!response.ok) return { status: 503 }
    const record = await response.json()
    return record ? { status: 200, record } : { status: 404 }
  } catch { return { status: 503 } }
  finally { pendingReads-- }
}

createServer(async (request, response) => {
  const reply = (status, type, content, cache = 'no-store') => {
    response.writeHead(status, { 'Content-Type': type, 'Cache-Control': cache, 'X-Content-Type-Options': 'nosniff' })
    response.end(request.method === 'HEAD' ? undefined : content)
  }
  if (request.method !== 'GET' && request.method !== 'HEAD') return reply(405, 'text/plain', 'Method unavailable')
  try {
    const pathname = decodeURIComponent(new URL(request.url, origin).pathname)
    if (request.method === 'GET' && pathname.startsWith('/.well-known/sovereign-x/')) {
      const result = await xUserInfo(pathname.slice('/.well-known/sovereign-x/'.length), request.headers.authorization)
      return reply(result.status, 'application/json', JSON.stringify(result.body))
    }
    if (publicRoute.test(pathname)) {
      const route = publicRecord.exec(pathname)
      const result = route && BigInt(route[2]) <= 9223372036854775807n
        ? await readPublicRecord(route[1], route[2]) : { status: 404 }
      const html = result.record ? shareHtml(result.record, route[1], `/${route[1]}/${route[2]}`)
        : template.replace('</head>', '<meta name="robots" content="noindex">\n</head>')
      return reply(result.status, 'text/html; charset=utf-8', html)
    }
    if (pathname === '/') return reply(200, 'text/html; charset=utf-8', template)
    const file = resolve(dist, '.' + pathname)
    const mime = types[extname(file)]
    if (file.startsWith(dist + sep) && mime && (await stat(file).catch(() => null))?.isFile()) {
      const cache = pathname.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'public, max-age=3600'
      return reply(200, mime, await readFile(file), cache)
    }
    return reply(404, 'text/plain', 'Not found')
  } catch { return reply(400, 'text/plain', 'Invalid request') }
}).listen(port, process.env.SOVEREIGN_BIND_HOST ?? '127.0.0.1', () => {
  console.log(`Sovereign listening on ${origin}`)
})
