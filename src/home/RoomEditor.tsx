import { useEffect, useRef, useState, type CSSProperties } from "react"
import { ArrowLeft, Redo2, Save, Trash2, Undo2 } from "lucide-react"
import { footprints, legacyPlacement, placementError, roomBounds, roomStyles, type FurniturePlacement, type RoomStyleId } from "../domain/homeLayout"
import { art, FurnitureArtwork, Interior } from "./HomeArt"
import { AmbientLayer, assetById, hasRaster } from "../art/Artwork"
import { furnitureId, interiorArtwork } from "../art/scenes"
import "./room.css"

export type RoomInventoryItem = {
  instanceId: string
  name: string
  visualStyle: string
  slot?: string | null
  locked?: boolean
  lockReason?: string
}

export const staticRoomPlacements = (items: RoomInventoryItem[]) =>
  items.filter((item) => footprints[item.visualStyle]).map((item) => legacyPlacement(item.instanceId, item.visualStyle, item.slot ?? "display"))

type Layout = { placements: FurniturePlacement[]; style: RoomStyleId }
type RoomProps = Layout & { title: string; tier?: number; inventory: RoomInventoryItem[] }
const finishes: Record<RoomStyleId, string> = { sunlit: "Sunlit plaster", sage: "Willow sage", harbour: "Harbour blue", plum: "Civic plum" }
const dragType = "text/sovereign-furniture"

function geometry(x: number, y: number, tier: number) {
  const { columns, rows } = roomBounds(tier)
  return { left: 4 + x * 92 / columns, top: y < 2 ? 11 + 20 * y : 56 + (y - 2) * 42 / (rows - 2), width: 92 / columns, height: y < 2 ? 20 : 42 / (rows - 2) }
}

function stageItemStyle(item: FurniturePlacement, tier: number): CSSProperties {
  const footprint = footprints[item.assetId]
  const visual = art[item.assetId]
  if (!footprint || !visual) return {}
  const box = geometry(item.x, item.y, tier)
  const raster = assetById.get(furnitureId(item.assetId))
  const [anchorX, anchorY] = hasRaster(raster) && raster ? raster.anchor : visual.anchor
  return {
    left: `${box.left + box.width * footprint.width * anchorX}%`,
    top: `${box.top + box.height * footprint.depth * anchorY}%`,
    width: `${Math.max(box.width * footprint.width * 1.16, 10)}%`,
    height: `${visual.height}%`,
    transform: `translate(-${anchorX * 100}%, -${anchorY * 100}%)`,
    zIndex: footprint.wall ? 2 : item.assetId === "woven_rug" ? 3 : 4 + item.y + footprint.depth,
  }
}

function Scene({ title, tier = 0, inventory, placements, style, selected, select, children }: RoomProps & {
  selected?: string | null
  select?: (instanceId: string) => void
  children?: React.ReactNode
}) {
  const [inspected, inspect] = useState("")
  return <div className="home-stage" aria-label={title}>
    <Interior style={style} tier={tier} />
    {placements.filter((item) => art[item.assetId] && footprints[item.assetId]).map((item) => {
      const entry = inventory.find(({ instanceId }) => instanceId === item.instanceId)
      const name = entry?.name ?? item.assetId.replaceAll("_", " ")
      return <button key={item.instanceId} type="button" className={`home-piece ${selected === item.instanceId ? "selected" : ""}`}
        style={stageItemStyle(item, tier)} aria-label={name} title={name}
        draggable={Boolean(select) && !entry?.locked}
        onDragStart={(event) => { event.dataTransfer.setData(dragType, item.instanceId); select?.(item.instanceId) }}
        onClick={() => select && !entry?.locked ? select(item.instanceId) : inspect(name)}>
        <FurnitureArtwork assetId={item.assetId} />
      </button>
    })}
    <AmbientLayer id={"interior_fx/" + (interiorArtwork[tier] ?? interiorArtwork[0]) + "_foreground"} depth={15} />
    {inspected && !select && <output className="home-inspect">{inspected}</output>}
    {children}
  </div>
}

export function RoomView(props: RoomProps) {
  return <Scene {...props} />
}

type EditorProps = Omit<RoomProps, keyof Layout> & {
  subtitle: string
  initialPlacements: FurniturePlacement[]
  initialStyle?: RoomStyleId
  revision?: number | null
  initialOpen?: boolean
  onSave?: (placements: FurniturePlacement[], style: RoomStyleId, revision: number | null) => Promise<boolean> | boolean
}

