import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react'
import {
  Anvil, ArrowDownLeft, ArrowUpRight, BadgeDollarSign, Banknote,
  BriefcaseBusiness, Building2, ChartNoAxesCombined, Check, ChevronRight, CircleUserRound,
  Clock3, Factory, Gem, Gavel, HandCoins, Landmark, LayoutDashboard, Map, Menu, Newspaper,
  Package, Pickaxe, Plus, RefreshCcw, Scale, ScrollText, ShieldCheck, ShoppingBasket,
  Sprout, Store, Trees, TrendingDown, TrendingUp, Vote, WalletCards, Wheat, X,
} from 'lucide-react'
import { localSimulation } from './adapters/localSimulation'
import {
  advanceSimulation, applyForJob, buyPlot, buyResource, DomainError, sellBusinessStock,
  sellResource, startBusiness, travelDemoCoach, voteForCandidate, voteForPolicy, workShift,
} from './domain/simulation'
import { demoCoachFare, demoRegions } from './domain/data'
import type { ActionResult, BusinessType, DemoRegionCode, GameState, LandPlot, ResourceKey } from './domain/types'

type Page = 'overview' | 'world' | 'employment' | 'businesses' | 'marketplace' | 'government' | 'news' | 'profile'

const navItems: Array<{ page: Page; label: string; icon: typeof Map }> = [
  { page: 'overview', label: 'Home', icon: LayoutDashboard },
  { page: 'world', label: 'World', icon: Map },
  { page: 'employment', label: 'Work', icon: BriefcaseBusiness },
  { page: 'businesses', label: 'Enterprises', icon: Building2 },
  { page: 'marketplace', label: 'Market', icon: Store },
  { page: 'government', label: 'Politics', icon: Landmark },
  { page: 'news', label: 'Stories', icon: Newspaper },
]

const resourceIcons = { food: Wheat, wood: Trees, stone: Gem, iron: Anvil }
const terrainLabel = { farmland: 'Farmland', residential: 'Residential', industrial: 'Industrial', forest: 'Forest', mountain: 'Mountain', river: 'River', wildland: 'Undeveloped' }
const money = (cents: number) => `${(cents / 100).toLocaleString('en-AU', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} SC`
const shortMoney = (cents: number) => cents >= 1000000 ? `${(cents / 100000).toFixed(1)}k SC` : money(cents)
const dateTime = (value: string) => new Intl.DateTimeFormat('en-AU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'UTC' }).format(new Date(value)) + ' UTC'

function Panel({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <section className={`panel ${className}`}>{children}</section>
}

function SectionTitle({ eyebrow, title, action }: { eyebrow?: string; title: string; action?: ReactNode }) {
  return <div className="section-title"><div>{eyebrow && <p>{eyebrow}</p>}<h2>{title}</h2></div>{action}</div>
}

function Button({ children, variant = 'gold', onClick, disabled = false, type = 'button', className = '' }: { children: ReactNode; variant?: 'gold' | 'ghost' | 'danger'; onClick?: () => void; disabled?: boolean; type?: 'button' | 'submit'; className?: string }) {
  return <button type={type} className={`button button-${variant} ${className}`} onClick={onClick} disabled={disabled}>{children}</button>
}

function App() {
  const [game, setGame] = useState<GameState>(() => localSimulation.load())
  const [page, setPage] = useState<Page>(() => {
    const hash = window.location.hash.slice(1) as Page
    return navItems.some((item) => item.page === hash) || ['profile'].includes(hash) ? hash : 'overview'
  })
  const [toast, setToast] = useState<{ message: string; error: boolean } | null>(null)
  const [mobileNav, setMobileNav] = useState(false)

  useEffect(() => localSimulation.save(game), [game])
  useEffect(() => {
    if (window.location.hash !== `#${page}`) window.location.hash = page
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }, [page])
  useEffect(() => {
    const syncPageFromHash = () => {
      const next = window.location.hash.slice(1) as Page
      if (navItems.some((item) => item.page === next) || next === 'profile') setPage(next)
    }
    window.addEventListener('hashchange', syncPageFromHash)
    return () => window.removeEventListener('hashchange', syncPageFromHash)
  }, [])
  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(null), 3400)
    return () => window.clearTimeout(timer)
  }, [toast])

  const act = (action: () => ActionResult) => {
    try {
      const result = action()
      setGame(result.state)
      setToast({ message: result.message, error: false })
      return true
    } catch (error) {
      setToast({ message: error instanceof DomainError ? error.message : 'Something went wrong.', error: true })
      return false
    }
  }

  const navigate = (next: Page) => { setPage(next); setMobileNav(false) }
  const currentLabel = [...navItems, { page: 'profile' as Page, label: 'Citizen Profile', icon: CircleUserRound }].find((item) => item.page === page)?.label
  const pageProps = { game, act, navigate }

  return <div className="game-shell">
    <header className="topbar">
      <button className="mobile-menu" onClick={() => setMobileNav(true)} aria-label="Open navigation"><Menu size={21} /></button>
      <div className="brand-mark"><div className="crest"><Landmark size={20} /></div><div><strong>SOVEREIGN</strong><span>THE FOUNDING ERA</span></div></div>
      <div className="world-status">
        <span className="status-pulse" /> <span>World online</span>
        <span className="top-separator" /> <Clock3 size={14} /> <span>Day {game.day} · {dateTime(game.currentTime)}</span>
      </div>
      <div className="top-actions">
        <div className="treasury-chip"><Landmark size={15} /><span>National treasury</span><strong>{shortMoney(game.treasuryCents)}</strong></div>
        <button className="avatar" onClick={() => navigate('profile')} aria-label="Open citizen profile">{game.player.initials}</button>
      </div>
    </header>
    <aside className={`sidebar ${mobileNav ? 'sidebar-open' : ''}`}>
      <button className="close-mobile" onClick={() => setMobileNav(false)} aria-label="Close navigation"><X /></button>
      <div className="nation-block"><div className="flag"><span /><span /><span /></div><div><small>FOUNDING NATION</small><strong>Republic of Aster</strong><span>561 citizens · 4 districts</span></div></div>
      <nav aria-label="Game navigation">
        <span className="nav-label">REPUBLIC</span>
        {navItems.map(({ page: itemPage, label, icon: Icon }) => <button key={itemPage} className={page === itemPage ? 'active' : ''} onClick={() => navigate(itemPage)}><Icon size={18} /><span>{label}</span>{itemPage === 'government' && <i>2</i>}</button>)}
        <span className="nav-label nav-account">CITIZEN</span>
        <button className={page === 'profile' ? 'active' : ''} onClick={() => navigate('profile')}><CircleUserRound size={18} /><span>Me</span></button>
      </nav>
      <div className="citizen-card">
        <div className="avatar small">{game.player.initials}</div>
        <div><strong>{game.player.name}</strong><span>{game.player.occupation}</span></div>
        <ChevronRight size={16} />
      </div>
      <div className="demo-badge"><ShieldCheck size={15} /><div><strong>LOCAL PROTOTYPE</strong><span>All other citizens are simulated</span></div></div>
    </aside>
    {mobileNav && <button className="scrim" onClick={() => setMobileNav(false)} aria-label="Close navigation" />}
    <main className="content">
      <div className="mobile-page-title">{currentLabel}</div>
      {page === 'overview' && <Overview {...pageProps} />}
      {page === 'world' && <World {...pageProps} />}
      {page === 'employment' && <Employment {...pageProps} />}
      {page === 'businesses' && <Businesses {...pageProps} />}
      {page === 'marketplace' && <Marketplace {...pageProps} />}
      {page === 'government' && <Government {...pageProps} />}
      {page === 'news' && <News game={game} />}
      {page === 'profile' && <Profile game={game} onReset={() => { setGame(localSimulation.reset()); setToast({ message: 'Local world reset to the founding state.', error: false }) }} />}
    </main>
    {toast && <div className={`toast ${toast.error ? 'toast-error' : ''}`}>{toast.error ? <X size={17} /> : <Check size={17} />}<span>{toast.message}</span></div>}
  </div>
}

