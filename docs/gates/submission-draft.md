# Issuer Fire Drill — public-safe submission draft (2026-12-23)
Historical draft recovered from dated original artifact (private provenance retained); this derivative reflects the actual public release at ab46f6f73d6abfcc5f1fadeac18cb7cdcb1af803, without personal/account details. Not submitted or approved.
## Project name
Issuer Fire Drill
## One-liner
Rehearse issuer incident controls with per-control ledger deadlines and receipt-linked reports; simulated incidents only, not real monitoring or compliance.
## Description / who it is for
Issuer engineering teams with Wizard rehearsal tokens. Original CLI and ChainPort design ships with event-based detection, attach to externally created rehearsal deployments, role-key contention reports, HTML reports and fee race fixes. Current source extends src/{core,engine,chain,provision,report,sim}, especially engine/watcher.ts, provision/attach.ts and report/html.ts. Do not redispatch old plans against the evolved release.
## Event / track
[Stellar Hacks: Full Orbit](https://dorahacks.io/hackathon/stellar-hacks-full-orbit/detail); dated single open pool.
## Tech stack
Node ≥22.13, TypeScript 5.9.3, Stellar JS SDK 17.4.0, vitest. Live provision uses Wizard CLI 0.2.0, Stellar CLI 30.0.1+, Rust wasm32v1-none.
## Repository and run instructions
[Public repository](https://github.com/bitnormie01/issuer-fire-drill) · [README](../../README.md). npm ci; npm run demo:sim (offline). npm run demo only after live Testnet authorization.
## Runs on Stellar
Testnet. Three current committed incident hashes refetched from Horizon at HTTP 200, all successful: stolen-tokens 6390246, lost-key 6390258, emergency-halt 6390272. The archived reports distinguish simulated rejection checks from successful submitted controls; full control chain not rerun.
Original receipts and contract IDs are listed in the README. This review did not send any transaction.
## Demo video and app
[Public demo](https://bitnormie01.github.io/issuer-fire-drill/) · [Video](../../demo/issuer-fire-drill.mp4) · [Captions](../../demo/issuer-fire-drill.srt). Measured 167 s, 1920×1080 at 30 fps, H.264/AAC.
## Team / entrant / other form fields
BLOCKED/manual owner verification: actual identity, eligibility, entry allowance, form fields and authorization to submit. No portal account accessed.
## Limitations
No issuer users; controlled rehearsal deployments only; no production KYC, hardware wallet or mainnet. Scripted responder timing excludes human overhead. Historical idea comparison narrow lose (W L L T: Working product win, Innovation loss, Market fit loss, Code quality tie); NOT PASS.
