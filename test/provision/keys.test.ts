import { existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Keypair, StrKey } from '@stellar/stellar-sdk';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ROLE_NAMES } from '../../src/core/types.js';
import {
  CLAIM_SIGNING_ENV,
  ENV_NAMES,
  generateProvisionKeys,
  renderEnvFile,
  writeEnvFile,
} from '../../src/provision/keys.js';

const ALL_NAMES = [...ROLE_NAMES.map((role) => ENV_NAMES[role]), CLAIM_SIGNING_ENV];

// Loads an env file through process.loadEnvFile and returns the values, leaving process.env as it was.
function loadIsolated(file: string): Record<string, string | undefined> {
  const saved = new Map(ALL_NAMES.map((name) => [name, process.env[name]] as const));
  for (const name of ALL_NAMES) {
    delete process.env[name];
  }
  try {
    process.loadEnvFile(file);
    return Object.fromEntries(ALL_NAMES.map((name) => [name, process.env[name]]));
  } finally {
    for (const [name, value] of saved) {
      if (value === undefined) {
        delete process.env[name];
      } else {
        process.env[name] = value;
      }
    }
  }
}

describe('ENV_NAMES', () => {
  it('names one secret env var per role plus the claim-signing seed (spec §9)', () => {
    expect(ENV_NAMES).toEqual({
      admin: 'FIRE_DRILL_ADMIN_SECRET',
      manager: 'FIRE_DRILL_MANAGER_SECRET',
      minter: 'FIRE_DRILL_MINTER_SECRET',
      freezer: 'FIRE_DRILL_FREEZER_SECRET',
      partialFreezer: 'FIRE_DRILL_PARTIAL_FREEZER_SECRET',
      forcedTransfer: 'FIRE_DRILL_FORCED_TRANSFER_SECRET',
      recovery: 'FIRE_DRILL_RECOVERY_SECRET',
      pauser: 'FIRE_DRILL_PAUSER_SECRET',
    });
    expect(CLAIM_SIGNING_ENV).toBe('FIRE_DRILL_CLAIM_SIGNING_SECRET_HEX');
  });
});

describe('generateProvisionKeys', () => {
  it('creates a distinct fresh key per role and a 32-byte claim-signing seed', () => {
    const keys = generateProvisionKeys();
    const addresses = ROLE_NAMES.map((role) => keys.roles[role].publicKey());
    expect(new Set(addresses).size).toBe(8);
    for (const address of addresses) {
      expect(StrKey.isValidEd25519PublicKey(address)).toBe(true);
    }
    expect(keys.claimSigningSecretHex).toMatch(/^[0-9a-f]{64}$/);
    expect(generateProvisionKeys().claimSigningSecretHex).not.toBe(keys.claimSigningSecretHex);
  });
});

describe('renderEnvFile', () => {
  it('writes a header and one NAME=value line per secret, ending with a newline', () => {
    const keys = generateProvisionKeys();
    const lines = renderEnvFile(keys).split('\n');
    expect(lines[0]).toBe('# Issuer Fire Drill testnet keys — generated, never commit');
    expect(lines.slice(1, 9)).toEqual(ROLE_NAMES.map((role) => `${ENV_NAMES[role]}=${keys.roles[role].secret()}`));
    expect(lines[9]).toBe(`${CLAIM_SIGNING_ENV}=${keys.claimSigningSecretHex}`);
    expect(lines[10]).toBe('');
    expect(lines).toHaveLength(11);
  });
});

describe('writeEnvFile', () => {
  let dir: string;

  beforeEach(() => {
    dir = mkdtempSync(path.join(os.tmpdir(), 'fire-drill-'));
  });

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  it('writes a file that process.loadEnvFile reads back', () => {
    const keys = generateProvisionKeys();
    const file = path.join(dir, '.env.drill');
    writeEnvFile(file, keys, { force: false });
    const loaded = loadIsolated(file);
    for (const role of ROLE_NAMES) {
      const secret = loaded[ENV_NAMES[role]];
      expect(secret).toBe(keys.roles[role].secret());
      expect(Keypair.fromSecret(secret ?? '').publicKey()).toBe(keys.roles[role].publicKey());
    }
    expect(loaded[CLAIM_SIGNING_ENV]).toBe(keys.claimSigningSecretHex);
  });

  it('creates missing parent directories', () => {
    const file = path.join(dir, '.drill', 'demo.env');
    writeEnvFile(file, generateProvisionKeys(), { force: false });
    expect(existsSync(file)).toBe(true);
  });

  it.skipIf(process.platform === 'win32')('restricts the file to its owner (0600)', () => {
    const file = path.join(dir, '.env.drill');
    writeEnvFile(file, generateProvisionKeys(), { force: false });
    expect(statSync(file).mode & 0o777).toBe(0o600);
  });

  it('refuses to overwrite an existing file unless forced, naming the path', () => {
    const file = path.join(dir, '.env.drill');
    writeFileSync(file, 'KEEP=me\n', 'utf8');
    expect(() => writeEnvFile(file, generateProvisionKeys(), { force: false })).toThrow(file);
    expect(readFileSync(file, 'utf8')).toBe('KEEP=me\n');
    const keys = generateProvisionKeys();
    writeEnvFile(file, keys, { force: true });
    expect(readFileSync(file, 'utf8')).toBe(renderEnvFile(keys));
  });
});
