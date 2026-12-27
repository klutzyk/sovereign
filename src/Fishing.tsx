import { useEffect, useMemo, useState, type CSSProperties } from "react"
import { Anchor, BookOpen, Check, Fish, MapPin, Sparkles, Waves } from "lucide-react"
import { CitizenAvatar } from "./CitizenAvatar"
import type { PreviewAvatar } from "./domain/preview"
import { cueChoice, deterministicCatch, fishSpecies, fishingLocations, regionalProgress, speciesById, type FishingChoice, type FishingCue, type FishingRegion } from "./domain/fishing"
import "./fishing.css"

export type FishingCatch = { species_id: string; new_discovery: boolean; can_keep: boolean; kept?: boolean; catch_number?: number }
export type FishingSessionView = { id: string; location_id: FishingRegion; spot_id: string; status: "bite" | "reeling" | "caught"; cue?: FishingCue; step?: number; quality?: number; catch?: FishingCatch }
export type FishingCollectionItem = { species_id: string; first_discovered_at: string; catches: number; kept: number; best_quality: number }
export type FishingState = {
  current_region: FishingRegion
  active_journey: boolean
  kept_today: number
  daily_keep_limit: number
  show_collection_publicly: boolean
  session: FishingSessionView | null
  collection: FishingCollectionItem[]
}

type GameProps = {
  avatar: PreviewAvatar
  name: string
  state?: FishingState
  busy?: boolean
  onAction?: (name: string, args: Record<string, unknown>) => Promise<boolean>
  onPreviewCatch?: (speciesId: string, kept: boolean) => void
  previewRegion?: FishingRegion
}

