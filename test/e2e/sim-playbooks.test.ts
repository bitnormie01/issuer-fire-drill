import { units } from '../../src/core/playbook.js';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { runDrill, type DrillContext } from '../../src/engine/runner.js';
import { WizardDevClaimsOnboarder } from '../../src/identity/onboarder.js';
import { getPlaybook, PLAYBOOKS } from '../../src/playbooks/index.js';
import { createSimEnvironment, type SimEnvironment } from '../../src/sim/sim-chain.js';

type DrillResult = Awaited<ReturnType<typeof runDrill>>;
type Playbook = ReturnType<typeof getPlaybook>;

const E2E = { timeout: 120_000 };
const ONE_TOKEN = 10_000_000n;

let env: SimEnvironment;

// The real onboarder: every onboarded actor deploys an identity, adds a Wizard-format signed claim, and is
// registered in the IRS by the manager, exactly as on testnet.
function context(): DrillContext {
  return {
    chain: env.chain,
    deployment: env.deployment,
    signers: env.signers,
    onboarder: new WizardDevClaimsOnboarder({
      chain: env.chain,
      deployment: env.deployment,
      manager: env.signers.manager,
      claimSigningSecretHex: env.claimSigningSecretHex,
      now: () => new Date(),
    }),
    pollIntervalMs: 5,
    detectTimeoutLedgers: 20,
    alertThreshold: units(200),
    log: () => undefined,
  };
}

function expectCleanPass(result: DrillResult, playbook: Playbook): void {
  expect(result.failures).toEqual([]);
  expect(result.verdict).toBe('PASS');
  expect(result.mode).toBe('simulated');
  expect(result.playbookId).toBe(playbook.id);
  expect(result.contracts).toEqual(env.deployment.contracts);
  expect(Object.keys(result.actors)).toEqual(playbook.actors.map((actor) => actor.name));
  expect(
    result.setupTxs.map((tx) => tx.label).filter((label) => label.startsWith('onboard ')),
  ).toEqual(
    playbook.actors
      .filter((actor) => actor.onboard)
      .flatMap((actor) => [
        `onboard ${actor.name}: deploy identity contract`,
        `onboard ${actor.name}: add claim (topic 1)`,
        `onboard ${actor.name}: register identity`,
      ]),
  );
  const incident = result.incident;
  const detection = result.detection;
  if (incident === null || detection === null) {
    throw new Error(`${playbook.id}: the incident must land and be detected`);
  }
  expect(detection.eventLedger).toBe(incident.ledger);
  expect(detection.txHash).toBe(incident.hash);
  expect(result.steps.map((step) => step.id)).toEqual([...playbook.contain, ...playbook.restore].map((step) => step.id));
  for (const step of result.steps) {
    expect([step.id, step.status, step.pass]).toEqual([step.id, 'landed', true]);
  }
  expect(result.checks).toHaveLength(playbook.containedChecks.length + playbook.restoredChecks.length);
  for (const check of result.checks) {
    expect([check.description, check.pass]).toEqual([check.description, true]);
  }
  expect(result.timeToContain).not.toBeNull();
  if (playbook.restore.length > 0) {
    expect(result.timeToRestore).not.toBeNull();
  } else {
    expect(result.timeToRestore).toBeNull();
  }
}

beforeEach(async () => {
  env = await createSimEnvironment({ ledgerMs: 100 });
});

afterEach(() => {
  env.chain.close();
});

describe('offline end-to-end drills on the simulated chain', () => {
  it('stolen-tokens passes: mule frozen, victim locked, 600 tokens clawed back and locked', E2E, async () => {
    const playbook = getPlaybook('stolen-tokens');
    const result = await runDrill(context(), playbook);
    expectCleanPass(result, playbook);
    expect(result.setupTxs.some((tx) => tx.label.startsWith('onboard attacker'))).toBe(false);
    // Both partial freezes use the Partial-Freezer key, so they serialize (expected, not a failure).
    expect(result.contention).toContainEqual(
      expect.objectContaining({
        signer: env.signers.partialFreezer.publicKey(),
        role: 'partialFreezer',
        stepIds: ['lock-victim-rest', 'lock-returned'],
      }),
    );
  });

  it('lost-key passes and reports the Freezer key contention', E2E, async () => {
    const playbook = getPlaybook('lost-key');
    const result = await runDrill(context(), playbook);
    expectCleanPass(result, playbook);
    const freezer = result.contention.find((entry) => entry.role === 'freezer');
    if (freezer === undefined) {
      throw new Error('lost-key must report a freezer contention');
    }
    expect(freezer.signer).toBe(env.signers.freezer.publicKey());
    expect(freezer.stepIds).toEqual(['freeze-holder', 'freeze-mule']);
    expect(freezer.extraLedgers).toBeGreaterThanOrEqual(1);
  });

  it('emergency-halt passes: paused, seized while paused, resumed', E2E, async () => {
    const playbook = getPlaybook('emergency-halt');
    const result = await runDrill(context(), playbook);
    expectCleanPass(result, playbook);
    const halt = result.steps.find((step) => step.id === 'halt');
    const seize = result.steps.find((step) => step.id === 'seize');
    if (halt?.landedLedger == null || seize?.landedLedger == null) {
      throw new Error('halt and seize must land');
    }
    expect(seize.landedLedger).toBeGreaterThan(halt.landedLedger);
  });

  it('runs the whole registry back to back on one chain, as `run all --simulate` does', E2E, async () => {
    const verdicts: string[] = [];
    for (const playbook of PLAYBOOKS) {
      const result = await runDrill(context(), playbook);
      verdicts.push(`${result.verdict} ${playbook.id}`);
    }
    expect(verdicts).toEqual(['PASS stolen-tokens', 'PASS lost-key', 'PASS emergency-halt']);
  });

  it('fails a copy of stolen-tokens whose lock-returned bound cannot be met (within 1)', E2E, async () => {
    const stolenTokens = getPlaybook('stolen-tokens');
    const tooTight: Playbook = {
      ...stolenTokens,
      contain: stolenTokens.contain.map((step) => (step.id === 'lock-returned' ? { ...step, within: 1 } : step)),
    };
    const result = await runDrill(context(), tooTight);
    expect(result.verdict).toBe('FAIL');
    expect(result.failures).toHaveLength(1);
    expect(result.failures[0]).toMatch(/^step "lock-returned" landed \d+ ledgers after ledger \d+, limit 1$/);
    const late = result.steps.find((step) => step.id === 'lock-returned');
    expect(late?.status).toBe('landed');
    expect(late?.pass).toBe(false);
    expect(result.checks.every((check) => check.pass)).toBe(true);
  });

  it('fails a copy of stolen-tokens that expects the wrong victim balance', E2E, async () => {
    const stolenTokens = getPlaybook('stolen-tokens');
    const wrongBalance: Playbook = {
      ...stolenTokens,
      containedChecks: stolenTokens.containedChecks.map((check) =>
        check.kind === 'balance' && check.actor === 'victim' ? { ...check, expected: check.expected - ONE_TOKEN } : check,
      ),
    };
    const result = await runDrill(context(), wrongBalance);
    expect(result.verdict).toBe('FAIL');
    expect(result.steps.every((step) => step.pass)).toBe(true);
    expect(result.failures).toEqual([
      'contained check failed: balance of victim is 999.0000000 FDT (observed 1000.0000000 FDT)',
    ]);
  });
});
