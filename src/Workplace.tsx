import { useState } from "react"
import { CitizenAvatar } from "./CitizenAvatar"
import type { PreviewAvatar } from "./domain/preview"
import { assessWork, professions, type Profession, type WorkPlan } from "./domain/work"
import { ObjectArt, WorkplaceArt } from "./WorkplaceArt"
import "./workplace.css"

export type WorkReceipt = {
  gross_cents: number
  tax_cents: number
  net_cents: number
  experience_points?: number
  promoted?: boolean
  next_wage_cents?: number
  craft?: number
  pace?: number
  plan?: WorkPlan
  shifts_today?: number
  shifts_this_week?: number
  daily_limit?: number
  weekly_limit?: number
  brief_result?: "missed" | "credited" | "qualified"
}

const steps = ["Measure and mark", "Saw to length", "Sand the edges", "Fit a trial joint"]
const initialPlans: Record<Profession, WorkPlan> = { farm: [0, 0, 0], wood: [-1, -1, -1], retail: [0, 0, 0] }
const farmObjects = ["produce", "plant", "seed"] as const
const retailObjects = ["jar", "parcel", "wrap"] as const
const briefs = {
  farm: "The seed bed is drying out. Split four effort between harvesting, watering and saving seed.",
  wood: "Arrange three bench steps. Measure first for precision or saw first for speed. Sand last for a clean finish.",
  retail: "Pack up to three items from the practice shelf. Protect fragile goods or get more parcels ready for pickup.",
}

export function Workplace({ profession, name, avatar, advanced = false, busy, receipt, submit, brief }: {
  profession: Profession
  name: string
  avatar: PreviewAvatar
  advanced?: boolean
  busy?: boolean
  receipt?: WorkReceipt | null
  submit: (plan: WorkPlan) => void
  brief?: { title: string; instruction: string }
}) {
  const [plan, setPlan] = useState<WorkPlan>(() => [...initialPlans[profession]])
  const spec = professions[profession]
  const result = assessWork(profession, plan, advanced)
  function change(index: number, value: number) {
    setPlan((current) => {
      const next: WorkPlan = [...current]
      next[index] = value
      return next
    })
  }
  const quantities = profession === "farm"
    ? [{ label: "Harvest rows", max: 3 }, { label: "Water seedlings", max: 3 }, { label: advanced ? "Trial seed beds" : "Save seed", max: advanced ? 2 : 1 }]
    : [{ label: "Fragile jars", max: 2 }, { label: "Dry parcels", max: 2 }, { label: "Protective wraps", max: advanced ? 2 : 1 }]
  const total = plan.reduce((sum, value) => sum + value, 0)
  const stock = plan[0] + plan[1]
  const outcome = (values: WorkPlan) => {
    if (profession === "farm") return `Harvest: ${values[0]} · Beds watered: ${values[1]} · Seed saved: ${values[2]}.`
    if (profession === "wood") return `${values[0] === 0 ? "Precision cut list" : values[0] === 1 ? "Fast rough cuts" : "Stock needs rechecking"}. ${values[2] === 2 ? "Edges finished smooth." : "Finish needs another pass."}`
    return `${values[0] + values[1]} practice items packed with ${values[2]} wrapped.`
  }
  return (
    <section className={`workplace workplace-${profession}`}>
      <div className="workplace-scene">
        <WorkplaceArt profession={profession} />
        <CitizenAvatar compact avatar={avatar} name={name} />
        <h2>{spec.name}</h2>
      </div>
      {receipt ? <div className="workplace-controls">
        <h3>{receipt.brief_result === "qualified" ? "Trade credential earned" : receipt.brief_result === "credited" ? "Career brief credited" : "Shift complete"}</h3>
        {receipt.brief_result === "missed" && <p>You earned your wages. This plan missed the brief, so you can try it again on another shift.</p>}
        {receipt.plan && <p>{outcome(receipt.plan)}</p>}
        <PaySlip receipt={receipt} />
        {receipt.craft != null && <p>{spec.craft} {receipt.craft}/100 · {spec.pace} {receipt.pace}/100. {advanced || receipt.brief_result === "qualified" || (receipt.craft + (receipt.pace ?? 0)) >= 30 ? `${spec.advanced} unlocked.` : `${30 - receipt.craft - (receipt.pace ?? 0)} points to unlock ${spec.advanced.toLowerCase()}.`}</p>}
      </div> : <div className="workplace-controls">
        {brief && <div className="career-brief-note"><strong>{brief.title}</strong><p>{brief.instruction}</p></div>}
        <p>{briefs[profession]}</p>
        {profession === "wood" ? <>
          <ol className="bench-sequence" aria-label="Bench sequence">
            {plan.map((step, index) => <li key={index}>{step === -1 ? "Empty" : steps[step]}</li>)}
          </ol>
          <div className="work-decisions">
            {steps.slice(0, advanced ? 4 : 3).map((step, index) => <button type="button" key={step} disabled={busy || plan.includes(index) || !plan.includes(-1)} onClick={() => change(plan.indexOf(-1), index)}>{step}</button>)}
            <button type="button" disabled={busy || plan[0] === -1} onClick={() => setPlan([-1, -1, -1])}>Clear sequence</button>
          </div>
        </> : <>
          <div className="work-stock" aria-live="polite">{profession === "farm" ? `${4 - total} effort left` : `${3 - stock} packing spaces left`}</div>
          <div className="work-quantities">
            {quantities.map(({ label, max }, index) => {
              const amount = plan[index] ?? 0
              return <div key={label}>
              <ObjectArt item={(profession === "farm" ? farmObjects : retailObjects)[index] ?? "parcel"} />
              <strong>{label}</strong>
              <div className="work-stepper">
                <button type="button" aria-label={`Remove one from ${label}`} disabled={busy || amount === 0 || (profession === "retail" && index < 2 && stock <= plan[2])} onClick={() => change(index, amount - 1)}>−</button>
                <output aria-label={label}>{amount}</output>
                <button type="button" aria-label={`Add one to ${label}`} disabled={busy || amount >= max || (profession === "farm" ? total >= 4 : index < 2 ? stock >= 3 : plan[2] >= stock)} onClick={() => change(index, amount + 1)}>+</button>
              </div>
              </div>
            })}
          </div>
        </>}
        <p className="work-result" aria-live="polite">{result ? outcome(plan) : "Finish setting up your assignment to see the result."} {result && <strong>+{result.craft} {spec.craft.toLowerCase()} · +{result.pace} {spec.pace.toLowerCase()}</strong>}</p>
        <button type="button" className="button button-gold" disabled={busy || !result} onClick={() => submit(plan)}>Finish assignment</button>
      </div>}
    </section>
  )
}

export function PaySlip({ receipt }: { receipt: WorkReceipt }) {
  const format = (cents: number) => `${(cents / 100).toFixed(2)} SC`
  return <p role="status"><strong>{format(receipt.net_cents)} net</strong> · {format(receipt.gross_cents)} gross · {format(receipt.tax_cents)} tax
    {receipt.experience_points != null && <> · +10 contract XP ({receipt.experience_points} total)</>}
    {receipt.promoted && receipt.next_wage_cents != null && <> · Promotion to {format(receipt.next_wage_cents)} per shift</>}
    {receipt.shifts_this_week != null && <> · {receipt.shifts_this_week}/{receipt.weekly_limit ?? 8} paid shifts this UTC week</>}
  </p>
}
