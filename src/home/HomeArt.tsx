import { useId, type ReactNode } from "react"
import type { RoomStyleId } from "../domain/homeLayout"
import { Artwork } from "../art/Artwork"
import { furnitureId, interiorKey } from "../art/scenes"
import clayVase from "./art/clay-vase.svg"

type ArtSource = { vector: ReactNode } | { src: string }
type Art = { source: ArtSource; height: number; anchor: readonly [number, number] }
const ink = "#352e29"
const piece = (height: number, vector: ReactNode, anchor: Art["anchor"] = [.5, 1]): Art => ({ source: { vector }, height, anchor })
const frame = (landscape: ReactNode) => <><path fill="#75503c" d="M13 9h94v73H13z"/><path fill="#ead5a1" d="M19 15h82v61H19z"/>{landscape}</>
const landscape = (sky: string, hill: string) => <><path fill={sky} d="M26 22h68v47H26z"/><circle cx="76" cy="35" r="9" fill="#f6c968" stroke="none"/><path fill={hill} d="m26 56 18-15 22 14 10-7 18 12v9H26z"/><path fill="#a6cbc0" d="M26 62q24-7 41 0t27-1v8H26z" stroke="none"/></>
const cabinet = (wood: string, open: boolean) => <><path fill={wood} d="M16 12h81l11 11v63H26L16 76z"/><path fill="#79513a" d="M16 12h81l11 11H26z"/><path fill={open ? "#b4895d" : "#3e716c"} d="M32 31h68v44H32z"/><path d="M32 51h68m-34-20v44M33 86v6m66-6v6" fill="none"/><path fill="#d7ad61" d="M40 39h8v11h-8zm12-4h8v15h-8zm22 28h12v11H74z"/></>
const sofa = (fabric: string, seat: string) => <><path fill={fabric} d="M20 45V33q0-18 16-18h47q18 0 18 18v22H20z"/><path fill={seat} d="M25 47q14-7 34-3 20-4 36 3v25H25z"/><path d="M60 44v24m-26-42 13 4m29-4 10 4" fill="none" opacity=".55"/><path fill={fabric} d="M14 47q7-5 14 2v23h65V49q6-9 15-2v32H14z"/><path d="M23 79v9m76-9v9" fill="none" strokeWidth="5"/><path fill="#e0ae58" d="m32 34 15-5 6 16-17 4z"/></>
const smallObject = (body: ReactNode) => <><path fill="#82563b" d="M29 64h62v7H29zM35 71h50v8H35z"/><path d="M42 79v10m36-10v10" fill="none"/>{body}</>

