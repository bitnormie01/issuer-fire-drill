<!-- demo-script-schema: v2 -->
# Issuer Fire Drill — demo script

## 0 — Production card

| field | value |
|---|---|
| Project | Issuer Fire Drill |
| Event | Stellar Hacks: Full Orbit |
| Target length | 1:30 |
| Resolution / fps | 1920×1080 @ 30 |
| Voice | Kokoro ONNX · af_heart |
| Music | off |
| Wallet on camera | N/A · read-only |
| Upload target | Local review only |
| Layout | framed · 1360×765 |
| Assembly | compose |
| Schema | v2 |

## 1 — Story & time budget

Prove: A missing Pauser role leaves nine hundred tokens with the exploiter in the failed drill.
Money shot: scene S2.

| criterion | weight | seconds |
|---|---|---|
| Working product | 30 | 27 |
| Innovation | 25 | 22.5 |
| Market fit | 25 | 22.5 |
| Code quality | 20 | 18 |

## 2 — Pre-flight — set up before recording

| # | item | how to verify | ✓ |
|---|---|---|---|
| 1 | App running | Hosted build, no local server. Open https://bitnormie01.github.io/issuer-fire-drill/ and https://github.com/bitnormie01/issuer-fire-drill and verify project headings. | |
| 2 | Demo data | Check the public Testnet example against the README. Confirm failure and missing Pauser permission are shown. | |
| 3 | Wallet state | N/A. Public examples only, no signing or funding. | |
| 4 | Browser hygiene | New headless context at 1360×765, no login, storage state or extensions. | |
| 5 | Desktop hygiene | No desktop capture. Check the viewport for private data and notifications. | |
| 6 | Capture toolchain | See the session card below. Require row 20 before capture. | |
| 7 | Assets | Text title “Issuer Fire Drill”, Full Orbit outro and QR for https://github.com/bitnormie01/issuer-fire-drill. No logo or music. | |

Session card · 2026-12-24 · Step 2.5. Rows 9, 11, 16 and 19 passed with Node 22.21, npm 10.9, Python 3.13, over 35 GiB free and FFmpeg 8.1.1 with libx264, AAC and subtitles. Rows 5, 6, 8, 10, 12 and 13 are inapplicable for local headless capture with Kokoro. Row 20 deferred until recorder setup.

## 3 — Shot list

| id | title | seconds | visual (route/action/window) | narration cue | driver | wallet verbs | gate assertion | retakes | take |
|---|---|---|---|---|---|---|---|---|---|
| S0 | Issuer Fire Drill | 5.3 | showCard title | S0 What happens if… | recorder | — | Project and claim visible | 3 | |
| S1 | Read the drill report | 18.5 | Open the main report, then scroll to incident durations | S1 An issuer needs… | recorder | — | Three passing drills and thirteen controls visible | 3 | |
| S2 | When the pause fails | 24.8 | Open failed-drill.html and trace emergency halt to the fix | S2 Now compare a… | recorder | — | failure and missing Pauser permission are shown | 3 | |
| S3 | A different deployment | 19.9 | Open second-deployment.html and inspect theft timing and evidence links | S3 Here is a… | recorder | — | Four-ledger containment visible | 3 | |
| S4 | Rehearse offline | 13.6 | Show README Check it quickly and simulation command | S4 Start with the… | recorder | — | Simulation label and test commands visible | 3 | |
| S5 | Try it yourself | 5.8 | showCard outro | S5 Scan for the… | recorder | — | Full Orbit and repository QR visible | 3 | |

## 4 — Narration script

**S0** · words: 11 · planned: 4.6s @ ~2.4 w/s · tone: conversational · gloss: Pauser → PAW-zer
1. What happens if the emergency key cannot actually pause your token?

**S1** · words: 38 · planned: 15.8s @ ~2.4 w/s · tone: conversational · gloss: Pauser → PAW-zer
1. An issuer needs to know which controls work before an incident happens.
2. This report comes from a staged exercise on Stellar Testnet.
3. All three drills passed on this deployment.
4. The slowest containment took two ledgers, about ten seconds.

**S2** · words: 51 · planned: 21.2s @ ~2.4 w/s · tone: conversational · gloss: Pauser → PAW-zer
1. Now compare a run with one role assigned incorrectly.
2. The responder tries to pause the token after a staged theft.
3. The contract rejects the request because that key lacks permission.
4. Nine hundred tokens stay with the exploiter.
5. The report identifies the missing role, giving the operator a specific repair to make.

**S3** · words: 41 · planned: 17.1s @ ~2.4 w/s · tone: conversational · gloss: Pauser → PAW-zer
1. Here is a second token that someone configured by hand.
2. Its operations share a key, and the theft drill takes four ledgers.
3. Follow the linked transactions to check the sequence.
4. That extra time is worth investigating even though the drill passed.

**S4** · words: 28 · planned: 11.7s @ ~2.4 w/s · tone: conversational · gloss: Pauser → PAW-zer
1. Start with the simulator to learn the workflow without using keys.
2. It labels the results as simulated.
3. Keep those results separate from evidence about your own deployed controls.

**S5** · words: 12 · planned: 5.0s @ ~2.4 w/s · tone: conversational · gloss: Pauser → PAW-zer
1. Scan for the reports and the instructions for running your own drill.

## 5 — Assembly plan

Cut directly from the title through S1, S2, S3 and S4 to the S5 repository card. Use compose with high-contrast sentence captions below the footage and a separate SRT. Music off. Normalize to −14 LUFS with finish.py and export 1080p H.264 to exports/demo-final.mp4 per references/demo-stack.md.

## 6 — QC record

| check | scene(s) | pass/fail | note |
|---|---|---|---|
| money shot visible | | | |
| text legible at 1080p | | | |
| captions present + synced | | | |
| no capture yellow border | | | N/A unless a gfxcapture scene exists |
| no secret / no address that shouldn't be on screen | | | |
| per-scene duration within budget | | | |
| total duration within ±10% | | | |
| audio present, loudness sane | | | |
| pointer visible at every click | | | |
| title and captions clear of the product | | | |
| narration matches the recorded result | | | |
| page errors reviewed (each listed with a verdict) | | | |

## 7 — Publish block

| field | value |
|---|---|
| Upload target + account | Local only, no upload authorized |
| Title | Issuer Fire Drill — When the pause fails |
| Description | A missing Pauser role leaves nine hundred tokens with the exploiter in the failed drill. Try it at https://bitnormie01.github.io/issuer-fire-drill/ Source https://github.com/bitnormie01/issuer-fire-drill · Public Stellar Testnet examples and prior results; synthetic voice Kokoro af_heart; no sped-up footage. Music attribution is inapplicable. |
| Tags | Stellar, Full Orbit, Testnet, Issuer Fire Drill |
| Disclosures | Public Stellar Testnet examples and prior results; synthetic voice Kokoro af_heart; no sped-up footage |
| Visibility | unlisted |
| URL | TBD |
| Verified logged-out | TBD |
| Resolves | submission-draft demo video URL |

## 8 — Status ledger

| date | event | by |
|---|---|---|
| 2026-12-24 | scripted | demo-studio |
