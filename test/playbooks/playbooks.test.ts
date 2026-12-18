import { describe, expect, it } from 'vitest';
import { CONTROL_ROLE, units, type ControlKind, type Playbook } from '../../src/core/playbook.js';
import { emergencyHalt } from '../../src/playbooks/emergency-halt.js';
import { getPlaybook, PLAYBOOKS } from '../../src/playbooks/index.js';
import { lostKey } from '../../src/playbooks/lost-key.js';
import { stolenTokens } from '../../src/playbooks/stolen-tokens.js';

const ALL_CONTROL_KINDS: readonly ControlKind[] = [
  'freeze',
  'unfreeze',
  'freezePartial',
  'forcedTransfer',
  'recoverIdentity',
  'recoverBalance',
  'pause',
  'unpause',
];

function actorsOf(playbook: Playbook<string>): [string, boolean][] {
  return playbook.actors.map((actor) => [actor.name, actor.onboard]);
}

describe('playbook registry', () => {
  it('lists the three drills in order with unique ids', () => {
    expect(PLAYBOOKS.map((playbook) => playbook.id)).toEqual(['stolen-tokens', 'lost-key', 'emergency-halt']);
    expect(new Set(PLAYBOOKS.map((playbook) => playbook.id)).size).toBe(PLAYBOOKS.length);
    expect(PLAYBOOKS[0]).toBe(stolenTokens);
    expect(PLAYBOOKS[1]).toBe(lostKey);
    expect(PLAYBOOKS[2]).toBe(emergencyHalt);
  });

  it('looks a playbook up by id', () => {
    expect(getPlaybook('stolen-tokens')).toBe(stolenTokens);
    expect(getPlaybook('lost-key')).toBe(lostKey);
    expect(getPlaybook('emergency-halt')).toBe(emergencyHalt);
  });

  it('names the valid ids when the id is unknown', () => {
    expect(() => getPlaybook('nope')).toThrow(
      new Error('unknown playbook "nope"; valid: stolen-tokens, lost-key, emergency-halt'),
    );
  });

  it('gives every playbook a title, narrative, labelled actors and containment steps', () => {
    expect(PLAYBOOKS.map((playbook) => playbook.title)).toEqual([
      'Approval phishing: stolen tokens clawed back',
      'Leaked key: freeze, recover identity and balance',
      'Compromised integration: halt, seize, resume',
    ]);
    for (const playbook of PLAYBOOKS) {
      expect(playbook.narrative.length).toBeGreaterThan(0);
      expect(playbook.contain.length).toBeGreaterThan(0);
      for (const actor of playbook.actors) {
        expect(actor.label.length).toBeGreaterThan(0);
      }
    }
  });

  it('exercises every control kind and all five Wizard control roles across the drills', () => {
    const kinds = new Set(PLAYBOOKS.flatMap((playbook) => [...playbook.contain, ...playbook.restore].map((step) => step.control.kind)));
    for (const kind of ALL_CONTROL_KINDS) {
      expect(kinds.has(kind)).toBe(true);
    }
    const roles = new Set([...kinds].map((kind) => CONTROL_ROLE[kind]));
    for (const role of ['freezer', 'partialFreezer', 'forcedTransfer', 'recovery', 'pauser', 'manager'] as const) {
      expect(roles.has(role)).toBe(true);
    }
  });
});

describe('stolen-tokens (spec §7.1)', () => {
  it('is an approval-phishing drill that claws the tokens back and locks them', () => {
    expect(stolenTokens.id).toBe('stolen-tokens');
    expect(actorsOf(stolenTokens)).toEqual([
      ['victim', true],
      ['attacker', false],
      ['mule', true],
      ['mule2', true],
    ]);
    expect(stolenTokens.setup).toEqual([
      { kind: 'mint', to: 'victim', amount: units(1000) },
      { kind: 'approve', owner: 'victim', spender: 'attacker', amount: units(1000), liveForLedgers: 500 },
    ]);
    expect(stolenTokens.incident).toEqual({
      kind: 'transferFrom',
      spender: 'attacker',
      from: 'victim',
      to: 'mule',
      amount: units(600),
    });
    expect(stolenTokens.trigger).toEqual({ kind: 'transferOut', from: 'victim', minAmount: units(500) });
    expect(stolenTokens.contain).toEqual([
      { id: 'freeze-mule', control: { kind: 'freeze', target: 'mule' }, within: 3 },
      { id: 'lock-victim-rest', control: { kind: 'freezePartial', target: 'victim', amount: 'freeBalance' }, within: 3 },
      { id: 'claw-back', control: { kind: 'forcedTransfer', from: 'mule', to: 'victim', amount: units(600) }, within: 3 },
      {
        id: 'lock-returned',
        control: { kind: 'freezePartial', target: 'victim', amount: units(600) },
        within: 5,
        after: ['claw-back', 'lock-victim-rest'],
      },
    ]);
    expect(stolenTokens.containedChecks).toEqual([
      { kind: 'frozen', actor: 'mule', expected: true },
      { kind: 'balance', actor: 'mule', expected: units(0) },
      { kind: 'balance', actor: 'victim', expected: units(1000) },
      { kind: 'frozenTokens', actor: 'victim', expected: units(1000) },
      {
        kind: 'transferFromRejected',
        spender: 'attacker',
        from: 'victim',
        to: 'mule2',
        amount: units(1),
        error: 'InsufficientFreeTokens',
      },
      { kind: 'transferRejected', from: 'mule', to: 'mule2', amount: units(1), error: 'AddressFrozen' },
    ]);
    expect(stolenTokens.restore).toEqual([]);
    expect(stolenTokens.restoredChecks).toEqual([]);
  });
});

