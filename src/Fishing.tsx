import { useRef, useState, type CSSProperties } from "react"
import { Anchor, BookOpen, Fish, MapPin, Sparkles, Waves } from "lucide-react"
import { AmbientLayer, Artwork } from "./art/Artwork"
import { fishingArtwork, fishingFrame } from "./art/scenes"
import { AnglerArtwork } from "./CitizenAvatar"
import type { PreviewAvatar } from "./domain/preview"
import { cueChoice, deterministicCatch, fishSpecies, fishingLocations, regionalProgress, speciesById, type FishingChoice, type FishingCue, type FishingRegion } from "./domain/fishing"
import "./fishing.css"

export type FishingCatch = { species_id: string; new_discovery: boolean; can_keep: boolean; kept?: boolean; catch_number?: number }
export type FishingSessionView = { id: string; location_id: FishingRegion; spot_id: string; status: "bite" | "reeling" | "caught"; cue?: FishingCue; step?: number; quality?: number; catch?: FishingCatch }
export type FishingCollectionItem = { species_id: string; first_discovered_at: string; catches: number; kept: number; best_quality: number; best_length_mm?: number | null; best_weight_g?: number | null }
export type FishingState = {
  current_region: FishingRegion
  active_journey: boolean
  kept_today: number
  daily_keep_limit: number
  show_collection_publicly: boolean
  session: FishingSessionView | null
  collection: FishingCollectionItem[]
  settled_specimen?: { length_mm: number; weight_g: number; kept: boolean; length_record: boolean; weight_record: boolean }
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
  const region = state?.session?.location_id ?? state?.current_region ?? previewRegion ?? "aster_crown"
  const location = fishingLocations[region]
  const [spot, setSpot] = useState<string | null>(null)
  const [localSession, setLocalSession] = useState<FishingSessionView | null>(null)
  const session = state ? state.session : localSession
  const selectedSpot = session?.spot_id ?? spot
  const remoteSession = Boolean(state && session && (state.active_journey || state.current_region !== region))
  const visiblePhase = session?.status ?? "ready"
  const catchData = session?.catch
  const sceneId = fishingArtwork[region]
  const frame = fishingFrame(region)
  const castPoint = selectedSpot ? frame.targets[selectedSpot] : undefined
  const position = (point: readonly [number, number]): CSSProperties => ({ left: point[0] * 100 + "%", top: point[1] * 100 + "%" })
  const caughtFish = catchData ? speciesById[catchData.species_id] : null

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
    <div className={`fishing-scene fishing-\${region} phase-\${visiblePhase}`}>
      <Artwork id={"fishing/" + sceneId} className="scene-image" fallback={<>
        <div className="fishing-sky"><i className="fishing-sun" /><i className="fishing-cloud cloud-one" /><i className="fishing-cloud cloud-two" /></div>
        <div className="fishing-horizon"><i /><i /><i /></div>
        <div className="fishing-bank" />
        <div className="fishing-water"><i className="water-glint glint-one" /><i className="water-glint glint-two" /><i className="fish-shadow shadow-one" /><i className="fish-shadow shadow-two" /></div>
      </>} />
      <AmbientLayer id={"fishing_fx/" + sceneId + "_water"} depth={3} />
      <AmbientLayer id={"fishing_fx/" + sceneId + "_air"} depth={4} />
      <div className="angler" style={{ ...position(frame.actor), bottom: "auto" }}><AnglerArtwork avatar={avatar} name={name} /></div>
      <svg className="cast-lines" viewBox="0 0 1600 900" preserveAspectRatio="none" aria-hidden="true">
        <path d={'M' + frame.rodOrigin[0] * 1600 + ' ' + frame.rodOrigin[1] * 900 + 'L' + frame.rodTip[0] * 1600 + ' ' + frame.rodTip[1] * 900} />
        {castPoint && <path className="cast-line" d={'M' + frame.rodTip[0] * 1600 + ' ' + frame.rodTip[1] * 900 + 'L' + castPoint[0] * 1600 + ' ' + castPoint[1] * 900} />}
      </svg>
      <AmbientLayer id={"fishing_fx/" + sceneId + "_foreground"} depth={8} />
      {location.spots.map((item) => <button key={item.id} className={"cast-spot" + (selectedSpot === item.id ? " selected" : "")} style={position(frame.targets[item.id]!)} disabled={Boolean(session) || busy || Boolean(state?.active_journey)} aria-label={item.name + ": " + item.hint} aria-pressed={selectedSpot === item.id} onClick={() => setSpot(item.id)}><span /><b>{item.name}</b></button>)}
      {castPoint && <div className="float" style={position(castPoint)}><Artwork id="fishing_fx/float" className="fish-float-image" fallback={<i className="fish-float-fallback" />} /></div>}
      {visiblePhase === "bite" && castPoint && <div className="bite-rings" style={position(castPoint)}><Artwork id="fishing_fx/bite_ring" className="fish-ripple-image" fallback={<><i /><i /></>} /></div>}
      <div className="scene-caption"><Waves size={16} /><span>{!session ? selectedSpot ? "Your cast is lined up." : "Choose a marked place in the water." : session.status === "bite" ? "The float dips hard — a fish is on!" : session.status === "reeling" ? cueText : caughtFish ? `${caughtFish.name} breaks the surface.` : "Watch the water."}</span></div>
    </div>
    <div className="fishing-controls" aria-live="polite">
      {!session && <><div><strong>{selectedSpot ? location.spots.find((item) => item.id === selectedSpot)?.name : "Choose a casting spot"}</strong><span>{selectedSpot ? location.spots.find((item) => item.id === selectedSpot)?.hint : "Select one in the scene or use these equivalent controls."}</span></div><div className="spot-buttons">{location.spots.map((item) => <button key={item.id} disabled={busy} aria-pressed={spot === item.id} onClick={() => setSpot(item.id)}>{item.name}</button>)}</div><button className="fish-primary" disabled={!selectedSpot || busy || Boolean(state?.active_journey)} onClick={cast}><Anchor size={17} /> Cast line</button></>}
      {remoteSession && <><strong>Return to this water to finish your session.</strong><button disabled={busy} onClick={() => void run("cancel_fishing", { p_session_id: session?.id })}>Abandon session</button></>}
      {!remoteSession && session?.status === "bite" && <><div><strong>A clear bite</strong><span>No split-second reaction needed. Hook the fish when you are ready.</span></div><button className="fish-primary bite-button" disabled={busy} onClick={() => void run("hook_fish", { p_session_id: session.id })}>Lift to hook</button></>}
      {!remoteSession && session?.status === "reeling" && <><div className="reel-readout"><span className={`cue cue-${session.cue}`}><i />{cueText}</span><small>Move {(session.step ?? 0) + 1} · line condition {session.quality ?? 100}%</small></div><div className="reel-actions"><button disabled={busy} onClick={() => reel("ease")}>Ease line <small>left run</small></button><button disabled={busy} onClick={() => reel("hold")}>Hold steady <small>calm water</small></button><button disabled={busy} onClick={() => reel("lift")}>Lift rod <small>right surge</small></button></div></>}
      {!remoteSession && session?.status === "caught" && caughtFish && <CatchReveal fishId={caughtFish.id} data={catchData!} quality={session.quality ?? 0} busy={busy} settle={(keep) => void run("settle_fishing", { p_session_id: session.id, p_keep: keep })} />}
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
  const body = fish.shape === "long" ? "M18 52 Q40 40 65 45 Q83 37 89 47 Q89 53 73 55 Q50 49 18 59Z" : fish.shape === "round" ? "M19 50 Q42 18 78 38 Q90 50 78 62 Q42 82 19 50Z" : fish.shape === "winged" ? "M16 49 Q30 30 52 18 Q58 34 73 41 Q92 48 80 57 Q60 61 52 80 Q31 69 16 49Z" : "M19 50 Q48 25 79 41 Q91 50 79 59 Q48 75 19 50Z"
  return <Artwork id={"fish/" + speciesId} className={"fish-art fish-raster" + (silhouette ? " silhouette" : "")}
    alt={silhouette ? "Undiscovered fish silhouette" : fish.name} fallback={<svg className={`fish-art fish-shape-${fish.shape} ${silhouette ? "silhouette" : ""}`} viewBox="0 0 110 100" role="img" aria-label={silhouette ? "Undiscovered fish silhouette" : fish.name}><path className="fish-tail" d="M22 50 5 31 8 50 5 69Z" /><path className="fish-body" d={body} style={{ fill: silhouette ? undefined : fish.colour }} /><path className="fish-fin" d="M48 35 61 17 67 39M50 66 66 82 69 61" style={{ fill: silhouette ? undefined : fish.accent }} /><path className="fish-pattern" d="M39 36Q46 50 39 64M54 31Q61 50 54 69" style={{ stroke: silhouette ? undefined : fish.accent }} /><circle cx="76" cy="43" r="3" /></svg>} />
}

