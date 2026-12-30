import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { ArrowRight, BadgeCheck, Landmark, Newspaper, Trophy } from 'lucide-react'
import { CitizenAvatar } from '../CitizenAvatar'
import type { PreviewAvatar } from '../domain/preview'
import { multiplayerConfigured, multiplayerFixture, requireSupabase, xAuthRedirect, xLinkEnabled, xProvider } from './supabase'
import { downloadSocietyCard, readPublicRoute, shareText, xShareUrl } from './societySharing'
import { CampaignCard, civicUTC, DecisionCard, decisionStatus, electionResult, type Decision, type Election, type PublicCampaign } from './Government'
import { BusinessMark, businessPath, commerceMoney, workshopTrade } from './Commerce'
import { catchLabel, cupOutcome, cupPath, cupPeriod, CupRules, CupStandings, fishingPath,
  type CupSummary, type FishingCup, type MeasuredCatch } from './FishingCompetition'
import { useSocietyRead } from './societyRead'
import './society-discovery.css'

const categories = {
  fishing: ['Fishing', 'Species landed and identified, and certified Cup titles.'],
  records: ['Fishing records', 'Current national length records from retained catches in the selected period.'],
  career: ['Career', 'Paid-work promotions and workplace specialisations earned.'],
  commerce: ['Commerce', 'Established shop and employer milestones.'],
  collecting: ['Collections', 'Recognised sets completed through ownership.'],
  exploration: ['Exploration', 'Milestones earned through regional travel.'],
  community: ['Community service', 'Established regional carriers that delivered cargo to independent citizens across multiple routes.'],
  public_service: ['Public service', 'Verified contributions to completed public projects.'],
  politics: ['Politics', 'Certified elections and verified service in office.'],
  recognition: ['Recognition', 'Number of different categories in which a citizen earned recognition, excluding record updates.'],
} as const
type Category = keyof typeof categories
type Award = { id: string; category: Category; title: string; detail: string; earned_at: string; current_record: boolean; business_id?: string | null; competition_id?: string | null }
type NamedAward = Award & { name: string; citizen_id: string }
type Accomplishment = NamedAward & {
  world: string; x_handle: string | null; avatar?: PreviewAvatar
  competition?: CupSummary | null; score?: number | null; catch?: MeasuredCatch | null
  previous_record?: { id: string; name: string; catch: MeasuredCatch } | null
}
type Citizen = {
  id: string; name: string; world: string; nation: string; x_handle: string | null; avatar: PreviewAvatar
  citizenship_date: string; region: string | null; occupation: string | null; office: string | null
  biography: string | null; home: string | null; businesses: string[]; showcase: string[] | null
  enterprises?: { id: string; name: string }[]
  fish_collection: string[] | null; recognition: Award[] | null; records: Award[] | null
}
type PublicBusiness = {
  id: string; name: string; world: string; region: string; founded_at: string; industry: string
  brand: string | null; emblem: string; colour: string | null; description: string | null; specialisation: string | null
  vacancies: number; advertised_wage_cents: number; customer_milestone: number | null; milestones: Award[] | null
  owner: { id: string; name: string; avatar: PreviewAvatar; x_handle: string | null }
  products: { id: string; name: string; quantity: number; unit_price_cents: number }[]
  resource_offers: PublicBusiness['products']
}
type Edition = {
  headlines: { key: string; recognition_id: string | null; project_id: string | null; candidate_id?: string; election_id?: string; proposal_id?: string;
    citizen_id: string | null; name: string | null; category: Category; title: string; detail: string; published_at: string }[]
  people: { id: string; name: string; detail: string }[]
  records: NamedAward[]
  community: { id: string; title: string; starts_at: string; region: string; citizen_id: string; name: string }[]
}
type Standing = { id: string; name: string; metric: number; rank: number }
type ProfileSettings = { show_biography: boolean; show_x: boolean; show_recognition: boolean; x_handle: string | null }

export const citizenPath = (id: string | number) => `/citizens/${id}`
export const awardPath = (id: string) => `/accomplishments/${id}`
function headlinePath(story: Edition['headlines'][number]) {
  if (story.recognition_id) return awardPath(story.recognition_id)
  if (story.candidate_id) return '/campaigns/' + story.candidate_id
  if (story.election_id) return '/elections/' + story.election_id
  if (story.proposal_id) return '/decisions/' + story.proposal_id
  return story.key.startsWith('civic-') ? '/?mode=multiplayer#/town/government' : null
}
const displayDate = (date: string) => new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(date))
const eventTime = (date: string) => new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' }).format(new Date(date)) + ' UTC'
const isToday = (date: string) => new Date(date).toISOString().slice(0, 10) === new Date().toISOString().slice(0, 10)
const pageSize = 10

