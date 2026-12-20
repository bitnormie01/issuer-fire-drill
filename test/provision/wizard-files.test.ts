import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Keypair, StrKey } from '@stellar/stellar-sdk';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { RoleName } from '../../src/core/types.js';
import { WIZARD_TEMPLATE_PATH, renderWizardConfig, writeWizardConfig } from '../../src/provision/wizard-config.js';
import { parseWizardManifest, toDeploymentContracts } from '../../src/provision/wizard-manifest.js';
import { WIZARD_CLI_PACKAGE, WIZARD_CLI_VERSION, wizardPaths } from '../../src/provision/wizard-paths.js';

interface WizardRole {
  readonly name: string;
  readonly symbol?: string;
  readonly addresses: readonly string[];
}

interface WizardConfig {
  readonly token: { readonly name: string; readonly symbol: string; readonly decimals: number };
  readonly identityVerification: {
    readonly claimTopics: readonly { readonly id: number; readonly name: string }[];
    readonly trustedIssuers: readonly unknown[];
  };
  readonly accessControl: {
    readonly ownership: { readonly type: string; readonly ownerAddress: string };
    readonly roles: readonly WizardRole[];
  };
}

const PLACEHOLDERS = [
  '__ADMIN__',
  '__MANAGER__',
  '__MINTER__',
  '__FREEZER__',
  '__PARTIAL_FREEZER__',
  '__FORCED_TRANSFER__',
  '__RECOVERY__',
  '__PAUSER__',
];

function readTemplate(): string {
  return readFileSync(new URL(`../../${WIZARD_TEMPLATE_PATH}`, import.meta.url), 'utf8');
}

function roleAddresses(): Record<RoleName, string> {
  return {
    admin: Keypair.random().publicKey(),
    manager: Keypair.random().publicKey(),
    minter: Keypair.random().publicKey(),
    freezer: Keypair.random().publicKey(),
    partialFreezer: Keypair.random().publicKey(),
    forcedTransfer: Keypair.random().publicKey(),
    recovery: Keypair.random().publicKey(),
    pauser: Keypair.random().publicKey(),
  };
}

function contractId(seed: number): string {
  return StrKey.encodeContract(Buffer.alloc(32, seed));
}

// The shape deploy.sh writes; S… signers are redacted by the script itself.
function manifestJson(): Record<string, unknown> {
  return {
    network: 'Stellar Testnet',
    tokenName: 'Fire Drill Test Token',
    tokenSymbol: 'FDT',
    admin: Keypair.random().publicKey(),
    manager: Keypair.random().publicKey(),
    deploySigner: '<redacted secret>',
    adminSigner: '<redacted secret>',
    managerSigner: '<redacted secret>',
    deployedAt: '2026-12-18T12:00:00Z',
    contracts: {
      CTI_ADDRESS: contractId(1),
      IRS_ADDRESS: contractId(2),
      IDENTITY_VERIFIER_ADDRESS: contractId(3),
      COMPLIANCE_ADDRESS: contractId(4),
      RWA_TOKEN_ADDRESS: contractId(5),
    },
  };
}

describe('Wizard config template', () => {
  it('is the spec §9 config with an empty trusted-issuer list and every role placeholder', () => {
    expect(WIZARD_TEMPLATE_PATH).toBe('wizard/drill-token.template.json');
    const template = readTemplate();
    for (const placeholder of PLACEHOLDERS) {
      expect(template.split(placeholder)).toHaveLength(2);
    }
    const config = JSON.parse(template) as WizardConfig;
    expect(config.token).toMatchObject({ name: 'Fire Drill Test Token', symbol: 'FDT', decimals: 7 });
    expect(config.identityVerification.claimTopics).toEqual([{ id: 1, name: 'KYC' }]);
    expect(config.identityVerification.trustedIssuers).toEqual([]);
    expect(config.accessControl.roles.map((role) => role.name)).toEqual([
      'Manager',
      'Minter',
      'Freezer',
      'Partial-Freezer',
      'Forced-Transfer',
      'Recovery',
      'Pauser',
    ]);
  });

  it('fills every role address and stays valid JSON', () => {
    const roles = roleAddresses();
    const filled = renderWizardConfig(readTemplate(), roles);
    expect(filled).not.toMatch(/__[A-Z_]+__/);
    const config = JSON.parse(filled) as WizardConfig;
    expect(config.accessControl.ownership.ownerAddress).toBe(roles.admin);
    expect(config.accessControl.roles.map((role) => role.addresses)).toEqual(
      (['manager', 'minter', 'freezer', 'partialFreezer', 'forcedTransfer', 'recovery', 'pauser'] as const).map(
        (role) => [roles[role]],
      ),
    );
  });

  it('refuses a template with an unknown placeholder, naming it', () => {
    const template = readTemplate().replace('"FDT"', '"__AUDITOR__"');
    expect(() => renderWizardConfig(template, roleAddresses())).toThrow('__AUDITOR__');
  });

  it('refuses a role address that is not a G… account', () => {
    const roles = { ...roleAddresses(), pauser: contractId(9) };
    expect(() => renderWizardConfig(readTemplate(), roles)).toThrow('pauser');
  });

  it('refuses output that is not JSON', () => {
    expect(() => renderWizardConfig('{ "owner": __ADMIN__ }', roleAddresses())).toThrow('not valid JSON');
  });
});

