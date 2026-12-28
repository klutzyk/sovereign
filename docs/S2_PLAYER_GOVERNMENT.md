# S2 — The Player Government

S2 builds strategic public office on Aster's existing election, policy, treasury and regional project systems. Citizens can give political work their full attention or build a successful career outside it. Office grants enumerated responsibilities for a fixed term and produces visible consequences for players, employers and regions.

| Office | Responsibilities and first playable decisions |
| --- | --- |
| President | Propose a bounded budget, nominate a cabinet and commission approved national projects. |
| Vice President | Run cabinet coordination and exercise narrowly defined acting powers under a recorded succession rule. |
| Cabinet ministers | Manage approved appropriations for defined portfolios such as trade, labour or transport. Choose which eligible commitments to fund and publish a public receipt. |
| Senate | Introduce, amend and vote on bounded budgets, policy and confirmations through fixed windows and published quorum rules. |
| Regional governors | Set regional infrastructure priorities and execute eligible regional projects within their appropriations. |
| Future offices | Add responsibilities only when a real decision, bounded authority and a player-visible consequence are available. |

Model candidates, appointments, terms, confirmation votes, resignations, succession and delegations as separate server records. Each action RPC derives the caller's active role and term, checks the permitted action and approved budget, and settles funds through the balanced ledger. Use expiry and locking for concurrent decisions. Record an immutable audit entry and publish a narrow public summary. Keep treasury reserves, per-action expenditure caps, proposal limits, quorum and term windows in server-enforced rules. Roles can change taxes, infrastructure and public services within the charter. Private assets remain governed by the existing ownership and transaction rules.

Use S1's private recognition and newspaper projections for confirmed appointments, election results, delivered projects and completed terms with documented service. Publish official actions separately from campaign statements. Give ordinary citizens playable ways to engage through businesses, employment, public reporting, regional activity or optional voting. Verify concurrent votes, term transitions, succession, revocation, appropriation boundaries, privacy and currency conservation in isolation before rollout.
