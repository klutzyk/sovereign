import { useState, type ReactNode } from "react"
import manifest from "../../public/game-assets/manifest.json"
import "./artwork.css"

export type Point = readonly [number, number]
export type Asset = {
  id: string
  category: string
  key: string
  file: string
  mobile?: string
  revision?: number
  width: number
  height: number
  aspect: string
  alpha: boolean
  anchor: Point
  scale: number
  priority: number
  status: "placeholder" | "planned" | "original-candidate" | "reviewed-original"
  fallback: string | null
  brief: string
  motion?: "shimmer" | "drift"
  footprint?: { width: number; depth: number; plane: "floor" | "wall" }
  frame?: Record<string, unknown>
}

export const assets = manifest.entries as unknown as Asset[]
export const assetById = new Map(assets.map((asset) => [asset.id, asset]))
export const artUrl = (asset: Asset, file = asset.file) =>
  `${import.meta.env.BASE_URL}game-assets/${file}?v=${asset.revision ?? 1}`
export const hasRaster = (asset?: Asset) =>
  asset?.status === "original-candidate" || asset?.status === "reviewed-original"

type ArtworkProps = {
  id: string
  fallback?: ReactNode
  className?: string
  alt?: string
  eager?: boolean
}

export function Artwork({ id, fallback, className, alt = "", eager = false }: ArtworkProps) {
  const asset = assetById.get(id)
  if (!asset || !hasRaster(asset)) return fallback
  return <Raster key={artUrl(asset)} asset={asset} fallback={fallback} className={className} alt={alt} eager={eager} />
}

function Raster({ asset, fallback, className, alt, eager }: Omit<ArtworkProps, "id"> & { asset: Asset }) {
  const [loaded, setLoaded] = useState(false)
  const [retryMaster, setRetryMaster] = useState(false)
  const [failed, setFailed] = useState(false)
  if (failed) return fallback
  return <span className="raster-slot">
    {!loaded && fallback}
    <picture className={!loaded && fallback ? "raster-pending" : undefined}>
      {asset.mobile && !retryMaster && <source media="(max-width: 600px)" srcSet={artUrl(asset, asset.mobile)} />}
      <img className={className} src={artUrl(asset)} width={asset.width} height={asset.height}
        alt={loaded ? alt : ""} loading={eager ? "eager" : "lazy"} decoding="async" draggable={false}
        style={{ visibility: loaded ? undefined : "hidden" }}
        onLoad={() => setLoaded(true)}
        onError={(event) => {
          setLoaded(false)
          if (asset.mobile && !retryMaster && event.currentTarget.currentSrc.includes(artUrl(asset, asset.mobile))) setRetryMaster(true)
          else setFailed(true)
        }} />
    </picture>
  </span>
}

export function AmbientLayer({ id, depth }: { id: string; depth: number }) {
  const asset = assetById.get(id)
  if (!hasRaster(asset)) return null
  return <div aria-hidden="true" className={`scene-layer ${asset?.motion ?? ""}`} style={{ zIndex: depth }}>
    <Artwork id={id} className="scene-image" />
  </div>
}

export function AppearanceLayers({ ids, fallback, className = "" }: { ids: string[]; fallback?: ReactNode; className?: string }) {
  if (!ids.every((id) => hasRaster(assetById.get(id)))) return fallback
  return <RegisteredAppearance key={ids.join(":")} ids={ids} fallback={fallback} className={className} />
}

function RegisteredAppearance({ ids, fallback, className }: { ids: string[]; fallback?: ReactNode; className: string }) {
  const [loaded, setLoaded] = useState(0)
  const [failed, setFailed] = useState(false)
  if (failed) return fallback
  return <>
    {loaded < ids.length && fallback}
    <span className={`registered-appearance ${className}`} aria-hidden="true" style={{ visibility: loaded === ids.length ? undefined : "hidden" }}>
      {ids.map((id) => <img key={id} src={artUrl(assetById.get(id)!)} alt="" width={600} height={800}
        draggable={false} loading="lazy" decoding="async" onLoad={() => setLoaded((count) => count + 1)} onError={() => setFailed(true)} />)}
    </span>
  </>
}
