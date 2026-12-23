# Restoration runsheet — Issuer Fire Drill
2026-12-23. Repo https://github.com/bitnormie01/issuer-fire-drill; event [Stellar Hacks: Full Orbit](https://dorahacks.io/hackathon/stellar-hacks-full-orbit/detail). Reviewed current public source ab46f6f73d6abfcc5f1fadeac18cb7cdcb1af803; archived provenance dated original artifact (private provenance retained); architecture: pre-pruning public history, byte-matched to archived counterpart. Exact restoration kit SHA-256 078fe5210408eec74dc3e538accedeb1aca71a431106fc46a57fb4318461ddb8.
**Retrospective restoration, NOT historical approval or fresh pipeline completion.**

## Step status
| Stage | State | Evidence |
|---|---|---|
| 0a resources | dated historical recovery | [Resource pack](../resources/2026-12-16-stellar-hacks-full-orbit/INDEX.md); no fresh accounts/portal |
| 0 Idea Forge | **BLOCKED — historical comparative loss** | [Original recovered brief](../idea-forge/history/2026-12-17-issuer-fire-drill-brief.md) states narrow lose (W L L T: Working product win, Innovation loss, Market fit loss, Code quality tie); no approved baton under current kit |
| 1 Architect | historical artifact recovery, not new approval | [Historical manifest](../superpowers/history/manifest.json), original specs/plans preserved under history; [current verification-only manifest](../superpowers/manifest.json) is pending and explicitly blocked from dispatch |
| 2 Build | supported current verification passed | npm ci --ignore-scripts with workspace-local cache; npm test: 33 files, 311 tests PASS; npm run typecheck PASS; npm run demo:sim 3/3 playbooks PASS (SIMULATED). Node 24.24.0/npm 11.21.3. Exact current-base CI success: https://github.com/bitnormie01/issuer-fire-drill/actions/runs/51280631103 |
| 2.5 Demo | public media present; current public-only retrospective script, not approval | [video](../../demo/issuer-fire-drill.mp4) · [captions](../../demo/issuer-fire-drill.srt), 167 s, 1920×1080 at 30 fps, H.264/AAC; no new recording |
| 3 Gates | evidence-only; submission blocked | [Ledger](../gates/2026-12-20-gate-ledger.md), [draft](../gates/submission-draft.md) |
| Tollgate | live session limitations | [report](../tollgate/2026-12-17-tollgate.md) |

## Current as-built architecture and remaining repair
Original CLI and ChainPort design ships with event-based detection, attach to externally created rehearsal deployments, role-key contention reports, HTML reports and fee race fixes. Current source extends src/{core,engine,chain,provision,report,sim}, especially engine/watcher.ts, provision/attach.ts and report/html.ts. Do not redispatch old plans against the evolved release.
Stack: Node ≥22.13, TypeScript 5.9.3, Stellar JS SDK 17.4.0, vitest. Live provision uses Wizard CLI 0.2.0, Stellar CLI 30.0.1+, Rust wasm32v1-none. Current run: npm ci; npm run demo:sim (offline). npm run demo only after live Testnet authorization.
Limitations: No issuer users; controlled rehearsal deployments only; no production KYC, hardware wallet or mainnet. Scripted responder timing excludes human overhead.
Three current committed incident hashes refetched from Horizon at HTTP 200, all successful: stolen-tokens 6390246, lost-key 6390258, emergency-halt 6390272. The archived reports distinguish simulated rejection checks from successful submitted controls; full control chain not rerun.
Public Pages workflow succeeded at reviewed base: https://github.com/bitnormie01/issuer-fire-drill/actions/runs/51280630869. No new deployment was attempted. Historical plans retained intact, not rewritten to claim earlier approval. Current code changes need a reviewed delta design and updated implementation plan if future execution is authorized.

