import { useEffect, useState } from "react"
import { requireSupabase } from "./supabase"

export type DiscoveryEntry = {
  kind: "enterprise" | "shop" | "work" | "home" | "collection" | "event" | "transport"
  id: number
  citizen_id: number
  region_id: number | null
  display_name: string
  title: string
}

const destinations: Record<DiscoveryEntry["kind"], string> = {
  enterprise: "Visit business",
  shop: "See item",
  work: "See vacancy",
  home: "Visit home",
  collection: "View citizen",
  event: "Open event",
  transport: "See carrier",
}
const labels: Record<DiscoveryEntry["kind"], string> = {
  enterprise: "Opened a business",
  shop: "Stocked the shop",
  work: "Offering employment",
  home: "Sharing their home",
  collection: "Completed a collection",
  event: "Hosting an event",
  transport: "Offering deliveries",
}

export function TownDiscovery({ busy, open }: { busy: boolean; open: (entry: DiscoveryEntry) => void }) {
  const [entries, setEntries] = useState<DiscoveryEntry[] | null>(null)
  const [error, setError] = useState(false)
  const [expanded, setExpanded] = useState(false)
  useEffect(() => {
    if (busy) return
    const abort = new AbortController()
    void requireSupabase().rpc("get_town_discovery").abortSignal(abort.signal).then((result) => {
      if (abort.signal.aborted) return
      setError(Boolean(result.error))
      setEntries(result.error ? null : result.data as DiscoveryEntry[])
    })
    return () => abort.abort()
  }, [busy])
  return <section className="panel town-discovery-board" aria-label="Around Aster"><h2>Around Aster</h2>
    {error ? <p role="status">Citizen notices are currently unavailable.</p>
      : !entries ? <p>Looking for citizen notices…</p>
      : entries.length === 0 ? <p>There are no citizen notices to show yet. Check back when someone opens a shop, posts an event or shares a home.</p>
      : <><div className="compact-list">{entries.slice(0, expanded ? entries.length : 4).map((entry) =>
        <div key={entry.kind + "-" + entry.id}><span><small>{labels[entry.kind]} · {entry.display_name}</small><strong>{entry.title}</strong></span>
          <button className="button button-ghost" onClick={() => open(entry)}>{destinations[entry.kind]}</button></div>)}</div>
        {entries.length > 4 && <button className="button button-ghost" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>{expanded ? "Show fewer notices" : "More notices"}</button>}
      </>}
  </section>
}
