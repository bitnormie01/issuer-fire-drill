import { randomBytes } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
import {
  Account,
  Address,
  BASE_FEE,
  Contract,
  FeeBumpTransaction,
  Keypair,
  Operation,
  Transaction,
  TransactionBuilder,
  rpc,
  scValToNative,
  xdr,
} from '@stellar/stellar-sdk';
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
import { parseContractErrorCode } from '../core/errors.js';
import { scToAddress } from '../core/scval.js';
import { TESTNET_PASSPHRASE } from '../core/types.js';
import { RETRYABLE_FAILURES, failedResultCode, failureText, resultCode } from './failures.js';

// The subset of @stellar/stellar-sdk 17.4.0 rpc.Server that RpcChain uses; tests pass a scripted fake.
export interface RpcServerLike {
  getAccount(address: string): Promise<Account>;
  prepareTransaction(tx: Transaction): Promise<Transaction>;
  simulateTransaction(tx: Transaction): Promise<rpc.Api.SimulateTransactionResponse>;
  sendTransaction(tx: Transaction | FeeBumpTransaction): Promise<rpc.Api.SendTransactionResponse>;
  getTransaction(hash: string): Promise<rpc.Api.GetTransactionResponse>;
  getEvents(request: rpc.Api.GetEventsRequest): Promise<rpc.Api.GetEventsResponse>;
  getLatestLedger(): Promise<rpc.Api.GetLatestLedgerResponse>;
  fundAddress(address: string): Promise<rpc.Api.GetSuccessfulTransactionResponse>;
}

const EVENTS_PAGE_LIMIT = 200;
const SIMULATION_TIMEOUT_SECONDS = 60;
const FUND_ATTEMPTS = 3;
const READ_ATTEMPTS = 4;
const SUBMIT_ATTEMPTS = 2;
// Maximum inclusion fee per operation (0.001 XLM). Only the ledger's going rate is charged, so bidding above the
// 100-stroop minimum costs nothing until testnet is busy.
const INCLUSION_FEE = '10000';
// Extra resource fee declared on top of the simulation, at most 5 XLM. Unused refundable fee is returned.
const HEADROOM_CAP_STROOPS = 50_000_000n;
const TRANSIENT_ERROR = /ECONNRESET|ETIMEDOUT|ECONNREFUSED|ENOTFOUND|EAI_AGAIN|fetch failed|socket hang up|status code (429|5\d\d)/i;

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

// The simulation quotes the resources for the ledger state it saw. A drill fires controls in parallel, so another
// control can create an entry this one reads before it executes (seen on testnet: a partial freeze landed in the
// same ledger just before a forced transfer, which then owed rent on the new frozen-balance entry and failed with
// an insufficient refundable fee). Declaring up to twice the quoted resource fee absorbs that.
export function withFeeHeadroom(tx: Transaction, networkPassphrase: string): Transaction {
  const envelope = tx.toEnvelope();
  if (envelope.type !== 'envelopeTypeTx' || envelope.value.tx.ext.type !== 'sorobanData') {
    return tx;
  }
  const { sourceAccount, fee, seqNum, cond, memo, operations } = envelope.value.tx;
  const data = envelope.value.tx.ext.value;
  const quoted = data.resourceFee;
  const extra = quoted < HEADROOM_CAP_STROOPS ? quoted : HEADROOM_CAP_STROOPS;
  if (BigInt(fee) + extra > 0xffff_ffffn) {
    return tx;
  }
  const padded = new xdr.SorobanTransactionData({ ext: data.ext, resources: data.resources, resourceFee: quoted + extra });
  const body = new xdr.Transaction({
    sourceAccount,
    fee: Number(BigInt(fee) + extra),
    seqNum,
    cond,
    memo,
    operations,
    ext: xdr.TransactionExt.sorobanData(padded),
  });
  return new Transaction(
    xdr.TransactionEnvelope.envelopeTypeTx(new xdr.TransactionV1Envelope({ tx: body, signatures: [] })),
    networkPassphrase,
  );
}

function toChainEvent(event: rpc.Api.EventResponse, fallbackContractId: string): ChainEvent {
  return {
    id: event.id,
    ledger: event.ledger,
    ledgerClosedAt: event.ledgerClosedAt,
    txHash: event.txHash,
    contractId: event.contractId?.contractId() ?? fallbackContractId,
    topic: event.topic,
    value: event.value,
  };
}

