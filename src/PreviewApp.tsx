import { Artwork } from "./art/Artwork"
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react"
import { ArrowRight, BriefcaseBusiness, Check, CircleUserRound, Compass, House, Landmark, Map, RotateCcw, ShieldCheck, ShoppingBag, Sparkles, Users, WalletCards } from "lucide-react"
import { CitizenAvatar, avatarOptions } from "./CitizenAvatar"
import { applyPreviewAction, initialPreviewState, previewItems, previewRoom, previewJobs, previewProfessions, type PreviewAction, type PreviewAspiration, type PreviewAvatar, type PreviewItem, type PreviewJob, type PreviewState } from "./domain/preview"
import { Workplace } from "./Workplace"
import { RoomEditor, RoomView } from "./home/RoomEditor"
import { FurnitureArtwork } from "./home/HomeArt"
import { FishingJournal, PreviewFishing } from "./Fishing"
import { ambitionProgress, nextAmbitionMilestones, type AmbitionDestination } from "./domain/ambitions"

type PreviewPage = "landing" | "character" | "home" | "town" | "activities" | "people" | "life"
const STORAGE_KEY = "sovereign:px0-preview"
const money = (cents: number) => `${(cents / 100).toLocaleString("en-AU", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} SC`
const aspirations: Array<{ id: PreviewAspiration; title: string; detail: string }> = [
  { id: "home", title: "Build a beautiful home", detail: "Collect and arrange things that make your space yours." },
  { id: "business", title: "Establish a successful business", detail: "Learn the economy, then build something other citizens need." },
  { id: "explore", title: "Explore the world", detail: "Visit Aster's regions and discover what makes each one distinct." },
  { id: "friends", title: "Meet people and build friendships", detail: "Find real citizens and take part in community life." },
  { id: "collect", title: "Collect interesting possessions", detail: "Seek out useful, beautiful and limited pieces." },
  { id: "influence", title: "Become influential in society", detail: "Join public life and shape a nation run by its citizens." },
]
const nav: Array<{ id: Exclude<PreviewPage, "landing" | "character">; label: string; icon: typeof House }> = [
  { id: "home", label: "Home", icon: House }, { id: "town", label: "Town", icon: Map }, { id: "activities", label: "Activities", icon: Sparkles }, { id: "people", label: "People", icon: Users }, { id: "life", label: "My Life", icon: CircleUserRound },
]

function loadPreview(): PreviewState {
  try {
    const stored = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "null") as PreviewState | null
    const initial = initialPreviewState()
    return stored?.version === 1 ? { ...initial, ...stored, avatar: { ...initial.avatar, ...stored.avatar } } : initial
  } catch { return initialPreviewState() }
}

