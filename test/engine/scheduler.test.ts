import { describe, expect, it } from 'vitest';
import { runScheduled, type ScheduledStep, type StepRunOutcome } from '../../src/engine/scheduler.js';

interface Gate {
  readonly promise: Promise<StepRunOutcome>;
  resolve(outcome: StepRunOutcome): void;
  reject(error: Error): void;
}

function gate(): Gate {
  let resolve: (outcome: StepRunOutcome) => void = () => undefined;
  let reject: (error: Error) => void = () => undefined;
  const promise = new Promise<StepRunOutcome>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function tick(): Promise<void> {
  return new Promise((resolve) => setImmediate(resolve));
}

// A runner whose steps finish only when the test releases them.
class ControlledRunner {
  readonly started: string[] = [];
  private readonly gates = new Map<string, Gate>();

  readonly run = (step: ScheduledStep): Promise<StepRunOutcome> => {
    this.started.push(step.id);
    const g = gate();
    this.gates.set(step.id, g);
    return g.promise;
  };

  finish(id: string, outcome: StepRunOutcome = { ok: true }): void {
    const g = this.gates.get(id);
    if (g === undefined) {
      throw new Error(`step ${id} has not started`);
    }
    g.resolve(outcome);
  }

  crash(id: string): void {
    const g = this.gates.get(id);
    if (g === undefined) {
      throw new Error(`step ${id} has not started`);
    }
    g.reject(new Error(`${id} crashed`));
  }
}

function step(id: string, signer: string, after: readonly string[] = []): ScheduledStep {
  return { id, signer, after };
}

describe('runScheduled', () => {
  it('runs steps of different signers concurrently', async () => {
    const runner = new ControlledRunner();
    const done = runScheduled([step('a', 's1'), step('b', 's2'), step('c', 's3')], runner.run);
    await tick();
    expect(runner.started).toEqual(['a', 'b', 'c']);
    runner.finish('a');
    runner.finish('b');
    runner.finish('c');
    expect([...(await done)]).toEqual([
      ['a', 'ok'],
      ['b', 'ok'],
      ['c', 'ok'],
    ]);
  });

  it('runs steps of the same signer one at a time in input order', async () => {
    const runner = new ControlledRunner();
    const done = runScheduled([step('a', 's1'), step('b', 's1'), step('c', 's2')], runner.run);
    await tick();
    expect(runner.started).toEqual(['a', 'c']);
    runner.finish('c');
    await tick();
    expect(runner.started).toEqual(['a', 'c']);
    runner.finish('a');
    await tick();
    expect(runner.started).toEqual(['a', 'c', 'b']);
    runner.finish('b');
    expect((await done).get('b')).toBe('ok');
  });

  it('waits for every after dependency to succeed', async () => {
    const runner = new ControlledRunner();
    const done = runScheduled([step('a', 's1'), step('b', 's2'), step('c', 's3', ['a', 'b'])], runner.run);
    await tick();
    expect(runner.started).toEqual(['a', 'b']);
    runner.finish('a');
    await tick();
    expect(runner.started).toEqual(['a', 'b']);
    runner.finish('b');
    await tick();
    expect(runner.started).toEqual(['a', 'b', 'c']);
    runner.finish('c');
    expect((await done).get('c')).toBe('ok');
  });

  it('marks a failed outcome and a thrown error as failed', async () => {
    const runner = new ControlledRunner();
    const done = runScheduled([step('a', 's1'), step('b', 's2')], runner.run);
    await tick();
    runner.finish('a', { ok: false });
    runner.crash('b');
    const result = await done;
    expect(result.get('a')).toBe('failed');
    expect(result.get('b')).toBe('failed');
  });

  it('skips dependents of failed or skipped steps without running them', async () => {
    const runner = new ControlledRunner();
    const done = runScheduled(
      [step('a', 's1'), step('b', 's2', ['a']), step('c', 's3', ['b']), step('d', 's4')],
      runner.run,
    );
    await tick();
    runner.finish('a', { ok: false });
    runner.finish('d');
    const result = await done;
    expect([...result]).toEqual([
      ['a', 'failed'],
      ['b', 'skipped'],
      ['c', 'skipped'],
      ['d', 'ok'],
    ]);
    expect(runner.started).toEqual(['a', 'd']);
  });

  it('lets the next step of a signer run after its previous step was skipped', async () => {
    const runner = new ControlledRunner();
    const done = runScheduled([step('a', 's1'), step('b', 's2', ['a']), step('c', 's2')], runner.run);
    await tick();
    expect(runner.started).toEqual(['a']);
    runner.finish('a', { ok: false });
    await tick();
    expect(runner.started).toEqual(['a', 'c']);
    runner.finish('c');
    const result = await done;
    expect(result.get('b')).toBe('skipped');
    expect(result.get('c')).toBe('ok');
  });

  it('resolves at once for no steps', async () => {
    const result = await runScheduled([], async () => ({ ok: true }));
    expect(result.size).toBe(0);
  });

  it('rejects unknown, forward and duplicate ids', async () => {
    const run = async (): Promise<StepRunOutcome> => ({ ok: true });
    await expect(runScheduled([step('a', 's1', ['nope'])], run)).rejects.toThrow(
      'step "a" depends on "nope", which is not an earlier step',
    );
    await expect(runScheduled([step('a', 's1', ['b']), step('b', 's2')], run)).rejects.toThrow(
      'step "a" depends on "b", which is not an earlier step',
    );
    await expect(runScheduled([step('a', 's1'), step('a', 's2')], run)).rejects.toThrow('duplicate step id "a"');
  });
});
