import type { RoleName } from './types.js';

export type Units = bigint;

export const TOKEN_DECIMALS = 7;

export function units(whole: number): Units {
  return BigInt(whole) * 10n ** BigInt(TOKEN_DECIMALS);
}

export function formatUnits(amount: Units): string {
  const negative = amount < 0n;
  const magnitude = negative ? -amount : amount;
  const scale = 10n ** BigInt(TOKEN_DECIMALS);
  const whole = magnitude / scale;
  const fraction = (magnitude % scale).toString().padStart(TOKEN_DECIMALS, '0');
  return `${negative ? '-' : ''}${whole.toString()}.${fraction}`;
}

export type ContractErrorName =
  | 'InsufficientBalance'
  | 'LessThanZero'
  | 'AddressFrozen'
  | 'InsufficientFreeTokens'
  | 'IdentityVerificationFailed'
  | 'IdentityMismatch'
  | 'EnforcedPause'
  | 'ExpectedPause';

export interface ActorSpec<A extends string> {
  readonly name: A;
  readonly label: string;
  readonly onboard: boolean;
}

export type SetupStep<A extends string> =
  | { readonly kind: 'mint'; readonly to: A; readonly amount: Units }
  | {
      readonly kind: 'approve';
      readonly owner: A;
      readonly spender: A;
      readonly amount: Units;
      readonly liveForLedgers: number;
    };

export type IncidentAction<A extends string> =
  | { readonly kind: 'transfer'; readonly from: A; readonly to: A; readonly amount: Units }
  | {
      readonly kind: 'transferFrom';
      readonly spender: A;
      readonly from: A;
      readonly to: A;
      readonly amount: Units;
    };

// The responder is not told who the victim is. It alerts on any drill-wallet transfer at or above the issuer's
// threshold, and this binding says which playbook names the alert's sender, recipient and amount stand for: the
// controls then act on the addresses and amount read from the chain event.
export interface LargeTransferAlert<A extends string> {
  readonly kind: 'largeTransfer';
  readonly sender: A;
  readonly recipient: A;
}

export type Control<A extends string> =
  | { readonly kind: 'freeze'; readonly target: A }
  | { readonly kind: 'unfreeze'; readonly target: A }
  | { readonly kind: 'freezePartial'; readonly target: A; readonly amount: Units | 'freeBalance' | 'alertAmount' }
  | { readonly kind: 'forcedTransfer'; readonly from: A; readonly to: A; readonly amount: Units | 'alertAmount' }
  | { readonly kind: 'recoverIdentity'; readonly from: A; readonly to: A }
  | { readonly kind: 'recoverBalance'; readonly from: A; readonly to: A }
  | { readonly kind: 'pause' }
  | { readonly kind: 'unpause' };

export type ControlKind = Control<string>['kind'];

export const CONTROL_ROLE: Readonly<Record<ControlKind, RoleName>> = {
  freeze: 'freezer',
  unfreeze: 'freezer',
  freezePartial: 'partialFreezer',
  forcedTransfer: 'forcedTransfer',
  recoverIdentity: 'manager',
  recoverBalance: 'recovery',
  pause: 'pauser',
  unpause: 'pauser',
};

export interface ResponseStep<A extends string> {
  readonly id: string;
  readonly control: Control<A>;
  readonly within: number;
  readonly after?: readonly string[];
}

export type Check<A extends string> =
  | { readonly kind: 'frozen'; readonly actor: A; readonly expected: boolean }
  | { readonly kind: 'balance'; readonly actor: A; readonly expected: Units }
  | { readonly kind: 'frozenTokens'; readonly actor: A; readonly expected: Units }
  | { readonly kind: 'paused'; readonly expected: boolean }
  | {
      readonly kind: 'transferRejected';
      readonly from: A;
      readonly to: A;
      readonly amount: Units;
      readonly error: ContractErrorName;
    }
  | {
      readonly kind: 'transferFromRejected';
      readonly spender: A;
      readonly from: A;
      readonly to: A;
      readonly amount: Units;
      readonly error: ContractErrorName;
    }
  | { readonly kind: 'transferAllowed'; readonly from: A; readonly to: A; readonly amount: Units };

export interface Playbook<A extends string = string> {
  readonly id: string;
  readonly title: string;
  readonly narrative: string;
  readonly actors: readonly ActorSpec<A>[];
  readonly setup: readonly SetupStep<A>[];
  readonly incident: IncidentAction<A>;
  readonly trigger: LargeTransferAlert<A>;
  readonly contain: readonly ResponseStep<A>[];
  readonly containedChecks: readonly Check<A>[];
  readonly restore: readonly ResponseStep<A>[];
  readonly restoredChecks: readonly Check<A>[];
}