export function FishingJournal({ collection, showPublic, onTogglePublic }: { collection: FishingCollectionItem[]; showPublic?: boolean; onTogglePublic?: (visible: boolean) => void }) {
  const [region, setRegion] = useState<FishingRegion | "all">("all")
  const [inspected, setInspected] = useState<string | null>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const records = new Map(collection.map((record) => [record.species_id, record]))
  const discovered = [...records.keys()]
  const visibleSpecies = region === "all" ? fishSpecies : fishSpecies.filter((fish) => fish.habitat.includes(region))
  const fish = inspected ? speciesById[inspected] : null
  const record = fish ? records.get(fish.id) : undefined

  return <section className="fishing-journal"><header><div><span className="eyebrow"><BookOpen size={14} /> Field journal</span><h2>Waters of Aster</h2><p>{records.size}/{fishSpecies.length} species discovered</p></div>{onTogglePublic && <label className="journal-privacy"><input type="checkbox" checked={showPublic} onChange={(event) => onTogglePublic(event.target.checked)} /> Share collection publicly</label>}</header>
    <label className="album-filter">Water <select aria-label="Filter by water" value={region} onChange={(event) => setRegion(event.target.value as FishingRegion | "all")}>
      <option value="all">All waters ({records.size}/{fishSpecies.length})</option>
      {(Object.keys(fishingLocations) as FishingRegion[]).map((id) => { const progress = regionalProgress(discovered, id); return <option key={id} value={id}>{fishingLocations[id].regionName} ({progress.found}/{progress.total})</option> })}
    </select></label>
    <div className="fish-catalogue">{visibleSpecies.map((entry, index) => {
      const caught = records.get(entry.id)
      return <button key={entry.id} className={"album-species " + (caught ? "discovered" : "unknown")}
        aria-label={caught ? "Inspect " + entry.name : "Inspect unidentified silhouette " + (index + 1)}
        onClick={() => { setInspected(entry.id); dialog.current?.showModal() }}>
        <FishArt speciesId={entry.id} silhouette={!caught} />
        <strong>{caught ? entry.name : "Undiscovered"}</strong>
        {caught && <span className={"rarity rarity-" + entry.rarity}>{entry.rarity}</span>}
        {caught?.best_length_mm && <small>Best {caught.best_length_mm / 10} cm</small>}
      </button>
    })}</div>
    <dialog ref={dialog} className="species-inspection" aria-label="Species inspection" onClose={() => setInspected(null)}>
      {fish && <><FishArt speciesId={fish.id} silhouette={!record} /><h3>{record ? fish.name : "Undiscovered species"}</h3>
        <p>{fish.habitat.map((id) => fishingLocations[id].regionName).join(" · ")}</p>
        {record ? <><span className={"rarity rarity-" + fish.rarity}>{fish.rarity}</span><p>{fish.description}</p>
          {record.catches ? <p>{record.catches} settled · {record.kept} originally kept · Best condition {record.best_quality}%</p> : <p>Identified. Settle a catch to record measurements.</p>}
          {record.best_length_mm && <p>Longest {record.best_length_mm / 10} cm · Heaviest {record.best_weight_g} g</p>}</> :
          <p>Find this fish in its habitat to identify it.</p>}</>}
      <form method="dialog"><button autoFocus className="fish-primary">Close</button></form>
    </dialog>
  </section>
}

