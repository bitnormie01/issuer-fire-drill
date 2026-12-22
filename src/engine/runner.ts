import { Keypair } from '@stellar/stellar-sdk';
import { TxFailedError, type ChainPort, type TxReceipt } from '../core/chain-port.js';
import { contractErrorName } from '../core/errors.js';
import {
  CONTROL_ROLE,
  formatUnits,
  type Check,
  type Control,
  type IncidentAction,
  type Playbook,
  type ResponseStep,
  type SetupStep,
} from '../core/playbook.js';
import type {
  CheckResult,
  Contention,
  Detection,
  Duration,
  DrillResult,
  StepPhase,
  StepResult,
  TxRef,
} from '../core/result.js';
import { scToBigInt } from '../core/scval.js';
import type { Deployment, RoleName } from '../core/types.js';
import { describeCheck, evaluateCheck } from './checks.js';
import {
  controlInvocation,
  describeControl,
  incidentInvocation,
  readInvocation,
  setupInvocation,
  type ActorBook,
} from './invocations.js';
import { runScheduled } from './scheduler.js';
import { DetectionTimeoutError, waitForTransfer } from './watcher.js';

export interface LabeledReceipt {
  readonly label: string;
  readonly signer: string;
  readonly receipt: TxReceipt;
}

export interface Onboarder {
  onboard(actor: Keypair): Promise<readonly LabeledReceipt[]>;
}

export interface DrillContext {
  readonly chain: ChainPort;
  readonly deployment: Deployment;
  readonly signers: Readonly<Record<RoleName, Keypair>>;
  readonly onboarder: Onboarder;
  readonly pollIntervalMs: number;
  readonly detectTimeoutLedgers: number;
  // The issuer's alert policy: any transfer of at least this much is an incident.
  readonly alertThreshold: bigint;
  readonly log: (line: string) => void;
}

function errorText(error: unknown): string {
  if (error instanceof TxFailedError && error.errorCode !== null) {
    return contractErrorName(error.errorCode);
  }
  return error instanceof Error ? error.message : String(error);
}

function txRef(label: string, actor: string, receipt: TxReceipt): TxRef {
  return { label, actor, hash: receipt.hash, ledger: receipt.ledger, closedAt: receipt.closedAt };
}

function describeSetup(step: SetupStep<string>, symbol: string): string {
  return step.kind === 'mint'
    ? `mint ${formatUnits(step.amount)} ${symbol} to ${step.to}`
    : `approve ${step.spender} to spend ${formatUnits(step.amount)} ${symbol} of ${step.owner}`;
}

function describeIncident(action: IncidentAction<string>, symbol: string): string {
  return action.kind === 'transfer'
    ? `transfer ${formatUnits(action.amount)} ${symbol} ${action.from} → ${action.to}`
    : `transfer_from by ${action.spender}: ${formatUnits(action.amount)} ${symbol} ${action.from} → ${action.to}`;
}

function freeBalanceTarget(control: Control<string>): string | null {
  return control.kind === 'freezePartial' && control.amount === 'freeBalance' ? control.target : null;
}

// The watcher reads events through this port; stop() makes its next poll fail so an abandoned
// watcher (incident failed, drill finished) never keeps polling in the background.
function stoppable(chain: ChainPort): { readonly port: ChainPort; stop(): void } {
  let active = true;
  const port: ChainPort = {
    mode: chain.mode,
    latestLedger: () => chain.latestLedger(),
    fund: (address) => chain.fund(address),
    invoke: (signer, spec) => chain.invoke(signer, spec),
    simulate: (source, spec) => chain.simulate(source, spec),
    getEvents: (query) => (active ? chain.getEvents(query) : Promise.reject(new Error('watcher stopped'))),
    uploadWasm: (signer, wasm) => chain.uploadWasm(signer, wasm),
    deployContract: (signer, hash, args) => chain.deployContract(signer, hash, args),
  };
  return {
    port,
    stop: () => {
      active = false;
    },
  };
}

// A step that never ran. baseLedger 0 marks a phase that never started (incident failed or undetected).
function skippedStep(
  step: ResponseStep<string>,
  phase: StepPhase,
  signer: string,
  baseLedger: number,
  symbol: string,
): StepResult {
  return {
    id: step.id,
    phase,
    control: step.control.kind,
    description: describeControl(step.control, symbol),
    role: CONTROL_ROLE[step.control.kind],
    signer,
    within: step.within,
    baseLedger,
    status: 'skipped',
    landedLedger: null,
    ledgersFromBase: null,
    txHash: null,
    closedAt: null,
    error: null,
    pass: false,
  };
}

