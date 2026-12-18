import type { DrillResult, StepResult } from '../core/result.js';
import type { DeploymentContracts } from '../core/types.js';
import { accountUrl, contractUrl, txUrl } from './links.js';

type Mode = DrillResult['mode'];

const SIMULATED_BANNER =
  '> SIMULATED — in-memory model of the OZ RWA token, not on-chain. No transaction below exists on any network.';

const SIMULATED_NOTE =
  'Simulated mode records identity claims but does not verify their Ed25519 signatures; on testnet the ' +
  'Wizard claim issuer contract verifies every claim.';

const CONTRACT_LABELS: readonly (readonly [keyof DeploymentContracts, string])[] = [
  ['token', 'RWA token'],
  ['identityRegistryStorage', 'identity registry storage'],
  ['identityVerifier', 'identity verifier'],
  ['claimTopicsAndIssuers', 'claim topics and issuers'],
  ['compliance', 'compliance'],
  ['claimIssuer', 'claim issuer'],
];

function cell(text: string): string {
  return text.replace(/\r?\n/g, ' ').replace(/\|/g, '\\|');
}

function row(cells: readonly string[]): string {
  return `| ${cells.join(' | ')} |`;
}

function table(header: readonly string[], rows: readonly (readonly string[])[]): string[] {
  return [row(header), row(header.map(() => '---')), ...rows.map((cells) => row(cells))];
}

function link(text: string, url: string | null): string {
  return url === null ? text : `[${text}](${url})`;
}

function txCell(mode: Mode, hash: string | null): string {
  if (hash === null) {
    return '—';
  }
  return link(`${hash.slice(0, 8)}…`, txUrl(mode, hash));
}

function shortAddress(address: string): string {
  return `${address.slice(0, 5)}…${address.slice(-4)}`;
}

function utcTime(closedAt: number): string {
  return new Date(closedAt * 1000).toISOString().replace('T', ' ').slice(0, 19);
}

function stepOutcome(step: StepResult): string {
  if (step.status === 'skipped') {
    return 'SKIPPED';
  }
  if (step.status === 'failed') {
    return `FAIL (${step.error ?? 'error'})`;
  }
  return step.pass ? 'PASS' : 'FAIL (late)';
}

function timingRows(result: DrillResult): string[][] {
  const detect = result.detection === null ? 'not detected' : String(result.detection.ledgersToDetect);
  const contain = result.timeToContain;
  const restore = result.timeToRestore;
  const hasRestore = result.steps.some((step) => step.phase === 'restore');
  return [
    ['time to detect', detect, '—'],
    contain === null ? ['time to contain', 'not contained', '—'] : ['time to contain', String(contain.ledgers), String(contain.seconds)],
    restore === null
      ? ['time to restore', hasRestore ? 'not restored' : 'no restore phase', '—']
      : ['time to restore', String(restore.ledgers), String(restore.seconds)],
  ];
}

interface TimelineEntry {
  readonly ledger: number;
  readonly closedAt: number;
  readonly who: string;
  readonly action: string;
  readonly hash: string;
}

function timeline(result: DrillResult): TimelineEntry[] {
  const entries: TimelineEntry[] = result.setupTxs.map((tx) => ({
    ledger: tx.ledger,
    closedAt: tx.closedAt,
    who: tx.actor,
    action: tx.label,
    hash: tx.hash,
  }));
  if (result.incident !== null) {
    const tx = result.incident;
    entries.push({ ledger: tx.ledger, closedAt: tx.closedAt, who: tx.actor, action: tx.label, hash: tx.hash });
  }
  for (const step of result.steps) {
    if (step.status === 'landed' && step.landedLedger !== null && step.closedAt !== null && step.txHash !== null) {
      entries.push({
        ledger: step.landedLedger,
        closedAt: step.closedAt,
        who: step.role,
        action: step.description,
        hash: step.txHash,
      });
    }
  }
  return entries
    .map((entry, index) => ({ entry, index }))
    .sort((a, b) => a.entry.ledger - b.entry.ledger || a.index - b.index)
    .map(({ entry }) => entry);
}