describe('writeWizardConfig', () => {
  let dir: string;

  beforeEach(() => {
    dir = mkdtempSync(path.join(os.tmpdir(), 'fire-drill-'));
  });

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  it('creates the work directory and writes the config', () => {
    const file = path.join(dir, '.drill', 'wizard-config.json');
    writeWizardConfig(file, '{"ok":true}\n');
    expect(readFileSync(file, 'utf8')).toBe('{"ok":true}\n');
  });
});

describe('wizardPaths', () => {
  it('pins the Wizard CLI package and version', () => {
    expect(WIZARD_CLI_PACKAGE).toBe('@openzeppelin/rwa-wizard-cli');
    expect(WIZARD_CLI_VERSION).toBe('0.2.0');
  });

  it('lays out the generated project under the work directory', () => {
    const release = path.join('.drill', 'wizard', 'target', 'wasm32v1-none', 'release');
    expect(wizardPaths('.drill')).toEqual({
      workDir: '.drill',
      configPath: path.join('.drill', 'wizard-config.json'),
      projectDir: path.join('.drill', 'wizard'),
      buildScript: 'scripts/build.sh',
      deployScript: 'scripts/deploy.sh',
      manifestPath: path.join('.drill', 'wizard', 'deployment-manifest.json'),
      claimIssuerWasm: path.join(release, 'rwa_claim_issuer_example.wasm'),
      identityWasm: path.join(release, 'rwa_identity_example.wasm'),
    });
  });
});

describe('parseWizardManifest', () => {
  it('reads the manifest deploy.sh writes and maps it to deployment contracts', () => {
    const json = manifestJson();
    const manifest = parseWizardManifest(json);
    expect(manifest).toEqual(json);
    const claimIssuer = contractId(6);
    expect(toDeploymentContracts(manifest, claimIssuer)).toEqual({
      token: contractId(5),
      identityRegistryStorage: contractId(2),
      identityVerifier: contractId(3),
      claimTopicsAndIssuers: contractId(1),
      compliance: contractId(4),
      claimIssuer,
    });
  });

  it('ignores contract keys added by compliance modules', () => {
    const json = manifestJson();
    const contracts = json.contracts as Record<string, unknown>;
    contracts.MAX_BALANCE_MODULE_ADDRESS = contractId(7);
    expect(parseWizardManifest(json).contracts).not.toHaveProperty('MAX_BALANCE_MODULE_ADDRESS');
  });

  it('names a contract key that is missing or not a C… address', () => {
    const missing = manifestJson();
    delete (missing.contracts as Record<string, unknown>).IRS_ADDRESS;
    expect(() => parseWizardManifest(missing)).toThrow('contracts.IRS_ADDRESS');
    const wrong = manifestJson();
    (wrong.contracts as Record<string, unknown>).RWA_TOKEN_ADDRESS = Keypair.random().publicKey();
    expect(() => parseWizardManifest(wrong)).toThrow('contracts.RWA_TOKEN_ADDRESS');
  });

  it('requires G… admin and manager addresses', () => {
    const json = { ...manifestJson(), manager: contractId(8) };
    expect(() => parseWizardManifest(json)).toThrow('manager');
    expect(() => parseWizardManifest({ ...manifestJson(), admin: undefined })).toThrow('admin');
  });

  it('refuses something that is not a manifest object', () => {
    expect(() => parseWizardManifest([])).toThrow('deployment-manifest.json');
    expect(() => parseWizardManifest({ ...manifestJson(), contracts: null })).toThrow('contracts');
  });

  it('refuses a claim issuer that is not a contract', () => {
    expect(() => toDeploymentContracts(parseWizardManifest(manifestJson()), Keypair.random().publicKey())).toThrow(
      'claim issuer',
    );
  });
});
