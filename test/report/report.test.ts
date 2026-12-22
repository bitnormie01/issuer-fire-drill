import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Keypair, StrKey } from '@stellar/stellar-sdk';
import { afterEach, describe, expect, it } from 'vitest';
import type { DrillResult } from '../../src/core/result.js';
import { accountUrl, contractUrl, txUrl } from '../../src/report/links.js';
import { renderMarkdown } from '../../src/report/markdown.js';
import { resultToJson, writeReport } from '../../src/report/write.js';

function account(seed: number): string {
  return Keypair.fromRawEd25519Seed(Buffer.alloc(32, seed)).publicKey();
}

function contract(seed: number): string {
  return StrKey.encodeContract(Buffer.alloc(32, seed));
}

const INCIDENT_HASH = `abcdef12${'0'.repeat(56)}`;
const FREEZE_HASH = `11112222${'0'.repeat(56)}`;
const LOCK_HASH = `33334444${'0'.repeat(56)}`;
const freezer = account(4);
const partialFreezer = account(5);

const passing: DrillResult = {
  playbookId: 'stolen-tokens',
  symbol: 'FDT',
  title: 'Approval phishing: stolen tokens clawed back',
  narrative: 'A holder signed a malicious approve; the attacker pulls 600 tokens to a mule.',
  mode: 'testnet',
  startedAt: '2026-12-20T10:00:00.000Z',
  finishedAt: '2026-12-20T10:01:30.000Z',
  contracts: {
    token: contract(1),
    identityRegistryStorage: contract(2),
    identityVerifier: contract(3),
    claimTopicsAndIssuers: contract(4),
    compliance: contract(5),
    claimIssuer: contract(6),
  },
  actors: { victim: account(1), attacker: account(2), mule: account(3) },
  setupTxs: [
    {
      label: 'onboard victim: deploy identity contract',
      actor: 'victim',
      hash: `aaaa0000${'0'.repeat(56)}`,
      ledger: 100,
      closedAt: 1_800_000_500,
    },
    { label: 'mint 1000.0000000 FDT to victim', actor: 'minter', hash: `bbbb0000${'0'.repeat(56)}`, ledger: 103, closedAt: 1_800_000_515 },
  ],
  incident: {
    label: 'transfer_from by attacker: 600.0000000 FDT victim → mule',
    actor: 'attacker',
    hash: INCIDENT_HASH,
    ledger: 105,
    closedAt: 1_800_000_525,
  },
  detection: {
    eventLedger: 105,
    detectedAtLedger: 105,
    ledgersToDetect: 0,
    txHash: INCIDENT_HASH,
    sender: freezer,
    recipient: freezer,
    amount: '600.0000000',
    threshold: '200.0000000',
  },
  steps: [
    {
      id: 'freeze-mule',
      phase: 'contain',
      control: 'freeze',
      description: 'freeze mule',
      role: 'freezer',
      signer: freezer,
      within: 3,
      baseLedger: 105,
      status: 'landed',
      landedLedger: 106,
      ledgersFromBase: 1,
      txHash: FREEZE_HASH,
      closedAt: 1_800_000_530,
      error: null,
      pass: true,
    },
    {
      id: 'lock-returned',
      phase: 'contain',
      control: 'freezePartial',
      description: 'freeze 600.0000000 FDT of victim',
      role: 'partialFreezer',
      signer: partialFreezer,
      within: 5,
      baseLedger: 105,
      status: 'landed',
      landedLedger: 107,
      ledgersFromBase: 2,
      txHash: LOCK_HASH,
      closedAt: 1_800_000_535,
      error: null,
      pass: true,
    },
  ],
  checks: [
    { phase: 'contained', description: 'mule is frozen', pass: true, observed: 'true', atLedger: 108 },
    { phase: 'contained', description: 'balance of victim is 1000.0000000 FDT', pass: true, observed: '1000.0000000 FDT', atLedger: 108 },
  ],
  timeToContain: { ledgers: 2, seconds: 10 },
  timeToRestore: null,
  contention: [{ signer: partialFreezer, role: 'partialFreezer', stepIds: ['lock-victim-rest', 'lock-returned'], extraLedgers: 1 }],
  failures: [],
  verdict: 'PASS',
};

const failingSimulated: DrillResult = {
  ...passing,
  mode: 'simulated',
  verdict: 'FAIL',
  failures: ['step "lock-returned" landed 2 ledgers after ledger 105, limit 1'],
  contention: [],
};

const temps: string[] = [];

