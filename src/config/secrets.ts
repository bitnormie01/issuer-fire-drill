import { existsSync } from 'node:fs';
import { Keypair } from '@stellar/stellar-sdk';
import type { Deployment, RoleName } from '../core/types.js';

const SEED_HEX = /^[0-9a-fA-F]{64}$/;

// Every error names the env var, never its value (spec §10, §16).

// process.loadEnvFile never overrides a variable that is already set, so a value exported in the shell wins.
export function loadEnvFileIfPresent(path: string): boolean {
  if (!existsSync(path)) {
    return false;
  }
  process.loadEnvFile(path);
  return true;
}

function readSecret(env: NodeJS.ProcessEnv, name: string, what: string): string {
  const value = env[name];
  if (value === undefined || value.length === 0) {
    throw new Error(`missing secret: set ${name} (${what}) in the environment or in the env file`);
  }
  return value;
}

function signer(deployment: Deployment, env: NodeJS.ProcessEnv, role: RoleName): Keypair {
  const { address, secretEnv } = deployment.roles[role];
  const secret = readSecret(env, secretEnv, `the ${role} secret key`);
  let keypair: Keypair;
  try {
    keypair = Keypair.fromSecret(secret);
  } catch {
    throw new Error(`${secretEnv} is not a valid Stellar secret key (S…)`);
  }
  if (keypair.publicKey() !== address) {
    throw new Error(`${secretEnv} does not match the ${role} address ${address} in the deployment file`);
  }
  return keypair;
}

export function resolveSigners(deployment: Deployment, env: NodeJS.ProcessEnv): Readonly<Record<RoleName, Keypair>> {
  return {
    admin: signer(deployment, env, 'admin'),
    manager: signer(deployment, env, 'manager'),
    minter: signer(deployment, env, 'minter'),
    freezer: signer(deployment, env, 'freezer'),
    partialFreezer: signer(deployment, env, 'partialFreezer'),
    forcedTransfer: signer(deployment, env, 'forcedTransfer'),
    recovery: signer(deployment, env, 'recovery'),
    pauser: signer(deployment, env, 'pauser'),
  };
}

export function resolveClaimSigningSecret(deployment: Deployment, env: NodeJS.ProcessEnv): string {
  const name = deployment.onboarding.claimSigningSecretEnv;
  const value = readSecret(env, name, 'the claim-signing seed');
  if (!SEED_HEX.test(value)) {
    throw new Error(`${name} must be 64 hex characters (a 32-byte Ed25519 seed)`);
  }
  return value;
}
