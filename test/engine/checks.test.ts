import { Keypair } from '@stellar/stellar-sdk';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { InvokeSpec } from '../../src/core/chain-port.js';
import { units, type Check } from '../../src/core/playbook.js';
import type { CheckResult } from '../../src/core/result.js';
import {
  addressVal,
  boolVal,
  bytesVal,
  countryProfilesVal,
  i128Val,
  stringVal,
  u32Val,
} from '../../src/core/scval.js';
import { describeCheck, evaluateCheck } from '../../src/engine/checks.js';
import type { ActorBook } from '../../src/engine/invocations.js';
import { createSimEnvironment, type SimEnvironment } from '../../src/sim/sim-chain.js';

let env: SimEnvironment;
const keys = new Map<string, Keypair>();

const actors: ActorBook = {
  address(name: string): string {
    const key = keys.get(name);
    if (key === undefined) {
      throw new Error(`unknown actor "${name}"`);
    }
    return key.publicKey();
  },
};

function key(name: string): Keypair {
  const found = keys.get(name);
  if (found === undefined) {
    throw new Error(`unknown actor "${name}"`);
  }
  return found;
}

function token(method: string, args: InvokeSpec['args']): InvokeSpec {
  return { contractId: env.deployment.contracts.token, method, args };
}

async function addActor(name: string, onboard: boolean): Promise<void> {
  const actor = Keypair.random();
  keys.set(name, actor);
  const address = actor.publicKey();
  await env.chain.fund(address);
  if (!onboard) {
    return;
  }
  const { contractId: identity } = await env.chain.deployContract(actor, env.deployment.onboarding.identityWasmHash, [
    addressVal(address),
  ]);
  await env.chain.invoke(actor, {
    contractId: identity,
    method: 'add_claim',
    args: [
      u32Val(1),
      u32Val(101),
      addressVal(env.deployment.contracts.claimIssuer),
      bytesVal(new Uint8Array(96)),
      bytesVal(new Uint8Array(16)),
      stringVal('fire-drill://kyc'),
    ],
  });
  const manager = env.signers.manager;
  await env.chain.invoke(manager, {
    contractId: env.deployment.contracts.identityRegistryStorage,
    method: 'add_identity_country_data',
    args: [addressVal(address), addressVal(identity), countryProfilesVal(756), addressVal(manager.publicKey())],
  });
}

async function check(c: Check<string>, phase: 'contained' | 'restored' = 'contained'): Promise<CheckResult> {
  return evaluateCheck(env.chain, c, {
    tokenId: env.deployment.contracts.token,
    actors,
    readerAddress: actors.address('holder'),
    phase,
  });
}

beforeEach(async () => {
  keys.clear();
  env = await createSimEnvironment({ ledgerMs: 20 });
  await Promise.all([
    addActor('holder', true),
    addActor('mule', true),
    addActor('mule2', true),
    addActor('spender', false),
  ]);
  const { minter, freezer, partialFreezer } = env.signers;
  const holder = key('holder');
  await env.chain.invoke(
    minter,
    token('mint', [addressVal(holder.publicKey()), i128Val(units(1000)), addressVal(minter.publicKey())]),
  );
  await env.chain.invoke(
    holder,
    token('approve', [addressVal(holder.publicKey()), addressVal(actors.address('spender')), i128Val(units(1000)), u32Val(5000)]),
  );
  await env.chain.invoke(
    holder,
    token('transfer', [addressVal(holder.publicKey()), addressVal(actors.address('mule')), i128Val(units(300))]),
  );
  await Promise.all([
    env.chain.invoke(
      freezer,
      token('set_address_frozen', [addressVal(actors.address('mule')), boolVal(true), addressVal(freezer.publicKey())]),
    ),
    env.chain.invoke(
      partialFreezer,
      token('freeze_partial_tokens', [addressVal(holder.publicKey()), i128Val(units(200)), addressVal(partialFreezer.publicKey())]),
    ),
  ]);
});

afterEach(() => {
  env.chain.close();
});

