import { createHash } from 'node:crypto';
import { scValToNative, xdr } from '@stellar/stellar-sdk';
import {
  addressVal,
  boolVal,
  bytesVal,
  i128Val,
  scToAddress,
  scToBigInt,
  scToBool,
  symbolVal,
} from '../core/scval.js';

export type WasmKind = 'identity' | 'claimIssuer';

export class SimContractError extends Error {
  readonly code: number | null;

  constructor(code: number | null, detail: string) {
    super(code === null ? `Error(Auth, InvalidAction) ${detail}` : `Error(Contract, #${code}) ${detail}`);
    this.name = 'SimContractError';
    this.code = code;
  }
}

export interface SimEmittedEvent {
  readonly contractId: string;
  readonly topic: readonly xdr.ScVal[];
  readonly value: xdr.ScVal;
}

export interface RwaModelConfig {
  readonly tokenId: string;
  readonly irsId: string;
  readonly ctiId: string;
  readonly identityVerifierId: string;
  readonly complianceId: string;
  readonly admin: string;
  readonly manager: string;
  readonly tokenRoles: Readonly<
    Record<'minter' | 'freezer' | 'partialFreezer' | 'forcedTransfer' | 'recovery' | 'pauser', string>
  >;
}

export interface ModelCallResult {
  readonly returnValue: xdr.ScVal | null;
  readonly events: readonly SimEmittedEvent[];
}

// Error codes of the OZ stellar-contracts pin 4114bb8e that the model raises.
const ERR = {
  fungibleInsufficientBalance: 100,
  insufficientAllowance: 101,
  fungibleLessThanZero: 103,
  insufficientBalance: 300,
  lessThanZero: 301,
  addressFrozen: 302,
  insufficientFreeTokens: 303,
  identityVerificationFailed: 304,
  identityMismatch: 313,
  identityOverwrite: 320,
  identityNotFound: 321,
  emptyCountryList: 323,
  accountRecovered: 325,
  keyAlreadyAllowed: 352,
  enforcedPause: 1000,
  expectedPause: 1001,
  unauthorized: 2000,
} as const;

interface StoredClaim {
  readonly topic: number;
  readonly scheme: number;
  readonly issuer: string;
  readonly signatureHex: string;
  readonly dataHex: string;
  readonly uri: string;
}

interface ClaimIssuerState {
  readonly owner: string;
  readonly allowedKeys: Map<number, Set<string>>;
}

interface IdentityState {
  readonly owner: string;
  readonly claims: Map<string, StoredClaim>;
}

interface Allowance {
  readonly amount: bigint;
  // Stored as given. The model has no ledger clock, so live_until_ledger is never enforced.
  readonly liveUntilLedger: number;
}

class ModelState {
  readonly wasmKinds = new Map<string, WasmKind>();
  readonly balances = new Map<string, bigint>();
  readonly frozenTokens = new Map<string, bigint>();
  readonly frozenAddresses = new Set<string>();
  readonly allowances = new Map<string, Allowance>();
  paused = false;
  readonly identities = new Map<string, string>();
  readonly profiles = new Map<string, string>();
  readonly recoveredTo = new Map<string, string>();
  readonly claimTopics: number[] = [];
  readonly trustedIssuers = new Map<string, readonly number[]>();
  readonly claimIssuers = new Map<string, ClaimIssuerState>();
  readonly identityContracts = new Map<string, IdentityState>();

  copy(): ModelState {
    const next = new ModelState();
    for (const [key, value] of this.wasmKinds) next.wasmKinds.set(key, value);
    for (const [key, value] of this.balances) next.balances.set(key, value);
    for (const [key, value] of this.frozenTokens) next.frozenTokens.set(key, value);
    for (const address of this.frozenAddresses) next.frozenAddresses.add(address);
    for (const [key, value] of this.allowances) next.allowances.set(key, value);
    next.paused = this.paused;
    for (const [key, value] of this.identities) next.identities.set(key, value);
    for (const [key, value] of this.profiles) next.profiles.set(key, value);
    for (const [key, value] of this.recoveredTo) next.recoveredTo.set(key, value);
    next.claimTopics.push(...this.claimTopics);
    for (const [key, value] of this.trustedIssuers) next.trustedIssuers.set(key, [...value]);
    for (const [key, value] of this.claimIssuers) {
      const allowedKeys = new Map<number, Set<string>>();
      for (const [topic, keys] of value.allowedKeys) allowedKeys.set(topic, new Set(keys));
      next.claimIssuers.set(key, { owner: value.owner, allowedKeys });
    }
    for (const [key, value] of this.identityContracts) {
      next.identityContracts.set(key, { owner: value.owner, claims: new Map(value.claims) });
    }
    return next;
  }
}

