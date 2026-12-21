<!-- readme-schema: R3-cli-tool v1 + event-overlay -->
# Issuer Fire Drill

Incident-response drills for tokens issued with the OpenZeppelin RWA Wizard on Stellar. A drill stages
an incident, watches for it, uses the role-specific controls, and checks whether containment lands within
the specified ledger bounds. Reports measure time to detect and contain. Live runs link testnet transactions
on stellar.expert; offline reports are marked SIMULATED and have no explorer links.

## Demo

- [Verified Day-1 Stellar testnet spike](docs/spike/day1-wizard-findings.md): Wizard token deployed;
  address freeze, pause, and unpause confirmed on-chain. This is not the final three-playbook run.
- Verified shipping testnet reports: [stolen-tokens](reports/evidence/stolen-tokens.md),
  [lost-key](reports/evidence/lost-key.md), and [emergency-halt](reports/evidence/emergency-halt.md).
- **Measured result:** all three testnet drills passed, each reaching containment in **2 ledgers (10 seconds)**.
  In `stolen-tokens`, detection occurred in the incident ledger (0 ledgers of delay; the report
  does not measure detection in seconds). The forced return landed after 1 ledger and the final lock
  after 2. These times measure containment, not the full drill or restoration.
- [Demo video (MP4)](https://github.com/bitnormie01/issuer-fire-drill/releases/download/demo-video/demo-final.mp4) on the [demo-video release](https://github.com/bitnormie01/issuer-fire-drill/releases/tag/demo-video).
  The repository is private; the video requires signed-in repository access.
- Try it offline in about a minute, with nothing but Node: `npm install`, then `npm run demo:sim`.

## What it does

Teams that issue a regulated token with the
[OpenZeppelin RWA Wizard](https://openzeppelin.com/news/rwa-wizard-issue-regulated-real-world-assets-on-stellar) get incident controls: address
freeze, partial token freeze, forced transfer, identity and balance recovery, and pause. Having those
controls is not the same as knowing they work during an incident, with the right signer, fast enough.
Issuer Fire Drill turns that question into a repeatable test.

It is for engineering teams who issued, or are about to issue, a token with the OZ RWA Wizard and need
to re-prove their incident response after every contract or configuration change.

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

## Quickstart

Offline (Node 22.13 or later only):

```
npm install
npm run demo:sim
```

You should see one `PASS` line per playbook, then `3/3 playbooks PASS`. The reports land in `reports/runs/`.

Live on Stellar testnet (needs the Stellar CLI, Rust with the `wasm32v1-none` target, and bash — see Install):

```
npm install
npm run demo
```

`npm run demo` provisions your own Wizard-generated token stack on testnet (keys go to the git-ignored
`.drill/demo.env`), then runs all three drills against it and writes the reports to `reports/runs/`.

## Built at Stellar Hacks: Full Orbit

- Event: Stellar Hacks: Full Orbit (DoraHacks), December 2026. Built during the event window, from the
  design on 2026-12-18 to the submission deadline of 2026-12-29.
- Focus: the asset-issuance and stablecoin stack (OpenZeppelin RWA Wizard tokens on Soroban) and
  developer tooling. The event has one open prize pool and no tracks.
- Team: bitnormie01. The project uses the bundled [build-system kit](build-system-main/). OpenAI Codex
  assisted with continuing the build, verifying it, and preparing documentation.
- Repository: https://github.com/bitnormie01/issuer-fire-drill

## Install

Requirements:

| For | Needs | Check |
|---|---|---|
| Offline drills, tests | Node.js 22.13 or later, npm 10 | `node --version` |
| Live testnet drills | Stellar CLI 30.0.1 or later | `stellar --version` |
| Live testnet drills | Rust (stable) with the `wasm32v1-none` target | `rustup target list --installed` |
| Live testnet drills | bash: Git Bash on Windows, system bash elsewhere | `bash --version` |

```
git clone https://github.com/bitnormie01/issuer-fire-drill.git
cd issuer-fire-drill
npm install
```

On Windows the drill runs the Wizard's scripts with `C:\Program Files\Git\bin\bash.exe`. Set
`FIRE_DRILL_BASH` to another bash path if yours lives elsewhere. Plain `bash` on Windows is WSL, which
cannot see your Windows Stellar CLI. Add the Rust target with `rustup target add wasm32v1-none`.

## Usage

Run one playbook offline and keep its report under a stable name:

```
npm run fire-drill -- run stolen-tokens --simulate --report-dir my-reports
```

Provision your own drill token on testnet, then run every playbook against it:

```
npm run fire-drill -- provision
npm run fire-drill -- run all
```

Point the drill at a team's own testnet Wizard deployment by writing a deployment file by hand (same
shape as `drill.deployment.json`, with your role addresses and the environment variable names that
hold their keys) and an env file holding those keys, kept out of git, then:

```
npm run fire-drill -- run all --deployment my-token.deployment.json --env my-token.env
```

Use it in CI: the command exits 0 only when every drill passes, so a broken role assignment or a slow
control fails the build.

Write your own playbook as typed TypeScript. Actor names are checked at compile time:

```ts
import { definePlaybook, units } from './src/core/playbook.js';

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
| `provision` | Generates role keys, runs the OZ RWA Wizard CLI 0.2.0, builds and deploys the token stack and a claim issuer on testnet, and writes the deployment file |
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
provision:  role keys → friendbot → Wizard config → rwa-wizard-cli generate → build.sh → deploy.sh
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

| Contract | Stellar testnet ID |
|---|---|
| Token (FDT) | [CAFOEDTVFD3VTTKQDKN3TGVJQ7IPKFBCQTLSYJAESJDMLVNF7HW3PYUO](https://stellar.expert/explorer/testnet/contract/CAFOEDTVFD3VTTKQDKN3TGVJQ7IPKFBCQTLSYJAESJDMLVNF7HW3PYUO) |
| Identity registry storage | [CATGM72CFMDIPWBBNURSCM334YKJ3GI4CIKDAWACULSOGTO6YEAPMZ3S](https://stellar.expert/explorer/testnet/contract/CATGM72CFMDIPWBBNURSCM334YKJ3GI4CIKDAWACULSOGTO6YEAPMZ3S) |
| Identity verifier | [CBDC3JXTH6EIDUSIOR3EX3AXAODDKIBE7VO45FJENIMIUBYRDSJ5VQVD](https://stellar.expert/explorer/testnet/contract/CBDC3JXTH6EIDUSIOR3EX3AXAODDKIBE7VO45FJENIMIUBYRDSJ5VQVD) |
| Claim topics and issuers | [CAEFZZB37AG25PALXOR5P4R5KUXPSAGRL5SNYLN2S52XTV5Y42RSQXTS](https://stellar.expert/explorer/testnet/contract/CAEFZZB37AG25PALXOR5P4R5KUXPSAGRL5SNYLN2S52XTV5Y42RSQXTS) |
| Compliance | [CAZE5VRGUDB4PLIPE4ZVCHCPP3VLTKEQ545VYAYWSSHIXHAE6Z3UV25Y](https://stellar.expert/explorer/testnet/contract/CAZE5VRGUDB4PLIPE4ZVCHCPP3VLTKEQ545VYAYWSSHIXHAE6Z3UV25Y) |
| Claim issuer | [CAHLTG36VZ4IXO5FCXIRCR53ALYOESTAQYA6PJUC2E3QQBGN35FRIHVT](https://stellar.expert/explorer/testnet/contract/CAHLTG36VZ4IXO5FCXIRCR53ALYOESTAQYA6PJUC2E3QQBGN35FRIHVT) |

## How to run

Setup:

1. Install Node.js 22.13 or later. For live testnet runs, also install the Stellar CLI (30.0.1 or later),
   Rust with `rustup target add wasm32v1-none`, and bash (Git Bash on Windows).
2. `npm install`

The one command that starts the demo:

```
npm run demo
```

That provisions a fresh drill token on Stellar testnet and runs all three drills. Offline alternative,
Node only: `npm run demo:sim`.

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

- Known limits: testnet only; incidents are staged by the drill; onboarding uses the Wizard's development identity contracts; the simulator does not validate claim signatures; one token per deployment file.
- Next: compliance-module scenarios (transfer limits, country restrictions), a GitHub Action that runs the drills on every contract change, and playbooks that read a team's runbook format.

## License

MIT (see `LICENSE`). The OZ RWA Wizard CLI (AGPL-3.0) is invoked through `npx` at a pinned version and
never vendored. The contracts it generates are MIT.
