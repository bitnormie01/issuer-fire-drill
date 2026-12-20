import { readFileSync } from 'node:fs';
import { StrKey } from '@stellar/stellar-sdk';
import { describe, expect, it } from 'vitest';

// Spec §11: the Day-1 spike records one line per label, written as `<label> <value>`.
const LABELS = [
  'Stellar CLI version:',
  'Rust target wasm32v1-none installed:',
  'Wizard generate command:',
  'Wizard validate result:',
  'build.sh result:',
  'Wasm files found:',
  'deployment-manifest.json keys:',
  'RWA_TOKEN_ADDRESS:',
  'stellar keys address with a secret key:',
  'set_address_frozen tx:',
  'pause tx:',
  'unpause tx:',
  'Deviations from spec §3:',
] as const;

const TX_LABELS = ['set_address_frozen tx:', 'pause tx:', 'unpause tx:'] as const;
const SECRET_KEY = /\bS[A-Z2-7]{55}\b/;
const TX_HASH = /\b[0-9a-fA-F]{64}\b/;
const CONTRACT_ADDRESS = /\bC[A-Z2-7]{55}\b/;

function readFindings(): string {
  return readFileSync(new URL('../../docs/spike/day1-wizard-findings.md', import.meta.url), 'utf8');
}

function valueOf(text: string, label: string): string {
  const line = text.split(/\r?\n/).find((candidate) => candidate.startsWith(label));
  if (line === undefined) {
    throw new Error(`docs/spike/day1-wizard-findings.md has no line starting with "${label}"`);
  }
  return line.slice(label.length).trim();
}

describe('Day-1 Wizard spike findings', () => {
  it('fills in every spec §11 label', () => {
    const text = readFindings();
    for (const label of LABELS) {
      const value = valueOf(text, label);
      expect(value, label).not.toBe('');
      expect(value.toUpperCase(), label).not.toBe('TBD');
      expect(value, label).not.toContain('<fill>');
    }
  });

  it('records the deployed token address and the three live transaction hashes', () => {
    const text = readFindings();
    const token = CONTRACT_ADDRESS.exec(valueOf(text, 'RWA_TOKEN_ADDRESS:'))?.[0] ?? '';
    expect(StrKey.isValidContract(token)).toBe(true);
    for (const label of TX_LABELS) {
      expect(valueOf(text, label), label).toMatch(TX_HASH);
    }
  });

  it('never contains a secret key', () => {
    expect(readFindings()).not.toMatch(SECRET_KEY);
  });
});