export function PreviewApp({ onStartPersistent, onReturning, onOpenSandbox }: { onStartPersistent: (preferences?: PreviewState) => void; onReturning: () => void; onOpenSandbox: () => void }) {
  const [state, setState] = useState(loadPreview)
  const [page, setPage] = useState<PreviewPage>(() => {
    const candidate = window.location.hash.replace("#preview-", "") as PreviewPage
    return ["landing", "character", "home", "town", "activities", "people", "life"].includes(candidate) ? candidate : loadPreview().name ? "home" : "landing"
  })
  const [moment, setMoment] = useState<{ page: PreviewPage; message: string } | null>(null)
  const act = (action: PreviewAction, feedback?: string) => {
    setState((current) => applyPreviewAction(current, action))
    if (feedback) {
      const notice = { page, message: feedback }
      setMoment(notice)
      window.setTimeout(() => setMoment((current) => current === notice ? null : current), 3200)
    }
  }
  useEffect(() => { window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state)) }, [state])
  useEffect(() => {
    const restorePage = () => {
      const candidate = window.location.hash.replace("#preview-", "") as PreviewPage
      if (["landing", "character", "home", "town", "activities", "people", "life"].includes(candidate)) setPage(candidate)
    }
    window.addEventListener("popstate", restorePage)
    return () => window.removeEventListener("popstate", restorePage)
  }, [])
  useEffect(() => {
    const nextHash = `#preview-${page}`
    if (window.location.hash !== nextHash) window.history.pushState(null, "", nextHash)
    window.scrollTo(0, 0)
  }, [page])

  if (page === "landing") return <Landing onTry={() => setPage(state.name ? "home" : "character")} onStart={() => onStartPersistent(state.name ? state : undefined)} onReturn={onReturning} />
  if (page === "character") return <CharacterCreator initial={state} onBack={() => setPage("landing")} onComplete={(identity) => { act({ type: "identity", ...identity }); setPage("home") }} />

  const steps = [Boolean(state.name), Boolean(state.job), state.worked, state.ownedItems.length > 0, Boolean(state.furnishedItem), state.discovered]
  const completed = steps.filter(Boolean).length
  return (
    <div className="preview-shell">
      <header className="preview-topbar">
        <button className="preview-brand" onClick={() => setPage("landing")}><span><Landmark size={17} /></span><strong>SOVEREIGN</strong></button>
        <div className="preview-trust"><ShieldCheck size={15} /><span>Playable preview · saved on this device</span></div>
        <button className="button button-gold" onClick={() => onStartPersistent(state)}>Start my persistent life</button>
      </header>
      <div className="preview-notice"><strong>This is a local preview.</strong> Its money and possessions cannot enter the shared multiplayer world.</div>
      <nav className="preview-nav" aria-label="Preview navigation">{nav.map(({ id, label, icon: Icon }) => <button key={id} className={page === id ? "active" : ""} onClick={() => setPage(id)}><Icon size={19} /><span>{label}</span></button>)}</nav>
      <main className="preview-content">
        {page === "home" && <PreviewHome state={state} completed={completed} navigate={setPage} act={act} />}
        {page === "town" && <PreviewTown state={state} act={act} />}
        {page === "activities" && <PreviewActivities state={state} navigate={setPage} act={act} />}
        {page === "people" && <PreviewPeople onStart={() => onStartPersistent(state)} />}
        {page === "life" && <PreviewLife state={state} act={act} navigate={setPage} onStart={() => onStartPersistent(state)} onReset={() => { act({ type: "reset" }); setPage("landing") }} />}
      </main>
      <button className="sandbox-link" onClick={onOpenSandbox}>Open development sandbox</button>
      {moment?.page === page && <div className="preview-moment" role="status"><Check size={18} />{moment.message}</div>}
    </div>
  )
}

function Landing({ onTry, onStart, onReturn }: { onTry: () => void; onStart: () => void; onReturn: () => void }) {
  return <main className="px-landing">
    <header><div className="preview-brand"><span><Landmark size={18} /></span><strong>SOVEREIGN</strong></div><button className="text-link" onClick={onReturn}>Returning citizen? Sign in</button></header>
    <section className="px-hero">
      <div className="px-hero-copy"><p className="eyebrow">A MULTIPLAYER LIFE & SOCIETY SIMULATION</p><h1>Your life.<br />Your ambitions.<br /><em>Your world.</em></h1><p>Build a home, find your calling, make friends and become part of a living nation shaped by real players.</p><div className="px-actions"><button className="button button-gold" onClick={onTry}>Try the playable preview <ArrowRight size={17} /></button><button className="button button-ghost" onClick={onStart}>Start a persistent life</button></div><small>No account needed to try · about 10 minutes · progress stays on this device</small></div>
      <LandingScene />
    </section>
    <section className="px-paths"><article><House /><strong>Make a life</strong><span>A home, a career, possessions and goals that reflect you.</span></article><article><Users /><strong>Find your people</strong><span>Real citizens, friendships, visits and community occasions.</span></article><article><Compass /><strong>Shape your story</strong><span>Explore regions, build a business or take part in public life.</span></article></section>
    <footer><span>Multiplayer activity comes from real people or is clearly labelled as system activity.</span><button onClick={onReturn}>Sign in to an existing character</button></footer>
  </main>
}

