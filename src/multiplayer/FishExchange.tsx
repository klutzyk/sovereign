import { useEffect, useState } from "react"
import { FishArt } from "../Fishing"
import { fishingLocations, speciesById, type FishingRegion } from "../domain/fishing"
import { scToCents } from "../domain/money"
import { requireSupabase } from "./supabase"

type Specimen = {
  id: number; species_id: string; length_mm: number | null; weight_g: number | null; quality: number; habitat: FishingRegion
}
type InventoryFish = Specimen & { caught_by_you: boolean; listing_id: number | null; gift_id: number | null }
type MarketFish = Specimen & { price_cents: number; seller: string; mine: boolean }
type GiftFish = Specimen & { message: string; outgoing: boolean; citizen: string; can_accept: boolean }
type History = { species_id: string; outcome: "bought" | "sold" | "gifted" | "received"; price_cents: number | null; closed_at: string }
type Exchange = { inventory: InventoryFish[]; market: MarketFish[]; gifts: GiftFish[]; history: History[] }

const money = (cents: number) => (cents / 100).toFixed(2) + " SC"
const name = (id: string) => speciesById[id]?.name ?? "Fish specimen"
const pageSize = 12

function SpecimenSummary({ fish }: { fish: Specimen }) {
  return <div className="specimen-summary">
    <FishArt speciesId={fish.species_id} />
    <span><strong>{name(fish.species_id)}</strong><small>
      {fish.length_mm === null ? "Historic catch" : fish.length_mm / 10 + " cm · " + fish.weight_g + " g"}
      {" · " + fish.quality + "% condition"}
    </small><small>{fishingLocations[fish.habitat]?.regionName}</small></span>
  </div>
}

type Props = {
  view: "inventory" | "market"
  friends: { citizen_id: number; display_name: string }[]
  balance: number
  travelling: boolean
  busy: boolean
  action: (name: string, args: Record<string, unknown>, success: string) => Promise<boolean>
  actionKey: () => string
  navigateOther: () => void
}

