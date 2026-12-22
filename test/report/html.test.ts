import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { units } from '../../src/core/playbook.js';
import type { DrillResult, StepResult } from '../../src/core/result.js';
import { runDrill } from '../../src/engine/runner.js';
import { WizardDevClaimsOnboarder } from '../../src/identity/onboarder.js';
import { stolenTokens } from '../../src/playbooks/stolen-tokens.js';
import { findings } from '../../src/report/advice.js';
import { renderHtml } from '../../src/report/html.js';
import { readResults, resultToJson } from '../../src/report/write.js';
import { createSimEnvironment, type SimEnvironment } from '../../src/sim/sim-chain.js';

let env: SimEnvironment;
let result: DrillResult;

beforeAll(async () => {
  env = await createSimEnvironment({ ledgerMs: 50 });
  result = await runDrill(
    {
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
    },
    stolenTokens,
  );
}, 30_000);

afterAll(() => env.chain.close());

function withStep(id: string, change: Partial<StepResult>): DrillResult {
  return { ...result, steps: result.steps.map((step) => (step.id === id ? { ...step, ...change } : step)) };
}

describe('visual report', () => {
  it('renders a self-contained page with a timeline and no links for a simulated run', () => {
    const html = renderHtml([result]);
    expect(html).toContain('<svg');
    expect(html).toContain('claw-back');
    expect(html).toContain('SIMULATED');
    expect(html).not.toContain('<script');
    expect(html).not.toContain('stellar.expert/explorer');
  });

  it('links every transaction of a testnet result and escapes text', () => {
    const html = renderHtml([{ ...result, mode: 'testnet', narrative: '<img src=x>' }]);
    for (const step of result.steps) {
      expect(html).toContain(`https://stellar.expert/explorer/testnet/tx/${step.txHash ?? 'missing'}`);
    }
    expect(html).toContain('&lt;img src=x&gt;');
    expect(html).not.toContain('<img');
  });

  it('turns a missing role, a late control and a resubmission into things to fix or watch', () => {
    const denied = withStep('freeze-mule', { status: 'failed', error: 'Unauthorized', pass: false });
    expect(findings(denied).find((finding) => finding.title === '"freeze-mule" did not execute')?.detail).toContain(
      'does not hold the role',
    );
    const late = withStep('claw-back', { pass: false, ledgersFromBase: 9 });
    expect(findings(late).map((finding) => finding.title)).toContain('"claw-back" was too slow');
    const resent = withStep('claw-back', { resubmittedAfter: { hash: 'ab', reason: 'fee ran out' } });
    expect(findings(resent).map((finding) => finding.level)).toContain('watch');
    expect(renderHtml([denied])).toContain('items to fix');
  });

  it('reports one key holding two roles', () => {
    const signer = result.steps[0]?.signer ?? '';
    const shared = withStep('claw-back', { signer });
    expect(findings(shared).some((finding) => finding.title.startsWith('One key signs as'))).toBe(true);
  });

  it('reads results back from the JSON a run writes, ignoring other JSON', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'drill-'));
    try {
      writeFileSync(path.join(dir, 'a.json'), resultToJson(result));
      writeFileSync(path.join(dir, 'b.json'), '{"other":true}');
      expect(readResults(dir).map((read) => read.playbookId)).toEqual(['stolen-tokens']);
      rmSync(path.join(dir, 'a.json'));
      expect(() => readResults(dir)).toThrow('no drill results');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