// incident → the last landed step of a phase; null when a step of the phase did not land.
function phaseDuration(phaseSteps: readonly StepResult[], incident: TxRef | null): Duration | null {
  if (incident === null || phaseSteps.length === 0) {
    return null;
  }
  let last: { ledger: number; closedAt: number } | null = null;
  for (const step of phaseSteps) {
    if (step.status !== 'landed' || step.landedLedger === null || step.closedAt === null) {
      return null;
    }
    if (last === null || step.landedLedger > last.ledger) {
      last = { ledger: step.landedLedger, closedAt: step.closedAt };
    }
  }
  if (last === null) {
    return null;
  }
  return { ledgers: last.ledger - incident.ledger, seconds: last.closedAt - incident.closedAt };
}

function contentionOf(steps: readonly StepResult[]): Contention[] {
  const found: Contention[] = [];
  for (const phase of ['contain', 'restore'] as const) {
    const bySigner = new Map<string, StepResult[]>();
    for (const step of steps) {
      if (step.phase === phase && step.status !== 'skipped') {
        const group = bySigner.get(step.signer) ?? [];
        group.push(step);
        bySigner.set(step.signer, group);
      }
    }
    for (const [signer, group] of bySigner) {
      const first = group[0];
      if (group.length < 2 || first === undefined) {
        continue;
      }
      const landedLedgers = group.flatMap((step) => (step.landedLedger === null ? [] : [step.landedLedger]));
      const firstLanded = landedLedgers[0];
      const lastLanded = landedLedgers[landedLedgers.length - 1];
      const extraLedgers =
        landedLedgers.length >= 2 && firstLanded !== undefined && lastLanded !== undefined ? lastLanded - firstLanded : 0;
      found.push({ signer, role: first.role, stepIds: group.map((step) => step.id), extraLedgers });
    }
  }
  return found;
}

function failureLines(steps: readonly StepResult[], checks: readonly CheckResult[]): string[] {
  const lines: string[] = [];
  for (const step of steps) {
    if (step.pass) {
      continue;
    }
    if (step.status === 'landed') {
      lines.push(
        `step "${step.id}" landed ${String(step.ledgersFromBase)} ledgers after ledger ${step.baseLedger}, limit ${step.within}`,
      );
    } else if (step.status === 'failed') {
      lines.push(`step "${step.id}" failed: ${step.error ?? 'unknown error'}`);
    } else {
      lines.push(`step "${step.id}" skipped: a step it depends on did not land`);
    }
  }
  for (const check of checks) {
    if (!check.pass) {
      lines.push(`${check.phase} check failed: ${check.description} (observed ${check.observed})`);
    }
  }
  return lines;
}

