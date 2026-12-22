import type { Keypair, xdr } from '@stellar/stellar-sdk';

export interface InvokeSpec {
  readonly contractId: string;
  readonly method: string;
  readonly args: readonly xdr.ScVal[];
}

export interface TxReceipt {
  readonly hash: string;
  readonly ledger: number;
  readonly closedAt: number;
  readonly returnValue: xdr.ScVal | null;
  // Set when an earlier submission of the same operation failed for a resource reason and was sent again.
  readonly resubmittedAfter?: { readonly hash: string; readonly reason: string };
}

export type SimResult =
  | { readonly ok: true; readonly returnValue: xdr.ScVal | null; readonly latestLedger: number }
  | {
      readonly ok: false;
      readonly errorCode: number | null;
      readonly message: string;
      readonly latestLedger: number;
    };

export interface ChainEvent {
  readonly id: string;
  readonly ledger: number;
  readonly ledgerClosedAt: string;
  readonly txHash: string;
  readonly contractId: string;
  readonly topic: readonly xdr.ScVal[];
  readonly value: xdr.ScVal;
}

export interface EventQuery {
  readonly contractId: string;
  readonly topics: readonly (readonly string[])[];
  readonly startLedger: number;
}

export interface EventPage {
  readonly events: readonly ChainEvent[];
  readonly latestLedger: number;
}

export interface DeployResult {
  readonly contractId: string;
  readonly receipt: TxReceipt;
}

export interface ChainPort {
  readonly mode: 'testnet' | 'simulated';
  latestLedger(): Promise<number>;
  fund(address: string): Promise<void>;
  invoke(signer: Keypair, spec: InvokeSpec): Promise<TxReceipt>;
  simulate(sourceAddress: string, spec: InvokeSpec): Promise<SimResult>;
  getEvents(query: EventQuery): Promise<EventPage>;
  uploadWasm(signer: Keypair, wasm: Uint8Array): Promise<string>;
  deployContract(
    signer: Keypair,
    wasmHashHex: string,
    constructorArgs: readonly xdr.ScVal[],
  ): Promise<DeployResult>;
}

export class TxFailedError extends Error {
  readonly errorCode: number | null;
  readonly hash: string | null;
  readonly ledger: number | null;

  // Protocol result code (e.g. invokeHostFunctionInsufficientRefundableFee), when the network gave one.
  readonly resultCode: string | null;

  constructor(
    message: string,
    errorCode: number | null,
    hash: string | null,
    ledger: number | null,
    resultCode: string | null = null,
  ) {
    super(message);
    this.name = 'TxFailedError';
    this.errorCode = errorCode;
    this.hash = hash;
    this.ledger = ledger;
    this.resultCode = resultCode;
  }
}
