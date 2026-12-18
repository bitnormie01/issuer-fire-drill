import { createHash } from 'node:crypto';
import { Keypair, StrKey, type xdr } from '@stellar/stellar-sdk';
import { describe, expect, it } from 'vitest';
import {
  addressVal,
  boolVal,
  bytesVal,
  countryProfilesVal,
  i128Val,
  scToAddress,
  scToBigInt,
  scToBool,
  scToSymbol,
  stringVal,
  u32Val,
  u32VecVal,
} from '../../src/core/scval.js';
import { RwaModel, SimContractError, type RwaModelConfig } from '../../src/sim/rwa-model.js';

const IDENTITY_WASM = 'aa'.repeat(32);
const CLAIM_ISSUER_WASM = 'bb'.repeat(32);

function contractId(name: string): string {
  return StrKey.encodeContract(createHash('sha256').update(name).digest());
}

function account(): string {
  return Keypair.random().publicKey();
}

function u32be(value: number): Buffer {
  const out = Buffer.alloc(4);
  out.writeUInt32BE(value);
  return out;
}

class Harness {
  readonly config: RwaModelConfig;
  readonly model: RwaModel;
  readonly claimIssuer = contractId('claim-issuer');
  private identityCounter = 0;

  constructor() {
    this.config = {
      tokenId: contractId('token'),
      irsId: contractId('irs'),
      ctiId: contractId('cti'),
      identityVerifierId: contractId('verifier'),
      complianceId: contractId('compliance'),
      admin: account(),
      manager: account(),
      tokenRoles: {
        minter: account(),
        freezer: account(),
        partialFreezer: account(),
        forcedTransfer: account(),
        recovery: account(),
        pauser: account(),
      },
    };
    this.model = new RwaModel(this.config);
    this.model.registerWasm(IDENTITY_WASM, 'identity');
    this.model.registerWasm(CLAIM_ISSUER_WASM, 'claimIssuer');
    const { admin, manager, ctiId } = this.config;
    this.model.deploy(admin, CLAIM_ISSUER_WASM, [addressVal(admin)], this.claimIssuer);
    this.model.invoke(manager, ctiId, 'add_claim_topic', [u32Val(1), addressVal(manager)]);
    this.model.invoke(manager, ctiId, 'add_trusted_issuer', [
      addressVal(this.claimIssuer),
      u32VecVal([1]),
      addressVal(manager),
    ]);
    this.model.invoke(admin, this.claimIssuer, 'allow_key', [
      bytesVal(new Uint8Array(32).fill(9)),
      addressVal(ctiId),
      u32Val(1),
    ]);
  }

  get roles(): RwaModelConfig['tokenRoles'] {
    return this.config.tokenRoles;
  }

  deployIdentity(owner: string): string {
    this.identityCounter += 1;
    const id = contractId(`identity-${this.identityCounter}`);
    this.model.deploy(owner, IDENTITY_WASM, [addressVal(owner)], id);
    return id;
  }

  addClaim(owner: string, identity: string): xdr.ScVal | null {
    return this.model.invoke(owner, identity, 'add_claim', [
      u32Val(1),
      u32Val(101),
      addressVal(this.claimIssuer),
      bytesVal(new Uint8Array(96)),
      bytesVal(new Uint8Array(16)),
      stringVal('fire-drill://kyc'),
    ]).returnValue;
  }

  register(holder: string, identity: string): void {
    const { manager, irsId } = this.config;
    this.model.invoke(manager, irsId, 'add_identity_country_data', [
      addressVal(holder),
      addressVal(identity),
      countryProfilesVal(756),
      addressVal(manager),
    ]);
  }

  onboard(): string {
    const holder = account();
    const identity = this.deployIdentity(holder);
    this.addClaim(holder, identity);
    this.register(holder, identity);
    return holder;
  }

  token(invoker: string, method: string, args: readonly xdr.ScVal[]): xdr.ScVal | null {
    return this.model.invoke(invoker, this.config.tokenId, method, args).returnValue;
  }

