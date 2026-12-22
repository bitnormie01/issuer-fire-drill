import type { InvokeSpec } from '../core/chain-port.js';
import { formatUnits, type Control, type IncidentAction, type SetupStep } from '../core/playbook.js';
import { addressVal, boolVal, i128Val, u32Val } from '../core/scval.js';

export interface ActorBook {
  address(name: string): string;
}

// Method and argument order per control. `operator` is the role key that signs the call.
export function controlInvocation(
  control: Control<string>,
  ctx: { tokenId: string; irsId: string; operator: string; actors: ActorBook; freeBalance: bigint | null; alertAmount: bigint | null },
): InvokeSpec {
  const operator = addressVal(ctx.operator);
  const actor = (name: string) => addressVal(ctx.actors.address(name));
  const resolved = (amount: bigint | 'alertAmount'): bigint => {
    if (amount !== 'alertAmount') {
      return amount;
    }
    if (ctx.alertAmount === null) {
      throw new Error('this control needs the alerted amount, but no transfer was detected');
    }
    return ctx.alertAmount;
  };
  switch (control.kind) {
    case 'freeze':
      return { contractId: ctx.tokenId, method: 'set_address_frozen', args: [actor(control.target), boolVal(true), operator] };
    case 'unfreeze':
      return { contractId: ctx.tokenId, method: 'set_address_frozen', args: [actor(control.target), boolVal(false), operator] };
    case 'freezePartial': {
      let amount: bigint;
      if (control.amount === 'freeBalance') {
        if (ctx.freeBalance === null) {
          throw new Error(`freezePartial of "${control.target}" needs the free balance, but none was resolved`);
        }
        amount = ctx.freeBalance;
      } else {
        amount = resolved(control.amount);
      }
      return {
        contractId: ctx.tokenId,
        method: 'freeze_partial_tokens',
        args: [actor(control.target), i128Val(amount), operator],
      };
    }
    case 'forcedTransfer':
      return {
        contractId: ctx.tokenId,
        method: 'forced_transfer',
        args: [actor(control.from), actor(control.to), i128Val(resolved(control.amount)), operator],
      };
    case 'recoverIdentity':
      return { contractId: ctx.irsId, method: 'recover_identity', args: [actor(control.from), actor(control.to), operator] };
    case 'recoverBalance':
      return { contractId: ctx.tokenId, method: 'recover_balance', args: [actor(control.from), actor(control.to), operator] };
    case 'pause':
      return { contractId: ctx.tokenId, method: 'pause', args: [operator] };
    case 'unpause':
      return { contractId: ctx.tokenId, method: 'unpause', args: [operator] };
  }
}

// signerActor: the actor that signs (approve: the owner); null means the minter role key signs (mint).
export function setupInvocation(
  step: SetupStep<string>,
  ctx: { tokenId: string; minter: string; actors: ActorBook; latestLedger: number },
): { spec: InvokeSpec; signerActor: string | null } {
  if (step.kind === 'mint') {
    return {
      spec: {
        contractId: ctx.tokenId,
        method: 'mint',
        args: [addressVal(ctx.actors.address(step.to)), i128Val(step.amount), addressVal(ctx.minter)],
      },
      signerActor: null,
    };
  }
  return {
    spec: {
      contractId: ctx.tokenId,
      method: 'approve',
      args: [
        addressVal(ctx.actors.address(step.owner)),
        addressVal(ctx.actors.address(step.spender)),
        i128Val(step.amount),
        u32Val(ctx.latestLedger + step.liveForLedgers),
      ],
    },
    signerActor: step.owner,
  };
}

export function incidentInvocation(
  action: IncidentAction<string>,
  ctx: { tokenId: string; actors: ActorBook },
): { spec: InvokeSpec; signerActor: string } {
  if (action.kind === 'transfer') {
    return {
      spec: {
        contractId: ctx.tokenId,
        method: 'transfer',
        args: [addressVal(ctx.actors.address(action.from)), addressVal(ctx.actors.address(action.to)), i128Val(action.amount)],
      },
      signerActor: action.from,
    };
  }
  return {
    spec: {
      contractId: ctx.tokenId,
      method: 'transfer_from',
      args: [
        addressVal(ctx.actors.address(action.spender)),
        addressVal(ctx.actors.address(action.from)),
        addressVal(ctx.actors.address(action.to)),
        i128Val(action.amount),
      ],
    },
    signerActor: action.spender,
  };
}

const READ_METHODS = {
  balance: 'balance',
  isFrozen: 'is_frozen',
  frozenTokens: 'get_frozen_tokens',
  paused: 'paused',
} as const;

export function readInvocation(
  kind: 'balance' | 'isFrozen' | 'frozenTokens' | 'paused',
  ctx: { tokenId: string; address: string | null },
): InvokeSpec {
  if (kind === 'paused') {
    return { contractId: ctx.tokenId, method: READ_METHODS.paused, args: [] };
  }
  if (ctx.address === null) {
    throw new Error(`read "${kind}" needs an address`);
  }
  return { contractId: ctx.tokenId, method: READ_METHODS[kind], args: [addressVal(ctx.address)] };
}

function amountText(amount: bigint | 'alertAmount', symbol: string): string {
  return amount === 'alertAmount' ? 'the alerted amount' : `${formatUnits(amount)} ${symbol}`;
}

export function describeControl(control: Control<string>, symbol = 'FDT'): string {
  switch (control.kind) {
    case 'freeze':
      return `freeze ${control.target}`;
    case 'unfreeze':
      return `unfreeze ${control.target}`;
    case 'freezePartial':
      if (control.amount === 'freeBalance') {
        return `freeze the free balance of ${control.target}`;
      }
      return `freeze ${amountText(control.amount, symbol)} of ${control.target}`;
    case 'forcedTransfer':
      return `forced transfer ${amountText(control.amount, symbol)} ${control.from} → ${control.to}`;
    case 'recoverIdentity':
      return `recover identity ${control.from} → ${control.to}`;
    case 'recoverBalance':
      return `recover balance ${control.from} → ${control.to}`;
    case 'pause':
      return 'pause the token';
    case 'unpause':
      return 'unpause the token';
  }
}
