# Brief — Issuer Fire Drill (idea-forge Step 4)

> **BLOCKED — historical rejection evidence, not an approved Idea Forge baton.** Restored 2026-12-23 from original 2026-12-17 artifact (source dated original artifact (private provenance retained)). Head-to-head result: **narrow lose (W L L T: Working product win, Innovation loss, Market fit loss, Code quality tie)**. The kit requires a decisive win and no clear loss. Historical build continuation cannot retroactively pass this gate. Internal builder instruction and shortlist path omitted in this public-safe derivative. See [restoration runsheet](../../guide/2026-12-23-stellar-hacks-full-orbit-runsheet.md).


Event: Stellar Hacks: Full Orbit (DoraHacks) — https://dorahacks.io/hackathon/stellar-hacks-full-orbit/detail
Deadline: **2026-12-29 20:00 UTC** ("The DoraHacks countdown is the official clock. Late submissions are not accepted.")


## Problem
Teams that issue a regulated token with the OpenZeppelin RWA Wizard get controls such as freezing, partial freezing,
account recovery, forced transfer and pause. Having a control is not the same as knowing it works during an incident.

When a holder's wallet is compromised or tokens are stolen, the team has to use the right control, with the right
signer, quickly. SDF's issuance-stack page tells issuers to rehearse the flag sequence on testnet, but the red-team
found no scripted incident scenarios and no time-to-contain trail on that page or the Wizard page.

A manual rehearsal is hard to repeat after a contract or configuration change, and leaves no record that each control
fired, or how long containment took.

## Solution
An incident-playbook test harness for OZ RWA Wizard tokens on Stellar testnet that asserts each control fires within N ledgers.

## Must-have demo features
1. An incident playbook written as code and run against an OZ-RWA-Wizard-style test token the builder issues and controls, starting with a simulated theft that is then clawed back.
2. Assertions that each control the playbook exercises (for example freeze and clawback or forced transfer) fires within N ledgers, with a clear pass or fail per control.
3. An incident report that links each transaction of the drill and shows the time to contain.

## Target track(s)
The event has no official tracks ("No required theme, no required tech"). In this run's mixtape areas: **T4 stablecoins** (primary) and **T7 primitives & dev tooling**.

## Judging criteria (published)
From the Details tab and Rules §5, verbatim, out of 100:
- **Working product — 30:** "Does it build, run and do what your README says?"
- **Innovation — 25:** "Is this new for Stellar, or a real twist on a known idea?"
- **Market fit — 25:** "Who is it for, and would they actually use it?"
- **Code quality — 20:** "Would another developer trust it and build on it?"
- "Anything the judges can't confirm counts as not done, so be upfront about what's finished." "Ties go to the higher Working product score." Judges "clone, build and run submissions, check on-chain references".
- Ideas tab: "originality is judged against what already exists"; "A sharp, working "mild" project beats an unfinished moonshot."

## Why it wins
- The new part is the drill layer: scripted incident scenarios, per-control assertions with a ledger bound, and a time-to-contain audit trail.
- Strongest prior art is the OpenZeppelin RWA Wizard, which already scaffolds a regulated testnet token with freezing, partial freezing, recovery, forced transfer and pause. This project does not rebuild those controls; it tests them.
- It is aimed at teams using the RWA Wizard, as a test harness and not as an issuer console.
- Working product is the strong side: the builder controls the test asset, so the drill can run end to end.

Honest limits:
- The head-to-head verdict is **narrow lose** (W L L T): Working product win, Innovation loss, Market fit loss, Code quality tie.
- Innovation loses because the core actions are stock; only the scripted incidents and the time-to-contain trail are new.
- Market fit loses because regulated issuers use institutional platforms such as Taurus, Fireblocks and Anchorage.
- Time to contain is the gap between two transaction timestamps, which an explorer already shows.
- The red-team verdict is WOUND.

## Demo money shot
A theft is simulated on the test token. The stolen tokens are clawed back in the next ledger. The harness then prints an
incident report that links each transaction, so a judge can open every step on testnet and check the timing.

