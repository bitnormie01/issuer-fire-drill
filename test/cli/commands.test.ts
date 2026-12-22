import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Keypair, Networks, StrKey } from '@stellar/stellar-sdk';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { runCli, type CliIo } from '../../src/cli/commands.js';
import { serializeDeployment } from '../../src/config/deployment.js';
import { ROLE_NAMES, TESTNET_PASSPHRASE, TESTNET_RPC_URL, type Deployment, type RoleName } from '../../src/core/types.js';
import { CLAIM_SIGNING_ENV, ENV_NAMES } from '../../src/provision/keys.js';

const SIMULATED_RUN = { timeout: 180_000 };
const NOW = new Date('2026-12-18T12:00:00.000Z');

interface RecordingIo extends CliIo {
  readonly out: string[];
  readonly err: string[];
}

let dir: string;

function recordingIo(env: NodeJS.ProcessEnv = {}): RecordingIo {
  const out: string[] = [];
  const err: string[] = [];
  return {
    out,
    err,
    stdout: (line) => out.push(line),
    stderr: (line) => err.push(line),
    env,
    cwd: dir,
    now: () => NOW,
  };
}

// A testnet deployment file whose role keys the test holds.
function writeTestnetDeployment(networkPassphrase = TESTNET_PASSPHRASE): Record<RoleName, Keypair> {
  const keys: Record<RoleName, Keypair> = {
    admin: Keypair.random(),
    manager: Keypair.random(),
    minter: Keypair.random(),
    freezer: Keypair.random(),
    partialFreezer: Keypair.random(),
    forcedTransfer: Keypair.random(),
    recovery: Keypair.random(),
    pauser: Keypair.random(),
  };
  const ref = (role: RoleName) => ({ address: keys[role].publicKey(), secretEnv: ENV_NAMES[role] });
  const contract = (seed: number): string => StrKey.encodeContract(Buffer.alloc(32, seed));
  const deployment: Deployment = {
    network: 'testnet',
    rpcUrl: TESTNET_RPC_URL,
    networkPassphrase,
    token: { name: 'Fire Drill Test Token', symbol: 'FDT', decimals: 7 },
    contracts: {
      token: contract(1),
      identityRegistryStorage: contract(2),
      identityVerifier: contract(3),
      claimTopicsAndIssuers: contract(4),
      compliance: contract(5),
      claimIssuer: contract(6),
    },
    roles: {
      admin: ref('admin'),
      manager: ref('manager'),
      minter: ref('minter'),
      freezer: ref('freezer'),
      partialFreezer: ref('partialFreezer'),
      forcedTransfer: ref('forcedTransfer'),
      recovery: ref('recovery'),
      pauser: ref('pauser'),
    },
    onboarding: {
      kind: 'wizard-dev-claims',
      claimTopics: [1],
      claimSigningSecretEnv: CLAIM_SIGNING_ENV,
      identityWasmHash: 'ab'.repeat(32),
      countryCode: 756,
    },
    source: { kind: 'provisioned', wizardCliVersion: '0.2.0', createdAt: NOW.toISOString() },
  };
  writeFileSync(path.join(dir, 'drill.deployment.json'), serializeDeployment(deployment), 'utf8');
  return keys;
}

beforeEach(() => {
  dir = mkdtempSync(path.join(os.tmpdir(), 'fire-drill-'));
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

describe('runCli', () => {
  it('prints help and exits 0', async () => {
    const io = recordingIo();
    expect(await runCli(['--help'], io)).toBe(0);
    expect(io.out.join('\n')).toContain('fire-drill run <playbook-id|all> [--simulate]');
    expect(io.err).toEqual([]);
  });

  it('lists the playbooks', async () => {
    const io = recordingIo();
    expect(await runCli(['list'], io)).toBe(0);
    expect(io.out).toEqual([
      'stolen-tokens  Approval phishing: stolen tokens clawed back',
      'lost-key  Leaked key: freeze, recover identity and balance',
      'emergency-halt  Compromised integration: halt, seize, resume',
    ]);
  });

  it('exits 2 with a one-line message on a usage error', async () => {
    const io = recordingIo();
    expect(await runCli(['run'], io)).toBe(2);
    expect(io.err).toEqual(['error: run takes exactly one playbook id or "all"']);
  });

  it('exits 2 for an unknown playbook before starting anything', async () => {
    const io = recordingIo();
    expect(await runCli(['run', 'nope', '--simulate'], io)).toBe(2);
    expect(io.err[0]).toBe('error: unknown playbook "nope"; valid: stolen-tokens, lost-key, emergency-halt');
    expect(existsSync(path.join(dir, 'reports'))).toBe(false);
  });

  it('runs a playbook on the simulated chain and writes stable-named reports', SIMULATED_RUN, async () => {
    const io = recordingIo();
    const reportDir = path.join(dir, 'out');
    expect(await runCli(['run', 'stolen-tokens', '--simulate', '--report-dir', reportDir], io)).toBe(0);
    expect(io.out).toContainEqual(expect.stringMatching(/^PASS stolen-tokens \(contain \d+ ledgers \/ \d+ s\)$/));
    expect(io.out).toContain('1/1 playbooks PASS');
    expect(readFileSync(path.join(reportDir, 'report.html'), 'utf8')).toContain('Issuer Fire Drill report');
    const markdown = readFileSync(path.join(reportDir, 'stolen-tokens.md'), 'utf8');
    expect(markdown).toContain('Mode: SIMULATED');
    const json = JSON.parse(readFileSync(path.join(reportDir, 'stolen-tokens.json'), 'utf8')) as { verdict: string };
    expect(json.verdict).toBe('PASS');
    expect(io.err).toEqual([]);
  });

  it('exits 2 and names the path when the testnet deployment file is missing', async () => {
    const io = recordingIo();
    expect(await runCli(['run', 'all'], io)).toBe(2);
    expect(io.err[0]).toContain(path.join(dir, 'drill.deployment.json'));
  });

  it('exits 2 for a non-testnet deployment file', async () => {
    writeTestnetDeployment(Networks.PUBLIC);
    const io = recordingIo();
    expect(await runCli(['run', 'all'], io)).toBe(2);
    expect(io.err[0]).toContain('refusing non-testnet deployment');
  });

  it('exits 2 naming a missing secret env var, never printing a secret', async () => {
    const keys = writeTestnetDeployment();
    const env: NodeJS.ProcessEnv = { [CLAIM_SIGNING_ENV]: 'c1'.repeat(32) };
    for (const role of ROLE_NAMES.filter((name) => name !== 'freezer')) {
      env[ENV_NAMES[role]] = keys[role].secret();
    }
    const io = recordingIo(env);
    expect(await runCli(['run', 'all'], io)).toBe(2);
    expect(io.err).toHaveLength(1);
    expect(io.err[0]).toContain('FIRE_DRILL_FREEZER_SECRET');
    const output = [...io.out, ...io.err].join('\n');
    for (const role of ROLE_NAMES) {
      expect(output).not.toContain(keys[role].secret());
    }
    expect(output).not.toContain('c1'.repeat(32));
  });

  it('refuses to provision over an existing env file without --force', async () => {
    writeFileSync(path.join(dir, '.env.drill'), 'KEEP=me\n', 'utf8');
    const io = recordingIo();
    expect(await runCli(['provision'], io)).toBe(2);
    expect(io.err[0]).toContain('--force');
    expect(readFileSync(path.join(dir, '.env.drill'), 'utf8')).toBe('KEEP=me\n');
    expect(existsSync(path.join(dir, 'drill.deployment.json'))).toBe(false);
  });
});
