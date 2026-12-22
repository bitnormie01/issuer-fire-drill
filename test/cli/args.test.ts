import { describe, expect, it } from 'vitest';
import { CliUsageError, parseCli } from '../../src/cli/args.js';

function usageError(argv: readonly string[]): CliUsageError {
  try {
    parseCli(argv);
  } catch (error) {
    expect(error).toBeInstanceOf(CliUsageError);
    if (error instanceof CliUsageError) {
      return error;
    }
  }
  throw new Error(`parseCli accepted ${JSON.stringify(argv)}`);
}

describe('parseCli', () => {
  it('shows help for no arguments, help or --help anywhere', () => {
    for (const argv of [[], ['help'], ['--help'], ['-h'], ['run', 'all', '--help']]) {
      expect(parseCli(argv)).toEqual({ kind: 'help' });
    }
  });

  it('parses list', () => {
    expect(parseCli(['list'])).toEqual({ kind: 'list' });
    expect(usageError(['list', 'extra']).message).toContain('list');
  });

  it('parses run with its testnet defaults', () => {
    expect(parseCli(['run', 'stolen-tokens'])).toEqual({
      kind: 'run',
      target: 'stolen-tokens',
      simulate: false,
      deploymentPath: 'drill.deployment.json',
      envPath: '.env.drill',
      reportDir: null,
      pollMs: null,
      alertAbove: null,
    });
  });

  it('parses every run flag', () => {
    expect(
      parseCli([
        'run',
        'all',
        '--simulate',
        '--deployment',
        'team.deployment.json',
        '--env',
        '.env.team',
        '--report-dir',
        'reports/evidence',
        '--poll-ms',
        '250',
      ]),
    ).toEqual({
      kind: 'run',
      target: 'all',
      simulate: true,
      deploymentPath: 'team.deployment.json',
      envPath: '.env.team',
      reportDir: 'reports/evidence',
      pollMs: 250,
      alertAbove: null,
    });
  });

  it('needs exactly one run target', () => {
    expect(usageError(['run']).message).toContain('playbook id or "all"');
    expect(usageError(['run', 'lost-key', 'emergency-halt']).message).toContain('playbook id or "all"');
  });

  it('accepts only a positive integer --poll-ms', () => {
    for (const value of ['0', 'abc', '1.5', '-3', '']) {
      expect(usageError(['run', 'all', `--poll-ms=${value}`]).message).toBe('--poll-ms must be a positive integer');
    }
  });

  it('rejects unknown flags', () => {
    expect(usageError(['run', 'all', '--mainnet']).message).toContain('--mainnet');
    expect(usageError(['demo', '--deployment', 'x.json']).message).toContain('--deployment');
  });

  it('parses provision with defaults and flags', () => {
    expect(parseCli(['provision'])).toEqual({
      kind: 'provision',
      deploymentPath: 'drill.deployment.json',
      envPath: '.env.drill',
      workDir: '.drill',
      force: false,
    });
    expect(
      parseCli(['provision', '--deployment', 'd.json', '--env', '.env.d', '--work-dir', 'work', '--force']),
    ).toEqual({ kind: 'provision', deploymentPath: 'd.json', envPath: '.env.d', workDir: 'work', force: true });
    expect(usageError(['provision', 'now']).message).toContain('provision');
  });

  it('parses demo with its own git-ignored deployment and env pair', () => {
    expect(parseCli(['demo'])).toEqual({
      kind: 'demo',
      simulate: false,
      deploymentPath: '.drill/demo.deployment.json',
      envPath: '.drill/demo.env',
    });
    expect(parseCli(['demo', '--simulate'])).toEqual({
      kind: 'demo',
      simulate: true,
      deploymentPath: '.drill/demo.deployment.json',
      envPath: '.drill/demo.env',
    });
  });

  it('rejects an unknown command', () => {
    const error = usageError(['deploy']);
    expect(error.name).toBe('CliUsageError');
    expect(error.message).toBe('unknown command "deploy"; expected list, run, report, provision, attach or demo (see --help)');
  });
});
