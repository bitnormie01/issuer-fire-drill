<!-- demo-script-schema: v2 -->
# Issuer Fire Drill — demo script
**Public-release retrospective transcript, 2026-12-23.** The historical production plan is not republished; original production, approval and publishing evidence is unavailable in this public derivative. This document uses only the already-public video and its matching committed SRT at source ab46f6f73d6abfcc5f1fadeac18cb7cdcb1af803. Scene divisions inferred from caption windows are not the historical capture log. No new recording, production approval or upload. Not runnable as a recorder plan.

## 0 — Production card
| field | value |
|---|---|
| Project | Issuer Fire Drill |
| Event | Stellar Hacks: Full Orbit |
| Target length | 2:47 (retrospective measured duration) |
| Resolution / fps | 1920×1080 @ 30 |
| Voice | Synthetic narration as disclosed in current public README; exact voice unavailable |
| Music | Unknown original |
| Wallet on camera | Current public footage shows the drill and report; no wallet activity undertaken by this review |
| Upload target | Existing public repository video file; no new upload |
| Layout | full · 1920×1080 |
| Assembly | compose (schema placeholder; historical method unverified, not runnable) |
| Schema | v2 |

## 1 — Story & time budget
The public recording shows staged incidents on controlled Testnet tokens, measured containment, a fee race and an explicit failing drill. Money shot: S2–S4. The table allocates measured total by dated event weights for retrospective documentation only.

| criterion | weight | seconds |
|---|---|---|
| Working product | 30 | 50 |
| Innovation | 25 | 42 |
| Market fit | 25 | 42 |
| Code quality | 20 | 33 |

## 2 — Pre-flight — set up before recording
| # | item | how to verify | ✓ |
|---|---|---|---|
| 1 | App running | Public README documents npm run demo:sim (offline) and Testnet demo; no new capture | unknown original |
| 2 | Demo data | Current public reports/evidence JSON and captions; three incident hashes refetched read-only as recorded in guide | original preflight unknown |
| 3 | Wallet state | Original role keys are not included or accessible in this reconstruction; no new wallet use | unknown original |
| 4 | Browser hygiene | Original recording session not accessed | unknown original |
| 5 | Desktop hygiene | No native desktop recording or personal session in this review | unknown original |
| 6 | Capture toolchain | ffprobe on released file; new recording requires fresh tollgate | unknown original |
| 7 | Assets | Existing committed public MP4, SRT and thumbnail | existing file inspection only |

## 3 — Shot list
| id | title | seconds | visual (route/action/window) | narration cue | driver | wallet verbs | gate assertion | retakes | take |
|---|---|---|---|---|---|---|---|---|---|
| S0 | Issuer rehearsal problem | 16 | Existing public recording; SRT window 0.400–10.917s | S0 “If someone drains…” | recorder | N/A historical | Original caption text only; corroborate real outcomes against current README and reports | N/A | unknown historical |
| S1 | Controlled Testnet run | 23 | Existing public recording; SRT window 16.400–32.335s | S1 “This is a…” | recorder | N/A historical | Original caption text only; corroborate real outcomes against current README and reports | N/A | unknown historical |
| S2 | Measured report | 14 | Existing public recording; SRT window 39.400–49.270s | S2 “Each run produces…” | recorder | N/A historical | Original caption text only; corroborate real outcomes against current README and reports | N/A | unknown historical |
| S3 | Stolen-token incident | 25 | Existing public recording; SRT window 53.400–70.497s | S3 “In the phishing…” | recorder | N/A historical | Original caption text only; corroborate real outcomes against current README and reports | N/A | unknown historical |
| S4 | Role-key receipts | 11 | Existing public recording; SRT window 78.400–85.867s | S4 “Every control is…” | recorder | N/A historical | Original caption text only; corroborate real outcomes against current README and reports | N/A | unknown historical |
| S5 | Parallel-control fee race | 20 | Existing public recording; SRT window 89.400–103.565s | S5 “Running controls in…” | recorder | N/A historical | Original caption text only; corroborate real outcomes against current README and reports | N/A | unknown historical |
| S6 | Second rehearsal deployment | 20 | Existing public recording; SRT window 109.400–121.687s | S6 “It also runs…” | recorder | N/A historical | Original caption text only; corroborate real outcomes against current README and reports | N/A | unknown historical |
| S7 | Failed drill | 20 | Existing public recording; SRT window 129.400–140.987s | S7 “And here is…” | recorder | N/A historical | Original caption text only; corroborate real outcomes against current README and reports | N/A | unknown historical |
| S8 | Boundaries and run instructions | 18 | Existing public recording; SRT window 149.400–161.500s | S8 “The limits: the…” | recorder | N/A historical | Original caption text only; corroborate real outcomes against current README and reports | N/A | unknown historical |

Driver column is schema-shaped only; actual recorder provenance is unavailable. No re-recording is authorized.