export const art: Record<string, Art> = {
  patchwork: piece(31, <><path fill="#926747" d="M12 20h14l9 34-1 31-17-8z"/><path fill="#724d35" d="m17 55 53-13 40 20v16L65 91 17 76z"/><path fill="#e9c990" d="m17 55 52-14 41 21-45 15z"/><path fill="#f7e8c3" d="m23 51 18-6 20 10-21 7z"/><path fill="#bc5b4f" d="m44 62 33-17 32 17-44 15v10L45 78z"/><path d="m54 60 23 10m-12-16 25 12m-28 9 30-19m-14 16 20-13" fill="none" stroke="#f0ba65"/></>),
  green_sofa: piece(34, sofa("#3e775f", "#6d9c76")),
  linen_settee: piece(34, sofa("#9d6b52", "#dfb789")),
  pine_table: piece(29, <><path d="M23 48v39m72-39v39m-37-22v26m0-65v34" fill="none" strokeWidth="6"/><path fill="#91613f" d="m13 44 45-24 51 23v9L61 77 13 54z"/><path fill="#d6a166" d="m13 44 45-24 51 23-48 25z"/><path d="m32 44 34-19m-22 27 39-22m-25 29 41-23" fill="none" stroke="#aa7549"/></>),
  oak_chair: piece(27, <><path fill="#ab784e" d="m31 12 49 7v44l-49-8z"/><path d="m42 19 1 31m13-29v31m13-28v30M35 61v28m53-28v28m-33-15v18" fill="none" strokeWidth="4"/><path fill="#d4a065" d="m31 54 28-9 31 14-34 17z"/></>),
  amber_lamp: piece(39, <><ellipse fill="#87613e" cx="60" cy="85" rx="25" ry="7"/><path d="M60 85V33" strokeWidth="5"/><path fill="#e5b251" d="M21 43 36 12h48l15 31q-39 12-78 0Z"/><path d="m36 39 9-22m32 0 8 22" stroke="#fff1ae" fill="none"/></>),
  window_plant: piece(29, <><path fill="#ba6b4f" d="M38 58h44l-8 31H46z"/><path fill="#658c57" d="M55 61Q17 32 29 19q31-2 35 40-5-39 26-50 11 25-20 51 14-19 32-13-4 19-35 22z"/><path d="m60 62-22-32m24 34 22-41m-17 45 23-13M43 69h34" fill="none"/></>),
  town_print: piece(26, frame(<>{landscape("#95c6cb", "#578568")}<path fill="#e9c284" d="M43 66V50h17v16m9 0V46h11v20"/><path fill="#b45948" d="m40 50 12-9 11 9m3-4 9-10 8 10"/></>), [.5, 0]),
  silverrun_canvas: piece(27, frame(landscape("#a78eaa", "#385f54")), [.5, 0]),
  solstice_cabinet: piece(44, cabinet("#77513f", false)),
  civic_bookshelf: piece(43, cabinet("#97623e", true)),
  painted_sideboard: piece(28, cabinet("#598579", false)),
  woven_rug: piece(16, <><path fill="#a55448" d="m6 48 45-28 63 28-46 32z"/><path fill="#d7a95b" d="m20 48 32-20 47 20-32 23z"/><path fill="#50786b" d="m36 48 19-11 27 11-17 12z"/><path d="m9 53-4 8m12-4-4 8m93-11 5 7m-12-3 5 7" fill="none"/></>),
  copper_pendant: piece(31, <><path d="M60 0v31" strokeWidth="4"/><path fill="#b4774c" d="M21 57q7-28 39-28t39 28Z"/><ellipse fill="#f7d583" cx="60" cy="58" rx="39" ry="6"/></>, [.5, 0]),
  valley_tapestry: piece(29, <><path d="M16 14h88" strokeWidth="5"/><path fill="#d9aa63" d="M23 16h74v57L60 88 23 73z"/><path fill="#8d5347" d="m33 46 27-18 27 18-27 19z"/><path fill="#5b8073" d="m44 46 16-10 16 10-16 10z"/><path d="m36 79-3 10m18-5-2 9m21-9 2 9m14-14 3 10"/></>, [.5, 0]),
  clay_vase: { source: { src: clayVase }, height: 23, anchor: [.5, 1] },
  harbour_glass: piece(24, smallObject(<><path fill="#76bcb0" d="M58 15q-4 18-16 27-10 16 18 21 28-4 19-20-11-10-21-28z"/><path d="M44 48q18 6 32-4" stroke="#ecc369" fill="none"/></>)),
  river_stone: piece(18, smallObject(<path fill="#78918b" d="M37 63q-4-19 19-23t26 23z"/>)),
  meridian_watch: piece(22, smallObject(<><path fill="#9d694d" d="M50 22h20v42H50z"/><circle fill="#e6b75e" cx="60" cy="43" r="15"/><path d="M60 33v11l7 3" fill="none"/></>)),
  larkspur_brooch: piece(21, smallObject(<><path fill="#b294b1" d="m60 25 8 11 13 2-7 12 3 11-17-4-17 4 3-11-7-12 13-2z"/><circle fill="#e8bb59" cx="60" cy="45" r="5"/></>)),
  foundry_compass: piece(22, smallObject(<><circle fill="#e4b461" cx="60" cy="45" r="19"/><path fill="#527d75" d="m68 33-5 16-12 7 5-16z"/></>)),
  ball_programme: piece(22, smallObject(<><path fill="#eadaae" d="m41 29 31-5 7 37-31 3z"/><path d="m49 38 17-3m-16 11 15-3m-13 11 18-3" fill="none"/></>)),
}

