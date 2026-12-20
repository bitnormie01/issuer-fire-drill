import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const REPO_ROOT = fileURLToPath(new URL('../..', import.meta.url));
const SUITE = { timeout: 300_000 };

interface NodeRun {
  readonly code: number | null;
  readonly stdout: string;
  readonly stderr: string;
}

// Runs `node <args>` from the repository root and collects its output (async, so the vitest timeout applies).
function runNode(args: readonly string[]): Promise<NodeRun> {
  return new Promise<NodeRun>((resolve, reject) => {
    const child = spawn(process.execPath, [...args], {
      cwd: REPO_ROOT,
      env: { ...process.env },
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
    });
    let stdout = '';
    let stderr = '';
    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');
    child.stdout.on('data', (chunk: string) => {
      stdout += chunk;
    });
    child.stderr.on('data', (chunk: string) => {
      stderr += chunk;
    });
    child.once('error', reject);
    child.once('close', (code) => {
      resolve({ code, stdout, stderr });
    });
  });
}

describe('offline verification', () => {
  it('type-checks the whole repository with the pinned TypeScript', SUITE, async () => {
    const result = await runNode([path.join('node_modules', 'typescript', 'bin', 'tsc'), '--noEmit', '-p', 'tsconfig.json']);
    expect(result.code, `${result.stdout}${result.stderr}`).toBe(0);
  });

  it('runs the one-command offline demo: every playbook passes on the simulated chain', SUITE, async () => {
    const result = await runNode(['--import', 'tsx', 'src/cli.ts', 'demo', '--simulate']);
    expect(result.code, `${result.stdout}${result.stderr}`).toBe(0);
    expect(result.stdout).toContain('3/3 playbooks PASS');
  });
});
