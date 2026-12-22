import { readFileSync } from 'node:fs';
import { Keypair } from '@stellar/stellar-sdk';
import { describe, expect, it } from 'vitest';

interface PackageJson {
  readonly name: string;
  readonly version: string;
  readonly private: boolean;
  readonly type: string;
  readonly license: string;
  readonly engines: Readonly<Record<string, string>>;
  readonly scripts: Readonly<Record<string, string>>;
  readonly dependencies: Readonly<Record<string, string>>;
  readonly devDependencies: Readonly<Record<string, string>>;
}

function readRepoFile(relative: string): string {
  return readFileSync(new URL(`../${relative}`, import.meta.url), 'utf8');
}

describe('package scaffold', () => {
  const pkg = JSON.parse(readRepoFile('package.json')) as PackageJson;

  it('is a private ESM package with the pinned toolchain', () => {
    expect(pkg.name).toBe('issuer-fire-drill');
    expect(pkg.version).toBe('0.1.0');
    expect(pkg.private).toBe(true);
    expect(pkg.type).toBe('module');
    expect(pkg.license).toBe('MIT');
    expect(pkg.engines).toEqual({ node: '>=22.13.0' });
    expect(pkg.dependencies).toEqual({ '@stellar/stellar-sdk': '17.4.0' });
    expect(pkg.devDependencies).toEqual({
      '@types/node': '22.20.8',
      tsx: '4.23.16',
      typescript: '5.9.3',
      vitest: '5.1.2',
    });
  });

  it('declares the npm scripts', () => {
    expect(pkg.scripts).toEqual({
      'fire-drill': 'node --import tsx src/cli.ts',
      demo: 'node --import tsx src/cli.ts demo',
      'demo:sim': 'node --import tsx src/cli.ts demo --simulate',
      test: 'vitest run',
      report: 'node --import tsx src/cli.ts report',
      typecheck: 'tsc --noEmit',
    });
  });

  it('loads the pinned Stellar SDK', () => {
    expect(Keypair.random().publicKey().startsWith('G')).toBe(true);
  });

  it('ignores secrets, run output and local state', () => {
    const lines = readRepoFile('.gitignore').split(/\r?\n/);
    for (const entry of ['node_modules/', '.env.drill', '.drill/', 'reports/runs/', '*.log', '.helpers/']) {
      expect(lines).toContain(entry);
    }
  });

  it('is MIT licensed', () => {
    const license = readRepoFile('LICENSE');
    expect(license.startsWith('MIT License')).toBe(true);
    expect(license).toContain('Copyright (c) 2026 bitnormie01');
  });
});