function PageButtons({ offset, setOffset, hasMore }: { offset: number; setOffset: (offset: number) => void; hasMore: boolean }) {
  return <nav className="s1-pagination" aria-label="Results pages">
    <button className="button button-ghost" type="button" disabled={offset === 0} onClick={() => setOffset(offset - pageSize)}>Previous</button>
    <span>Page {offset / pageSize + 1}</span>
    <button className="button button-ghost" type="button" disabled={!hasMore || offset >= 1000} onClick={() => setOffset(offset + pageSize)}>Next</button>
  </nav>
}

function AwardRows({ awards }: { awards: Award[] }) {
  return <ul className="s1-rows">{awards.map((award) => <li key={award.id}>
    <div><a href={awardPath(award.id)}>{award.title}</a><p>{award.detail}</p></div>
    <small>{award.competition_id ? <a href={cupPath(award.competition_id)}>Cup results</a> : award.category === 'records' ? (award.current_record ? 'Current record' : 'Historical record') : categories[award.category][0]}<br /><time dateTime={award.earned_at}>{displayDate(award.earned_at)}</time></small>
  </li>)}</ul>
}

export function AsterTimes({ citizen, onRankings, onOpportunities, onEvent, onProject }: {
  citizen: number; onRankings: () => void; onOpportunities: () => void; onEvent: (id: string) => void; onProject: (id: string) => void
}) {
  const { data, pending, error } = useSocietyRead<Edition>('get_s1_edition')
  const profile = useSocietyRead<Citizen>('get_s1_citizen', true, JSON.stringify({ p_citizen: citizen }))
  const lead = data?.headlines[0]
  const recent = profile.data?.recognition?.slice(0, 2) ?? []
  return <section className="s1-edition" aria-labelledby="s1-masthead">
    <div className="s1-edition-top"><span><Newspaper size={15} /> National newspaper</span><time>{displayDate(new Date().toISOString())} UTC</time></div>
    <div className="s1-masthead"><h2 id="s1-masthead">The Aster Times</h2><button type="button" className="text-link" onClick={onRankings}>National rankings <ArrowRight size={15} /></button></div>
    <div className="s1-edition-grid">
      <div>
        <p className="s1-kicker">Official news</p>
        {pending ? <p role="status">Opening the edition…</p> : error ? <p role="status">The edition is temporarily unavailable.</p> : !lead ? <div className="s1-lead"><h3>A quiet day in Aster</h3><p>There are no qualifying public headlines in the past seven days.</p></div> : <>
          <div className="s1-lead"><span className="s1-eyebrow">{isToday(lead.published_at) ? 'Today’s headline' : 'Latest headline'} · {categories[lead.category][0]}</span>
            <h3>{headlinePath(lead) ? <a href={headlinePath(lead)!}>{lead.title}</a> : lead.title}</h3>
            <p>{lead.detail}</p>
            <small>{lead.citizen_id && <><a href={citizenPath(lead.citizen_id)}>{lead.name}</a> · </>}<time dateTime={lead.published_at}>{eventTime(lead.published_at)}</time></small>
            {lead.project_id && <button className="text-link" type="button" onClick={() => onProject(lead.project_id!)}>See the public project <ArrowRight size={14} /></button>}
          </div>
          <ul className="s1-rows s1-headlines">{data?.headlines.slice(1).map((story) => <li key={story.key}>
            <div>{headlinePath(story) ? <a href={headlinePath(story)!}>{story.title}</a> : <strong>{story.title}</strong>}
              <p>{story.citizen_id && <><a href={citizenPath(story.citizen_id)}>{story.name}</a> · </>}{story.detail}</p>
              {story.project_id && <button className="text-link" type="button" onClick={() => onProject(story.project_id!)}>See the public project <ArrowRight size={14} /></button>}</div>
            <small><time dateTime={story.published_at}>{eventTime(story.published_at)}</time></small>
          </li>)}</ul>
        </>}
      </div>
      <aside className="s1-edition-aside">
        <section><h3>Names to watch</h3>{data?.people.length ? <ul className="s1-briefs">{data.people.map((person) => <li key={person.id}><a href={citizenPath(person.id)}>{person.name}</a><small>{person.detail}</small></li>)}</ul> : <p>Recent public milestones will appear here.</p>}</section>
        <section><h3>National records</h3>{data?.records.length ? <ul className="s1-briefs">{data.records.map((record) => <li key={record.id}><a href={awardPath(record.id)}>{record.title}</a><small>{record.name} · {record.detail}</small></li>)}</ul> : <p>No current records are publicly listed.</p>}<a className="text-link" href={fishingPath}>Aster Anglers’ Cup <ArrowRight size={14} /></a></section>
      </aside>
    </div>
    <div className="s1-edition-bottom">
      <section><h3>Community calendar</h3><p className="s1-eyebrow">Player-organised events</p>{data?.community.length ? <ul className="s1-briefs">{data.community.map((event) => <li key={event.id}><button type="button" className="text-link" onClick={() => onEvent(event.id)}>{event.title}</button><small>{event.region} · {eventTime(event.starts_at)} · <a href={citizenPath(event.citizen_id)}>{event.name}</a></small></li>)}</ul> : <p>No events are scheduled in the next seven days.</p>}<button className="text-link" type="button" onClick={onOpportunities}>Find opportunities nearby <ArrowRight size={14} /></button></section>
      <section><h3>Your public record</h3>{recent.length > 0 ? <ul className="s1-briefs">{recent.map((award) => <li key={award.id}><a href={awardPath(award.id)}>{award.title}</a></li>)}</ul> : <p>Public milestones you earn will appear here.</p>}<a className="text-link" href={citizenPath(citizen)}>View your public profile <ArrowRight size={14} /></a></section>
    </div>
  </section>
}

