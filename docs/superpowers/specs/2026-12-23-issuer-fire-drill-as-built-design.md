# Issuer Fire Drill — as-built retrospective design
Date: 2026-12-23. Reviewed source: ab46f6f73d6abfcc5f1fadeac18cb7cdcb1af803. **Not an approved implementation spec. Dispatch BLOCKED by historical Idea Forge loss.**
The [historical spec and plans](../history/README.md) remain immutable and are not executable.

## Design and constraints
Original CLI and ChainPort design ships with event-based detection, attach to externally created rehearsal deployments, role-key contention reports, HTML reports and fee race fixes. Current source extends src/{core,engine,chain,provision,report,sim}, especially engine/watcher.ts, provision/attach.ts and report/html.ts. Do not redispatch old plans against the evolved release.
Stack: Node ≥22.13, TypeScript 5.9.3, Stellar JS SDK 17.4.0, vitest. Live provision uses Wizard CLI 0.2.0, Stellar CLI 30.0.1+, Rust wasm32v1-none. Current run: npm ci; npm run demo:sim (offline). npm run demo only after live Testnet authorization.
Limitations: No issuer users; controlled rehearsal deployments only; no production KYC, hardware wallet or mainnet. Scripted responder timing excludes human overhead.
Three current committed incident hashes refetched from Horizon at HTTP 200, all successful: stolen-tokens 6390246, lost-key 6390258, emergency-halt 6390272. The archived reports distinguish simulated rejection checks from successful submitted controls; full control chain not rerun.
Public Pages workflow succeeded at reviewed base: https://github.com/bitnormie01/issuer-fire-drill/actions/runs/51280630869. No new deployment was attempted. Historical plans retained intact, not rewritten to claim earlier approval. Current code changes need a reviewed delta design and updated implementation plan if future execution is authorized.


## Verification-only scope
Perform only supported read-only/keyless checks on the already-built release. No product source modification, wallet credentials, fresh transaction, deployment, publication or submission. No plan replay. Existing Rust CI is evidence on the exact reviewed base, not a new local Rust run.
## Acceptance
The verification tasks are pending in the current manifest. A subsequent reviewer must independently approve a qualifying idea and delta design before any new implementation or gated work. Record test output and specific failures, never synthesize prior approval.
