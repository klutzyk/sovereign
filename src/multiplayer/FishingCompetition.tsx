import { useEffect, useState } from 'react'
import { ArrowRight, Clock3, Trophy } from 'lucide-react'
import { CitizenAvatar } from '../CitizenAvatar'
import type { PreviewAvatar } from '../domain/preview'
import { useSocietyRead } from './societyRead'
import './fishing-competition.css'

export const cupPath = (id: string) => `/competitions/${id}`
export const fishingPath = '/?mode=multiplayer#/activities/fishing'

export type CupSummary = {
  id: string
  name: string
  starts_at: string
  ends_at: string
  certified_at: string | null
  status: 'upcoming' | 'open' | 'pending' | 'certified'
  outcome: 'empty' | 'uncontested' | 'insufficient' | 'winner' | 'shared' | null
  daily_attempts: number
  minimum_participants: number
}
export type MeasuredCatch = {
  species: string
  region: string
  length_mm: number
  weight_g: number
  caught_at: string
  kept: boolean
}
type Standing = {
  citizen: { id: string; name: string; avatar: PreviewAvatar; x_handle: string | null }
  rank: number
  score: number
  catch: MeasuredCatch
  award_id: string | null
}
export type FishingCup = CupSummary & {
  world: string
  nation: string
  participants: number
  standings: Standing[]
  previous_id: string | null
  next_id: string | null
}
type CupDashboard = {
  current: FishingCup | null
  personal: { joined: boolean; score: number | null; catch: MeasuredCatch | null; rank: number | null; attempts_used: number } | null
  history: (CupSummary & { personal_rank: number | null; personal_score: number | null })[]
  records: { id: string; name: string; citizen_id: string; catch: MeasuredCatch }[]
  catch_result: keyof typeof catchMessages | null
}

const dateUTC = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
const localDeadline = new Intl.DateTimeFormat(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZoneName: 'short' })
export const cupPeriod = (cup: CupSummary) => `${dateUTC.formatRange(new Date(cup.starts_at), new Date(cup.ends_at))} UTC`
export const catchLabel = (fish: MeasuredCatch) => `${fish.length_mm / 10} cm ${fish.species} · ${fish.region}`

export function cupOutcome(cup: CupSummary) {
  if (cup.status === 'open') return 'Fishing now'
  if (cup.status === 'upcoming') return 'Upcoming'
  if (cup.status === 'pending') return 'Awaiting certification'
  switch (cup.outcome) {
    case 'winner': return 'Champion certified'
    case 'shared': return 'Joint champions certified'
    case 'uncontested': return 'Uncontested result'
    case 'insufficient': return 'Field below the minimum'
    case 'empty': return 'No qualifying catches'
    default: return 'Certified results'
  }
}
const catchMessages = {
  before_entry: 'This cast started before you entered the Cup.',
  outside_slots: 'This was an ordinary cast outside your Cup slots.',
  deadline: 'This catch finished after the Cup deadline.',
  reeling: 'A Cup catch needs at least 85% reeling quality.',
  unmeasured: 'This specimen had no eligible measurement.',
  best: 'New Cup personal best.',
  counted: 'Cup catch recorded. Your best score still stands.',
}

export function CupRules({ cup }: { cup: CupSummary }) {
  return <p className="cup-rules">Your first {cup.daily_attempts} casts each UTC day after entering count, even if abandoned.
    Keep or release a firsthand catch before the deadline with at least 85% reeling quality.
    Every species scores 0–1,000 based on its precise length relative to its species. Your best score places.
    A title takes {cup.minimum_participants} qualifying anglers. Equal scores share the place.</p>
}

export function CupStandings({ cup }: { cup: FishingCup }) {
  if (!cup.standings.length) return <p>{cup.participants ? 'There are no public scores on this page.' :
    cup.status === 'certified' ? 'The Cup closed without a qualifying catch.' : 'No qualifying catches yet.'}</p>
  return <ol className="cup-standings" aria-label="Public standings">{cup.standings.slice(0, 10).map((row) => <li key={row.citizen.id}>
    <span className="cup-place" aria-label={`Place ${row.rank}`}>{row.rank}</span>
    <CitizenAvatar avatar={row.citizen.avatar} name={row.citizen.name} compact />
    <div><a href={`/citizens/${row.citizen.id}`}>{row.citizen.name}</a>
      <small>{catchLabel(row.catch)}</small></div>
    <div className="cup-points"><strong>{row.score.toLocaleString()} pts</strong>
      {row.award_id && <a href={`/accomplishments/${row.award_id}`}>View title</a>}</div>
  </li>)}</ol>
}