export function LandingScene() {
  return <div className="px-hero-world" aria-label="Illustration of a citizen at home in Aster"><Artwork id="landing/shared_nation" eager className="scene-image hero-raster" fallback={<><div className="hero-sun" /><div className="hero-hill hill-a" /><div className="hero-hill hill-b" /><div className="hero-house"><i /><span /><b /></div><CitizenAvatar avatar={initialPreviewState().avatar} name="A citizen of Aster" /></>} /><div className="hero-caption"><span>A place to call yours</span><strong>One shared nation. Many possible lives.</strong></div></div>
}

function CharacterCreator({ initial, onBack, onComplete }: { initial: PreviewState; onBack: () => void; onComplete: (identity: { name: string; biography: string; aspiration: PreviewAspiration; avatar: PreviewAvatar }) => void }) {
  const [name, setName] = useState(initial.name)
  const [biography, setBiography] = useState(initial.biography)
  const [aspiration, setAspiration] = useState(initial.aspiration)
  const [avatar, setAvatar] = useState(initial.avatar)
  const update = <K extends keyof PreviewAvatar>(key: K, value: PreviewAvatar[K]) => setAvatar({ ...avatar, [key]: value })
  const submit = (event: FormEvent) => { event.preventDefault(); if (name.trim().length >= 2) onComplete({ name, biography, aspiration, avatar }) }
  return <main className="character-page"><button className="text-link" onClick={onBack}>← Back to Sovereign</button><form onSubmit={submit}>
    <section className="character-preview"><p className="eyebrow">CREATE YOUR CITIZEN</p><h1>Who will you become?</h1><p>Choose a look and a direction for your first days. Nothing here gives a gameplay advantage, and you can change direction later.</p><CitizenAvatar avatar={avatar} name={name || "Your citizen"} /><div><strong>{name || "Your name"}</strong><span>New citizen of Aster</span></div></section>
    <section className="character-form"><label>Display name<input value={name} onChange={(event) => setName(event.target.value)} minLength={2} maxLength={32} required placeholder="What should citizens call you?" /></label><label>A little about you <span>Optional</span><textarea value={biography} onChange={(event) => setBiography(event.target.value)} maxLength={180} placeholder="What are you curious about?" /></label>
      <fieldset><legend>Appearance</legend>{(Object.keys(avatarOptions) as Array<keyof PreviewAvatar>).map((key) => <div className="avatar-option-row" key={key}><span>{key.replace(/([A-Z])/g, " $1")}</span><div>{avatarOptions[key].map((value) => <button type="button" key={value} className={avatar[key] === value ? "selected" : ""} onClick={() => update(key, value as never)} aria-pressed={avatar[key] === value}>{value}</button>)}</div></div>)}</fieldset>
      <fieldset><legend>What draws you to Aster?</legend><div className="aspiration-grid">{aspirations.map((item) => <button type="button" key={item.id} className={aspiration === item.id ? "selected" : ""} onClick={() => setAspiration(item.id)}><strong>{item.title}</strong><span>{item.detail}</span></button>)}</div></fieldset>
      <button className="button button-gold character-submit">Meet my citizen <ArrowRight size={17} /></button>
    </section>
  </form></main>
}