class Args {
  constructor(
    private readonly method: string,
    private readonly values: readonly xdr.ScVal[],
    count: number,
  ) {
    if (values.length !== count) {
      throw new Error(`${method}: expected ${count} arguments, got ${values.length}`);
    }
  }

  at(index: number): xdr.ScVal {
    const value = this.values[index];
    if (value === undefined) {
      throw new Error(`${this.method}: missing argument ${index}`);
    }
    return value;
  }

  address(index: number): string {
    return scToAddress(this.at(index));
  }

  i128(index: number): bigint {
    const value = this.at(index);
    if (value.type !== 'scvI128') {
      throw new TypeError(`${this.method}: argument ${index} must be i128, got ${value.type}`);
    }
    return scToBigInt(value);
  }

  u32(index: number): number {
    const value = this.at(index);
    if (value.type !== 'scvU32') {
      throw new TypeError(`${this.method}: argument ${index} must be u32, got ${value.type}`);
    }
    return Number(scToBigInt(value));
  }

  bool(index: number): boolean {
    return scToBool(this.at(index));
  }

  bytesHex(index: number): string {
    const value = this.at(index);
    const native: unknown = value.type === 'scvBytes' ? scValToNative(value) : null;
    if (!(native instanceof Uint8Array)) {
      throw new TypeError(`${this.method}: argument ${index} must be bytes, got ${value.type}`);
    }
    return Buffer.from(native).toString('hex');
  }

  string(index: number): string {
    const value = this.at(index);
    const native: unknown = value.type === 'scvString' ? scValToNative(value) : null;
    if (typeof native !== 'string') {
      throw new TypeError(`${this.method}: argument ${index} must be a string, got ${value.type}`);
    }
    return native;
  }

  vec(index: number): readonly xdr.ScVal[] {
    const value = this.at(index);
    if (value.type !== 'scvVec') {
      throw new TypeError(`${this.method}: argument ${index} must be a vec, got ${value.type}`);
    }
    return value.vec ?? [];
  }

  u32Vec(index: number): number[] {
    return this.vec(index).map((item) => {
      if (item.type !== 'scvU32') {
        throw new TypeError(`${this.method}: argument ${index} must be Vec<u32>`);
      }
      return Number(scToBigInt(item));
    });
  }
}

function claimIdHex(issuer: string, topic: number): string {
  const topicBytes = Buffer.alloc(4);
  topicBytes.writeUInt32BE(topic);
  return createHash('sha256')
    .update(Buffer.concat([Buffer.from(addressVal(issuer).toXDR()), topicBytes]))
    .digest('hex');
}

function unknownCall(contractId: string, method: string): SimContractError {
  return new SimContractError(null, `unknown contract/method ${contractId}.${method}`);
}

// One contract call against a draft state. Every rule mirrors the OZ RWA sources at the Wizard pin.
class ModelCall {
  readonly events: SimEmittedEvent[] = [];

  constructor(
    private readonly config: RwaModelConfig,
    private readonly state: ModelState,
    private readonly invoker: string,
  ) {}

  dispatch(contractId: string, method: string, args: readonly xdr.ScVal[]): xdr.ScVal | null {
    if (contractId === this.config.tokenId) {
      return this.token(method, args);
    }
    if (contractId === this.config.irsId) {
      return this.irs(method, args);
    }
    if (contractId === this.config.ctiId) {
      return this.cti(method, args);
    }
    const claimIssuer = this.state.claimIssuers.get(contractId);
    if (claimIssuer !== undefined) {
      return this.claimIssuer(contractId, claimIssuer, method, args);
    }
    const identity = this.state.identityContracts.get(contractId);
    if (identity !== undefined) {
      return this.identity(contractId, identity, method, args);
    }
    throw unknownCall(contractId, method);
  }

  // ---------- auth ----------

  private requireAuth(address: string): void {
    if (address !== this.invoker) {
      throw new SimContractError(null, `${address} did not authorize this call (signed by ${this.invoker})`);
    }
  }

  // #[only_role(operator, role)]: role check (2000 Unauthorized), then operator.require_auth().
  private requireRole(operator: string, holder: string, role: string): void {
    if (operator !== holder) {
      throw new SimContractError(ERR.unauthorized, `${operator} does not hold role ${role}`);
    }
    this.requireAuth(operator);
  }

