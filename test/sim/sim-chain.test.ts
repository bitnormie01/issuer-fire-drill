import { createHash } from 'node:crypto';
import { Keypair, StrKey } from '@stellar/stellar-sdk';
import { afterEach, describe, expect, it } from 'vitest';
import { TxFailedError, type InvokeSpec } from '../../src/core/chain-port.js';
import {
  addressVal,
  boolVal,
  bytesVal,
  countryProfilesVal,
  i128Val,
  scToAddress,
  scToBigInt,
  stringVal,
  topicFilterSegment,
  u32Val,
} from '../../src/core/scval.js';
import { TESTNET_PASSPHRASE } from '../../src/core/types.js';
import { RwaModel, type RwaModelConfig } from '../../src/sim/rwa-model.js';
import { SimChain, createSimEnvironment, type SimEnvironment } from '../../src/sim/sim-chain.js';

const open: SimChain[] = [];

afterEach(() => {
  for (const chain of open.splice(0)) {
    chain.close();
  }
});

function sha256Hex(input: string | Uint8Array): string {
  return createHash('sha256').update(input).digest('hex');
}

async function environment(): Promise<SimEnvironment> {
  const env = await createSimEnvironment({ ledgerMs: 20 });
  open.push(env.chain);
  return env;
}

function tokenCall(env: SimEnvironment, method: string, args: InvokeSpec['args']): InvokeSpec {
  return { contractId: env.deployment.contracts.token, method, args };
}

async function onboard(env: SimEnvironment): Promise<Keypair> {
  const actor = Keypair.random();
  const address = actor.publicKey();
  await env.chain.fund(address);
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
  return actor;
}

async function mint(env: SimEnvironment, to: Keypair, amount: bigint): Promise<void> {
  const minter = env.signers.minter;
  await env.chain.invoke(
    minter,
    tokenCall(env, 'mint', [addressVal(to.publicKey()), i128Val(amount), addressVal(minter.publicKey())]),
  );
}

async function balanceOf(env: SimEnvironment, who: Keypair): Promise<bigint> {
  const result = await env.chain.simulate(who.publicKey(), tokenCall(env, 'balance', [addressVal(who.publicKey())]));
  if (!result.ok || result.returnValue === null) {
    throw new Error('balance read failed');
  }
  return scToBigInt(result.returnValue);
}

describe('createSimEnvironment', () => {
  it('provisions a simulated Wizard deployment with one funded key per role', async () => {
    const env = await environment();
    const { deployment, signers, chain } = env;
    expect(chain.mode).toBe('simulated');
    expect(deployment.network).toBe('simulated');
    expect(deployment.rpcUrl).toBe('sim://local');
    expect(deployment.networkPassphrase).toBe(TESTNET_PASSPHRASE);
    expect(deployment.token).toEqual({ name: 'Fire Drill Test Token', symbol: 'FDT', decimals: 7 });
    expect(deployment.source.kind).toBe('simulated');
    expect(deployment.source.wizardCliVersion).toBeNull();
    expect(deployment.contracts.token).toBe(
      StrKey.encodeContract(createHash('sha256').update('sim-token').digest()),
    );
    for (const id of Object.values(deployment.contracts)) {
      expect(StrKey.isValidContract(id)).toBe(true);
    }
    expect(deployment.roles.partialFreezer).toEqual({
      address: signers.partialFreezer.publicKey(),
      secretEnv: 'SIM_PARTIAL_FREEZER',
    });
    expect(deployment.roles.forcedTransfer.secretEnv).toBe('SIM_FORCED_TRANSFER');
    expect(deployment.roles.admin.address).toBe(signers.admin.publicKey());
    expect(deployment.onboarding).toEqual({
      kind: 'wizard-dev-claims',
      claimTopics: [1],
      claimSigningSecretEnv: 'SIM_CLAIM_SIGNING_SECRET_HEX',
      identityWasmHash: sha256Hex('sim-identity-wasm'),
      countryCode: 756,
    });
    expect(env.claimSigningSecretHex).toMatch(/^[0-9a-f]{64}$/);
  });

  it('allows the claim-signing key on the claim issuer for topic 1', async () => {
    const env = await environment();
    const publicKey = Keypair.fromRawEd25519Seed(Buffer.from(env.claimSigningSecretHex, 'hex')).rawPublicKey();
    const again = await env.chain.simulate(env.signers.admin.publicKey(), {
      contractId: env.deployment.contracts.claimIssuer,
      method: 'allow_key',
      args: [bytesVal(publicKey), addressVal(env.deployment.contracts.claimTopicsAndIssuers), u32Val(1)],
    });
    expect(again.ok).toBe(false);
    expect(again.ok ? null : again.errorCode).toBe(352);
  });
});