function PreviewHome({ state, completed, navigate, act }: { state: PreviewState; completed: number; navigate: (page: PreviewPage) => void; act: (action: PreviewAction, feedback?: string) => void }) {
  const aspiration = aspirations.find((item) => item.id === state.aspiration)!
  const next = !state.job ? { title: "Find your first calling", detail: "Compare three jobs and choose what matters to you.", action: "See local jobs", page: "activities" as PreviewPage } : !state.worked ? { title: "Complete your first shift", detail: `${previewJobs[state.job].name} is ready for you.`, action: "Go to work", page: "activities" as PreviewPage } : !state.ownedItems.length ? { title: "Choose something for your room", detail: "Your first pay makes a personal possession easy to reach.", action: "Browse affordable finds", page: "life" as PreviewPage } : !state.furnishedItem ? { title: "Make the apartment yours", detail: "Place your new possession in the room.", action: "Furnish my home", page: "life" as PreviewPage } : { title: "See what is happening nearby", detail: "Discover a place, opportunity or community occasion.", action: "Visit town", page: "town" as PreviewPage }
  return <><section className="preview-welcome"><div><p className="eyebrow">YOUR FIRST MORNING IN ASTER</p><h1>Welcome home, {state.name}.</h1><p>This little apartment is yours in the preview. Start with one choice, then watch your life take shape.</p><div className="aspiration-chip"><Compass size={16} /><span><small>Your aspiration</small><strong>{aspiration.title}</strong></span></div></div><CitizenAvatar avatar={state.avatar} name={state.name} /></section>
    <section className="preview-dashboard"><div className="preview-room-card"><div className="section-heading"><div><p className="eyebrow">MY HOME</p><h2>Starter Apartment</h2></div></div>
      <RoomView title="Starter Apartment" inventory={roomInventory(state)} placements={previewRoom(state)} style={state.roomStyle} />
      <button className="text-link" onClick={() => navigate("life")}>Enter my apartment →</button></div>
      {!state.skipped && <div className="first-journey"><div className="journey-progress"><span style={{ width: `${completed / 6 * 100}%` }} /></div><small>FIRST-DAY JOURNEY · {completed}/6</small><h2>{next.title}</h2><p>{next.detail}</p><button className="button button-gold" onClick={() => navigate(next.page)}>{next.action}<ArrowRight size={16} /></button><button className="text-link" onClick={() => act({ type: "skip" }, "Guidance hidden. Everything remains available in the five main destinations.")}>Skip first-day guidance</button></div>}
    </section>
    {state.worked && <section className="away-summary"><strong>Since you arrived</strong><span>You earned your first pay{state.ownedItems[0] ? ` and chose ${previewItems[state.ownedItems[0]].name.toLowerCase()}` : ""}. These are preview events from your own actions.</span></section>}</>
}

function PreviewActivities({ state, navigate, act }: { state: PreviewState; navigate: (page: PreviewPage) => void; act: (action: PreviewAction, feedback?: string) => void }) {
  const wage = state.job ? previewJobs[state.job].wageCents : 0
  const tax = Math.ceil(wage * 1200 / 10000)
  return <section className="preview-page"><PageIntro eyebrow="THINGS TO DO" title="Choose how to spend your day" detail="Work is one part of life. In the persistent world, activities, trade, business and public life all connect." />
    {!state.worked && <div className="job-grid" aria-label="Simulated workplace training">
      {(Object.keys(previewJobs) as PreviewJob[]).map((job) => <button key={job} aria-pressed={state.job === job} className={state.job === job ? "selected" : ""} onClick={() => act({ type: "job", job })}>
        <span>Preview training</span><strong>{previewJobs[job].role}</strong><small>{money(previewJobs[job].wageCents)} gross · {previewJobs[job].note}</small>
      </button>)}
    </div>}
    {state.job && <Workplace key={state.job} profession={previewProfessions[state.job]} avatar={state.avatar} name={state.name}
      receipt={state.worked ? { gross_cents: wage, tax_cents: tax, net_cents: wage - tax, plan: state.workPlan } : null}
      submit={(plan) => act({ type: "work", plan })} />}
    <div className="preview-fishing-intro"><span className="eyebrow">PLAYABLE LEISURE</span><h2>Fish the Crown River</h2><p>Choose a place in the water, watch the float, read the fish and decide whether to keep your discovery.</p></div>
    <PreviewFishing avatar={state.avatar} name={state.name} discovered={state.fishingDiscovered} kept={state.fishingKept} onCatch={(speciesId, keep) => act({ type: "fish", speciesId, keep }, keep ? "Catch kept in your preview inventory." : "Fish released; discovery recorded.")} />
    <div className="activity-grid"><article><ShoppingBag /><strong>Find something personal</strong><span>Affordable pieces for your first room.</span><button onClick={() => navigate("life")}>Visit the shop →</button></article><article><Map /><strong>Explore nearby</strong><span>See what makes each Aster region useful.</span><button onClick={() => navigate("town")}>Open the map →</button></article><article><Users /><strong>Meet the community</strong><span>Social activity is never filled with invented players.</span><button onClick={() => navigate("people")}>How people work →</button></article></div>
  </section>
}