  // #[only_owner]: the owner must sign; the model reports a wrong caller as 2000.
  private requireOwner(owner: string, contractId: string): void {
    if (this.invoker !== owner) {
      throw new SimContractError(ERR.unauthorized, `${this.invoker} is not the owner of ${contractId}`);
    }
  }

  // ---------- token ----------

  private token(method: string, args: readonly xdr.ScVal[]): xdr.ScVal | null {
    const roles = this.config.tokenRoles;
    switch (method) {
      case 'balance': {
        const a = new Args(method, args, 1);
        return i128Val(this.balance(a.address(0)));
      }
      case 'allowance': {
        const a = new Args(method, args, 2);
        return i128Val(this.state.allowances.get(allowanceKey(a.address(0), a.address(1)))?.amount ?? 0n);
      }
      case 'is_frozen': {
        const a = new Args(method, args, 1);
        return boolVal(this.state.frozenAddresses.has(a.address(0)));
      }
      case 'get_frozen_tokens': {
        const a = new Args(method, args, 1);
        return i128Val(this.frozen(a.address(0)));
      }
      case 'paused': {
        new Args(method, args, 0);
        return boolVal(this.state.paused);
      }
      case 'mint': {
        const a = new Args(method, args, 3);
        const to = a.address(0);
        const amount = a.i128(1);
        this.requireRole(a.address(2), roles.minter, 'minter');
        if (this.state.paused) {
          throw new SimContractError(ERR.enforcedPause, 'token is paused');
        }
        if (this.state.frozenAddresses.has(to)) {
          throw new SimContractError(ERR.addressFrozen, `${to} is frozen`);
        }
        this.verifyIdentity(to);
        this.update(null, to, amount);
        return null;
      }
      case 'approve': {
        const a = new Args(method, args, 4);
        const owner = a.address(0);
        const spender = a.address(1);
        const amount = a.i128(2);
        const liveUntilLedger = a.u32(3);
        this.requireAuth(owner);
        if (amount < 0n) {
          throw new SimContractError(ERR.fungibleLessThanZero, 'negative allowance');
        }
        this.state.allowances.set(allowanceKey(owner, spender), { amount, liveUntilLedger });
        return null;
      }
      case 'transfer': {
        const a = new Args(method, args, 3);
        const from = a.address(0);
        const to = a.address(1);
        const amount = a.i128(2);
        this.requireAuth(from);
        this.validateTransfer(from, to, amount);
        this.update(from, to, amount);
        this.emitTransfer(from, to, amount);
        return null;
      }
      case 'transfer_from': {
        const a = new Args(method, args, 4);
        const spender = a.address(0);
        const from = a.address(1);
        const to = a.address(2);
        const amount = a.i128(3);
        this.requireAuth(spender);
        this.validateTransfer(from, to, amount);
        this.spendAllowance(from, spender, amount);
        this.update(from, to, amount);
        this.emitTransfer(from, to, amount);
        return null;
      }
      case 'set_address_frozen': {
        const a = new Args(method, args, 3);
        const user = a.address(0);
        const freeze = a.bool(1);
        this.requireRole(a.address(2), roles.freezer, 'freezer');
        this.setAddressFrozen(user, freeze);
        return null;
      }
      case 'freeze_partial_tokens': {
        const a = new Args(method, args, 3);
        const user = a.address(0);
        const amount = a.i128(1);
        this.requireRole(a.address(2), roles.partialFreezer, 'partialfr');
        this.freezePartial(user, amount);
        return null;
      }
      case 'unfreeze_partial_tokens': {
        const a = new Args(method, args, 3);
        const user = a.address(0);
        const amount = a.i128(1);
        this.requireRole(a.address(2), roles.partialFreezer, 'partialfr');
        if (amount < 0n) {
          throw new SimContractError(ERR.lessThanZero, 'negative amount');
        }
        const current = this.frozen(user);
        if (current < amount) {
          throw new SimContractError(ERR.insufficientFreeTokens, `${user} has only ${current} frozen`);
        }
        this.state.frozenTokens.set(user, current - amount);
        return null;
      }
      case 'forced_transfer': {
        const a = new Args(method, args, 4);
        const from = a.address(0);
        const to = a.address(1);
        const amount = a.i128(2);
        this.requireRole(a.address(3), roles.forcedTransfer, 'forcedtra');
        this.forcedTransfer(from, to, amount);
        return null;
      }
      case 'recover_balance': {
        const a = new Args(method, args, 3);
        const oldAccount = a.address(0);
        const newAccount = a.address(1);
        this.requireRole(a.address(2), roles.recovery, 'recovery');
        return boolVal(this.recoverBalance(oldAccount, newAccount));
      }
      case 'pause': {
        const a = new Args(method, args, 1);
        this.requireRole(a.address(0), roles.pauser, 'pauser');
        if (this.state.paused) {
          throw new SimContractError(ERR.enforcedPause, 'token is already paused');
        }
        this.state.paused = true;
        return null;
      }
      case 'unpause': {
        const a = new Args(method, args, 1);
        this.requireRole(a.address(0), roles.pauser, 'pauser');
        if (!this.state.paused) {
          throw new SimContractError(ERR.expectedPause, 'token is not paused');
        }
        this.state.paused = false;
        return null;
      }
      default:
        throw unknownCall(this.config.tokenId, method);
    }
  }

