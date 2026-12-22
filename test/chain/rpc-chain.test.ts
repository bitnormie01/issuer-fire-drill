import { Account, Contract, FeeBumpTransaction, Keypair, Networks, SorobanDataBuilder, StrKey, TransactionBuilder, rpc, xdr, type Transaction } from '@stellar/stellar-sdk';
import { describe, expect, it } from 'vitest';
import { failureText, resultCode } from '../../src/chain/failures.js';
import { RpcChain, withFeeHeadroom, type RpcServerLike } from '../../src/chain/rpc-chain.js';
import { TxFailedError, type InvokeSpec } from '../../src/core/chain-port.js';
import { addressVal, boolVal, bytesVal, i128Val, scToBool, symbolVal, topicFilterSegment } from '../../src/core/scval.js';
import { TESTNET_PASSPHRASE, TESTNET_RPC_URL } from '../../src/core/types.js';

type SendResponse = rpc.Api.SendTransactionResponse;
type TxResponse = rpc.Api.GetTransactionResponse;
type SimResponse = rpc.Api.SimulateTransactionResponse;

const TOKEN = StrKey.encodeContract(Buffer.alloc(32, 1));
const SPEC: InvokeSpec = { contractId: TOKEN, method: 'pause', args: [] };

function sendResponse(status: SendResponse['status'], hash: string, errorResult?: xdr.TransactionResult): SendResponse {
  const base = { status, hash, latestLedger: 1, latestLedgerCloseTime: 1 };
  return errorResult === undefined ? base : { ...base, errorResult };
}

function txResult(result: xdr.TransactionResultResult): xdr.TransactionResult {
  return new xdr.TransactionResult({ feeCharged: 100n, result, ext: xdr.TransactionResultExt.v0() });
}

// Only the fields RpcChain reads are filled in.
function landed(ledger: number, returnValue: xdr.ScVal | null): TxResponse {
  const response = { status: rpc.Api.GetTransactionStatus.SUCCESS, ledger, createdAt: 1_800_000_000 + ledger * 5 };
  return (returnValue === null ? response : { ...response, returnValue }) as unknown as TxResponse;
}

function failedAt(ledger: number): TxResponse {
  return { status: rpc.Api.GetTransactionStatus.FAILED, ledger, createdAt: 1_800_000_000 + ledger * 5 } as unknown as TxResponse;
}

function notFound(): TxResponse {
  return { status: rpc.Api.GetTransactionStatus.NOT_FOUND } as unknown as TxResponse;
}

function simError(message: string): SimResponse {
  return { id: '1', latestLedger: 77, events: [], _parsed: true, error: message };
}

function simSuccess(retval: xdr.ScVal): SimResponse {
  return {
    id: '1',
    latestLedger: 77,
    events: [],
    _parsed: true,
    transactionData: new SorobanDataBuilder(),
    minResourceFee: '0',
    result: { auth: [], retval },
  };
}

function eventPage(count: number, start: number, cursor: string, latestLedger: number): rpc.Api.GetEventsResponse {
  const from = Keypair.random().publicKey();
  const to = Keypair.random().publicKey();
  const events: rpc.Api.EventResponse[] = [];
  for (let index = 0; index < count; index += 1) {
    events.push({
      id: `event-${start + index}`,
      type: 'contract',
      ledger: 10 + index,
      ledgerClosedAt: '2026-12-18T12:00:00Z',
      transactionIndex: 1,
      operationIndex: 0,
      txHash: 'ab'.repeat(32),
      ...(index % 2 === 0 ? { contractId: new Contract(TOKEN) } : {}),
      topic: [symbolVal('transfer'), addressVal(from), addressVal(to)],
      value: i128Val(BigInt(index + 1)),
    });
  }
  return {
    events,
    cursor,
    latestLedger,
    oldestLedger: 1,
    latestLedgerCloseTime: '0',
    oldestLedgerCloseTime: '0',
  };
}