  irs(invoker: string, method: string, args: readonly xdr.ScVal[]): xdr.ScVal | null {
    return this.model.invoke(invoker, this.config.irsId, method, args).returnValue;
  }

  mint(to: string, amount: bigint): void {
    const minter = this.roles.minter;
    this.token(minter, 'mint', [addressVal(to), i128Val(amount), addressVal(minter)]);
  }

  transfer(from: string, to: string, amount: bigint): void {
    this.token(from, 'transfer', [addressVal(from), addressVal(to), i128Val(amount)]);
  }

  freeze(user: string, freeze: boolean): void {
    const freezer = this.roles.freezer;
    this.token(freezer, 'set_address_frozen', [addressVal(user), boolVal(freeze), addressVal(freezer)]);
  }

  freezePartial(user: string, amount: bigint): void {
    const operator = this.roles.partialFreezer;
    this.token(operator, 'freeze_partial_tokens', [addressVal(user), i128Val(amount), addressVal(operator)]);
  }

  forced(from: string, to: string, amount: bigint): void {
    const operator = this.roles.forcedTransfer;
    this.token(operator, 'forced_transfer', [addressVal(from), addressVal(to), i128Val(amount), addressVal(operator)]);
  }

  pause(paused: boolean): void {
    const pauser = this.roles.pauser;
    this.token(pauser, paused ? 'pause' : 'unpause', [addressVal(pauser)]);
  }

  recoverIdentity(oldAccount: string, newAccount: string): void {
    const { manager } = this.config;
    this.irs(manager, 'recover_identity', [addressVal(oldAccount), addressVal(newAccount), addressVal(manager)]);
  }

  recoverBalance(oldAccount: string, newAccount: string): boolean {
    const operator = this.roles.recovery;
    const result = this.token(operator, 'recover_balance', [
      addressVal(oldAccount),
      addressVal(newAccount),
      addressVal(operator),
    ]);
    if (result === null) {
      throw new Error('recover_balance returned nothing');
    }
    return scToBool(result);
  }

  balance(user: string): bigint {
    return readBigInt(this.token(user, 'balance', [addressVal(user)]));
  }

  frozenTokens(user: string): bigint {
    return readBigInt(this.token(user, 'get_frozen_tokens', [addressVal(user)]));
  }

  isFrozen(user: string): boolean {
    const value = this.token(user, 'is_frozen', [addressVal(user)]);
    if (value === null) {
      throw new Error('is_frozen returned nothing');
    }
    return scToBool(value);
  }
}

function readBigInt(value: xdr.ScVal | null): bigint {
  if (value === null) {
    throw new Error('expected a value');
  }
  return scToBigInt(value);
}

function errorCode(action: () => unknown): number | null | 'none' {
  try {
    action();
    return 'none';
  } catch (error) {
    if (error instanceof SimContractError) {
      return error.code;
    }
    throw error;
  }
}

describe('SimContractError', () => {
  it('formats contract and auth errors like the host', () => {
    const contract = new SimContractError(302, 'frozen');
    expect(contract.message).toBe('Error(Contract, #302) frozen');
    expect(contract.code).toBe(302);
    expect(contract.name).toBe('SimContractError');
    const auth = new SimContractError(null, 'missing auth');
    expect(auth.message).toBe('Error(Auth, InvalidAction) missing auth');
    expect(auth.code).toBeNull();
  });
});

describe('RwaModel token reads', () => {
  it('starts empty and unpaused', () => {
    const h = new Harness();
    const user = account();
    expect(h.balance(user)).toBe(0n);
    expect(h.frozenTokens(user)).toBe(0n);
    expect(h.isFrozen(user)).toBe(false);
    const paused = h.token(user, 'paused', []);
    expect(paused === null ? null : scToBool(paused)).toBe(false);
  });

  it('rejects unknown contracts and methods with an auth-style error', () => {
    const h = new Harness();
    expect(errorCode(() => h.token(account(), 'burn_everything', []))).toBeNull();
    expect(errorCode(() => h.model.invoke(account(), contractId('nowhere'), 'balance', []))).toBeNull();
    expect(() => h.token(account(), 'burn_everything', [])).toThrow(/unknown contract\/method/);
  });
});

