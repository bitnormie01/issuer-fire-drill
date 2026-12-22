import { definePlaybook, units } from '../../src/core/playbook.js';

export const valid = definePlaybook({
  id: 'valid-playbook',
  title: 'Valid playbook',
  narrative: 'Every actor reference names a declared actor.',
  actors: [
    { name: 'victim', label: 'Victim', onboard: true },
    { name: 'mule', label: 'Mule', onboard: true },
  ],
  setup: [{ kind: 'mint', to: 'victim', amount: units(1000) }],
  incident: { kind: 'transfer', from: 'victim', to: 'mule', amount: units(10) },
  trigger: { kind: 'largeTransfer', sender: 'victim', recipient: 'victim' },
  contain: [{ id: 'freeze-mule', control: { kind: 'freeze', target: 'mule' }, within: 3 }],
  containedChecks: [{ kind: 'frozen', actor: 'mule', expected: true }],
  restore: [],
  restoredChecks: [],
});
