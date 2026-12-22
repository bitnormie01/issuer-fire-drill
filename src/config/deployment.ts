import { readFileSync } from 'node:fs';
import { StrKey } from '@stellar/stellar-sdk';
import { TOKEN_DECIMALS } from '../core/playbook.js';
import { TESTNET_PASSPHRASE, type Deployment, type RoleName, type RoleRef } from '../core/types.js';

export class DeploymentError extends Error {
  constructor(problem: string) {
    super(problem);
    this.name = 'DeploymentError';
  }
}

type JsonObject = Readonly<Record<string, unknown>>;

const ENV_NAME = /^[A-Z][A-Z0-9_]*$/;
const WASM_HASH = /^[0-9a-f]{64}$/;
const U32_MAX = 0xffff_ffff;

// Every message names the field and never echoes its value, so a secret key pasted into the wrong field
// can never reach a terminal, a log or a report.
function fail(problem: string): never {
  throw new DeploymentError(problem);
}

function object(value: unknown, field: string): JsonObject {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    fail(`${field} must be an object`);
  }
  return value as JsonObject;
}

function text(parent: JsonObject, key: string, field: string): string {
  const value = parent[key];
  if (typeof value !== 'string' || value.length === 0) {
    fail(`${field} must be a non-empty string`);
  }
  return value;
}

function isU32(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= U32_MAX;
}

function u32(parent: JsonObject, key: string, field: string): number {
  const value = parent[key];
  if (!isU32(value)) {
    fail(`${field} must be an integer from 0 to ${U32_MAX}`);
  }
  return value;
}

function contract(parent: JsonObject, key: string, field: string): string {
  const value = text(parent, key, field);
  if (!StrKey.isValidContract(value)) {
    fail(`${field} must be a C… contract address`);
  }
  return value;
}

function account(parent: JsonObject, key: string, field: string): string {
  const value = text(parent, key, field);
  if (!StrKey.isValidEd25519PublicKey(value)) {
    fail(`${field} must be a G… account address`);
  }
  return value;
}

function envName(parent: JsonObject, key: string, field: string): string {
  const value = text(parent, key, field);
  if (StrKey.isValidEd25519SecretSeed(value)) {
    fail(`${field} holds what looks like a secret key; it must name the env var that holds the key, never the key`);
  }
  if (!ENV_NAME.test(value)) {
    fail(`${field} must be an env var name matching ^[A-Z][A-Z0-9_]*$`);
  }
  return value;
}

function roleRef(roles: JsonObject, role: RoleName): RoleRef {
  const ref = object(roles[role], `roles.${role}`);
  return {
    address: account(ref, 'address', `roles.${role}.address`),
    secretEnv: envName(ref, 'secretEnv', `roles.${role}.secretEnv`),
  };
}

function rpcUrl(root: JsonObject): string {
  const value = text(root, 'rpcUrl', 'rpcUrl');
  let protocol: string;
  try {
    protocol = new URL(value).protocol;
  } catch {
    fail('rpcUrl must be an https URL');
  }
  if (protocol !== 'https:') {
    fail('rpcUrl must be an https URL');
  }
  return value;
}

function claimTopics(onboarding: JsonObject): number[] {
  const value = onboarding.claimTopics;
  if (!Array.isArray(value) || value.length === 0 || !value.every(isU32)) {
    fail('onboarding.claimTopics must be a non-empty array of u32 claim topic ids');
  }
  return [...value];
}

function source(root: JsonObject): Deployment['source'] {
  const value = object(root.source, 'source');
  const kind = value.kind;
  if (kind !== 'provisioned' && kind !== 'byo') {
    fail('source.kind must be "provisioned" or "byo"');
  }
  const version = value.wizardCliVersion;
  if (version !== null && (typeof version !== 'string' || version.length === 0)) {
    fail('source.wizardCliVersion must be a non-empty string or null');
  }
  return { kind, wizardCliVersion: version, createdAt: text(value, 'createdAt', 'source.createdAt') };
}