describe('SimChain ledgers', () => {
  it('starts at firstLedger and closes a ledger every ledgerMs', async () => {
    const config: RwaModelConfig = {
      tokenId: StrKey.encodeContract(Buffer.alloc(32, 1)),
      irsId: StrKey.encodeContract(Buffer.alloc(32, 2)),
      ctiId: StrKey.encodeContract(Buffer.alloc(32, 3)),
      identityVerifierId: StrKey.encodeContract(Buffer.alloc(32, 4)),
      complianceId: StrKey.encodeContract(Buffer.alloc(32, 5)),
      admin: Keypair.random().publicKey(),
      manager: Keypair.random().publicKey(),
      tokenRoles: {
        minter: Keypair.random().publicKey(),
        freezer: Keypair.random().publicKey(),
        partialFreezer: Keypair.random().publicKey(),
        forcedTransfer: Keypair.random().publicKey(),
        recovery: Keypair.random().publicKey(),
        pauser: Keypair.random().publicKey(),
      },
    };
    const chain = new SimChain(new RwaModel(config), { ledgerMs: 20, firstLedger: 500 });
    open.push(chain);
    expect(await chain.latestLedger()).toBe(500);
    await new Promise((resolve) => setTimeout(resolve, 120));
    expect(await chain.latestLedger()).toBeGreaterThan(500);
  });

  it('rejects transactions from accounts that were never funded', async () => {
    const env = await environment();
    const stranger = Keypair.random();
    const attempt = env.chain.invoke(stranger, tokenCall(env, 'paused', []));
    await expect(attempt).rejects.toBeInstanceOf(TxFailedError);
    await expect(env.chain.invoke(stranger, tokenCall(env, 'paused', []))).rejects.toThrow(/account not found/);
  });

  it('applies one transaction per signer per ledger, in submission order', async () => {
    const env = await environment();
    const target = Keypair.random().publicKey();
    const freezer = env.signers.freezer;
    const pauser = env.signers.pauser;
    const freezeArgs = [addressVal(target), boolVal(true), addressVal(freezer.publicKey())];
    const first = env.chain.invoke(freezer, tokenCall(env, 'set_address_frozen', freezeArgs));
    const second = env.chain.invoke(freezer, tokenCall(env, 'set_address_frozen', freezeArgs));
    const other = env.chain.invoke(pauser, tokenCall(env, 'pause', [addressVal(pauser.publicKey())]));
    const [r1, r2, r3] = await Promise.all([first, second, other]);
    expect(r3.ledger).toBe(r1.ledger);
    expect(r2.ledger).toBe(r1.ledger + 1);
    expect(r1.closedAt).toBe(1_800_000_000 + r1.ledger * 5);
    expect(r1.hash).toBe(sha256Hex(`${r1.ledger}:0:set_address_frozen:${freezer.publicKey()}`));
    expect(r3.hash).toBe(sha256Hex(`${r3.ledger}:1:pause:${pauser.publicKey()}`));
    expect(r1.returnValue).toBeNull();
  });

  it('rejects a failing simulation immediately with the contract error code', async () => {
    const env = await environment();
    const pauser = env.signers.pauser;
    const attempt = env.chain.invoke(
      pauser,
      tokenCall(env, 'set_address_frozen', [addressVal(pauser.publicKey()), boolVal(true), addressVal(pauser.publicKey())]),
    );
    const error: unknown = await attempt.catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(TxFailedError);
    if (!(error instanceof TxFailedError)) {
      throw new Error('expected TxFailedError');
    }
    expect(error.errorCode).toBe(2000);
    expect(error.hash).toBeNull();
    expect(error.ledger).toBeNull();
    expect(error.message).toContain('Error(Contract, #2000)');
  });

  it('fails a transaction at ledger close when an earlier one in the ledger invalidates it', async () => {
    const env = await environment();
    const holder = await onboard(env);
    const other = await onboard(env);
    await mint(env, holder, 10n);
    const forced = env.signers.forcedTransfer;
    const partial = env.signers.partialFreezer;
    const seize = env.chain.invoke(
      forced,
      tokenCall(env, 'forced_transfer', [
        addressVal(holder.publicKey()),
        addressVal(other.publicKey()),
        i128Val(10n),
        addressVal(forced.publicKey()),
      ]),
    );
    const lock = env.chain.invoke(
      partial,
      tokenCall(env, 'freeze_partial_tokens', [addressVal(holder.publicKey()), i128Val(10n), addressVal(partial.publicKey())]),
    );
    const seized = await seize;
    const error: unknown = await lock.catch((caught: unknown) => caught);
    if (!(error instanceof TxFailedError)) {
      throw new Error('expected TxFailedError');
    }
    expect(error.errorCode).toBe(300);
    expect(error.ledger).toBe(seized.ledger);
    expect(error.hash).toMatch(/^[0-9a-f]{64}$/);
    expect(await balanceOf(env, other)).toBe(10n);
  });
});