type PageProps = { game: GameState; act: (action: () => ActionResult) => boolean; navigate: (page: Page) => void }

function Overview({ game, act, navigate }: PageProps) {
  const ownedBusiness = game.businesses.find((item) => item.ownerId === game.player.id)
  const employer = game.businesses.find((item) => item.id === game.player.employerId)
  return <div className="page-stack home-page">
    <section className="home-hero">
      <div className="home-copy"><span className="story-kicker">Citizen of Aster</span><h1>Welcome home,<br /><em>{game.player.name.split(' ')[0]}.</em></h1><p>{game.player.occupation} in the Republic of Aster</p></div>
      <div className="aster-scene" role="img" aria-label="Illustrated view of the capital of Aster"><div className="sun" /><div className="hill hill-back" /><div className="hill hill-front" /><div className="civic-building"><i /><span /><b /></div><div className="house house-one" /><div className="house house-two" /><div className="house house-three" /><div className="river" /></div>
      <div className="season-stamp"><span>Day {game.day}</span><small>Spring · Year 1</small></div>
      <div className="resource-ribbon"><button onClick={() => navigate('profile')}><WalletCards /><strong>{money(game.player.balanceCents)}</strong><span>Your purse</span></button><button onClick={() => navigate('marketplace')}><Wheat /><strong>{game.player.inventory.food}</strong><span>Food</span></button><button onClick={() => navigate('marketplace')}><Trees /><strong>{game.player.inventory.wood}</strong><span>Timber</span></button><button onClick={() => navigate('profile')}><ShieldCheck /><strong>{game.player.reputation}</strong><span>Standing</span></button></div>
    </section>
    <section className="story-event"><div className="story-portrait"><Landmark /><span>The people's assembly</span></div><div className="story-body"><span className="story-kicker">National debate</span><h2>{game.news[0]?.headline ?? 'A new question faces the republic'}</h2><p>{game.news[0]?.body ?? 'Citizens are gathering to decide what comes next.'}</p><div><Button onClick={() => navigate('government')}><Vote /> Join the debate</Button><Button variant="ghost" onClick={() => navigate('news')}><ScrollText /> Read the story</Button></div></div></section>
    <section className="daily-actions"><div className="playful-title"><span>What will you do today?</span><small>Choose a path. Every action changes Aster.</small></div><div className="quest-grid">
      <button className="quest quest-work" onClick={() => employer ? act(() => workShift(game)) : navigate('employment')} disabled={game.player.lastWorkedDay === game.day}><span><Pickaxe /></span><strong>{game.player.lastWorkedDay === game.day ? 'Shift complete' : 'Earn a living'}</strong><small>{employer ? `Work at ${employer.name}` : 'Find honest work'}</small><ChevronRight /></button>
      <button className="quest quest-business" onClick={() => navigate('businesses')}><span><Store /></span><strong>{ownedBusiness ? 'Run your enterprise' : 'Start a business'}</strong><small>{ownedBusiness ? `${ownedBusiness.inventory[ownedBusiness.output]} goods ready` : 'Build, hire and grow'}</small><ChevronRight /></button>
      <button className="quest quest-market" onClick={() => navigate('marketplace')}><span><ShoppingBasket /></span><strong>Visit the market</strong><small>Trade with your neighbours</small><ChevronRight /></button>
      <button className="quest quest-politics" onClick={() => navigate('government')}><span><Landmark /></span><strong>Shape the republic</strong><small>{game.votedCandidateId ? 'Follow the election' : 'Your ballot is waiting'}</small><ChevronRight /></button>
    </div></section>
    <details className="deep-dive"><summary>Explore Aster in detail <span>Markets, records and simulation tools</span></summary><div className="overview-grid">
      <Panel className="economy-panel"><SectionTitle eyebrow="NATIONAL PULSE" title="How the country is doing" action={<button className="text-link" onClick={() => navigate('marketplace')}>Open market</button>} /><div className="mini-bars"><Bar label="Employment" value={88} text="88%" /><Bar label="Food security" value={64} text="64%" warn /><Bar label="Industrial output" value={76} text="76%" /></div><div className="treasury-line"><div><Landmark size={16} /><span>National treasury</span></div><strong>{money(game.treasuryCents)}</strong></div></Panel>
      <Panel className="news-panel"><SectionTitle eyebrow="AROUND ASTER" title="More stories" action={<button className="text-link" onClick={() => navigate('news')}>All news</button>} /><div className="brief-list">{game.news.slice(1, 4).map((item) => <button key={item.id} onClick={() => navigate('news')}><i className={`tone-${item.tone}`} /><div><strong>{item.headline}</strong><span>{item.category} · {dateTime(item.at)}</span></div></button>)}</div></Panel>
      <Panel className="dev-panel"><SectionTitle eyebrow="LOCAL DEMO TOOLS" title="Advance the world" /><p>The local simulation normally follows real UTC. For testing, advance production and settlement cycles instantly.</p><div className="advance-buttons"><Button variant="ghost" onClick={() => act(() => advanceSimulation(game, 1))}><Clock3 size={16} /> +1 hour</Button><Button variant="ghost" onClick={() => act(() => advanceSimulation(game, 24))}><RefreshCcw size={16} /> +1 day</Button><Button variant="ghost" onClick={() => act(() => advanceSimulation(game, 168))}>+1 week</Button></div><div className="cycle-readout"><span>SIMULATION TIME</span><strong>{dateTime(game.currentTime)}</strong><small>{game.elapsedHours} hours elapsed</small></div></Panel>
    </div></details>
  </div>
}

