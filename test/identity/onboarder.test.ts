import { inspect } from 'node:util';
import { Keypair, StrKey, scValToNative, type xdr } from '@stellar/stellar-sdk';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { TxFailedError, type ChainPort, type InvokeSpec } from '../../src/core/chain-port.js';
import { addressVal, countryProfilesVal, i128Val, scToAddress, scToBigInt } from '../../src/core/scval.js';
import type { Deployment } from '../../src/core/types.js';
import type { LabeledReceipt } from '../../src/engine/runner.js';
import { buildClaimMessage, claimSigningPublicKeyHex } from '../../src/identity/claims.js';
import { WizardDevClaimsOnboarder } from '../../src/identity/onboarder.js';
import { createSimEnvironment, type SimEnvironment } from '../../src/sim/sim-chain.js';

const NOW = new Date('2026-12-18T12:00:00.000Z');
// floor(NOW / 1000) − 60: the onboarder back-dates created_at by one minute.
const CREATED_AT = 1_797_595_140n;
const SEVEN_DAYS = 7n * 86_400n;

type Call =
  | { readonly kind: 'deploy'; readonly signer: string; readonly wasmHashHex: string; readonly args: readonly xdr.ScVal[] }
  | { readonly kind: 'invoke'; readonly signer: string; readonly spec: InvokeSpec };

// Passes every call through to the simulated chain and records deploys and invokes in order.
function recording(chain: ChainPort, calls: Call[]): ChainPort {
  return {
    mode: chain.mode,
    latestLedger: () => chain.latestLedger(),
    fund: (address) => chain.fund(address),
    invoke: (signer, spec) => {
      calls.push({ kind: 'invoke', signer: signer.publicKey(), spec });
      return chain.invoke(signer, spec);
    },
    simulate: (source, spec) => chain.simulate(source, spec),
    getEvents: (query) => chain.getEvents(query),
    uploadWasm: (signer, wasm) => chain.uploadWasm(signer, wasm),
    deployContract: (signer, wasmHashHex, args) => {
      calls.push({ kind: 'deploy', signer: signer.publicKey(), wasmHashHex, args });
      return chain.deployContract(signer, wasmHashHex, args);
    },
  };
}

function arg(args: readonly xdr.ScVal[], index: number): xdr.ScVal {
  const value = args[index];
  if (value === undefined) {
    throw new Error(`missing argument ${index}`);
  }
  return value;
}

function bytesArg(args: readonly xdr.ScVal[], index: number): Buffer {
  const value = arg(args, index);
  const native: unknown = value.type === 'scvBytes' ? scValToNative(value) : null;
  if (!(native instanceof Uint8Array)) {
    throw new Error(`argument ${index} is ${value.type}, not bytes`);
  }
  return Buffer.from(native);
}

function nativeArg(args: readonly xdr.ScVal[], index: number, type: string): unknown {
  const value = arg(args, index);
  expect(value.type).toBe(type);
  return scValToNative(value);
}

function invokes(calls: readonly Call[]): InvokeSpec[] {
  return calls.flatMap((call) => (call.kind === 'invoke' ? [call.spec] : []));
}

function identityOf(receipts: readonly LabeledReceipt[]): string {
  const deployed = receipts[0]?.receipt.returnValue;
  if (deployed === undefined || deployed === null) {
    throw new Error('the deploy receipt carries no contract address');
  }
  return scToAddress(deployed);
}

async function fundedKeypair(chain: ChainPort): Promise<Keypair> {
  const keypair = Keypair.random();
  await chain.fund(keypair.publicKey());
  return keypair;
}

