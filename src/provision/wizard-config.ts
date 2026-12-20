import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { StrKey } from '@stellar/stellar-sdk';
import { ROLE_NAMES, type RoleName } from '../core/types.js';

// Committed Wizard RWAConfig with role placeholders (spec §9), relative to the repository root.
export const WIZARD_TEMPLATE_PATH = 'wizard/drill-token.template.json';

const PLACEHOLDERS: Readonly<Record<RoleName, string>> = {
  admin: '__ADMIN__',
  manager: '__MANAGER__',
  minter: '__MINTER__',
  freezer: '__FREEZER__',
  partialFreezer: '__PARTIAL_FREEZER__',
  forcedTransfer: '__FORCED_TRANSFER__',
  recovery: '__RECOVERY__',
  pauser: '__PAUSER__',
};

const LEFTOVER_PLACEHOLDER = /__[A-Z_]+__/;

export function renderWizardConfig(template: string, roles: Readonly<Record<RoleName, string>>): string {
  let config = template;
  for (const role of ROLE_NAMES) {
    const address = roles[role];
    if (!StrKey.isValidEd25519PublicKey(address)) {
      throw new Error(`the ${role} address for the Wizard config must be a G… account address`);
    }
    config = config.replaceAll(PLACEHOLDERS[role], address);
  }
  const leftover = LEFTOVER_PLACEHOLDER.exec(config);
  if (leftover !== null) {
    throw new Error(`the Wizard config template has an unfilled placeholder ${leftover[0]}`);
  }
  try {
    JSON.parse(config);
  } catch (error) {
    throw new Error(`the filled Wizard config is not valid JSON: ${error instanceof Error ? error.message : String(error)}`);
  }
  return config;
}

export function writeWizardConfig(path: string, content: string): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content, 'utf8');
}
