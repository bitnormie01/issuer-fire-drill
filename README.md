# Issuer Fire Drill

Rehearse the incident controls of a Stellar RWA token before you need them. One command stages a theft on
testnet, lets a script detect it from the token's events, fires the freeze, clawback, recovery or pause
controls with their real role keys, and writes a one-page report: what landed, how fast, what is proven
contained, and what to fix.

**Sample drill reports (no install):** [all three controls pass](https://bitnormie01.github.io/issuer-fire-drill/) · [a second, hand-made token](https://bitnormie01.github.io/issuer-fire-drill/second-deployment.html) · [a failed drill](https://bitnormie01.github.io/issuer-fire-drill/failed-drill.html)

[![Watch the demo](demo/thumbnail.png)](demo/issuer-fire-drill.mp4)

**Demo video:** [demo/issuer-fire-drill.mp4](demo/issuer-fire-drill.mp4) (2:47, synthetic narration).
**Sample report:** [docs/index.html](docs/index.html) (download and open it, or build it with `npm run report`).

## Who it is for, and the problem

For a team that issues, or is about to issue, a token built with the
[OpenZeppelin RWA Wizard](https://openzeppelin.com/news/rwa-wizard-issue-regulated-real-world-assets-on-stellar).
The Wizard gives the token address and partial freezes, forced transfer, account recovery and pause. Having a
control is not the same as knowing that the right key can sign it, that it lands fast enough, and that the
attacker is then actually stopped. The drill answers those three questions, and re-answers them after every
contract, role or key change.

### Evidence of need, and its limits

- Trail of Bits' [Custodial Stablecoin Rekt Test](https://blog.trailofbits.com/2025/05/29/the-custodial-stablecoin-rekt-test/)
  says issuers should at minimum "regularly perform tabletop exercises" to test incident scenarios. It is
  written about custodial stablecoins, and a tabletop exercise is not the same as an on-chain drill.
- Stellar's [asset issuance page](https://developers.stellar.org/docs/tokens/asset-issuance-stack) tells issuers
  to "rehearse them on Testnet before Mainnet" (their flags and administration setup).

**Nobody is known to have asked for this tool, and no issuer has used it.** The sources above support the
practice of rehearsing; that a scripted harness is what issuers want is our argument, not a finding.

**What is new and what is not.** The controls are stock OpenZeppelin contracts and nothing new goes on-chain.
The new part is the rehearsal: scripted incidents against Wizard output, a ledger deadline per control, proof
that the attacker's next move is rejected, and findings such as one key queueing four controls.

## Check it quickly

| To check | Do this | Needs |
|---|---|---|
| It builds and runs | `npm ci`, then `npm run demo:sim` (all drills in memory, labelled SIMULATED) | Node.js 22.13+ |
| Tests | `npm test` and `npm run typecheck`; [CI](.github/workflows/ci.yml) runs them on Linux and Windows | Node.js 22.13+ |
| It ran on Stellar testnet | Reports with stellar.expert links: [stolen-tokens](reports/evidence/stolen-tokens.md), [lost-key](reports/evidence/lost-key.md), [emergency-halt](reports/evidence/emergency-halt.md) | a browser |
| It runs on a token it did not create | [reports/evidence/second-deployment](reports/evidence/second-deployment/) and [docs/second-deployment.html](docs/second-deployment.html) | a browser |
| It runs live for you | `npm run demo` provisions your own token on testnet and drills it | [How to run](#how-to-run) |

## Results

| Testnet run | stolen-tokens | lost-key | emergency-halt |
|---|---|---|---|
| Token made by `provision` ([report](docs/index.html)) | PASS, contained in 2 ledgers (10 s) | PASS, contained in 2 ledgers (10 s) | PASS, contained in 2 ledgers (10 s) |
| Token made by hand, shared operations key ([report](docs/second-deployment.html)) | PASS, contained in 4 ledgers (20 s) | PASS, contained in 2 ledgers (10 s) | PASS, contained in 2 ledgers (10 s) |

Reliability: `npm run demo` was run six times in a row on 2026-12-22 and passed 18 of 18 drills.

A drill that fails looks like this: with the Pauser role pointed at a key that does not hold it,
[`emergency-halt` fails](docs/failed-drill.html) with `Unauthorized`, the drained 900 tokens stay with the
exploiter, and the report says which role to grant.

Times are from the incident's ledger to the last containment control. A script responds, so no human approval
or signing delay is included: treat them as the floor, not what a team would achieve.

## How to run

Requirements:

| For | Needs |
|---|---|
| Offline drills, tests, report | Node.js 22.13 or later, npm 10 |
| Live testnet drills | also: Stellar CLI 30.0.1+, Rust with `wasm32v1-none`, bash (Git Bash on Windows), a native linker (Visual Studio C++ Build Tools, Xcode command line tools or `build-essential`) |

```
git clone https://github.com/bitnormie01/issuer-fire-drill.git
cd issuer-fire-drill
npm ci
npm run demo
```

`npm run demo` creates new Friendbot-funded keys in the git-ignored `.drill/`, generates and deploys a token
with the Wizard CLI, and runs all three drills. The first run compiles the contracts and takes several
minutes; later runs reuse the deployment. No environment variable is needed. The offline version is
`npm run demo:sim`.

On Windows the Wizard scripts run with `C:\Program Files\Git\bin\bash.exe`; set `FIRE_DRILL_BASH` if yours is
elsewhere. The live path has been run on Windows 11 only.

Every run writes Markdown, JSON and a visual `report.html` under `reports/runs/`. `npm run report` rebuilds
the committed sample page from `reports/evidence/`, and accepts `--from <dir> --out <file.html>`.

## Drill your own deployment

You need a testnet deployment made with the Wizard **with identity support**
(`--include-identity-support`), built and deployed with its own `scripts/build.sh` and `scripts/deploy.sh`,
and the secret keys of its roles. Put them in a git-ignored env file (one key may hold several roles):

```
FIRE_DRILL_ADMIN_SECRET=S...
FIRE_DRILL_MANAGER_SECRET=S...
FIRE_DRILL_MINTER_SECRET=S...
FIRE_DRILL_FREEZER_SECRET=S...
FIRE_DRILL_PARTIAL_FREEZER_SECRET=S...
FIRE_DRILL_FORCED_TRANSFER_SECRET=S...
FIRE_DRILL_RECOVERY_SECRET=S...
FIRE_DRILL_PAUSER_SECRET=S...
```

```
npm run fire-drill -- attach --project path/to/your/wizard-project --env my.env --deployment my.deployment.json
npm run fire-drill -- run all --deployment my.deployment.json --env my.env
```

`attach` changes your token: it uploads an example claim issuer, adds it to your trusted issuers and generates
its signing key into your env file. That is what lets the drill onboard its own test wallets. **Use a
rehearsal copy, not a token real people hold.** A drill mints, moves, freezes and pauses.

We ran this path on a second testnet deployment that `provision` did not create ("Harbor Note", with one
operations key holding minter, freezer, partial-freezer, forced-transfer and recovery). All drills passed,
and the report showed what that key layout costs: controls queue behind each other, and in `lost-key` the last
one landed on its limit. We made that deployment ourselves. It has not been tried on a third party's token.

**What stops it elsewhere:** a token without the Wizard's development identity contracts, real KYC claim
issuers that you cannot add a test issuer beside, compliance modules that reject the drill's wallets (untested),
multisig or hardware-wallet role keys (the drill needs the secret in an env var), and token decimals other
than 7. Mainnet is refused.

## The drills

| Playbook | Staged incident | What the drill proves |
|---|---|---|
| `stolen-tokens` | A holder signed a malicious approval; 600 tokens are pulled to a mule | Mule frozen, victim's rest locked, tokens forced back, next pull rejected |
| `lost-key` | A holder's key leaks; 300 tokens move out | Both wallets frozen; identity and balance recovered to a new wallet; tokens returned |
| `emergency-halt` | A compromised integration drains 900 tokens | Token paused; tokens seized while paused; nobody can transfer; token resumes |

| Control | Wizard role that signs | Contract call |
|---|---|---|
| Address freeze / unfreeze | Freezer | `set_address_frozen` |
| Partial freeze | Partial-Freezer | `freeze_partial_tokens` |
| Forced transfer | Forced-Transfer | `forced_transfer` |
| Balance recovery | Recovery | `recover_balance` |
| Identity recovery | Manager | `recover_identity` |
| Pause / unpause | Pauser | `pause` / `unpause` |

**Detection.** The responder is not told the victim, the mule or the amount. It alerts on any transfer of at
least 200 tokens (`--alert-above`) and aims the controls at the sender, recipient and amount in that event.
What it is told: the set of wallets this drill created, so that it can never act on anyone else's.

**What is staged.** The theft is sent by an attacker the drill controls; a size threshold is not fraud
detection; wallets are onboarded with the Wizard's development identity contracts and a claim issuer the
drill controls, not KYC; `--simulate` runs an in-memory model that does not verify claim signatures.

## Write a playbook

Add a typed file under `src/playbooks/` and list it in `src/playbooks/index.ts`. Actor names are checked at
compile time.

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
  setup: [{ kind: 'mint', to: 'holder', amount: units(500) }],
  incident: { kind: 'transfer', from: 'holder', to: 'mule', amount: units(300) },
  trigger: { kind: 'largeTransfer', sender: 'holder', recipient: 'mule' },
  contain: [{ id: 'freeze-mule', control: { kind: 'freeze', target: 'mule' }, within: 3 }],
  containedChecks: [{ kind: 'frozen', actor: 'mule', expected: true }],
  restore: [],
  restoredChecks: [],
});
```

## Commands

`npm run fire-drill -- <command>`. Exit codes: `0` all drills passed, `1` a drill failed, `2` usage,
configuration or environment error, so it can gate a CI job.

| Command | What it does |
|---|---|
| `list` | Lists the playbooks |
| `run <id\|all>` | Runs drills. `--simulate`, `--deployment`, `--env`, `--report-dir`, `--poll-ms`, `--alert-above` |
| `report` | Builds the visual page from result JSON. `--from`, `--out` |
| `provision` | New keys, Wizard generate, build, deploy and claim issuer on testnet |
| `attach` | Prepares a deployment made elsewhere. `--project`, `--env`, `--deployment` |
| `demo` | `provision` if needed, then `run all`; `--simulate` for offline |

## How it works

```
run:  fresh wallets, funded and onboarded  ->  mint / approve  ->  watch transfer events
      ->  attacker sends the theft  ->  alert  ->  controls fire, one queue per signing key
      ->  checks: state reads and simulated transfers  ->  restore phase  ->  reports
```

- Stellar accepts one pending transaction per account, so controls signed by one key run in turn; different
  keys run in parallel.
- Controls that run in parallel change state under each other. A resource fee quoted at simulation can then be
  too small: a claw-back once failed on testnet this way (rent on an entry a parallel freeze had just created).
  The drill now declares up to double the quoted resource fee (the unused part is refunded) and, if a
  resource limit still fails, simulates again, resubmits once and says so in the report.
- The same engine runs on `RpcChain` (testnet RPC) or `SimChain` (in-memory model of the OZ token).

Source: `src/engine` (scheduling, detection, checks), `src/chain` (RPC), `src/playbooks`, `src/report`,
`src/provision`, `src/sim`.

## Contracts

The Wizard stack comes from [RWA Wizard CLI 0.2.0](https://www.npmjs.com/package/@openzeppelin/rwa-wizard-cli/v/0.2.0),
with controls from [OpenZeppelin Stellar Contracts `4114bb8e`](https://github.com/OpenZeppelin/stellar-contracts/tree/4114bb8e2d7f090bdd9f45731e0607071d5ecea2).
Behind the committed reports:

| Contract | Stellar testnet ID |
|---|---|
| Token (FDT) | [CA7MOKWB5UQNCOJ7FI46A64CRFWWPH4VQMOWU2O4DTTIVQCB77OJOAD3](https://stellar.expert/explorer/testnet/contract/CA7MOKWB5UQNCOJ7FI46A64CRFWWPH4VQMOWU2O4DTTIVQCB77OJOAD3) |
| Identity registry storage | [CBRGJCCDMAKOXWAN6Z4WMBQR3JLETYJNGGVMLP2JES4QPQ2HL2DCGAWT](https://stellar.expert/explorer/testnet/contract/CBRGJCCDMAKOXWAN6Z4WMBQR3JLETYJNGGVMLP2JES4QPQ2HL2DCGAWT) |
| Identity verifier | [CCK2GNYTBSVEPPBJINBUB4UZEUOA7PVFTCBRDWMFH6FPSPSH7RWUXPC5](https://stellar.expert/explorer/testnet/contract/CCK2GNYTBSVEPPBJINBUB4UZEUOA7PVFTCBRDWMFH6FPSPSH7RWUXPC5) |
| Claim topics and issuers | [CD7E444OLLQPOLVBBBRY5OUUNQ6II3QM4P33OZPMBJFGY75C7BBJAN6M](https://stellar.expert/explorer/testnet/contract/CD7E444OLLQPOLVBBBRY5OUUNQ6II3QM4P33OZPMBJFGY75C7BBJAN6M) |
| Compliance | [CCKKWFJCJ6KR55SV2UMGYSZ7IPCQRCEU6R7RIF3H3O4K4VFNQ5377JKU](https://stellar.expert/explorer/testnet/contract/CCKKWFJCJ6KR55SV2UMGYSZ7IPCQRCEU6R7RIF3H3O4K4VFNQ5377JKU) |
| Claim issuer | [CANQFZYACXYD4WJ4WRJDFJKYSWQIK6Z3AB23DBDZN7MWAR3UKO34C2BN](https://stellar.expert/explorer/testnet/contract/CANQFZYACXYD4WJ4WRJDFJKYSWQIK6Z3AB23DBDZN7MWAR3UKO34C2BN) |

Second deployment token (HBN): [CAMXEN7RELWHU3NK7BURJNSTLFMZY2A6SOM6VVAZ7UHOFYKV7GM4ROG2](https://stellar.expert/explorer/testnet/contract/CAMXEN7RELWHU3NK7BURJNSTLFMZY2A6SOM6VVAZ7UHOFYKV7GM4ROG2).

Instances and code were TTL-extended on 2026-12-22 by 1,500,000 ledgers (roughly 85 days). A testnet reset erases
everything; `npm run demo` recreates it.

## Built at Stellar Hacks: Full Orbit

Built during the event window (first commit 2026-12-17) by bitnormie01, with AI assistance: Claude Code and
OpenAI Codex wrote most of the code; the git history shows which commit came from which. The project followed
a build-system workflow kit (MIT) that is not part of the product.

## License

MIT (see `LICENSE`). The RWA Wizard CLI (AGPL-3.0) is run through `npx` at a pinned version and never
vendored; the contracts it generates are MIT.
