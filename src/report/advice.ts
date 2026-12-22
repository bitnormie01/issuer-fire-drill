import type { DrillResult, StepResult } from '../core/result.js';

export interface Finding {
  readonly level: 'fix' | 'watch';
  readonly title: string;
  readonly detail: string;
}

// What a contract error means for the team running the drill.
const ERROR_ADVICE: Readonly<Record<string, string>> = {
  Unauthorized: 'The signing key does not hold the role for this control. Grant the role, or name the right key in the deployment file.',
  EnforcedPause: 'The token was paused when this control ran. Order it after unpause, or use a forced transfer, which ignores pause.',
  AddressFrozen: 'A wallet involved is frozen. Unfreeze it first, or order this control before the freeze.',
  InsufficientFreeTokens: 'The tokens are frozen or already moved. Lock or claw back in a different order.',
  InsufficientBalance: 'The wallet no longer holds the amount, so the funds moved before the control ran.',
  IdentityVerificationFailed: 'The receiving wallet has no verified identity. Register it before moving tokens to it.',
};

function stepFinding(result: DrillResult, step: StepResult): Finding {
  if (step.status === 'skipped') {
    return { level: 'fix', title: `"${step.id}" never ran`, detail: 'A step it depends on did not land, or no alert fired.' };
  }
  if (step.status === 'failed') {
    const error = step.error ?? 'unknown error';
    return {
      level: 'fix',
      title: `"${step.id}" did not execute`,
      detail: `${error}. ${ERROR_ADVICE[error] ?? `Check the ${step.role} key and rerun the drill.`}`,
    };
  }
  const queued = result.contention.find((contention) => contention.stepIds.includes(step.id));
  return {
    level: 'fix',
    title: `"${step.id}" was too slow`,
    detail:
      `It landed ${String(step.ledgersFromBase)} ledgers after the phase started; the limit is ${step.within}. ` +
      (queued === undefined
        ? 'Pre-build this transaction and cut approval hops, or agree a looser limit.'
        : `Its key also signs ${queued.stepIds.filter((id) => id !== step.id).join(', ')}, so it waited in line. Give each control its own key.`),
  };
}

// One key holding several roles is one compromise away from all of them.
function sharedKeys(steps: readonly StepResult[]): Finding[] {
  const roles = new Map<string, Set<string>>();
  for (const step of steps) {
    roles.set(step.signer, (roles.get(step.signer) ?? new Set()).add(step.role));
  }
  return [...roles.values()]
    .filter((held) => held.size > 1)
    .map((held) => ({
      level: 'watch' as const,
      title: `One key signs as ${[...held].join(' and ')}`,
      detail: 'Losing that key loses all of these controls at once, and they cannot run in parallel.',
    }));
}

export function findings(result: DrillResult): Finding[] {
  const found: Finding[] = [];
  if (result.incident !== null && result.detection === null) {
    found.push({
      level: 'fix',
      title: 'The alert rule missed the incident',
      detail: 'No transfer met the alert threshold in time. Lower the threshold (--alert-above) or check event delivery.',
    });
  }
  if (result.incident === null) {
    found.push({ level: 'fix', title: 'The drill did not reach the incident', detail: result.failures.join('; ') });
  }
  // Steps skipped only because nothing was detected add noise; the finding above covers them.
  if (result.detection !== null) {
    found.push(...result.steps.filter((step) => !step.pass).map((step) => stepFinding(result, step)));
    for (const check of result.checks.filter((candidate) => !candidate.pass)) {
      found.push({
        level: 'fix',
        title: `Not contained: ${check.description}`,
        detail: `Observed ${check.observed} after the ${check.phase === 'contained' ? 'containment' : 'restore'} controls.`,
      });
    }
  }
  for (const step of result.steps) {
    if (step.resubmittedAfter !== undefined) {
      found.push({
        level: 'watch',
        title: `"${step.id}" needed a second submission`,
        detail: `The first one failed: ${step.resubmittedAfter.reason}.`,
      });
    }
  }
  found.push(...sharedKeys(result.steps));
  for (const contention of result.contention) {
    found.push({
      level: 'watch',
      title: `${contention.stepIds.join(' then ')} share one signing account`,
      detail: `Stellar takes one pending transaction per account, so these ran in turn (+${contention.extraLedgers} ledgers).`,
    });
  }
  return found;
}