// A scripted rpc.Server: every call is logged in order; tests replace the scripts they need.
class FakeServer implements RpcServerLike {
  readonly calls: string[] = [];
  readonly sent: Transaction[] = [];
  readonly bumped: FeeBumpTransaction[] = [];
  readonly simulated: Transaction[] = [];
  readonly eventRequests: rpc.Api.GetEventsRequest[] = [];
  readonly funded: string[] = [];
  returnValue: xdr.ScVal | null = null;
  pollsBeforeLanding = 0;
  fundFailures = 0;
  eventPages: rpc.Api.GetEventsResponse[] = [];
  prepare: (tx: Transaction) => Promise<Transaction> = async (tx) => tx;
  send: (tx: Transaction, hash: string) => SendResponse = (_tx, hash) => sendResponse('PENDING', hash);
  status: ((hash: string) => TxResponse) | null = null;
  simulation: (tx: Transaction) => SimResponse = () => simSuccess(boolVal(true));
  private sequence = 1000n;
  private ledger = 500;
  private readonly polls = new Map<string, number>();

  async getAccount(address: string): Promise<Account> {
    this.calls.push(`getAccount ${address}`);
    this.sequence += 1n;
    return new Account(address, this.sequence.toString());
  }

  async prepareTransaction(tx: Transaction): Promise<Transaction> {
    this.calls.push('prepareTransaction');
    return this.prepare(tx);
  }

  async simulateTransaction(tx: Transaction): Promise<SimResponse> {
    this.calls.push('simulateTransaction');
    this.simulated.push(tx);
    return this.simulation(tx);
  }

  async sendTransaction(tx: Transaction | FeeBumpTransaction): Promise<SendResponse> {
    const hash = Buffer.from(tx.hash()).toString('hex');
    this.calls.push(`sendTransaction ${hash}`);
    if (tx instanceof FeeBumpTransaction) {
      this.bumped.push(tx);
      return sendResponse('PENDING', hash);
    }
    this.sent.push(tx);
    return this.send(tx, hash);
  }

  async getTransaction(hash: string): Promise<TxResponse> {
    if (this.status !== null) {
      return this.status(hash);
    }
    const seen = (this.polls.get(hash) ?? 0) + 1;
    this.polls.set(hash, seen);
    if (seen <= this.pollsBeforeLanding) {
      return notFound();
    }
    this.ledger += 1;
    this.calls.push(`landed ${hash}`);
    return landed(this.ledger, this.returnValue);
  }

  async getEvents(request: rpc.Api.GetEventsRequest): Promise<rpc.Api.GetEventsResponse> {
    this.eventRequests.push(request);
    const page = this.eventPages.shift();
    if (page === undefined) {
      throw new Error('no scripted event page left');
    }
    return page;
  }

  async getLatestLedger(): Promise<rpc.Api.GetLatestLedgerResponse> {
    return { sequence: 4242 } as unknown as rpc.Api.GetLatestLedgerResponse;
  }

  async fundAddress(address: string): Promise<rpc.Api.GetSuccessfulTransactionResponse> {
    this.funded.push(address);
    if (this.fundFailures > 0) {
      this.fundFailures -= 1;
      throw new Error('friendbot is busy');
    }
    return landed(1, null) as unknown as rpc.Api.GetSuccessfulTransactionResponse;
  }
}

function chainOn(server: FakeServer, txTimeoutMs = 5_000): RpcChain {
  return new RpcChain({
    rpcUrl: TESTNET_RPC_URL,
    networkPassphrase: TESTNET_PASSPHRASE,
    server,
    pollIntervalMs: 1,
    txTimeoutMs,
  });
}

async function rejection(promise: Promise<unknown>): Promise<TxFailedError> {
  try {
    await promise;
  } catch (error) {
    expect(error).toBeInstanceOf(TxFailedError);
    if (error instanceof TxFailedError) {
      return error;
    }
  }
  throw new Error('expected a TxFailedError');
}

function nth(calls: readonly string[], entry: string, occurrence: number): number {
  let seen = 0;
  for (const [index, call] of calls.entries()) {
    if (call === entry) {
      seen += 1;
      if (seen === occurrence) {
        return index;
      }
    }
  }
  return -1;
}