## 4 — Narration script
**S0** · words: 29 · caption span 10.5s · retrospective transcript, no new voice
1. If someone drains a wallet of your regulated token, will your freeze and clawback work, with the right key, fast enough?
2. Issuer Fire Drill rehearses that on Stellar testnet.

**S1** · words: 44 · caption span 15.9s · retrospective transcript, no new voice
1. This is a real run of npm run demo.
2. It creates fresh wallets, mints tokens, then stages a theft.
3. The responder is not told who the victim is.
4. It alerts on any large transfer, and aims the controls at the addresses in that event.

**S2** · words: 23 · caption span 9.9s · retrospective transcript, no new voice
1. Each run produces one page.
2. Here, three incidents and thirteen controls, all inside their limits, and containment took two ledgers, about ten seconds.

**S3** · words: 45 · caption span 17.1s · retrospective transcript, no new voice
1. In the phishing drill, the attacker pulls six hundred tokens.
2. The mule is frozen, the victim's remaining balance is locked, and the stolen tokens are forced back.
3. The timeline shows each control against its deadline, and the checks prove the attacker's next move is rejected.

**S4** · words: 20 · caption span 7.5s · retrospective transcript, no new voice
1. Every control is a real testnet transaction, signed by its own role key.
2. This is the clawback on Stellar Expert.

**S5** · words: 38 · caption span 14.2s · retrospective transcript, no new voice
1. Running controls in parallel exposed a real problem.
2. A clawback once failed because a parallel freeze changed the ledger after the fee was quoted.
3. The drill now leaves fee headroom.
4. It then passed six runs in a row.

**S6** · words: 35 · caption span 12.3s · retrospective transcript, no new voice
1. It also runs on a deployment it did not create.
2. We built one by hand, with a single operations key for several roles.
3. It passed, but the report shows the controls queueing behind one another.

**S7** · words: 35 · caption span 11.6s · retrospective transcript, no new voice
1. And here is a drill that fails.
2. The pauser role points at the wrong key.
3. The token is never paused, the stolen tokens stay with the attacker, and the report says which role to fix.

**S8** · words: 33 · caption span 12.1s · retrospective transcript, no new voice
1. The limits: the theft is staged, detection is a size threshold, identities are test ones, and no issuer has used this yet.
2. Clone it, and run npm run demo, or the offline version.

Original public caption text, grouped by its actual time windows. No new voice synthesis; no historical clip count, rendering or approval claim.

## 5 — Assembly plan
Existing public file measures 167 seconds, H.264 1920×1080/30 fps and AAC. Separate public SRT is the transcript source. Original production mechanics not republished; no new assembly, finish or upload.

## 6 — QC record
| check | scene(s) | pass/fail | note |
|---|---|---|---|
| money shot visible | all | PARTIAL | 12-second sampled frames show the CLI run, PASS report, timing and explicit failed drill; not full all-frame QC. |
| text legible at 1080p | all | UNVERIFIED | Media dimensions verified; no full legibility review. |
| captions present + synced | all | PARTIAL | Committed separate SRT contains nine ordered cues, last ends at 161.500 s within 167 s video; audio synchronization not fully reviewed. |
| no capture yellow border | all | UNVERIFIED | Historical capture method unknown. |
| no secret / no address that should not be on screen | all | UNVERIFIED | Sampled frames only; full all-frame check not performed. |
| per-scene duration within budget | all | UNVERIFIED | Original planned shot timing unavailable. |
| total duration within ±10% | all | PASS metadata only | Measured 167 s; retrospective target 167 s, not original planned budget. |
| audio present, loudness sane | all | FAIL current target | AAC stream present; measured -25.3 LUFS integrated, true peak -8.9 dBFS, below kit nominal -14 LUFS. No normalization. |
| pointer visible at every click | all | UNVERIFIED | No complete click-by-click QC. |
| title and captions clear of the product | all | UNVERIFIED | Sampled frames and separate caption file only. |
| narration matches the recorded result | all | PARTIAL | Spot-check with current public reports and SRT; no full listening pass. |
| page errors reviewed | all | UNVERIFIED | Historical production logs unavailable to this public derivative. |

## 7 — Publish block
| field | value |
|---|---|
| Upload target + account | Existing public repository video file; no new upload or account action |
| Title | Issuer Fire Drill |
| Description | Controlled Testnet rehearsal and ledger-bound control checks; music attribution unknown; staged incidents, no production compliance or real customers. |
| Tags | Stellar, Testnet, issuer controls, rehearsal |
| Disclosures | Staged incidents; threshold-based alert, development identities; synthetic narration; no claim of real theft monitoring |
| Visibility | Existing public repository file at the reviewed source |
| URL | [Public repository MP4](../../demo/issuer-fire-drill.mp4) |
| Verified logged-out | Public git clone retrieved file on 2026-12-23; no account/browser upload check |
| Resolves | submission-draft demo video URL |

## 8 — Status ledger
| date | event | by |
|---|---|---|
| 2026-12-23 | scripted (retrospective transcript only; historical approval and publication evidence not republished) | restoration reviewer |