describe('SimChain simulate', () => {
  it('returns values and errors without changing state', async () => {
    const env = await environment();
    const holder = await onboard(env);
    const other = await onboard(env);
    await mint(env, holder, 50n);
    const transfer = tokenCall(env, 'transfer', [addressVal(holder.publicKey()), addressVal(other.publicKey()), i128Val(20n)]);
    const ok = await env.chain.simulate(holder.publicKey(), transfer);
    expect(ok.ok).toBe(true);
    expect(ok.latestLedger).toBe(await env.chain.latestLedger());
    expect(await balanceOf(env, holder)).toBe(50n);
    const tooMuch = tokenCall(env, 'transfer', [addressVal(holder.publicKey()), addressVal(other.publicKey()), i128Val(51n)]);
    const failed = await env.chain.simulate(holder.publicKey(), tooMuch);
    expect(failed.ok).toBe(false);
    expect(failed.ok ? null : failed.errorCode).toBe(303);
    expect(failed.ok ? '' : failed.message).toContain('Error(Contract, #303)');
  });

  it('simulates from accounts that were never funded', async () => {
    const env = await environment();
    const stranger = Keypair.random().publicKey();
    const result = await env.chain.simulate(stranger, tokenCall(env, 'paused', []));
    expect(result.ok).toBe(true);
  });
});

describe('SimChain events', () => {
  it('records transfer events and filters them by contract, topics and start ledger', async () => {
    const env = await environment();
    const holder = await onboard(env);
    const other = await onboard(env);
    await mint(env, holder, 10n);
    const receipt = await env.chain.invoke(
      holder,
      tokenCall(env, 'transfer', [addressVal(holder.publicKey()), addressVal(other.publicKey()), i128Val(3n)]),
    );
    const token = env.deployment.contracts.token;
    const transfer = topicFilterSegment('transfer');
    const all = await env.chain.getEvents({ contractId: token, topics: [[transfer, '*', '*']], startLedger: 1 });
    expect(all.events).toHaveLength(1);
    const [event] = all.events;
    expect(event?.id).toBe(`${String(receipt.ledger).padStart(10, '0')}-0000`);
    expect(event?.ledger).toBe(receipt.ledger);
    expect(event?.txHash).toBe(receipt.hash);
    expect(event?.contractId).toBe(token);
    expect(event?.ledgerClosedAt).toBe(new Date(receipt.closedAt * 1000).toISOString());
    expect(event?.topic[1] === undefined ? null : scToAddress(event.topic[1])).toBe(holder.publicKey());
    expect(event === undefined ? null : scToBigInt(event.value)).toBe(3n);
    expect(all.latestLedger).toBeGreaterThanOrEqual(receipt.ledger);

    const fromHolder = addressVal(holder.publicKey()).toXDR('base64');
    const fromOther = addressVal(other.publicKey()).toXDR('base64');
    const count = async (topics: readonly (readonly string[])[], startLedger = 1, contractId = token): Promise<number> =>
      (await env.chain.getEvents({ contractId, topics, startLedger })).events.length;
    expect(await count([[transfer, fromHolder, '*']])).toBe(1);
    expect(await count([[transfer, fromOther, '*']])).toBe(0);
    expect(await count([[transfer, '*']])).toBe(0);
    expect(await count([[topicFilterSegment('mint'), '*', '*']])).toBe(0);
    expect(await count([[transfer, fromOther, '*'], [transfer, '*', '*']])).toBe(1);
    expect(await count([[transfer, '*', '*']], receipt.ledger + 1)).toBe(0);
    expect(await count([[transfer, '*', '*']], 1, env.deployment.contracts.compliance)).toBe(0);
  });
});