function LegacyOverview({ game, act, navigate }: PageProps) {
  const ownedBusiness = game.businesses.find((item) => item.ownerId === game.player.id)
  const employer = game.businesses.find((item) => item.id === game.player.employerId)
  return <div className="page-stack">
    <div className="hero-heading"><div><span className="eyebrow">CITIZEN COMMAND</span><h1>Good morning, {game.player.name.split(' ')[0]}.</h1><p>The republic is awake. Markets are moving and the first presidential election is underway.</p></div><div className="hero-date"><span>FOUNDING CALENDAR</span><strong>Day {game.day}</strong><small>Year 1 · Spring</small></div></div>
    <div className="ticker" aria-label="Market ticker">
      <span className="ticker-title">ASTER EXCHANGE</span>
      {(Object.keys(game.market) as ResourceKey[]).map((key) => { const quote = game.market[key]; const Icon = resourceIcons[key]; return <div className="ticker-item" key={key}><Icon size={15} /><strong>{quote.name}</strong><span>{money(quote.priceCents)}</span><em className={quote.changePercent >= 0 ? 'up' : 'down'}>{quote.changePercent >= 0 ? '+' : ''}{quote.changePercent}%</em></div> })}
      <span className="market-open"><i /> MARKET OPEN</span>
    </div>
    <div className="metrics-grid">
      <Metric icon={<WalletCards />} label="Personal balance" value={money(game.player.balanceCents)} detail="Available funds" trend="+4.2% this week" />
      <Metric icon={<Wheat />} label="Food reserves" value={`${game.player.inventory.food} rations`} detail={`${game.player.inventory.food} days remaining`} progress={Math.min(100, game.player.inventory.food * 12.5)} />
      <Metric icon={<BriefcaseBusiness />} label="Current employment" value={game.player.occupation} detail={employer?.name ?? 'Unemployed'} action="Work shift" onAction={() => act(() => workShift(game))} disabled={game.player.lastWorkedDay === game.day} />
      <Metric icon={<ChartNoAxesCombined />} label="Citizen standing" value={`${game.player.reputation} reputation`} detail={`Wellbeing ${game.player.wellbeing}%`} progress={game.player.wellbeing} />
    </div>
    <div className="overview-grid">
      <Panel className="actions-panel">
        <SectionTitle eyebrow="YOUR NEXT MOVE" title="Available actions" />
        <div className="action-list">
          <ActionRow icon={<ShoppingBasket />} title="Trade on the exchange" detail="Food prices are rising as reserves tighten." meta="4 markets" onClick={() => navigate('marketplace')} />
          <ActionRow icon={<BriefcaseBusiness />} title={game.player.lastWorkedDay === game.day ? 'Shift completed' : 'Complete today’s shift'} detail={employer ? `${employer.name} pays ${money(employer.wageCents)} gross.` : 'Find employment to earn a daily wage.'} meta={game.player.lastWorkedDay === game.day ? 'Done' : '+ income'} onClick={() => employer ? act(() => workShift(game)) : navigate('employment')} />
          <ActionRow icon={<Building2 />} title={ownedBusiness ? 'Manage your enterprise' : 'Found a new enterprise'} detail={ownedBusiness ? `${ownedBusiness.inventory[ownedBusiness.output]} units ready in inventory.` : 'Register a producer and enter the real economy.'} meta={ownedBusiness ? 'Open' : '12k SC'} onClick={() => navigate('businesses')} />
          <ActionRow icon={<Vote />} title="Cast your presidential ballot" detail="Polls close in 2 days, 11 hours." meta={game.votedCandidateId ? 'Voted' : 'Open'} onClick={() => navigate('government')} />
        </div>
      </Panel>
      <Panel className="economy-panel">
        <SectionTitle eyebrow="NATIONAL PULSE" title="Economy at a glance" action={<button className="text-link" onClick={() => navigate('marketplace')}>View market</button>} />
        <div className="economy-score"><div className="score-ring"><strong>72</strong><span>STABLE</span></div><div><strong>Economic confidence</strong><p>Production is healthy, but iron scarcity is raising construction costs.</p></div></div>
        <div className="mini-bars">
          <Bar label="Employment" value={88} text="88%" />
          <Bar label="Food security" value={64} text="64%" warn />
          <Bar label="Industrial output" value={76} text="76%" />
        </div>
        <div className="treasury-line"><div><Landmark size={16} /><span>National treasury</span></div><strong>{money(game.treasuryCents)}</strong></div>
      </Panel>
      <Panel className="news-panel">
        <SectionTitle eyebrow="PUBLIC RECORD" title="Latest from Aster" action={<button className="text-link" onClick={() => navigate('news')}>All news</button>} />
        <div className="headline-feature"><span>{game.news[0]?.category}</span><h3>{game.news[0]?.headline}</h3><p>{game.news[0]?.body}</p><small>{game.news[0] ? dateTime(game.news[0].at) : ''}</small></div>
        <div className="brief-list">{game.news.slice(1, 4).map((item) => <button key={item.id} onClick={() => navigate('news')}><i className={`tone-${item.tone}`} /><div><strong>{item.headline}</strong><span>{item.category} · {dateTime(item.at)}</span></div></button>)}</div>
      </Panel>
      <Panel className="dev-panel">
        <SectionTitle eyebrow="DEVELOPMENT CONTROL" title="Advance the world" />
        <p>The local simulation normally follows real UTC. For testing, advance production and settlement cycles instantly.</p>
        <div className="advance-buttons"><Button variant="ghost" onClick={() => act(() => advanceSimulation(game, 1))}><Clock3 size={16} /> +1 hour</Button><Button variant="ghost" onClick={() => act(() => advanceSimulation(game, 24))}><RefreshCcw size={16} /> +1 day</Button><Button variant="ghost" onClick={() => act(() => advanceSimulation(game, 168))}>+1 week</Button></div>
        <div className="cycle-readout"><span>SIMULATION TIME</span><strong>{dateTime(game.currentTime)}</strong><small>{game.elapsedHours} hours elapsed</small></div>
      </Panel>
    </div>
  </div>
}