// Verifies an add_claim call: topic, scheme 101, issuer, Wizard-format signature and data, uri.
function expectSignedClaim(spec: InvokeSpec, deployment: Deployment, identity: string, topic: number, secretHex: string): void {
  expect(spec.contractId).toBe(identity);
  expect(spec.method).toBe('add_claim');
  expect(spec.args).toHaveLength(6);
  expect(nativeArg(spec.args, 0, 'scvU32')).toBe(topic);
  expect(nativeArg(spec.args, 1, 'scvU32')).toBe(101);
  expect(nativeArg(spec.args, 2, 'scvAddress')).toBe(deployment.contracts.claimIssuer);
  expect(nativeArg(spec.args, 5, 'scvString')).toBe('fire-drill://kyc');

  const signature = bytesArg(spec.args, 3);
  const data = bytesArg(spec.args, 4);
  expect(data).toHaveLength(16);
  expect(data.readBigUInt64BE(0)).toBe(CREATED_AT);
  expect(data.readBigUInt64BE(8)).toBe(CREATED_AT + SEVEN_DAYS);
  expect(signature).toHaveLength(96);
  const publicKey = signature.subarray(0, 32);
  expect(publicKey.toString('hex')).toBe(claimSigningPublicKeyHex(secretHex));
  const message = buildClaimMessage({
    networkPassphrase: deployment.networkPassphrase,
    claimIssuer: deployment.contracts.claimIssuer,
    identity,
    topic,
    nonce: 0,
    claimData: data,
  });
  const verifier = Keypair.fromPublicKey(StrKey.encodeEd25519PublicKey(publicKey));
  expect(verifier.verify(message, signature.subarray(32))).toBe(true);
}

let env: SimEnvironment;

function onboarderFor(chain: ChainPort, deployment: Deployment = env.deployment): WizardDevClaimsOnboarder {
  return new WizardDevClaimsOnboarder({
    chain,
    deployment,
    manager: env.signers.manager,
    claimSigningSecretHex: env.claimSigningSecretHex,
    now: () => NOW,
  });
}

beforeEach(async () => {
  env = await createSimEnvironment({ ledgerMs: 20 });
});

afterEach(() => {
  env.chain.close();
});