describe('RwaModel mint', () => {
  it('mints to a verified holder when signed by the minter', () => {
    const h = new Harness();
    const holder = h.onboard();
    h.mint(holder, 1000n);
    expect(h.balance(holder)).toBe(1000n);
  });

  it('enforces the minter role and operator auth', () => {
    const h = new Harness();
    const holder = h.onboard();
    const stranger = account();
    expect(errorCode(() => h.token(stranger, 'mint', [addressVal(holder), i128Val(1n), addressVal(stranger)]))).toBe(2000);
    const minter = h.roles.minter;
    expect(errorCode(() => h.token(stranger, 'mint', [addressVal(holder), i128Val(1n), addressVal(minter)]))).toBeNull();
  });

  it('checks pause, address freeze and identity of the recipient', () => {
    const h = new Harness();
    const holder = h.onboard();
    expect(errorCode(() => h.mint(account(), 1n))).toBe(321);
    const unclaimed = account();
    h.register(unclaimed, h.deployIdentity(unclaimed));
    expect(errorCode(() => h.mint(unclaimed, 1n))).toBe(304);
    h.freeze(holder, true);
    expect(errorCode(() => h.mint(holder, 1n))).toBe(302);
    h.pause(true);
    expect(errorCode(() => h.mint(holder, 1n))).toBe(1000);
  });
});

describe('RwaModel transfer validation order', () => {
  it('moves tokens and emits a transfer event', () => {
    const h = new Harness();
    const from = h.onboard();
    const to = h.onboard();
    h.mint(from, 100n);
    const result = h.model.invoke(from, h.config.tokenId, 'transfer', [addressVal(from), addressVal(to), i128Val(40n)]);
    expect(result.returnValue).toBeNull();
    expect(result.events).toHaveLength(1);
    const [event] = result.events;
    expect(event?.contractId).toBe(h.config.tokenId);
    expect(event?.topic.map((t, i) => (i === 0 ? scToSymbol(t) : scToAddress(t)))).toEqual(['transfer', from, to]);
    expect(event === undefined ? null : scToBigInt(event.value)).toBe(40n);
    expect(h.balance(from)).toBe(60n);
    expect(h.balance(to)).toBe(40n);
  });

  it('requires the sender to authorize', () => {
    const h = new Harness();
    const from = h.onboard();
    const to = h.onboard();
    h.mint(from, 100n);
    expect(errorCode(() => h.token(to, 'transfer', [addressVal(from), addressVal(to), i128Val(1n)]))).toBeNull();
  });

  it('checks paused, then frozen, then free balance, then identity', () => {
    const h = new Harness();
    const from = h.onboard();
    const to = h.onboard();
    const stranger = account();
    h.mint(from, 100n);
    h.freezePartial(from, 90n);
    expect(errorCode(() => h.transfer(from, stranger, 50n))).toBe(303);
    expect(errorCode(() => h.transfer(from, stranger, 10n))).toBe(321);
    h.freeze(to, true);
    expect(errorCode(() => h.transfer(from, to, 50n))).toBe(302);
    h.pause(true);
    expect(errorCode(() => h.transfer(from, to, 50n))).toBe(1000);
  });

  it('fails identity verification for a holder whose identity was recovered away', () => {
    const h = new Harness();
    const from = h.onboard();
    const to = h.onboard();
    h.mint(from, 100n);
    h.recoverIdentity(from, account());
    expect(errorCode(() => h.transfer(from, to, 1n))).toBe(321);
  });
});