// ChainPort for Stellar testnet over Soroban RPC. Every transaction from one signer waits for
// that signer's previous transaction to land or fail: Stellar Core accepts one pending transaction per account.
export class RpcChain implements ChainPort {
  readonly mode = 'testnet' as const;
  private readonly server: RpcServerLike;
  private readonly networkPassphrase: string;
  private readonly pollIntervalMs: number;
  private readonly txTimeoutMs: number;
  private readonly signerTails = new Map<string, Promise<void>>();

  constructor(options: {
    rpcUrl: string;
    networkPassphrase: string;
    server?: RpcServerLike;
    pollIntervalMs?: number;
    txTimeoutMs?: number;
  }) {
    if (options.networkPassphrase !== TESTNET_PASSPHRASE) {
      throw new Error('refusing non-testnet network: RpcChain only signs for the Stellar testnet passphrase');
    }
    this.networkPassphrase = options.networkPassphrase;
    this.server = options.server ?? new rpc.Server(options.rpcUrl);
    this.pollIntervalMs = options.pollIntervalMs ?? 1000;
    this.txTimeoutMs = options.txTimeoutMs ?? 60_000;
  }

  // Reads are safe to repeat, so a dropped connection or a rate limit does not abort a drill.
  private async read<T>(request: () => Promise<T>): Promise<T> {
    for (let attempt = 1; ; attempt += 1) {
      try {
        return await request();
      } catch (error) {
        if (attempt >= READ_ATTEMPTS || !TRANSIENT_ERROR.test(messageOf(error))) {
          throw error;
        }
        await sleep(this.pollIntervalMs * attempt);
      }
    }
  }

  async latestLedger(): Promise<number> {
    return (await this.read(() => this.server.getLatestLedger())).sequence;
  }

  // Friendbot rate-limits bursts, so funding retries with a growing pause.
  async fund(address: string): Promise<void> {
    for (let attempt = 1; ; attempt += 1) {
      try {
        await this.server.fundAddress(address);
        return;
      } catch (error) {
        if (attempt >= FUND_ATTEMPTS) {
          throw new Error(`friendbot could not fund ${address}: ${messageOf(error)}`);
        }
        await sleep(this.pollIntervalMs * attempt);
      }
    }
  }

  // Testnet upload fees can exceed one friendbot grant, so gather more: fund throwaway accounts and merge each
  // into `address`. Their keys are never stored; the merge closes them.
  async topUp(address: string, grants: number): Promise<void> {
    await Promise.all(
      Array.from({ length: grants }, async () => {
        const donor = Keypair.random();
        await this.fund(donor.publicKey());
        await this.mergeInto(donor, address);
      }),
    );
  }

  // Account merge is a classic operation: it is signed and sent without the Soroban prepare step.
  private async mergeInto(source: Keypair, destination: string): Promise<void> {
    const operation = Operation.accountMerge({ destination });
    const account = await this.server.getAccount(source.publicKey());
    const tx = this.build(account, operation, Math.ceil(this.txTimeoutMs / 1000));
    tx.sign(source);
    const hash = Buffer.from(tx.hash()).toString('hex');
    const sent = await this.server.sendTransaction(tx);
    if (sent.status !== 'PENDING' && sent.status !== 'DUPLICATE') {
      const reason = resultCode(sent.errorResult) ?? sent.status;
      throw new TxFailedError(`account merge rejected: ${failureText(reason)}`, null, hash, null, reason);
    }
    await this.awaitResult(source.publicKey(), operation, hash, Date.now() + this.txTimeoutMs);
  }

  invoke(signer: Keypair, spec: InvokeSpec): Promise<TxReceipt> {
    const operation = new Contract(spec.contractId).call(spec.method, ...spec.args);
    return this.serialize(signer.publicKey(), () => this.submit(signer, operation));
  }

  async simulate(sourceAddress: string, spec: InvokeSpec): Promise<SimResult> {
    const operation = new Contract(spec.contractId).call(spec.method, ...spec.args);
    const sim = await this.read(() =>
      this.server.simulateTransaction(this.build(new Account(sourceAddress, '0'), operation, SIMULATION_TIMEOUT_SECONDS)),
    );
    if (rpc.Api.isSimulationError(sim)) {
      return {
        ok: false,
        errorCode: parseContractErrorCode(sim.error),
        message: sim.error,
        latestLedger: sim.latestLedger,
      };
    }
    return { ok: true, returnValue: sim.result?.retval ?? null, latestLedger: sim.latestLedger };
  }

