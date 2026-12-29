import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { ArrowUpRight, Clock3, Landmark, Vote } from "lucide-react";
import { CitizenAvatar } from "../CitizenAvatar";
import { centsToSC, scToCents } from "../domain/money";
import type { PreviewAvatar } from "../domain/preview";
import { requireSupabase } from "./supabase";
import type { GovernmentPrograms, WorldState } from "./types";
import "./government.css";

type Person = { id: number; name: string; avatar: PreviewAvatar; x_handle: string | null };
export type Campaign = {
  id: number; citizen_id: number; citizen: Person | null; slogan: string | null; manifesto: string | null;
  party: string | null; discussion_id: number | null; priorities: string[]; votes: number | null; endorsements: number | null; party_endorsements: string[]; eligible: boolean;
};
export type Election = {
  id: number; title: string; nation: string; world: string; status: "open" | "closed" | "cancelled";
  starts_at: string; voting_starts_at: string | null; ends_at: string; certified_at: string | null; quorum: number | null;
  outcome: "elected" | "tie" | "no_candidates" | "no_quorum" | "charter_transition" | null;
  winner_candidate_id: number | null; winner: Person | null; eligible_count: number | null; turnout: number | null; candidates: Campaign[];
};
type ActiveElection = Election & { can_vote: boolean; has_voted: boolean; my_candidate_id: number | null; endorsed_candidate_id: number | null };
export type PublicCampaign = Campaign & { election: Election };
type ProjectKind = "transport" | "park" | "market_hall" | "community_centre";
type PolicyKind = "market_tax" | "income_tax" | "corporate_tax" | "food_subsidy" | "welfare_payment";
export type Decision = {
  id: number; title: string; summary: string | null; policy_type: PolicyKind | "project_appropriation";
  proposed_value: number; previous_value: number | null; status: "voting" | "enacted" | "rejected" | "withdrawn";
  outcome: "approved" | "rejected" | "tie" | "no_quorum" | null; quorum: number | null;
  voting_starts_at: string | null; closes_at: string; decided_at: string | null;
  proposer: Person | null; world: string; nation: string; project_id: number | null; project_type: ProjectKind | null; region: string | null;
  settlement_id: number | null; yes_votes: number | null; no_votes: number | null; statement_id: number | null; can_vote: boolean; has_voted: boolean;
};
type Project = { id: number; name: string; region: string; type: ProjectKind; gap_cents: number; reserve_cents: number; available: boolean };
type Term = { id: number; president: Person | null; minister: Person | null; ends_at: string; concluded_at: string | null; election_id: number | null };
type GovernmentState = {
  nation: string; server_now: string; population: number; election_minimum: number; minister_minimum: number;
  president: Person | null; minister: Person | null; minister_seated: boolean; founding: boolean; term_ends_at: string | null; term_days: number;
  next_campaign_at: string | null; election: ActiveElection | null; elections: Election[]; decisions: Decision[]; terms: Term[];
  projects: Project[]; capacity: number; can_propose_policy: boolean; can_propose_project: boolean; is_minister: boolean;
  rates: Record<PolicyKind, number>;
  can_appoint: boolean; can_volunteer: boolean; volunteered: boolean; volunteers: Person[];
  budget: { available_cents: number; floor_cents: number; held_cents: number; recent_revenue_cents: number; cap_cents: number; legacy_pledges_cents: number };
};
type Submit = (rpc: string, args: Record<string, unknown>, success: string) => Promise<boolean>;