describe('RwaModel approve and transfer_from', () => {
  it('stores the approved amount and spends it after validation', () => {
    const h = new Harness();
    const owner = h.onboard();
    const to = h.onboard();
    const spender = account();
    h.mint(owner, 100n);
    h.token(owner, 'approve', [addressVal(owner), addressVal(spender), i128Val(30n), u32Val(500)]);
    const allowance = (): bigint => readBigInt(h.token(spender, 'allowance', [addressVal(owner), addressVal(spender)]));
    expect(allowance()).toBe(30n);
    expect(errorCode(() => h.token(spender, 'transfer_from', [addressVal(spender), addressVal(owner), addressVal(to), i128Val(50n)]))).toBe(101);
    h.token(spender, 'transfer_from', [addressVal(spender), addressVal(owner), addressVal(to), i128Val(20n)]);
    expect(allowance()).toBe(10n);
    expect(h.balance(to)).toBe(20n);
  });

  it('requires the owner to sign approve and the spender to sign transfer_from', () => {
    const h = new Harness();
    const owner = h.onboard();
    const to = h.onboard();
    const spender = account();
    h.mint(owner, 100n);
    expect(errorCode(() => h.token(spender, 'approve', [addressVal(owner), addressVal(spender), i128Val(1n), u32Val(5)]))).toBeNull();
    h.token(owner, 'approve', [addressVal(owner), addressVal(spender), i128Val(10n), u32Val(5)]);
    expect(errorCode(() => h.token(owner, 'transfer_from', [addressVal(spender), addressVal(owner), addressVal(to), i128Val(1n)]))).toBeNull();
  });

  it('validates the transfer before checking the allowance', () => {
    const h = new Harness();
    const owner = h.onboard();
    const to = h.onboard();
    const spender = account();
    h.mint(owner, 100n);
    h.freeze(owner, true);
    expect(errorCode(() => h.token(spender, 'transfer_from', [addressVal(spender), addressVal(owner), addressVal(to), i128Val(1n)]))).toBe(302);
  });
});

describe('RwaModel freezes', () => {
  it('enforces roles on freeze controls', () => {
    const h = new Harness();
    const user = h.onboard();
    const pauser = h.roles.pauser;
    expect(errorCode(() => h.token(pauser, 'set_address_frozen', [addressVal(user), boolVal(true), addressVal(pauser)]))).toBe(2000);
    expect(errorCode(() => h.token(pauser, 'freeze_partial_tokens', [addressVal(user), i128Val(1n), addressVal(pauser)]))).toBe(2000);
  });

  it('limits partial freezes to the balance', () => {
    const h = new Harness();
    const user = h.onboard();
    h.mint(user, 100n);
    h.freezePartial(user, 60n);
    expect(h.frozenTokens(user)).toBe(60n);
    expect(errorCode(() => h.freezePartial(user, 41n))).toBe(300);
    expect(errorCode(() => h.freezePartial(user, -1n))).toBe(301);
    h.freezePartial(user, 40n);
    expect(h.frozenTokens(user)).toBe(100n);
  });

  it('unfreezes partial tokens up to the frozen amount', () => {
    const h = new Harness();
    const user = h.onboard();
    const operator = h.roles.partialFreezer;
    h.mint(user, 100n);
    h.freezePartial(user, 60n);
    const unfreeze = (amount: bigint): void => {
      h.token(operator, 'unfreeze_partial_tokens', [addressVal(user), i128Val(amount), addressVal(operator)]);
    };
    expect(errorCode(() => unfreeze(61n))).toBe(303);
    unfreeze(20n);
    expect(h.frozenTokens(user)).toBe(40n);
  });

  it('toggles the address freeze', () => {
    const h = new Harness();
    const user = h.onboard();
    h.freeze(user, true);
    expect(h.isFrozen(user)).toBe(true);
    h.freeze(user, false);
    expect(h.isFrozen(user)).toBe(false);
  });
});