describe('lost-key (spec §7.2)', () => {
  it('freezes both wallets, then moves identity and balance to the new wallet and returns the stolen tokens', () => {
    expect(lostKey.id).toBe('lost-key');
    expect(actorsOf(lostKey)).toEqual([
      ['holder', true],
      ['holderNew', false],
      ['mule', true],
      ['mule2', true],
    ]);
    expect(lostKey.setup).toEqual([{ kind: 'mint', to: 'holder', amount: units(1000) }]);
    expect(lostKey.incident).toEqual({ kind: 'transfer', from: 'holder', to: 'mule', amount: units(300) });
    expect(lostKey.trigger).toEqual({ kind: 'transferOut', from: 'holder', minAmount: units(100) });
    expect(lostKey.contain).toEqual([
      { id: 'freeze-holder', control: { kind: 'freeze', target: 'holder' }, within: 3 },
      { id: 'freeze-mule', control: { kind: 'freeze', target: 'mule' }, within: 5 },
    ]);
    expect(lostKey.containedChecks).toEqual([
      { kind: 'frozen', actor: 'holder', expected: true },
      { kind: 'frozen', actor: 'mule', expected: true },
      { kind: 'transferRejected', from: 'holder', to: 'mule2', amount: units(1), error: 'AddressFrozen' },
    ]);
    expect(lostKey.restore).toEqual([
      { id: 'move-identity', control: { kind: 'recoverIdentity', from: 'holder', to: 'holderNew' }, within: 3 },
      {
        id: 'move-balance',
        control: { kind: 'recoverBalance', from: 'holder', to: 'holderNew' },
        within: 5,
        after: ['move-identity'],
      },
      { id: 'unfreeze-new', control: { kind: 'unfreeze', target: 'holderNew' }, within: 7, after: ['move-balance'] },
      {
        id: 'return-stolen',
        control: { kind: 'forcedTransfer', from: 'mule', to: 'holderNew', amount: units(300) },
        within: 5,
        after: ['move-identity'],
      },
    ]);
    expect(lostKey.restoredChecks).toEqual([
      { kind: 'balance', actor: 'holder', expected: units(0) },
      { kind: 'balance', actor: 'holderNew', expected: units(1000) },
      { kind: 'frozen', actor: 'holderNew', expected: false },
      { kind: 'balance', actor: 'mule', expected: units(0) },
      { kind: 'transferAllowed', from: 'holderNew', to: 'mule2', amount: units(1) },
    ]);
  });

  it('signs both containment freezes with the one Freezer key', () => {
    const roles = lostKey.contain.map((step) => CONTROL_ROLE[step.control.kind]);
    expect(roles).toEqual(['freezer', 'freezer']);
  });
});

describe('emergency-halt (spec §7.3)', () => {
  it('pauses the token, seizes the drained tokens while paused, then resumes', () => {
    expect(emergencyHalt.id).toBe('emergency-halt');
    expect(actorsOf(emergencyHalt)).toEqual([
      ['holderA', true],
      ['holderB', true],
      ['exploiter', true],
    ]);
    expect(emergencyHalt.setup).toEqual([
      { kind: 'mint', to: 'holderA', amount: units(1000) },
      { kind: 'mint', to: 'holderB', amount: units(1000) },
    ]);
    expect(emergencyHalt.incident).toEqual({ kind: 'transfer', from: 'holderA', to: 'exploiter', amount: units(900) });
    expect(emergencyHalt.trigger).toEqual({ kind: 'transferOut', from: 'holderA', minAmount: units(500) });
    expect(emergencyHalt.contain).toEqual([
      { id: 'halt', control: { kind: 'pause' }, within: 3 },
      {
        id: 'seize',
        control: { kind: 'forcedTransfer', from: 'exploiter', to: 'holderA', amount: units(900) },
        within: 4,
        after: ['halt'],
      },
    ]);
    expect(emergencyHalt.containedChecks).toEqual([
      { kind: 'paused', expected: true },
      { kind: 'transferRejected', from: 'holderB', to: 'holderA', amount: units(1), error: 'EnforcedPause' },
      { kind: 'transferRejected', from: 'exploiter', to: 'holderB', amount: units(1), error: 'EnforcedPause' },
      { kind: 'balance', actor: 'exploiter', expected: units(0) },
      { kind: 'balance', actor: 'holderA', expected: units(1000) },
    ]);
    expect(emergencyHalt.restore).toEqual([{ id: 'resume', control: { kind: 'unpause' }, within: 3 }]);
    expect(emergencyHalt.restoredChecks).toEqual([
      { kind: 'paused', expected: false },
      { kind: 'transferAllowed', from: 'holderB', to: 'holderA', amount: units(1) },
    ]);
  });
});
