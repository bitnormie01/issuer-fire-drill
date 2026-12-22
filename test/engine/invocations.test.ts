import { Keypair, StrKey, scValToNative } from '@stellar/stellar-sdk';
import { describe, expect, it } from 'vitest';
import type { InvokeSpec } from '../../src/core/chain-port.js';
import { units, type Control } from '../../src/core/playbook.js';
import {
  controlInvocation,
  describeControl,
  incidentInvocation,
  readInvocation,
  setupInvocation,
  type ActorBook,
} from '../../src/engine/invocations.js';

const tokenId = StrKey.encodeContract(Buffer.alloc(32, 1));
const irsId = StrKey.encodeContract(Buffer.alloc(32, 2));
const operator = Keypair.random().publicKey();
const names = ['victim', 'attacker', 'mule', 'holder', 'holderNew'] as const;
const addresses = new Map<string, string>(names.map((name) => [name, Keypair.random().publicKey()]));

const actors: ActorBook = {
  address(name: string): string {
    const found = addresses.get(name);
    if (found === undefined) {
      throw new Error(`unknown actor "${name}"`);
    }
    return found;
  },
};

function at(name: string): string {
  return actors.address(name);
}

function decoded(spec: InvokeSpec): { contractId: string; method: string; args: unknown[] } {
  return { contractId: spec.contractId, method: spec.method, args: spec.args.map((arg) => scValToNative(arg)) };
}

function control(c: Control<string>, freeBalance: bigint | null = null, alertAmount: bigint | null = null): InvokeSpec {
  return controlInvocation(c, { tokenId, irsId, operator, actors, freeBalance, alertAmount });
}

describe('controlInvocation', () => {
  it('maps freeze and unfreeze to set_address_frozen', () => {
    expect(decoded(control({ kind: 'freeze', target: 'mule' }))).toEqual({
      contractId: tokenId,
      method: 'set_address_frozen',
      args: [at('mule'), true, operator],
    });
    expect(decoded(control({ kind: 'unfreeze', target: 'mule' })).args).toEqual([at('mule'), false, operator]);
  });

  it('fills an alerted amount from the detection, and refuses without one', () => {
    const forced = { kind: 'forcedTransfer', from: 'mule', to: 'victim', amount: 'alertAmount' } as const;
    expect(decoded(control(forced, null, units(7))).args).toEqual([at('mule'), at('victim'), units(7), operator]);
    expect(() => control(forced)).toThrow('no transfer was detected');
  });

  it('maps freezePartial with a fixed amount as i128', () => {
    const spec = control({ kind: 'freezePartial', target: 'victim', amount: units(600) });
    expect(decoded(spec)).toEqual({
      contractId: tokenId,
      method: 'freeze_partial_tokens',
      args: [at('victim'), units(600), operator],
    });
    expect(spec.args[1]?.type).toBe('scvI128');
  });

  it('resolves freeBalance from the context', () => {
    const spec = control({ kind: 'freezePartial', target: 'victim', amount: 'freeBalance' }, units(400));
    expect(decoded(spec).args).toEqual([at('victim'), units(400), operator]);
    expect(() => control({ kind: 'freezePartial', target: 'victim', amount: 'freeBalance' }, null)).toThrow(
      'freezePartial of "victim" needs the free balance, but none was resolved',
    );
  });

  it('maps forcedTransfer, recoverIdentity and recoverBalance', () => {
    expect(decoded(control({ kind: 'forcedTransfer', from: 'mule', to: 'victim', amount: units(600) }))).toEqual({
      contractId: tokenId,
      method: 'forced_transfer',
      args: [at('mule'), at('victim'), units(600), operator],
    });
    expect(decoded(control({ kind: 'recoverIdentity', from: 'holder', to: 'holderNew' }))).toEqual({
      contractId: irsId,
      method: 'recover_identity',
      args: [at('holder'), at('holderNew'), operator],
    });
    expect(decoded(control({ kind: 'recoverBalance', from: 'holder', to: 'holderNew' }))).toEqual({
      contractId: tokenId,
      method: 'recover_balance',
      args: [at('holder'), at('holderNew'), operator],
    });
  });

  it('maps pause and unpause with the caller as the only argument', () => {
    expect(decoded(control({ kind: 'pause' }))).toEqual({ contractId: tokenId, method: 'pause', args: [operator] });
    expect(decoded(control({ kind: 'unpause' }))).toEqual({ contractId: tokenId, method: 'unpause', args: [operator] });
  });

  it('fails for an unknown actor', () => {
    expect(() => control({ kind: 'freeze', target: 'ghost' })).toThrow('unknown actor "ghost"');
  });
});