export function RoomEditor({ title, subtitle, tier = 0, inventory, initialPlacements, initialStyle = "sunlit", revision = null, initialOpen = false, onSave }: EditorProps) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [open, setOpen] = useState(initialOpen)
  const [baseRevision, setBaseRevision] = useState<number | null>(initialOpen ? revision : null)
  const [history, setHistory] = useState<Layout[]>(() => initialOpen ? [{ placements: initialPlacements, style: initialStyle }] : [])
  const [index, setIndex] = useState(0)
  const [selection, select] = useState<string | null>(null)
  const [cursor, setCursor] = useState({ x: 0, y: 2 })
  const [message, setMessage] = useState("")
  const [saving, setSaving] = useState(false)
  const saved = { placements: initialPlacements, style: initialStyle }
  const draft = history[index] ?? saved
  const dirty = index > 0
  const bounds = roomBounds(tier)
  const item = inventory.find(({ instanceId }) => instanceId === selection)
  const existing = draft.placements.find(({ instanceId }) => instanceId === selection)
  const footprint = item && footprints[item.visualStyle]
  const candidate = item && footprint ? { instanceId: item.instanceId, assetId: item.visualStyle, ...cursor } : null
  const problem = candidate && placementError(candidate, draft.placements, tier)

  useEffect(() => {
    if (!open) return
    const modal = dialog.current
    modal?.showModal()
    return () => modal?.close()
  }, [open])

  function begin() {
    setHistory([saved])
    setBaseRevision(revision)
    setIndex(0)
    select(null)
    setMessage("Choose an owned piece, then place it in the room.")
    setOpen(true)
  }

  function push(next: Layout) {
    const entries = [...history.slice(0, index + 1), next]
    setHistory(entries.length > 31 ? [entries[0] ?? saved, ...entries.slice(-30)] : entries)
    setIndex(Math.min(index + 1, 30))
  }

  function choose(id: string, keyboard = false) {
    const chosen = inventory.find(({ instanceId }) => instanceId === id)
    if (!chosen || chosen.locked) return
    const placed = draft.placements.find(({ instanceId }) => instanceId === id)
    select(id)
    setCursor(placed ?? { x: 0, y: footprints[chosen.visualStyle]?.wall ? 0 : 2 })
    setMessage(`${chosen.name} selected. Tap a square or use the arrow keys on the placement grid.`)
    if (keyboard) requestAnimationFrame(() => dialog.current?.querySelector<HTMLButtonElement>(".home-cell.cursor")?.focus())
  }

  function place(id: string, x: number, y: number) {
    const chosen = inventory.find(({ instanceId }) => instanceId === id)
    if (!chosen || chosen.locked) return
    const next = { instanceId: id, assetId: chosen.visualStyle, x, y }
    const error = placementError(next, draft.placements, tier)
    setCursor({ x, y })
    if (error) { setMessage(error); return }
    const previous = draft.placements.find((entry) => entry.instanceId === id)
    if (!previous || previous.x !== x || previous.y !== y) {
      push({ ...draft, placements: [...draft.placements.filter((entry) => entry.instanceId !== id), next] })
    }
    select(null)
    setMessage(`${chosen.name} placed. Select it again to move it.`)
  }

  async function save() {
    if (!onSave || saving) return
    setSaving(true)
    try {
      if (await onSave(draft.placements, draft.style, baseRevision)) setOpen(false)
      else setMessage("The room could not be saved. Your draft is still here. Reopen the editor after refreshing if the residence changed.")
    } catch {
      setMessage("The connection was interrupted. Your draft is still here.")
    } finally { setSaving(false) }
  }

  const matchingCells = footprint && candidate ? Array.from({ length: bounds.rows * bounds.columns }, (_, cell) => ({
    x: cell % bounds.columns, y: Math.floor(cell / bounds.columns),
  })).filter(({ y }) => footprint.wall ? y < 2 : y >= 2) : []

  return <section className="room-experience">
    <header className="home-room-heading">
      <div><h2>{title}</h2><p>{subtitle}</p></div>
      {onSave && <button className="button button-gold" onClick={begin}>Decorate</button>}
    </header>
    <Scene title={title} inventory={inventory} tier={tier} {...saved} />
    {open && <dialog ref={dialog} className="home-editor" aria-labelledby="home-editor-title" onCancel={(event) => { event.preventDefault(); if (!saving && (!dirty || window.confirm("Discard unsaved room changes?"))) setOpen(false) }}>
      <header className="home-room-heading">
        <div><h2 id="home-editor-title">{title}</h2><p>{draft.placements.length} / {bounds.capacity} pieces</p></div>
        <button className="button button-ghost" disabled={saving} onClick={() => { if (!dirty || window.confirm("Discard unsaved room changes?")) setOpen(false) }}><ArrowLeft size={16} /> Exit</button>
      </header>
      <div className="home-editor-content">
        <Scene title={title} inventory={inventory} tier={tier} selected={selection} select={choose} {...draft}>
          {matchingCells.map(({ x, y }) => {
            const box = geometry(x, y, tier)
            const here = x === cursor.x && y === cursor.y
            if (!candidate) return null
            const error = placementError({ ...candidate, x, y }, draft.placements, tier)
            return <button key={`${x}:${y}`} data-cell={`${x}:${y}`} type="button" tabIndex={here ? 0 : -1}
              className={`home-cell ${error ? "blocked" : ""} ${here ? "cursor" : ""}`}
              style={{ left: `${box.left}%`, top: `${box.top}%`, width: `${box.width}%`, height: `${box.height}%` }}
              aria-label={`Column ${x + 1}, row ${y + 1}${error ? ", unavailable" : ""}`}
              onPointerEnter={(event) => { if (event.pointerType === "mouse") setCursor({ x, y }) }}
              onDragOver={(event) => { event.preventDefault(); setCursor({ x, y }) }}
              onDrop={(event) => { event.preventDefault(); place(event.dataTransfer.getData(dragType), x, y) }}
              onClick={(event) => {
                place(candidate.instanceId, x, y)
                if (event.detail === 0 && !error) requestAnimationFrame(() => dialog.current?.querySelector<HTMLButtonElement>('[data-furniture-id="' + CSS.escape(candidate.instanceId) + '"]')?.focus())
              }}
              onKeyDown={(event) => {
                const step: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }
                const direction = step[event.key]
                if (!direction) return
                event.preventDefault()
                const [dx, dy] = direction
                const next = dialog.current?.querySelector<HTMLButtonElement>(`[data-cell="${x + dx}:${y + dy}"]`)
                if (next) { setCursor({ x: x + dx, y: y + dy }); next.focus() }
              }} />
          })}
          {candidate && <div className={`home-piece ghost ${problem ? "invalid" : ""}`} style={stageItemStyle(candidate, tier)}><FurnitureArtwork assetId={candidate.assetId} /></div>}
        </Scene>
        <aside className="home-palette" aria-label="Furniture and room finishes">
          <h3>Owned furnishings</h3>
          <div className="home-inventory">
            {!inventory.length && <p>Buy a piece from the town shop or a player workshop to begin.</p>}
            {inventory.map((entry) => <button key={entry.instanceId} data-furniture-id={entry.instanceId} type="button" aria-pressed={entry.instanceId === selection} disabled={entry.locked}
              draggable={!entry.locked} onDragStart={(event) => { event.dataTransfer.setData(dragType, entry.instanceId); choose(entry.instanceId) }} onClick={(event) => choose(entry.instanceId, event.detail === 0)}>
              <FurnitureArtwork assetId={entry.visualStyle} />
              <span>{entry.name}<small>{entry.locked ? entry.lockReason ?? "Fixed in this room"
                : draft.placements.some((p) => p.instanceId === entry.instanceId) ? "In this room" : footprints[entry.visualStyle]?.wall ? "Available · wall" : "Available · floor"}</small></span>
            </button>)}
          </div>
          <h3>Room finish</h3>
          <div className="home-finishes">{roomStyles.map((style) => <button key={style} className={`finish-${style}`} aria-pressed={draft.style === style} onClick={() => { if (draft.style !== style) push({ ...draft, style }) }}><i />{finishes[style]}</button>)}</div>
        </aside>
      </div>
      <footer className="home-toolbar">
        <p role="status">{message}</p>
        <div className="home-tools">
          <button aria-label="Undo" disabled={index === 0 || saving} onClick={() => { setIndex(index - 1); select(null) }}><Undo2 size={17} /></button>
          <button aria-label="Redo" disabled={index + 1 >= history.length || saving} onClick={() => { setIndex(index + 1); select(null) }}><Redo2 size={17} /></button>
          <button aria-label="Remove selected piece" disabled={!existing || !item || item.locked || saving} onClick={() => { push({ ...draft, placements: draft.placements.filter((p) => p.instanceId !== selection) }); select(null); setMessage("Piece returned to available furnishings.") }}><Trash2 size={17} /></button>
          {selection && <button onClick={() => select(null)}>Deselect</button>}
        </div>
        <button className="button button-ghost" disabled={!dirty || saving} onClick={() => { setHistory([history[0] ?? saved]); setIndex(0); select(null); setMessage("Unsaved changes cancelled.") }}>Cancel changes</button>
        <button className="button button-gold" disabled={!dirty || saving} onClick={() => void save()}><Save size={15} /> {saving ? "Saving…" : "Save room"}</button>
      </footer>
    </dialog>}
  </section>
}