export function FishingCupPanel({ busy, join, revision, session, onFish, clockOffset = 0 }: {
  busy: boolean; join: (id: string) => Promise<boolean>; revision: number; session: string | null
  onFish: () => void; clockOffset?: number
}) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const tick = window.setInterval(() => setNow(Date.now()), 15_000)
    return () => window.clearInterval(tick)
  }, [])
  const { data, pending, error } = useSocietyRead<CupDashboard>(
    'get_s3_competitions', true, session ? JSON.stringify({ p_session: session }) : '', `${revision}-${Math.floor(now / 45_000)}`,
  )
  const cup = data?.current
  const personal = data?.personal
  const leader = cup?.standings[0]?.rank === 1 ? cup.standings[0] : null
  const minutes = cup ? Math.ceil((Date.parse(cup.ends_at) - now - clockOffset) / 60_000) : 0
  const timeLeft = minutes >= 1440 ? `${Math.floor(minutes / 1440)}d ${Math.floor(minutes % 1440 / 60)}h left` :
    minutes >= 60 ? `${Math.floor(minutes / 60)}h ${minutes % 60}m left` : minutes > 0 ? `${minutes}m left` : 'Entries closed'
  return <section className="fishing-cup" aria-labelledby="fishing-cup-title">
    <div className="cup-heading">
      <span className="cup-emblem"><Trophy aria-hidden="true" size={23} /></span>
      <div><h2 id="fishing-cup-title">{cup?.name ?? 'Aster Anglers’ Cup'}</h2>
        <p>{cup ? <><Clock3 aria-hidden="true" size={14} /> <strong>{timeLeft}</strong> · Ends <time dateTime={cup.ends_at}>{localDeadline.format(new Date(cup.ends_at))}</time></> :
          pending ? 'Opening the competition…' : error ? 'Cup standings are temporarily unavailable.' : 'There is no open Cup right now.'}</p></div>
    </div>
    {cup && <>
      {!personal?.joined && <p className="cup-summary">Fish any local water with your starter rod. Your best catch can earn a public title under your recognition settings.</p>}
      {personal?.joined && <div className="cup-personal" aria-live="polite">
        <p><strong>Your Cup</strong> · {Math.max(0, cup.daily_attempts - personal.attempts_used)} of {cup.daily_attempts} scoring casts left today (UTC)</p>
        <p>{personal.catch && personal.score !== null ? <><strong>{personal.score.toLocaleString()} pts</strong>{personal.rank !== null && ` · Place ${personal.rank}`} · {catchLabel(personal.catch)}</> :
          'Land and keep or release your first qualifying catch.'}</p>
      </div>}
      <div className="cup-actions">
        {!personal?.joined && <button className="button button-gold" type="button" disabled={busy || minutes <= 0} onClick={() => void join(cup.id)}>Enter this week’s Cup</button>}
        {personal?.joined && <button className="text-link" type="button" onClick={onFish}>Go to the water <ArrowRight size={16} /></button>}
        <a className="text-link" href={cupPath(cup.id)}>Public standings <ArrowRight size={16} /></a>
        <span>{cup.participants} {cup.participants === 1 ? 'angler scored' : 'anglers scored'}</span>
      </div>
      {leader && <p className="cup-leader">Leading · <a href={`/citizens/${leader.citizen.id}`}>{leader.citizen.name}</a>
        <strong>{leader.score.toLocaleString()} pts</strong></p>}
    </>}
    {session && data?.catch_result && <p role="status" className="cup-feedback">{catchMessages[data.catch_result]}</p>}
    <div className="cup-footer">
      {cup && <details className="cup-details"><summary>How scoring works</summary>
        <CupRules cup={cup} /><p>Visibility follows the recognition setting in your account.</p>
      </details>}
      {Boolean(data?.history.length) && <details className="cup-details"><summary>Past Cups and your results</summary>
      <ul>{data?.history.map((past) => <li key={past.id}>
        <a href={cupPath(past.id)}>{cupPeriod(past)}</a>
        <span>{cupOutcome(past)}{past.personal_rank !== null && ` · Your result: place ${past.personal_rank}, ${past.personal_score?.toLocaleString()} pts`}</span>
      </li>)}</ul>
      </details>}
      {data && <details className="cup-details"><summary>National fishing records</summary>
      {data.records.length ? <ul>{data.records.map((record) => <li key={record.id}>
        <a href={`/accomplishments/${record.id}`}>{catchLabel(record.catch)}</a>
        <span><a href={`/citizens/${record.citizen_id}`}>{record.name}</a> · {dateUTC.format(new Date(record.catch.caught_at))}</span>
      </li>)}</ul> : <p>No national fishing records are publicly listed.</p>}
      </details>}
    </div>
  </section>
}