describe('setupInvocation', () => {
  const minter = Keypair.random().publicKey();

  it('mints signed by the minter role', () => {
    const { spec, signerActor } = setupInvocation(
      { kind: 'mint', to: 'victim', amount: units(1000) },
      { tokenId, minter, actors, latestLedger: 100 },
    );
    expect(signerActor).toBeNull();
    expect(decoded(spec)).toEqual({ contractId: tokenId, method: 'mint', args: [at('victim'), units(1000), minter] });
  });

  it('approves signed by the owner, live until latestLedger + liveForLedgers', () => {
    const { spec, signerActor } = setupInvocation(
      { kind: 'approve', owner: 'victim', spender: 'attacker', amount: units(1000), liveForLedgers: 500 },
      { tokenId, minter, actors, latestLedger: 100 },
    );
    expect(signerActor).toBe('victim');
    expect(decoded(spec)).toEqual({
      contractId: tokenId,
      method: 'approve',
      args: [at('victim'), at('attacker'), units(1000), 600],
    });
    expect(spec.args[3]?.type).toBe('scvU32');
  });
});

describe('incidentInvocation', () => {
  it('maps transfer signed by the sender', () => {
    const { spec, signerActor } = incidentInvocation(
      { kind: 'transfer', from: 'holder', to: 'mule', amount: units(300) },
      { tokenId, actors },
    );
    expect(signerActor).toBe('holder');
    expect(decoded(spec)).toEqual({ contractId: tokenId, method: 'transfer', args: [at('holder'), at('mule'), units(300)] });
  });

  it('maps transferFrom signed by the spender', () => {
    const { spec, signerActor } = incidentInvocation(
      { kind: 'transferFrom', spender: 'attacker', from: 'victim', to: 'mule', amount: units(600) },
      { tokenId, actors },
    );
    expect(signerActor).toBe('attacker');
    expect(decoded(spec)).toEqual({
      contractId: tokenId,
      method: 'transfer_from',
      args: [at('attacker'), at('victim'), at('mule'), units(600)],
    });
  });
});

describe('readInvocation', () => {
  it('maps each read to its token method', () => {
    const address = at('mule');
    expect(decoded(readInvocation('balance', { tokenId, address }))).toEqual({ contractId: tokenId, method: 'balance', args: [address] });
    expect(decoded(readInvocation('isFrozen', { tokenId, address })).method).toBe('is_frozen');
    expect(decoded(readInvocation('frozenTokens', { tokenId, address })).method).toBe('get_frozen_tokens');
    expect(decoded(readInvocation('paused', { tokenId, address: null }))).toEqual({ contractId: tokenId, method: 'paused', args: [] });
  });

  it('needs an address for per-account reads', () => {
    expect(() => readInvocation('balance', { tokenId, address: null })).toThrow('read "balance" needs an address');
  });
});

describe('describeControl', () => {
  it('describes each control for humans', () => {
    expect(describeControl({ kind: 'freeze', target: 'mule' })).toBe('freeze mule');
    expect(describeControl({ kind: 'unfreeze', target: 'holderNew' })).toBe('unfreeze holderNew');
    expect(describeControl({ kind: 'freezePartial', target: 'victim', amount: units(600) })).toBe(
      'freeze 600.0000000 FDT of victim',
    );
    expect(describeControl({ kind: 'freezePartial', target: 'victim', amount: 'freeBalance' })).toBe(
      'freeze the free balance of victim',
    );
    expect(describeControl({ kind: 'forcedTransfer', from: 'mule', to: 'victim', amount: units(600) })).toBe(
      'forced transfer 600.0000000 FDT mule → victim',
    );
    expect(describeControl({ kind: 'recoverIdentity', from: 'holder', to: 'holderNew' })).toBe(
      'recover identity holder → holderNew',
    );
    expect(describeControl({ kind: 'recoverBalance', from: 'holder', to: 'holderNew' })).toBe(
      'recover balance holder → holderNew',
    );
    expect(describeControl({ kind: 'pause' })).toBe('pause the token');
    expect(describeControl({ kind: 'unpause' })).toBe('unpause the token');
  });
});