  private balance(account: string): bigint {
    return this.state.balances.get(account) ?? 0n;
  }

  private frozen(account: string): bigint {
    return this.state.frozenTokens.get(account) ?? 0n;
  }

  // RWA::validate_transfer: paused (1000) → from/to frozen (302) → free balance (303) → verify from, to.
  private validateTransfer(from: string, to: string, amount: bigint): void {
    if (this.state.paused) {
      throw new SimContractError(ERR.enforcedPause, 'token is paused');
    }
    if (this.state.frozenAddresses.has(from) || this.state.frozenAddresses.has(to)) {
      throw new SimContractError(ERR.addressFrozen, 'sender or recipient is frozen');
    }
    if (this.balance(from) - this.frozen(from) < amount) {
      throw new SimContractError(ERR.insufficientFreeTokens, `${from} lacks free tokens`);
    }
    this.verifyIdentity(from);
    this.verifyIdentity(to);
  }

  // Base::update: negative amounts (103) and overdrafts (100) fail; null = mint side.
  private update(from: string | null, to: string, amount: bigint): void {
    if (amount < 0n) {
      throw new SimContractError(ERR.fungibleLessThanZero, 'negative amount');
    }
    if (from !== null) {
      const fromBalance = this.balance(from);
      if (fromBalance < amount) {
        throw new SimContractError(ERR.fungibleInsufficientBalance, `${from} balance too low`);
      }
      this.state.balances.set(from, fromBalance - amount);
    }
    this.state.balances.set(to, this.balance(to) + amount);
  }

  private spendAllowance(owner: string, spender: string, amount: bigint): void {
    const key = allowanceKey(owner, spender);
    const current = this.state.allowances.get(key);
    const available = current?.amount ?? 0n;
    if (available < amount) {
      throw new SimContractError(ERR.insufficientAllowance, `${spender} may spend only ${available}`);
    }
    if (amount > 0n) {
      this.state.allowances.set(key, { amount: available - amount, liveUntilLedger: current?.liveUntilLedger ?? 0 });
    }
  }

  private emitTransfer(from: string, to: string, amount: bigint): void {
    this.events.push({
      contractId: this.config.tokenId,
      topic: [symbolVal('transfer'), addressVal(from), addressVal(to)],
      value: i128Val(amount),
    });
  }

  private setAddressFrozen(user: string, freeze: boolean): void {
    if (freeze) {
      this.state.frozenAddresses.add(user);
    } else {
      this.state.frozenAddresses.delete(user);
    }
  }

  private freezePartial(user: string, amount: bigint): void {
    if (amount < 0n) {
      throw new SimContractError(ERR.lessThanZero, 'negative amount');
    }
    const next = this.frozen(user) + amount;
    if (next > this.balance(user)) {
      throw new SimContractError(ERR.insufficientBalance, `cannot freeze ${next} of ${this.balance(user)}`);
    }
    this.state.frozenTokens.set(user, next);
  }

  // RWA::forced_transfer: balance (300) → verify `to` only → unfreeze the shortfall → move → transfer event.
  private forcedTransfer(from: string, to: string, amount: bigint): void {
    if (this.balance(from) < amount) {
      throw new SimContractError(ERR.insufficientBalance, `${from} balance too low`);
    }
    this.verifyIdentity(to);
    const free = this.balance(from) - this.frozen(from);
    if (free < amount) {
      this.state.frozenTokens.set(from, this.frozen(from) - (amount - free));
    }
    this.update(from, to, amount);
    this.emitTransfer(from, to, amount);
  }