// Drill-level problems never throw: they become failures and a FAIL verdict.
export async function runDrill(ctx: DrillContext, playbook: Playbook<string>): Promise<DrillResult> {
  const startedAt = new Date().toISOString();
  const { chain, deployment, signers } = ctx;
  const tokenId = deployment.contracts.token;
  const irsId = deployment.contracts.identityRegistryStorage;
  const { symbol } = deployment.token;
  const log = (line: string): void => {
    ctx.log(`[${playbook.id}] ${line}`);
  };

  const keys = new Map<string, Keypair>();
  const actors: Record<string, string> = {};
  for (const actor of playbook.actors) {
    const keypair = Keypair.random();
    keys.set(actor.name, keypair);
    actors[actor.name] = keypair.publicKey();
  }
  const book: ActorBook = {
    address(name: string): string {
      const address = actors[name];
      if (address === undefined) {
        throw new Error(`unknown actor "${name}"`);
      }
      return address;
    },
  };
  const keyOf = (name: string): Keypair => {
    const keypair = keys.get(name);
    if (keypair === undefined) {
      throw new Error(`unknown actor "${name}"`);
    }
    return keypair;
  };
  const signerOf = (control: Control<string>): string => signers[CONTROL_ROLE[control.kind]].publicKey();

  const setupTxs: TxRef[] = [];
  const failures: string[] = [];
  const steps: StepResult[] = [];
  const checks: CheckResult[] = [];
  let incident: TxRef | null = null;
  let detection: Detection | null = null;
  // Filled from the alert: the addresses and amount the controls act on.
  const alerted = new Map<string, string>();
  let alertAmount: bigint | null = null;
  const responseBook: ActorBook = { address: (name) => alerted.get(name) ?? book.address(name) };

  const finish = (): DrillResult => {
    const verdict =
      incident !== null &&
      detection !== null &&
      failures.length === 0 &&
      steps.every((step) => step.pass) &&
      checks.every((check) => check.pass)
        ? 'PASS'
        : 'FAIL';
    log(`verdict ${verdict}`);
    return {
      playbookId: playbook.id,
      symbol,
      title: playbook.title,
      narrative: playbook.narrative,
      mode: chain.mode,
      startedAt,
      finishedAt: new Date().toISOString(),
      contracts: deployment.contracts,
      actors: { ...actors },
      setupTxs,
      incident,
      detection,
      steps,
      checks,
      timeToContain: phaseDuration(
        steps.filter((step) => step.phase === 'contain'),
        incident,
      ),
      timeToRestore: phaseDuration(
        steps.filter((step) => step.phase === 'restore'),
        incident,
      ),
      contention: contentionOf(steps),
      failures,
      verdict,
    };
  };
  const skipEverything = (): void => {
    for (const step of playbook.contain) {
      steps.push(skippedStep(step, 'contain', signerOf(step.control), 0, symbol));
    }
    for (const step of playbook.restore) {
      steps.push(skippedStep(step, 'restore', signerOf(step.control), 0, symbol));
    }
  };

  // 1. Actors: fresh keys, funded in parallel, onboarded in parallel.
  log(`funding ${keys.size} actors`);
  try {
    await Promise.all([...keys.values()].map((keypair) => chain.fund(keypair.publicKey())));
  } catch (error) {
    failures.push(`funding actors failed: ${errorText(error)}`);
    skipEverything();
    return finish();
  }
  const toOnboard = playbook.actors.filter((actor) => actor.onboard);
  log(`onboarding ${toOnboard.map((actor) => actor.name).join(', ')}`);
  const onboarded = await Promise.allSettled(toOnboard.map((actor) => ctx.onboarder.onboard(keyOf(actor.name))));
  for (const [index, actor] of toOnboard.entries()) {
    const outcome = onboarded[index];
    if (outcome === undefined) {
      continue;
    }
    if (outcome.status === 'rejected') {
      failures.push(`onboarding ${actor.name} failed: ${errorText(outcome.reason)}`);
      continue;
    }
    for (const receipt of outcome.value) {
      const actorLabel = receipt.signer === 'actor' ? actor.name : receipt.signer;
      setupTxs.push(txRef(`onboard ${actor.name}: ${receipt.label}`, actorLabel, receipt.receipt));
    }
  }
  if (failures.length > 0) {
    skipEverything();
    return finish();
  }

  // 2. Setup steps, in order.
  for (const [index, step] of playbook.setup.entries()) {
    const label = describeSetup(step, symbol);
    try {
      const latestLedger = await chain.latestLedger();
      const { spec, signerActor } = setupInvocation(step, {
        tokenId,
        minter: signers.minter.publicKey(),
        actors: book,
        latestLedger,
      });
      const receipt = await chain.invoke(signerActor === null ? signers.minter : keyOf(signerActor), spec);
      setupTxs.push(txRef(label, signerActor ?? 'minter', receipt));
      log(`setup: ${label} (ledger ${receipt.ledger})`);
    } catch (error) {
      failures.push(`setup step ${index + 1} (${label}) failed: ${errorText(error)}`);
      skipEverything();
      return finish();
    }
  }

  const watch = stoppable(chain);
  try {
    // 3. Arm the watcher before the incident. The no-op catch keeps an early detection failure from
    // becoming an unhandled rejection while the incident is still being submitted.
    const startLedger = await chain.latestLedger();
    // A safety fence, not a hint: the alert rule never acts on a wallet this drill did not create.
    const drillWallets = new Set(Object.values(actors));
    const detecting = waitForTransfer(watch.port, {
      tokenId,
      startLedger,
      pollIntervalMs: ctx.pollIntervalMs,
      timeoutLedgers: ctx.detectTimeoutLedgers,
      matches: (event) => drillWallets.has(event.from) && event.amount >= ctx.alertThreshold,
    });
    detecting.catch(() => undefined);
    log(`watching transfers from ledger ${startLedger}`);

    // 4. Incident, without awaiting detection.
    const { spec: incidentSpec, signerActor } = incidentInvocation(playbook.incident, { tokenId, actors: book });
    try {
      const receipt = await chain.invoke(keyOf(signerActor), incidentSpec);
      incident = txRef(describeIncident(playbook.incident, symbol), signerActor, receipt);
      log(`incident landed in ledger ${receipt.ledger}`);
    } catch (error) {
      failures.push(`incident tx failed: ${errorText(error)}`);
      skipEverything();
      return finish();
    }

    // 5. Detection.
    try {
      const found = await detecting;
      detection = {
        eventLedger: found.event.ledger,
        detectedAtLedger: found.detectedAtLedger,
        ledgersToDetect: found.detectedAtLedger - found.event.ledger,
        txHash: found.event.txHash,
        sender: found.event.from,
        recipient: found.event.to,
        amount: formatUnits(found.event.amount),
        threshold: formatUnits(ctx.alertThreshold),
      };
      alerted.set(playbook.trigger.sender, found.event.from);
      alerted.set(playbook.trigger.recipient, found.event.to);
      alertAmount = found.event.amount;
      log(`alert at ledger ${found.detectedAtLedger}: a transfer of ${detection.amount} ${symbol} met the threshold`);
    } catch (error) {
      failures.push(
        error instanceof DetectionTimeoutError
          ? `incident not detected within ${ctx.detectTimeoutLedgers} ledgers`
          : `detection failed: ${errorText(error)}`,
      );
      skipEverything();
      return finish();
    }
    watch.stop();

    const readFreeBalance = async (name: string): Promise<bigint> => {
      const address = responseBook.address(name);
      const [balance, frozen] = await Promise.all([
        chain.simulate(address, readInvocation('balance', { tokenId, address })),
        chain.simulate(address, readInvocation('frozenTokens', { tokenId, address })),
      ]);
      if (!balance.ok || balance.returnValue === null || !frozen.ok || frozen.returnValue === null) {
        throw new Error(`could not read the free balance of ${name}`);
      }
      return scToBigInt(balance.returnValue) - scToBigInt(frozen.returnValue);
    };

    const runPhase = async (
      phase: StepPhase,
      list: readonly ResponseStep<string>[],
      baseLedger: number,
    ): Promise<StepResult[]> => {
      const results = new Map<string, StepResult>();
      const scheduled = list.map((step) => {
        const role = CONTROL_ROLE[step.control.kind];
        return { id: step.id, signer: signers[role].publicKey(), after: step.after ?? [], step, role };
      });
      await runScheduled(scheduled, async (item) => {
        const { step, role, signer } = item;
        const common = {
          id: step.id,
          phase,
          control: step.control.kind,
          description: describeControl(step.control, symbol),
          role,
          signer,
          within: step.within,
          baseLedger,
        };
        try {
          const target = freeBalanceTarget(step.control);
          const freeBalance = target === null ? null : await readFreeBalance(target);
          const spec = controlInvocation(step.control, { tokenId, irsId, operator: signer, actors: responseBook, freeBalance, alertAmount });
          const receipt = await chain.invoke(signers[role], spec);
          const ledgersFromBase = receipt.ledger - baseLedger;
          const pass = ledgersFromBase <= step.within;
          results.set(step.id, {
            ...common,
            status: 'landed',
            landedLedger: receipt.ledger,
            ledgersFromBase,
            txHash: receipt.hash,
            closedAt: receipt.closedAt,
            error: null,
            pass,
            resubmittedAfter: receipt.resubmittedAfter,
          });
          if (receipt.resubmittedAfter !== undefined) {
            log(`${phase} ${step.id}: resubmitted after ${receipt.resubmittedAfter.reason}`);
          }
          log(`${phase} ${step.id}: landed in ledger ${receipt.ledger} (+${ledgersFromBase}, within ${step.within})`);
          return { ok: true };
        } catch (error) {
          const message = errorText(error);
          results.set(step.id, {
            ...common,
            status: 'failed',
            landedLedger: null,
            ledgersFromBase: null,
            txHash: error instanceof TxFailedError ? error.hash : null,
            closedAt: null,
            error: message,
            pass: false,
          });
          log(`${phase} ${step.id}: failed (${message})`);
          return { ok: false };
        }
      });
      return list.map((step) => results.get(step.id) ?? skippedStep(step, phase, signerOf(step.control), baseLedger, symbol));
    };

    const readerAddress = book.address(playbook.actors[0]?.name ?? '');
    const evaluate = async (check: Check<string>, phase: 'contained' | 'restored'): Promise<CheckResult> => {
      try {
        const result = await evaluateCheck(chain, check, { tokenId, actors: book, readerAddress, phase, symbol });
        log(`${phase} check ${result.pass ? 'PASS' : 'FAIL'}: ${result.description} (observed ${result.observed})`);
        return result;
      } catch (error) {
        return { phase, description: describeCheck(check, symbol), pass: false, observed: `error: ${errorText(error)}`, atLedger: 0 };
      }
    };

    // 6–7. Contain from the incident ledger, then the contained checks.
    steps.push(...(await runPhase('contain', playbook.contain, detection.eventLedger)));
    for (const check of playbook.containedChecks) {
      checks.push(await evaluate(check, 'contained'));
    }

    // 8. Restore from the ledger at which the restore phase starts, then the restored checks.
    if (playbook.restore.length > 0) {
      const restoreBase = await chain.latestLedger();
      steps.push(...(await runPhase('restore', playbook.restore, restoreBase)));
      for (const check of playbook.restoredChecks) {
        checks.push(await evaluate(check, 'restored'));
      }
    }
  } catch (error) {
    failures.push(`drill aborted: ${errorText(error)}`);
    return finish();
  } finally {
    watch.stop();
  }

  failures.push(...failureLines(steps, checks));
  return finish();
}