export function NationalRankings() {
  const [category, setCategory] = useState<Category>('fishing')
  const [window, setWindow] = useState('week')
  const [offset, setOffset] = useState(0)
  const { data, pending, error } = useSocietyRead<Standing[]>('get_s1_rankings', true,
    JSON.stringify({ p_category: category, p_window: window, p_offset: offset }))
  return <section className="s1-rankings" aria-labelledby="s1-rankings-title">
    <div className="s1-section-heading"><Trophy size={20} /><h2 id="s1-rankings-title">National rankings</h2></div>
    <div className="s1-filters">
      <label>Category<select value={category} onChange={(event) => { setCategory(event.target.value as Category); setOffset(0) }}>
        {Object.entries(categories).map(([key, [name]]) => <option key={key} value={key}>{name}</option>)}
      </select></label>
      <label>Period<select value={window} onChange={(event) => { setWindow(event.target.value); setOffset(0) }}>
        <option value="week">This week</option><option value="month">This month</option><option value="all">All time</option>
      </select></label>
    </div>
    <p className="s1-ranking-method">{categories[category][1]} Ties share a rank. Periods follow UTC.</p>
    <div aria-live="polite">
      {pending ? <p>Loading standings…</p> : error ? <p>Standings are temporarily unavailable.</p> : !data?.length ? <p>No qualifying public accomplishments in this period.</p> : <table className="s1-standings">
        <thead><tr><th scope="col">Rank</th><th scope="col">Citizen</th><th scope="col">Total</th></tr></thead>
        <tbody>{data.slice(0, pageSize).map((row) => <tr key={row.id}><td>{row.rank}</td><th scope="row"><a href={citizenPath(row.id)}>{row.name}</a></th><td>{row.metric}</td></tr>)}</tbody>
      </table>}
    </div>
    {(offset > 0 || Boolean(data && data.length > pageSize)) && <PageButtons offset={offset} setOffset={setOffset} hasMore={Boolean(data && data.length > pageSize)} />}
  </section>
}

function LinkedX({ handle }: { handle: string | null }) {
  return handle && <a className="s1-verified" href={`https://x.com/${handle}`} target="_blank" rel="noopener noreferrer">
    <BadgeCheck size={16} /> @{handle} <span>Verified at last X sign-in</span>
  </a>
}

