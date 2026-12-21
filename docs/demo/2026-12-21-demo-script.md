<!-- demo-script-schema: v2 -->
# Issuer Fire Drill — demo script

## 0 — Production card

| field | value |
|---|---|
| Project | Issuer Fire Drill |
| Event | Stellar Hacks: Full Orbit |
| Target length | 3:00 |
| Resolution / fps | 1920×1080 @ 30 |
| Voice | Local offline English: Flite slt (approved fallback). No network voice or voice cloning. |
| Music | off |
| Wallet on camera | N/A — no wallet or new testnet operation; replay committed evidence only |
| Upload target | GitHub Release `demo-video` in bitnormie01/issuer-fire-drill, as bitnormie01 via the verified Windows GitHub CLI; only after independent frame/audio QC and fresh identity check |
| Layout | framed · 1360×765 |
| Assembly | compose |
| Schema | v2 |

## 1 — Story & time budget

Prove: the same issuer playbook runs offline and records auditable containment on Stellar testnet, where operators froze and recovered 600 test tokens as part of a verified two-ledger response.

Money shot: scene S3. The forced return landed at +1 ledger; containment finished at +2, ten seconds after the staged incident. The brief's hoped-for next-ledger result applies to the forced return, not to every containment step.

| criterion | weight | seconds |
|---|---|---|
| Working product | 30% | 54 |
| Innovation | 25% | 45 |
| Market fit | 25% | 45 |
| Code quality | 20% | 36 |

Allocation: Working product S2 (19) and S3 (35); Innovation S4 (29) and S5 (16); Market fit S0 (7), S1 (30), and S7 (8); Code quality S6 (36). Total: 180 seconds.

## 2 — Pre-flight — set up before recording

| # | item | how to verify | ✓ |
|---|---|---|---|
| 1 | App running — from the checkout, `npm run demo:sim`; after script approval start the loopback-only recording presenter with `node demo/serve.mjs` | `http://127.0.0.1:4173/` responds. The later scaffold serves only approved, capture-only views from ignored staging: `/workflow`, `/offline`, `/testnet/stolen-tokens`, `/playbook`, `/testnet/summary`, and `/engineering`. Capture genuine CLI outcome lines verbatim; omit ancillary report paths from the visible excerpt and confirm exit 0 and `3/3 playbooks PASS`. Show output as an explicitly labeled capture, not an interactive product UI. No live command, shared network bind, synthetic replay of CLI output, or serving the checkout. | ✓ |
| 2 | Demo data — exact evidence at commit `7f87374c67392519d93531809a99f2a6db881cda` | Match curated Markdown excerpts to `reports/evidence/{stolen-tokens,lost-key,emergency-halt}.md` at that commit; confirm the matching JSON contains mode testnet, all three PASS, no failures, and each `timeToContain` reports 2 ledgers / 10 seconds. Compare original ledger labels, control rows and source hyperlinks. Use the original reports, not the Day-1 spike, for all shipping results. | ✓ |
| 3 | Wallet state — N/A | Capture is read-only evidence plus a simulator. No extension, address entry, sign-in, burner funding or wallet action. | ✓ |
| 4 | Browser hygiene — clean headless recorder; §0 viewport | Use a new empty browser context and local presenter only; no personal browser, storage state, session cookies or login. Do not open explorer or GitHub pages. | ✓ |
| 5 | Desktop hygiene — N/A to headless desktop takeover | Record only the loopback presenter and cards. Use a neutral shell prompt or no prompt; no desktop, absolute paths, environment dumps, private account tabs, shell history, transfer setup, or hidden publisher information visible. | ✓ |
| 6 | Capture toolchain — tollgate card | [Tollgate](../tollgate/2026-12-17-tollgate.md): verify the applicable local voice/playback path and recorder's Chromium/encoder after approval; row 20 passed on cloud: Playwright 1.66.1, exact Google Chrome for Testing headless 161.0.8219.4, Playwright FFmpeg v1013, and a nonempty recording probe at the requested 1360×765 viewport (actual 1360×764). The default CDN returned 403; exact binaries came from official Google and Microsoft mirrors. Flite slt local WAV probe passed. No native/window/wallet capture needed. Stop if the approved headless path cannot be demonstrated. | ✓ |
| 7 | Assets — title and outro text only | Title: “Issuer Fire Drill” / “Stellar Hacks: Full Orbit”. Outro: “Run the offline drill” / “npm run demo:sim” / “README → How to run”. No logo, music, repo QR, external download link, or claim of public availability before the separate visibility audit. | ✓ |

