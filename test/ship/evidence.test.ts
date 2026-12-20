import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const IDS = ['stolen-tokens', 'lost-key', 'emergency-halt'] as const;
const HASH = /^[0-9a-f]{64}$/;
const TX_URL = 'https://stellar.expert/explorer/testnet/tx/';

interface EvidenceStep {
  readonly id: string;
  readonly status: string;
  readonly txHash: string | null;
  readonly pass: boolean;
}

interface Evidence {
  readonly playbookId: string;
  readonly mode: string;
  readonly verdict: string;
  readonly incident: { readonly hash: string } | null;
  readonly steps: readonly EvidenceStep[];
  readonly timeToContain: { readonly ledgers: number; readonly seconds: number } | null;
}

function readEvidence(id: string): { evidence: Evidence; json: string; md: string } {
  const json = readFileSync(`reports/evidence/${id}.json`, 'utf8');
  const md = readFileSync(`reports/evidence/${id}.md`, 'utf8');
  return { evidence: JSON.parse(json) as Evidence, json, md };
}

describe.each(IDS)('live evidence for %s', (id) => {
  it('is a passing testnet run of that playbook', () => {
    const { evidence, md } = readEvidence(id);
    expect(evidence.playbookId).toBe(id);
    expect(evidence.mode).toBe('testnet');
    expect(evidence.verdict).toBe('PASS');
    expect(evidence.timeToContain).not.toBeNull();
    expect(md).toContain('Verdict: **PASS**');
    expect(md).toContain('Mode: testnet');
  });

  it('links the incident and every landed control on stellar.expert', () => {
    const { evidence, md } = readEvidence(id);
    expect(evidence.incident).not.toBeNull();
    const incidentHash = evidence.incident?.hash ?? '';
    expect(incidentHash).toMatch(HASH);
    expect(md).toContain(`${TX_URL}${incidentHash}`);
    expect(evidence.steps.length).toBeGreaterThan(0);
    for (const step of evidence.steps) {
      expect(step.status).toBe('landed');
      expect(step.pass).toBe(true);
      expect(step.txHash ?? '').toMatch(HASH);
      expect(md).toContain(`${TX_URL}${step.txHash ?? ''}`);
    }
  });

  it('contains no secret keys', () => {
    const { json, md } = readEvidence(id);
    expect(json).not.toMatch(/\bS[A-Z2-7]{55}\b/);
    expect(md).not.toMatch(/\bS[A-Z2-7]{55}\b/);
  });
});
