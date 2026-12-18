import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Keypair, Networks, StrKey } from '@stellar/stellar-sdk';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  DeploymentError,
  loadDeployment,
  parseDeployment,
  serializeDeployment,
} from '../../src/config/deployment.js';
import { ROLE_NAMES, TESTNET_PASSPHRASE, TESTNET_RPC_URL, type Deployment, type RoleName } from '../../src/core/types.js';

const ENV: Readonly<Record<RoleName, string>> = {
  admin: 'FIRE_DRILL_ADMIN_SECRET',
  manager: 'FIRE_DRILL_MANAGER_SECRET',
  minter: 'FIRE_DRILL_MINTER_SECRET',
  freezer: 'FIRE_DRILL_FREEZER_SECRET',
  partialFreezer: 'FIRE_DRILL_PARTIAL_FREEZER_SECRET',
  forcedTransfer: 'FIRE_DRILL_FORCED_TRANSFER_SECRET',
  recovery: 'FIRE_DRILL_RECOVERY_SECRET',
  pauser: 'FIRE_DRILL_PAUSER_SECRET',
};

function contractId(seed: number): string {
  return StrKey.encodeContract(Buffer.alloc(32, seed));
}

function validDeployment(): Deployment {
  const role = (name: RoleName) => ({ address: Keypair.random().publicKey(), secretEnv: ENV[name] });
  return {
    network: 'testnet',
    rpcUrl: TESTNET_RPC_URL,
    networkPassphrase: TESTNET_PASSPHRASE,
    token: { name: 'Fire Drill Test Token', symbol: 'FDT', decimals: 7 },
    contracts: {
      token: contractId(1),
      identityRegistryStorage: contractId(2),
      identityVerifier: contractId(3),
      claimTopicsAndIssuers: contractId(4),
      compliance: contractId(5),
      claimIssuer: contractId(6),
    },
    roles: {
      admin: role('admin'),
      manager: role('manager'),
      minter: role('minter'),
      freezer: role('freezer'),
      partialFreezer: role('partialFreezer'),
      forcedTransfer: role('forcedTransfer'),
      recovery: role('recovery'),
      pauser: role('pauser'),
    },
    onboarding: {
      kind: 'wizard-dev-claims',
      claimTopics: [1],
      claimSigningSecretEnv: 'FIRE_DRILL_CLAIM_SIGNING_SECRET_HEX',
      identityWasmHash: 'ab'.repeat(32),
      countryCode: 756,
    },
    source: { kind: 'provisioned', wizardCliVersion: '0.2.0', createdAt: '2026-12-18T12:00:00.000Z' },
  };
}

// A JSON copy of a valid deployment that a test can corrupt freely.
function raw(): Record<string, unknown> {
  return JSON.parse(serializeDeployment(validDeployment())) as Record<string, unknown>;
}

function child(value: unknown, key: string): Record<string, unknown> {
  const record = value as Record<string, unknown>;
  return record[key] as Record<string, unknown>;
}

function problem(json: unknown): string {
  try {
    parseDeployment(json);
  } catch (error) {
    expect(error).toBeInstanceOf(DeploymentError);
    return error instanceof Error ? error.message : String(error);
  }
  throw new Error('parseDeployment accepted an invalid deployment');
}