## 3 — Shot list

| id | title | seconds | visual (route/action/window) | narration cue | driver | wallet verbs | gate assertion | retakes | take |
|---|---|---|---|---|---|---|---|---|---|
| S0 | Issuer Fire Drill | 7 | showCard title; use only the approved title and event line | S0 “Issuer Fire Drill…” | recorder | N/A | Product name and event are legible; no URL | 1 | 1 |
| S1 | Who needs a fire drill? | 30 | `/workflow`: read-only excerpt of README “What it does” and “How to run”; reveal the testnet-versus-offline options after the problem beat | S1 “A token contract…” | recorder | N/A | Actual README headings and reproducible command visible; no real-incident or institutional adoption claim | 2 | 1 |
| S2 | Run it offline | 19 | `/offline`: show the command and actual saved stdout from `npm run demo:sim` in a monospaced read-only capture; move from command to PASS lines without speeding the recording | S2 “This is the…” | recorder | N/A | Persistent “OFFLINE / SIMULATED” label; actual stdout shows all three IDs and ends `3/3 playbooks PASS`; exit status independently checked; no local simulated timing sold as testnet timing | 3 | 1 |
| S3 | The on-chain containment result | 35 | `/testnet/stolen-tokens`: start with real saved report verdict and Timing; focus sequentially on its Controls and Containment checks. Retain incident ledger 6353680, freeze and forced return at 6353681, final lock at 6353682, and genuine public hash prefixes as displayed in the report | S3 “Now switch from…” | recorder | N/A | “RECORDED TESTNET EVIDENCE” label; real report shows +1 forced return of 600 FDT, +2 final lock, PASS verdict and 2 ledgers / 10 seconds total containment; blocked-transfer checks correctly identified as simulations against testnet state | 3 | 1 |
| S4 | What the harness adds | 29 | `/playbook`: read-only excerpt of `contain` rows only from `src/playbooks/stolen-tokens.ts` beside the genuine testnet report's role, within, landed and receipt cells. Show the dependency on the forced return before the final lock; omit actor setup and incident mechanics | S4 “Open Zeppelin provides…” | recorder | N/A | Stock controls credited; actual code and report aligned; containment roles, ledger bounds and testnet receipt link reference visible without clicking externally | 2 | 1 |
| S5 | Three measured rehearsals | 16 | `/testnet/summary`: show the three committed report Verdict and Timing extracts side by side, labeled by report filename; no invented stats, live interaction or dashboard | S5 “The other drills…” | recorder | N/A | Each shows PASS and 2 ledgers / 10 seconds; duration statement explicitly means containment only, not total runtime or restoration | 2 | 1 |
| S6 | What makes it testable? | 36 | `/engineering`: show the real design spec's chain interface and simulated-mode extracts, then the real negative timing test in `test/e2e/sim-playbooks.test.ts`. Show a small read-only excerpt, not an invented failing terminal run | S6 “One runner drives…” | recorder | N/A | Real failing-bound test assertion visible; offline and testnet modes clearly separated; “does not verify claim signatures” caveat visible | 2 | 1 |
| S7 | Run your own rehearsal | 8 | showCard outro with the verified offline command and README pointer only; omit the URL and QR while private | S7 “Start with the…” | recorder | N/A | Command is exact; no public-access, adoption or production-safety claim | 1 | 1 |

## 4 — Narration script

**S0** · words: 16 · planned: 7s @ ~2.4 w/s · tone: confident question · gloss: Issuer → ISH-oo-er
1. Issuer Fire Drill asks one question.
2. How quickly could your token team contain a staged incident?

**S1** · words: 73 · planned: 30s @ ~2.4 w/s · tone: practical, peer to peer · gloss: Stellar → STELL-er
1. A token contract can have a freeze switch and still fail a rehearsal.
2. The team needs the right role to act, and a record of what changed.
3. This is for engineers testing a Wizard token before or after a change.
4. Give the same rehearsal to every reviewer instead of repeating a manual checklist.
5. Run it offline for a quick check, or use your own Stellar testnet deployment.
6. Both are drills, not live monitoring.

**S2** · words: 46 · planned: 19s @ ~2.4 w/s · tone: direct; pause on the verdict · gloss: npm → en-pee-em; sim → sim
1. This is the actual terminal output from running the offline demo.
2. One command runs all three scenarios without a wallet or network connection.
3. The word simulated matters because these transactions never went to Stellar.
4. All three playbooks pass in this run, and each writes a report.