export function FishingGame({ avatar, name, state, busy = false, onAction, onPreviewCatch, previewRegion }: GameProps) {
  const region = state?.current_region ?? previewRegion ?? "aster_crown"
  const location = fishingLocations[region]
  const [spot, setSpot] = useState<string | null>(null)
  const [localSession, setLocalSession] = useState<FishingSessionView | null>(null)
  const [castMoving, setCastMoving] = useState(false)
  const session = state ? state.session : localSession
  const selectedSpot = session?.spot_id ?? spot
  const visiblePhase = session?.status ?? (castMoving ? "bite" : "ready")
  const catchData = session?.catch
  const caughtFish = catchData ? speciesById[catchData.species_id] : null

  useEffect(() => {
    if (!session || session.status !== "bite") return
    setCastMoving(true)
    const timer = window.setTimeout(() => setCastMoving(false), 850)
    return () => window.clearTimeout(timer)
  }, [session?.id, session?.status])

  const run = async (name: string, args: Record<string, unknown>) => {
    if (onAction) return onAction(name, args)
    if (name === "begin_fishing") {
      const fish = deterministicCatch(region, String(args.p_spot_id), 7)
      setLocalSession({ id: "preview-tutorial", location_id: region, spot_id: String(args.p_spot_id), status: "bite", step: 0, quality: 100, catch: { species_id: fish.id, new_discovery: true, can_keep: true } })
    } else if (name === "hook_fish") {
      const current = localSession
      const fish = current?.catch ? speciesById[current.catch.species_id] : undefined
      if (current?.catch && fish) setLocalSession({ ...current, status: "reeling", cue: fish.pattern[0]!, step: 0 })
    } else if (name === "reel_fish") {
      const current = localSession
      if (!current?.catch || current.status !== "reeling") return false
      const fish = speciesById[current.catch.species_id]
      if (!fish) return false
      const correct = cueChoice[current.cue!] === args.p_choice
      const next = (current.step ?? 0) + 1
      setLocalSession(next >= fish.pattern.length ? { ...current, status: "caught", cue: undefined, step: next, quality: Math.max(50, (current.quality ?? 100) - (correct ? 0 : 15)) } : { ...current, cue: fish.pattern[next]!, step: next, quality: Math.max(50, (current.quality ?? 100) - (correct ? 0 : 15)) })
    } else if (name === "settle_fishing") {
      if (localSession?.catch) onPreviewCatch?.(localSession.catch.species_id, Boolean(args.p_keep))
      setLocalSession(null)
      setSpot(null)
    } else if (name === "cancel_fishing") {
      setLocalSession(null)
      setSpot(null)
    }
    return true
  }

  const cast = () => selectedSpot && void run("begin_fishing", { p_spot_id: selectedSpot })
  const reel = (choice: FishingChoice) => void run("reel_fish", { p_session_id: session?.id, p_choice: choice })
  const cueText = session?.cue === "left" ? "The fish runs left — ease the line" : session?.cue === "right" ? "It surges right — lift the rod" : "The line steadies — hold the tension"

  return <section className="fishing-game" aria-label={`Fishing at ${location.name}`}>
    <header className="fishing-game-head"><div><span className="eyebrow"><MapPin size={13} /> {location.regionName}</span><h2>{location.name}</h2><p>{location.description}</p></div><div className="fishing-limit"><Fish size={18} /><span><small>Economic catch</small><strong>{state ? `${state.kept_today}/${state.daily_keep_limit} kept today` : "Tutorial catch"}</strong></span></div></header>
    <div className={`fishing-scene fishing-${region} phase-${visiblePhase}`}>
      <div className="fishing-sky"><i className="fishing-sun" /><i className="fishing-cloud cloud-one" /><i className="fishing-cloud cloud-two" /></div>
      <div className="fishing-horizon"><i /><i /><i /></div>
      <div className="fishing-bank" />
      <div className="fishing-water"><i className="water-glint glint-one" /><i className="water-glint glint-two" /><i className="fish-shadow shadow-one" /><i className="fish-shadow shadow-two" /></div>
      <div className="angler"><CitizenAvatar avatar={avatar} name={name} compact /><i className="rod" /><i className="line" style={{ "--cast-x": `${location.spots.find((item) => item.id === selectedSpot)?.x ?? 52}%`, "--cast-y": `${location.spots.find((item) => item.id === selectedSpot)?.y ?? 62}%` } as CSSProperties} /></div>
      {location.spots.map((item) => <button key={item.id} className={`cast-spot ${selectedSpot === item.id ? "selected" : ""}`} style={{ left: `${item.x}%`, top: `${item.y}%` }} disabled={Boolean(session) || busy} aria-label={`${item.name}: ${item.hint}`} aria-pressed={selectedSpot === item.id} onClick={() => setSpot(item.id)}><span /><b>{item.name}</b></button>)}
      {selectedSpot && <div className="float" style={{ left: `${location.spots.find((item) => item.id === selectedSpot)?.x}%`, top: `${location.spots.find((item) => item.id === selectedSpot)?.y}%` }}><i /></div>}
      {visiblePhase === "bite" && <div className="bite-rings" style={{ left: `${location.spots.find((item) => item.id === selectedSpot)?.x}%`, top: `${location.spots.find((item) => item.id === selectedSpot)?.y}%` }}><i /><i /></div>}
      <div className="scene-caption"><Waves size={16} /><span>{!session ? selectedSpot ? "Your cast is lined up." : "Choose a marked place in the water." : session.status === "bite" ? "The float dips hard — a fish is on!" : session.status === "reeling" ? cueText : caughtFish ? `${caughtFish.name} breaks the surface.` : "Watch the water."}</span></div>
    </div>
    <div className="fishing-controls" aria-live="polite">
      {!session && <><div><strong>{selectedSpot ? location.spots.find((item) => item.id === selectedSpot)?.name : "Choose a casting spot"}</strong><span>{selectedSpot ? location.spots.find((item) => item.id === selectedSpot)?.hint : "Select one in the scene or use these equivalent controls."}</span></div><div className="spot-buttons">{location.spots.map((item) => <button key={item.id} disabled={busy} aria-pressed={spot === item.id} onClick={() => setSpot(item.id)}>{item.name}</button>)}</div><button className="fish-primary" disabled={!selectedSpot || busy || Boolean(state?.active_journey)} onClick={cast}><Anchor size={17} /> Cast line</button></>}
      {session?.status === "bite" && <><div><strong>A clear bite</strong><span>No split-second reaction needed. Hook the fish when you are ready.</span></div><button className="fish-primary bite-button" disabled={busy} onClick={() => void run("hook_fish", { p_session_id: session.id })}>Lift to hook</button></>}
      {session?.status === "reeling" && <><div className="reel-readout"><span className={`cue cue-${session.cue}`}><i />{cueText}</span><small>Move {(session.step ?? 0) + 1} · line condition {session.quality ?? 100}%</small></div><div className="reel-actions"><button disabled={busy} onClick={() => reel("ease")}>Ease line <small>left run</small></button><button disabled={busy} onClick={() => reel("hold")}>Hold steady <small>calm water</small></button><button disabled={busy} onClick={() => reel("lift")}>Lift rod <small>right surge</small></button></div></>}
      {session?.status === "caught" && caughtFish && <CatchReveal fishId={caughtFish.id} data={catchData!} quality={session.quality ?? 0} busy={busy} settle={(keep) => void run("settle_fishing", { p_session_id: session.id, p_keep: keep })} />}
    </div>
  </section>
}

