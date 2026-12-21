import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const root = fileURLToPath(new URL('../', import.meta.url));
const build = new URL('./build/presentation/', import.meta.url);
const ids = ['stolen-tokens', 'lost-key', 'emergency-halt'];
// Do not inherit application or shell secrets. Only allow the offline demo entry point.
const env = { PATH: process.env.PATH, HOME: process.env.HOME, LANG: 'C.UTF-8',
  FORCE_COLOR: '0', npm_config_offline: 'true' };
const run = spawnSync('npm', ['run', 'demo:sim'], { cwd: root, env, encoding: 'utf8', timeout: 120_000 });
assert.equal(run.status, 0, 'offline demo exited nonzero; stdout is not exported');
const rows = run.stdout.trim().split(/\r?\n/);
assert.equal(rows.at(-1), '3/3 playbooks PASS', 'unexpected verdict');
const observed = rows.filter(line => /^PASS (stolen-tokens|lost-key|emergency-halt) \(contain \d+ ledgers \/ \d+(?:\.\d+)? s\)$/.test(line));
assert.deepEqual(observed.map(line => line.split(' ')[1]), ids, 'expected one genuine result line per playbook');
mkdirSync(build, { recursive: true });
writeFileSync(new URL('offline.json', build), JSON.stringify([...observed, rows.at(-1)], null, 2) + '\n');
console.log('Offline command exit 0 and genuine allowlisted 3/3 PASS; ancillary stdout and stderr not retained.');
