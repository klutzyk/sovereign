import { Award, Check, ChevronRight } from "lucide-react"
import { professions, type Profession } from "../domain/work"
import { awardPath } from "./SocietyDiscovery"
import "./career.css"

export type CareerBrief = {
  id: "care" | "pace"
  title: string
  instruction: string
  completed_on: string | null
  ready_on: string | null
}

export type CareerPortfolio = Record<Profession, {
  title: string
  qualified: boolean
  public_award_id: string | null
  briefs: CareerBrief[]
}>

type Assignment = { profession: Profession; brief?: CareerBrief["id"] | null }

const utcDay = new Intl.DateTimeFormat("en-AU", { dateStyle: "medium", timeZone: "UTC" })

export function CareerBoard({ career, available, active, canStart, busy, onStart }: {
  career: CareerPortfolio
  available: Profession[]
  active: Assignment | null
  canStart: boolean
  busy: boolean
  onStart: (profession: Profession, brief: CareerBrief) => void
}) {
  const tracks = [...available, ...(Object.keys(professions) as Profession[]).filter((profession) => !available.includes(profession))]
  return <section className="career-board" aria-labelledby="career-title">
    <header>
      <h2 id="career-title">Build a trade</h2>
      <p>Meet both paid briefs on separate UTC days to earn a credential and unlock advanced tools. Your progress follows you between employers.</p>
    </header>
    <div className="career-tracks">
      {tracks.map((profession) => {
        const track = career[profession]
        const atWork = available.includes(profession)
        const completed = track.briefs.filter((brief) => brief.completed_on).length
        return <article className="career-track" key={profession}>
          <div className="career-track-title">
            <div><p>{professions[profession].name}</p><h3>{track.title}</h3></div>
            <span aria-label={track.qualified ? "Credential earned" : `${completed} of 2 briefs complete`}>
              {track.qualified ? <Award aria-hidden="true" size={21} /> : `${completed}/2`}
            </span>
          </div>
          {track.qualified ? <div className="career-qualified">
            <p>{professions[profession].advanced} unlocked</p>
            {track.public_award_id ? <a className="button button-ghost" href={awardPath(track.public_award_id)}>View credential <ChevronRight size={16} /></a>
              : <small>Public recognition is off in your profile settings.</small>}
          </div> : <ul className="career-briefs">
            {track.briefs.map((brief) => {
              const inProgress = active?.profession === profession && active.brief === brief.id
              return <li key={brief.id}>
                {atWork && canStart && !brief.completed_on && !brief.ready_on
                  ? <button type="button" disabled={busy} onClick={() => onStart(profession, brief)}>
                    <span><strong>{inProgress ? `Resume · ${brief.title}` : brief.title}</strong><small>{brief.instruction}</small></span>
                    <ChevronRight aria-hidden="true" size={17} />
                  </button>
                  : <div>
                    <span><strong>{brief.title}</strong><small>{brief.completed_on ? `Credited ${utcDay.format(new Date(brief.completed_on))} UTC`
                      : brief.ready_on ? `Opens ${utcDay.format(new Date(brief.ready_on))} UTC`
                      : inProgress ? "In progress" : brief.instruction}</small></span>
                    {brief.completed_on && <Check aria-hidden="true" size={17} />}
                  </div>}
              </li>
            })}
          </ul>}
          {!atWork && !track.qualified && <p className="career-availability">Requires a job in this trade or at Public Works.</p>}
        </article>
      })}
    </div>
  </section>
}