describe('RpcChain testnet guard', () => {
  it('refuses any passphrase other than testnet', () => {
    const server = new FakeServer();
    expect(
      () => new RpcChain({ rpcUrl: 'https://mainnet.sorobanrpc.com', networkPassphrase: Networks.PUBLIC, server }),
    ).toThrow('refusing non-testnet network');
    expect(server.calls).toEqual([]);
  });

  it('builds its own rpc.Server for testnet without touching the network', () => {
    const chain = new RpcChain({ rpcUrl: TESTNET_RPC_URL, networkPassphrase: TESTNET_PASSPHRASE });
    expect(chain.mode).toBe('testnet');
  });
});

describe('RpcChain.invoke', () => {
  it('prepares, signs, sends and returns the landed receipt', async () => {
    const server = new FakeServer();
    server.returnValue = boolVal(true);
    const signer = Keypair.random();
    const receipt = await chainOn(server).invoke(signer, SPEC);
    expect(server.sent).toHaveLength(1);
    const tx = server.sent[0];
    if (tx === undefined) {
      throw new Error('nothing was sent');
    }
    expect(tx.source).toBe(signer.publicKey());
    expect(tx.networkPassphrase).toBe(TESTNET_PASSPHRASE);
    expect(tx.signatures).toHaveLength(1);
    expect(tx.operations.map((operation) => operation.type)).toEqual(['invokeHostFunction']);
    expect(receipt.hash).toBe(Buffer.from(tx.hash()).toString('hex'));
    expect(receipt.ledger).toBe(501);
    expect(receipt.closedAt).toBe(1_800_000_000 + 501 * 5);
    expect(receipt.returnValue === null ? null : scToBool(receipt.returnValue)).toBe(true);
  });

  it('maps a simulation error to TxFailedError with the contract code and sends nothing', async () => {
    const server = new FakeServer();
    server.prepare = async () => {
      throw new Error('HostError: Error(Contract, #302)\nEvent log (newest first): ...');
    };
    const error = await rejection(chainOn(server).invoke(Keypair.random(), SPEC));
    expect(error.errorCode).toBe(302);
    expect(error.hash).toBeNull();
    expect(error.ledger).toBeNull();
    expect(server.sent).toHaveLength(0);
  });

  it('rebuilds with a fresh sequence after TRY_AGAIN_LATER', async () => {
    const server = new FakeServer();
    const statuses: SendResponse['status'][] = ['TRY_AGAIN_LATER', 'PENDING'];
    server.send = (_tx, hash) => sendResponse(statuses.shift() ?? 'PENDING', hash);
    const signer = Keypair.random();
    const receipt = await chainOn(server).invoke(signer, SPEC);
    expect(server.sent).toHaveLength(2);
    expect(server.calls.filter((call) => call === `getAccount ${signer.publicKey()}`)).toHaveLength(2);
    expect(server.sent[0]?.sequence).not.toBe(server.sent[1]?.sequence);
    expect(receipt.hash).toBe(Buffer.from(server.sent[1]?.hash() ?? new Uint8Array()).toString('hex'));
  });

  it('rebuilds after an ERROR with txBadSeq', async () => {
    const server = new FakeServer();
    let first = true;
    server.send = (_tx, hash) => {
      if (first) {
        first = false;
        return sendResponse('ERROR', hash, txResult(xdr.TransactionResultResult.txBadSeq()));
      }
      return sendResponse('PENDING', hash);
    };
    await chainOn(server).invoke(Keypair.random(), SPEC);
    expect(server.sent).toHaveLength(2);
  });

  it('fails at once on any other send ERROR', async () => {
    const server = new FakeServer();
    server.send = (_tx, hash) => sendResponse('ERROR', hash, txResult(xdr.TransactionResultResult.txInsufficientFee()));
    const error = await rejection(chainOn(server).invoke(Keypair.random(), SPEC));
    expect(error.message).toContain('(txInsufficientFee)');
    expect(error.errorCode).toBeNull();
    expect(server.sent).toHaveLength(1);
  });

  it('re-simulates a FAILED transaction to recover the contract error code', async () => {
    const server = new FakeServer();
    server.status = () => failedAt(321);
    server.simulation = () => simError('HostError: Error(Contract, #313)');
    const signer = Keypair.random();
    const error = await rejection(chainOn(server).invoke(signer, SPEC));
    const hash = Buffer.from(server.sent[0]?.hash() ?? new Uint8Array()).toString('hex');
    expect(error.errorCode).toBe(313);
    expect(error.hash).toBe(hash);
    expect(error.ledger).toBe(321);
    expect(error.message).toContain(`transaction ${hash} failed in ledger 321`);
    expect(server.simulated[0]?.source).toBe(signer.publicKey());
  });

  it('times out when the transaction never lands', async () => {
    const server = new FakeServer();
    server.status = () => notFound();
    const error = await rejection(chainOn(server, 30).invoke(Keypair.random(), SPEC));
    expect(error.message).toMatch(/^timed out waiting for transaction [0-9a-f]{64}$/);
    expect(error.hash).not.toBeNull();
  });

  it('runs one signer one transaction at a time while other signers proceed', async () => {
    const server = new FakeServer();
    server.pollsBeforeLanding = 3;
    const a = Keypair.random();
    const b = Keypair.random();
    const chain = chainOn(server);
    const [first, second, other] = await Promise.all([
      chain.invoke(a, SPEC),
      chain.invoke(a, { ...SPEC, method: 'unpause' }),
      chain.invoke(b, SPEC),
    ]);
    const firstLanded = server.calls.indexOf(`landed ${first.hash}`);
    expect(firstLanded).toBeGreaterThanOrEqual(0);
    expect(nth(server.calls, `getAccount ${a.publicKey()}`, 2)).toBeGreaterThan(firstLanded);
    expect(server.calls.indexOf(`getAccount ${b.publicKey()}`)).toBeLessThan(firstLanded);
    expect(second.ledger).toBeGreaterThan(first.ledger);
    expect(other.hash).not.toBe(first.hash);
  });
});

