import { definePlaybook, units } from '../core/playbook.js';

// Spec §7.1. The victim's remaining free balance is locked first ('freeBalance' is read just before the
// step runs), the 600 stolen tokens are forced back, and then those returned tokens are locked as well.
export const stolenTokens = definePlaybook({
  id: 'stolen-tokens',
  title: 'Approval phishing: stolen tokens clawed back',
  narrative: "A holder signed a malicious approve; the attacker's spender pulls 600 tokens to a mule.",
  actors: [
    { name: 'victim', label: 'Holder who signed the phishing approval', onboard: true },
    { name: 'attacker', label: 'Attacker-controlled spender (never onboarded)', onboard: false },
    { name: 'mule', label: 'Mule wallet that receives the stolen tokens', onboard: true },
    { name: 'mule2', label: 'Second attacker wallet, target of the probes', onboard: true },
  ],
  setup: [
    { kind: 'mint', to: 'victim', amount: units(1000) },
    { kind: 'approve', owner: 'victim', spender: 'attacker', amount: units(1000), liveForLedgers: 500 },
  ],
  incident: { kind: 'transferFrom', spender: 'attacker', from: 'victim', to: 'mule', amount: units(600) },
  trigger: { kind: 'transferOut', from: 'victim', minAmount: units(500) },
  contain: [
    { id: 'freeze-mule', control: { kind: 'freeze', target: 'mule' }, within: 3 },
    { id: 'lock-victim-rest', control: { kind: 'freezePartial', target: 'victim', amount: 'freeBalance' }, within: 3 },
    { id: 'claw-back', control: { kind: 'forcedTransfer', from: 'mule', to: 'victim', amount: units(600) }, within: 3 },
    {
      id: 'lock-returned',
      control: { kind: 'freezePartial', target: 'victim', amount: units(600) },
      within: 5,
      after: ['claw-back', 'lock-victim-rest'],
    },
  ],
  containedChecks: [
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
  ],
  restore: [],
  restoredChecks: [],
});
