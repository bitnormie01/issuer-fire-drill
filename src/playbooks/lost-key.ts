import { definePlaybook, units } from '../core/playbook.js';

// Spec §7.2. Both freezes use the one Freezer key, so they serialize: the report shows that contention.
// recover_balance re-freezes the new wallet because the old one was frozen, hence 'unfreeze-new'.
export const lostKey = definePlaybook({
  id: 'lost-key',
  title: 'Leaked key: freeze, recover identity and balance',
  narrative:
    "A holder's key leaks; the attacker moves 300 tokens to a mule. The issuer freezes both wallets, moves the holder's identity and balance to a new wallet, and returns the stolen tokens.",
  actors: [
    { name: 'holder', label: 'Holder whose key leaked', onboard: true },
    { name: 'holderNew', label: "Holder's new wallet (receives the identity and balance)", onboard: false },
    { name: 'mule', label: 'Mule wallet that receives the stolen tokens', onboard: true },
    { name: 'mule2', label: 'Second attacker wallet, target of the probes', onboard: true },
  ],
  setup: [{ kind: 'mint', to: 'holder', amount: units(1000) }],
  incident: { kind: 'transfer', from: 'holder', to: 'mule', amount: units(300) },
  trigger: { kind: 'transferOut', from: 'holder', minAmount: units(100) },
  contain: [
    { id: 'freeze-holder', control: { kind: 'freeze', target: 'holder' }, within: 3 },
    { id: 'freeze-mule', control: { kind: 'freeze', target: 'mule' }, within: 5 },
  ],
  containedChecks: [
    { kind: 'frozen', actor: 'holder', expected: true },
    { kind: 'frozen', actor: 'mule', expected: true },
    { kind: 'transferRejected', from: 'holder', to: 'mule2', amount: units(1), error: 'AddressFrozen' },
  ],
  restore: [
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
  ],
  restoredChecks: [
    { kind: 'balance', actor: 'holder', expected: units(0) },
    { kind: 'balance', actor: 'holderNew', expected: units(1000) },
    { kind: 'frozen', actor: 'holderNew', expected: false },
    { kind: 'balance', actor: 'mule', expected: units(0) },
    { kind: 'transferAllowed', from: 'holderNew', to: 'mule2', amount: units(1) },
  ],
});
