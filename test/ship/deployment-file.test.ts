import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { loadDeployment } from '../../src/config/deployment.js';

const FILE = 'drill.deployment.json';

describe('committed testnet deployment', () => {
  it('is a testnet deployment provisioned from Wizard CLI 0.2.0', () => {
    const deployment = loadDeployment(FILE);
    expect(deployment.network).toBe('testnet');
    expect(deployment.source.kind).toBe('provisioned');
    expect(deployment.source.wizardCliVersion).toBe('0.2.0');
    expect(deployment.onboarding.claimTopics).toEqual([1]);
  });

  it('contains no secret keys or claim-signing seeds', () => {
    const text = readFileSync(FILE, 'utf8');
    expect(text).not.toMatch(/\bS[A-Z2-7]{55}\b/);
    const deployment = loadDeployment(FILE);
    const hex64 = text.match(/\b[0-9a-f]{64}\b/g) ?? [];
    for (const value of hex64) {
      expect(value).toBe(deployment.onboarding.identityWasmHash);
    }
  });
});
