export interface ScheduledStep {
  readonly id: string;
  readonly signer: string;
  readonly after: readonly string[];
}

export type StepRunOutcome = { readonly ok: true } | { readonly ok: false };

type Settled = 'ok' | 'failed' | 'skipped';

// A step starts when every `after` id is ok and the previous step (input order) with the same signer
// has settled. Dependents of failed or skipped steps are skipped without running. Steps with distinct
// signers and satisfied dependencies run concurrently. The result map is in input order.
export async function runScheduled<S extends ScheduledStep>(
  steps: readonly S[],
  run: (step: S) => Promise<StepRunOutcome>,
): Promise<ReadonlyMap<string, 'ok' | 'failed' | 'skipped'>> {
  const seen = new Set<string>();
  for (const step of steps) {
    if (seen.has(step.id)) {
      throw new Error(`duplicate step id "${step.id}"`);
    }
    for (const dependency of step.after) {
      if (!seen.has(dependency)) {
        throw new Error(`step "${step.id}" depends on "${dependency}", which is not an earlier step`);
      }
    }
    seen.add(step.id);
  }

  const previousOfSigner = new Map<string, string>();
  const lastBySigner = new Map<string, string>();
  for (const step of steps) {
    const previous = lastBySigner.get(step.signer);
    if (previous !== undefined) {
      previousOfSigner.set(step.id, previous);
    }
    lastBySigner.set(step.signer, step.id);
  }

  const status = new Map<string, Settled>();
  const started = new Set<string>();

  await new Promise<void>((resolve) => {
    const pump = (): void => {
      let progressed = true;
      while (progressed) {
        progressed = false;
        for (const step of steps) {
          if (started.has(step.id) || status.has(step.id)) {
            continue;
          }
          if (step.after.some((dependency) => status.get(dependency) === 'failed' || status.get(dependency) === 'skipped')) {
            status.set(step.id, 'skipped');
            progressed = true;
            continue;
          }
          if (!step.after.every((dependency) => status.get(dependency) === 'ok')) {
            continue;
          }
          const previous = previousOfSigner.get(step.id);
          if (previous !== undefined && !status.has(previous)) {
            continue;
          }
          started.add(step.id);
          Promise.resolve()
            .then(() => run(step))
            .then(
              (outcome): Settled => (outcome.ok ? 'ok' : 'failed'),
              (): Settled => 'failed',
            )
            .then((settled) => {
              status.set(step.id, settled);
              pump();
            });
        }
      }
      if (status.size === steps.length) {
        resolve();
      }
    };
    pump();
  });

  return new Map(steps.map((step): [string, Settled] => [step.id, status.get(step.id) ?? 'skipped']));
}
