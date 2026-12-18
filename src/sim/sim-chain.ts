import { createHash, randomBytes } from 'node:crypto';
import { Keypair, StrKey, type xdr } from '@stellar/stellar-sdk';
import {
  TxFailedError,
  type ChainEvent,
  type ChainPort,
  type DeployResult,
  type EventPage,
  type EventQuery,
  type InvokeSpec,
  type SimResult,
  type TxReceipt,
} from '../core/chain-port.js';
import { addressVal, bytesVal, u32Val, u32VecVal } from '../core/scval.js';
import { ROLE_NAMES, TESTNET_PASSPHRASE, type Deployment, type RoleName, type RoleRef } from '../core/types.js';
import { RwaModel, SimContractError, type ModelCallResult } from './rwa-model.js';

const CLOSED_AT_BASE = 1_800_000_000;
const SECONDS_PER_LEDGER = 5;

interface PendingTx {
  readonly signer: string;
  readonly method: string;
  readonly apply: (model: RwaModel) => ModelCallResult;
  readonly resolve: (receipt: TxReceipt) => void;
  readonly reject: (error: TxFailedError) => void;
}

function sha256Hex(input: string | Uint8Array): string {
  return createHash('sha256').update(input).digest('hex');
}

function toTxFailed(error: unknown, hash: string | null, ledger: number | null): TxFailedError {
  if (error instanceof SimContractError) {
    return new TxFailedError(error.message, error.code, hash, ledger);
  }
  const message = error instanceof Error ? error.message : String(error);
  return new TxFailedError(message, null, hash, ledger);
}

function topicsMatch(topic: readonly xdr.ScVal[], filters: readonly (readonly string[])[]): boolean {
  if (filters.length === 0) {
    return true;
  }
  return filters.some(
    (filter) =>
      filter.length === topic.length &&
      filter.every((segment, index) => segment === '*' || segment === topic[index]?.toXDR('base64')),
  );
}

// In-memory ledger clock in front of an RwaModel. A transaction submitted while latestLedger() is L
// lands in ledger L+1 at the earliest; at most one transaction per signer lands in a ledger, and a
// signer's next transaction is submitted only after its previous one landed or failed.
export class SimChain implements ChainPort {
  readonly mode = 'simulated' as const;
  private readonly model: RwaModel;
  private ledger: number;
  private timer: ReturnType<typeof setInterval> | null;
  private readonly funded = new Set<string>();
  private readonly pending: PendingTx[] = [];
  private readonly events: ChainEvent[] = [];
  private readonly signerTails = new Map<string, Promise<void>>();
  private deployCounter = 0;

  constructor(model: RwaModel, options?: { ledgerMs?: number; firstLedger?: number }) {
    this.model = model;
    this.ledger = options?.firstLedger ?? 1;
    this.timer = setInterval(() => {
      this.closeLedger();
    }, options?.ledgerMs ?? 50);
  }

  async latestLedger(): Promise<number> {
    return this.ledger;
  }

  async fund(address: string): Promise<void> {
    this.funded.add(address);
  }

  invoke(signer: Keypair, spec: InvokeSpec): Promise<TxReceipt> {
    const source = signer.publicKey();
    return this.serialize(source, () =>
      this.submit(source, spec.method, (model) => model.invoke(source, spec.contractId, spec.method, spec.args)),
    );
  }

  async simulate(sourceAddress: string, spec: InvokeSpec): Promise<SimResult> {
    const latestLedger = this.ledger;
    try {
      const result = this.model.clone().invoke(sourceAddress, spec.contractId, spec.method, spec.args);
      return { ok: true, returnValue: result.returnValue, latestLedger };
    } catch (error) {
      const failed = toTxFailed(error, null, null);
      return { ok: false, errorCode: failed.errorCode, message: failed.message, latestLedger };
    }
  }

  async getEvents(query: EventQuery): Promise<EventPage> {
    const events = this.events.filter(
      (event) =>
        event.contractId === query.contractId &&
        event.ledger >= query.startLedger &&
        topicsMatch(event.topic, query.topics),
    );
    return { events, latestLedger: this.ledger };
  }

