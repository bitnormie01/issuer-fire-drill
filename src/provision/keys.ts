import { randomBytes } from 'node:crypto';
import { chmodSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { Keypair } from '@stellar/stellar-sdk';
import { ROLE_NAMES, type RoleName } from '../core/types.js';

export const ENV_NAMES: Readonly<Record<RoleName, string>> = {
  admin: 'FIRE_DRILL_ADMIN_SECRET',
  manager: 'FIRE_DRILL_MANAGER_SECRET',
  minter: 'FIRE_DRILL_MINTER_SECRET',
  freezer: 'FIRE_DRILL_FREEZER_SECRET',
  partialFreezer: 'FIRE_DRILL_PARTIAL_FREEZER_SECRET',
  forcedTransfer: 'FIRE_DRILL_FORCED_TRANSFER_SECRET',
  recovery: 'FIRE_DRILL_RECOVERY_SECRET',
  pauser: 'FIRE_DRILL_PAUSER_SECRET',
};

export const CLAIM_SIGNING_ENV = 'FIRE_DRILL_CLAIM_SIGNING_SECRET_HEX';

export interface ProvisionKeys {
  readonly roles: Readonly<Record<RoleName, Keypair>>;
  readonly claimSigningSecretHex: string;
}

export function generateProvisionKeys(): ProvisionKeys {
  return {
    roles: {
      admin: Keypair.random(),
      manager: Keypair.random(),
      minter: Keypair.random(),
      freezer: Keypair.random(),
      partialFreezer: Keypair.random(),
      forcedTransfer: Keypair.random(),
      recovery: Keypair.random(),
      pauser: Keypair.random(),
    },
    claimSigningSecretHex: randomBytes(32).toString('hex'),
  };
}

export function renderEnvFile(keys: ProvisionKeys): string {
  const lines = [
    '# Issuer Fire Drill testnet keys — generated, never commit',
    ...ROLE_NAMES.map((role) => `${ENV_NAMES[role]}=${keys.roles[role].secret()}`),
    `${CLAIM_SIGNING_ENV}=${keys.claimSigningSecretHex}`,
  ];
  return `${lines.join('\n')}\n`;
}

// The env file is the only place the generated secrets ever live (spec §9, §16): owner-only, never overwritten
// by accident.
export function writeEnvFile(path: string, keys: ProvisionKeys, options: { force: boolean }): void {
  if (existsSync(path) && !options.force) {
    throw new Error(`${path} already exists; pass --force to replace it (the keys in it would be lost)`);
  }
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, renderEnvFile(keys), { encoding: 'utf8', mode: 0o600 });
  // mode applies only when the file is created; tighten an overwritten file too (Windows keeps it writable).
  chmodSync(path, 0o600);
}
