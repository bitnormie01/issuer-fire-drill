<!-- readme-schema: R3-cli-tool v1 + event-overlay -->
# Issuer Fire Drill

Incident-response drills for tokens issued with the OpenZeppelin RWA Wizard on Stellar. A drill stages
an incident, watches for it, uses the role-specific controls, and checks whether containment lands within
the specified ledger bounds. Reports measure time to detect and contain. Live runs link testnet transactions
on stellar.expert; offline reports are marked SIMULATED and have no explorer links.

## Demo video

[![Watch the 3-minute demo](demo/video-thumbnail.png)](https://github.com/bitnormie01/issuer-fire-drill/releases/download/demo-video/demo-final.mp4)

[Watch or download the MP4](https://github.com/bitnormie01/issuer-fire-drill/releases/download/demo-video/demo-final.mp4) (3:02, 6.5 MB, captions, synthetic narration). It shows an offline run
and the recorded testnet reports of 2026-12-20; it is not a live recording.

## Check it quickly

| To check | Do this | Needs |
|---|---|---|
| It builds and runs | `npm install` then `npm run demo:sim` (all three drills, in memory, labelled SIMULATED) | Node.js 22.13+ |
| The tests | `npm test` (298 pass, 1 skipped) and `npm run typecheck` | Node.js 22.13+ |
| It ran on Stellar testnet | Open the reports: [stolen-tokens](reports/evidence/stolen-tokens.md), [lost-key](reports/evidence/lost-key.md), [emergency-halt](reports/evidence/emergency-halt.md). Every transaction links to stellar.expert | a browser |
| It runs live for you | `npm run demo` provisions your own token on testnet and drills it | [How to run](#how-to-run) and [prerequisites](#install) |

**Measured on testnet (2026-12-20):** all three drills passed, each reaching containment **2 ledgers
(about 10 seconds)** after the incident. In `stolen-tokens` the forced return landed after 1 ledger and
the last lock after 2. This is time to contain, not the length of the whole drill. The responder is a
script watching for the incident, so no human reaction time is included. A rerun on 2026-12-22 from a
clean clone, on a [freshly provisioned token](https://stellar.expert/explorer/testnet/contract/CBFARYSFPIX4SEUGS3YIYE342PN2HJEZD6DGZTNNO26MZ44LZEAOBCNY),
also passed 3/3 at 2 ledgers.

## What it does, and who it is for

Teams that issue a regulated token with the
[OpenZeppelin RWA Wizard](https://openzeppelin.com/news/rwa-wizard-issue-regulated-real-world-assets-on-stellar) get incident controls: address
freeze, partial token freeze, forced transfer, identity and balance recovery, and pause. Having those
controls is not the same as knowing they work during an incident, with the right signer, fast enough.
Issuer Fire Drill turns that question into a repeatable test.

It is for engineering teams who issued, or are about to issue, a token with the OZ RWA Wizard and need
to re-prove their incident response after every contract or configuration change. A drill answers
questions that reading the role table does not:

- Is each control's role assigned to a key the team can actually sign with?
- Does containment land within the bound the team promises, or does one key become a queue?
- After containment, is the attacker's next move really rejected, and with which contract error?

The exit code is non-zero when a drill fails, so the same run can gate a CI pipeline.

**What is new here, and what is not.** The freeze, pause, forced-transfer and recovery controls are stock
OpenZeppelin contracts; this project adds nothing on-chain. It adds the rehearsal around them: scripted
incidents, a watcher that reacts to the token's events, a ledger deadline per control, checks that the
attacker is now blocked, and a report that records who signed what. No issuer has used it yet, so the
need for it is our argument, not a measured result.

| Playbook | Incident | Containment the drill proves |
|---|---|---|
| `stolen-tokens` | A holder signed a malicious approval; the attacker pulls 600 tokens to a mule wallet | Mule frozen, victim's remaining balance locked, stolen tokens clawed back with a forced transfer, attacker's next pull rejected |
| `lost-key` | A holder's key leaks; the attacker moves 300 tokens out | Both wallets frozen; identity and balance recovered to a new wallet; stolen tokens returned; new wallet can transact |
| `emergency-halt` | A compromised integration drains 900 tokens | Token paused; tokens seized back while paused; nobody can transfer; token resumes |

| Control | Wizard role that signs it | Contract call |
|---|---|---|
| Address freeze / unfreeze | Freezer | `set_address_frozen` |
| Partial token freeze | Partial-Freezer | `freeze_partial_tokens` |
| Forced transfer | Forced-Transfer | `forced_transfer` |
| Balance recovery | Recovery | `recover_balance` |
| Identity recovery | Manager | `recover_identity` (identity registry) |
| Pause / unpause | Pauser | `pause` / `unpause` |

**What is simulated or mocked, honestly:**
- The incident is staged by the drill itself: an attacker actor the drill controls sends the theft transaction on testnet. There is no real theft detection; the responder only watches the drill's own token.
- Actor wallets are onboarded with the Wizard's development identity scaffolding (example identity contracts and an Ed25519 claim issuer the drill controls), not real KYC.
- `--simulate` / `npm run demo:sim` runs the same engine against an in-memory model of the OZ RWA token. Those reports are labelled SIMULATED on every page, contain no explorer links, and do not validate identity-claim signatures.
- Testnet only. Nothing here is a compliance or regulatory claim.

## Built at Stellar Hacks: Full Orbit

- Event: Stellar Hacks: Full Orbit (DoraHacks), December 2026. Built during the event window; the first
  commit is dated 2026-12-17.
- Focus: the asset-issuance and stablecoin stack (OpenZeppelin RWA Wizard tokens on Soroban) and
  developer tooling. The event has one open prize pool and no tracks.
- Team: bitnormie01.
- AI assistance: Claude Code wrote the design, plans and most of the build; OpenAI Codex did the
  provisioning, testnet deployment and demo; Claude Code did the final submission pass. The git history
  shows which commit came from which. They followed a build-system workflow kit (MIT) that is not part of
  the product; its notice travels with the recorder code in `demo/`.
- Repository: https://github.com/bitnormie01/issuer-fire-drill

## Install

Requirements:

| For | Needs | Check |
|---|---|---|
| Offline drills, tests | Node.js 22.13 or later, npm 10 | `node --version` |
| Live testnet drills | Stellar CLI 30.0.1 or later | `stellar --version` |
| Live testnet drills | Rust (stable) with the `wasm32v1-none` target | `rustup target list --installed` |
| Live testnet drills | bash: Git Bash on Windows, system bash elsewhere | `bash --version` |
| Live testnet drills | A native linker for Rust: Visual Studio Build Tools with the C++ workload on Windows, Xcode command line tools on macOS, `build-essential` (or equivalent) on Linux | `cargo --version`, then any `cargo build` |

```
git clone https://github.com/bitnormie01/issuer-fire-drill.git
cd issuer-fire-drill
npm install
```

On Windows the drill runs the Wizard's scripts with `C:\Program Files\Git\bin\bash.exe`. Set
`FIRE_DRILL_BASH` to another bash path if yours lives elsewhere. Plain `bash` on Windows is WSL, which
cannot see your Windows Stellar CLI. Add the Rust target with `rustup target add wasm32v1-none`, and make
sure `stellar` is on your `PATH`.

The live path was last checked on 2026-12-22 from a clean clone on Windows 11 (Stellar CLI 30.0.1, Rust
1.95.0, Node.js 22.21.0): `npm run demo` passed all three drills in about 8 minutes. We have not run it
on macOS or Linux.

## Usage

Run one playbook offline and keep its report under a stable name:

```
npm run fire-drill -- run stolen-tokens --simulate --report-dir my-reports
```

Provision your own drill token on testnet, then run every playbook against it. Pass `--deployment`:
the default, `drill.deployment.json`, is the committed record of our deployment, and `provision` refuses
to overwrite it.

```
npm run fire-drill -- provision --deployment my.deployment.json
npm run fire-drill -- run all --deployment my.deployment.json
```

`run` without `--simulate` needs the secret keys of the deployment you point it at. Ours are not in the
repository, so `npm run fire-drill -- run all` on a fresh clone stops with `missing secret`.

To drill your own testnet Wizard deployment, write a deployment file by hand (same shape as
`drill.deployment.json`, with your role addresses and the environment variable names that hold their
keys) and an env file holding those keys, kept out of git, then pass both with `--deployment` and `--env`.
This needs a Wizard deployment with the development identity support and a claim-signing key you
control. We have only run the drills against deployments made by `provision`.

Use it in CI: the command exits 0 only when every drill passes, so a broken role assignment or a slow
control fails the build.

Write your own playbook as typed TypeScript. Actor names are checked at compile time. Save it under
`src/playbooks/` and add it to `PLAYBOOKS` in `src/playbooks/index.ts` to run it from the CLI:

```ts
import { definePlaybook, units } from '../core/playbook.js';

export const muleFreeze = definePlaybook({
  id: 'mule-freeze',
  title: 'Freeze a mule wallet',
  narrative: 'A holder sends tokens to a mule; the issuer freezes the mule.',
  actors: [
    { name: 'holder', label: 'Token holder', onboard: true },
    { name: 'mule', label: 'Attacker mule', onboard: true },
  ],
  setup: [{ kind: 'mint', to: 'holder', amount: units(100) }],
  incident: { kind: 'transfer', from: 'holder', to: 'mule', amount: units(60) },
  trigger: { kind: 'transferOut', from: 'holder', minAmount: units(50) },
  contain: [{ id: 'freeze-mule', control: { kind: 'freeze', target: 'mule' }, within: 3 }],
  containedChecks: [{ kind: 'frozen', actor: 'mule', expected: true }],
  restore: [],
  restoredChecks: [],
});
```

## Commands / API reference

All commands run through npm: `npm run fire-drill -- <command> [options]`.

| Command | What it does |
|---|---|
| `list` | Lists the built-in playbooks |
| `run <id\|all>` | Runs one playbook or all of them and writes a Markdown and a JSON report per playbook |
| `provision` | Generates role keys, funds them with friendbot, runs the OZ RWA Wizard CLI 0.2.0, builds and deploys the token stack and a claim issuer on testnet, and writes the deployment file |
| `demo` | Testnet: provisions `.drill/demo.deployment.json` if missing, then runs all. With `--simulate`: runs all offline |

| Option | Applies to | Default |
|---|---|---|
| `--simulate` | `run`, `demo` | off (testnet) |
| `--deployment <path>` | `run`, `provision` | `drill.deployment.json` |
| `--env <path>` | `run`, `provision` | `.env.drill` |
| `--report-dir <dir>` | `run` | `reports/runs/` with time-stamped names |
| `--poll-ms <n>` | `run` | 1000 on testnet |
| `--work-dir <dir>` | `provision` | `.drill` |
| `--force` | `provision` | off (refuses to overwrite an existing env or deployment file) |

Exit codes: `0` every drill passed, `1` a drill failed, `2` usage, configuration or environment error.

Library entry points (TypeScript source, run with `tsx`):

| Module | Exports |
|---|---|
| `src/core/playbook.ts` | `definePlaybook`, `units`, `formatUnits`, playbook types |
| `src/engine/runner.ts` | `runDrill(ctx, playbook)` → `DrillResult` |
| `src/chain/rpc-chain.ts` | `RpcChain`, the testnet `ChainPort` |
| `src/sim/sim-chain.ts` | `SimChain`, `createSimEnvironment()` |
| `src/report/write.ts` | `writeReport`, `resultToJson` |
| `src/playbooks/index.ts` | `PLAYBOOKS`, `getPlaybook(id)` |

## How it works

```
provision:  role keys → friendbot (plus admin top-up) → Wizard config → rwa-wizard-cli generate → build.sh → deploy.sh
            → deployment-manifest.json → claim issuer + trusted-issuer setup → drill.deployment.json

run:        fresh actors (funded, identity onboarded) → setup (mint, approve)
            → arm the watcher (getEvents on the token's transfer events)
            → attacker sends the incident transaction
            → watcher detects it → containment controls fire, each signed by its Wizard role key
            → containment checks (state reads and simulated rejections) → optional restore phase
            → report (Markdown + JSON; explorer links on live testnet runs only)
```

- **Ledger-bound assertions.** Containment steps are measured from the incident's ledger (default bound 3 ledgers, about 15 seconds on testnet). Restore steps are measured from the start of the restore phase.
- **One signer, one queue.** Stellar accepts one pending transaction per source account. Controls signed by different role keys therefore run in parallel, and controls that share a key run in order. The report flags that contention: it is an operational finding (give each control its own key).
- **Containment checks** read balances, freezes and pause state, and simulate the attacker's next move to prove it is rejected with the exact contract error (`AddressFrozen`, `InsufficientFreeTokens`, `EnforcedPause`).
- **Engine behind a port.** The same engine runs against `RpcChain` (Stellar testnet RPC) or `SimChain`, an in-memory model of the OZ RWA token that mirrors its validation order and error codes.
- **Testnet guard.** The drill refuses any deployment whose network passphrase is not the testnet passphrase.

The [verified shipping deployment](drill.deployment.json) generated the stack with [OpenZeppelin RWA Wizard CLI 0.2.0](https://www.npmjs.com/package/@openzeppelin/rwa-wizard-cli/v/0.2.0).
The stock controls come from [OpenZeppelin Stellar Contracts at `4114bb8e2d7f090bdd9f45731e0607071d5ecea2`](https://github.com/OpenZeppelin/stellar-contracts/tree/4114bb8e2d7f090bdd9f45731e0607071d5ecea2).

These are the contracts behind the committed reports, deployed on 2026-12-20:

| Contract | Stellar testnet ID |
|---|---|
| Token (FDT) | [CAFOEDTVFD3VTTKQDKN3TGVJQ7IPKFBCQTLSYJAESJDMLVNF7HW3PYUO](https://stellar.expert/explorer/testnet/contract/CAFOEDTVFD3VTTKQDKN3TGVJQ7IPKFBCQTLSYJAESJDMLVNF7HW3PYUO) |
| Identity registry storage | [CATGM72CFMDIPWBBNURSCM334YKJ3GI4CIKDAWACULSOGTO6YEAPMZ3S](https://stellar.expert/explorer/testnet/contract/CATGM72CFMDIPWBBNURSCM334YKJ3GI4CIKDAWACULSOGTO6YEAPMZ3S) |
| Identity verifier | [CBDC3JXTH6EIDUSIOR3EX3AXAODDKIBE7VO45FJENIMIUBYRDSJ5VQVD](https://stellar.expert/explorer/testnet/contract/CBDC3JXTH6EIDUSIOR3EX3AXAODDKIBE7VO45FJENIMIUBYRDSJ5VQVD) |
| Claim topics and issuers | [CAEFZZB37AG25PALXOR5P4R5KUXPSAGRL5SNYLN2S52XTV5Y42RSQXTS](https://stellar.expert/explorer/testnet/contract/CAEFZZB37AG25PALXOR5P4R5KUXPSAGRL5SNYLN2S52XTV5Y42RSQXTS) |
| Compliance | [CAZE5VRGUDB4PLIPE4ZVCHCPP3VLTKEQ545VYAYWSSHIXHAE6Z3UV25Y](https://stellar.expert/explorer/testnet/contract/CAZE5VRGUDB4PLIPE4ZVCHCPP3VLTKEQ545VYAYWSSHIXHAE6Z3UV25Y) |
| Claim issuer | [CAHLTG36VZ4IXO5FCXIRCR53ALYOESTAQYA6PJUC2E3QQBGN35FRIHVT](https://stellar.expert/explorer/testnet/contract/CAHLTG36VZ4IXO5FCXIRCR53ALYOESTAQYA6PJUC2E3QQBGN35FRIHVT) |

Testnet is not an archive. On 2026-12-22 we extended these six contract instances to about late January
2027 ([token extension](https://stellar.expert/explorer/testnet/tx/59663ebc1dbfff87eed2866f2a94953395ee0d48ad96e75be80d0376f01da500)).
We extended their Wasm code entries to the same horizon
([token code extension](https://stellar.expert/explorer/testnet/tx/a341bdfd41058023379cc4327e584d1aed1eb8c8f278ae826458e11725a604af)).
Contract data entries (balances, freezes) were not extended; Stellar restores archived entries when they
are next used. A testnet reset would erase everything; `npm run demo` recreates it.

## How to run

1. Install Node.js 22.13 or later. For live testnet runs also install the rest of [Install](#install).
2. `npm install`
3. Start the demo:

```
npm run demo
```

That provisions a fresh drill token on Stellar testnet with new Friendbot-funded keys and runs all three
drills. The first run compiles the contracts, which takes several minutes. Deploying them currently costs
about 12,000 testnet XLM, more than one Friendbot grant, so `provision` tops up its admin account with
five more. Offline alternative, Node only: `npm run demo:sim`.

You do not need to set any environment variable for either command.

Environment variables (names only; values are generated by `provision` into a git-ignored env file and
never committed):

| Variable | Holds |
|---|---|
| `FIRE_DRILL_ADMIN_SECRET` | Admin role key (deploys the Wizard contracts) |
| `FIRE_DRILL_MANAGER_SECRET` | Manager role key (identity registry, trusted issuers) |
| `FIRE_DRILL_MINTER_SECRET` | Minter role key |
| `FIRE_DRILL_FREEZER_SECRET` | Freezer role key |
| `FIRE_DRILL_PARTIAL_FREEZER_SECRET` | Partial-Freezer role key |
| `FIRE_DRILL_FORCED_TRANSFER_SECRET` | Forced-Transfer role key |
| `FIRE_DRILL_RECOVERY_SECRET` | Recovery role key |
| `FIRE_DRILL_PAUSER_SECRET` | Pauser role key |
| `FIRE_DRILL_CLAIM_SIGNING_SECRET_HEX` | Ed25519 seed of the drill's development claim issuer |
| `FIRE_DRILL_BASH` | Optional: path to bash, if not the default |

Run the tests with `npm test`; type-check with `npm run typecheck`.

## Roadmap

- Known limits: testnet only; incidents are staged by the drill; onboarding uses the Wizard's development identity contracts; the simulator does not validate claim signatures; one token per deployment file; no hosted app (this is a CLI).
- Next: compliance-module scenarios (transfer limits, country restrictions), a GitHub Action that runs the drills on every contract change, and playbooks that read a team's runbook format.

## License

MIT (see `LICENSE`). The OZ RWA Wizard CLI (AGPL-3.0) is invoked through `npx` at a pinned version and
never vendored. The contracts it generates are MIT.