  uploadWasm(signer: Keypair, wasm: Uint8Array): Promise<string> {
    const source = signer.publicKey();
    const hash = sha256Hex(wasm);
    return this.serialize(source, () =>
      this.submit(source, 'upload_contract_wasm', () => ({
        returnValue: bytesVal(Buffer.from(hash, 'hex')),
        events: [],
      })),
    ).then(() => hash);
  }

  deployContract(signer: Keypair, wasmHashHex: string, constructorArgs: readonly xdr.ScVal[]): Promise<DeployResult> {
    const source = signer.publicKey();
    this.deployCounter += 1;
    const contractId = StrKey.encodeContract(createHash('sha256').update(`sim-contract-${this.deployCounter}`).digest());
    return this.serialize(source, () =>
      this.submit(source, 'create_contract', (model) => {
        model.deploy(source, wasmHashHex, constructorArgs, contractId);
        return { returnValue: addressVal(contractId), events: [] };
      }),
    ).then((receipt) => ({ contractId, receipt }));
  }

  close(): void {
    if (this.timer !== null) {
      clearInterval(this.timer);
      this.timer = null;
    }
    for (const tx of this.pending.splice(0)) {
      tx.reject(new TxFailedError('chain closed', null, null, null));
    }
  }

  private serialize<T>(source: string, task: () => Promise<T>): Promise<T> {
    const previous = this.signerTails.get(source) ?? Promise.resolve();
    const run = previous.then(task);
    this.signerTails.set(
      source,
      run.then(
        () => undefined,
        () => undefined,
      ),
    );
    return run;
  }

  // Simulate first against a clone (reject at once, no hash or ledger), then queue for the next close.
  private submit(source: string, method: string, apply: (model: RwaModel) => ModelCallResult): Promise<TxReceipt> {
    if (this.timer === null) {
      return Promise.reject(new TxFailedError('chain closed', null, null, null));
    }
    if (!this.funded.has(source)) {
      return Promise.reject(new TxFailedError(`account not found: ${source}`, null, null, null));
    }
    try {
      apply(this.model.clone());
    } catch (error) {
      return Promise.reject(toTxFailed(error, null, null));
    }
    return new Promise<TxReceipt>((resolve, reject) => {
      this.pending.push({ signer: source, method, apply, resolve, reject });
    });
  }

  private closeLedger(): void {
    this.ledger += 1;
    const ledger = this.ledger;
    const closedAt = CLOSED_AT_BASE + ledger * SECONDS_PER_LEDGER;
    const ledgerClosedAt = new Date(closedAt * 1000).toISOString();
    const batch = this.pending.splice(0);
    const deferred: PendingTx[] = [];
    const signersInLedger = new Set<string>();
    let txIndex = 0;
    let eventIndex = 0;
    for (const tx of batch) {
      if (signersInLedger.has(tx.signer)) {
        deferred.push(tx);
        continue;
      }
      signersInLedger.add(tx.signer);
      const hash = sha256Hex(`${ledger}:${txIndex}:${tx.method}:${tx.signer}`);
      txIndex += 1;
      try {
        const result = tx.apply(this.model);
        for (const event of result.events) {
          this.events.push({
            id: `${String(ledger).padStart(10, '0')}-${String(eventIndex).padStart(4, '0')}`,
            ledger,
            ledgerClosedAt,
            txHash: hash,
            contractId: event.contractId,
            topic: event.topic,
            value: event.value,
          });
          eventIndex += 1;
        }
        tx.resolve({ hash, ledger, closedAt, returnValue: result.returnValue });
      } catch (error) {
        tx.reject(toTxFailed(error, hash, ledger));
      }
    }
    this.pending.push(...deferred);
  }
}

export interface SimEnvironment {
  readonly chain: SimChain;
  readonly deployment: Deployment;
  readonly signers: Readonly<Record<RoleName, Keypair>>;
  readonly claimSigningSecretHex: string;
}

function simContractId(name: string): string {
  return StrKey.encodeContract(createHash('sha256').update(`sim-${name}`).digest());
}

function simSecretEnv(role: RoleName): string {
  return `SIM_${role.replace(/([A-Z])/g, '_$1').toUpperCase()}`;
}