export function FishExchange({ view, friends, balance, travelling, busy, action, actionKey, navigateOther }: Props) {
  const [revision, setRevision] = useState(0)
  const [data, setData] = useState<Exchange | null>(null)
  const [error, setError] = useState("")
  const [page, setPage] = useState(0)
  useEffect(() => {
    const cancel = new AbortController()
    void requireSupabase().rpc("get_fish_exchange", { p_inventory_offset: page * pageSize }).abortSignal(cancel.signal).then((result) => {
      if (cancel.signal.aborted) return
      if (result.error) setError(result.error.code === "PGRST202" ? "Fish exchange becomes available after the world database is upgraded." : result.error.message)
      else {
        setError("")
        setData(result.data as Exchange)
      }
    })
    return () => cancel.abort()
  }, [revision, page, travelling, balance])

  const run = async (rpc: string, args: Record<string, unknown>, message: string) => {
    if (await action(rpc, { ...args, p_idempotency_key: actionKey() }, message)) setRevision((n) => n + 1)
  }
  const cancelListing = (id: number) => void run("cancel_resale_listing", { p_listing_id: id }, "Fish listing withdrawn.")
  const respond = (id: number, accept: boolean, outgoing: boolean) =>
    void run("respond_to_possession_gift", { p_gift_id: id, p_accept: accept }, accept ? "Fish gift accepted." : outgoing ? "Offer withdrawn." : "Fish gift declined.")

  return <section className="fish-exchange panel">
    <header><h2>{view === "inventory" ? "Retained fish" : "Regional fish listings"}</h2>
      <button className="button button-ghost" onClick={navigateOther}>{view === "inventory" ? "Browse fish listings" : "My retained fish"}</button></header>
    {error && <p role="status">{error}</p>}
    {!error && !data && <p role="status">Looking for fish…</p>}
    {data && view === "market" && <>
      <p>{travelling ? "Arrive in a region to browse and buy fish." : "Buy individual specimens listed by citizens in this region."}</p>
      {!data.market.length && !travelling && <p>No citizens have listed fish here yet.</p>}
      <div className="specimen-grid">{data.market.map((fish) => <article key={fish.id} className="specimen-card">
        <SpecimenSummary fish={fish} /><small>Listed by {fish.seller}</small><strong>{money(fish.price_cents)}</strong>
        {fish.mine ? <button className="button button-ghost" disabled={busy} onClick={() => cancelListing(fish.id)}>Cancel listing</button>
          : <button className="button button-gold" disabled={busy || travelling || balance < fish.price_cents} onClick={() => {
            if (window.confirm("Buy " + name(fish.species_id) + " for " + money(fish.price_cents) + "?")) {
              void run("buy_resale_listing", { p_listing_id: fish.id }, "Fish transferred to your inventory.")
            }
          }}>{balance < fish.price_cents ? "Not enough money" : "Buy fish"}</button>}
      </article>)}</div>
    </>}
    {data && view === "inventory" && <>
      {travelling && <p>Arrive before listing a fish or accepting a gift.</p>}
      {!data.inventory.length && !page && <p>Keep a catch while fishing, buy a specimen or accept a gift to start your inventory.</p>}
      <div className="specimen-grid">{data.inventory.slice(0, pageSize).map((fish) => <article key={fish.id} className="specimen-card">
        <SpecimenSummary fish={fish} /><small>{fish.caught_by_you ? "Caught by you" : "Acquired from a citizen"}</small>
        {fish.listing_id !== null ? <button className="button button-ghost" disabled={busy} onClick={() => cancelListing(fish.listing_id!)}>Cancel listing</button>
          : fish.gift_id !== null ? <small>Gift pending</small>
          : <details><summary>Sell or gift</summary>
            <form onSubmit={(event) => { event.preventDefault(); const form = new FormData(event.currentTarget);
              void run("list_fish_for_resale", { p_catch_id: fish.id, p_price_cents: scToCents(form.get("price")) }, "Fish listed in your region.")
            }}>
              <label>Price (SC)<input name="price" type="number" required min="1" max="1000000" step="0.01" /></label>
              <button className="button button-gold" disabled={busy || travelling}>List fish</button>
            </form>
            {!!friends.length && <form onSubmit={(event) => { event.preventDefault(); const form = new FormData(event.currentTarget);
              void run("offer_fish_gift", { p_catch_id: fish.id, p_recipient_citizen_id: Number(form.get("friend")), p_message: String(form.get("message")) }, "Fish gift offered.")
            }}>
              <label>Friend<select name="friend" required><option value="">Choose a friend</option>{friends.map((friend) => <option key={friend.citizen_id} value={friend.citizen_id}>{friend.display_name}</option>)}</select></label>
              <label>Message<input name="message" maxLength={160} /></label>
              <button className="button button-ghost" disabled={busy || travelling}>Offer fish gift</button>
            </form>}
          </details>}
      </article>)}</div>
      {(page > 0 || data.inventory.length > pageSize) && <div className="specimen-pages">
        <button className="button button-ghost" disabled={page === 0} onClick={() => setPage(page - 1)}>Previous fish</button>
        <button className="button button-ghost" disabled={data.inventory.length <= pageSize} onClick={() => setPage(page + 1)}>More fish</button>
      </div>}
      {!!data.gifts.length && <><h3>Fish gifts</h3><div className="specimen-grid">{data.gifts.map((gift) => <article key={gift.id} className="specimen-card">
        <SpecimenSummary fish={gift} /><p>{gift.outgoing ? "Offered to " : "From "}{gift.citizen}{gift.message && " · " + gift.message}</p>
        {!gift.outgoing && <button className="button button-gold" disabled={busy || travelling || !gift.can_accept} onClick={() => respond(gift.id, true, false)}>Accept gift</button>}
        <button className="button button-ghost" disabled={busy} onClick={() => respond(gift.id, false, gift.outgoing)}>{gift.outgoing ? "Withdraw gift" : "Decline gift"}</button>
      </article>)}</div></>}
      {!!data.history.length && <details className="fish-history"><summary>Fish transaction history</summary><div className="compact-list">
        {data.history.map((entry, index) => <div key={entry.closed_at + "-" + index}><span><strong>{name(entry.species_id)} · {entry.outcome}</strong><small>{new Date(entry.closed_at).toLocaleString("en-AU", { timeZone: "UTC" })} UTC</small></span><strong>{entry.price_cents === null ? "Gift" : money(entry.price_cents)}</strong></div>)}
      </div></details>}
    </>}
  </section>
}