function Metric({ icon, label, value, detail, trend, progress, action, onAction, disabled }: { icon: ReactNode; label: string; value: string; detail: string; trend?: string; progress?: number; action?: string; onAction?: () => void; disabled?: boolean }) {
  return <Panel className="metric"><div className="metric-icon">{icon}</div><div className="metric-body"><span>{label}</span><strong>{value}</strong><small>{detail}</small>{trend && <em><TrendingUp size={13} />{trend}</em>}{progress !== undefined && <div className="progress"><i style={{ width: `${progress}%` }} /></div>}</div>{action && <button disabled={disabled} onClick={onAction}>{disabled ? <Check size={14} /> : action}</button>}</Panel>
}

function ActionRow({ icon, title, detail, meta, onClick }: { icon: ReactNode; title: string; detail: string; meta: string; onClick: () => void }) {
  return <button className="action-row" onClick={onClick}><span>{icon}</span><div><strong>{title}</strong><p>{detail}</p></div><em>{meta}</em><ChevronRight size={17} /></button>
}

function Bar({ label, value, text, warn }: { label: string; value: number; text: string; warn?: boolean }) {
  return <div className="bar-row"><div><span>{label}</span><strong>{text}</strong></div><div className={`bar ${warn ? 'bar-warn' : ''}`}><i style={{ width: `${value}%` }} /></div></div>
}