const priorities: Record<string, string> = { jobs: "Jobs", living_costs: "Cost of living", public_transport: "Public transport", trade: "Trade" };
const projectEffects: Record<ProjectKind, string> = {
  transport: "Connected routes gain one improvement level, up to three. Coach trips cost up to 1 SC less and take up to one minute less.",
  park: "Organisers can list a festival here while they have one other announced event.",
  market_hall: "Organisers can list a market or business fair here while they have one other announced event.",
  community_centre: "Organisers can list an exhibition or festival here while they have one other announced event.",
};
export function publicProjectEffect(kind: string) {
  return projectEffects[kind as ProjectKind];
}
const policies: Record<PolicyKind, { label: string; min: number; max: number; limit: number; effect: string }> = {
  market_tax: { label: "Market tax", min: 0, max: 600, limit: 200, effect: "Changes the tax buyers pay on resource trades. Revenue depends on how much people trade." },
  income_tax: { label: "Income tax", min: 500, max: 2500, limit: 300, effect: "Changes tax withheld from paid shifts. A lower rate leaves workers more of each wage." },
  corporate_tax: { label: "Corporate tax", min: 500, max: 3000, limit: 300, effect: "Changes the tax on eligible business sales." },
  food_subsidy: { label: "Food subsidy", min: 0, max: 2500, limit: 1000, effect: "Changes what the treasury pays toward eligible food purchases within the daily allowance." },
  welfare_payment: { label: "Daily wellbeing payment", min: 0, max: 1000, limit: 500, effect: "Changes the daily payment eligible citizens can claim while funds are available." },
};
const currency = (cents: number) => Number(centsToSC(cents)).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " SC";
const policyValue = (kind: PolicyKind, value: number) => kind === "welfare_payment" ? currency(value) : String(value / 100) + "%";
export const civicUTC = (date: string) => new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" }).format(new Date(date)) + " UTC";
const timestamp = (date: string | null) => date ? Date.parse(date) : Number.POSITIVE_INFINITY;
const countdown = (date: string, now: number) => {
  const minutes = Math.max(0, Math.ceil((Date.parse(date) - now) / 60_000));
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor(minutes / 60) % 24;
  return days ? days + "d " + hours + "h" : hours ? hours + "h " + minutes % 60 + "m" : minutes + "m";
};
function submitForm(event: FormEvent<HTMLFormElement>, handler: (data: FormData) => void) {
  event.preventDefault();
  handler(new FormData(event.currentTarget));
}

export function OfficeIdentity({ person }: { person: Person }) {
  return <div className="civic-person"><CitizenAvatar avatar={person.avatar} name={person.name} compact />
    <div><a href={"/citizens/" + person.id}>{person.name}</a>{person.x_handle && <small>@{person.x_handle} · Verified on X</small>}</div>
  </div>;
}

export function CampaignCard({ campaign, winner = false, currentPage = false, children }: {
  campaign: Campaign; winner?: boolean; currentPage?: boolean; children?: ReactNode;
}) {
  return <article className={"civic-candidate" + (winner ? " civic-winner" : "")}>
    {campaign.citizen ? <OfficeIdentity person={campaign.citizen} /> : <strong>Candidate {campaign.id}</strong>}
    {campaign.party && <small>{campaign.party}</small>}
    {campaign.slogan && !currentPage && <h3>{campaign.slogan}</h3>}
    {campaign.priorities.length > 0 && <p className="civic-priorities">{campaign.priorities.map((item) => <span key={item}>{priorities[item]}</span>)}</p>}
    {campaign.manifesto && <p className="civic-manifesto">{campaign.manifesto}</p>}
    {campaign.votes !== null && <strong>{campaign.votes} {campaign.votes === 1 ? "ballot" : "ballots"}{winner ? " · Elected" : ""}</strong>}
    {campaign.endorsements !== null && <small>{campaign.endorsements} citizen {campaign.endorsements === 1 ? "endorsement" : "endorsements"}
      {campaign.party_endorsements.length > 0 && " · Endorsed by " + campaign.party_endorsements.join(", ")}</small>}
    <div className="civic-actions">{campaign.citizen && !currentPage && <a className="text-link" href={"/campaigns/" + campaign.id}>Campaign page <ArrowUpRight size={14} /></a>}{children}</div>
  </article>;
}

export function electionResult(election: Election) {
  if (election.outcome === "tie") return "Tie · No president elected";
  if (election.outcome === "no_quorum") return "Turnout fell short · No president elected";
  if (election.outcome === "no_candidates") return "No eligible candidates stood";
  if (election.outcome === "charter_transition") return "Ended at the charter transition";
  if (election.winner_candidate_id) return election.winner ? election.winner.name + " elected president" : "President elected";
  return election.status === "open" ? "Election in progress" : "No winner recorded";
}