describe('RpcChain reads', () => {
  it('simulates from an unfunded-looking account and maps success', async () => {
    const server = new FakeServer();
    server.simulation = () => simSuccess(boolVal(true));
    const source = Keypair.random().publicKey();
    const result = await chainOn(server).simulate(source, { contractId: TOKEN, method: 'paused', args: [] });
    expect(result).toEqual({ ok: true, returnValue: boolVal(true), latestLedger: 77 });
    expect(server.simulated[0]?.source).toBe(source);
    expect(server.simulated[0]?.sequence).toBe('1');
    expect(server.sent).toHaveLength(0);
  });

  it('maps a simulation error without throwing', async () => {
    const server = new FakeServer();
    server.simulation = () => simError('HostError: Error(Contract, #1000)');
    const result = await chainOn(server).simulate(Keypair.random().publicKey(), SPEC);
    expect(result).toEqual({
      ok: false,
      errorCode: 1000,
      message: 'HostError: Error(Contract, #1000)',
      latestLedger: 77,
    });
  });

  it('pages through getEvents and maps every event', async () => {
    const server = new FakeServer();
    server.eventPages = [eventPage(200, 0, 'cursor-1', 20), eventPage(1, 200, 'cursor-2', 21)];
    const topics = [[topicFilterSegment('transfer'), '*', '*']];
    const page = await chainOn(server).getEvents({ contractId: TOKEN, topics, startLedger: 7 });
    expect(page.events).toHaveLength(201);
    expect(page.latestLedger).toBe(21);
    expect(page.events.every((event) => event.contractId === TOKEN)).toBe(true);
    expect(page.events[200]?.id).toBe('event-200');
    expect(page.events[0]?.topic[0]?.toXDR('base64')).toBe(topicFilterSegment('transfer'));
    const filters = [{ type: 'contract', contractIds: [TOKEN], topics: [[topicFilterSegment('transfer'), '*', '*']] }];
    expect(server.eventRequests).toEqual([
      { startLedger: 7, filters, limit: 200 },
      { cursor: 'cursor-1', filters, limit: 200 },
    ]);
  });

  it('reads the latest ledger sequence', async () => {
    expect(await chainOn(new FakeServer()).latestLedger()).toBe(4242);
  });
});

