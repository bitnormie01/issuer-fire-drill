import type { ControlKind } from './playbook.js';
import type { DeploymentContracts, RoleName } from './types.js';

export type StepPhase = 'contain' | 'restore';
export type StepStatus = 'landed' | 'failed' | 'skipped';

export interface StepResult {
  readonly id: string;
  readonly phase: StepPhase;
  readonly control: ControlKind;
  readonly description: string;
  readonly role: RoleName;
  readonly signer: string;
  readonly within: number;
  readonly baseLedger: number;
  readonly status: StepStatus;
  readonly landedLedger: number | null;
  readonly ledgersFromBase: number | null;
  readonly txHash: string | null;
  readonly closedAt: number | null;
  readonly error: string | null;
  readonly pass: boolean;
  readonly resubmittedAfter?: { readonly hash: string; readonly reason: string } | undefined;
}

export interface CheckResult {
  readonly phase: 'contained' | 'restored';
  readonly description: string;
  readonly pass: boolean;
  readonly observed: string;
  readonly atLedger: number;
}

export interface TxRef {
  readonly label: string;
  readonly actor: string;
  readonly hash: string;
  readonly ledger: number;
  readonly closedAt: number;
}

export interface Contention {
  readonly signer: string;
  readonly role: RoleName;
  readonly stepIds: readonly string[];
  readonly extraLedgers: number;
}

export interface Detection {
  readonly eventLedger: number;
  readonly detectedAtLedger: number;
  readonly ledgersToDetect: number;
  readonly txHash: string;
  // What the alert rule read from the chain, and the threshold it fired on. Amounts are formatted token units.
  readonly sender: string;
  readonly recipient: string;
  readonly amount: string;
  readonly threshold: string;
}

export interface Duration {
  readonly ledgers: number;
  readonly seconds: number;
}

export interface DrillResult {
  readonly playbookId: string;
  // The drilled token's symbol.
  readonly symbol: string;
  readonly title: string;
  readonly narrative: string;
  readonly mode: 'testnet' | 'simulated';
  readonly startedAt: string;
  readonly finishedAt: string;
  readonly contracts: DeploymentContracts;
  readonly actors: Readonly<Record<string, string>>;
  readonly setupTxs: readonly TxRef[];
  readonly incident: TxRef | null;
  readonly detection: Detection | null;
  readonly steps: readonly StepResult[];
  readonly checks: readonly CheckResult[];
  readonly timeToContain: Duration | null;
  readonly timeToRestore: Duration | null;
  readonly contention: readonly Contention[];
  readonly failures: readonly string[];
  readonly verdict: 'PASS' | 'FAIL';
}