export function FishingLocationSelector({ current, onSelect, persistent = false }: { current: FishingRegion; onSelect: (region: FishingRegion) => void; persistent?: boolean }) {
  return <section className="fishing-locations"><header><span className="eyebrow"><MapPin size={14} /> WATERS OF ASTER</span><h2>Choose a fishing location</h2><p>{persistent ? "You may fish where your citizen is present. Travel remains private and uses Aster's existing routes." : "The preview lets you sample each regional environment; nothing transfers to multiplayer."}</p></header><div>{(Object.keys(fishingLocations) as FishingRegion[]).map((region) => { const place = fishingLocations[region]; const here = region === current; return <button key={region} className={`fishing-location-card location-${region} ${here ? "current" : ""}`} onClick={() => onSelect(region)}><i><Waves /></i><span>{place.regionName}</span><strong>{place.name}</strong><small>{here ? "Current water" : persistent ? "Travel to fish here" : place.water}</small></button> })}</div></section>
}

export function PreviewFishing({ avatar, name, discovered, kept, onCatch }: { avatar: PreviewAvatar; name: string; discovered: string[]; kept: string[]; onCatch: (speciesId: string, keep: boolean) => void }) {
  const [region, setRegion] = useState<FishingRegion>("aster_crown")
  const collection = discovered.map((speciesId) => ({ species_id: speciesId, first_discovered_at: new Date(0).toISOString(), catches: 1, kept: kept.includes(speciesId) ? 1 : 0, best_quality: 100 }))
  return <div className="preview-fishing-stack"><details className="fishing-destinations"><summary>Fishing locations</summary><FishingLocationSelector current={region} onSelect={setRegion} /></details><FishingGame key={region} avatar={avatar} name={name} previewRegion={region} onPreviewCatch={onCatch} />{discovered.length > 0 && <FishingJournal collection={collection} />}</div>
}