describe('RpcChain deploys and funding', () => {
  it('uploads wasm and returns the hash as lowercase hex', async () => {
    const server = new FakeServer();
    const hash = Buffer.alloc(32, 0xab);
    server.returnValue = bytesVal(hash);
    const result = await chainOn(server).uploadWasm(Keypair.random(), Buffer.from('wasm-bytes'));
    expect(result).toBe('ab'.repeat(32));
    expect(server.sent[0]?.operations.map((operation) => operation.type)).toEqual(['invokeHostFunction']);
  });

  it('wraps an upload priced above the uint32 fee limit in a fee bump with a zero-fee inner transaction', async () => {
    const server = new FakeServer();
    const hash = Buffer.alloc(32, 0xcd);
    server.returnValue = bytesVal(hash);
    server.prepare = async () => {
      throw new Error('Total fee (baseFee * operations + resourceFee) exceeds the maximum uint32 value (4294967295).');
    };
    server.simulation = () => ({
      ...simSuccess(boolVal(true)),
      transactionData: new SorobanDataBuilder().setResourceFee(15_000_000_000n),
    });
    const signer = Keypair.random();
    await expect(chainOn(server).uploadWasm(signer, Buffer.from('wasm-bytes'))).resolves.toBe('cd'.repeat(32));
    expect(server.sent).toEqual([]);
    const bump = server.bumped[0];
    expect(bump?.feeSource).toBe(signer.publicKey());
    expect(BigInt(bump?.fee ?? 0)).toBeGreaterThan(15_000_000_000n);
    expect(bump?.innerTransaction.fee).toBe('0');
    expect(bump?.signatures).toHaveLength(1);
    expect(bump?.innerTransaction.signatures).toHaveLength(1);
  });

  it('deploys a contract and returns its C… id with the receipt', async () => {
    const server = new FakeServer();
    const contractId = StrKey.encodeContract(Buffer.alloc(32, 9));
    server.returnValue = addressVal(contractId);
    const signer = Keypair.random();
    const result = await chainOn(server).deployContract(signer, 'cd'.repeat(32), [addressVal(signer.publicKey())]);
    expect(result.contractId).toBe(contractId);
    expect(result.receipt.hash).toBe(Buffer.from(server.sent[0]?.hash() ?? new Uint8Array()).toString('hex'));
  });

  it('funds through friendbot and retries a busy faucet', async () => {
    const server = new FakeServer();
    server.fundFailures = 2;
    const address = Keypair.random().publicKey();
    await chainOn(server).fund(address);
    expect(server.funded).toEqual([address, address, address]);
  });

  it('tops up by funding throwaway accounts and merging each into the target', async () => {
    const server = new FakeServer();
    const address = Keypair.random().publicKey();
    await chainOn(server).topUp(address, 3);
    expect(new Set(server.funded).size).toBe(3);
    expect(server.funded).not.toContain(address);
    expect(server.sent.map((tx) => tx.source)).toEqual(server.funded);
    for (const tx of server.sent) {
      expect(tx.operations).toEqual([expect.objectContaining({ type: 'accountMerge', destination: address })]);
    }
    expect(server.calls).not.toContain('prepareTransaction');
  });

  it('gives up after three friendbot failures and names the address', async () => {
    const server = new FakeServer();
    server.fundFailures = 3;
    const address = Keypair.random().publicKey();
    await expect(chainOn(server).fund(address)).rejects.toThrow(`friendbot could not fund ${address}: friendbot is busy`);
  });
});

// The result of testnet transaction d81b3da1…, a claw-back that failed because its resource fee was quoted before
// two parallel controls changed the ledger.
const SHORT_FEE_RESULT = 'AAAAAAAALZT/////AAAAAQAAAAAAAAAY////+wAAAAA=';