// The only network a deployment file may describe is Stellar testnet.
export function parseDeployment(json: unknown): Deployment {
  const root = object(json, 'deployment');
  if (root.network !== 'testnet') {
    fail('refusing non-testnet deployment: network must be "testnet"');
  }
  if (root.networkPassphrase !== TESTNET_PASSPHRASE) {
    fail('refusing non-testnet deployment: networkPassphrase must be the Stellar testnet passphrase');
  }
  const url = rpcUrl(root);

  const token = object(root.token, 'token');
  if (token.decimals !== TOKEN_DECIMALS) {
    fail(`token.decimals must be ${TOKEN_DECIMALS}: the built-in playbooks write amounts with that many decimals`);
  }
  const contracts = object(root.contracts, 'contracts');
  const roles = object(root.roles, 'roles');
  const onboarding = object(root.onboarding, 'onboarding');
  if (onboarding.kind !== 'wizard-dev-claims') {
    fail('onboarding.kind must be "wizard-dev-claims"');
  }
  const identityWasmHash = text(onboarding, 'identityWasmHash', 'onboarding.identityWasmHash');
  if (!WASM_HASH.test(identityWasmHash)) {
    fail('onboarding.identityWasmHash must be 64 lowercase hex characters');
  }

  return {
    network: 'testnet',
    rpcUrl: url,
    networkPassphrase: TESTNET_PASSPHRASE,
    token: {
      name: text(token, 'name', 'token.name'),
      symbol: text(token, 'symbol', 'token.symbol'),
      decimals: u32(token, 'decimals', 'token.decimals'),
    },
    contracts: {
      token: contract(contracts, 'token', 'contracts.token'),
      identityRegistryStorage: contract(contracts, 'identityRegistryStorage', 'contracts.identityRegistryStorage'),
      identityVerifier: contract(contracts, 'identityVerifier', 'contracts.identityVerifier'),
      claimTopicsAndIssuers: contract(contracts, 'claimTopicsAndIssuers', 'contracts.claimTopicsAndIssuers'),
      compliance: contract(contracts, 'compliance', 'contracts.compliance'),
      claimIssuer: contract(contracts, 'claimIssuer', 'contracts.claimIssuer'),
    },
    roles: {
      admin: roleRef(roles, 'admin'),
      manager: roleRef(roles, 'manager'),
      minter: roleRef(roles, 'minter'),
      freezer: roleRef(roles, 'freezer'),
      partialFreezer: roleRef(roles, 'partialFreezer'),
      forcedTransfer: roleRef(roles, 'forcedTransfer'),
      recovery: roleRef(roles, 'recovery'),
      pauser: roleRef(roles, 'pauser'),
    },
    onboarding: {
      kind: 'wizard-dev-claims',
      claimTopics: claimTopics(onboarding),
      claimSigningSecretEnv: envName(onboarding, 'claimSigningSecretEnv', 'onboarding.claimSigningSecretEnv'),
      identityWasmHash,
      countryCode: u32(onboarding, 'countryCode', 'onboarding.countryCode'),
    },
    source: source(root),
  };
}

export function loadDeployment(path: string): Deployment {
  let content: string;
  try {
    content = readFileSync(path, 'utf8');
  } catch (error) {
    const missing = error instanceof Error && 'code' in error && error.code === 'ENOENT';
    throw new DeploymentError(
      missing
        ? `deployment file not found: ${path} (create it with the provision command, or pass --deployment <path>)`
        : `cannot read deployment file ${path}`,
    );
  }
  let json: unknown;
  try {
    json = JSON.parse(content);
  } catch {
    throw new DeploymentError(`${path}: not valid JSON`);
  }
  try {
    return parseDeployment(json);
  } catch (error) {
    if (error instanceof DeploymentError) {
      throw new DeploymentError(`${path}: ${error.message}`);
    }
    throw error;
  }
}

export function serializeDeployment(deployment: Deployment): string {
  return `${JSON.stringify(deployment, null, 2)}\n`;
}