function ShareTools({ name, handle, title, detail, world, path, accent, portrait, caption, postTitle }: {
  name: string; handle: string | null; title: string; detail: string; world: string; path: string; accent?: string | null
  portrait?: PreviewAvatar; caption?: string; postTitle?: string
}) {
  const [status, setStatus] = useState('')
  const shareDetails = useRef<HTMLDetailsElement>(null)
  const url = new URL(path, window.location.origin).href
  const post = `${multiplayerFixture ? '[Simulated QA] ' : ''}${shareText(name, postTitle ?? title, world, handle)}`
  async function copy(value: string, label: string) {
    try { await navigator.clipboard.writeText(value); setStatus(label) }
    catch {
      if (shareDetails.current) shareDetails.current.open = true
      setStatus('Clipboard unavailable. Select and copy the text below.')
    }
  }
  return <section className="s1-share" aria-label="Share this page">
    <div className="s1-button-row">
      <button className="button button-ghost" type="button" onClick={() => void copy(url, 'Link copied.')}>Copy public link</button>
      <button className="button button-ghost" type="button" onClick={() => void copy(`${post} ${url}`, 'Post text copied.')}>Copy post text</button>
      <a className="button button-gold" href={xShareUrl(post, url)} target="_blank" rel="noopener noreferrer">Open X composer</a>
      <button className="button button-ghost" type="button" onClick={() => void downloadSocietyCard({ name, handle, title, detail, world, url, accent, portrait, caption, simulated: multiplayerFixture }).then(() => setStatus('Social card downloaded.'), () => setStatus('The social card could not be generated.'))}>Download social card</button>
    </div>
    <details ref={shareDetails}><summary>Suggested post and public link</summary><p>{post}</p><p><a href={url}>{url}</a></p></details>
    <p role="status" className="s1-share-status">{status}</p>
  </section>
}

function PublicShell({ children }: { children: ReactNode }) {
  return <div className="s1-public">
    <header className="s1-public-header"><a className="brand-mark" href="/?mode=multiplayer"><span className="crest"><Landmark size={18} /></span><strong>SOVEREIGN</strong></a>
      <a className="text-link" href="/?mode=multiplayer">Enter Aster <ArrowRight size={16} /></a></header>
    {multiplayerFixture && <p className="s1-fixture">Simulated QA environment</p>}
    <main>{children}</main>
  </div>
}

export function PublicIdentity() {
  const route = readPublicRoute(window.location.pathname)
  let record: ReactNode = <PublicUnavailable missing={Boolean(multiplayerConfigured)} />
  if (route && multiplayerConfigured) {
    switch (route.kind) {
      case 'citizen': record = <CitizenPage id={route.id} />; break
      case 'accomplishment': record = <AccomplishmentPage id={route.id} />; break
      case 'campaign': record = <PublicCampaignPage id={route.id} />; break
      case 'election': record = <PublicElectionPage id={route.id} />; break
      case 'decision': record = <PublicDecisionPage id={route.id} />; break
      case 'business': record = <BusinessPage id={route.id} />; break
      case 'competition': record = <PublicCupPage id={route.id} />; break
    }
  }
  return <PublicShell>{record}</PublicShell>
}

function BusinessPage({ id }: { id: string }) {
  const { data: business, pending, error } = useSocietyRead<PublicBusiness>('get_s3_business', true, JSON.stringify({ p_id: id }))
  useEffect(() => { if (business) document.title = `${business.name} | Sovereign` }, [business])
  if (pending) return <p role="status">Opening the business register…</p>
  if (!business) return <PublicUnavailable missing={!error} />
  const industry = business.industry.replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase())
  const trade = workshopTrade(business.industry)
  return <>
    <div className="s1-public-intro commerce-public-intro">
      <BusinessMark industry={business.industry} emblem={business.brand ? business.emblem : null} colour={business.colour} />
      <div><p className="s1-kicker">{industry} · {business.region}</p><h1>{business.name}</h1>
        {business.brand && business.brand !== business.name && <p>{business.brand}</p>}
        {business.description && <p className="s1-biography">{business.description}</p>}
        {business.specialisation && <p>{business.specialisation}</p>}
      </div>
    </div>
    <div className="s1-profile-grid commerce-public-grid">
      <div>
        <section className="s1-profile-section"><h2>On the shelf</h2>
          {business.products.length ? <ul className="commerce-shelf">
            {business.products.map((product) => <li key={product.id}>
              <div><strong>{product.name}</strong><small>{product.quantity} available · {commerceMoney(product.unit_price_cents)}</small></div>
              <a className="button button-ghost" href={`/?mode=multiplayer#/life/furnishings/shop-${product.id}`}>Visit shop <ArrowRight size={16} /></a>
            </li>)}
          </ul> : !business.resource_offers.length && <p>No goods are listed for sale.</p>}
          {business.resource_offers.length > 0 && <ul className="commerce-shelf">
            {business.resource_offers.map((offer) => <li key={offer.id}>
              <div><strong>{offer.name}</strong><small>{offer.quantity} available · {commerceMoney(offer.unit_price_cents)} each</small></div>
              <a className="button button-ghost" href={`/?mode=multiplayer#/town/exchange/order-${offer.id}`}>View offer <ArrowRight size={16} /></a>
            </li>)}
          </ul>}
        </section>
        {business.milestones && (business.customer_milestone || business.milestones.length > 0) ? <section className="s1-profile-section">
          <h2>Commercial record</h2>
          {business.customer_milestone && <p>Served at least {business.customer_milestone} established independent customers.</p>}
          <AwardRows awards={business.milestones} />
        </section> : null}
      </div>
      <div>
        <section className="s1-profile-section"><h2>People &amp; history</h2>
          <div className="commerce-founder"><CitizenAvatar avatar={business.owner.avatar} name={business.owner.name} />
            <div><small>Founder and owner</small><a href={citizenPath(business.owner.id)}>{business.owner.name}</a><LinkedX handle={business.owner.x_handle} /></div>
          </div>
          <p>Founded <time dateTime={business.founded_at}>{displayDate(business.founded_at)}</time></p>
        </section>
        <section className="s1-profile-section"><h2>Work here</h2>
          {business.vacancies ? <>
            <p>{business.vacancies} {business.vacancies === 1 ? 'vacancy' : 'vacancies'} · {commerceMoney(business.advertised_wage_cents)} gross per shift</p>
            {trade && <p>Entry-level production shifts. {trade} opens larger batches.</p>}
            <a className="button button-gold" href={`/?mode=multiplayer#/activities/work/work-${id}`}>View vacancy <ArrowRight size={16} /></a>
          </> : <p>No vacancies right now.</p>}
        </section>
      </div>
    </div>
    <ShareTools name={business.name} handle={null} title={`${industry} in ${business.region}`} detail={business.description ?? `Founded ${displayDate(business.founded_at)} by ${business.owner.name}.`}
      world={business.world} path={businessPath(id)} accent={business.colour} />
  </>
}