  // RWA::recover_balance: verify new → recovery target must equal new (313) → move everything →
  // re-freeze the partial amount on new → carry the address freeze.
  private recoverBalance(oldAccount: string, newAccount: string): boolean {
    this.verifyIdentity(newAccount);
    const target = this.state.recoveredTo.get(oldAccount);
    if (target === undefined || target !== newAccount) {
      throw new SimContractError(ERR.identityMismatch, `${newAccount} is not the recovery target of ${oldAccount}`);
    }
    const lost = this.balance(oldAccount);
    if (lost === 0n) {
      return false;
    }
    const frozenTokens = this.frozen(oldAccount);
    const addressFrozen = this.state.frozenAddresses.has(oldAccount);
    this.forcedTransfer(oldAccount, newAccount, lost);
    if (frozenTokens > 0n) {
      this.freezePartial(newAccount, frozenTokens);
    }
    if (addressFrozen) {
      this.setAddressFrozen(newAccount, true);
    }
    return true;
  }

  // Identity verification: no IRS entry → 321; else every CTI topic needs a claim from an issuer
  // trusted for that topic → else 304. Claims are recorded but never cryptographically checked.
  private verifyIdentity(account: string): void {
    const identityId = this.state.identities.get(account);
    if (identityId === undefined) {
      throw new SimContractError(ERR.identityNotFound, `no identity stored for ${account}`);
    }
    const claims = [...(this.state.identityContracts.get(identityId)?.claims.values() ?? [])];
    for (const topic of this.state.claimTopics) {
      const trusted = [...this.state.trustedIssuers]
        .filter(([, topics]) => topics.includes(topic))
        .map(([issuer]) => issuer);
      const satisfied = claims.some((claim) => claim.topic === topic && trusted.includes(claim.issuer));
      if (!satisfied) {
        throw new SimContractError(ERR.identityVerificationFailed, `${account} has no trusted claim for topic ${topic}`);
      }
    }
  }

  // ---------- identity registry storage ----------

  private irs(method: string, args: readonly xdr.ScVal[]): xdr.ScVal | null {
    switch (method) {
      case 'add_identity_country_data': {
        const a = new Args(method, args, 4);
        const accountAddress = a.address(0);
        const identity = a.address(1);
        const profiles = a.vec(2);
        this.requireRole(a.address(3), this.config.manager, 'manager');
        if (this.state.recoveredTo.has(accountAddress)) {
          throw new SimContractError(ERR.accountRecovered, `${accountAddress} was recovered`);
        }
        if (profiles.length === 0) {
          throw new SimContractError(ERR.emptyCountryList, 'empty country list');
        }
        if (this.state.identities.has(accountAddress)) {
          throw new SimContractError(ERR.identityOverwrite, `${accountAddress} already has an identity`);
        }
        this.state.identities.set(accountAddress, identity);
        this.state.profiles.set(accountAddress, a.at(2).toXDR('base64'));
        return null;
      }
      case 'recover_identity': {
        const a = new Args(method, args, 3);
        const oldAccount = a.address(0);
        const newAccount = a.address(1);
        this.requireRole(a.address(2), this.config.manager, 'manager');
        if (this.state.recoveredTo.has(newAccount)) {
          throw new SimContractError(ERR.accountRecovered, `${newAccount} was itself recovered`);
        }
        const identity = this.state.identities.get(oldAccount);
        if (identity === undefined) {
          throw new SimContractError(ERR.identityNotFound, `no identity stored for ${oldAccount}`);
        }
        if (this.state.identities.has(newAccount)) {
          throw new SimContractError(ERR.identityOverwrite, `${newAccount} already has an identity`);
        }
        this.state.identities.set(newAccount, identity);
        this.state.identities.delete(oldAccount);
        const profile = this.state.profiles.get(oldAccount);
        if (profile !== undefined) {
          this.state.profiles.set(newAccount, profile);
          this.state.profiles.delete(oldAccount);
        }
        this.state.recoveredTo.set(oldAccount, newAccount);
        return null;
      }
      case 'stored_identity': {
        const a = new Args(method, args, 1);
        const accountAddress = a.address(0);
        const identity = this.state.identities.get(accountAddress);
        if (identity === undefined) {
          throw new SimContractError(ERR.identityNotFound, `no identity stored for ${accountAddress}`);
        }
        return addressVal(identity);
      }
      case 'get_recovered_to': {
        const a = new Args(method, args, 1);
        const target = this.state.recoveredTo.get(a.address(0));
        return target === undefined ? xdr.ScVal.scvVoid() : addressVal(target);
      }
      default:
        throw unknownCall(this.config.irsId, method);
    }
  }

