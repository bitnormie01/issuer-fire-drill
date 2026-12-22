import type { Keypair } from '@stellar/stellar-sdk';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { definePlaybook, units, type Playbook } from '../../src/core/playbook.js';
import type { StepResult } from '../../src/core/result.js';
import { addressVal, bytesVal, countryProfilesVal, stringVal, u32Val } from '../../src/core/scval.js';
import { runDrill, type DrillContext, type LabeledReceipt, type Onboarder } from '../../src/engine/runner.js';
import { createSimEnvironment, type SimEnvironment } from '../../src/sim/sim-chain.js';

// Deploys the actor's identity, adds a dummy topic-1 claim (the simulator records claims without
// checking signatures) and registers the identity with the manager key.
class TestOnboarder implements Onboarder {
  constructor(private readonly env: SimEnvironment) {}

  async onboard(actor: Keypair): Promise<readonly LabeledReceipt[]> {
    const { chain, deployment, signers } = this.env;
    const address = actor.publicKey();
    const deployed = await chain.deployContract(actor, deployment.onboarding.identityWasmHash, [addressVal(address)]);
    const claim = await chain.invoke(actor, {
      contractId: deployed.contractId,
      method: 'add_claim',
      args: [
        u32Val(1),
        u32Val(101),
        addressVal(deployment.contracts.claimIssuer),
        bytesVal(new Uint8Array(96)),
        bytesVal(new Uint8Array(16)),
        stringVal('fire-drill://kyc'),
      ],
    });
    const manager = signers.manager;
    const registered = await chain.invoke(manager, {
      contractId: deployment.contracts.identityRegistryStorage,
      method: 'add_identity_country_data',
      args: [addressVal(address), addressVal(deployed.contractId), countryProfilesVal(756), addressVal(manager.publicKey())],
    });
    return [
      { label: 'deploy identity contract', signer: 'actor', receipt: deployed.receipt },
      { label: 'add claim (topic 1)', signer: 'actor', receipt: claim },
      { label: 'register identity', signer: 'manager', receipt: registered },
    ];
  }
}

const drill = definePlaybook({
  id: 'runner-drill',
  title: 'Runner drill',
  narrative: 'A holder sends 40 tokens to a mule; the issuer freezes the mule, locks the holder and claws the tokens back.',
  actors: [
    { name: 'holder', label: 'Token holder', onboard: true },
    { name: 'mule', label: 'Mule wallet', onboard: true },
  ],
  setup: [{ kind: 'mint', to: 'holder', amount: units(100) }],
  incident: { kind: 'transfer', from: 'holder', to: 'mule', amount: units(40) },
  trigger: { kind: 'largeTransfer', sender: 'holder', recipient: 'mule' },
  contain: [
    { id: 'freeze-mule', control: { kind: 'freeze', target: 'mule' }, within: 3 },
    { id: 'lock-holder', control: { kind: 'freezePartial', target: 'holder', amount: 'freeBalance' }, within: 3 },
    { id: 'claw-back', control: { kind: 'forcedTransfer', from: 'mule', to: 'holder', amount: units(40) }, within: 3 },
    {
      id: 'lock-returned',
      control: { kind: 'freezePartial', target: 'holder', amount: units(40) },
      within: 5,
      after: ['claw-back', 'lock-holder'],
    },
  ],
  containedChecks: [
    { kind: 'frozen', actor: 'mule', expected: true },
    { kind: 'balance', actor: 'mule', expected: 0n },
    { kind: 'balance', actor: 'holder', expected: units(100) },
    { kind: 'frozenTokens', actor: 'holder', expected: units(100) },
    { kind: 'transferRejected', from: 'mule', to: 'holder', amount: units(1), error: 'AddressFrozen' },
  ],
  restore: [{ id: 'unfreeze-mule', control: { kind: 'unfreeze', target: 'mule' }, within: 3 }],
  restoredChecks: [
    { kind: 'frozen', actor: 'mule', expected: false },
    { kind: 'paused', expected: false },
  ],
});

let env: SimEnvironment;
let lines: string[];

function context(overrides: Partial<DrillContext> = {}): DrillContext {
  return {
    chain: env.chain,
    deployment: env.deployment,
    signers: env.signers,
    onboarder: new TestOnboarder(env),
    pollIntervalMs: 5,
    detectTimeoutLedgers: 20,
    alertThreshold: units(10),
    log: (line: string) => {
      lines.push(line);
    },
    ...overrides,
  };
}