function World({ game, act }: PageProps) {
  const [selectedId, setSelectedId] = useState('plot-11')
  const selected = game.plots.find((item) => item.id === selectedId) ?? game.plots[0]!
  const region = game.demoCurrentRegion ?? 'aster_crown'
  return <div className="page-stack">
    <PageHeader eyebrow="THE REPUBLIC" title="World of Aster" detail="Twenty surveyed territories form the heartland of the founding nation." aside={<div className="seed-chip"><span>WORLD SEED</span><strong>ASTER-{game.seed}</strong></div>} />
    <Panel className="demo-regions">
      <SectionTitle eyebrow="SIMULATED REGIONAL DISCOVERY" title={`Visiting ${demoRegions[region].name}`} />
      <p>Take an instant simulated coach journey between the capital and its four neighbours. Fares go to the local demo treasury. Your home stays in Crown Ward.</p>
      <div className="demo-region-grid">{(Object.entries(demoRegions) as [DemoRegionCode, typeof demoRegions[DemoRegionCode]][]).map(([code, details]) => {
        const fare = demoCoachFare(region, code)
        return <article key={code}><h3>{details.name}</h3><p>{details.identity}</p><Button variant="ghost" disabled={fare === null || game.player.balanceCents < fare} onClick={() => act(() => travelDemoCoach(game, code))}>{region === code ? 'Current location' : fare === null ? 'Via Aster Crown' : `Coach · ${money(fare)}`}</Button></article>
      })}</div>
    </Panel>
    <div className="world-layout">
      <Panel className="map-panel">
        <div className="map-toolbar"><div className="map-legend">{(['farmland', 'forest', 'residential', 'industrial', 'mountain', 'wildland'] as const).map((terrain) => <span key={terrain}><i className={`legend-${terrain}`} />{terrainLabel[terrain]}</span>)}</div><small><Map size={14} /> Select a territory</small></div>
        <div className="map-frame">
          <svg viewBox="-4 -6 108 108" role="img" aria-label="Map of the Republic of Aster">
            <defs><filter id="shadow"><feDropShadow dx="0" dy="2" stdDeviation="1.2" floodOpacity=".45" /></filter><pattern id="grid" width="5" height="5" patternUnits="userSpaceOnUse"><path d="M 5 0 L 0 0 0 5" fill="none" stroke="rgba(255,255,255,.025)" strokeWidth=".2" /></pattern></defs>
            <rect x="-4" y="-6" width="108" height="108" fill="#0b1513" /><rect x="-4" y="-6" width="108" height="108" fill="url(#grid)" />
            {game.plots.map((plot) => <polygon key={plot.id} points={plot.points} className={`land land-${plot.terrain} ${selected.id === plot.id ? 'selected' : ''} ${plot.owner === game.player.name ? 'owned' : ''}`} onClick={() => setSelectedId(plot.id)} tabIndex={0} role="button" aria-label={`${plot.name}, ${terrainLabel[plot.terrain]}`} onKeyDown={(event) => event.key === 'Enter' && setSelectedId(plot.id)} />)}
            <path d="M 63 -7 C 55 11, 70 19, 63 35 S 54 63, 64 108" className="river-path" />
            <path d="M 7 62 C 25 54, 40 61, 61 58 S 83 55, 104 46" className="road-path" />
            <g className="capital-marker"><circle cx="11" cy="57" r="2.2" /><path d="M11 52.5v9M6.5 57h9" /><text x="15" y="55">CROWN WARD</text><text x="15" y="59">CAPITAL</text></g>
          </svg>
          <div className="map-compass"><span>N</span><i /></div>
        </div>
      </Panel>
      <PlotDetails plot={selected} game={game} onBuy={() => act(() => buyPlot(game, selected.id))} />
    </div>
  </div>
}

function PlotDetails({ plot, game, onBuy }: { plot: LandPlot; game: GameState; onBuy: () => void }) {
  const Icon = plot.terrain === 'farmland' ? Sprout : plot.terrain === 'forest' ? Trees : plot.terrain === 'industrial' ? Factory : plot.terrain === 'mountain' ? Pickaxe : Building2
  return <Panel className="plot-detail"><div className={`plot-hero plot-${plot.terrain}`}><Icon size={32} /><span>{terrainLabel[plot.terrain]}</span></div><div className="plot-content"><span className="eyebrow">TERRITORY {plot.id.replace('plot-', '').padStart(2, '0')}</span><h2>{plot.name}</h2><p>{plot.terrain === 'river' ? 'A protected water corridor supporting settlement and industry.' : `Surveyed ${terrainLabel[plot.terrain].toLowerCase()} with ${plot.yield}% estimated productive yield.`}</p><dl><div><dt>Ownership</dt><dd>{plot.owner ?? 'Public land'}</dd></div><div><dt>Primary resource</dt><dd>{plot.resource ?? 'None surveyed'}</dd></div><div><dt>Yield index</dt><dd>{plot.yield}</dd></div><div><dt>Deed price</dt><dd>{plot.terrain === 'river' ? 'Protected' : money(plot.priceCents)}</dd></div></dl>{plot.owner === game.player.name ? <div className="owned-seal"><ShieldCheck /> Deed held by you</div> : <Button disabled={Boolean(plot.owner) || plot.terrain === 'river'} onClick={onBuy}><HandCoins size={16} />{plot.owner ? 'Privately held' : plot.terrain === 'river' ? 'Public trust' : 'Purchase deed'}</Button>}</div></Panel>
}