describe('SimChain wasm and deploys', () => {
  it('returns the sha256 of uploaded wasm and deploys with deterministic ids', async () => {
    const env = await environment();
    const deployer = Keypair.random();
    await env.chain.fund(deployer.publicKey());
    const hash = await env.chain.uploadWasm(deployer, Buffer.from('sim-identity-wasm'));
    expect(hash).toBe(env.deployment.onboarding.identityWasmHash);
    const deployed = await env.chain.deployContract(deployer, hash, [addressVal(deployer.publicKey())]);
    expect(StrKey.isValidContract(deployed.contractId)).toBe(true);
    expect(deployed.receipt.returnValue === null ? null : scToAddress(deployed.receipt.returnValue)).toBe(
      deployed.contractId,
    );
    await expect(env.chain.deployContract(deployer, 'cc'.repeat(32), [addressVal(deployer.publicKey())])).rejects.toBeInstanceOf(
      TxFailedError,
    );
  });

  it('derives deploy ids from sim-contract-<n>', async () => {
    const config: RwaModelConfig = {
      tokenId: StrKey.encodeContract(Buffer.alloc(32, 1)),
      irsId: StrKey.encodeContract(Buffer.alloc(32, 2)),
      ctiId: StrKey.encodeContract(Buffer.alloc(32, 3)),
      identityVerifierId: StrKey.encodeContract(Buffer.alloc(32, 4)),
      complianceId: StrKey.encodeContract(Buffer.alloc(32, 5)),
      admin: Keypair.random().publicKey(),
      manager: Keypair.random().publicKey(),
      tokenRoles: {
        minter: Keypair.random().publicKey(),
        freezer: Keypair.random().publicKey(),
        partialFreezer: Keypair.random().publicKey(),
        forcedTransfer: Keypair.random().publicKey(),
        recovery: Keypair.random().publicKey(),
        pauser: Keypair.random().publicKey(),
      },
    };
    const model = new RwaModel(config);
    const chain = new SimChain(model, { ledgerMs: 20 });
    open.push(chain);
    const deployer = Keypair.random();
    await chain.fund(deployer.publicKey());
    const hash = await chain.uploadWasm(deployer, new Uint8Array([1, 2, 3]));
    expect(hash).toBe(sha256Hex(new Uint8Array([1, 2, 3])));
    model.registerWasm(hash, 'claimIssuer');
    const first = await chain.deployContract(deployer, hash, [addressVal(deployer.publicKey())]);
    const second = await chain.deployContract(deployer, hash, [addressVal(deployer.publicKey())]);
    expect(first.contractId).toBe(StrKey.encodeContract(createHash('sha256').update('sim-contract-1').digest()));
    expect(second.contractId).toBe(StrKey.encodeContract(createHash('sha256').update('sim-contract-2').digest()));
    expect(second.receipt.ledger).toBe(first.receipt.ledger + 1);
  });
});

describe('SimChain close', () => {
  it('stops the ledger clock and rejects new transactions', async () => {
    const env = await environment();
    env.chain.close();
    const stopped = await env.chain.latestLedger();
    await new Promise((resolve) => setTimeout(resolve, 60));
    expect(await env.chain.latestLedger()).toBe(stopped);
    await expect(
      env.chain.invoke(env.signers.pauser, tokenCall(env, 'pause', [addressVal(env.signers.pauser.publicKey())])),
    ).rejects.toThrow(/chain closed/);
  });
});