function CatchReveal({ fishId, data, quality, busy, settle }: { fishId: string; data: FishingCatch; quality: number; busy: boolean; settle: (keep: boolean) => void }) {
  const fish = speciesById[fishId]
  if (!fish) return null
  return <div className="catch-reveal"><div className="catch-art"><FishArt speciesId={fish.id} /><span>{data.new_discovery && <><Sparkles size={15} /> New discovery</>}</span></div><div><span className={`rarity rarity-${fish.rarity}`}>{fish.rarity}</span><h3>{fish.name}</h3><p>{fish.description}</p><small>Line condition {quality}% · Discovery stays in your journal whether kept or released.</small></div><div className="catch-actions"><button className="fish-primary" disabled={busy || !data.can_keep} onClick={() => settle(true)}>{data.can_keep ? "Keep catch" : "Keep limit reached"}</button><button disabled={busy} onClick={() => settle(false)}>Release gently</button></div></div>
}

export function FishArt({ speciesId, silhouette = false }: { speciesId: string; silhouette?: boolean }) {
  const fish = speciesById[speciesId]
  if (!fish) return null
  const body = fish.shape === "long" ? "M18 50 Q42 26 78 41 Q91 50 78 59 Q42 74 18 50Z" : fish.shape === "round" ? "M19 50 Q42 18 78 38 Q90 50 78 62 Q42 82 19 50Z" : fish.shape === "winged" ? "M20 49 Q48 13 79 43 Q91 50 78 57 Q45 86 20 49Z" : "M19 50 Q48 25 79 41 Q91 50 79 59 Q48 75 19 50Z"
  return <svg className={`fish-art fish-shape-${fish.shape} ${silhouette ? "silhouette" : ""}`} viewBox="0 0 110 100" role="img" aria-label={silhouette ? "Undiscovered fish silhouette" : fish.name}><path className="fish-tail" d="M22 50 5 31 8 50 5 69Z" /><path className="fish-body" d={body} style={{ fill: silhouette ? undefined : fish.colour }} /><path className="fish-fin" d="M48 35 61 17 67 39M50 66 66 82 69 61" style={{ fill: silhouette ? undefined : fish.accent }} /><path className="fish-pattern" d="M39 36Q46 50 39 64M54 31Q61 50 54 69" style={{ stroke: silhouette ? undefined : fish.accent }} /><circle cx="76" cy="43" r="3" /></svg>
}

