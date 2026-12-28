import { LandingScene } from "../PreviewApp"
import { BuildingPicture, CataloguePossession, VehiclePicture } from "./CatalogueArtwork"
import { useState } from "react"
import { avatarOptions, CitizenAvatar } from "../CitizenAvatar"
import { FishArt, FishingGame } from "../Fishing"
import { ObjectArt, WorkplaceArt } from "../WorkplaceArt"
import { fishingLocations, type FishingRegion } from "../domain/fishing"
import { footprints, roomStyles, type RoomStyleId } from "../domain/homeLayout"
import { initialPreviewState } from "../domain/preview"
import { FurnitureArtwork, Interior } from "../home/HomeArt"
import { RoomView } from "../home/RoomEditor"
import { Artwork, assets, type Asset } from "./Artwork"
import "./gallery.css"

const avatar = initialPreviewState().avatar
const roomDemo = [
  { instanceId: "print", name: "Town print", visualStyle: "town_print" },
  { instanceId: "sofa", name: "Green sofa", visualStyle: "green_sofa" },
  { instanceId: "rug", name: "Woven rug", visualStyle: "woven_rug" },
  { instanceId: "lamp", name: "Amber lamp", visualStyle: "amber_lamp" },
]
const demoCells = [[5, 0], [3, 2], [4, 5], [8, 5]]

function Example({ asset }: { asset: Asset }) {
  const { category, key, fallback, frame } = asset
  if (category === "fish") return <FishArt speciesId={key} />
  if (fallback === "catalogue") return <CataloguePossession visualId={key} />
  if (category === "possessions" || category === "premium") return <FurnitureArtwork assetId={key} />
  if (category === "vehicles") return <VehiclePicture visualId={key} />
  if (category === "buildings") return <BuildingPicture visualId={key} />
  if (category === "landing") return <LandingScene />
  if (category === "fishing") return <FishingGame key={key} avatar={avatar} name="Asset preview citizen" previewRegion={fallback as FishingRegion} />
  if (category === "interiors") return <div className="home-stage"><Interior style={frame?.finish as RoomStyleId} tier={Number(frame?.tier)} /></div>
  if (category === "employment") return <WorkplaceArt profession={key === "farm_field_crew" ? "farm" : key === "wood_joinery_bench" ? "wood" : "retail"} />
  if (category === "employment_objects") return <ObjectArt item={key as Parameters<typeof ObjectArt>[0]["item"]} />
  if (category === "characters" || category === "clothing") {
    const selection = { ...avatar }
    const layer = String(frame?.layer)
    const variant = key.split("_")[2]
    if (layer === "hair") {
      selection.hair = variant as typeof avatar.hair
      selection.hairColour = key.split("_")[3] as typeof avatar.hairColour
    } else if (layer in avatarOptions) Object.assign(selection, { [layer]: variant })
    return <Artwork id={asset.id} className="gallery-image" fallback={<CitizenAvatar avatar={selection} name="Asset preview citizen" />} />
  }
  return <Artwork id={asset.id} className="gallery-image" fallback={<p>{fallback ? "Current artwork is drawn in its game view." : "Awaiting original artwork."}</p>} />
}

export default function AssetGallery() {
  const [category, setCategory] = useState("all")
  const [query, setQuery] = useState("")
  const [selected, setSelected] = useState(assets.find((asset) => asset.category === "fishing")!)
  const [region, setRegion] = useState<FishingRegion>("aster_crown")
  const [finish, setFinish] = useState<RoomStyleId>("sunlit")
  const [tier, setTier] = useState(0)
  const categories = [...new Set(assets.map((asset) => asset.category))]
  const displayed = assets.filter((asset) => (category === "all" || asset.category === category) && asset.id.includes(query.toLowerCase().trim()))
  const decorated = selected.footprint && footprints[selected.key] &&
    !roomDemo.some((asset) => asset.visualStyle === selected.key)
  const items = decorated ? [...roomDemo, { instanceId: "selected", name: selected.key, visualStyle: selected.key }] : roomDemo
  const placements = items.map((item, index) => {
    const [x, y] = demoCells[index] ?? [0, decorated && selected.footprint?.plane === "wall" ? 0 : 4]
    return { instanceId: item.instanceId, assetId: item.visualStyle, x: x!, y: y! }
  })

  return <main className="asset-gallery">
    <header><a href="/">Sovereign</a><h1>Art asset gallery</h1><p>Development previews with fixture characters and rooms.</p></header>
    <div className="gallery-workbench">
      <section aria-label="Asset registry" className="gallery-registry">
        <label>Search visual IDs <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} /></label>
        <label>Category <select value={category} onChange={(event) => setCategory(event.target.value)}><option value="all">All assets</option>{categories.map((name) => <option key={name} value={name}>{name.replaceAll("_", " ")}</option>)}</select></label>
        <p>{displayed.length} of {assets.length} assets</p>
        <div className="gallery-list">{displayed.map((asset) => <button key={asset.id} aria-pressed={selected.id === asset.id} onClick={() => setSelected(asset)}>{asset.id}</button>)}</div>
      </section>
      <section className="gallery-inspection" aria-label="Selected asset">
        <h2>{selected.id}</h2>
        <div className="gallery-preview"><Example asset={selected} /></div>
        <p>{selected.brief}</p>
        <dl>
          <dt>Status</dt><dd>{selected.status}</dd>
          <dt>File</dt><dd>{selected.file}</dd>
          <dt>Category</dt><dd>{selected.category}</dd>
          <dt>Canvas</dt><dd>{selected.width} × {selected.height} · {selected.aspect}</dd>
          <dt>Background</dt><dd>{selected.alpha ? "Transparent" : "Opaque"}</dd>
          <dt>Anchor</dt><dd>{selected.anchor.join(", ")}</dd>
          <dt>Scale</dt><dd>{selected.scale}</dd>
          <dt>Footprint</dt><dd>{selected.footprint ? selected.footprint.width + " × " + selected.footprint.depth + " " + selected.footprint.plane : "None"}</dd>
          <dt>Layer movement</dt><dd>{selected.motion ?? "Static"}</dd>
        </dl>
      </section>
    </div>
    <div className="gallery-contexts">
      <section aria-label="Room placement preview"><h2>Room placement</h2>
        <label>Home tier <select value={tier} onChange={(event) => setTier(Number(event.target.value))}>{["Apartment", "Cottage", "Family home", "Villa", "Mansion"].map((name, index) => <option key={name} value={index}>{name}</option>)}</select></label>
        <label>Finish <select value={finish} onChange={(event) => setFinish(event.target.value as RoomStyleId)}>{roomStyles.map((style) => <option key={style}>{style}</option>)}</select></label>
        <RoomView title="Fixture room" tier={tier} style={finish} inventory={items} placements={placements} />
      </section>
      <section aria-label="Fishing environment preview"><h2>Fishing environment</h2>
        <label>Region <select value={region} onChange={(event) => setRegion(event.target.value as FishingRegion)}>{Object.values(fishingLocations).map((place) => <option key={place.id} value={place.id}>{place.regionName}</option>)}</select></label>
        <FishingGame key={region} previewRegion={region} avatar={avatar} name="Asset preview citizen" />
      </section>
    </div>
  </main>
}
