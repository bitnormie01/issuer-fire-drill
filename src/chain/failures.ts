import type { rpc, xdr } from '@stellar/stellar-sdk';

// Plain-language meanings of the protocol result codes a drill can hit. Contract errors are decoded separately
// (core/errors.ts).
const FAILURE_TEXT: Readonly<Record<string, string>> = {
  invokeHostFunctionInsufficientRefundableFee:
    'the refundable resource fee ran out: ledger state changed after simulation, so rent cost more than quoted',
  invokeHostFunctionResourceLimitExceeded: 'the call used more CPU, memory or ledger bytes than it declared',
  invokeHostFunctionEntryArchived: 'a ledger entry the call needs is archived and must be restored first',
  invokeHostFunctionTrapped: 'the contract rejected the call while executing',
  txInsufficientBalance: 'the signing account does not hold enough XLM for the fee and reserve',
  txInsufficientFee: "the fee was below the network's current price",
  txTooLate: 'the transaction expired before a ledger accepted it',
  txBadAuth: 'a signature is missing or does not match the source account',
  txNoAccount: 'the source account does not exist on testnet (it may need funding)',
  txSorobanInvalid: 'the network rejected the declared Soroban resources',
};

// Failures caused by state moving between simulation and execution. A FAILED transaction changed nothing, so
// simulating again and resubmitting cannot execute a control twice.
export const RETRYABLE_FAILURES: ReadonlySet<string> = new Set([
  'invokeHostFunctionInsufficientRefundableFee',
  'invokeHostFunctionResourceLimitExceeded',
]);

export function failureText(code: string): string {
  const text = FAILURE_TEXT[code];
  return text === undefined ? code : `${text} (${code})`;
}

// The most specific code in a transaction result: the operation's own code when there is one.
export function resultCode(result: xdr.TransactionResult | undefined): string | null {
  if (result === undefined) {
    return null;
  }
  const outcome = result.result;
  if (outcome.type !== 'txFailed') {
    return outcome.type;
  }
  const operation = outcome.results[0];
  if (operation === undefined) {
    return outcome.type;
  }
  if (operation.type !== 'opInner') {
    return operation.type;
  }
  return operation.tr.type === 'invokeHostFunction' ? operation.tr.invokeHostFunctionResult.type : operation.tr.type;
}

export function failedResultCode(response: rpc.Api.GetFailedTransactionResponse): string | null {
  return resultCode(response.resultXdr);
}
