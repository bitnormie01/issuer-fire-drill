import { definePlaybook, units } from '../core/playbook.js';

// Spec §7.3. forced_transfer ignores pause, so the tokens are seized while every holder transfer is halted.
export const emergencyHalt = definePlaybook({
  id: 'emergency-halt',
  title: 'Compromised integration: halt, seize, resume',
  narrative:
    "An integration holding a holder's key drains 900 tokens to an exploiter wallet. The issuer pauses the token, seizes the tokens back while paused, verifies nobody can transfer, then resumes.",
  actors: [
    { name: 'holderA', label: 'Holder whose key the compromised integration used', onboard: true },
    { name: 'holderB', label: 'Uninvolved holder', onboard: true },
    { name: 'exploiter', label: 'Exploiter wallet that receives the drained tokens', onboard: true },
  ],
  setup: [
    { kind: 'mint', to: 'holderA', amount: units(1000) },
    { kind: 'mint', to: 'holderB', amount: units(1000) },
  ],
  incident: { kind: 'transfer', from: 'holderA', to: 'exploiter', amount: units(900) },
  trigger: { kind: 'transferOut', from: 'holderA', minAmount: units(500) },
  contain: [
    { id: 'halt', control: { kind: 'pause' }, within: 3 },
    {
      id: 'seize',
      control: { kind: 'forcedTransfer', from: 'exploiter', to: 'holderA', amount: units(900) },
      within: 4,
      after: ['halt'],
    },
  ],
  containedChecks: [
    { kind: 'paused', expected: true },
    { kind: 'transferRejected', from: 'holderB', to: 'holderA', amount: units(1), error: 'EnforcedPause' },
    { kind: 'transferRejected', from: 'exploiter', to: 'holderB', amount: units(1), error: 'EnforcedPause' },
    { kind: 'balance', actor: 'exploiter', expected: units(0) },
    { kind: 'balance', actor: 'holderA', expected: units(1000) },
  ],
  restore: [{ id: 'resume', control: { kind: 'unpause' }, within: 3 }],
  restoredChecks: [
    { kind: 'paused', expected: false },
    { kind: 'transferAllowed', from: 'holderB', to: 'holderA', amount: units(1) },
  ],
});