export function FishingJournal({ collection, showPublic, onTogglePublic }: { collection: FishingCollectionItem[]; showPublic?: boolean; onTogglePublic?: (visible: boolean) => void }) {
  const discovered = useMemo(() => collection.map((item) => item.species_id), [collection])
  const [region, setRegion] = useState<FishingRegion | "all">(() => {
    const latest = collection[0] && speciesById[collection[0].species_id]
    return latest?.habitat[0] ?? "all"
  })
  const visibleSpecies = region === "all" ? fishSpecies : fishSpecies.filter((fish) => fish.habitat.includes(region))
  return <section className="fishing-journal"><header><div><span className="eyebrow"><BookOpen size={14} /> FIELD JOURNAL</span><h2>Waters of Aster</h2><p>Discovery is permanent. Keeping, gifting or selling a particular catch never removes its entry.</p></div>{onTogglePublic && <label className="journal-privacy"><input type="checkbox" checked={showPublic} onChange={(event) => onTogglePublic(event.target.checked)} /> Share collection totals publicly</label>}</header>
    <div className="journal-filter" aria-label="Filter fishing journal"><button aria-pressed={region === "all"} onClick={() => setRegion("all")}><span>All waters</span><strong>{discovered.length}/{fishSpecies.length}</strong></button>{(Object.keys(fishingLocations) as FishingRegion[]).map((id) => { const progress = regionalProgress(discovered, id); return <button key={id} aria-pressed={region === id} onClick={() => setRegion(id)}><span>{fishingLocations[id].regionName}</span><strong>{progress.found}/{progress.total}</strong><i><b style={{ width: `${progress.found / progress.total * 100}%` }} /></i></button> })}</div>
    <p className="journal-count">Showing {visibleSpecies.length} species · {visibleSpecies.filter((fish) => discovered.includes(fish.id)).length} discovered</p>
    <div className="fish-catalogue">{visibleSpecies.map((fish) => { const record = collection.find((item) => item.species_id === fish.id); return <article key={fish.id} className={record ? "discovered" : "unknown"}><FishArt speciesId={fish.id} silhouette={!record} /><span className={`rarity rarity-${fish.rarity}`}>{record ? fish.rarity : "undiscovered"}</span><h3>{record ? fish.name : "Unknown species"}</h3><p>{record ? fish.description : `${fishingLocations[fish.habitat[0]!].regionName} · silhouette not yet identified`}</p>{record && <small><Check size={12} /> {record.catches} caught · {record.kept} kept · personal best {record.best_quality}%</small>}</article> })}</div>
  </section>
}

export function FishingLocationSelector({ current, onSelect, persistent = false }: { current: FishingRegion; onSelect: (region: FishingRegion) => void; persistent?: boolean }) {
  return <section className="fishing-locations"><header><span className="eyebrow"><MapPin size={14} /> WATERS OF ASTER</span><h2>Choose a fishing location</h2><p>{persistent ? "You may fish where your citizen is present. Travel remains private and uses Aster's existing routes." : "The preview lets you sample each regional environment; nothing transfers to multiplayer."}</p></header><div>{(Object.keys(fishingLocations) as FishingRegion[]).map((region) => { const place = fishingLocations[region]; const here = region === current; return <button key={region} className={`fishing-location-card location-${region} ${here ? "current" : ""}`} onClick={() => onSelect(region)}><i><Waves /></i><span>{place.regionName}</span><strong>{place.name}</strong><small>{here ? "Current water" : persistent ? "Travel to fish here" : place.water}</small></button> })}</div></section>
}

export function PreviewFishing({ avatar, name, discovered, kept, onCatch }: { avatar: PreviewAvatar; name: string; discovered: string[]; kept: string[]; onCatch: (speciesId: string, keep: boolean) => void }) {
  const [region, setRegion] = useState<FishingRegion>("aster_crown")
  const collection = discovered.map((speciesId) => ({ species_id: speciesId, first_discovered_at: new Date(0).toISOString(), catches: 1, kept: kept.includes(speciesId) ? 1 : 0, best_quality: 100 }))
  return <div className="preview-fishing-stack"><FishingLocationSelector current={region} onSelect={setRegion} /><FishingGame key={region} avatar={avatar} name={name} previewRegion={region} onPreviewCatch={onCatch} />{discovered.length > 0 && <FishingJournal collection={collection} />}</div>
}
