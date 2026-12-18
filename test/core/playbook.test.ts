import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import {
  CONTROL_ROLE,
  PlaybookError,
  TOKEN_DECIMALS,
  definePlaybook,
  formatUnits,
  units,
  type PlaybookInput,
} from '../../src/core/playbook.js';

const base: PlaybookInput<string> = {
  id: 'unit-drill',
  title: 'Unit drill',
  narrative: 'A holder loses tokens to a mule; the issuer freezes the mule and claws the tokens back.',
  actors: [
    { name: 'victim', label: 'Victim', onboard: true },
    { name: 'attacker', label: 'Attacker', onboard: false },
    { name: 'mule', label: 'Mule', onboard: true },
  ],
  setup: [
    { kind: 'mint', to: 'victim', amount: units(1000) },
    { kind: 'approve', owner: 'victim', spender: 'attacker', amount: units(1000), liveForLedgers: 500 },
  ],
  incident: { kind: 'transferFrom', spender: 'attacker', from: 'victim', to: 'mule', amount: units(600) },
  trigger: { kind: 'transferOut', from: 'victim', minAmount: units(500) },
  contain: [
    { id: 'freeze-mule', control: { kind: 'freeze', target: 'mule' }, within: 3 },
    { id: 'claw-back', control: { kind: 'forcedTransfer', from: 'mule', to: 'victim', amount: units(600) }, within: 3 },
    {
      id: 'lock-returned',
      control: { kind: 'freezePartial', target: 'victim', amount: 'freeBalance' },
      within: 5,
      after: ['claw-back'],
    },
  ],
  containedChecks: [
    { kind: 'frozen', actor: 'mule', expected: true },
    { kind: 'balance', actor: 'mule', expected: 0n },
    { kind: 'transferRejected', from: 'mule', to: 'victim', amount: units(1), error: 'AddressFrozen' },
  ],
  restore: [{ id: 'unfreeze-mule', control: { kind: 'unfreeze', target: 'mule' }, within: 3 }],
  restoredChecks: [{ kind: 'frozen', actor: 'mule', expected: false }],
};

function expectProblem(input: PlaybookInput<string>, problem: string): void {
  expect(() => definePlaybook(input)).toThrow(PlaybookError);
  expect(() => definePlaybook(input)).toThrow(`playbook "${input.id}": ${problem}`);
}

describe('units and formatUnits', () => {
  it('uses 7 decimals', () => {
    expect(TOKEN_DECIMALS).toBe(7);
    expect(units(1000)).toBe(10000000000n);
    expect(units(1)).toBe(10000000n);
  });

  it('formats amounts with 7 decimal places', () => {
    expect(formatUnits(10000000000n)).toBe('1000.0000000');
    expect(formatUnits(-5n)).toBe('-0.0000005');
    expect(formatUnits(0n)).toBe('0.0000000');
    expect(formatUnits(units(600) + 1n)).toBe('600.0000001');
  });
});

describe('CONTROL_ROLE', () => {
  it('maps every control to the Wizard role that signs it', () => {
    expect(CONTROL_ROLE).toEqual({
      freeze: 'freezer',
      unfreeze: 'freezer',
      freezePartial: 'partialFreezer',
      forcedTransfer: 'forcedTransfer',
      recoverIdentity: 'manager',
      recoverBalance: 'recovery',
      pause: 'pauser',
      unpause: 'pauser',
    });
  });
});