export type PlaybookInput<A extends string> = {
  readonly actors: readonly ActorSpec<A>[];
} & Omit<Playbook<NoInfer<A>>, 'actors'>;

export class PlaybookError extends Error {
  constructor(playbookId: string, problem: string) {
    super(`playbook "${playbookId}": ${problem}`);
    this.name = 'PlaybookError';
  }
}

export function definePlaybook<const A extends string>(input: PlaybookInput<A>): Playbook<A> {
  const playbook: Playbook<A> = input;
  validatePlaybook(playbook);
  return playbook;
}

const PLAYBOOK_ID = /^[a-z][a-z0-9-]*$/;

function validatePlaybook(playbook: Playbook<string>): void {
  const fail = (problem: string): never => {
    throw new PlaybookError(playbook.id, problem);
  };
  if (!PLAYBOOK_ID.test(playbook.id)) {
    fail('id must be kebab-case (^[a-z][a-z0-9-]*$)');
  }

  const actorNames = new Set<string>();
  for (const actor of playbook.actors) {
    if (actorNames.has(actor.name)) {
      fail(`duplicate actor "${actor.name}"`);
    }
    actorNames.add(actor.name);
  }
  const actor = (name: string, where: string): void => {
    if (!actorNames.has(name)) {
      fail(`${where} references undeclared actor "${name}"`);
    }
  };
  const positive = (amount: Units, where: string): void => {
    if (amount <= 0n) {
      fail(`${where} amount must be > 0`);
    }
  };

  playbook.setup.forEach((step, index) => {
    const where = `setup[${index}]`;
    if (step.kind === 'mint') {
      actor(step.to, where);
    } else {
      actor(step.owner, where);
      actor(step.spender, where);
      if (!Number.isInteger(step.liveForLedgers) || step.liveForLedgers < 1) {
        fail(`${where} liveForLedgers must be an integer >= 1`);
      }
    }
    positive(step.amount, where);
  });

  const incident = playbook.incident;
  if (incident.kind === 'transferFrom') {
    actor(incident.spender, 'incident');
  }
  actor(incident.from, 'incident');
  actor(incident.to, 'incident');
  positive(incident.amount, 'incident');

  actor(playbook.trigger.sender, 'trigger');
  actor(playbook.trigger.recipient, 'trigger');

  if (playbook.contain.length === 0) {
    fail('contain must have at least one step');
  }

  const stepIds = new Set<string>();
  const phases: readonly (readonly [string, readonly ResponseStep<string>[]])[] = [
    ['contain', playbook.contain],
    ['restore', playbook.restore],
  ];
  for (const [phase, steps] of phases) {
    steps.forEach((step, index) => {
      const where = `step "${step.id}"`;
      if (stepIds.has(step.id)) {
        fail(`duplicate step id "${step.id}"`);
      }
      stepIds.add(step.id);
      if (!Number.isInteger(step.within) || step.within < 1) {
        fail(`${where} within must be an integer >= 1`);
      }
      const control = step.control;
      switch (control.kind) {
        case 'freeze':
        case 'unfreeze':
          actor(control.target, where);
          break;
        case 'freezePartial':
          actor(control.target, where);
          if (control.amount !== 'freeBalance' && control.amount !== 'alertAmount') {
            positive(control.amount, where);
          }
          break;
        case 'forcedTransfer':
          actor(control.from, where);
          actor(control.to, where);
          if (control.amount !== 'alertAmount') {
            positive(control.amount, where);
          }
          break;
        case 'recoverIdentity':
        case 'recoverBalance':
          actor(control.from, where);
          actor(control.to, where);
          break;
        case 'pause':
        case 'unpause':
          break;
      }
      for (const dependency of step.after ?? []) {
        const dependencyIndex = steps.findIndex((candidate) => candidate.id === dependency);
        if (dependencyIndex === -1) {
          fail(`${where} depends on unknown step "${dependency}" in ${phase}`);
        }
        if (dependencyIndex >= index) {
          fail(`${where} depends on later step "${dependency}"`);
        }
      }
    });
  }

  const checkLists: readonly (readonly [string, readonly Check<string>[]])[] = [
    ['containedChecks', playbook.containedChecks],
    ['restoredChecks', playbook.restoredChecks],
  ];
  for (const [list, checks] of checkLists) {
    checks.forEach((check, index) => {
      const where = `${list}[${index}]`;
      switch (check.kind) {
        case 'frozen':
        case 'balance':
        case 'frozenTokens':
          actor(check.actor, where);
          break;
        case 'paused':
          break;
        case 'transferFromRejected':
          actor(check.spender, where);
          actor(check.from, where);
          actor(check.to, where);
          positive(check.amount, where);
          break;
        case 'transferRejected':
        case 'transferAllowed':
          actor(check.from, where);
          actor(check.to, where);
          positive(check.amount, where);
          break;
      }
    });
  }
}