describe('RwaModel forced_transfer', () => {
  it('ignores pause and the sender freeze but verifies the recipient', () => {
    const h = new Harness();
    const from = h.onboard();
    const to = h.onboard();
    h.mint(from, 100n);
    h.freeze(from, true);
    h.pause(true);
    h.forced(from, to, 30n);
    expect(h.balance(to)).toBe(30n);
    expect(errorCode(() => h.forced(from, account(), 1n))).toBe(321);
  });

  it('fails with InsufficientBalance above the balance', () => {
    const h = new Harness();
    const from = h.onboard();
    const to = h.onboard();
    h.mint(from, 100n);
    expect(errorCode(() => h.forced(from, to, 101n))).toBe(300);
  });

  it('unfreezes only the shortfall', () => {
    const h = new Harness();
    const from = h.onboard();
    const to = h.onboard();
    h.mint(from, 100n);
    h.freezePartial(from, 80n);
    h.forced(from, to, 50n);
    expect(h.balance(from)).toBe(50n);
    expect(h.frozenTokens(from)).toBe(50n);
  });

  it('enforces the forced-transfer role', () => {
    const h = new Harness();
    const from = h.onboard();
    const to = h.onboard();
    const freezer = h.roles.freezer;
    h.mint(from, 10n);
    expect(errorCode(() => h.token(freezer, 'forced_transfer', [addressVal(from), addressVal(to), i128Val(1n), addressVal(freezer)]))).toBe(2000);
  });
});

describe('RwaModel identity registry', () => {
  it('stores identities and enforces the manager role', () => {
    const h = new Harness();
    const holder = account();
    const identity = h.deployIdentity(holder);
    const stranger = account();
    expect(errorCode(() => h.irs(stranger, 'add_identity_country_data', [addressVal(holder), addressVal(identity), countryProfilesVal(756), addressVal(stranger)]))).toBe(2000);
    h.register(holder, identity);
    const stored = h.irs(holder, 'stored_identity', [addressVal(holder)]);
    expect(stored === null ? null : scToAddress(stored)).toBe(identity);
    expect(errorCode(() => h.register(holder, identity))).toBe(320);
  });

  it('rejects an empty country list', () => {
    const h = new Harness();
    const holder = account();
    const identity = h.deployIdentity(holder);
    const { manager, irsId } = h.config;
    const emptyProfiles = u32VecVal([]);
    expect(errorCode(() => h.model.invoke(manager, irsId, 'add_identity_country_data', [addressVal(holder), addressVal(identity), emptyProfiles, addressVal(manager)]))).toBe(323);
  });

  it('recovers an identity: 325, 321, 320, then success', () => {
    const h = new Harness();
    const oldHolder = h.onboard();
    const newHolder = account();
    const other = h.onboard();
    expect(errorCode(() => h.recoverIdentity(account(), newHolder))).toBe(321);
    expect(errorCode(() => h.recoverIdentity(oldHolder, other))).toBe(320);
    h.recoverIdentity(oldHolder, newHolder);
    const recovered = h.irs(oldHolder, 'get_recovered_to', [addressVal(oldHolder)]);
    expect(recovered === null ? null : scToAddress(recovered)).toBe(newHolder);
    expect(errorCode(() => h.irs(oldHolder, 'stored_identity', [addressVal(oldHolder)]))).toBe(321);
    const notRecovered = h.irs(other, 'get_recovered_to', [addressVal(other)]);
    expect(notRecovered?.type).toBe('scvVoid');
    expect(errorCode(() => h.recoverIdentity(other, oldHolder))).toBe(325);
    expect(errorCode(() => h.register(oldHolder, h.deployIdentity(oldHolder)))).toBe(325);
  });

  it('requires a trusted claim for every claim topic', () => {
    const h = new Harness();
    const holder = account();
    const identity = h.deployIdentity(holder);
    h.register(holder, identity);
    expect(errorCode(() => h.mint(holder, 1n))).toBe(304);
    h.addClaim(holder, identity);
    h.mint(holder, 1n);
    expect(h.balance(holder)).toBe(1n);
  });
});