## Out of scope (explicit)
- An issuer console or dashboard product for regulated institutions.
- Re-implementing freeze, recovery, forced transfer, pause or clawback mechanics that the OZ RWA Wizard or Stellar Lab already provide.
- Claims of regulatory compliance or regulator-grade evidence.
- Integration with institutional issuance platforms.
- Mainnet assets or real user funds.
- Real theft detection or monitoring: the theft is simulated by the drill.

## Feasibility notes for the architect (primitives, not design)
Verbatim lines carry their pack file in brackets (`docs/resources/2026-12-16-stellar-hacks-full-orbit/`).
- [sponsors/stellar-sdf-core.md] "Mainnet and testnet both run Protocol 30 "Bell". Use Stellar CLI 30.0.1, Soroban Rust SDK 30.0.0 and JavaScript SDK 17.4.0 (Node 22.12 or later)."
- [sponsors/stellar-sdf-core.md] Live versions page: https://developers.stellar.org/docs/networks/software-versions. My copy was stale (Protocol 29, CLI 28.1.0, dated 2026-10-27). Re-check before pinning.
- [sponsors/stellar-sdf-core.md] Endpoints (FAQ repo): testnet Horizon https://horizon-testnet.stellar.org; testnet RPC https://soroban-testnet.stellar.org
- [sponsors/stellar-sdf-core.md] Passphrases (versions page copy): Mainnet "Public Global Stellar Network ; September 2015"; Testnet "Test SDF Network ; September 2015"
- [sponsors/stellar-sdf-core.md] Simulate (`simulateTransaction`) before sending a Soroban transaction, then poll while status is PENDING.
- [sponsors/stellar-sdf-core.md] Classic assets need trustlines before a payment lands.
- [sponsors/stellar-sdf-core.md] OpenZeppelin Contracts for Stellar https://developers.stellar.org/docs/tools/openzeppelin-contracts
- [sponsors/stellar-sdf-core.md] RPC queryEvents (beta) https://developers.stellar.org/docs/data/apis/rpc/api-reference/methods/queryEvents
- [sponsors/stellar-sdf-core.md] Lab https://lab.stellar.org ("Inspect transactions, fund testnet accounts, explore contracts.")
- [sponsors/cross-chain-stablecoins.md] Asset issuance stack https://developers.stellar.org/docs/tokens/asset-issuance-stack — "Regulated tokens, vaults and compliance modules."
- [sponsors/cross-chain-stablecoins.md] Warning (verbatim): "Some assets are allowlisted or have clawback enabled. Check an asset's flags before you build around it, and always verify the issuer as well as the asset code."
- [red-team: _passes/06-redteam-r2.md] The OpenZeppelin RWA Wizard scaffolds an ERC-3643/T-REX token for Stellar testnet with address-level freezing, partial token freezing, account recovery and forced transfers, plus pause and compliance modules (https://openzeppelin.com/news/rwa-wizard-issue-regulated-real-world-assets-on-stellar).
- [red-team: _passes/06-redteam-r2.md] Classic clawback and revocable flags, and SEP-57 / OZ RWA freeze, forced-transfer and recovery, all exist on testnet (https://developers.stellar.org/docs/tokens/asset-issuance-stack; https://deepwiki.com/OpenZeppelin/stellar-contracts/2.3.2-freezing-and-recovery).
- [red-team: _passes/06-redteam-r2.md] No external blocker was found: the builder issues and controls the test asset.
- UNVERIFIED: the function signatures, roles and required signers for freeze, partial freeze, recovery, forced transfer and pause in the OZ RWA contracts (the pack says the OpenZeppelin Contracts pages were not read).
- UNVERIFIED: how clawback of the simulated theft maps to the Wizard token (forced transfer, recovery, or a classic-asset clawback flag).
- UNVERIFIED: whether the RWA Wizard output can be deployed and driven from a script with no manual steps.
- UNVERIFIED: whether a containment transaction can be landed reliably in the next ledger on testnet, and what value of N is realistic.
- UNVERIFIED: how long RPC keeps transaction and event data, which decides whether report links and queries still work at judging time.
- **Day-1 external dependency:** generate a token with the OZ RWA Wizard, deploy it to testnet and call one freeze and one forced transfer from a script; UNVERIFIED, the pack does not settle it.
- **Main risk (red-team):** OZ's RWA Wizard and Stellar Lab rehearsal already cover the controls, so only the drill layer is new, and the regulated issuers it might serve already use institutional platforms.
