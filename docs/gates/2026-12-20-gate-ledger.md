# Gate ledger — Issuer Fire Drill
Public-safe retrospective derivative, 2026-12-23. Original private ledger/account/consent material not published. No new deployment, signing, payment or submission. Historical evidence does not authorize a repeat.
| Gate | Tier and reason | Pass | Tool plan | Human moment | Risk | Status |
|---|---|---|---|---|---|---|
| testnet:1 — Day-1 Wizard pipeline spike on testnet (human-gated) | A: consented Testnet-only gate, not approved in this review | preflight | historical manifest command only; stale plan not dispatched | separate explicit approval | Testnet, no secret access | blocked for fresh execution |
| ship:1 — Provision the drill token on testnet (human-gated) | A: consented Testnet-only gate, not approved in this review | closing | historical manifest command only; stale plan not dispatched | separate explicit approval | Testnet, no secret access | blocked for fresh execution |
| ship:2 — Run all drills live and commit the evidence (human-gated) | A: consented Testnet-only gate, not approved in this review | preflight | historical manifest command only; stale plan not dispatched | separate explicit approval | Testnet, no secret access | blocked for fresh execution |
| Testnet burner/funding/secret | C | preflight | Testnet-only setup if separately approved | user approval | no credentials touched here | blocked for fresh operation |
| Current build verification | A read-only/keyless | closing | local tests/typecheck/build | none | local | done: supported checks below |
| Historical chain operation evidence | A read-only | closing | public Horizon/RPC and recorded source | none | no new send | done: evidence-only checks below |
| Existing Pages deployment | A read-only | closing | current base workflow check | none | no changes | done: historical workflow https://github.com/bitnormie01/issuer-fire-drill/actions/runs/51280630869 |
| Recorded demo | A read-only | closing | ffprobe metadata and captions | separate review before new production/upload | no upload | existing artifact inspected; blocked for new production |
| Submission | C identity | closing | public-safe draft only | owner verifies eligibility, entry allowance, identity, consent | no submission | blocked/unverified |
## Evidence checks
- Current head: ab46f6f73d6abfcc5f1fadeac18cb7cdcb1af803.
- npm ci --ignore-scripts with workspace-local cache; npm test: 33 files, 311 tests PASS; npm run typecheck PASS; npm run demo:sim 3/3 playbooks PASS (SIMULATED). Node 24.24.0/npm 11.21.3.
- Exact-base CI completed successfully: https://github.com/bitnormie01/issuer-fire-drill/actions/runs/51280631103.
- Three current committed incident hashes refetched from Horizon at HTTP 200, all successful: stolen-tokens 6390246, lost-key 6390258, emergency-halt 6390272. The archived reports distinguish simulated rejection checks from successful submitted controls; full control chain not rerun.
- Existing artifact demo/issuer-fire-drill.mp4: 167 s, 1920×1080 at 30 fps, H.264/AAC.
- Historical idea comparison **NOT PASS**; not a whole-pipeline green.

Current existing media sample check: 12-second sampled frames show the CLI/run output, PASS report, fee-race explanation, second deployment, failed drill and limits. Audio integrated -25.3 LUFS, true peak -8.9 dBFS. Not full QC; audio below kit target, no new upload.