describe('RwaModel recover_balance', () => {
  it('needs a verified new account that is the recovery target', () => {
    const h = new Harness();
    const oldHolder = h.onboard();
    const other = h.onboard();
    h.mint(oldHolder, 100n);
    expect(errorCode(() => h.recoverBalance(oldHolder, account()))).toBe(321);
    expect(errorCode(() => h.recoverBalance(oldHolder, other))).toBe(313);
    const newHolder = account();
    h.recoverIdentity(oldHolder, newHolder);
    const third = account();
    h.recoverIdentity(other, third);
    expect(errorCode(() => h.recoverBalance(oldHolder, third))).toBe(313);
  });

  it('moves the full balance, re-freezes partial tokens and carries the address freeze', () => {
    const h = new Harness();
    const oldHolder = h.onboard();
    const newHolder = account();
    h.mint(oldHolder, 100n);
    h.freezePartial(oldHolder, 30n);
    h.freeze(oldHolder, true);
    h.recoverIdentity(oldHolder, newHolder);
    const operator = h.roles.recovery;
    const result = h.model.invoke(operator, h.config.tokenId, 'recover_balance', [
      addressVal(oldHolder),
      addressVal(newHolder),
      addressVal(operator),
    ]);
    expect(result.returnValue === null ? null : scToBool(result.returnValue)).toBe(true);
    expect(result.events).toHaveLength(1);
    expect(h.balance(oldHolder)).toBe(0n);
    expect(h.balance(newHolder)).toBe(100n);
    expect(h.frozenTokens(oldHolder)).toBe(0n);
    expect(h.frozenTokens(newHolder)).toBe(30n);
    expect(h.isFrozen(newHolder)).toBe(true);
  });

  it('returns false when there is nothing to recover', () => {
    const h = new Harness();
    const oldHolder = h.onboard();
    const newHolder = account();
    h.recoverIdentity(oldHolder, newHolder);
    expect(h.recoverBalance(oldHolder, newHolder)).toBe(false);
  });
});

describe('RwaModel pause', () => {
  it('pauses and unpauses with the pauser role only', () => {
    const h = new Harness();
    const freezer = h.roles.freezer;
    expect(errorCode(() => h.token(freezer, 'pause', [addressVal(freezer)]))).toBe(2000);
    expect(errorCode(() => h.pause(false))).toBe(1001);
    h.pause(true);
    expect(errorCode(() => h.pause(true))).toBe(1000);
    h.pause(false);
    const paused = h.token(freezer, 'paused', []);
    expect(paused === null ? null : scToBool(paused)).toBe(false);
  });
});

describe('RwaModel identity stack contracts', () => {
  it('lets only the owner add claims and returns sha256(issuer XDR || topic) as the claim id', () => {
    const h = new Harness();
    const holder = account();
    const identity = h.deployIdentity(holder);
    expect(errorCode(() => h.addClaim(account(), identity))).toBe(2000);
    const claimId = h.addClaim(holder, identity);
    const expected = createHash('sha256')
      .update(Buffer.concat([Buffer.from(addressVal(h.claimIssuer).toXDR()), u32be(1)]))
      .digest('hex');
    expect(claimId?.type).toBe('scvBytes');
    expect(claimId === null ? null : Buffer.from(claimId.toXDR()).subarray(8).toString('hex')).toBe(expected);
  });

  it('lets only the owner allow keys and rejects duplicates', () => {
    const h = new Harness();
    const key = bytesVal(new Uint8Array(32).fill(3));
    const { admin, ctiId } = h.config;
    expect(errorCode(() => h.model.invoke(account(), h.claimIssuer, 'allow_key', [key, addressVal(ctiId), u32Val(1)]))).toBe(2000);
    h.model.invoke(admin, h.claimIssuer, 'allow_key', [key, addressVal(ctiId), u32Val(1)]);
    expect(errorCode(() => h.model.invoke(admin, h.claimIssuer, 'allow_key', [key, addressVal(ctiId), u32Val(1)]))).toBe(352);
  });

  it('refuses to deploy an unregistered wasm', () => {
    const h = new Harness();
    expect(errorCode(() => h.model.deploy(account(), 'cc'.repeat(32), [addressVal(account())], contractId('x')))).toBeNull();
  });
});

