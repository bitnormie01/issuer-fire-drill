import { spawn } from 'node:child_process';

export interface ProcessResult {
  readonly code: number;
  readonly stdout: string;
  readonly stderr: string;
}

export interface RunProcessOptions {
  readonly cwd: string;
  readonly env: NodeJS.ProcessEnv;
  readonly log: (line: string) => void;
  readonly shell?: boolean;
}

const GIT_BASH = 'C:\\Program Files\\Git\\bin\\bash.exe';

// Spec D21: plain `bash` spawned from Node on Windows is WSL's bash.exe, a Linux without the Stellar CLI.
export function resolveBash(
  env: NodeJS.ProcessEnv,
  platform: NodeJS.Platform,
  exists: (p: string) => boolean,
): string {
  const configured = env.FIRE_DRILL_BASH;
  if (configured !== undefined && configured.length > 0) {
    return configured;
  }
  if (platform === 'win32') {
    if (exists(GIT_BASH)) {
      return GIT_BASH;
    }
    throw new Error('Git Bash not found: install Git for Windows or set FIRE_DRILL_BASH');
  }
  return 'bash';
}

// Node refuses to spawn a .cmd file without a shell, so callers pass shell: true with npx.cmd on Windows.
export function npxCommand(platform: NodeJS.Platform): string {
  return platform === 'win32' ? 'npx.cmd' : 'npx';
}

// Splits a stream into lines for the log; a trailing partial line is emitted on flush.
function lineSink(log: (line: string) => void): { push(chunk: string): void; flush(): void } {
  let pending = '';
  const emit = (line: string): void => {
    log(line.endsWith('\r') ? line.slice(0, -1) : line);
  };
  return {
    push(chunk: string): void {
      pending += chunk;
      let newline = pending.indexOf('\n');
      while (newline !== -1) {
        emit(pending.slice(0, newline));
        pending = pending.slice(newline + 1);
        newline = pending.indexOf('\n');
      }
    },
    flush(): void {
      if (pending.length > 0) {
        emit(pending);
        pending = '';
      }
    },
  };
}

// Resolves with the exit code once the child closes (a non-zero exit is a result, not an error); rejects only
// when the child cannot be started. Secrets travel in options.env, never in args.
export function runProcess(command: string, args: readonly string[], options: RunProcessOptions): Promise<ProcessResult> {
  return new Promise<ProcessResult>((resolve, reject) => {
    const child = spawn(command, [...args], {
      cwd: options.cwd,
      env: options.env,
      shell: options.shell ?? false,
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
    });
    let stdout = '';
    let stderr = '';
    const out = lineSink(options.log);
    const err = lineSink(options.log);
    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');
    child.stdout.on('data', (chunk: string) => {
      stdout += chunk;
      out.push(chunk);
    });
    child.stderr.on('data', (chunk: string) => {
      stderr += chunk;
      err.push(chunk);
    });
    child.once('error', reject);
    child.once('close', (code) => {
      out.flush();
      err.flush();
      resolve({ code: code ?? 1, stdout, stderr });
    });
  });
}