describe('resource fee headroom and failure decoding', () => {
  const shortFee = (): xdr.TransactionResult => xdr.TransactionResult.fromXDR(SHORT_FEE_RESULT, 'base64');
  const failedShort = (): TxResponse =>
    ({ status: rpc.Api.GetTransactionStatus.FAILED, ledger: 9, createdAt: 45, resultXdr: shortFee() }) as unknown as TxResponse;

  // What prepareTransaction returns: the built transaction plus Soroban data and its resource fee.
  const withResourceFee = async (tx: Transaction, resourceFee: bigint): Promise<Transaction> =>
    TransactionBuilder.cloneFrom(tx, {
      fee: tx.fee,
      sorobanData: new SorobanDataBuilder().setResourceFee(resourceFee).build(),
      networkPassphrase: TESTNET_PASSPHRASE,
    }).build();

  it('names the failure in the real failed claw-back', () => {
    const code = resultCode(shortFee());
    expect(code).toBe('invokeHostFunctionInsufficientRefundableFee');
    expect(failureText(code ?? '')).toContain('refundable resource fee ran out');
  });

  it('declares twice the quoted resource fee', async () => {
    const server = new FakeServer();
    server.prepare = (tx) => withResourceFee(tx, 1_253_619n);
    await chainOn(server).invoke(Keypair.random(), SPEC);
    const envelope = server.sent[0]?.toEnvelope();
    if (envelope?.type !== 'envelopeTypeTx' || envelope.value.tx.ext.type !== 'sorobanData') {
      throw new Error('expected a Soroban transaction');
    }
    expect(envelope.value.tx.ext.value.resourceFee).toBe(2_507_238n);
    expect(server.sent[0]?.signatures).toHaveLength(1);
  });

  it('caps the extra fee at 5 XLM and leaves classic transactions alone', async () => {
    const server = new FakeServer();
    server.prepare = (tx) => withResourceFee(tx, 900_000_000n);
    await chainOn(server).invoke(Keypair.random(), SPEC);
    const sent = server.sent[0];
    if (sent === undefined) {
      throw new Error('nothing sent');
    }
    expect(BigInt(sent.fee)).toBeLessThan(960_000_000n);
    expect(BigInt(sent.fee)).toBeGreaterThanOrEqual(950_000_000n);
    server.prepare = async (tx) => tx;
    await chainOn(server).invoke(Keypair.random(), SPEC);
    const plain = server.sent[1];
    expect(plain === undefined ? null : withFeeHeadroom(plain, TESTNET_PASSPHRASE)).toBe(plain);
  });

  it('simulates and sends once more after a resource failure, and records it', async () => {
    const server = new FakeServer();
    let polled = 0;
    server.status = () => (++polled === 1 ? failedShort() : landed(10, null));
    const receipt = await chainOn(server).invoke(Keypair.random(), SPEC);
    expect(server.sent).toHaveLength(2);
    expect(receipt.ledger).toBe(10);
    expect(receipt.resubmittedAfter?.reason).toContain('invokeHostFunctionInsufficientRefundableFee');
    expect(receipt.resubmittedAfter?.hash).toBe(Buffer.from(server.sent[0]?.hash() ?? new Uint8Array()).toString('hex'));
  });

  it('gives up after the second resource failure with a readable message', async () => {
    const server = new FakeServer();
    server.status = () => failedShort();
    const error = await rejection(chainOn(server).invoke(Keypair.random(), SPEC));
    expect(server.sent).toHaveLength(2);
    expect(error.resultCode).toBe('invokeHostFunctionInsufficientRefundableFee');
    expect(error.message).toContain('ledger state changed after simulation');
  });

  it('repeats a read after a dropped connection, but not after a contract error', async () => {
    const server = new FakeServer();
    let reads = 0;
    server.getLatestLedger = async () => {
      reads += 1;
      if (reads === 1) {
        throw new Error('fetch failed');
      }
      return { sequence: 7 } as unknown as rpc.Api.GetLatestLedgerResponse;
    };
    await expect(chainOn(server).latestLedger()).resolves.toBe(7);
    server.getLatestLedger = async () => {
      reads += 1;
      throw new Error('HostError: Error(Contract, #302)');
    };
    await expect(chainOn(server).latestLedger()).rejects.toThrow('#302');
    expect(reads).toBe(3);
  });
});