**S3** · words: 84 · planned: 35s @ ~2.4 w/s · tone: measured, leave evidence readable · gloss: Stellar → STELL-er; FDT → eff-dee-tee
1. Now switch from the simulator to a saved report from Stellar testnet.
2. The drill stages a transfer of six hundred tokens using accounts we control.
3. One ledger later, the issuer freezes the receiving address and returns those tokens.
4. The final lock lands in the second ledger, ten seconds after the incident.
5. This report records the signing roles and identifies the on-chain transactions.
6. Separate simulations against testnet state check that further transfers would be blocked.
7. The report marks the containment steps and checks as passed.

**S4** · words: 72 · planned: 29s @ ~2.4 w/s · tone: distinguish attribution from new work · gloss: OpenZeppelin → OH-pen ZEP-uh-lin; TypeScript → TYPE-script
1. Open Zeppelin provides the underlying freeze, recovery, pause, and forced transfer controls.
2. The new piece is a TypeScript rehearsal that sets a deadline for each response.
3. Here the final lock waits for the return and the first balance lock.
4. The report compares each ledger bound to when that control actually landed.
5. A reviewer can follow the report's transaction link rather than trust a screenshot.
6. That makes the response repeatable after a change.

**S5** · words: 35 · planned: 16s @ ~2.4 w/s · tone: precise; hold the three figures · gloss: ledgers → LEDJ-erz
1. The other drills cover lost key recovery and an emergency pause.
2. All three testnet runs passed in the saved evidence.
3. Each measured two ledgers, or ten seconds, to contain.
4. That excludes setup and later recovery.

**S6** · words: 85 · planned: 36s @ ~2.4 w/s · tone: calm walkthrough · gloss: TypeScript → TYPE-script; Stellar → STELL-er
1. One runner drives the simulated chain and the Stellar testnet adapter.
2. Typed playbooks make the response steps and their conditions explicit.
3. When two steps use the same signer, the harness keeps them in sequence.
4. An automated negative test makes a deadline too tight and expects the drill to fail.
5. That matters because a transaction can succeed and still miss the rehearsal target.
6. The offline model does not verify identity claim signatures.
7. These tests use a test token and development identity scaffolding, not production identity checks.

**S7** · words: 18 · planned: 8s @ ~2.4 w/s · tone: concise invitation · gloss: npm → en-pee-em; sim → sim
1. Start with the offline demo command in the README.
2. Then compare its output with the committed testnet reports.

## 5 — Assembly plan

Order: S0 title → S1 → S2 → S3 → S4 → S5 → S6 → S7 outro. Hard cuts; no speed changes. Show the three evidence views as documentation, with a persistent “RECORDED TESTNET EVIDENCE” label. Keep the genuine terminal capture visibly separate with “OFFLINE / SIMULATED”. Use large letterforms and a single point of emphasis per beat. Duration minimums are in §3; if measured narration threatens the budget, re-time locally before accepting the cut. Never trim a qualification to save time.

Captions: on, sentence-timed via compose; high-contrast text in the lower matte, never covering the terminal or evidence. Speech is local and offline, one clip per §4 sentence. Music: off. Finish: `finish.py` with −14 LUFS as in the kit's `references/demo-stack.md`. Export: 1080p H.264, `exports/demo-final.mp4`. Mechanics: kit `references/demo-stack.md`; project plan from this script only after approval. Keep raw captures and exports git-ignored.

## 6 — QC record

| check | scene(s) | pass/fail | note |
|---|---|---|---|
| money shot visible | S3 | PASS | Final testnet cut begins on the testnet report. Timing, +1 forced return of 600 FDT, +2 final lock and rejection caveat are legible. |
| text legible at 1080p | S0–S7 | PASS | Reviewed final 1080p scene frames and detail evidence keyframes; no clipping or hidden controls. |
| captions present + synced | S0–S7 | PASS | All 38 caption sentences match the approved text; decoded final voice cues align with the captions within about 27 ms. |
| no capture yellow border | N/A | N/A | Headless browser only. |
| no secret / no address that shouldn't be on screen | S0–S7 | PASS | Reviewed the allowlisted terminal extract and final figures; no keys, absolute paths, private tabs, or full account addresses on screen. |
| per-scene duration within budget | S0–S7 | PASS | Captured scenes: S0 7.10s, S1 30.30s, S2 19.30s, S3 35.13s, S4 29.13s, S5 16.20s, S6 36.30s, S7 8.20s. |
| total duration within ±10% | S0–S7 | PASS | 181.79s, target 180s. |
| audio present, loudness sane | S0–S7 |  | AAC at 48 kHz, -14.1 LUFS, -1.5 dBTP; decoded waveform continuity and caption synchronization verified. Independent frame, codec, full-decode and loudness checks matched. Direct listening was unavailable; no listening is attested. Owner directed upload after receiving the exact cut and that disclosure. |
| pointer visible at every click | S1–S6 | N/A | No consented external interactions or clicks; headless panels only. |
| title and captions clear of the product | S0–S7 | PASS | Scene title and captions are in the matte. |
| narration matches the recorded result | S0–S7 | PASS | Compared all approved text with frames and source evidence. Technical audio check is not an independent listen. |
| page errors reviewed (each listed with a verdict) | S0–S7 | PASS | Final recorder awaited context close; complete with eight kept takes, no page errors, failed takes, or blocks. |

