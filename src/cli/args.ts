import { parseArgs } from 'node:util';

export type CliCommand =
  | { kind: 'help' }
  | { kind: 'list' }
  | {
      kind: 'run';
      target: string;
      simulate: boolean;
      deploymentPath: string;
      envPath: string;
      reportDir: string | null;
      pollMs: number | null;
    }
  | { kind: 'provision'; deploymentPath: string; envPath: string; workDir: string; force: boolean }
  | { kind: 'demo'; simulate: boolean; deploymentPath: string; envPath: string };

export class CliUsageError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'CliUsageError';
  }
}

const DEFAULT_DEPLOYMENT = 'drill.deployment.json';
const DEFAULT_ENV = '.env.drill';
const DEFAULT_WORK_DIR = '.drill';
// The demo's own git-ignored pair (spec §12): never the committed drill.deployment.json or .env.drill.
const DEMO_DEPLOYMENT = '.drill/demo.deployment.json';
const DEMO_ENV = '.drill/demo.env';
const POSITIVE_INTEGER = /^[1-9][0-9]*$/;

// node:util parseArgs throws a TypeError for unknown or malformed options; report it as a usage error.
function guarded<T>(parse: () => T): T {
  try {
    return parse();
  } catch (error) {
    throw new CliUsageError(error instanceof Error ? error.message : String(error));
  }
}

function noPositionals(command: string, positionals: readonly string[]): void {
  if (positionals.length > 0) {
    throw new CliUsageError(`${command} takes no positional arguments`);
  }
}

function pollMs(value: string | undefined): number | null {
  if (value === undefined) {
    return null;
  }
  if (!POSITIVE_INTEGER.test(value)) {
    throw new CliUsageError('--poll-ms must be a positive integer');
  }
  return Number(value);
}

export function parseCli(argv: readonly string[]): CliCommand {
  const [command, ...rest] = argv;
  if (command === undefined || command === 'help' || argv.includes('--help') || argv.includes('-h')) {
    return { kind: 'help' };
  }
  switch (command) {
    case 'list': {
      const { positionals } = guarded(() => parseArgs({ args: rest, options: {}, strict: true, allowPositionals: true }));
      noPositionals('list', positionals);
      return { kind: 'list' };
    }
    case 'run': {
      const { values, positionals } = guarded(() =>
        parseArgs({
          args: rest,
          options: {
            simulate: { type: 'boolean' },
            deployment: { type: 'string' },
            env: { type: 'string' },
            'report-dir': { type: 'string' },
            'poll-ms': { type: 'string' },
          },
          strict: true,
          allowPositionals: true,
        }),
      );
      const [target, ...extra] = positionals;
      if (target === undefined || extra.length > 0) {
        throw new CliUsageError('run takes exactly one playbook id or "all"');
      }
      return {
        kind: 'run',
        target,
        simulate: values.simulate ?? false,
        deploymentPath: values.deployment ?? DEFAULT_DEPLOYMENT,
        envPath: values.env ?? DEFAULT_ENV,
        reportDir: values['report-dir'] ?? null,
        pollMs: pollMs(values['poll-ms']),
      };
    }
    case 'provision': {
      const { values, positionals } = guarded(() =>
        parseArgs({
          args: rest,
          options: {
            deployment: { type: 'string' },
            env: { type: 'string' },
            'work-dir': { type: 'string' },
            force: { type: 'boolean' },
          },
          strict: true,
          allowPositionals: true,
        }),
      );
      noPositionals('provision', positionals);
      return {
        kind: 'provision',
        deploymentPath: values.deployment ?? DEFAULT_DEPLOYMENT,
        envPath: values.env ?? DEFAULT_ENV,
        workDir: values['work-dir'] ?? DEFAULT_WORK_DIR,
        force: values.force ?? false,
      };
    }
    case 'demo': {
      const { values, positionals } = guarded(() =>
        parseArgs({ args: rest, options: { simulate: { type: 'boolean' } }, strict: true, allowPositionals: true }),
      );
      noPositionals('demo', positionals);
      return { kind: 'demo', simulate: values.simulate ?? false, deploymentPath: DEMO_DEPLOYMENT, envPath: DEMO_ENV };
    }
    default:
      throw new CliUsageError(`unknown command "${command}"; expected list, run, provision or demo (see --help)`);
  }
}