function Employment({ game, act }: PageProps) {
  const current = game.businesses.find((item) => item.id === game.player.employerId)
  return <div className="page-stack"><PageHeader eyebrow="LABOUR MARKET" title="Employment exchange" detail="Choose your work freely. Your occupation is a decision, not a permanent class." aside={<div className="header-stat"><span>NATIONAL EMPLOYMENT</span><strong>88.4%</strong><small><TrendingUp size={13} /> +1.2% this week</small></div>} />
    {current && <Panel className="current-job"><div className="job-emblem"><Trees /></div><div><span className="eyebrow">CURRENT EMPLOYMENT</span><h2>{game.player.occupation}</h2><p>{current.name} · {current.ownerName}</p></div><div className="job-pay"><span>DAILY WAGE</span><strong>{money(current.wageCents)}</strong><small>{game.incomeTaxRate}% income tax</small></div><Button onClick={() => act(() => workShift(game))} disabled={game.player.lastWorkedDay === game.day}>{game.player.lastWorkedDay === game.day ? <><Check size={16} /> Shift complete</> : 'Work today’s shift'}</Button></Panel>}
    <Panel><SectionTitle eyebrow="OPEN POSITIONS" title={`${game.businesses.reduce((sum, item) => sum + item.vacancies, 0)} jobs across Aster`} /><div className="jobs-table"><div className="table-head"><span>Employer</span><span>Role</span><span>Daily wage</span><span>Openings</span><span /></div>{game.businesses.map((business) => <div className="job-row" key={business.id}><div className="company-cell"><div>{business.type === 'farm' ? <Wheat /> : business.type === 'timber' ? <Trees /> : business.type === 'quarry' ? <Pickaxe /> : <Anvil />}</div><span><strong>{business.name}</strong><small>{business.ownerName}</small></span></div><span>{business.type === 'farm' ? 'Field Steward' : business.type === 'timber' ? 'Forestry Hand' : business.type === 'quarry' ? 'Stone Cutter' : 'Foundry Worker'}</span><strong>{money(business.wageCents)}</strong><span>{business.vacancies}</span><Button variant="ghost" disabled={business.id === game.player.employerId || business.vacancies < 1} onClick={() => act(() => applyForJob(game, business.id))}>{business.id === game.player.employerId ? 'Current role' : 'Apply now'}</Button></div>)}</div></Panel>
  </div>
}

function Businesses({ game, act }: PageProps) {
  const [showForm, setShowForm] = useState(false)
  const [name, setName] = useState('')
  const [type, setType] = useState<BusinessType>('farm')
  const owned = game.businesses.filter((item) => item.ownerId === game.player.id)
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (act(() => startBusiness(game, type, name))) {
      setName('')
      setShowForm(false)
    }
  }
  return <div className="page-stack"><PageHeader eyebrow="COMMERCE REGISTRY" title="Businesses" detail="Own productive capital, employ citizens, and compete in the national market." aside={<Button onClick={() => setShowForm((value) => !value)}>{showForm ? <X size={16} /> : <Plus size={16} />}{showForm ? 'Cancel' : 'Found enterprise'}</Button>} />
    {showForm && <Panel className="business-form"><form onSubmit={submit}><div><span className="eyebrow">NEW REGISTRATION</span><h2>Found an enterprise</h2><p>A 12,000.00 SC charter fee includes the first available productive plot and 3,500 SC operating cash.</p></div><label>Business name<input value={name} onChange={(event) => setName(event.target.value)} placeholder="e.g. Rowan Provisioners" /></label><label>Industry<select value={type} onChange={(event) => setType(event.target.value as BusinessType)}><option value="farm">Agriculture · Food</option><option value="timber">Forestry · Wood</option><option value="quarry">Quarrying · Stone</option><option value="ironworks">Foundry · Iron</option></select></label><Button type="submit">Pay & register</Button></form></Panel>}
    <div className="business-summary"><Panel><span>YOUR ENTERPRISES</span><strong>{owned.length}</strong><small>{owned.length ? 'Active and producing' : 'No registered companies'}</small></Panel><Panel><span>PRIVATE EMPLOYMENT</span><strong>{game.businesses.reduce((sum, item) => sum + item.employees, 0)}</strong><small>Across {game.businesses.length} enterprises</small></Panel><Panel><span>HOURLY OUTPUT</span><strong>{game.businesses.reduce((sum, item) => sum + item.outputPerHour, 0)} units</strong><small>At current capacity</small></Panel></div>
    {owned.length > 0 && <Panel><SectionTitle eyebrow="YOUR HOLDINGS" title="Enterprise control" /><div className="owned-grid">{owned.map((business) => <div className="owned-business" key={business.id}><div className="business-banner"><Factory /><span>PLAYER OWNED</span></div><h3>{business.name}</h3><p>{business.type === 'farm' ? 'Agricultural' : business.type === 'timber' ? 'Forestry' : business.type === 'quarry' ? 'Quarrying' : 'Foundry'} operation · {business.employees} employee</p><dl><div><dt>Business cash</dt><dd>{money(business.cashCents)}</dd></div><div><dt>Finished stock</dt><dd>{business.inventory[business.output]} {business.output}</dd></div><div><dt>Hourly output</dt><dd>+{business.outputPerHour} {business.output}</dd></div><div><dt>Operating cost</dt><dd>{money(business.operatingCostCents)}/hr</dd></div></dl><Button onClick={() => act(() => sellBusinessStock(game, business.id))}>Sell finished stock</Button></div>)}</div></Panel>}
    <Panel><SectionTitle eyebrow="NATIONAL REGISTRY" title="Operating enterprises" /><div className="enterprise-grid">{game.businesses.map((business) => <article key={business.id}><div className={`industry-icon industry-${business.type}`}>{business.type === 'farm' ? <Wheat /> : business.type === 'timber' ? <Trees /> : business.type === 'quarry' ? <Pickaxe /> : <Anvil />}</div><div><span>{business.type.toUpperCase()}</span><h3>{business.name}</h3><p>{business.ownerName}</p></div><dl><div><dt>Employees</dt><dd>{business.employees}</dd></div><div><dt>Output</dt><dd>{business.outputPerHour} {business.output}/hr</dd></div><div><dt>Stock</dt><dd>{business.inventory[business.output]}</dd></div></dl></article>)}</div></Panel>
  </div>
}

