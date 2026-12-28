import { Artwork } from "./art/Artwork"
import type { Profession } from "./domain/work"

export function WorkplaceArt({ profession }: { profession: Profession }) {
  const label = { farm: "Sunlit crop rows beside a red barn", wood: "A joiner?s bench with a hand saw and stacked boards", retail: "A market counter with baskets and wrapped parcels" }[profession]
  const id = { farm: "farm_field_crew", wood: "wood_joinery_bench", retail: "retail_market_counter" }[profession]
  return <Artwork id={"employment/" + id} className="workplace-art workplace-raster" alt={label} fallback={<svg className="workplace-art" viewBox="0 0 640 280" preserveAspectRatio="xMidYMid slice" role="img" aria-label={label}>
      {profession === "farm" ? <>
        <path fill="#a9d6d4" d="M0 0h640v280H0z"/>
        <circle fill="#ffe3a0" cx="498" cy="74" r="40"/>
        <path fill="#82a680" d="M0 130Q134 36 298 130Q426 40 640 118V280H0Z"/>
        <path fill="#c4b66f" d="M0 144Q302 121 640 157V280H0Z"/>
        <path fill="#916044" d="M313 152h31l-51 128H171Zm72 0h26l83 128H372Zm65 2h25l165 92v34h-27Z"/>
        <g fill="#e2aa55" stroke="#4e6040" strokeWidth="3">
          {[0,1,2,3,4,5,6,7].map(i => <path key={i} transform={`translate(${214+i*12} ${257-i*11})`} d="M0 0v-27m0 14q-17-5-15-14q13 1 15 14m0 4q17-5 15-14q-13 1-15 14"/>)}
        </g>
        <path fill="#ad5947" stroke="#583c35" strokeWidth="4" d="M49 174v-70l55-43 62 43v70Z"/>
        <path fill="#684943" d="m34 111 70-62 77 62-13 7-63-50-60 50Z"/>
        <path fill="#e6b789" stroke="#674435" strokeWidth="3" d="M82 174v-43h51v43m-45-38 39 34m0-34-39 34"/>
        <path stroke="#805c42" strokeWidth="5" d="M0 188h166M9 177v28m45-28v28m54-28v28"/>
      </> : <>
        <path fill={profession === "wood" ? "#eed6aa" : "#f4e5be"} d="M0 0h640v280H0z"/>
        <path fill="#b68860" d="M0 210h640v70H0z"/>
        <path opacity=".26" stroke="#825f49" strokeWidth="3" d="M0 235h640M0 258h640M40 0v210m90-210v210m90-210v210m90-210v210m90-210v210m90-210v210m90-210v210"/>
        <path fill="#b1d4c5" stroke="#76543c" strokeWidth="8" d="M55 31h123v113H55z"/>
        <path fill="none" stroke="#faf0c9" strokeWidth="6" d="M116 34v106M59 88h116"/>
        {profession === "wood" ? <>
          <path fill="#865b42" d="M225 74h316v9H225zM225 126h316v9H225z"/>
          <path fill="#bf8752" stroke="#73503a" strokeWidth="3" d="M261 122V91h218v31Zm27-31V65h170v26Z"/>
          <path fill="none" stroke="#916540" strokeWidth="2" d="M302 76q40-7 118 0m-138 29q40-9 149 0"/>
          <path fill="#79503a" d="M224 216h18v64h-18zm248 0h18v64h-18z"/>
          <path fill="#bd8754" stroke="#674836" strokeWidth="4" d="M194 190h328v29H194z"/>
          <path fill="#c0c9bf" stroke="#526258" strokeWidth="3" d="m289 188 94-38 20 14-107 27 6-8-10 4z"/>
          <path fill="#a75641" stroke="#674836" strokeWidth="3" d="m383 150 29-13 22 14-31 13zm16 0 15-7 9 6-16 7z" fillRule="evenodd"/>
        </> : <>
          <path fill="#439080" d="M212 0h428v52H212z"/>
          <path stroke="#f8dfa9" strokeWidth="24" strokeDasharray="26 27" d="M224 26h416"/>
          <path fill="#966347" d="M218 153h371v12H218zM234 211h337v69H234z"/>
          <path fill="#cd9973" stroke="#704f3d" strokeWidth="4" d="M211 185h386v31H211z"/>
          <g stroke="#744f40" strokeWidth="3">
            <path fill="#d0955e" d="M267 146l-8-31h83l-8 31zm12-32q6-49 41 0"/>
            <path fill="#c36c51" d="M380 143v-39h53v39z"/>
            <path fill="#e7bf86" d="M400 105h12v38h-12zm75 79v-55l56-10 27 20v45Z"/>
            <path fill="none" d="m475 129 37 20 46-10m-46 10v35"/>
          </g>
        </>}
      </>}
    </svg>} />
}

