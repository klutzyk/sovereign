import { Bike, CarFront, House, Package } from "lucide-react"
import { Artwork, assetById } from "./Artwork"

export function VehiclePicture({ visualId, category }: { visualId: string; category?: string }) {
  const Icon = category === "bicycle" || category === "scooter" || visualId === "aster_pedal" || visualId === "wren_scooter" ? Bike : CarFront
  return <div className={"vehicle-picture vehicle-" + visualId}><Artwork id={"vehicles/" + visualId} className="catalogue-raster" fallback={<><span /><Icon /><i /><b /></>} /></div>
}

export function BuildingPicture({ visualId }: { visualId: string }) {
  return <div className={"home-illustration home-" + visualId}><Artwork id={"buildings/" + visualId} className="catalogue-raster" fallback={<><House /><i /><b /></>} /></div>
}

export function CataloguePossession({ visualId }: { visualId: string }) {
  const id = ["premium", "clothing", "possessions"].map((category) => category + "/" + visualId).find((key) => assetById.has(key))
  return <div className="possession-picture"><Artwork id={id ?? ""} className="catalogue-raster" fallback={<Package />} /></div>
}
