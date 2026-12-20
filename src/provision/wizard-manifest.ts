import { StrKey } from '@stellar/stellar-sdk';
import type { DeploymentContracts } from '../core/types.js';

// The deployment-manifest.json that the generated scripts/deploy.sh writes on success (spec §3.1).
export interface WizardManifest {
  readonly network: string;
  readonly tokenName: string;
  readonly tokenSymbol: string;
  readonly admin: string;
  readonly manager: string;
  readonly deploySigner: string;
  readonly adminSigner: string;
  readonly managerSigner: string;
  readonly deployedAt: string;
  readonly contracts: {
    readonly CTI_ADDRESS: string;
    readonly IRS_ADDRESS: string;
    readonly IDENTITY_VERIFIER_ADDRESS: string;
    readonly COMPLIANCE_ADDRESS: string;
    readonly RWA_TOKEN_ADDRESS: string;
  };
}

type JsonObject = Readonly<Record<string, unknown>>;

// Messages name the field and never echo values (the signer fields could hold an unredacted identity).
function fail(problem: string): never {
  throw new Error(`deployment-manifest.json: ${problem}`);
}

function object(value: unknown, field: string): JsonObject {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    fail(`${field} must be an object`);
  }
  return value as JsonObject;
}

function text(parent: JsonObject, key: string): string {
  const value = parent[key];
  if (typeof value !== 'string') {
    fail(`${key} must be a string`);
  }
  return value;
}

function account(parent: JsonObject, key: string): string {
  const value = parent[key];
  if (typeof value !== 'string' || !StrKey.isValidEd25519PublicKey(value)) {
    fail(`${key} must be a G… account address`);
  }
  return value;
}

function contract(contracts: JsonObject, key: string): string {
  const value = contracts[key];
  if (typeof value !== 'string' || !StrKey.isValidContract(value)) {
    fail(`contracts.${key} must be a C… contract address`);
  }
  return value;
}

export function parseWizardManifest(json: unknown): WizardManifest {
  const root = object(json, 'the manifest');
  const contracts = object(root.contracts, 'contracts');
  return {
    network: text(root, 'network'),
    tokenName: text(root, 'tokenName'),
    tokenSymbol: text(root, 'tokenSymbol'),
    admin: account(root, 'admin'),
    manager: account(root, 'manager'),
    deploySigner: text(root, 'deploySigner'),
    adminSigner: text(root, 'adminSigner'),
    managerSigner: text(root, 'managerSigner'),
    deployedAt: text(root, 'deployedAt'),
    contracts: {
      CTI_ADDRESS: contract(contracts, 'CTI_ADDRESS'),
      IRS_ADDRESS: contract(contracts, 'IRS_ADDRESS'),
      IDENTITY_VERIFIER_ADDRESS: contract(contracts, 'IDENTITY_VERIFIER_ADDRESS'),
      COMPLIANCE_ADDRESS: contract(contracts, 'COMPLIANCE_ADDRESS'),
      RWA_TOKEN_ADDRESS: contract(contracts, 'RWA_TOKEN_ADDRESS'),
    },
  };
}

// Spec §9 step 6.
export function toDeploymentContracts(manifest: WizardManifest, claimIssuer: string): DeploymentContracts {
  if (!StrKey.isValidContract(claimIssuer)) {
    throw new Error('the claim issuer must be a C… contract address');
  }
  return {
    token: manifest.contracts.RWA_TOKEN_ADDRESS,
    identityRegistryStorage: manifest.contracts.IRS_ADDRESS,
    identityVerifier: manifest.contracts.IDENTITY_VERIFIER_ADDRESS,
    claimTopicsAndIssuers: manifest.contracts.CTI_ADDRESS,
    compliance: manifest.contracts.COMPLIANCE_ADDRESS,
    claimIssuer,
  };
}