afterEach(() => {
  for (const dir of temps.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

function tempDir(): string {
  const dir = mkdtempSync(path.join(tmpdir(), 'fire-drill-'));
  temps.push(dir);
  return dir;
}

describe('explorer links', () => {
  it('links to stellar.expert testnet only in testnet mode', () => {
    expect(txUrl('testnet', INCIDENT_HASH)).toBe(`https://stellar.expert/explorer/testnet/tx/${INCIDENT_HASH}`);
    expect(contractUrl('testnet', contract(1))).toBe(`https://stellar.expert/explorer/testnet/contract/${contract(1)}`);
    expect(accountUrl('testnet', account(1))).toBe(`https://stellar.expert/explorer/testnet/account/${account(1)}`);
    expect(txUrl('simulated', INCIDENT_HASH)).toBeNull();
    expect(contractUrl('simulated', contract(1))).toBeNull();
    expect(accountUrl('simulated', account(1))).toBeNull();
  });
});

describe('renderMarkdown', () => {
  it('renders the sections in order with explorer links on testnet', () => {
    const md = renderMarkdown(passing);
    expect(md.startsWith('# Fire drill: Approval phishing: stolen tokens clawed back\n')).toBe(true);
    expect(md).toContain('Verdict: **PASS** · Mode: testnet · 2026-12-20T10:00:00.000Z');
    expect(md).not.toContain('SIMULATED');
    const headings = [
      '## Scenario',
      '## Timing',
      '## Controls',
      '## Containment checks',
      '## Timeline',
      '## Signer contention',
      '## Contracts',
    ];
    const positions = headings.map((heading) => md.indexOf(`\n${heading}\n`));
    expect(positions.every((position) => position > 0)).toBe(true);
    expect([...positions].sort((a, b) => a - b)).toEqual(positions);
    expect(md).toContain(`[abcdef12…](https://stellar.expert/explorer/testnet/tx/${INCIDENT_HASH})`);
    expect(md).toContain(`https://stellar.expert/explorer/testnet/account/${account(1)}`);
    expect(md).toContain(`https://stellar.expert/explorer/testnet/contract/${contract(1)}`);
    expect(md).toContain('| time to contain | 2 | 10 |');
    expect(md).toContain('| time to restore | no restore phase | — |');
    expect(md).toContain('| `freeze-mule` | freeze mule | freezer |');
    expect(md).toContain('| 3 | 106 (+1) | [11112222…]');
    expect(md).toContain('| contained | mule is frozen | true | 108 | PASS |');
    expect(md).toContain('lock-victim-rest → lock-returned');
    expect(md).toContain('`npm run fire-drill -- run stolen-tokens`');
  });

  it('orders the timeline by ledger: setup, incident, then controls', () => {
    const md = renderMarkdown(passing);
    const timeline = md.slice(md.indexOf('## Timeline'), md.indexOf('## Signer contention'));
    const order = ['onboard victim: deploy identity contract', 'mint 1000.0000000 FDT to victim', 'transfer_from by attacker', 'freeze mule', 'freeze 600.0000000 FDT of victim'];
    const positions = order.map((label) => timeline.indexOf(label));
    expect(positions.every((position) => position > 0)).toBe(true);
    expect([...positions].sort((a, b) => a - b)).toEqual(positions);
    expect(timeline).toContain('| 105 | 2027-01-15 08:08:45 | attacker |');
  });

  it('labels simulated reports, lists failures and never links to an explorer', () => {
    const md = renderMarkdown(failingSimulated);
    expect(md).toContain('Verdict: **FAIL** · Mode: SIMULATED · 2026-12-20T10:00:00.000Z');
    expect(md).toContain(
      '> SIMULATED — in-memory model of the OZ RWA token, not on-chain. No transaction below exists on any network.',
    );
    expect(md).toContain('- step "lock-returned" landed 2 ledgers after ledger 105, limit 1');
    expect(md).not.toContain('stellar.expert');
    expect(md).toContain('| abcdef12… |');
    expect(md).toContain('\n## Signer contention\n\nNone.\n');
    expect(md).toContain('`npm run fire-drill -- run stolen-tokens --simulate`');
    expect(md).toContain('does not verify their Ed25519 signatures');
  });

  it('escapes pipes inside table cells', () => {
    const md = renderMarkdown({
      ...passing,
      checks: [{ phase: 'contained', description: 'a | b', pass: false, observed: 'x|y', atLedger: 1 }],
    });
    expect(md).toContain('| contained | a \\| b | x\\|y | 1 | FAIL |');
  });
});

describe('resultToJson', () => {
  it('writes 2-space JSON that parses back to the result', () => {
    const json = resultToJson(passing);
    expect(json).toContain('\n  "playbookId": "stolen-tokens"');
    expect(JSON.parse(json)).toEqual(passing);
  });

  it('writes bigints as decimal strings', () => {
    const withBigInt = { ...passing, extra: 10000000000n } as unknown as DrillResult;
    expect(JSON.parse(resultToJson(withBigInt))).toMatchObject({ extra: '10000000000' });
  });
});

describe('writeReport', () => {
  it('writes stable <id>.md and <id>.json, creating the directory', () => {
    const dir = path.join(tempDir(), 'reports', 'evidence');
    const written = writeReport(passing, { dir, stableNames: true, now: new Date('2026-12-20T10:02:03Z') });
    expect(written.markdownPath).toBe(path.join(dir, 'stolen-tokens.md'));
    expect(written.jsonPath).toBe(path.join(dir, 'stolen-tokens.json'));
    expect(readFileSync(written.markdownPath, 'utf8')).toBe(renderMarkdown(passing));
    expect(readFileSync(written.jsonPath, 'utf8')).toBe(`${resultToJson(passing)}\n`);
  });

  it('prefixes a UTC timestamp when names are not stable', () => {
    const dir = tempDir();
    const written = writeReport(passing, { dir, stableNames: false, now: new Date(Date.UTC(2026, 11, 18, 9, 5, 7)) });
    expect(written.markdownPath).toBe(path.join(dir, '20261218-090507-stolen-tokens.md'));
    expect(written.jsonPath).toBe(path.join(dir, '20261218-090507-stolen-tokens.json'));
  });
});