export function FurnitureArtwork({ assetId }: { assetId: string }) {
  const source = art[assetId]?.source
  if (!source) return null
  const fallback = "src" in source ? <img alt="" src={source.src} draggable={false} /> : <svg viewBox="0 0 120 96" preserveAspectRatio={art[assetId]?.anchor[1] === 0 ? "xMidYMin meet" : "xMidYMax meet"}
    aria-hidden="true" fill="none" stroke={ink} strokeWidth="2.4" strokeLinejoin="round" strokeLinecap="round">{source.vector}</svg>
  return <Artwork id={furnitureId(assetId)} className={art[assetId]?.anchor[1] === 0 ? "wall-raster" : "floor-raster"} fallback={fallback} />
}

const finishes = {
  sunlit: ["#dec49a", "#a46f49", "#cb8269", "#705039"],
  sage: ["#9daa8b", "#926c4c", "#b9a074", "#525b47"],
  harbour: ["#93b4b7", "#b6936e", "#546e76", "#4d6665"],
  plum: ["#a38c9c", "#765341", "#76546c", "#583e4e"],
}

export function Interior({ style, tier }: { style: RoomStyleId; tier: number }) {
  const uid = useId()
  const [wall, floor, curtain, trim] = finishes[style]
  const windowX = tier === 1 || tier === 4 ? 210 : 125
  const windowWidth = tier >= 2 ? 213 : 145
  return <Artwork id={"interiors/" + interiorKey(tier, style)} className="scene-image" fallback={<svg className="interior-art" viewBox="0 0 800 480" preserveAspectRatio="none" aria-hidden="true">
    <defs>
      <linearGradient id={uid + "wall"} x2="0" y2="1" gradientUnits="objectBoundingBox"><stop stopColor="#352a23" stopOpacity=".28"/><stop offset=".55" stopColor="#fff1ce" stopOpacity=".22"/><stop offset="1" stopColor="#46332e" stopOpacity=".34"/></linearGradient>
      <linearGradient id={uid + "sky"} x2="0" y2="1"><stop stopColor="#6c9fae"/><stop offset="1" stopColor="#edcf99"/></linearGradient>
      <pattern id={uid + "paper"} width="19" height="17" patternUnits="userSpaceOnUse"><path d="m2 4 3 1m6 6 4 2m-9 1h1" stroke="#342921" opacity=".18"/></pattern>
      <pattern id={uid + "foliate"} width="32" height="35" patternUnits="userSpaceOnUse">
        <path d="M16 24V9q-12 0 0 9 12-9 0-9m0 15-4 5m4-5 4 5" fill="none" stroke="#eee6c5" strokeWidth=".8" opacity=".35"/>
      </pattern>
      <clipPath id={uid + "window"}><path d={`M0 102V21Q0 0 25 0h${windowWidth - 50}q25 0 25 21v81Z`}/></clipPath>
    </defs>
    <path fill={floor} d="M0 0h800v480H0z"/>
    <path fill={wall} d="M0 0h800v268H0z"/>
    <path fill={`url(#${uid}wall)`} d="M0 0h800v268H0z"/>
    <path fill={`url(#${uid}paper)`} d="M0 0h800v480H0z"/>
    {style === "sage" && <path fill={`url(#${uid}foliate)`} d="M0 17h800v207H0z"/>}
    {style === "plum" && <path stroke="#e2af8c" opacity=".65" d="M0 28h800m-800 4h800" strokeWidth="2"/>}
    <path fill={trim} opacity=".58" d="M0 0h800v15H0zM0 229h800v39H0z"/>
    <path stroke="#f7dfb4" opacity=".56" d="M0 17h800M0 227h800M0 241h800" strokeWidth="3"/>
    <path fill={trim} opacity=".5" d="M0 0h82l24 256L0 293zM800 0h-70l-22 256 92 37z"/>
    <g stroke="#3d2b25" strokeWidth="2" opacity=".33" fill="none">
      {[264, 285, 312, 346, 387, 435, 478].map((y, i) => <path key={y} d={`M0 ${y}h800m-${85 + i * 7} 0 8 24m-210-24-4 24m-211-24-11 24m-215-24-20 24`}/>)}
      {[0, 1, 2, 3, 4, 5].map((n) => <path key={n} d={`M${55 + n * 84} ${288 + n * 25}q30 5 65 0m-49 6 28 1`}/>)}
    </g>
    <g transform={`translate(${windowX} 54)`}>
      <path d={`M-10 112V19q0-29 32-29h${windowWidth - 44}q32 0 32 29v93Z`} fill={trim} stroke="#3e332d" strokeWidth="3"/>
      <g clipPath={`url(#${uid}window)`}>
        <path fill={`url(#${uid}sky)`} d={`M0 0h${windowWidth}v102H0z`}/>
        <circle cx={windowWidth - 40} cy="30" r="15" fill="#f8d17b"/>
        <path fill="#688675" d="M-5 78 38 51l29 23 36-12 33 17 64-22 30 24v25H-5z"/>
        <path fill="#4d695b" d="M0 89q36-23 78 0t79-7q38-12 69 8v15H0z"/>
        {tier !== 1 && <path fill="#dfba83" stroke="#655346" strokeWidth="2" d="M49 98V75h25v23m7 0V68h17v30m13 0V81h24v17m-59-30 14-15 12 15"/>}
        <path stroke="#fdf1d1" strokeWidth="6" d={`M${windowWidth / 2} 0v104M0 52h${windowWidth}`}/>
      </g>
      <path fill="#ead0a6" stroke={trim} strokeWidth="2" d={`M-15 103h${windowWidth + 30}v9H-15z`}/>
      <path stroke={trim} strokeWidth="6" strokeLinecap="round" d={`M-32 -14h${windowWidth + 64}`}/>
      <path fill={curtain} stroke={trim} strokeWidth="2" d="M-29-13h39Q8 50-12 76l13 51-36-2 4-51z"/>
      <path fill={curtain} stroke={trim} strokeWidth="2" transform={`translate(${windowWidth}) scale(-1 1)`} d="M-29-13h39Q8 50-12 76l13 51-36-2 4-51z"/>
      <path d={`M-30 72h18m${windowWidth + 24} 0h18`} stroke="#e1b066" strokeWidth="5"/>
    </g>
    <g transform={`translate(${tier === 4 ? 594 : 645} 62)`}>
      <path fill={trim} stroke="#45362e" strokeWidth="3" d="M-9 197V21Q-9 0 13 0h63q21 0 21 21v176Z"/>
      <path fill="#856049" stroke="#4e392e" strokeWidth="2" d="M0 197V23q0-12 15-12h60q13 0 13 12v174Z"/>
      <path fill="#76533e" stroke="#574034" strokeWidth="3" d="M11 44h65v64H11zm0 82h65v56H11z"/>
      <path fill="none" stroke="#ac8260" opacity=".6" d="M18 50h50v49m-50 34h50v42"/>
      <circle cx="73" cy="115" r="5" fill="#eac070" stroke="#49392d"/>
    </g>
    {tier >= 2 && <path fill="none" stroke={trim} opacity=".6" strokeWidth="3" d="M115 38h462v171H115zM390 52h166v137H390z"/>}
    <path fill="#fff0c0" opacity=".15" d={`m${windowX} 261 ${windowWidth} 0 200 155-260 22z`}/>
  </svg>} />
}
