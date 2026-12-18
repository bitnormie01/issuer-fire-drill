import { scValToNative, type xdr } from '@stellar/stellar-sdk';
import type { ChainEvent, ChainPort } from '../core/chain-port.js';
import { scToAddress, scToBigInt, scToSymbol, topicFilterSegment } from '../core/scval.js';

export interface TransferEvent {
  readonly from: string;
  readonly to: string;
  readonly amount: bigint;
  readonly ledger: number;
  readonly txHash: string;
  readonly id: string;
}

export class DetectionTimeoutError extends Error {
  readonly startLedger: number;
  readonly timeoutLedgers: number;

  constructor(startLedger: number, timeoutLedgers: number) {
    super(`no matching transfer within ${timeoutLedgers} ledgers after ledger ${startLedger}`);
    this.name = 'DetectionTimeoutError';
    this.startLedger = startLedger;
    this.timeoutLedgers = timeoutLedgers;
  }
}

function transferAmount(value: xdr.ScVal): bigint | null {
  if (value.type === 'scvMap') {
    const native: unknown = scValToNative(value);
    if (typeof native === 'object' && native !== null && 'amount' in native) {
      const amount: unknown = native.amount;
      return typeof amount === 'bigint' ? amount : null;
    }
    return null;
  }
  try {
    return scToBigInt(value);
  } catch {
    return null;
  }
}

// topic = [Symbol("transfer"), Address from, Address to]; value = i128 amount, or a map with `amount`.
export function decodeTransferEvent(event: ChainEvent): TransferEvent | null {
  if (event.topic.length !== 3) {
    return null;
  }
  const [name, fromVal, toVal] = event.topic;
  if (name === undefined || fromVal === undefined || toVal === undefined) {
    return null;
  }
  if (name.type !== 'scvSymbol' || scToSymbol(name) !== 'transfer') {
    return null;
  }
  if (fromVal.type !== 'scvAddress' || toVal.type !== 'scvAddress') {
    return null;
  }
  const amount = transferAmount(event.value);
  if (amount === null) {
    return null;
  }
  return {
    from: scToAddress(fromVal),
    to: scToAddress(toVal),
    amount,
    ledger: event.ledger,
    txHash: event.txHash,
    id: event.id,
  };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// Polls the token's transfer events until one matches. detectedAtLedger is the latestLedger of the
// poll that first returned the match. Gives up once latestLedger - startLedger >= timeoutLedgers.
export async function waitForTransfer(
  chain: ChainPort,
  options: {
    tokenId: string;
    startLedger: number;
    pollIntervalMs: number;
    timeoutLedgers: number;
    matches: (event: TransferEvent) => boolean;
  },
): Promise<{ event: TransferEvent; detectedAtLedger: number }> {
  const seen = new Set<string>();
  const topics = [[topicFilterSegment('transfer'), '*', '*']];
  for (;;) {
    const page = await chain.getEvents({ contractId: options.tokenId, topics, startLedger: options.startLedger });
    for (const raw of page.events) {
      if (seen.has(raw.id)) {
        continue;
      }
      seen.add(raw.id);
      const decoded = decodeTransferEvent(raw);
      if (decoded !== null && options.matches(decoded)) {
        return { event: decoded, detectedAtLedger: page.latestLedger };
      }
    }
    if (page.latestLedger - options.startLedger >= options.timeoutLedgers) {
      throw new DetectionTimeoutError(options.startLedger, options.timeoutLedgers);
    }
    await sleep(options.pollIntervalMs);
  }
}