function stepById(steps: readonly StepResult[], id: string): StepResult {
  const found = steps.find((step) => step.id === id);
  if (found === undefined) {
    throw new Error(`no step ${id}`);
  }
  return found;
}

function landed(step: StepResult): number {
  if (step.landedLedger === null) {
    throw new Error(`step ${step.id} did not land`);
  }
  return step.landedLedger;
}

beforeEach(async () => {
  lines = [];
  env = await createSimEnvironment({ ledgerMs: 50 });
});

afterEach(() => {
  env.chain.close();
});

describe('runDrill on the simulated chain', () => {
  it('passes a drill whose controls land in time and whose checks hold', async () => {
    const result = await runDrill(context(), drill);
    expect(result.failures).toEqual([]);
    expect(result.verdict).toBe('PASS');
    expect(result.mode).toBe('simulated');
    expect(result.playbookId).toBe('runner-drill');
    expect(result.contracts).toEqual(env.deployment.contracts);
    expect(Object.keys(result.actors)).toEqual(['holder', 'mule']);

    expect(result.setupTxs.map((tx) => `${tx.actor}: ${tx.label}`)).toEqual([
      'holder: onboard holder: deploy identity contract',
      'holder: onboard holder: add claim (topic 1)',
      'manager: onboard holder: register identity',
      'mule: onboard mule: deploy identity contract',
      'mule: onboard mule: add claim (topic 1)',
      'manager: onboard mule: register identity',
      'minter: mint 100.0000000 FDT to holder',
    ]);

    const incident = result.incident;
    const detection = result.detection;
    if (incident === null || detection === null) {
      throw new Error('incident and detection expected');
    }
    expect(incident.actor).toBe('holder');
    expect(incident.label).toBe('transfer 40.0000000 FDT holder → mule');
    expect(detection.eventLedger).toBe(incident.ledger);
    expect(detection.txHash).toBe(incident.hash);
    expect(detection.ledgersToDetect).toBe(detection.detectedAtLedger - detection.eventLedger);
    expect(detection.ledgersToDetect).toBeGreaterThanOrEqual(0);

    expect(result.steps.map((step) => [step.id, step.phase, step.status, step.pass])).toEqual([
      ['freeze-mule', 'contain', 'landed', true],
      ['lock-holder', 'contain', 'landed', true],
      ['claw-back', 'contain', 'landed', true],
      ['lock-returned', 'contain', 'landed', true],
      ['unfreeze-mule', 'restore', 'landed', true],
    ]);
    const contain = result.steps.filter((step) => step.phase === 'contain');
    for (const step of contain) {
      expect(step.baseLedger).toBe(detection.eventLedger);
      expect(step.ledgersFromBase).toBe(landed(step) - step.baseLedger);
      expect(step.closedAt).toBe(1_800_000_000 + landed(step) * 5);
    }
    const freezeMule = stepById(result.steps, 'freeze-mule');
    expect(freezeMule.role).toBe('freezer');
    expect(freezeMule.signer).toBe(env.signers.freezer.publicKey());
    expect(freezeMule.description).toBe('freeze mule');
    const lockReturned = stepById(result.steps, 'lock-returned');
    expect(landed(lockReturned)).toBeGreaterThan(landed(stepById(result.steps, 'claw-back')));
    expect(landed(lockReturned)).toBeGreaterThan(landed(stepById(result.steps, 'lock-holder')));
    const unfreeze = stepById(result.steps, 'unfreeze-mule');
    expect(unfreeze.baseLedger).toBeGreaterThanOrEqual(Math.max(...contain.map(landed)));

    expect(result.checks).toHaveLength(7);
    expect(result.checks.every((check) => check.pass)).toBe(true);
    expect(result.checks.map((check) => check.phase)).toEqual([
      'contained',
      'contained',
      'contained',
      'contained',
      'contained',
      'restored',
      'restored',
    ]);

    expect(result.contention).toEqual([
      {
        signer: env.signers.partialFreezer.publicKey(),
        role: 'partialFreezer',
        stepIds: ['lock-holder', 'lock-returned'],
        extraLedgers: landed(lockReturned) - landed(stepById(result.steps, 'lock-holder')),
      },
    ]);

    const lastContain = Math.max(...contain.map(landed));
    expect(result.timeToContain).toEqual({ ledgers: lastContain - incident.ledger, seconds: (lastContain - incident.ledger) * 5 });
    expect(result.timeToRestore).toEqual({
      ledgers: landed(unfreeze) - incident.ledger,
      seconds: (landed(unfreeze) - incident.ledger) * 5,
    });
    expect(lines.some((line) => line.startsWith('[runner-drill] '))).toBe(true);
  });

  it('fails when a containment check does not hold', async () => {
    const wrongBalance: Playbook<string> = {
      ...drill,
      containedChecks: [...drill.containedChecks, { kind: 'balance', actor: 'mule', expected: units(1) }],
    };
    const result = await runDrill(context(), wrongBalance);
    expect(result.verdict).toBe('FAIL');
    expect(result.steps.every((step) => step.pass)).toBe(true);
    expect(result.failures).toEqual([
      'contained check failed: balance of mule is 1.0000000 FDT (observed 0.0000000 FDT)',
    ]);
  });

  it('fails a step that lands later than its ledger bound', async () => {
    const tooTight: Playbook<string> = {
      ...drill,
      contain: drill.contain.map((step) => (step.id === 'lock-returned' ? { ...step, within: 1 } : step)),
    };
    const result = await runDrill(context(), tooTight);
    expect(result.verdict).toBe('FAIL');
    const late = stepById(result.steps, 'lock-returned');
    expect(late.status).toBe('landed');
    expect(late.pass).toBe(false);
    expect(result.failures).toEqual([
      `step "lock-returned" landed ${String(late.ledgersFromBase)} ledgers after ledger ${late.baseLedger}, limit 1`,
    ]);
  });

  it('records a failed control and skips the steps that depend on it', async () => {
    const overdraw: Playbook<string> = {
      ...drill,
      contain: drill.contain.map((step) =>
        step.id === 'claw-back'
          ? { ...step, control: { kind: 'forcedTransfer', from: 'mule', to: 'holder', amount: units(50) } }
          : step,
      ),
    };
    const result = await runDrill(context(), overdraw);
    expect(result.verdict).toBe('FAIL');
    const clawBack = stepById(result.steps, 'claw-back');
    expect(clawBack.status).toBe('failed');
    expect(clawBack.error).toBe('InsufficientBalance');
    expect(stepById(result.steps, 'lock-returned').status).toBe('skipped');
    expect(result.timeToContain).toBeNull();
    expect(result.failures).toContain('step "claw-back" failed: InsufficientBalance');
    expect(result.failures).toContain('step "lock-returned" skipped: a step it depends on did not land');
  });

  it('fails without containment when the incident is not detected', async () => {
    // The incident moves 40 tokens, below this alert threshold.
    const result = await runDrill(context({ detectTimeoutLedgers: 3, alertThreshold: units(50) }), drill);
    expect(result.verdict).toBe('FAIL');
    expect(result.incident).not.toBeNull();
    expect(result.detection).toBeNull();
    expect(result.failures).toEqual(['incident not detected within 3 ledgers']);
    expect(result.steps.map((step) => step.status)).toEqual(['skipped', 'skipped', 'skipped', 'skipped', 'skipped']);
    expect(result.checks).toEqual([]);
    expect(result.timeToContain).toBeNull();
  });

  it('takes the targets and amount of the controls from the alerted transfer, not from the playbook', async () => {
    // The binding is deliberately swapped: the alert's sender is bound to the playbook's mule and vice versa,
    // so the controls must act on the opposite wallets while the checks still read the true ones.
    const swapped: Playbook<string> = { ...drill, trigger: { kind: 'largeTransfer', sender: 'mule', recipient: 'holder' } };
    const result = await runDrill(context(), swapped);
    expect(result.detection).toMatchObject({
      sender: result.actors.holder,
      recipient: result.actors.mule,
      amount: '40.0000000',
      threshold: '10.0000000',
    });
    expect(result.checks.find((check) => check.description === 'mule is frozen')?.pass).toBe(false);
    expect(result.verdict).toBe('FAIL');
  });

  it('fails when the incident transaction itself fails', async () => {
    const impossible: Playbook<string> = {
      ...drill,
      incident: { kind: 'transfer', from: 'holder', to: 'mule', amount: units(500) },
    };
    const result = await runDrill(context(), impossible);
    expect(result.verdict).toBe('FAIL');
    expect(result.incident).toBeNull();
    expect(result.detection).toBeNull();
    expect(result.failures).toEqual(['incident tx failed: InsufficientFreeTokens']);
    expect(result.steps.every((step) => step.status === 'skipped')).toBe(true);
  });
});
