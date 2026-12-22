import { definePlaybook, units } from '../../src/core/playbook.js';

// 'muel' is a transposition typo of 'mule'. TypeScript reports it as TS2322. (A one-letter typo such
// as 'victm' is reported as TS2820 "Did you mean", which the type test does not expect.)
export const misspelled = definePlaybook({
  id: 'misspelled-actor',
  title: 'Misspelled actor',
  narrative: 'The freeze step names an actor that the playbook never declares.',
  actors: [
    { name: 'victim', label: 'Victim', onboard: true },
    { name: 'mule', label: 'Mule', onboard: true },
  ],
  setup: [{ kind: 'mint', to: 'victim', amount: units(1000) }],
  incident: { kind: 'transfer', from: 'victim', to: 'mule', amount: units(10) },
  trigger: { kind: 'largeTransfer', sender: 'victim', recipient: 'victim' },
  contain: [{ id: 'freeze-mule', control: { kind: 'freeze', target: 'muel' }, within: 3 }],
  containedChecks: [{ kind: 'frozen', actor: 'mule', expected: true }],
  restore: [],
  restoredChecks: [],
});