describe('evaluateCheck state reads', () => {
  it('reads the address freeze', async () => {
    const before = await env.chain.latestLedger();
    const pass = await check({ kind: 'frozen', actor: 'mule', expected: true });
    const after = await env.chain.latestLedger();
    expect(pass).toMatchObject({ phase: 'contained', description: 'mule is frozen', pass: true, observed: 'true' });
    expect(pass.atLedger).toBeGreaterThanOrEqual(before);
    expect(pass.atLedger).toBeLessThanOrEqual(after);
    const fail = await check({ kind: 'frozen', actor: 'holder', expected: true }, 'restored');
    expect(fail.pass).toBe(false);
    expect(fail.observed).toBe('false');
    expect(fail.phase).toBe('restored');
  });

  it('reads balances and frozen tokens as 7-decimal FDT amounts', async () => {
    const balance = await check({ kind: 'balance', actor: 'holder', expected: units(700) });
    expect(balance.pass).toBe(true);
    expect(balance.observed).toBe('700.0000000 FDT');
    const wrong = await check({ kind: 'balance', actor: 'mule', expected: 0n });
    expect(wrong.pass).toBe(false);
    expect(wrong.observed).toBe('300.0000000 FDT');
    const frozen = await check({ kind: 'frozenTokens', actor: 'holder', expected: units(200) });
    expect(frozen.pass).toBe(true);
    expect(frozen.observed).toBe('200.0000000 FDT');
  });

  it('reads the pause flag', async () => {
    const notPaused = await check({ kind: 'paused', expected: false });
    expect(notPaused.pass).toBe(true);
    expect(notPaused.observed).toBe('false');
    expect((await check({ kind: 'paused', expected: true })).pass).toBe(false);
  });
});

describe('evaluateCheck simulated transfers', () => {
  it('passes transferRejected only for the expected error', async () => {
    const frozen = await check({ kind: 'transferRejected', from: 'mule', to: 'mule2', amount: units(1), error: 'AddressFrozen' });
    expect(frozen.pass).toBe(true);
    expect(frozen.observed).toBe('AddressFrozen');
    const free = await check({
      kind: 'transferRejected',
      from: 'holder',
      to: 'mule2',
      amount: units(600),
      error: 'InsufficientFreeTokens',
    });
    expect(free.pass).toBe(true);
    const allowed = await check({ kind: 'transferRejected', from: 'holder', to: 'mule2', amount: units(1), error: 'EnforcedPause' });
    expect(allowed.pass).toBe(false);
    expect(allowed.observed).toBe('allowed');
    const otherError = await check({ kind: 'transferRejected', from: 'mule', to: 'mule2', amount: units(1), error: 'EnforcedPause' });
    expect(otherError.pass).toBe(false);
    expect(otherError.observed).toBe('AddressFrozen');
  });

  it('simulates transfer_from with the spender as source', async () => {
    const blocked = await check({
      kind: 'transferFromRejected',
      spender: 'spender',
      from: 'holder',
      to: 'mule2',
      amount: units(600),
      error: 'InsufficientFreeTokens',
    });
    expect(blocked.pass).toBe(true);
    const allowed = await check({
      kind: 'transferFromRejected',
      spender: 'spender',
      from: 'holder',
      to: 'mule2',
      amount: units(1),
      error: 'InsufficientFreeTokens',
    });
    expect(allowed.pass).toBe(false);
    expect(allowed.observed).toBe('allowed');
  });

  it('passes transferAllowed only when the simulation succeeds', async () => {
    const ok = await check({ kind: 'transferAllowed', from: 'holder', to: 'mule2', amount: units(1) });
    expect(ok.pass).toBe(true);
    expect(ok.observed).toBe('allowed');
    const blocked = await check({ kind: 'transferAllowed', from: 'mule', to: 'mule2', amount: units(1) });
    expect(blocked.pass).toBe(false);
    expect(blocked.observed).toBe('AddressFrozen');
  });
});

describe('describeCheck', () => {
  it('describes each check kind', () => {
    expect(describeCheck({ kind: 'frozen', actor: 'mule', expected: true })).toBe('mule is frozen');
    expect(describeCheck({ kind: 'frozen', actor: 'holderNew', expected: false })).toBe('holderNew is not frozen');
    expect(describeCheck({ kind: 'balance', actor: 'victim', expected: units(1000) })).toBe(
      'balance of victim is 1000.0000000 FDT',
    );
    expect(describeCheck({ kind: 'frozenTokens', actor: 'victim', expected: units(1000) })).toBe(
      'frozen tokens of victim are 1000.0000000 FDT',
    );
    expect(describeCheck({ kind: 'paused', expected: true })).toBe('token is paused');
    expect(describeCheck({ kind: 'paused', expected: false })).toBe('token is not paused');
    expect(
      describeCheck({ kind: 'transferRejected', from: 'mule', to: 'mule2', amount: units(1), error: 'AddressFrozen' }),
    ).toBe('transfer 1.0000000 FDT mule → mule2 fails with AddressFrozen');
    expect(
      describeCheck({
        kind: 'transferFromRejected',
        spender: 'attacker',
        from: 'victim',
        to: 'mule2',
        amount: units(1),
        error: 'InsufficientFreeTokens',
      }),
    ).toBe('transfer_from by attacker of 1.0000000 FDT victim → mule2 fails with InsufficientFreeTokens');
    expect(describeCheck({ kind: 'transferAllowed', from: 'holderNew', to: 'mule2', amount: units(1) })).toBe(
      'transfer 1.0000000 FDT holderNew → mule2 succeeds',
    );
  });
});