describe('RwaModel clones', () => {
  it('clones deeply so simulation never touches the original', () => {
    const h = new Harness();
    const holder = h.onboard();
    const other = h.onboard();
    h.mint(holder, 100n);
    const copy = h.model.clone();
    copy.invoke(holder, h.config.tokenId, 'transfer', [addressVal(holder), addressVal(other), i128Val(100n)]);
    const freezer = h.roles.freezer;
    copy.invoke(freezer, h.config.tokenId, 'set_address_frozen', [addressVal(holder), boolVal(true), addressVal(freezer)]);
    const fresh = account();
    const identity = contractId('identity-clone');
    copy.deploy(fresh, IDENTITY_WASM, [addressVal(fresh)], identity);
    expect(h.balance(holder)).toBe(100n);
    expect(h.isFrozen(holder)).toBe(false);
    expect(errorCode(() => h.addClaim(fresh, identity))).toBeNull();
    const copiedBalance = copy.invoke(other, h.config.tokenId, 'balance', [addressVal(other)]).returnValue;
    expect(readBigInt(copiedBalance)).toBe(100n);
  });
});

describe('RwaModel playbook flows', () => {
  it('stolen-tokens: freeze the mule, lock the victim, claw back, lock the returned tokens', () => {
    const h = new Harness();
    const victim = h.onboard();
    const mule = h.onboard();
    const mule2 = h.onboard();
    const attacker = account();
    h.mint(victim, 1000n);
    h.token(victim, 'approve', [addressVal(victim), addressVal(attacker), i128Val(1000n), u32Val(600)]);
    h.token(attacker, 'transfer_from', [addressVal(attacker), addressVal(victim), addressVal(mule), i128Val(600n)]);
    h.freeze(mule, true);
    h.freezePartial(victim, h.balance(victim) - h.frozenTokens(victim));
    h.forced(mule, victim, 600n);
    h.freezePartial(victim, 600n);
    expect(h.isFrozen(mule)).toBe(true);
    expect(h.balance(mule)).toBe(0n);
    expect(h.balance(victim)).toBe(1000n);
    expect(h.frozenTokens(victim)).toBe(1000n);
    expect(errorCode(() => h.token(attacker, 'transfer_from', [addressVal(attacker), addressVal(victim), addressVal(mule2), i128Val(1n)]))).toBe(303);
    expect(errorCode(() => h.transfer(mule, mule2, 1n))).toBe(302);
  });

  it('lost-key: freeze both, recover identity and balance, return the stolen tokens', () => {
    const h = new Harness();
    const holder = h.onboard();
    const mule = h.onboard();
    const mule2 = h.onboard();
    const holderNew = account();
    h.mint(holder, 1000n);
    h.transfer(holder, mule, 300n);
    h.freeze(holder, true);
    h.freeze(mule, true);
    expect(errorCode(() => h.transfer(holder, mule2, 1n))).toBe(302);
    h.recoverIdentity(holder, holderNew);
    expect(h.recoverBalance(holder, holderNew)).toBe(true);
    expect(h.isFrozen(holderNew)).toBe(true);
    h.freeze(holderNew, false);
    h.forced(mule, holderNew, 300n);
    expect(h.balance(holder)).toBe(0n);
    expect(h.balance(holderNew)).toBe(1000n);
    expect(h.isFrozen(holderNew)).toBe(false);
    expect(h.balance(mule)).toBe(0n);
    h.transfer(holderNew, mule2, 1n);
    expect(h.balance(mule2)).toBe(1n);
  });

  it('emergency-halt: pause, seize while paused, resume', () => {
    const h = new Harness();
    const holderA = h.onboard();
    const holderB = h.onboard();
    const exploiter = h.onboard();
    h.mint(holderA, 1000n);
    h.mint(holderB, 1000n);
    h.transfer(holderA, exploiter, 900n);
    h.pause(true);
    h.forced(exploiter, holderA, 900n);
    expect(errorCode(() => h.transfer(holderB, holderA, 1n))).toBe(1000);
    expect(errorCode(() => h.transfer(exploiter, holderB, 1n))).toBe(1000);
    expect(h.balance(exploiter)).toBe(0n);
    expect(h.balance(holderA)).toBe(1000n);
    h.pause(false);
    h.transfer(holderB, holderA, 1n);
    expect(h.balance(holderA)).toBe(1001n);
  });
});