  // ---------- claim topics and issuers ----------

  private cti(method: string, args: readonly xdr.ScVal[]): xdr.ScVal | null {
    switch (method) {
      case 'add_claim_topic': {
        const a = new Args(method, args, 2);
        const topic = a.u32(0);
        this.requireRole(a.address(1), this.config.manager, 'manager');
        if (!this.state.claimTopics.includes(topic)) {
          this.state.claimTopics.push(topic);
        }
        return null;
      }
      case 'add_trusted_issuer': {
        const a = new Args(method, args, 3);
        const issuer = a.address(0);
        const topics = a.u32Vec(1);
        this.requireRole(a.address(2), this.config.manager, 'manager');
        this.state.trustedIssuers.set(issuer, topics);
        return null;
      }
      default:
        throw unknownCall(this.config.ctiId, method);
    }
  }

  // ---------- deployed claim issuers and identities ----------

  private claimIssuer(
    contractId: string,
    issuer: ClaimIssuerState,
    method: string,
    args: readonly xdr.ScVal[],
  ): xdr.ScVal | null {
    if (method !== 'allow_key') {
      throw unknownCall(contractId, method);
    }
    const a = new Args(method, args, 3);
    const publicKeyHex = a.bytesHex(0);
    a.address(1);
    const topic = a.u32(2);
    this.requireOwner(issuer.owner, contractId);
    const keys = issuer.allowedKeys.get(topic) ?? new Set<string>();
    if (keys.has(publicKeyHex)) {
      throw new SimContractError(ERR.keyAlreadyAllowed, `key already allowed for topic ${topic}`);
    }
    keys.add(publicKeyHex);
    issuer.allowedKeys.set(topic, keys);
    return null;
  }

  private identity(
    contractId: string,
    identity: IdentityState,
    method: string,
    args: readonly xdr.ScVal[],
  ): xdr.ScVal | null {
    if (method !== 'add_claim') {
      throw unknownCall(contractId, method);
    }
    const a = new Args(method, args, 6);
    const claim: StoredClaim = {
      topic: a.u32(0),
      scheme: a.u32(1),
      issuer: a.address(2),
      signatureHex: a.bytesHex(3),
      dataHex: a.bytesHex(4),
      uri: a.string(5),
    };
    this.requireOwner(identity.owner, contractId);
    const id = claimIdHex(claim.issuer, claim.topic);
    identity.claims.set(id, claim);
    return bytesVal(Buffer.from(id, 'hex'));
  }
}

function allowanceKey(owner: string, spender: string): string {
  return `${owner}:${spender}`;
}

export class RwaModel {
  private state: ModelState;

  constructor(private readonly config: RwaModelConfig) {
    this.state = new ModelState();
  }

  registerWasm(wasmHashHex: string, kind: WasmKind): void {
    this.state.wasmKinds.set(wasmHashHex, kind);
  }

  // `deployer` signs the deploy transaction; the constructor's single argument is the owner.
  deploy(deployer: string, wasmHashHex: string, constructorArgs: readonly xdr.ScVal[], contractId: string): void {
    const kind = this.state.wasmKinds.get(wasmHashHex);
    if (kind === undefined) {
      throw new SimContractError(null, `unknown wasm hash ${wasmHashHex} (deployer ${deployer})`);
    }
    if (this.state.claimIssuers.has(contractId) || this.state.identityContracts.has(contractId)) {
      throw new Error(`contract ${contractId} already exists`);
    }
    const owner = new Args('__constructor', constructorArgs, 1).address(0);
    const draft = this.state.copy();
    if (kind === 'identity') {
      draft.identityContracts.set(contractId, { owner, claims: new Map() });
    } else {
      draft.claimIssuers.set(contractId, { owner, allowedKeys: new Map() });
    }
    this.state = draft;
  }

  invoke(invoker: string, contractId: string, method: string, args: readonly xdr.ScVal[]): ModelCallResult {
    const draft = this.state.copy();
    const call = new ModelCall(this.config, draft, invoker);
    const returnValue = call.dispatch(contractId, method, args);
    this.state = draft;
    return { returnValue, events: call.events };
  }

  clone(): RwaModel {
    const copy = new RwaModel(this.config);
    copy.state = this.state.copy();
    return copy;
  }
}