function PreviewLife({ state, act, navigate, onStart, onReset }: { state: PreviewState; navigate: (page: PreviewPage) => void; act: (action: PreviewAction, feedback?: string) => void; onStart: () => void; onReset: () => void }) {
  const shop = useRef<HTMLDetailsElement>(null)
  const [decorateRequest, setDecorateRequest] = useState(0)
  const previewTargets: Partial<Record<AmbitionDestination, () => void>> = {
    furnishings: () => { if (shop.current) { shop.current.open = true; shop.current.scrollIntoView({ block: "start" }) } },
    decorate: () => setDecorateRequest((request) => request + 1),
    employment: () => navigate("activities"),
    fishing: () => navigate("activities"),
    travel: () => navigate("town"),
    friends: () => navigate("people"),
    people: () => navigate("people"),
  }
  const ambition = ambitionProgress(state.aspiration, {
    hasJob: Boolean(state.job), shifts: state.worked ? 1 : 0, possessions: state.ownedItems.length,
    placedItems: previewRoom(state).length, regionsVisited: state.discovered ? 2 : 1,
    fishDiscovered: state.fishingDiscovered.length, friends: 0, ownsUpgradedHome: false,
    ownsBusiness: false, completedCollections: 0, reputation: 0,
  })
  return <section className="preview-page"><PageIntro eyebrow="CHARACTER, HOME & GOALS" title="My Life" detail="Your home, identity and chosen direction come first. Advanced property and collection management stays out of the way until it matters." />
    <div className="life-summary"><CitizenAvatar compact avatar={state.avatar} name={state.name} /><div><span className="eyebrow">{state.name}</span><h2>{aspirations.find((item) => item.id === state.aspiration)?.title}</h2><p>{state.biography || "A new citizen deciding what comes next."}</p></div><div><small>Your money</small><strong>{money(state.balanceCents)}</strong></div></div>
    <section className="ambition-panel"><header><div><span className="eyebrow">CURRENT AMBITION</span><h2>{ambition.title}</h2><p>{ambition.summary}</p></div><strong>{ambition.milestones.filter((item) => item.complete).length}/{ambition.milestones.length}</strong></header>
      <div className="ambition-steps">{nextAmbitionMilestones(ambition).map((item) => <article key={item.code} className={item.complete ? "complete" : ""}><i>{item.complete ? "✓" : "→"}</i><span><strong>{item.title}</strong><small>{item.detail}</small>{!item.complete && <button type="button" className="text-link" onClick={previewTargets[item.target] ?? onStart}>{previewTargets[item.target] ? "Open" : "Continue in multiplayer"}</button>}</span></article>)}</div>
      <small>Change direction at any time. Progress comes from what you actually do—there is no separate XP or reward currency.</small>
    </section>
    <RoomEditor key={decorateRequest} initialOpen={decorateRequest > 0} title="Starter Apartment" subtitle="Crown Ward · saved on this device"
      inventory={roomInventory(state)} initialPlacements={previewRoom(state)} initialStyle={state.roomStyle}
      onSave={(placements, style) => {
        const update = { type: "save_room", placements, style } as const
        if (applyPreviewAction(state, update) === state) return false
        act(update, "Room saved on this device.")
        return true
      }} />
    <details className="life-focus preview-furnishings" ref={shop}><summary>Town furnishings</summary>
      <p>{state.worked ? "Affordable first pieces." : "Complete a shift to unlock this preview shop."}</p>
      <div className="shop-grid">{(Object.keys(previewItems) as PreviewItem[]).map((id) => {
        const item = previewItems[id]
        const owned = state.ownedItems.includes(id)
        return <article key={id}><div className="home-shop-art"><FurnitureArtwork assetId={item.assetId} /></div>
          <h3>{item.name}</h3><strong>{money(item.priceCents)}</strong>
          <button className="button button-ghost" disabled={!state.worked || owned || state.balanceCents < item.priceCents}
            onClick={() => act({ type: "buy", item: id }, `${item.name} is now yours.`)}>
            {owned ? "Yours" : !state.worked ? "Earn your first pay" : "Buy furnishing"}
          </button>
        </article>
      })}</div>
    </details>
    {state.fishingDiscovered.length > 0 && <FishingJournal collection={state.fishingDiscovered.map((speciesId) => ({ species_id: speciesId, first_discovered_at: new Date(0).toISOString(), catches: 1, kept: state.fishingKept.includes(speciesId) ? 1 : 0, best_quality: 100 }))} />}
    {state.furnishedItem && <section className="next-ambition"><Sparkles /><div><span className="eyebrow">A REASON TO CONTINUE</span><h2>{aspirations.find((item) => item.id === state.aspiration)?.title}</h2><p>Your preview has reached its first personal reward. A persistent citizen begins with the same founding fund and starter home, then joins a world of real ownership and real people.</p></div><button className="button button-gold" onClick={onStart}>Carry my look into registration</button></section>}
    <button className="text-link reset-preview" onClick={onReset}><RotateCcw size={14} /> Reset local preview</button>
  </section>
}