function Marketplace({ game, act }: PageProps) {
  const [quantities, setQuantities] = useState<Record<ResourceKey, number>>({ food: 1, wood: 1, stone: 1, iron: 1 })
  return <div className="page-stack"><PageHeader eyebrow="ASTER EXCHANGE" title="National marketplace" detail="Every order changes real inventory, balances, supply, and the clearing price." aside={<div className="market-balance"><span>AVAILABLE BALANCE</span><strong>{money(game.player.balanceCents)}</strong></div>} />
    <div className="market-alert"><TrendingUp size={18} /><div><strong>Iron supply is under pressure</strong><span>Only {game.market.iron.stock} units remain. The price has risen {game.market.iron.changePercent}% this cycle.</span></div></div>
    <div className="market-grid">{(Object.keys(game.market) as ResourceKey[]).map((key) => { const quote = game.market[key]; const Icon = resourceIcons[key]; const quantity = quantities[key]; return <Panel className="commodity" key={key}><div className="commodity-top"><div className={`commodity-icon commodity-${key}`}><Icon /></div><div><span>RESOURCE</span><h2>{quote.name}</h2><p>{quote.description}</p></div><div className={quote.changePercent >= 0 ? 'price-change up' : 'price-change down'}>{quote.changePercent >= 0 ? <TrendingUp /> : <TrendingDown />} {quote.changePercent >= 0 ? '+' : ''}{quote.changePercent}%</div></div><div className="commodity-price"><span>MARKET PRICE</span><strong>{money(quote.priceCents)}</strong><small>per unit</small></div><div className="stock-line"><span>Exchange supply <strong>{quote.stock}</strong></span><span>You own <strong>{game.player.inventory[key]}</strong></span></div><div className="trade-controls"><label>Quantity<input type="number" min="1" max="99" value={quantity} onChange={(event) => setQuantities({ ...quantities, [key]: Math.max(1, Number(event.target.value) || 1) })} /></label><div><Button onClick={() => act(() => buyResource(game, key, quantity))}><ArrowDownLeft size={16} /> Buy · {money(quote.priceCents * quantity)}</Button><Button variant="ghost" onClick={() => act(() => sellResource(game, key, quantity))}><ArrowUpRight size={16} /> Sell</Button></div></div></Panel> })}</div>
    <Panel><SectionTitle eyebrow="YOUR LEDGER" title="Recent market activity" /><Ledger transactions={game.transactions.filter((item) => item.category === 'market').slice(0, 6)} /></Panel>
  </div>
}

function Government({ game, act }: PageProps) {
  const totalVotes = game.candidates.reduce((sum, item) => sum + item.votes, 0)
  return <div className="page-stack"><PageHeader eyebrow="THE FIRST REPUBLIC" title="Government of Aster" detail="A provisional council governs until citizens elect the nation’s first president." aside={<div className="government-seal"><Gavel /><div><span>CURRENT STATUS</span><strong>Provisional Council</strong><small>Election in 2d 11h</small></div></div>} />
    <div className="government-stats"><Panel><Landmark /><div><span>National treasury</span><strong>{money(game.treasuryCents)}</strong><small>+2.1% this cycle</small></div></Panel><Panel><BadgeDollarSign /><div><span>Income tax</span><strong>{game.incomeTaxRate}%</strong><small>Citizen earnings</small></div></Panel><Panel><Scale /><div><span>Corporate tax</span><strong>{game.corporateTaxRate}%</strong><small>Net settlements</small></div></Panel><Panel><Banknote /><div><span>Public spending</span><strong>4,280 SC</strong><small>This founding week</small></div></Panel></div>
    <Panel className="election-panel"><SectionTitle eyebrow="PRESIDENTIAL ELECTION · BALLOT OPEN" title="Choose Aster’s first president" action={<div className="turnout"><span>TURNOUT</span><strong>61.3%</strong><small>{totalVotes} ballots</small></div>} /><div className="candidate-grid">{game.candidates.map((candidate) => <article className={game.votedCandidateId === candidate.id ? 'candidate selected-candidate' : 'candidate'} key={candidate.id}><div className="candidate-head"><div className="candidate-avatar" style={{ borderColor: candidate.color, color: candidate.color }}>{candidate.initials}</div><div><span style={{ color: candidate.color }}>{candidate.party}</span><h3>{candidate.name}</h3></div>{game.votedCandidateId === candidate.id && <div className="voted-check"><Check /> VOTED</div>}</div><p>{candidate.platform}</p><div className="support"><div><span>Current support</span><strong>{candidate.support}%</strong></div><div className="bar"><i style={{ width: `${candidate.support}%`, background: candidate.color }} /></div><small>{candidate.votes} simulated + player ballots</small></div><Button variant={game.votedCandidateId ? 'ghost' : 'gold'} disabled={Boolean(game.votedCandidateId)} onClick={() => act(() => voteForCandidate(game, candidate.id))}>{game.votedCandidateId ? 'Ballot recorded' : `Vote for ${candidate.name.split(' ')[0]}`}</Button></article>)}</div><div className="simulation-note"><ShieldCheck /> All candidates and other votes are simulated demo data. Your local ballot is real within this prototype only.</div></Panel>
    <Panel><SectionTitle eyebrow="ASSEMBLY FLOOR" title="Policy proposals" /><div className="policy-list">{game.policies.map((policy) => <article key={policy.id}><div className="policy-icon"><ScrollText /></div><div><span className={`policy-status status-${policy.status.toLowerCase()}`}>{policy.status}</span><h3>{policy.title}</h3><p>{policy.summary}</p><small>Sponsored by {policy.sponsor} · Closes in {policy.closesIn}</small></div><div className="policy-support"><span>PUBLIC SUPPORT</span><strong>{policy.support}%</strong><div className="bar"><i style={{ width: `${policy.support}%` }} /></div>{policy.status === 'Voting' && <Button variant="ghost" disabled={game.votedPolicyIds.includes(policy.id)} onClick={() => act(() => voteForPolicy(game, policy.id))}>{game.votedPolicyIds.includes(policy.id) ? <><Check size={15} /> Supported</> : 'Support proposal'}</Button>}</div></article>)}</div></Panel>
  </div>
}