function PublicCampaignPage({ id }: { id: string }) {
  const { data, pending, error } = useSocietyRead<PublicCampaign>('get_s2_campaign', true, JSON.stringify({ p_id: id }))
  if (pending) return <p role="status">Opening the campaign…</p>
  if (!data?.citizen) return <PublicUnavailable missing={!error} />
  const title = data.slogan ?? 'Presidential campaign'
  return <div className="civic-public-record">
    <div className="s1-public-intro"><p className="s1-kicker">{data.election.nation} · Presidential campaign</p><h1>{title}</h1>
      <p><a href={'/elections/' + data.election.id}>{electionResult(data.election)} <ArrowRight size={14} /></a></p></div>
    <CampaignCard campaign={data} currentPage winner={data.id === data.election.winner_candidate_id} />
    <ShareTools name={data.citizen.name} handle={data.citizen.x_handle} title={title} detail={data.manifesto ?? 'A campaign for president.'}
      world={data.election.world} path={'/campaigns/' + id} />
  </div>
}

function PublicElectionPage({ id }: { id: string }) {
  const { data, pending, error } = useSocietyRead<Election>('get_s2_election', true, JSON.stringify({ p_id: id }))
  if (pending) return <p role="status">Opening the election…</p>
  if (!data) return <PublicUnavailable missing={!error} />
  const title = electionResult(data)
  const candidates = [...data.candidates].sort((left, right) =>
    Number(right.id === data.winner_candidate_id) - Number(left.id === data.winner_candidate_id))
  return <div className="civic-public-record">
    <div className="s1-public-intro"><p className="s1-kicker">{data.nation} · Presidential election</p><h1>{title}</h1>
      <p>{data.status === 'open' ? 'Polls close ' + civicUTC(data.ends_at) : 'Election ended ' + civicUTC(data.certified_at ?? data.ends_at)}</p>
      {data.turnout !== null && <p>{data.turnout} ballots cast{data.quorum && ' · ' + data.quorum + ' needed to certify a winner'}</p>}
      {data.status === 'open' && <a className="text-link" href="/?mode=multiplayer#/town/government">Follow the election in Town <ArrowRight size={14} /></a>}
    </div>
    {candidates.length ? <div className="civic-candidates">{candidates.map((candidate) =>
      <CampaignCard key={candidate.id} campaign={candidate} winner={candidate.id === data.winner_candidate_id} />)}</div> : <p>No candidates are listed.</p>}
    <ShareTools name={data.nation} handle={null} title={title} detail={data.title} world={data.world} path={'/elections/' + id} />
  </div>
}

