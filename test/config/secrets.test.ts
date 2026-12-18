import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Keypair, StrKey } from '@stellar/stellar-sdk';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { loadEnvFileIfPresent, resolveClaimSigningSecret, resolveSigners } from '../../src/config/secrets.js';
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
const CLAIM_ENV = 'FIRE_DRILL_CLAIM_SIGNING_SECRET_HEX';

interface Fixture {
  readonly deployment: Deployment;
  readonly keys: Readonly<Record<RoleName, Keypair>>;
  readonly claimSecretHex: string;
  readonly env: NodeJS.ProcessEnv;
}

function fixture(): Fixture {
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
  const ref = (role: RoleName) => ({ address: keys[role].publicKey(), secretEnv: ENV[role] });
  const contract = StrKey.encodeContract(Buffer.alloc(32, 7));
  const deployment: Deployment = {
    network: 'testnet',
    rpcUrl: TESTNET_RPC_URL,
    networkPassphrase: TESTNET_PASSPHRASE,
    token: { name: 'Fire Drill Test Token', symbol: 'FDT', decimals: 7 },
    contracts: {
      token: contract,
      identityRegistryStorage: contract,
      identityVerifier: contract,
      claimTopicsAndIssuers: contract,
      compliance: contract,
      claimIssuer: contract,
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
      claimSigningSecretEnv: CLAIM_ENV,
      identityWasmHash: 'ab'.repeat(32),
      countryCode: 756,
    },
    source: { kind: 'provisioned', wizardCliVersion: '0.2.0', createdAt: '2026-12-18T12:00:00.000Z' },
  };
  const claimSecretHex = 'c1'.repeat(32);
  const env: NodeJS.ProcessEnv = { [CLAIM_ENV]: claimSecretHex };
  for (const role of ROLE_NAMES) {
    env[ENV[role]] = keys[role].secret();
  }
  return { deployment, keys, claimSecretHex, env };
}

function failure(run: () => unknown): string {
  try {
    run();
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
  throw new Error('expected a throw');
}

function expectNoSecrets(message: string, f: Fixture): void {
  for (const role of ROLE_NAMES) {
    expect(message).not.toContain(f.keys[role].secret());
  }
  expect(message).not.toContain(f.claimSecretHex);
}

describe('resolveSigners', () => {
  it('builds one keypair per role from the named env vars', () => {
    const f = fixture();
    const signers = resolveSigners(f.deployment, f.env);
    for (const role of ROLE_NAMES) {
      expect(signers[role].publicKey()).toBe(f.deployment.roles[role].address);
    }
  });

  it('names a missing env var and never prints a secret', () => {
    const f = fixture();
    const env = { ...f.env };
    delete env.FIRE_DRILL_RECOVERY_SECRET;
    const message = failure(() => resolveSigners(f.deployment, env));
    expect(message).toContain('FIRE_DRILL_RECOVERY_SECRET');
    expectNoSecrets(message, f);
  });

  it('treats an empty env var as missing', () => {
    const f = fixture();
    const message = failure(() => resolveSigners(f.deployment, { ...f.env, FIRE_DRILL_PAUSER_SECRET: '' }));
    expect(message).toContain('FIRE_DRILL_PAUSER_SECRET');
  });

  it('refuses a key that does not match the role address', () => {
    const f = fixture();
    const env = { ...f.env, FIRE_DRILL_FREEZER_SECRET: f.keys.pauser.secret() };
    const message = failure(() => resolveSigners(f.deployment, env));
    expect(message).toContain('FIRE_DRILL_FREEZER_SECRET');
    expect(message).toContain(f.deployment.roles.freezer.address);
    expectNoSecrets(message, f);
  });

  it('refuses a malformed secret without echoing it', () => {
    const f = fixture();
    const malformed = `${f.keys.minter.secret().slice(0, 50)}AAAAAA`;
    const message = failure(() => resolveSigners(f.deployment, { ...f.env, FIRE_DRILL_MINTER_SECRET: malformed }));
    expect(message).toContain('FIRE_DRILL_MINTER_SECRET');
    expect(message).not.toContain(malformed);
    expectNoSecrets(message, f);
  });
});

describe('resolveClaimSigningSecret', () => {
  it('returns the 64-hex claim-signing seed', () => {
    const f = fixture();
    expect(resolveClaimSigningSecret(f.deployment, f.env)).toBe(f.claimSecretHex);
  });

  it('names the missing env var', () => {
    const f = fixture();
    const env = { ...f.env };
    delete env[CLAIM_ENV];
    const message = failure(() => resolveClaimSigningSecret(f.deployment, env));
    expect(message).toContain(CLAIM_ENV);
    expectNoSecrets(message, f);
  });

  it('requires exactly 64 hex characters and never echoes the value', () => {
    const f = fixture();
    for (const bad of ['c1'.repeat(31), `${'c1'.repeat(31)}zz`, `${'c1'.repeat(32)}00`]) {
      const message = failure(() => resolveClaimSigningSecret(f.deployment, { ...f.env, [CLAIM_ENV]: bad }));
      expect(message).toBe(`${CLAIM_ENV} must be 64 hex characters (a 32-byte Ed25519 seed)`);
    }
  });
});

describe('loadEnvFileIfPresent', () => {
  const NAME = 'FIRE_DRILL_SECRETS_TEST_VALUE';
  let dir: string;

  beforeEach(() => {
    dir = mkdtempSync(path.join(os.tmpdir(), 'fire-drill-'));
    delete process.env[NAME];
  });

  afterEach(() => {
    delete process.env[NAME];
    rmSync(dir, { recursive: true, force: true });
  });

  it('returns false and changes nothing when the file is absent', () => {
    expect(loadEnvFileIfPresent(path.join(dir, '.env.drill'))).toBe(false);
    expect(process.env[NAME]).toBeUndefined();
  });

  it('loads the file into process.env when present', () => {
    const file = path.join(dir, '.env.drill');
    writeFileSync(file, `# test\n${NAME}=from-file\n`, 'utf8');
    expect(loadEnvFileIfPresent(file)).toBe(true);
    expect(process.env[NAME]).toBe('from-file');
  });

  it('keeps a value that is already set in the environment', () => {
    const file = path.join(dir, '.env.drill');
    writeFileSync(file, `${NAME}=from-file\n`, 'utf8');
    process.env[NAME] = 'from-shell';
    expect(loadEnvFileIfPresent(file)).toBe(true);
    expect(process.env[NAME]).toBe('from-shell');
  });
});
