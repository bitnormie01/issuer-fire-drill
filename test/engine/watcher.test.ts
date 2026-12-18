import { Keypair, StrKey, xdr } from '@stellar/stellar-sdk';
import { describe, expect, it } from 'vitest';
import type {
  ChainEvent,
  ChainPort,
  DeployResult,
  EventPage,
  EventQuery,
  SimResult,
  TxReceipt,
} from '../../src/core/chain-port.js';
import { addressVal, boolVal, i128Val, symbolVal, topicFilterSegment } from '../../src/core/scval.js';
import {
  DetectionTimeoutError,
  decodeTransferEvent,
  waitForTransfer,
  type TransferEvent,
} from '../../src/engine/watcher.js';

const tokenId = StrKey.encodeContract(Buffer.alloc(32, 9));
const victim = Keypair.random().publicKey();
const mule = Keypair.random().publicKey();
const other = Keypair.random().publicKey();

function event(id: string, ledger: number, from: string, to: string, value: xdr.ScVal, symbol = 'transfer'): ChainEvent {
  return {
    id,
    ledger,
    ledgerClosedAt: new Date((1_800_000_000 + ledger * 5) * 1000).toISOString(),
    txHash: `hash-${id}`,
    contractId: tokenId,
    topic: [symbolVal(symbol), addressVal(from), addressVal(to)],
    value,
  };
}

// Only getEvents and latestLedger are scripted; the watcher must not call anything else.
class ScriptedChain implements ChainPort {
  readonly mode = 'simulated' as const;
  readonly queries: EventQuery[] = [];
  private calls = 0;

  constructor(private readonly pages: readonly EventPage[]) {}

  private current(): EventPage {
    const page = this.pages[Math.min(this.calls, this.pages.length - 1)];
    if (page === undefined) {
      throw new Error('no scripted pages');
    }
    return page;
  }

  async getEvents(query: EventQuery): Promise<EventPage> {
    this.queries.push(query);
    const page = this.current();
    this.calls += 1;
    return page;
  }

  async latestLedger(): Promise<number> {
    return this.current().latestLedger;
  }

  async fund(): Promise<void> {
    throw new Error('fund is not used by the watcher');
  }

  async invoke(): Promise<TxReceipt> {
    throw new Error('invoke is not used by the watcher');
  }

  async simulate(): Promise<SimResult> {
    throw new Error('simulate is not used by the watcher');
  }

  async uploadWasm(): Promise<string> {
    throw new Error('uploadWasm is not used by the watcher');
  }

  async deployContract(): Promise<DeployResult> {
    throw new Error('deployContract is not used by the watcher');
  }
}

describe('decodeTransferEvent', () => {
  it('decodes a single-value i128 amount', () => {
    expect(decodeTransferEvent(event('0000000010-0000', 10, victim, mule, i128Val(600n)))).toEqual({
      from: victim,
      to: mule,
      amount: 600n,
      ledger: 10,
      txHash: 'hash-0000000010-0000',
      id: '0000000010-0000',
    });
  });

  it('decodes the amount entry of a map value', () => {
    const value = xdr.ScVal.scvMap([new xdr.ScMapEntry({ key: symbolVal('amount'), val: i128Val(5n) })]);
    expect(decodeTransferEvent(event('0000000011-0000', 11, victim, mule, value))?.amount).toBe(5n);
  });

  it('returns null for anything that is not a transfer', () => {
    expect(decodeTransferEvent(event('a', 1, victim, mule, i128Val(1n), 'mint'))).toBeNull();
    expect(decodeTransferEvent(event('b', 1, victim, mule, boolVal(true)))).toBeNull();
    const short = event('c', 1, victim, mule, i128Val(1n));
    expect(decodeTransferEvent({ ...short, topic: short.topic.slice(0, 2) })).toBeNull();
    expect(decodeTransferEvent({ ...short, topic: [addressVal(victim), addressVal(victim), addressVal(mule)] })).toBeNull();
    const noAmount = xdr.ScVal.scvMap([new xdr.ScMapEntry({ key: symbolVal('memo'), val: i128Val(5n) })]);
    expect(decodeTransferEvent(event('d', 1, victim, mule, noAmount))).toBeNull();
  });
});

describe('waitForTransfer', () => {
  it('polls transfer events from startLedger, dedupes by id and reports the detecting ledger', async () => {
    const unrelated = event('0000000101-0000', 101, other, mule, i128Val(50n));
    const incident = event('0000000102-0000', 102, victim, mule, i128Val(600n));
    const chain = new ScriptedChain([
      { events: [], latestLedger: 100 },
      { events: [unrelated], latestLedger: 101 },
      { events: [unrelated, incident], latestLedger: 103 },
    ]);
    const seen: string[] = [];
    const result = await waitForTransfer(chain, {
      tokenId,
      startLedger: 100,
      pollIntervalMs: 1,
      timeoutLedgers: 20,
      matches: (candidate: TransferEvent) => {
        seen.push(candidate.id);
        return candidate.from === victim && candidate.amount >= 500n;
      },
    });
    expect(result.event.id).toBe('0000000102-0000');
    expect(result.event.txHash).toBe('hash-0000000102-0000');
    expect(result.detectedAtLedger).toBe(103);
    expect(seen).toEqual(['0000000101-0000', '0000000102-0000']);
    expect(chain.queries).toHaveLength(3);
    expect(chain.queries[0]).toEqual({
      contractId: tokenId,
      topics: [[topicFilterSegment('transfer'), '*', '*']],
      startLedger: 100,
    });
  });

  it('skips events that cannot be decoded', async () => {
    const odd = event('0000000101-0000', 101, victim, mule, boolVal(true));
    const incident = event('0000000101-0001', 101, victim, mule, i128Val(700n));
    const chain = new ScriptedChain([{ events: [odd, incident], latestLedger: 101 }]);
    const result = await waitForTransfer(chain, {
      tokenId,
      startLedger: 100,
      pollIntervalMs: 1,
      timeoutLedgers: 20,
      matches: () => true,
    });
    expect(result.event.amount).toBe(700n);
    expect(result.detectedAtLedger).toBe(101);
  });

  it('times out once timeoutLedgers have passed since startLedger', async () => {
    const chain = new ScriptedChain([
      { events: [], latestLedger: 100 },
      { events: [], latestLedger: 101 },
      { events: [event('0000000102-0000', 102, other, mule, i128Val(1n))], latestLedger: 102 },
      { events: [], latestLedger: 103 },
    ]);
    const error: unknown = await waitForTransfer(chain, {
      tokenId,
      startLedger: 100,
      pollIntervalMs: 1,
      timeoutLedgers: 3,
      matches: (candidate) => candidate.from === victim,
    }).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(DetectionTimeoutError);
    if (!(error instanceof DetectionTimeoutError)) {
      throw new Error('expected DetectionTimeoutError');
    }
    expect(error.name).toBe('DetectionTimeoutError');
    expect(error.startLedger).toBe(100);
    expect(error.timeoutLedgers).toBe(3);
    expect(error.message).toBe('no matching transfer within 3 ledgers after ledger 100');
    expect(chain.queries).toHaveLength(4);
  });
});