function PreviewTown({ state, act }: { state: PreviewState; act: (action: PreviewAction, feedback?: string) => void }) {
  return <section className="preview-page"><PageIntro eyebrow="EXPLORE ASTER" title="A nation made of distinct places" detail="Regions change what you can find and who you might meet. This preview shows documented places and system opportunities, not invented crowds." />
    <div className="region-map"><Artwork id="regions/regional_map" className="scene-image" /><div className="map-road" /><button className="region crown"><i /><strong>Aster Crown</strong><span>Your home · library · civic life</span></button><button className="region willow"><i /><strong>Willowmere</strong><span>Gardens · food · open valley</span></button><button className="region green"><i /><strong>Greenweald</strong><span>Forest · furniture · craft</span></button></div>
    <div className="town-discovery"><Compass /><div><span className="eyebrow">NEARBY DISCOVERY</span><h2>Open studio afternoon</h2><p>A system-guided preview of Greenweald's furniture trade. In multiplayer, community events always name their real organiser and attendance.</p></div><button className="button button-gold" disabled={state.discovered} onClick={() => act({ type: "discover" }, "Greenweald added to your next-places list.")}>{state.discovered ? "Discovered" : "Save as my next outing"}</button></div>
  </section>
}

function PreviewPeople({ onStart }: { onStart: () => void }) { return <section className="preview-page"><PageIntro eyebrow="PEOPLE OF ASTER" title="A social world without fake neighbours" detail="The local preview does not invent citizens, friendships or demand. Those belong to the persistent shared nation." /><div className="honest-empty"><Users /><h2>Meet real citizens in multiplayer</h2><p>Public profiles, friendships, home visits, gifts, parties and discussions are created by real accounts. System services are labelled, and private balances and locations stay private.</p><button className="button button-gold" onClick={onStart}>Start a persistent life</button></div></section> }

function PageIntro({ eyebrow, title, detail }: { eyebrow: string; title: string; detail: string }) { return <header className="preview-page-header"><span className="eyebrow">{eyebrow}</span><h1>{title}</h1><p>{detail}</p></header> }
function roomInventory(state: PreviewState) {
  return state.ownedItems.map((id) => ({
    instanceId: id, name: previewItems[id].name, visualStyle: previewItems[id].assetId, slot: previewItems[id].slot,
  }))
}
