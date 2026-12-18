import { mkdtempSync, realpathSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { npxCommand, resolveBash, runProcess, type RunProcessOptions } from '../../src/provision/process.js';

const GIT_BASH = 'C:\\Program Files\\Git\\bin\\bash.exe';

describe('resolveBash', () => {
  const never = (): boolean => false;
  const always = (): boolean => true;

  it('prefers FIRE_DRILL_BASH on every platform', () => {
    expect(resolveBash({ FIRE_DRILL_BASH: '/opt/bash' }, 'linux', never)).toBe('/opt/bash');
    expect(resolveBash({ FIRE_DRILL_BASH: 'D:\\tools\\bash.exe' }, 'win32', always)).toBe('D:\\tools\\bash.exe');
  });

  it('uses Git Bash on Windows, never the WSL bash on PATH', () => {
    const seen: string[] = [];
    const exists = (candidate: string): boolean => {
      seen.push(candidate);
      return true;
    };
    expect(resolveBash({}, 'win32', exists)).toBe(GIT_BASH);
    expect(seen).toEqual([GIT_BASH]);
  });

  it('fails with a fix hint when Git Bash is missing on Windows', () => {
    expect(() => resolveBash({ FIRE_DRILL_BASH: '' }, 'win32', never)).toThrow(
      'Git Bash not found: install Git for Windows or set FIRE_DRILL_BASH',
    );
  });

  it('uses bash from PATH elsewhere', () => {
    expect(resolveBash({}, 'linux', never)).toBe('bash');
    expect(resolveBash({}, 'darwin', never)).toBe('bash');
  });
});

describe('npxCommand', () => {
  it('needs the .cmd shim on Windows', () => {
    expect(npxCommand('win32')).toBe('npx.cmd');
    expect(npxCommand('linux')).toBe('npx');
    expect(npxCommand('darwin')).toBe('npx');
  });
});

describe('runProcess', () => {
  let dir: string;
  let lines: string[];
  let options: RunProcessOptions;

  beforeEach(() => {
    dir = mkdtempSync(path.join(os.tmpdir(), 'fire-drill-'));
    lines = [];
    options = { cwd: dir, env: { ...process.env }, log: (line) => lines.push(line) };
  });

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  const node = (script: string, extra: Partial<RunProcessOptions> = {}) =>
    runProcess(process.execPath, ['-e', script], { ...options, ...extra });

  it('collects stdout, stderr and the exit code, logging every line', async () => {
    const result = await node("process.stdout.write('one\\ntwo\\n'); process.stderr.write('warn\\n'); process.exitCode = 3;");
    expect(result).toEqual({ code: 3, stdout: 'one\ntwo\n', stderr: 'warn\n' });
    expect([...lines].sort()).toEqual(['one', 'two', 'warn']);
  });

  it('logs a final line without a newline and strips CRLF', async () => {
    const result = await node("process.stdout.write('a\\r\\nb\\r\\ntail');");
    expect(result.code).toBe(0);
    expect(lines).toEqual(['a', 'b', 'tail']);
  });

  it('resolves, never rejects, on a non-zero exit', async () => {
    const result = await node('process.exit(7)');
    expect(result.code).toBe(7);
  });

  it('passes values through the child env, not the arguments', async () => {
    const result = await node('console.log(process.env.FIRE_DRILL_PROCESS_TEST)', {
      env: { ...process.env, FIRE_DRILL_PROCESS_TEST: 'from-env' },
    });
    expect(result.stdout).toBe('from-env\n');
  });

  it('runs in the given working directory', async () => {
    const result = await node('console.log(process.cwd())');
    expect(realpathSync(result.stdout.trim())).toBe(realpathSync(dir));
  });

  it('runs through the shell when asked', async () => {
    const result = await runProcess('node', ['-p', '6*7'], { ...options, shell: true });
    expect(result.code).toBe(0);
    expect(result.stdout.trim()).toBe('42');
  });

  it('rejects when the command cannot be started', async () => {
    await expect(runProcess('fire-drill-no-such-command', [], options)).rejects.toThrow('ENOENT');
  });
});