## 7 — Publish block

| field | value |
|---|---|
| Upload target + account | GitHub Release `demo-video` in bitnormie01/issuer-fire-drill; uploaded through the Windows GitHub CLI after fresh `bitnormie01` identity verification and the owner’s direction. Repository visibility was not changed. |
| Title | Issuer Fire Drill: rehearsing issuer containment on Stellar testnet |
| Description | A real offline CLI run and saved evidence from three Stellar testnet rehearsals. In the recorded sample runs, each drill passed and measured containment at two ledgers (10 seconds), not the full drill runtime. Stock controls from the OpenZeppelin RWA Wizard. Sample incidents and accounts were staged for the drill. Offline output is marked SIMULATED. Local synthetic narration: Flite slt. No sped-up footage. Music attribution: none, music off. |
| Tags | Stellar, Soroban, OpenZeppelin, RWA Wizard, testnet, developer tooling, incident response |
| Disclosures | sample data: controlled testnet accounts and staged incident scenarios; offline run: simulated in memory; separate testnet evidence: committed reports, not a live recording; synthetic voice: Flite slt, rendered locally; sped-up footage: none; music: off |
| Visibility | Inherits repository visibility, currently private; no change or public-link claim in the demo stages. Public audience or logged-out verification only after the separate approved repo audit/gate. |
| URL | [Private release](https://github.com/bitnormie01/issuer-fire-drill/releases/tag/demo-video) · [Private MP4 download](https://github.com/bitnormie01/issuer-fire-drill/releases/download/demo-video/demo-final.mp4) |
| Verified logged-out | Not verified; repository remains private. Signed-in release and asset were verified on 2026-12-21 UTC. |
| Resolves | submission-draft demo video URL |

## 8 — Status ledger

| date | event | by |
|---|---|---|
| 2026-12-21 | scripted | demo-studio |
| 2026-12-21 | approved | autopilot contract-conformance review; committed script 6653a6e |
| 2026-12-21 | rehearsed (silent preview) | demo-studio; 8 scenes, no blocked takes or page errors; opening overlap flagged for clean recapture |
| 2026-12-21 | pre-flight verified | demo-studio; exact headless browser/encoder and local voice probed; no wallet or testnet operation |
| 2026-12-21 | recorded (8/8 scenes) | demo-studio; primed views fixed rehearsal boundary; context closed; raw 1360×764 VP9 at 30 fps |
| 2026-12-21 | narrated (offline Flite, slt) | demo-studio; 38 sentence clips; no music |
| 2026-12-21 | assembled | demo-studio; H.264/yuv420p 1920×1080, 30 fps; AAC 48 kHz and sentence captions |
| 2026-12-21 | finished (I=-14.1 LUFS) | demo-studio; 181.79s; exported cut held for independent frame/audio watch |
| 2026-12-21 | delegated-review passed | Independent frame and technical audio review: 10 exported keyframes across 8 scenes, 181.791 s, H.264/yuv420p 1920×1080 at nominal 30 fps, 48 kHz AAC, full-file decode, −14.1 LUFS and −1.5 dBTP. No listening attested. The owner received the exact cut and this limitation, then directed upload. |
| 2026-12-21 | uploaded (https://github.com/bitnormie01/issuer-fire-drill/releases/download/demo-video/demo-final.mp4) | Windows authenticated as bitnormie01; normal non-latest private release 491122156 at tag `demo-video` resolving to `4e12d168b67cf3e09eff06a6d762a3db2b5742d1`; only asset `demo-final.mp4` (915573077, 6,502,070 bytes), SHA-256 `22cfa04d040799c5bcae606ec20be11955692a77c23de6822ff6c92f764cef4b`. Logged-out access not verified. |