export function ObjectArt({ item }: { item: "plant" | "bed" | "print" | "produce" | "parcel" | "jar" | "wrap" | "seed" }) {
  return <Artwork id={"employment_objects/" + item} className="work-object object-raster" fallback={<svg viewBox="0 0 96 68" aria-hidden="true" className="work-object" fill="none" stroke="#694b3b" strokeWidth="2.5" strokeLinejoin="round">
    <ellipse cx="48" cy="59" rx="37" ry="5" fill="#694b3b" opacity=".15" stroke="none"/>
    {item === "plant" && <><path fill="#c77958" d="M31 38h35l-7 20H38Z"/><path fill="#5e916a" d="M49 38C25 33 27 15 26 14c14 1 22 8 23 24Zm0 0C44 19 51 8 61 5c3 11 0 23-12 33Zm0 0c5-14 15-19 25-17-2 10-11 17-25 17Z"/></>}
    {item === "bed" && <><path fill="#ab794b" d="M14 17h8v40h-8zm59 24h8v16h-8z"/><path fill="#faf0d3" d="m20 29 39-3 22 16H21Z"/><path fill="#5b998c" d="m42 30 17-4 22 16v8H21v-8Z"/><path stroke="#edcb86" d="M45 41h22m-12-7 12 8"/></>}
    {item === "print" && <><path fill="#bd8758" d="M19 9h58v48H19z"/><path fill="#a5cfca" d="M25 15h46v36H25z"/><circle fill="#f6ce75" cx="57" cy="25" r="6" stroke="none"/><path fill="#6b9471" d="m26 50 17-22 15 15 7-8 5 15z"/></>}
    {item === "jar" && <><path fill="#f7e5c6" d="M35 17h26v10l5 8v17q0 6-7 6H37q-7 0-7-6V35l5-8Z"/><path fill="#c3664e" d="M30 37h36v12H30z"/><path fill="#8d644a" d="M33 14h30v9H33z"/></>}
    {item === "wrap" && <><path fill="#9ebeb0" d="m23 39 42-17 15 10-36 22-22-7z"/><path fill="#dbdcbc" d="m18 31 40-17 18 9-38 21z"/><path d="m26 31 33-13m-23 20 32-16"/></>}
    {item === "seed" && <><path fill="#dfbc85" d="M34 12h28l-5 13 12 21q7 12-9 12H37q-16 0-9-12l12-21Z"/><path d="M38 25h19"/><path fill="#7e9962" d="M48 50q-12-7-5-16 11 4 5 16z"/></>}
    {item === "produce" && <><path fill="#db9d56" d="M16 34h64l-9 24H26z"/><path fill="#b95649" d="M31 34c-12-11 3-23 12-12 2-16 19-13 19 0 10-5 16 6 10 12Z"/><path stroke="#528059" d="m46 20 4-10 8 2M31 45h33m-29 7h25"/></>}
    {item === "parcel" && <><path fill="#e0b982" d="m20 25 37-13 21 11v31L40 63 20 52Z"/><path d="m20 25 20 12 38-14M40 37v26"/><path stroke="#faf0d3" strokeWidth="5" d="m31 20 22 13v23"/></>}
  </svg>} />
}