// A funded, fully wired simulated Wizard stack: token, IRS, CTI (topic 1), a claim issuer owned by the
// admin, trusted for topic 1, with the drill's claim-signing key allowed.
export async function createSimEnvironment(options?: { ledgerMs?: number }): Promise<SimEnvironment> {
  const signers: Readonly<Record<RoleName, Keypair>> = {
    admin: Keypair.random(),
    manager: Keypair.random(),
    minter: Keypair.random(),
    freezer: Keypair.random(),
    partialFreezer: Keypair.random(),
    forcedTransfer: Keypair.random(),
    recovery: Keypair.random(),
    pauser: Keypair.random(),
  };
  const address = (role: RoleName): string => signers[role].publicKey();
  const tokenId = simContractId('token');
  const irsId = simContractId('identity-registry-storage');
  const ctiId = simContractId('claim-topics-and-issuers');
  const identityVerifierId = simContractId('identity-verifier');
  const complianceId = simContractId('compliance');
  const model = new RwaModel({
    tokenId,
    irsId,
    ctiId,
    identityVerifierId,
    complianceId,
    admin: address('admin'),
    manager: address('manager'),
    tokenRoles: {
      minter: address('minter'),
      freezer: address('freezer'),
      partialFreezer: address('partialFreezer'),
      forcedTransfer: address('forcedTransfer'),
      recovery: address('recovery'),
      pauser: address('pauser'),
    },
  });
  const ledgerMs = options?.ledgerMs ?? 50;
  const chain = new SimChain(model, { ledgerMs });
  try {
    await Promise.all(ROLE_NAMES.map((role) => chain.fund(address(role))));
    const admin = signers.admin;
    const manager = signers.manager;
    const [identityWasmHash, claimIssuerWasmHash] = await Promise.all([
      chain.uploadWasm(admin, Buffer.from('sim-identity-wasm')),
      chain.uploadWasm(admin, Buffer.from('sim-claim-issuer-wasm')),
      chain.invoke(manager, {
        contractId: ctiId,
        method: 'add_claim_topic',
        args: [u32Val(1), addressVal(manager.publicKey())],
      }),
    ]);
    model.registerWasm(identityWasmHash, 'identity');
    model.registerWasm(claimIssuerWasmHash, 'claimIssuer');
    const { contractId: claimIssuer } = await chain.deployContract(admin, claimIssuerWasmHash, [
      addressVal(admin.publicKey()),
    ]);
    const claimSigningSecretHex = randomBytes(32).toString('hex');
    const claimSigningPublicKey = Keypair.fromRawEd25519Seed(Buffer.from(claimSigningSecretHex, 'hex')).rawPublicKey();
    await Promise.all([
      chain.invoke(manager, {
        contractId: ctiId,
        method: 'add_trusted_issuer',
        args: [addressVal(claimIssuer), u32VecVal([1]), addressVal(manager.publicKey())],
      }),
      chain.invoke(admin, {
        contractId: claimIssuer,
        method: 'allow_key',
        args: [bytesVal(claimSigningPublicKey), addressVal(ctiId), u32Val(1)],
      }),
    ]);
    const ref = (role: RoleName): RoleRef => ({ address: address(role), secretEnv: simSecretEnv(role) });
    const roles: Deployment['roles'] = {
      admin: ref('admin'),
      manager: ref('manager'),
      minter: ref('minter'),
      freezer: ref('freezer'),
      partialFreezer: ref('partialFreezer'),
      forcedTransfer: ref('forcedTransfer'),
      recovery: ref('recovery'),
      pauser: ref('pauser'),
    };
    const deployment: Deployment = {
      network: 'simulated',
      rpcUrl: 'sim://local',
      networkPassphrase: TESTNET_PASSPHRASE,
      token: { name: 'Fire Drill Test Token', symbol: 'FDT', decimals: 7 },
      contracts: {
        token: tokenId,
        identityRegistryStorage: irsId,
        identityVerifier: identityVerifierId,
        claimTopicsAndIssuers: ctiId,
        compliance: complianceId,
        claimIssuer,
      },
      roles,
      onboarding: {
        kind: 'wizard-dev-claims',
        claimTopics: [1],
        claimSigningSecretEnv: 'SIM_CLAIM_SIGNING_SECRET_HEX',
        identityWasmHash,
        countryCode: 756,
      },
      source: { kind: 'simulated', wizardCliVersion: null, createdAt: new Date().toISOString() },
    };
    return { chain, deployment, signers, claimSigningSecretHex };
  } catch (error) {
    chain.close();
    throw error;
  }
}