export function decisionStatus(decision: Decision) {
  if (decision.outcome === "no_quorum") return "Turnout fell short";
  if (decision.outcome === "tie") return "Tied vote";
  if (decision.status === "enacted") return "Approved";
  if (decision.status === "rejected") return "Rejected";
  return decision.status === "withdrawn" ? "Withdrawn at charter transition" : "Open decision";
}

export function DecisionCard({ decision, currentPage = false, children }: { decision: Decision; currentPage?: boolean; children?: ReactNode }) {
  return <article className="civic-decision">
    <p className="civic-overline">{decisionStatus(decision)}{decision.region && " · " + decision.region}</p>
    {!currentPage && <h3>{decision.title}</h3>}<p>{decision.summary}</p>
    <p className="civic-effect">{decision.policy_type === "project_appropriation" ? <>
      <strong>{currency(decision.proposed_value)} from the public budget</strong>
      {decision.project_type && <span>{projectEffects[decision.project_type]}</span>}
    </> : <>
      <strong>{policies[decision.policy_type].label} {decision.previous_value !== null
        && <>{policyValue(decision.policy_type, decision.previous_value)} <span aria-label="to">→</span> </>}{policyValue(decision.policy_type, decision.proposed_value)}</strong>
      <span>{policies[decision.policy_type].effect}</span>
    </>}</p>
    {decision.proposer && <small>Proposed by <a href={"/citizens/" + decision.proposer.id}>{decision.proposer.name}</a></small>}
    {decision.yes_votes !== null && <p className="civic-tally">{decision.yes_votes} approve · {decision.no_votes} oppose{decision.quorum && " · " + decision.quorum + " ballots needed"}</p>}
    {decision.settlement_id && <small>Public ledger receipt #{decision.settlement_id}</small>}
    {children}
  </article>;
}

function CampaignForm({ election, party, submit, busy }: { election: ActiveElection; party: string | null; submit: Submit; busy: boolean }) {
  return <details className="civic-form-box"><summary>Stand for president</summary>
    <form className="civic-form" onSubmit={(event) => submitForm(event, (data) => {
      void submit("register_campaign", {
        p_election_id: election.id, p_slogan: data.get("slogan"), p_priorities: data.getAll("priority"),
        p_manifesto: data.get("manifesto"), p_independent: data.get("affiliation") !== "party",
      }, "Your campaign is live.");
    })}>
      <label>Slogan<input name="slogan" minLength={4} maxLength={80} required /></label>
      <fieldset><legend>Choose one or two priorities</legend><div className="civic-checks">
        {Object.entries(priorities).map(([key, label]) => <label key={key}><input type="checkbox" name="priority" value={key} />{label}</label>)}
      </div></fieldset>
      {party && <label>Affiliation<select name="affiliation"><option value="independent">Independent</option><option value="party">{party}</option></select></label>}
      <label>Manifesto<textarea name="manifesto" minLength={20} maxLength={800} rows={3} required /></label>
      <button className="button button-gold" disabled={busy}>Publish campaign</button>
    </form>
  </details>;
}

function PolicyForm({ rates, submit, busy }: {
  rates: Record<PolicyKind, number>; submit: Submit; busy: boolean;
}) {
  const [kind, setKind] = useState<PolicyKind>("market_tax");
  const current = rates[kind];
  const policy = policies[kind];
  return <details className="civic-form-box"><summary>Propose a policy change</summary>
    <form className="civic-form" onSubmit={(event) => submitForm(event, (data) => {
      void submit("propose_policy", {
        p_title: data.get("title"), p_summary: data.get("summary"), p_policy_type: kind, p_proposed_value: scToCents(data.get("value")),
      }, "Your proposal is open for discussion.");
    })}>
      <label>Policy<select value={kind} onChange={(event) => setKind(event.currentTarget.value as PolicyKind)}>
        {Object.entries(policies).map(([key, description]) => <option key={key} value={key}>{description.label}</option>)}
      </select></label>
      <p>{policy.effect} Current value {policyValue(kind, current)}.</p>
      <label>{kind === "welfare_payment" ? "New daily payment in SC" : "New rate (%)"}<input name="value" key={kind} type="number" step="0.01"
        min={Math.max(policy.min, current - policy.limit) / 100} max={Math.min(policy.max, current + policy.limit) / 100} required /></label>
      <label>Proposal title<input name="title" minLength={5} maxLength={100} required /></label>
      <label>Why should citizens approve this change?<textarea name="summary" minLength={20} maxLength={600} rows={3} required /></label>
      <button className="button button-gold" disabled={busy}>Open referendum</button>
    </form>
  </details>;
}

function ProjectForm({ state, submit, busy }: { state: GovernmentState; submit: Submit; busy: boolean }) {
  const eligible = state.projects.filter((project) => project.available && project.gap_cents <= state.budget.cap_cents);
  const [selected, setSelected] = useState<number | null>(null);
  const project = eligible.find((item) => item.id === selected) ?? eligible[0];
  if (!project) return <p>There are no projects within the appropriation limit.</p>;
  const remaining = state.budget.available_cents - project.reserve_cents;
  const earlierPledges = state.budget.legacy_pledges_cents - (project.reserve_cents - project.gap_cents);
  const blocked = remaining < state.budget.floor_cents + earlierPledges;
  return <details className="civic-form-box"><summary>Propose project funding</summary>
    <form className="civic-form" onSubmit={(event) => submitForm(event, (data) => {
      void submit("propose_project", { p_project_id: project.id, p_summary: data.get("summary") }, "Funds reserved. The project is open for discussion.");
    })}>
      <label>Regional project<select value={project.id} onChange={(event) => setSelected(Number(event.currentTarget.value))}>
        {eligible.map((item) => <option key={item.id} value={item.id}>{item.name} · {item.region}</option>)}
      </select></label>
      <p>{projectEffects[project.type]}</p>
      <dl className="civic-budget"><div><dt>Funding gap</dt><dd>{currency(project.gap_cents)}</dd></div>
        <div><dt>Held for vote</dt><dd>{currency(project.reserve_cents)}</dd></div><div><dt>Remaining in treasury</dt><dd>{currency(remaining)}</dd></div></dl>
      {blocked && <p role="status">The treasury must retain its spending floor and cover earlier project pledges.</p>}
      <label>Why fund this project now?<textarea name="summary" minLength={20} maxLength={600} rows={3} required /></label>
      <button className="button button-gold" disabled={busy || blocked}>Reserve funds and open referendum</button>
    </form>
  </details>;
}

export function Government({ citizen, party, canEndorseForParty, government, programs, busy, action, actionKey, target }: {
  citizen: number; party: string | null; canEndorseForParty: boolean; government: WorldState["government"];
  programs?: GovernmentPrograms; busy: boolean; action: Submit; actionKey: () => string; target: string;
}) {
  const [state, setState] = useState<GovernmentState | null>(null);
  const [error, setError] = useState(false);
  const [revision, refresh] = useState(0);
  const [offset, setOffset] = useState(0);
  const [clock, setClock] = useState(Date.now);
  const ready = state !== null;
  useEffect(() => {
    let mounted = true;
    async function read() {
      const { data, error } = await requireSupabase().rpc("get_s2_government");
      if (!mounted) return;
      setError(Boolean(error) || !data);
      if (!error && data) {
        const state = data as GovernmentState;
        setState(state);
        setOffset(Date.parse(state.server_now) - Date.now());
      }
    }
    void read();
    const poll = window.setInterval(() => { if (!document.hidden) void read(); }, 25_000);
    const timer = window.setInterval(() => setClock(Date.now()), 1000);
    return () => { mounted = false; window.clearInterval(poll); window.clearInterval(timer); };
  }, [citizen, revision]);
  useEffect(() => {
    if (!ready || !target) return;
    const element = document.getElementById(target);
    element?.scrollIntoView({ block: "center" });
    element?.focus({ preventScroll: true });
  }, [ready, target]);
  const submit: Submit = async (rpc, args, success) => {
    const ok = await action(rpc, { ...args, p_idempotency_key: actionKey() }, success);
    if (ok) refresh((previous) => previous + 1);
    return ok;
  };
  if (!state) return <section className="civic-panel"><h1>Government</h1>{error
    ? <p role="status">The civic register is unavailable. <button className="text-link" onClick={() => refresh((previous) => previous + 1)}>Try again</button></p>
    : <p role="status">Opening the civic register…</p>}</section>;
  const now = clock + offset;
  const election = state.election;
  const decision = state.decisions.find((item) => item.status === "voting");
  const termActive = state.term_ends_at !== null && timestamp(state.term_ends_at) > now;
  const campaignOpen = election && now >= timestamp(election.starts_at) && now < timestamp(election.voting_starts_at);
  const ballotsOpen = election && now >= timestamp(election.voting_starts_at) && now < timestamp(election.ends_at);
  const decisionOpen = decision && now >= timestamp(decision.voting_starts_at) && now < timestamp(decision.closes_at);
  const canIntroduce = !decision && state.capacity > 0 && termActive;
  const rates = state.rates ?? {
    market_tax: government.market_tax_bps, income_tax: government.income_tax_bps, corporate_tax: government.corporate_tax_bps,
    food_subsidy: programs?.food_subsidy_bps ?? 0, welfare_payment: programs?.welfare_payment_cents ?? 0,
  };
  const run = (rpc: string, args: Record<string, unknown>, success: string) => void submit(rpc, args, success);
  return <div className="civic-page">
    <section className="civic-hero">
      <div><p className="civic-overline"><Landmark size={16} /> {state.nation} · Civic register</p><h1>Government</h1>
        <p>{termActive ? "Citizens approve national changes by referendum." : "Public services continue under the founding rules while the presidency is vacant."}</p>
        <div className="civic-actions"><a href="#/people/community" className="text-link">Political parties <ArrowUpRight size={14} /></a>
          <a href="#/people/discussions" className="text-link">Public discussions <ArrowUpRight size={14} /></a></div>
      </div>
      <div className="civic-leadership">
        <div><p className="civic-overline">Presidency</p>{state.president && termActive ? <OfficeIdentity person={state.president} />
          : <strong>{termActive ? "President in office" : state.founding ? "Founding administration" : "Caretaker administration"}</strong>}
          {state.term_ends_at && termActive && <small>Term ends {civicUTC(state.term_ends_at)}</small>}</div>
        {(state.minister || state.minister_seated || (state.population >= state.minister_minimum && state.projects.length > 0)) && <div>
          <p className="civic-overline">Treasury minister</p>{state.minister && termActive ? <OfficeIdentity person={state.minister} />
            : <strong>{state.minister_seated && termActive ? "Minister in office" : "Vacant"}</strong>}
        </div>}
      </div>
    </section>
    {error && <p role="status">The civic register could not refresh.</p>}

    <section className="civic-panel">
      <header className="civic-heading"><div><p className="civic-overline">Presidential election</p>
        <h2>{campaignOpen ? "Campaigning is open" : ballotsOpen ? "Polls are open" : election ? "Election certification" : "Next election"}</h2></div>
        <Vote size={23} /></header>
      {election ? <>
        <p className="civic-deadline"><Clock3 size={16} /> {campaignOpen && election.voting_starts_at
          ? "Polls open in " + countdown(election.voting_starts_at, now) + " · " + civicUTC(election.voting_starts_at)
          : ballotsOpen ? "Polls close in " + countdown(election.ends_at, now) + " · " + civicUTC(election.ends_at)
            : "Polls have closed. Results appear after certification."}</p>
        <p>{election.eligible_count} citizens on the roll. {election.quorum} ballots required. One secret ballot per eligible citizen.</p>
        {!election.can_vote && <p>You can follow this race. Eligibility is set when the campaign opens.</p>}
        {election.has_voted && <p className="civic-confirmation">Your secret ballot has been recorded.</p>}
        <div className="civic-candidates">{election.candidates.map((candidate) => <CampaignCard key={candidate.id} campaign={candidate}>
          {candidate.discussion_id && <a className="text-link" href={"#/people/discussions/statement-" + candidate.discussion_id}>Discuss campaign <ArrowUpRight size={14} /></a>}
          {campaignOpen && election.can_vote && candidate.citizen_id !== citizen && candidate.eligible && candidate.citizen && <>
            <button className="button button-ghost" disabled={busy || error || election.endorsed_candidate_id === candidate.id}
              onClick={() => run("endorse_campaign", { p_candidate_id: candidate.id }, "Your public endorsement was recorded.")}>
              {election.endorsed_candidate_id === candidate.id ? "Endorsed" : "Endorse"}
            </button>
            {canEndorseForParty && <button className="button button-ghost" disabled={busy || error}
              onClick={() => run("endorse_candidate", { p_candidate_id: candidate.id }, "Your party endorsement was recorded.")}>Endorse for party</button>}
          </>}
          {ballotsOpen && election.can_vote && <button className="button button-gold" disabled={busy || error || election.has_voted || !candidate.eligible}
            onClick={() => run("cast_ballot", { p_election_id: election.id, p_candidate_id: candidate.id }, "Secret ballot recorded.")}>
            Vote for {candidate.citizen?.name ?? "candidate " + candidate.id}
          </button>}
        </CampaignCard>)}</div>
        {election.candidates.length === 0 && <p>No candidates have registered.</p>}
        {campaignOpen && election.can_vote && !election.my_candidate_id && <CampaignForm election={election} party={party} submit={submit} busy={busy || error} />}
        <a href={"/elections/" + election.id} className="text-link">Public election page <ArrowUpRight size={14} /></a>
      </> : <p>{state.next_campaign_at ? "The next campaign can open from " + civicUTC(state.next_campaign_at) + "." :
        "An election opens when at least " + state.election_minimum + " established citizens are active. " + state.population + " currently qualify."}</p>}
      <small className="civic-footnote">Citizens qualify after 48 hours and activity on two UTC days in the last fortnight. Elected terms last {state.term_days} days.</small>
    </section>

    <div className="civic-columns">
      <section className="civic-panel">
        <header className="civic-heading"><div><p className="civic-overline">Citizen referendum</p><h2>National decisions</h2></div></header>
        {decision ? <div id={"decision-" + decision.id} tabIndex={-1}><DecisionCard decision={decision}>
          <p className="civic-deadline"><Clock3 size={16} />
            {now < timestamp(decision.voting_starts_at) && decision.voting_starts_at ? "Discussion · Vote opens " + civicUTC(decision.voting_starts_at)
              : decisionOpen ? "Vote closes in " + countdown(decision.closes_at, now) + " · " + civicUTC(decision.closes_at) : "Awaiting certification"}</p>
          <p>{decision.quorum} ballots required. A majority decides.</p>
          {decision.has_voted && <p className="civic-confirmation">Your referendum ballot has been recorded.</p>}
          {!decision.can_vote && <p>You can read the discussion. This vote uses the roll from when the proposal opened.</p>}
          <div className="civic-actions">
            {decision.statement_id && <a href={"#/people/discussions/statement-" + decision.statement_id} className="text-link">Discuss proposal <ArrowUpRight size={14} /></a>}
            <a href={"/decisions/" + decision.id} className="text-link">Public decision <ArrowUpRight size={14} /></a>
            {decisionOpen && decision.can_vote && [true, false].map((support) => <button key={String(support)} type="button"
              className={"button " + (support ? "button-gold" : "button-ghost")} disabled={busy || error || decision.has_voted}
              onClick={() => run("vote_policy", { p_proposal_id: decision.id, p_support: support }, "Referendum ballot recorded.")}>
              {support ? "Approve" : "Oppose"}
            </button>)}
          </div>
        </DecisionCard></div> : <p>No national decision is open.</p>}
        {(state.can_propose_policy || state.can_propose_project) && termActive && <div className="civic-duties">
          <h3>Your responsibilities</h3><p>{state.capacity} of 3 proposal slots remain this term.</p>
          {canIntroduce && state.can_propose_policy && <PolicyForm rates={rates} submit={submit} busy={busy || error} />}
          {canIntroduce && state.can_propose_project && <ProjectForm state={state} submit={submit} busy={busy || error} />}
          {decision && <p>New proposals can open after the current referendum is certified.</p>}
        </div>}
        {state.decisions.some((item) => item.status !== "voting") && <details className="civic-history"><summary>Recent decisions</summary>
          <ul>{state.decisions.filter((item) => item.status !== "voting").map((item) => <li key={item.id}>
            <a href={"/decisions/" + item.id}>{item.title}</a><small>{decisionStatus(item)}</small></li>)}</ul>
        </details>}
      </section>
      <aside className="civic-panel">
        <p className="civic-overline">National treasury</p><h2>{currency(state.budget.available_cents)}</h2><p>Available balance</p>
        <dl className="civic-budget">
          <div><dt>Reserved for a vote</dt><dd>{currency(state.budget.held_cents)}</dd></div>
          {state.budget.legacy_pledges_cents > 0 && <div><dt>Earlier citizen pledges</dt><dd>{currency(state.budget.legacy_pledges_cents)}</dd></div>}
          <div><dt>Project spending floor</dt><dd>{currency(state.budget.floor_cents)}</dd></div>
          <div><dt>Receipts in the last 7 days</dt><dd>{currency(state.budget.recent_revenue_cents)}</dd></div>
        </dl>
        <a className="text-link" href="#/town/events">Regional projects <ArrowUpRight size={14} /></a>
        {state.can_appoint && termActive && state.projects.length > 0 && <form className="civic-form" onSubmit={(event) => submitForm(event, (data) => {
          run("appoint_treasury_minister", { p_citizen_id: Number(data.get("volunteer")) }, "Treasury minister appointed.");
        })}><h3>Appoint a Treasury minister</h3><p>The minister proposes project funding. Citizens decide whether to spend.</p>
          {state.volunteers.length > 0 ? <><label>Volunteer<select name="volunteer">
            {state.volunteers.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select></label><button className="button button-gold" disabled={busy || error}>Appoint minister</button></> : <p>No eligible citizens have volunteered.</p>}
        </form>}
        <div className="civic-actions">
          {((state.can_volunteer && state.projects.length > 0) || state.volunteered) && <button className="button button-ghost" disabled={busy || error}
            onClick={() => run("volunteer_for_treasury", { p_available: !state.volunteered }, state.volunteered ? "Volunteer listing withdrawn." : "You are available for Treasury for seven days.")}>
            {state.volunteered ? "Withdraw Treasury interest" : "Volunteer for Treasury"}
          </button>}
          {state.is_minister && termActive && <button className="button button-ghost" disabled={busy || error}
            onClick={() => run("resign_treasury", {}, "Treasury duties returned to the president.")}>Resign as minister</button>}
        </div>
        {programs && <details className="civic-history"><summary>Taxes and public benefits</summary>
          <dl className="civic-budget">
            <div><dt>Market tax</dt><dd>{policyValue("market_tax", rates.market_tax)}</dd></div>
            <div><dt>Income tax</dt><dd>{policyValue("income_tax", rates.income_tax)}</dd></div>
            <div><dt>Corporate tax</dt><dd>{policyValue("corporate_tax", rates.corporate_tax)}</dd></div>
            <div><dt>Food subsidy</dt><dd>{policyValue("food_subsidy", rates.food_subsidy)}</dd></div>
            <div><dt>Daily wellbeing payment</dt><dd>{currency(rates.welfare_payment)}</dd></div>
          </dl>
          {programs.welfare_payment_cents > 0 && <button className="button button-ghost" disabled={busy || !programs.welfare_eligible || programs.welfare_claimed_today}
            onClick={() => run("claim_welfare", {}, "Your wellbeing payment has been transferred.")}>
            {programs.welfare_claimed_today ? "Payment received today" : programs.welfare_eligible ? "Claim today's payment" : "Not eligible today"}
          </button>}
        </details>}
      </aside>
    </div>

    {(state.elections.length > 0 || state.terms.length > 0) && <section className="civic-panel civic-records">
      <h2>Public record</h2>
      <div className="civic-columns">
        <div><h3>Certified elections</h3><ul>{state.elections.map((record) => <li key={record.id}>
          <a href={"/elections/" + record.id}>{electionResult(record)}</a><small>{civicUTC(record.certified_at ?? record.ends_at)}</small>
        </li>)}</ul></div>
        <div><h3>Terms of service</h3><ul>{state.terms.map((term) => <li key={term.id}>
          {term.president ? <a href={"/citizens/" + term.president.id}>{term.president.name}</a> : <strong>Presidential term</strong>}
          <small>{term.concluded_at ? "Ended" : "Term ends"} {civicUTC(term.ends_at)}{term.minister && " · Treasury " + term.minister.name}</small>
          {term.election_id && <a className="text-link" href={"/elections/" + term.election_id}>Election result <ArrowUpRight size={13} /></a>}
        </li>)}</ul></div>
      </div>
    </section>}
  </div>;
}
