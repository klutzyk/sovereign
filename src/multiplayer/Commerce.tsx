import { useEffect, useState, type CSSProperties, type FormEvent } from "react"
import { Factory, Hammer, Leaf, Scissors, Sun, Trees, Waves, Wheat } from "lucide-react"
import { requireSupabase } from "./supabase"
import type { ConsumerRecipe, PlayerState } from "./types"
import "./commerce.css"

export const businessPath = (id: string | number) => '/businesses/' + id
export const commerceMoney = (cents: number) =>
  (cents / 100).toLocaleString("en-AU", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " SC"

export const workshopTrade = (type: string) => {
  if (type === "furniture_maker") return "Certified Joiner"
  if (type === "clothier" || type === "decorator") return "Market Specialist"
  return null
}

const emblems = { wheat: Wheat, oak: Trees, hammer: Hammer, loom: Scissors, sun: Sun, river: Waves }
const industryEmblems: Record<string, keyof typeof emblems> = {
  furniture_maker: "hammer", timber: "oak", farm: "wheat", fibre_farm: "wheat",
  clothier: "loom", decorator: "sun", logistics: "river",
}

export function BusinessMark({ industry, emblem, colour }: { industry: string; emblem?: string | null; colour?: string | null }) {
  const key = emblem && Object.hasOwn(emblems, emblem) ? emblem as keyof typeof emblems : industryEmblems[industry]
  const Icon = key ? emblems[key] : industry === "public_works" ? Leaf : Factory
  const accent = colour && /^#[0-9a-f]{6}$/i.test(colour) ? colour : "#bc9251"
  return <span className="commerce-mark" style={{ "--commerce-accent": accent } as CSSProperties} aria-hidden="true"><Icon size={24} /></span>
}

export type WorkshopOrder = {
  id: number
  product_name: string
  batches: number
  units: number
  operating_cost_cents: number
  ready_at: string | null
  requires_credential: boolean
  cash_ready: boolean
  inputs_ready: boolean
}

export type BusinessDesk = {
  id: number
  region: string
  employee_count: number
  one_shift_payroll_cents: number
  max_shift_wage_cents: number
  sales_cents: number
  expenses_cents: number
  payroll_cents: number
  order: WorkshopOrder | null
  latest_batch: { product_name: string; units: number } | null
}

type RegionalDemand = {
  product_id: number
  product_name: string
  region: string
  region_id: number
  activity: "none" | "thin" | "observed"
  sales: number | null
  customers: number | null
  listed_units: number
  lowest_ask_cents: number | null
}

type Commerce = {
  owned: BusinessDesk[]
  employment: { order: WorkshopOrder; qualified: boolean } | null
  demand: RegionalDemand[]
  plots: { id: number; region: string; name: string }[]
}

export function useCommerce(snapshot: PlayerState, enabled = true) {
  const [result, setResult] = useState<{ data: Commerce | null; error: boolean }>({ data: null, error: false })
  const [revision, setRevision] = useState(0)
  useEffect(() => {
    if (!enabled) return
    let current = true
    void requireSupabase().rpc("get_s3_commerce").then(({ data, error }) => {
      if (current) setResult({ data: data as Commerce | null, error: Boolean(error) })
    })
    return () => { current = false }
  }, [snapshot, revision, enabled])
  return { ...result, reload: () => setRevision((value) => value + 1) }
}

export function CommercialPulse({ demand, regions }: { demand: RegionalDemand[]; regions: { id: number; name: string }[] }) {
  const [regionId, setRegionId] = useState(0)
  const region = regions.find(({ id }) => id === regionId) ?? regions[0]
  if (!region) return null
  const rows = demand.filter(({ region_id }) => region_id === region.id)
  if (!rows.length) return null
  return <details className="commerce-demand">
    <summary>Regional shop activity</summary>
    <label>Region <select value={region.id} onChange={(event) => setRegionId(Number(event.target.value))}>
      {regions.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
    </select></label>
    <ul>
      {rows.map((row) => <li key={row.product_id}>
        <strong>{row.product_name}</strong>
        <span>{row.activity === "observed" ? `${row.sales} sold to ${row.customers} buyers in 30 days`
          : row.activity === "thin" ? "Sales to fewer than three buyers in 30 days" : "No completed player-shop sales in 30 days"}</span>
        <small>{row.lowest_ask_cents === null ? "No player stock listed"
          : `${row.listed_units} on shelves · Lowest asking price ${commerceMoney(row.lowest_ask_cents)}`}</small>
      </li>)}
    </ul>
  </details>
}

export function OrderReadiness({ order, now }: { order: WorkshopOrder; now: number }) {
  if (order.ready_at && Date.parse(order.ready_at) > now) return <span>Bench ready at {new Intl.DateTimeFormat("en-AU", {
    timeZone: "UTC", dateStyle: "medium", timeStyle: "short",
  }).format(new Date(order.ready_at))} UTC</span>
  if (!order.inputs_ready) return <span>Waiting for recipe materials</span>
  if (!order.cash_ready) return <span>Waiting for operating cash</span>
  return <span>Ready for a paid shift</span>
}

export function useWorkshopClock(offset: number, readyAt: string | null | undefined) {
  const [tick, setTick] = useState(0)
  const now = Date.now() + offset
  useEffect(() => {
    if (!readyAt) return
    const remaining = Date.parse(readyAt) - Date.now() - offset
    if (remaining <= 0) return
    const timer = window.setTimeout(() => setTick((value) => value + 1), remaining + 100)
    return () => window.clearTimeout(timer)
  }, [offset, readyAt, tick])
  return now
}

export function WorkshopPlanner({ desk, recipes, trade, busy, clockOffset, onPost, onCancel }: {
  desk: BusinessDesk
  recipes: ConsumerRecipe[]
  trade: string
  busy: boolean
  clockOffset: number
  onPost: (recipe: number, batches: number) => Promise<boolean>
  onCancel: (id: number) => Promise<boolean>
}) {
  const [recipeId, setRecipeId] = useState(recipes[0]?.id)
  const [batches, setBatches] = useState(2)
  const recipe = recipes.find(({ id }) => id === recipeId) ?? recipes[0]
  const now = useWorkshopClock(clockOffset, desk.order?.ready_at)
  if (!recipe) return null
  const order = desk.order
  return <section className="commerce-workshop" aria-label="Crew bench">
    <header><Hammer size={20} aria-hidden="true" /><h4>Crew bench</h4></header>
    {order ? <div className="commerce-order">
      <div><strong>{order.units} × {order.product_name}</strong><OrderReadiness order={order} now={now} />
        {order.requires_credential && <small>Requires {trade}</small>}</div>
      <button className="button button-ghost" type="button" disabled={busy} onClick={() => void onCancel(order.id)}>Cancel batch</button>
    </div> : <form onSubmit={(event) => { event.preventDefault(); void onPost(recipe.id, batches) }}>
      <label>Recipe<select value={recipe.id} onChange={(event) => setRecipeId(Number(event.target.value))}>
        {recipes.map((item) => <option key={item.id} value={item.id}>{item.product_name}</option>)}
      </select></label>
      <label>Recipe batches<select value={batches} onChange={(event) => setBatches(Number(event.target.value))}>
        <option value={1}>1 · Any employee</option><option value={2}>2 · Any employee</option>
        <option value={3}>3 · {trade}</option>
      </select></label>
      <p><strong>{recipe.output_quantity * batches} × {recipe.product_name}</strong> · {recipe.inputs.map((input) => `${input.quantity * batches} ${input.name}`).join(" + ")}<br />
        {commerceMoney(recipe.operating_cost_cents * batches)} to operate + {commerceMoney(desk.max_shift_wage_cents)} {desk.employee_count ? "for the highest current shift wage" : "advertised shift wage"}.</p>
      <button className="button button-gold" type="submit" disabled={busy}>Post crew batch</button>
      {!desk.employee_count && <small>Open to your next hire. Posting costs nothing.</small>}
    </form>}
    {desk.latest_batch && <small>Last crew batch added {desk.latest_batch.units} × {desk.latest_batch.product_name} to your stock.</small>}
  </section>
}

export function ReportBusiness({ busy, onReport }: { busy: boolean; onReport: (reason: string) => Promise<boolean> }) {
  const [submitted, setSubmitted] = useState(false)
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (await onReport(String(new FormData(event.currentTarget).get("reason")))) setSubmitted(true)
  }
  return <details className="commerce-report">
    <summary>Report business</summary>
    {submitted ? <p role="status">Sent for review.</p> : <form onSubmit={submit}>
      <label>Reason<select name="reason"><option value="other">Impersonation or other</option><option value="harassment">Harassment</option>
        <option value="hate">Hateful content</option><option value="spam">Spam</option><option value="unsafe">Unsafe content</option></select></label>
      <button type="submit" className="button button-ghost" disabled={busy}>Send report</button>
    </form>}
  </details>
}