describe('WizardDevClaimsOnboarder', () => {
  it('deploys an identity owned by the actor, adds a signed claim and registers it with the manager', async () => {
    const calls: Call[] = [];
    const actor = await fundedKeypair(env.chain);
    const receipts = await onboarderFor(recording(env.chain, calls)).onboard(actor);

    expect(receipts.map((r) => [r.label, r.signer])).toEqual([
      ['deploy identity contract', 'actor'],
      ['add claim (topic 1)', 'actor'],
      ['register identity', 'manager'],
    ]);
    const ledgers = receipts.map((r) => r.receipt.ledger);
    expect(ledgers[1]).toBeGreaterThan(ledgers[0] ?? Number.POSITIVE_INFINITY);
    expect(ledgers[2]).toBeGreaterThan(ledgers[1] ?? Number.POSITIVE_INFINITY);

    const identity = identityOf(receipts);
    expect(StrKey.isValidContract(identity)).toBe(true);
    const actorAddress = actor.publicKey();
    const manager = env.signers.manager.publicKey();
    expect(calls.map((call) => [call.kind, call.signer])).toEqual([
      ['deploy', actorAddress],
      ['invoke', actorAddress],
      ['invoke', manager],
    ]);
    const deploy = calls[0];
    if (deploy?.kind !== 'deploy') {
      throw new Error('first call must deploy the identity contract');
    }
    expect(deploy.wasmHashHex).toBe(env.deployment.onboarding.identityWasmHash);
    expect(deploy.args.map((value) => value.toXDR('base64'))).toEqual([addressVal(actorAddress).toXDR('base64')]);

    const [claim, register] = invokes(calls);
    if (claim === undefined || register === undefined) {
      throw new Error('expected add_claim and add_identity_country_data');
    }
    expectSignedClaim(claim, env.deployment, identity, 1, env.claimSigningSecretHex);
    expect(register.contractId).toBe(env.deployment.contracts.identityRegistryStorage);
    expect(register.method).toBe('add_identity_country_data');
    expect(register.args.map((value) => value.toXDR('base64'))).toEqual([
      addressVal(actorAddress).toXDR('base64'),
      addressVal(identity).toXDR('base64'),
      countryProfilesVal(756).toXDR('base64'),
      addressVal(manager).toXDR('base64'),
    ]);

    const stored = await env.chain.simulate(actorAddress, {
      contractId: env.deployment.contracts.identityRegistryStorage,
      method: 'stored_identity',
      args: [addressVal(actorAddress)],
    });
    if (!stored.ok || stored.returnValue === null) {
      throw new Error('stored_identity should return the identity contract');
    }
    expect(scToAddress(stored.returnValue)).toBe(identity);
  });

  it('makes onboarded actors able to receive minted tokens and transfer to each other', async () => {
    const { token } = env.deployment.contracts;
    const minter = env.signers.minter;
    const [alice, bob, carol] = await Promise.all([fundedKeypair(env.chain), fundedKeypair(env.chain), fundedKeypair(env.chain)]);
    const onboarder = onboarderFor(env.chain);
    await Promise.all([onboarder.onboard(alice), onboarder.onboard(bob)]);

    await env.chain.invoke(minter, {
      contractId: token,
      method: 'mint',
      args: [addressVal(alice.publicKey()), i128Val(1_000_000_000n), addressVal(minter.publicKey())],
    });
    await env.chain.invoke(alice, {
      contractId: token,
      method: 'transfer',
      args: [addressVal(alice.publicKey()), addressVal(bob.publicKey()), i128Val(400_000_000n)],
    });
    const balanceOf = async (who: Keypair): Promise<bigint> => {
      const result = await env.chain.simulate(who.publicKey(), {
        contractId: token,
        method: 'balance',
        args: [addressVal(who.publicKey())],
      });
      if (!result.ok || result.returnValue === null) {
        throw new Error('balance read failed');
      }
      return scToBigInt(result.returnValue);
    };
    expect(await balanceOf(alice)).toBe(600_000_000n);
    expect(await balanceOf(bob)).toBe(400_000_000n);

    // carol is funded but never onboarded: the token's identity check refuses her (IdentityNotFound).
    const refused = await env.chain
      .invoke(alice, {
        contractId: token,
        method: 'transfer',
        args: [addressVal(alice.publicKey()), addressVal(carol.publicKey()), i128Val(1n)],
      })
      .then(
        () => null,
        (error: unknown) => error,
      );
    expect(refused).toBeInstanceOf(TxFailedError);
    expect(refused instanceof TxFailedError ? refused.errorCode : null).toBe(321);
  });

  it('adds one signed claim per configured claim topic, in order', async () => {
    const calls: Call[] = [];
    const deployment: Deployment = {
      ...env.deployment,
      onboarding: { ...env.deployment.onboarding, claimTopics: [1, 7] },
    };
    const actor = await fundedKeypair(env.chain);
    const receipts = await onboarderFor(recording(env.chain, calls), deployment).onboard(actor);
    expect(receipts.map((r) => r.label)).toEqual([
      'deploy identity contract',
      'add claim (topic 1)',
      'add claim (topic 7)',
      'register identity',
    ]);
    const identity = identityOf(receipts);
    const claims = invokes(calls).filter((spec) => spec.method === 'add_claim');
    expect(claims).toHaveLength(2);
    const [first, second] = claims;
    if (first === undefined || second === undefined) {
      throw new Error('expected two add_claim calls');
    }
    expectSignedClaim(first, deployment, identity, 1, env.claimSigningSecretHex);
    expectSignedClaim(second, deployment, identity, 7, env.claimSigningSecretHex);
  });

  it('rejects an invalid claim-signing secret at construction without echoing it', () => {
    const bad = `zz${env.claimSigningSecretHex.slice(2)}`;
    let message = '';
    try {
      new WizardDevClaimsOnboarder({
        chain: env.chain,
        deployment: env.deployment,
        manager: env.signers.manager,
        claimSigningSecretHex: bad,
        now: () => NOW,
      });
    } catch (error) {
      message = error instanceof Error ? error.message : String(error);
    }
    expect(message).toBe('claim signing secret must be 64 hex characters (a 32-byte Ed25519 seed)');
    expect(message).not.toContain(bad.slice(2, 18));
  });

  it('keeps the claim-signing secret out of its enumerable and inspectable state', () => {
    const onboarder = onboarderFor(env.chain);
    expect(Object.values(onboarder)).not.toContain(env.claimSigningSecretHex);
    expect(inspect(onboarder, { depth: 0, showHidden: true })).not.toContain(env.claimSigningSecretHex);
  });

  it('rejects when the actor cannot sign (unfunded account)', async () => {
    const stranger = Keypair.random();
    const failure = await onboarderFor(env.chain)
      .onboard(stranger)
      .then(
        () => null,
        (error: unknown) => error,
      );
    expect(failure).toBeInstanceOf(TxFailedError);
    expect(failure instanceof Error ? failure.message : '').toContain('account not found');
  });
});