## Current comparative reassessment
OpenZeppelin RWA Wizard and institutional issuance platforms. The Wizard supplies the underlying controls; current product demonstrates a separate repeated test harness, a specific working-product edge versus manually exercising those controls. Existing institutional tools are not reproduced in a controlled comparison; no current user adoption or independent innovation edge established.
Evidence-based updated working-product/code-quality check is grounded in current tests and chain evidence above. It does not establish no clear losses on all axes; no independent blind comparative pass or complete framing/pressure-test is available. Historical Step 0 remains **NOT PASS**. Do not promote this review as a new Idea Forge approval.

## Restored source provenance
SHA-256 covers original bytes before any public-safe derivative; exact originals unchanged. Raw private process ledger/campaign, candidate shortlist, private account identity and raw event captures are excluded.
| Artifact | Source SHA-256 | Treatment |
|---|---|---|
| docs/superpowers/history/specs/2026-12-18-issuer-fire-drill-design.md | dab696a8ffa0aff732c7d41916fd5c5103facf0161ad03fcced0519de21988e9 | exact historical |
| docs/superpowers/history/plans/2026-12-18-drills.md | d89dfdab0b443c99dd14c0db3436fe78d7afc26150f2ad498c22cfb85e807a06 | exact historical |
| docs/superpowers/history/plans/2026-12-18-engine.md | ba6220ca149304b5eb85c9955a61d0e6d2f868d34d00db011b1da78f3dc84d49 | exact historical |
| docs/superpowers/history/plans/2026-12-18-ship.md | 775677e45cb4cdd22b1723370f4fe0f1958d6b8875ffeb0001e5bac55c594f64 | exact historical |
| docs/superpowers/history/plans/2026-12-18-testnet.md | 3170733173ee1781f0ff8500e5984d7de2118d21035e0532489b4e19a07dc7f2 | exact historical |
| docs/superpowers/history/manifest.json | ce50e6b9f7772f928282e4bb889aa3575b725c42721e92a3ceb4bcda29a10a8e | exact historical |
| docs/spike/day1-wizard-findings.md | b7aeefd91bd9a36a66ec0e4d34682fa789b61810ef7d56048548f1574047d94c | exact historical |
| docs/idea-forge/history/2026-12-17-issuer-fire-drill-brief.md | d46b5ab724f51f76c4b24f95b1f7e6975eb8bbfa9cb8420ee59b76a0c5f12925 | public-safe derivative; warning and scope redaction |
| docs/demo/2026-12-21-demo-script.md | public SRT SHA-256 9878cb5f85d6023a8a3a5ce248fb10e8f7b302579a68a190fff7c992576f8d2a | public-release retrospective transcript; derivative SHA-256 5ef9d08b33684fca1a12aa186a557c0749a46e2e2fba94d53fe2aebdb1b96a61; earlier script not republished |
The submission draft, gate ledger and tollgate were rebuilt as current public-safe derivatives; resource summaries from the original dated public facts. No product code touched.

## Remaining gates
New independent qualifying selection/framing under the kit and approved current delta spec/plan before any execution; exact compiler/toolchain checks where absent; review live deploy/wallet scope before new operations; review current video independently before any re-upload; entrant identity, rules, eligibility, entry allowance and explicit authorization before submission. No retrospective fabrication.

## Current released media recheck (not a full QC approval)
12-second sampled frames show the CLI/run output, PASS report, fee-race explanation, second deployment, failed drill and limits. Audio integrated -25.3 LUFS, true peak -8.9 dBFS. The current kit's nominal finish target is −14 LUFS, therefore current audio level misses target. Captions are separate committed SRT; a sampling/contact-sheet check is not a full synchronized, all-frame secrecy/click/legibility or scene-by-scene QC audit, and no new video or normalization was made. Before treating Step 2.5 as complete, perform a separately authorized current-stage QC and audio finish/review with the approved evidence.
Historical manifest validation flagged testnet:4 because adapter implementation contains transaction-send code; its task gate is offline Vitest against fakes, not an authorized live send. Original 31 task equality validated; current verification-only 3 tasks validated, 0 structural findings.