  async getEvents(query: EventQuery): Promise<EventPage> {
    const filter: rpc.Api.EventFilter = { type: 'contract', contractIds: [query.contractId] };
    if (query.topics.length > 0) {
      filter.topics = query.topics.map((topic) => [...topic]);
    }
    const filters = [filter];
    const events: ChainEvent[] = [];
    let page = await this.read(() =>
      this.server.getEvents({ startLedger: query.startLedger, filters, limit: EVENTS_PAGE_LIMIT }),
    );
    for (;;) {
      for (const event of page.events) {
        events.push(toChainEvent(event, query.contractId));
      }
      if (page.events.length < EVENTS_PAGE_LIMIT) {
        return { events, latestLedger: page.latestLedger };
      }
      const { cursor } = page;
      page = await this.read(() => this.server.getEvents({ cursor, filters, limit: EVENTS_PAGE_LIMIT }));
    }
  }

  async uploadWasm(signer: Keypair, wasm: Uint8Array): Promise<string> {
    const operation = Operation.uploadContractWasm({ wasm });
    const receipt = await this.serialize(signer.publicKey(), () => this.submit(signer, operation));
    const value = receipt.returnValue;
    const hash: unknown = value !== null && value.type === 'scvBytes' ? scValToNative(value) : null;
    if (!(hash instanceof Uint8Array)) {
      throw new TxFailedError('wasm upload returned no wasm hash', null, receipt.hash, receipt.ledger);
    }
    return Buffer.from(hash).toString('hex');
  }