describe('definePlaybook', () => {
  it('returns a valid playbook unchanged', () => {
    const playbook = definePlaybook(base);
    expect(playbook).toBe(base);
  });

  it('rejects a non-kebab-case id', () => {
    expectProblem({ ...base, id: 'Unit_Drill' }, 'id must be kebab-case (^[a-z][a-z0-9-]*$)');
  });

  it('rejects duplicate actor names', () => {
    expectProblem(
      { ...base, actors: [...base.actors, { name: 'mule', label: 'Mule again', onboard: true }] },
      'duplicate actor "mule"',
    );
  });

  it('rejects undeclared actors everywhere they can be referenced', () => {
    expectProblem(
      { ...base, setup: [{ kind: 'mint', to: 'victm', amount: units(1) }] },
      'setup[0] references undeclared actor "victm"',
    );
    expectProblem(
      { ...base, incident: { kind: 'transfer', from: 'victim', to: 'ghost', amount: units(1) } },
      'incident references undeclared actor "ghost"',
    );
    expectProblem(
      { ...base, trigger: { kind: 'transferOut', from: 'ghost', minAmount: units(1) } },
      'trigger references undeclared actor "ghost"',
    );
    expectProblem(
      { ...base, contain: [{ id: 'freeze-ghost', control: { kind: 'freeze', target: 'ghost' }, within: 3 }] },
      'step "freeze-ghost" references undeclared actor "ghost"',
    );
    expectProblem(
      { ...base, containedChecks: [{ kind: 'balance', actor: 'ghost', expected: 0n }] },
      'containedChecks[0] references undeclared actor "ghost"',
    );
    expectProblem(
      {
        ...base,
        restoredChecks: [
          { kind: 'transferFromRejected', spender: 'ghost', from: 'victim', to: 'mule', amount: units(1), error: 'InsufficientFreeTokens' },
        ],
      },
      'restoredChecks[0] references undeclared actor "ghost"',
    );
  });

  it('rejects duplicate step ids across contain and restore', () => {
    expectProblem(
      { ...base, restore: [{ id: 'freeze-mule', control: { kind: 'unfreeze', target: 'mule' }, within: 3 }] },
      'duplicate step id "freeze-mule"',
    );
  });

  it('rejects an after id that does not exist in the same phase', () => {
    expectProblem(
      {
        ...base,
        restore: [{ id: 'unfreeze-mule', control: { kind: 'unfreeze', target: 'mule' }, within: 3, after: ['nope'] }],
      },
      'step "unfreeze-mule" depends on unknown step "nope" in restore',
    );
    expectProblem(
      {
        ...base,
        restore: [{ id: 'unfreeze-mule', control: { kind: 'unfreeze', target: 'mule' }, within: 3, after: ['freeze-mule'] }],
      },
      'step "unfreeze-mule" depends on unknown step "freeze-mule" in restore',
    );
  });

  it('rejects an after id that refers to a later step', () => {
    expectProblem(
      {
        ...base,
        contain: [
          { id: 'freeze-mule', control: { kind: 'freeze', target: 'mule' }, within: 3, after: ['claw-back'] },
          { id: 'claw-back', control: { kind: 'forcedTransfer', from: 'mule', to: 'victim', amount: units(600) }, within: 3 },
        ],
      },
      'step "freeze-mule" depends on later step "claw-back"',
    );
  });

  it('rejects within below 1', () => {
    expectProblem(
      { ...base, contain: [{ id: 'freeze-mule', control: { kind: 'freeze', target: 'mule' }, within: 0 }] },
      'step "freeze-mule" within must be an integer >= 1',
    );
  });

  it('rejects zero or negative amounts', () => {
    expectProblem(
      { ...base, setup: [{ kind: 'mint', to: 'victim', amount: 0n }] },
      'setup[0] amount must be > 0',
    );
    expectProblem(
      { ...base, incident: { kind: 'transfer', from: 'victim', to: 'mule', amount: -1n } },
      'incident amount must be > 0',
    );
    expectProblem(
      { ...base, trigger: { kind: 'transferOut', from: 'victim', minAmount: 0n } },
      'trigger amount must be > 0',
    );
    expectProblem(
      {
        ...base,
        contain: [{ id: 'lock', control: { kind: 'freezePartial', target: 'victim', amount: 0n }, within: 3 }],
      },
      'step "lock" amount must be > 0',
    );
    expectProblem(
      { ...base, containedChecks: [{ kind: 'transferAllowed', from: 'victim', to: 'mule', amount: 0n }] },
      'containedChecks[0] amount must be > 0',
    );
  });

  it('rejects an empty contain phase', () => {
    expectProblem({ ...base, contain: [] }, 'contain must have at least one step');
  });

  it('rejects liveForLedgers below 1', () => {
    expectProblem(
      {
        ...base,
        setup: [{ kind: 'approve', owner: 'victim', spender: 'attacker', amount: units(1), liveForLedgers: 0 }],
      },
      'setup[0] liveForLedgers must be an integer >= 1',
    );
  });
});

describe('compile-time actor checking', () => {
  function diagnosticsFor(fixture: string): readonly ts.Diagnostic[] {
    const file = fileURLToPath(new URL(`../fixtures/${fixture}`, import.meta.url));
    const program = ts.createProgram([file], {
      strict: true,
      module: ts.ModuleKind.NodeNext,
      moduleResolution: ts.ModuleResolutionKind.NodeNext,
      target: ts.ScriptTarget.ES2022,
      noEmit: true,
      skipLibCheck: true,
      types: [],
    });
    return ts.getPreEmitDiagnostics(program);
  }

  it('reports a misspelled actor as exactly one TS2322 error in the fixture', () => {
    const diagnostics = diagnosticsFor('misspelled-actor.ts');
    expect(diagnostics.map((d) => ts.flattenDiagnosticMessageText(d.messageText, '\n'))).toHaveLength(1);
    const [only] = diagnostics;
    expect(only?.code).toBe(2322);
    expect(only?.file?.fileName.endsWith('test/fixtures/misspelled-actor.ts')).toBe(true);
  });

  it('accepts the correctly spelled fixture', () => {
    const diagnostics = diagnosticsFor('valid-playbook.ts');
    expect(diagnostics.map((d) => ts.flattenDiagnosticMessageText(d.messageText, '\n'))).toEqual([]);
  });
});