function PublicDecisionPage({ id }: { id: string }) {
  const { data, pending, error } = useSocietyRead<Decision>('get_s2_decision', true, JSON.stringify({ p_id: id }))
  if (pending) return <p role="status">Opening the decision…</p>
  if (!data) return <PublicUnavailable missing={!error} />
  return <div className="civic-public-record">
    <div className="s1-public-intro"><p className="s1-kicker">{data.nation} · National decision</p><h1>{data.title}</h1></div>
    <DecisionCard decision={data} currentPage><p>{data.decided_at ? 'Certified ' + civicUTC(data.decided_at) : 'Polls close ' + civicUTC(data.closes_at)}</p>
      {data.project_id && <a className="text-link" href={'/?mode=multiplayer#/town/events/project-' + data.project_id}>View regional project <ArrowRight size={14} /></a>}</DecisionCard>
    <ShareTools name={data.proposer?.name ?? data.nation} handle={data.proposer?.x_handle ?? null} title={data.title}
      detail={decisionStatus(data)} world={data.world} path={'/decisions/' + id} />
  </div>
}

function PublicUnavailable({ missing }: { missing: boolean }) {
  return <div className="s1-public-intro"><h1>{missing ? 'Public record unavailable' : 'The public register is unavailable'}</h1><p>{missing ? 'This link may be private or the record may have been removed.' : 'Try again when the shared world is connected.'}</p></div>
}

function CitizenPage({ id }: { id: string }) {
  const [offset, setOffset] = useState(0)
  const { data: citizen, pending, error } = useSocietyRead<Citizen>('get_s1_citizen', true, JSON.stringify({ p_citizen: id }))
  const history = useSocietyRead<Citizen>('get_s1_citizen', offset > 0, JSON.stringify({ p_citizen: id, p_offset: offset }))
  useEffect(() => { if (citizen) document.title = `${citizen.name} | Sovereign` }, [citizen])
  if (pending && !citizen) return <p role="status">Opening the citizen register…</p>
  if (!citizen) return <PublicUnavailable missing={!error} />
  const milestones = (offset > 0 ? history.data?.recognition : citizen.recognition) ?? []
  return <>
    <div className="s1-public-intro s1-citizen-intro">
      <CitizenAvatar avatar={citizen.avatar} name={citizen.name} />
      <div><p className="s1-kicker">{citizen.nation ?? citizen.world}</p><h1>{citizen.name}</h1><LinkedX handle={citizen.x_handle} />
        <p>{[citizen.office, citizen.region, `Citizen since ${displayDate(citizen.citizenship_date)}`].filter(Boolean).join(' · ')}</p>
        {citizen.biography && <p className="s1-biography">{citizen.biography}</p>}</div>
    </div>
    <ShareTools name={citizen.name} handle={citizen.x_handle} title="Citizen of Aster" detail={citizen.occupation ? `Works at ${citizen.occupation}` : `Citizen since ${displayDate(citizen.citizenship_date)}`} world={citizen.world} path={citizenPath(id)} />
    <div className="s1-profile-grid">
      <section className="s1-profile-section"><h2>Life in Aster</h2><dl>
        <div><dt>Occupation</dt><dd>{citizen.occupation ? `Works at ${citizen.occupation}` : 'No current employer listed'}</dd></div>
        {citizen.enterprises?.length ? <div><dt>Businesses</dt><dd className="commerce-citizen-links">
          {citizen.enterprises.map((enterprise) => <a key={enterprise.id} href={businessPath(enterprise.id)}>{enterprise.name}</a>)}
        </dd></div> : citizen.businesses.length > 0 && <div><dt>Businesses</dt><dd>{citizen.businesses.join(', ')}</dd></div>}
        {citizen.home && <div><dt>Public residence</dt><dd>{citizen.home}</dd></div>}
        {Boolean(citizen.showcase?.length) && <div><dt>Public showcase</dt><dd>{citizen.showcase?.join(', ')}</dd></div>}
        {Boolean(citizen.fish_collection?.length) && <div><dt>Public fishing collection</dt><dd>{citizen.fish_collection?.join(', ')}</dd></div>}
      </dl></section>
      <div>
        {Boolean(citizen.records?.length) && <section className="s1-profile-section"><h2>Current national records</h2><AwardRows awards={citizen.records ?? []} /></section>}
        <section className="s1-profile-section"><h2>Recognition history</h2><div aria-live="polite">
          {history.pending ? <p>Loading recognition history…</p> : history.error ? <p>Recognition history is temporarily unavailable.</p>
            : milestones.length ? <AwardRows awards={milestones.slice(0, pageSize)} /> : <p>No public milestones are listed.</p>}
        </div>
          {(offset > 0 || milestones.length > pageSize) && <PageButtons offset={offset} setOffset={setOffset} hasMore={milestones.length > pageSize} />}</section>
      </div>
    </div>
  </>
}