describe('parseDeployment and serializeDeployment', () => {
  it('round-trips a valid testnet deployment', () => {
    const deployment = validDeployment();
    const text = serializeDeployment(deployment);
    expect(text.endsWith('}\n')).toBe(true);
    expect(text).toContain('\n  "network": "testnet",\n');
    const parsed = parseDeployment(JSON.parse(text));
    expect(parsed).toEqual(deployment);
    expect(serializeDeployment(parsed)).toBe(text);
  });

  it('accepts a bring-your-own deployment without a Wizard CLI version', () => {
    const json = raw();
    child(json, 'source').kind = 'byo';
    child(json, 'source').wizardCliVersion = null;
    expect(parseDeployment(json).source).toEqual({
      kind: 'byo',
      wizardCliVersion: null,
      createdAt: '2026-12-18T12:00:00.000Z',
    });
  });

  it('refuses a mainnet passphrase', () => {
    const json = raw();
    json.networkPassphrase = Networks.PUBLIC;
    expect(problem(json)).toContain('refusing non-testnet deployment');
  });

  it('refuses any network other than testnet', () => {
    const json = raw();
    json.network = 'simulated';
    expect(problem(json)).toContain('refusing non-testnet deployment');
    json.network = 'mainnet';
    expect(problem(json)).toContain('refusing non-testnet deployment');
  });

  it('names a contract field that is not a C… strkey', () => {
    const json = raw();
    child(json, 'contracts').token = Keypair.random().publicKey();
    expect(problem(json)).toContain('contracts.token');
  });

  it('names a role address that is not a G… strkey', () => {
    const json = raw();
    child(child(json, 'roles'), 'freezer').address = contractId(9);
    expect(problem(json)).toContain('roles.freezer.address');
  });

  it('names a bad secret env name', () => {
    const json = raw();
    child(child(json, 'roles'), 'pauser').secretEnv = 'fire-drill-pauser';
    expect(problem(json)).toContain('roles.pauser.secretEnv');
    const other = raw();
    child(other, 'onboarding').claimSigningSecretEnv = '1SECRET';
    expect(problem(other)).toContain('onboarding.claimSigningSecretEnv');
  });

  it('refuses a secret key pasted where an env NAME belongs, without echoing it', () => {
    const secret = Keypair.random().secret();
    const json = raw();
    child(child(json, 'roles'), 'admin').secretEnv = secret;
    const message = problem(json);
    expect(message).toContain('roles.admin.secretEnv');
    expect(message).not.toContain(secret);
  });

  it('never echoes a value that looks like a secret key', () => {
    const secret = Keypair.random().secret();
    const json = raw();
    child(child(json, 'roles'), 'minter').address = secret;
    const message = problem(json);
    expect(message).toContain('roles.minter.address');
    expect(message).not.toContain(secret);
  });

  it('names each missing field', () => {
    for (const key of ['rpcUrl', 'token', 'contracts', 'roles', 'onboarding', 'source']) {
      const json = raw();
      delete json[key];
      expect(problem(json)).toContain(key);
    }
    const noRole = raw();
    delete child(noRole, 'roles').recovery;
    expect(problem(noRole)).toContain('roles.recovery');
    const noHash = raw();
    delete child(noHash, 'onboarding').identityWasmHash;
    expect(problem(noHash)).toContain('onboarding.identityWasmHash');
  });

  it('names mistyped fields', () => {
    const decimals = raw();
    child(decimals, 'token').decimals = '7';
    expect(problem(decimals)).toContain('token.decimals');
    const topics = raw();
    child(topics, 'onboarding').claimTopics = [];
    expect(problem(topics)).toContain('onboarding.claimTopics');
    const hash = raw();
    child(hash, 'onboarding').identityWasmHash = 'AB'.repeat(32);
    expect(problem(hash)).toContain('onboarding.identityWasmHash');
    const kind = raw();
    child(kind, 'onboarding').kind = 'other';
    expect(problem(kind)).toContain('onboarding.kind');
    const url = raw();
    url.rpcUrl = 'http://soroban-testnet.stellar.org';
    expect(problem(url)).toContain('rpcUrl');
    expect(problem(null)).toContain('deployment');
  });

  it('lists all eight roles', () => {
    expect(Object.keys(parseDeployment(raw()).roles)).toEqual([...ROLE_NAMES]);
  });
});

describe('loadDeployment', () => {
  let dir: string;

  beforeEach(() => {
    dir = mkdtempSync(path.join(os.tmpdir(), 'fire-drill-'));
  });

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  it('reads and parses a deployment file', () => {
    const file = path.join(dir, 'drill.deployment.json');
    const deployment = validDeployment();
    writeFileSync(file, serializeDeployment(deployment), 'utf8');
    expect(loadDeployment(file)).toEqual(deployment);
  });

  it('names the path of a missing file', () => {
    const file = path.join(dir, 'missing.deployment.json');
    expect(() => loadDeployment(file)).toThrow(DeploymentError);
    expect(() => loadDeployment(file)).toThrow(file);
  });

  it('names the path of a file that is not JSON', () => {
    const file = path.join(dir, 'broken.deployment.json');
    writeFileSync(file, '{ not json', 'utf8');
    expect(() => loadDeployment(file)).toThrow(file);
  });

  it('names the path and the field of an invalid deployment', () => {
    const file = path.join(dir, 'mainnet.deployment.json');
    writeFileSync(file, serializeDeployment({ ...validDeployment(), networkPassphrase: Networks.PUBLIC }), 'utf8');
    expect(() => loadDeployment(file)).toThrow(`${file}: refusing non-testnet deployment`);
  });
});