  async deployContract(
    signer: Keypair,
    wasmHashHex: string,
    constructorArgs: readonly xdr.ScVal[],
  ): Promise<DeployResult> {
    const operation = Operation.createCustomContract({
      address: new Address(signer.publicKey()),
      wasmHash: Buffer.from(wasmHashHex, 'hex'),
      constructorArgs: [...constructorArgs],
      salt: randomBytes(32),
    });
    const receipt = await this.serialize(signer.publicKey(), () => this.submit(signer, operation));
    if (receipt.returnValue === null) {
      throw new TxFailedError('contract deploy returned no contract address', null, receipt.hash, receipt.ledger);
    }
    return { contractId: scToAddress(receipt.returnValue), receipt };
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

  private build(account: Account, operation: xdr.Operation, timeoutSeconds: number): Transaction {
    return new TransactionBuilder(account, { fee: INCLUSION_FEE, networkPassphrase: this.networkPassphrase })
      .addOperation(operation)
      .setTimeout(timeoutSeconds)
      .build();
  }

  // A transaction that FAILED for a resource reason is simulated against the new state and sent once more.
  private async submit(signer: Keypair, operation: xdr.Operation): Promise<TxReceipt> {
    let resubmittedAfter: TxReceipt['resubmittedAfter'];
    for (let attempt = 1; ; attempt += 1) {
      try {
        const receipt = await this.submitOnce(signer, operation);
        return resubmittedAfter === undefined ? receipt : { ...receipt, resubmittedAfter };
      } catch (error) {
        const retry =
          attempt < SUBMIT_ATTEMPTS &&
          error instanceof TxFailedError &&
          error.hash !== null &&
          error.resultCode !== null &&
          RETRYABLE_FAILURES.has(error.resultCode);
        if (!retry) {
          throw error;
        }
        resubmittedAfter = { hash: error.hash, reason: failureText(error.resultCode) };
      }
    }
  }

  // Simulate (prepareTransaction), sign, send; rebuild with a fresh sequence on TRY_AGAIN_LATER or txBadSeq.
  private async submitOnce(signer: Keypair, operation: xdr.Operation): Promise<TxReceipt> {
    const source = signer.publicKey();
    const deadline = Date.now() + this.txTimeoutMs;
    for (;;) {
      let account: Account;
      try {
        account = await this.read(() => this.server.getAccount(source));
      } catch (error) {
        throw new TxFailedError(`cannot load account ${source}: ${messageOf(error)}`, null, null, null);
      }
      // The transaction expires when this call gives up, so a timed-out transaction can never land later.
      const timeoutSeconds = Math.max(1, Math.ceil((deadline - Date.now()) / 1000));
      let prepared: Transaction | FeeBumpTransaction;
      try {
        prepared = await this.prepareSigned(signer, this.build(account, operation, timeoutSeconds));
      } catch (error) {
        const message = messageOf(error);
        throw new TxFailedError(message, parseContractErrorCode(message), null, null);
      }
      const hash = Buffer.from(prepared.hash()).toString('hex');
      let sent: rpc.Api.SendTransactionResponse;
      try {
        sent = await this.server.sendTransaction(prepared);
      } catch {
        // The request may have reached the network: wait for this exact hash rather than submit a second
        // transaction, so a control can never execute twice.
        return this.awaitResult(source, operation, hash, deadline);
      }
      if (sent.status === 'PENDING' || sent.status === 'DUPLICATE') {
        return this.awaitResult(source, operation, hash, deadline);
      }
      const resultType = resultCode(sent.errorResult);
      if (sent.status !== 'TRY_AGAIN_LATER' && resultType !== 'txBadSeq') {
        const reason = resultType ?? sent.status;
        throw new TxFailedError(`transaction rejected: ${failureText(reason)}`, null, hash, null, resultType);
      }
      if (Date.now() >= deadline) {
        throw new TxFailedError(`timed out submitting transaction (${resultType ?? sent.status})`, null, hash, null);
      }
      await sleep(this.pollIntervalMs);
    }
  }

  // Testnet rent can price a Wasm upload above the uint32 fee of a plain transaction. Then, as the Stellar CLI
  // does, the inner transaction bids 0 and a fee bump (64-bit fee) from the same account pays the resource fee.
  private async prepareSigned(signer: Keypair, tx: Transaction): Promise<Transaction | FeeBumpTransaction> {
    try {
      const simulated = await this.read(() => this.server.prepareTransaction(tx));
      const prepared = withFeeHeadroom(simulated, this.networkPassphrase);
      prepared.sign(signer);
      return prepared;
    } catch (error) {
      if (!messageOf(error).includes('maximum uint32')) {
        throw error;
      }
      const sim = await this.server.simulateTransaction(tx);
      const envelope = tx.toEnvelope();
      // Authorization entries would be lost on this path; a Wasm upload has none.
      if (!rpc.Api.isSimulationSuccess(sim) || envelope.type !== 'envelopeTypeTx' || sim.result?.auth.length) {
        throw error;
      }
      const { sourceAccount, seqNum, cond, memo, operations } = envelope.value.tx;
      const ext = xdr.TransactionExt.sorobanData(sim.transactionData.build());
      const body = new xdr.Transaction({ sourceAccount, fee: 0, seqNum, cond, memo, operations, ext });
      const inner = new Transaction(
        xdr.TransactionEnvelope.envelopeTypeTx(new xdr.TransactionV1Envelope({ tx: body, signatures: [] })),
        this.networkPassphrase,
      );
      inner.sign(signer);
      const bump = TransactionBuilder.buildFeeBumpTransaction(signer, BASE_FEE, inner, this.networkPassphrase);
      bump.sign(signer);
      return bump;
    }
  }

  private async awaitResult(
    source: string,
    operation: xdr.Operation,
    hash: string,
    deadline: number,
  ): Promise<TxReceipt> {
    for (;;) {
      await sleep(this.pollIntervalMs);
      let response: rpc.Api.GetTransactionResponse | null;
      try {
        response = await this.server.getTransaction(hash);
      } catch {
        response = null;
      }
      if (response !== null && response.status === rpc.Api.GetTransactionStatus.SUCCESS) {
        return { hash, ledger: response.ledger, closedAt: response.createdAt, returnValue: response.returnValue ?? null };
      }
      if (response !== null && response.status === rpc.Api.GetTransactionStatus.FAILED) {
        throw await this.failure(source, operation, hash, response.ledger, failedResultCode(response));
      }
      if (Date.now() >= deadline) {
        throw new TxFailedError(`timed out waiting for transaction ${hash}`, null, hash, null);
      }
    }
  }

  // The result code says which limit or check failed; re-simulating the operation recovers a contract error.
  private async failure(
    source: string,
    operation: xdr.Operation,
    hash: string,
    ledger: number,
    reason: string | null,
  ): Promise<TxFailedError> {
    let detail: string | null = null;
    let code: number | null = null;
    try {
      const sim = await this.server.simulateTransaction(
        this.build(new Account(source, '0'), operation, SIMULATION_TIMEOUT_SECONDS),
      );
      if (rpc.Api.isSimulationError(sim)) {
        detail = sim.error;
        code = parseContractErrorCode(sim.error);
      }
    } catch (error) {
      detail = `re-simulation failed: ${messageOf(error)}`;
    }
    const why = [reason === null ? null : failureText(reason), detail].filter((part) => part !== null).join('; ');
    return new TxFailedError(
      `transaction ${hash} failed in ledger ${ledger}: ${why || 'the network gave no reason'}`,
      code,
      hash,
      ledger,
      reason,
    );
  }
}