function PublicCupPage({ id }: { id: string }) {
  const [offset, setOffset] = useState(0)
  const main = useSocietyRead<FishingCup>('get_s3_competition', true, JSON.stringify({ p_id: id }))
  const page = useSocietyRead<FishingCup>('get_s3_competition', offset > 0, JSON.stringify({ p_id: id, p_offset: offset }))
  const cup = main.data
  useEffect(() => { if (cup) document.title = `${cup.name} | Sovereign` }, [cup])
  if (main.pending) return <p role="status">Opening the Anglers’ Cup…</p>
  if (!cup) return <PublicUnavailable missing={!main.error} />
  const champion = cup.outcome === 'winner' ? cup.standings.find((row) => row.rank === 1) : undefined
  const results = offset === 0 ? cup : page.data
  return <>
    <div className="cup-public-hero">
      <div>
        <p className="s1-kicker"><Trophy size={16} aria-hidden="true" /> {cupOutcome(cup)}</p>
        <h1>{cup.name}</h1>
        {champion && <p className="cup-champion"><a href={awardPath(champion.award_id!)}>{champion.citizen.name} takes the Cup</a>
          <strong>{champion.score.toLocaleString()} pts</strong></p>}
        {champion && <LinkedX handle={champion.citizen.x_handle} />}
        <p>{cupPeriod(cup)} · {cup.participants} qualifying {cup.participants === 1 ? 'angler' : 'anglers'}</p>
      </div>
      {champion ? <CitizenAvatar avatar={champion.citizen.avatar} name={champion.citizen.name} /> : <span className="cup-emblem"><Trophy size={38} aria-hidden="true" /></span>}
    </div>
    {champion && <ShareTools name={champion.citizen.name} handle={champion.citizen.x_handle} title="Weekly fishing champion"
      detail={`${champion.score.toLocaleString()} pts · ${catchLabel(champion.catch)}`} caption={cupPeriod(cup)}
      postTitle={`Weekly fishing champion · ${champion.score.toLocaleString()} points`}
      portrait={champion.citizen.avatar} world={cup.world} path={cupPath(id)} />}
    <div className="cup-public-body">
      <section aria-labelledby="cup-results">
        <h2 id="cup-results">{cup.status === 'certified' ? 'Final standings' : 'Current standings'}</h2>
        <div aria-live="polite">
          {page.pending && offset > 0 ? <p>Loading scores…</p> : page.error && offset > 0 ? <p>Scores are temporarily unavailable.</p> :
            results && <CupStandings cup={results} />}
        </div>
        {(offset > 0 || Boolean(results && results.standings.length > pageSize)) &&
          <PageButtons offset={offset} setOffset={setOffset} hasMore={Boolean(results && results.standings.length > pageSize)} />}
        {(cup.previous_id || cup.next_id) && <nav className="cup-public-nav" aria-label="Cup history">
          {cup.previous_id && <a href={cupPath(cup.previous_id)}>Previous Cup</a>}
          {cup.next_id && <a href={cupPath(cup.next_id)}>Next Cup <ArrowRight size={15} /></a>}
        </nav>}
      </section>
      <section>
        <h2>Fish the waters of Aster</h2>
        <p>Sovereign is a persistent world where citizens make a living, compete and build a public legacy together.</p>
        <a className="button button-gold" href={fishingPath}>Go fishing <ArrowRight size={16} /></a>
        <details className="cup-details"><summary>How scoring works</summary><CupRules cup={cup} /></details>
      </section>
    </div>
  </>
}

