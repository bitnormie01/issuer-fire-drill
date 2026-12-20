import { Keypair, StrKey } from '@stellar/stellar-sdk';
import { describe, expect, it } from 'vitest';
import type { ChainPort, InvokeSpec, TxReceipt } from '../../src/core/chain-port.js';
import { scToBigInt } from '../../src/core/scval.js';
import { setupClaimIssuer } from '../../src/provision/identity-setup.js';

interface Deferred<T> {
  readonly promise: Promise<T>;
  readonly resolve: (value: T) => void;
  readonly reject: (reason: Error) => void;
}

function deferred<T>(): Deferred<T> {
  // Node >=22.13 ships Promise.withResolvers, but the project's ES2023 type surface does not include it.
  let resolve!: (value: T) => void;
  let reject!: (reason: Error) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function receipt(hash: string, ledger: number): TxReceipt {
  return { hash, ledger, closedAt: ledger * 5, returnValue: null };
}

const admin = Keypair.fromPublicKey(StrKey.encodeEd25519PublicKey(new Uint8Array(32).fill(1)));
const manager = Keypair.fromPublicKey(StrKey.encodeEd25519PublicKey(new Uint8Array(32).fill(2)));
const ctiId = StrKey.encodeContract(new Uint8Array(32).fill(3));
const claimIssuer = StrKey.encodeContract(new Uint8Array(32).fill(4));
const deployed = receipt('fake-deploy', 1);
const trusted = receipt('fake-trust', 2);
const firstAllowed = receipt('fake-allow-1', 3);
const secondAllowed = receipt('fake-allow-7', 4);

function fixture() {
  const trustStarted = deferred<void>();
  const trust = deferred<TxReceipt>();
  const allowStarted = deferred<void>();
  const firstAllow = deferred<TxReceipt>();
  const calls: { signer: string; method: string; contract: string; topic?: number }[] = [];
  function notUsed(): never {
    throw new Error('unexpected call to fixture ChainPort');
  }
  function invoke(signer: Keypair, spec: InvokeSpec): Promise<TxReceipt> {
    const topicValue = spec.method === 'allow_key' ? spec.args[2] : undefined;
    const topic = topicValue === undefined ? undefined : Number(scToBigInt(topicValue));
    calls.push({
      signer: signer.publicKey(),
      method: spec.method,
      contract: spec.contractId,
      ...(topic === undefined ? {} : { topic }),
    });
    if (spec.method === 'add_trusted_issuer') {
      trustStarted.resolve(undefined);
      return trust.promise;
    }
    if (spec.method === 'allow_key' && topic === 1) {
      allowStarted.resolve(undefined);
      return firstAllow.promise;
    }
    if (spec.method === 'allow_key' && topic === 7) return Promise.resolve(secondAllowed);
    return notUsed();
  }
  const chain: ChainPort = {
    mode: 'simulated',
    latestLedger: notUsed,
    fund: notUsed,
    invoke,
    simulate: notUsed,
    getEvents: notUsed,
    uploadWasm: async (_signer, bytes) => bytes[0] === 1 ? 'fake-claim-issuer-wasm' : 'fake-identity-wasm',
    deployContract: async () => ({ contractId: claimIssuer, receipt: deployed }),
  };
  const result = setupClaimIssuer({
    chain, admin, manager, ctiId,
    // Inert deterministic fixture; no signer is used to sign and no RPC goes out.
    claimSigningSecretHex: '00'.repeat(32),
    claimIssuerWasm: Uint8Array.of(1),
    identityWasm: Uint8Array.of(2),
    claimTopics: [1, 7],
  });
  return { calls, trustStarted, trust, allowStarted, firstAllow, result };
}

describe('claim issuer trust barrier', () => {
  it('waits for the trust receipt before allowing either topic, then waits for each allow receipt in order', async () => {
    const f = fixture();
    await f.trustStarted.promise;
    const callsWhileWaitingForTrust = f.calls.slice();
    f.trust.resolve(trusted);
    await f.allowStarted.promise;
    const callsWhileWaitingForFirstAllow = f.calls.slice();
    f.firstAllow.resolve(firstAllowed);
    expect(await f.result).toEqual({
      claimIssuer, identityWasmHash: 'fake-identity-wasm',
      receipts: [deployed, trusted, firstAllowed, secondAllowed],
    });
    expect(callsWhileWaitingForTrust).toEqual([
      { signer: manager.publicKey(), method: 'add_trusted_issuer', contract: ctiId },
    ]);
    const first = { signer: admin.publicKey(), method: 'allow_key', contract: claimIssuer, topic: 1 };
    expect(callsWhileWaitingForFirstAllow).toEqual([...callsWhileWaitingForTrust, first]);
    expect(f.calls).toEqual([...callsWhileWaitingForFirstAllow, { ...first, topic: 7 }]);
  });

  it('propagates trust rejection without starting any key allowance', async () => {
    const f = fixture();
    const failure = new Error('example trust transaction rejected');
    const rejected = expect(f.result).rejects.toBe(failure);
    await f.trustStarted.promise;
    f.trust.reject(failure);
    await rejected;
    // Settle the fake call even when running against the pre-fix implementation.
    f.firstAllow.resolve(firstAllowed);
    expect(f.calls.map((call) => call.method)).toEqual(['add_trusted_issuer']);
  });
});