// Spec §13: header, Scenario, Timing, Controls, Containment checks, Timeline, Signer contention,
// Contracts, footer. Simulated reports carry the SIMULATED banner and no explorer links.
export function renderMarkdown(result: DrillResult): string {
  const mode = result.mode;
  const simulated = mode === 'simulated';
  const lines: string[] = [];

  lines.push(`# Fire drill: ${result.title}`, '');
  lines.push(`Verdict: **${result.verdict}** · Mode: ${simulated ? 'SIMULATED' : 'testnet'} · ${result.startedAt}`);
  if (simulated) {
    lines.push('', SIMULATED_BANNER);
  }
  if (result.failures.length > 0) {
    lines.push('', 'Failures:', '', ...result.failures.map((failure) => `- ${failure}`));
  }

  lines.push('', '## Scenario', '', result.narrative, '');
  lines.push(
    ...table(
      ['actor', 'address'],
      Object.entries(result.actors).map(([name, address]) => [cell(name), link(address, accountUrl(mode, address))]),
    ),
  );

  lines.push('', '## Timing', '');
  lines.push(...table(['measure', 'ledgers', 'seconds'], timingRows(result)));

  lines.push('', '## Controls', '');
  if (result.steps.length === 0) {
    lines.push('None.');
  } else {
    lines.push(
      ...table(
        ['step', 'control', 'role', 'signer', 'within', 'landed (+ledgers)', 'tx', 'result'],
        result.steps.map((step) => [
          step.phase === 'restore' ? `\`${step.id}\` (restore)` : `\`${step.id}\``,
          cell(step.description),
          step.role,
          link(shortAddress(step.signer), accountUrl(mode, step.signer)),
          String(step.within),
          step.landedLedger === null ? '—' : `${step.landedLedger} (+${String(step.ledgersFromBase)})`,
          txCell(mode, step.txHash),
          cell(stepOutcome(step)),
        ]),
      ),
    );
  }

  lines.push('', '## Containment checks', '');
  if (result.checks.length === 0) {
    lines.push('None.');
  } else {
    lines.push(
      ...table(
        ['phase', 'check', 'observed', 'ledger', 'result'],
        result.checks.map((check) => [
          check.phase,
          cell(check.description),
          cell(check.observed),
          String(check.atLedger),
          check.pass ? 'PASS' : 'FAIL',
        ]),
      ),
    );
  }

  lines.push('', '## Timeline', '');
  lines.push(
    ...table(
      ['ledger', 'time (UTC)', 'actor/role', 'action', 'tx'],
      timeline(result).map((entry) => [
        String(entry.ledger),
        utcTime(entry.closedAt),
        cell(entry.who),
        cell(entry.action),
        txCell(mode, entry.hash),
      ]),
    ),
  );

  lines.push('', '## Signer contention', '');
  if (result.contention.length === 0) {
    lines.push('None.');
  } else {
    for (const contention of result.contention) {
      lines.push(
        `- \`${contention.role}\` key ${link(shortAddress(contention.signer), accountUrl(mode, contention.signer))} ` +
          `signed ${contention.stepIds.join(' → ')} one after another: +${contention.extraLedgers} ledgers between first and last`,
      );
    }
  }

  lines.push('', '## Contracts', '');
  lines.push(
    ...table(
      ['contract', 'id'],
      CONTRACT_LABELS.map(([key, label]) => {
        const id = result.contracts[key];
        return [label, link(id, contractUrl(mode, id))];
      }),
    ),
  );

  lines.push('', '---', '');
  lines.push(`Reproduce: \`npm run fire-drill -- run ${result.playbookId}${simulated ? ' --simulate' : ''}\``);
  if (simulated) {
    lines.push('', SIMULATED_NOTE);
  }
  return `${lines.join('\n')}\n`;
}