function News({ game }: { game: GameState }) {
  return <div className="page-stack"><PageHeader eyebrow="THE PUBLIC RECORD" title="National news" detail="An enduring history of the economy, government, and people of Aster." aside={<div className="edition"><Newspaper /><div><span>FOUNDING EDITION</span><strong>Day {game.day}, Year 1</strong></div></div>} />
    <div className="news-layout"><div className="news-feed"><article className="lead-story"><div className="lead-art"><Landmark /><span>THE REPUBLIC OF ASTER</span></div><span className="story-tag">{game.news[0]?.category}</span><h2>{game.news[0]?.headline}</h2><p>{game.news[0]?.body}</p><small>{game.news[0] && dateTime(game.news[0].at)}</small></article>{game.news.slice(1).map((item) => <article className="story" key={item.id}><div className={`story-mark tone-${item.tone}`}>{item.category === 'Economy' ? <ChartNoAxesCombined /> : item.category === 'Government' ? <Landmark /> : item.category === 'Society' ? <CircleUserRound /> : <Map />}</div><div><span>{item.category}</span><h3>{item.headline}</h3><p>{item.body}</p><small>{dateTime(item.at)}</small></div></article>)}</div><aside><Panel className="history-card"><SectionTitle eyebrow="WORLD ARCHIVE" title="Founding timeline" /><div className="timeline"><div><i /><span>Day 1 · 08:00</span><strong>The world of Aster begins</strong><p>561 simulated citizens receive founding status.</p></div><div><i /><span>Day 1 · 09:00</span><strong>National exchange opens</strong><p>Food, wood, stone and iron enter public trade.</p></div><div><i /><span>Day 1 · 12:00</span><strong>First ballot announced</strong><p>Three candidates enter the presidential race.</p></div></div></Panel><Panel className="press-card"><Newspaper /><h3>A free press needs citizens</h3><p>Player journalism, editorials, and shareable event cards are planned for the multiplayer milestone.</p></Panel></aside></div>
  </div>
}

function Profile({ game, onReset }: { game: GameState; onReset: () => void }) {
  const [confirmReset, setConfirmReset] = useState(false)
  return <div className="page-stack"><PageHeader eyebrow="CITIZEN REGISTRY" title={game.player.name} detail={`${game.player.title} · ${game.player.district}`} aside={<div className="citizen-number"><span>CITIZEN ID</span><strong>ASTER–0001</strong></div>} />
    <div className="profile-grid"><Panel className="identity-card"><div className="profile-avatar">{game.player.initials}</div><h2>{game.player.name}</h2><span>{game.player.title}</span><div className="identity-seal"><ShieldCheck /> Identity verified locally</div><dl><div><dt>Occupation</dt><dd>{game.player.occupation}</dd></div><div><dt>District</dt><dd>{game.player.district}</dd></div><div><dt>Reputation</dt><dd>{game.player.reputation}</dd></div><div><dt>Wellbeing</dt><dd>{game.player.wellbeing}%</dd></div></dl></Panel><div className="profile-main"><Panel><SectionTitle eyebrow="PERSONAL ESTATE" title="Assets & holdings" /><div className="asset-list">{game.player.assets.map((asset) => <div key={asset.id}><span className="asset-icon"><Building2 /></span><div><strong>{asset.name}</strong><small>{asset.detail}</small></div><em>{money(asset.valueCents)}</em></div>)}</div></Panel><Panel><SectionTitle eyebrow="ACCOUNT HISTORY" title="Recent transactions" /><Ledger transactions={game.transactions.slice(0, 8)} /></Panel><Panel className="danger-zone"><div><span className="eyebrow">DEVELOPMENT ONLY</span><h3>Reset local world</h3><p>Erase this browser’s prototype state and return to the deterministic founding scenario.</p></div>{confirmReset ? <div className="confirm-reset"><span>This cannot be undone.</span><Button variant="danger" onClick={onReset}>Confirm reset</Button><Button variant="ghost" onClick={() => setConfirmReset(false)}>Cancel</Button></div> : <Button variant="ghost" onClick={() => setConfirmReset(true)}><RefreshCcw size={16} /> Reset world</Button>}</Panel></div></div>
  </div>
}

function Ledger({ transactions }: { transactions: GameState['transactions'] }) {
  if (!transactions.length) return <div className="empty-state"><Package /> No transactions recorded yet.</div>
  return <div className="ledger">{transactions.map((transaction) => <div key={transaction.id}><span className={`ledger-icon ledger-${transaction.category}`}>{transaction.amountCents >= 0 ? <ArrowDownLeft /> : <ArrowUpRight />}</span><div><strong>{transaction.label}</strong><small>{dateTime(transaction.at)} · {transaction.category}</small></div><em className={transaction.amountCents >= 0 ? 'positive' : ''}>{transaction.amountCents >= 0 ? '+' : '−'}{money(Math.abs(transaction.amountCents))}</em></div>)}</div>
}

function PageHeader({ eyebrow, title, detail, aside }: { eyebrow: string; title: string; detail: string; aside?: ReactNode }) {
  return <div className="page-header"><div><span className="eyebrow">{eyebrow}</span><h1>{title}</h1><p>{detail}</p></div>{aside}</div>
}

export default App