function AccomplishmentPage({ id }: { id: string }) {
  const { data: award, pending, error } = useSocietyRead<Accomplishment>('get_s1_accomplishment', true, JSON.stringify({ p_id: id }))
  useEffect(() => { if (award) document.title = `${award.title} · ${award.name} | Sovereign` }, [award])
  if (pending) return <p role="status">Opening the national records…</p>
  if (!award) return <PublicUnavailable missing={!error} />
  if (award.catch && (award.competition || award.category === 'records')) {
    const metric = award.score != null ? `${award.score.toLocaleString()} points` : `${award.catch.length_mm / 10} cm`
    const label = award.competition ? cupPeriod(award.competition) : displayDate(award.earned_at)
    return <>
      <div className="cup-public-hero">
        <div><p className="s1-kicker"><Trophy size={16} aria-hidden="true" /> {award.competition?.name ??
          (award.current_record ? 'Current national record' : 'Former national record')}</p>
          <h1>{award.title}</h1>
          <p className="cup-champion"><a href={citizenPath(award.citizen_id)}>{award.name}</a><strong>{metric}</strong></p>
          <LinkedX handle={award.x_handle} />
          <p>{catchLabel(award.catch)} · {award.catch.weight_g.toLocaleString()} g</p>
          <p>{label}{award.competition && <> · <a href={cupPath(award.competition.id)}>See the certified standings</a></>}</p>
          {award.previous_record && <p>Previous record · <a href={awardPath(award.previous_record.id)}>
            {award.previous_record.name}, {award.previous_record.catch.length_mm / 10} cm</a></p>}
        </div>
        {award.avatar && <CitizenAvatar avatar={award.avatar} name={award.name} />}
      </div>
      <ShareTools name={award.name} handle={award.x_handle} title={award.title}
        detail={award.score == null ? catchLabel(award.catch) : `${metric} · ${catchLabel(award.catch)}`}
        caption={label} portrait={award.avatar} postTitle={`${award.title} · ${metric}`} world={award.world} path={awardPath(id)} />
      <p className="cup-invitation">Make a name for yourself in Aster. <a className="text-link" href={fishingPath}>Fish the next Cup <ArrowRight size={16} /></a></p>
    </>
  }
  return <>
    <div className="s1-public-intro s1-accomplishment">
      <span className="s1-medal"><Trophy size={32} /></span>
      <p className="s1-kicker">{award.category === 'records' ? (award.current_record ? 'Current national record' : 'Historical national record') : categories[award.category][0]}</p>
      <h1>{award.title}</h1><p className="s1-achievement-detail">{award.detail}</p>
      <p><a href={citizenPath(award.citizen_id)}>{award.name}</a> · <time dateTime={award.earned_at}>{eventTime(award.earned_at)}</time></p>
      {award.business_id && <p><a href={businessPath(award.business_id)}>View business profile</a></p>}
      <LinkedX handle={award.x_handle} />
    </div>
    <ShareTools name={award.name} handle={award.x_handle} title={award.title} detail={award.detail} world={award.world} path={awardPath(id)} />
  </>
}

export function PublicProfileSettings({ citizen }: { citizen: number }) {
  const { data, pending, error } = useSocietyRead<ProfileSettings>('get_s1_profile_settings')
  if (pending) return <p role="status">Loading public profile settings…</p>
  if (error || !data) return <p role="status">Public profile settings are temporarily unavailable.</p>
  return <ProfileSettingsForm citizen={citizen} initial={data} />
}

function ProfileSettingsForm({ citizen, initial }: { citizen: number; initial: ProfileSettings }) {
  const [settings, setSettings] = useState(initial)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const client = requireSupabase()
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setBusy(true)
    setMessage('')
    const { error } = await client.rpc('set_s1_profile_settings', {
      p_show_biography: settings.show_biography, p_show_x: settings.show_x && Boolean(settings.x_handle),
      p_show_recognition: settings.show_recognition, p_idempotency_key: crypto.randomUUID(),
    })
    setMessage(error?.message ?? 'Public profile settings saved.')
    setBusy(false)
  }
  const link = async () => {
    setBusy(true)
    setMessage('')
    const { error } = await client.auth.linkIdentity({ provider: xProvider, options: { redirectTo: xAuthRedirect(true) } })
    if (error) { setMessage(error.message); setBusy(false) }
  }
  return <section className="s1-profile-settings">
    <h2>Public profile</h2><a href={citizenPath(citizen)}>View your public page <ArrowRight size={15} /></a>
    <p>Your citizen page is accessible without a Sovereign account. Home, showcase and fishing collection visibility are managed in My Life and the fishing journal.</p>
    <form onSubmit={submit}>
      <label><input type="checkbox" checked={settings.show_biography} onChange={(event) => setSettings({ ...settings, show_biography: event.target.checked })} /> Include biography on the public page</label>
      <label><input type="checkbox" checked={settings.show_recognition} onChange={(event) => setSettings({ ...settings, show_recognition: event.target.checked })} /> List recognition in profiles, news and rankings</label>
      <label><input type="checkbox" disabled={!settings.x_handle} checked={Boolean(settings.x_handle && settings.show_x)} onChange={(event) => setSettings({ ...settings, show_x: event.target.checked })} /> {settings.x_handle ? `Show linked @${settings.x_handle}` : 'Show linked X handle'}</label>
      <div className="s1-button-row"><button className="button button-gold" disabled={busy}>Save visibility</button>
        {xLinkEnabled && !settings.x_handle && <button type="button" className="button button-ghost" disabled={busy} onClick={() => void link()}>Link an X account</button>}</div>
    </form>
    <p role="status">{message}</p>
  </section>
}
