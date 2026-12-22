import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { StrKey } from '@stellar/stellar-sdk';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { parseDeployment } from '../../src/config/deployment.js';
import type { ChainPort } from '../../src/core/chain-port.js';
import { addressVal, bytesVal, u32Val } from '../../src/core/scval.js';
import { ROLE_NAMES, TESTNET_RPC_URL } from '../../src/core/types.js';
import { claimSigningPublicKeyHex } from '../../src/identity/claims.js';
import { generateProvisionKeys, renderEnvFile, type ProvisionKeys } from '../../src/provision/keys.js';
import type { ProcessResult, RunProcessOptions } from '../../src/provision/process.js';
import { provision, type ProvisionDeps, type ProvisionOptions } from '../../src/provision/provision.js';
import { RwaModel } from '../../src/sim/rwa-model.js';
import { SimChain } from '../../src/sim/sim-chain.js';

const NOW = new Date('2026-12-18T12:00:00.000Z');
const GIT_BASH = 'C:\\Program Files\\Git\\bin\\bash.exe';
const IDENTITY_BLOB = Buffer.from('fake rwa_identity_example.wasm');
const CLAIM_ISSUER_BLOB = Buffer.from('fake rwa_claim_issuer_example.wasm');

interface Call {
  readonly command: string;
  readonly args: readonly string[];
  readonly cwd: string;
  readonly env: NodeJS.ProcessEnv;
  readonly shell: boolean | undefined;
}

interface Ids {
  readonly token: string;
  readonly irs: string;
  readonly cti: string;
  readonly verifier: string;
  readonly compliance: string;
}

function sha256Hex(bytes: Uint8Array): string {
  return createHash('sha256').update(bytes).digest('hex');
}

function contractId(name: string): string {
  return StrKey.encodeContract(createHash('sha256').update(`fake-${name}`).digest());
}

const IDS: Ids = {
  token: contractId('token'),
  irs: contractId('irs'),
  cti: contractId('cti'),
  verifier: contractId('verifier'),
  compliance: contractId('compliance'),
};

let dir: string;
let keys: ProvisionKeys;
let chain: SimChain;
let calls: Call[];
let logs: string[];
let funded: { address: string; envFileExisted: boolean }[];
let toppedUp: string[];

function secrets(): string[] {
  return [...ROLE_NAMES.map((role) => keys.roles[role].secret()), keys.claimSigningSecretHex];
}

// The manifest the real deploy.sh writes into the project directory; S… signers are redacted by the script.
function manifest(admin: string, manager: string): string {
  return JSON.stringify({
    network: 'Stellar Testnet',
    tokenName: 'Fire Drill Test Token',
    tokenSymbol: 'FDT',
    admin,
    manager,
    deploySigner: '<redacted secret>',
    adminSigner: '<redacted secret>',
    managerSigner: '<redacted secret>',
    deployedAt: '2026-12-18T12:00:00Z',
    contracts: {
      CTI_ADDRESS: IDS.cti,
      IRS_ADDRESS: IDS.irs,
      IDENTITY_VERIFIER_ADDRESS: IDS.verifier,
      COMPLIANCE_ADDRESS: IDS.compliance,
      RWA_TOKEN_ADDRESS: IDS.token,
    },
  });
}

const ok = (stdout: string): ProcessResult => ({ code: 0, stdout, stderr: '' });

// Records every command. generate creates the project dir; deploy mirrors deploy.sh: the manager adds claim
// topic 1 on the CTI, the fake emits a synthetic secret, and it writes deployment-manifest.json.
function fakeRunProcess(deploy: (options: RunProcessOptions) => Promise<ProcessResult>) {
  return async (command: string, args: readonly string[], options: RunProcessOptions): Promise<ProcessResult> => {
    calls.push({ command, args: [...args], cwd: options.cwd, env: options.env, shell: options.shell });
    if (command.endsWith('whoami.exe')) return ok('"fixture","S-1-5-21-1234"');
    if (command.endsWith('icacls.exe')) return ok('');
    if (args.includes('generate')) {
      mkdirSync(path.resolve(options.cwd, args[args.indexOf('-o') + 1] ?? ''), { recursive: true });
      options.log('Generated project files');
      return ok('Generated project files\n');
    }
    if (args[0] === 'scripts/build.sh') {
      options.log('Build complete.');
      return ok('Build complete.\n');
    }
    if (args[0] === 'scripts/deploy.sh') {
      return deploy(options);
    }
    throw new Error(`unexpected command ${command} ${args.join(' ')}`);
  };
}

async function realDeploy(options: RunProcessOptions): Promise<ProcessResult> {
  const manager = keys.roles.manager;
  await chain.invoke(manager, {
    contractId: IDS.cti,
    method: 'add_claim_topic',
    args: [u32Val(1), addressVal(manager.publicKey())],
  });
  const home = options.env.STELLAR_CONFIG_HOME;
  if (!home) throw new Error('missing scoped Stellar config');
  expect(readdirSync(home)).toEqual(['identity']);
  expect(readdirSync(path.join(home, 'identity')).sort()).toEqual(['fire-drill-admin.toml', 'fire-drill-manager.toml']);
  for (const role of ['admin', 'manager'] as const) {
    const file = path.join(home, 'identity', `fire-drill-${role}.toml`);
    // Compare without printing either side of a key comparison on assertion failure.
    expect(readFileSync(file, 'utf8') === `secret_key = "${keys.roles[role].secret()}"\n`).toBe(true);
    if (process.platform !== 'win32') expect(statSync(file).mode & 0o777).toBe(0o600);
  }
  if (process.platform !== 'win32') {
    expect(statSync(home).mode & 0o777).toBe(0o700);
    expect(statSync(path.join(home, 'identity')).mode & 0o777).toBe(0o700);
  }
  options.log(`  Deploy Signer:  ${keys.roles.admin.secret()}`);
  options.log(`  Unexpected fixture claim seed: ${keys.claimSigningSecretHex}`);
  writeFileSync(
    path.join(options.cwd, 'deployment-manifest.json'),
    manifest(keys.roles.admin.publicKey(), manager.publicKey()),
    'utf8',
  );
  return ok('  ✓ Wrote deployment-manifest.json\n');
}

// Delegates to the SimChain and records whether the env file existed when each account was funded.
function watchedChain(envFile: string): ChainPort {
  return {
    mode: chain.mode,
    latestLedger: () => chain.latestLedger(),
    fund: (address) => {
      funded.push({ address, envFileExisted: existsSync(envFile) });
      return chain.fund(address);
    },
    invoke: (signer, spec) => chain.invoke(signer, spec),
    simulate: (source, spec) => chain.simulate(source, spec),
    getEvents: (query) => chain.getEvents(query),
    uploadWasm: (signer, wasm) => chain.uploadWasm(signer, wasm),
    deployContract: (signer, wasmHashHex, args) => chain.deployContract(signer, wasmHashHex, args),
  };
}

function options(overrides: Partial<ProvisionOptions> = {}): ProvisionOptions {
  return {
    repoRoot: dir,
    workDir: '.drill',
    deploymentPath: 'drill.deployment.json',
    envPath: '.env.drill',
    force: false,
    rpcUrl: TESTNET_RPC_URL,
    ...overrides,
  };
}

function deps(overrides: Partial<ProvisionDeps> = {}): ProvisionDeps {
  return {
    chain: watchedChain(path.join(dir, '.env.drill')),
    runProcess: fakeRunProcess(realDeploy),
    readFile: (p) => {
      if (p.endsWith('rwa_claim_issuer_example.wasm')) {
        return CLAIM_ISSUER_BLOB;
      }
      if (p.endsWith('rwa_identity_example.wasm')) {
        return IDENTITY_BLOB;
      }
      throw new Error(`unexpected read of ${p}`);
    },
    readText: (p) => readFileSync(p, 'utf8'),
    writeText: (p, s) => writeFileSync(p, s, 'utf8'),
    exists: existsSync,
    topUp: async (address) => {
      toppedUp.push(address);
    },
    env: { PATH: process.env.PATH ?? '', SystemRoot: 'C:\\Windows', SOURCE_ACCOUNT: keys.roles.admin.secret(),
      FIRE_DRILL_MANAGER_SECRET: keys.roles.manager.secret(), FIRE_DRILL_CLAIM_SIGNING_SECRET_HEX: keys.claimSigningSecretHex,
      STELLAR_CONFIG_HOME: path.join(dir, 'unrelated') },
    platform: 'linux',
    now: () => NOW,
    log: (line) => logs.push(line),
    keys,
    ...overrides,
  };
}

beforeEach(() => {
  dir = mkdtempSync(path.join(os.tmpdir(), 'fire-drill-'));
  mkdirSync(path.join(dir, 'wizard'));
  copyFileSync(
    new URL('../../wizard/drill-token.template.json', import.meta.url),
    path.join(dir, 'wizard', 'drill-token.template.json'),
  );
  keys = generateProvisionKeys();
  const address = (role: (typeof ROLE_NAMES)[number]): string => keys.roles[role].publicKey();
  const model = new RwaModel({
    tokenId: IDS.token,
    irsId: IDS.irs,
    ctiId: IDS.cti,
    identityVerifierId: IDS.verifier,
    complianceId: IDS.compliance,
    admin: address('admin'),
    manager: address('manager'),
    tokenRoles: {
      minter: address('minter'),
      freezer: address('freezer'),
      partialFreezer: address('partialFreezer'),
      forcedTransfer: address('forcedTransfer'),
      recovery: address('recovery'),
      pauser: address('pauser'),
    },
  });
  model.registerWasm(sha256Hex(IDENTITY_BLOB), 'identity');
  model.registerWasm(sha256Hex(CLAIM_ISSUER_BLOB), 'claimIssuer');
  chain = new SimChain(model, { ledgerMs: 20 });
  calls = [];
  logs = [];
  funded = [];
  toppedUp = [];
});

afterEach(() => {
  chain.close();
  rmSync(dir, { recursive: true, force: true });
});

describe('provision', () => {
  it('generates and builds with fixed argv, then deploys using isolated aliases only', async () => {
    await provision(options(), deps());
    expect(toppedUp).toEqual([keys.roles.admin.publicKey()]);
    const projectDir = path.join(dir, '.drill', 'wizard');
    expect(calls.map((call) => [call.command, ...call.args])).toEqual([
      [
        'npx',
        '--yes',
        '@openzeppelin/rwa-wizard-cli@0.2.0',
        'generate',
        '-c',
        'wizard-config.json',
        '-o',
        'wizard',
        '--include-identity-support',
      ],
      ['bash', 'scripts/build.sh'],
      ['bash', 'scripts/deploy.sh'],
    ]);
    expect(calls.map((call) => call.cwd)).toEqual([path.join(dir, '.drill'), projectDir, projectDir]);
    expect(calls.map((call) => call.shell ?? false)).toEqual([false, false, false]);
    const deployEnv = calls[2]?.env ?? {};
    expect(deployEnv.SOURCE_ACCOUNT).toBe('fire-drill-admin');
    expect(deployEnv.ADMIN_SOURCE_ACCOUNT).toBe('fire-drill-admin');
    expect(deployEnv.MANAGER_SOURCE_ACCOUNT).toBe('fire-drill-manager');
    expect(existsSync(deployEnv.STELLAR_CONFIG_HOME ?? '')).toBe(false);
    for (const call of calls) {
      expect(secrets().some((secret) => JSON.stringify([call.command, call.args, call.env]).includes(secret))).toBe(false);
    }
    for (const call of calls.slice(0, 2)) {
      expect(call.env.STELLAR_CONFIG_HOME).toBeUndefined();
      expect(call.env.SOURCE_ACCOUNT).toBeUndefined();
    }
  });

  it('writes a testnet deployment file and the env file', async () => {
    const deployment = await provision(options(), deps());
    const text = readFileSync(path.join(dir, 'drill.deployment.json'), 'utf8');
    expect(parseDeployment(JSON.parse(text))).toEqual(deployment);
    expect(deployment.network).toBe('testnet');
    expect(deployment.rpcUrl).toBe(TESTNET_RPC_URL);
    expect(deployment.contracts).toMatchObject({
      token: IDS.token,
      identityRegistryStorage: IDS.irs,
      identityVerifier: IDS.verifier,
      claimTopicsAndIssuers: IDS.cti,
      compliance: IDS.compliance,
    });
    expect(StrKey.isValidContract(deployment.contracts.claimIssuer)).toBe(true);
    expect(deployment.roles.freezer).toEqual({
      address: keys.roles.freezer.publicKey(),
      secretEnv: 'FIRE_DRILL_FREEZER_SECRET',
    });
    expect(deployment.onboarding).toEqual({
      kind: 'wizard-dev-claims',
      claimTopics: [1],
      claimSigningSecretEnv: 'FIRE_DRILL_CLAIM_SIGNING_SECRET_HEX',
      identityWasmHash: sha256Hex(IDENTITY_BLOB),
      countryCode: 756,
    });
    expect(deployment.source).toEqual({ kind: 'provisioned', wizardCliVersion: '0.2.0', createdAt: NOW.toISOString() });
    expect(readFileSync(path.join(dir, '.env.drill'), 'utf8')).toBe(renderEnvFile(keys));
    for (const secret of secrets()) {
      expect(text).not.toContain(secret);
    }
    const config = readFileSync(path.join(dir, '.drill', 'wizard-config.json'), 'utf8');
    expect(config).toContain(`"ownerAddress": "${keys.roles.admin.publicKey()}"`);
  });

  it('sets up the claim issuer on chain: trusted by the CTI with the claim-signing key allowed', async () => {
    const deployment = await provision(options(), deps());
    const allowAgain = await chain.simulate(keys.roles.admin.publicKey(), {
      contractId: deployment.contracts.claimIssuer,
      method: 'allow_key',
      args: [
        bytesVal(Buffer.from(claimSigningPublicKeyHex(keys.claimSigningSecretHex), 'hex')),
        addressVal(IDS.cti),
        u32Val(1),
      ],
    });
    expect(allowAgain).toMatchObject({ ok: false, errorCode: 352 });
  });

  it('writes the env file before funding any account', async () => {
    await provision(options(), deps());
    expect(funded.map((entry) => entry.address).sort()).toEqual(
      ROLE_NAMES.map((role) => keys.roles[role].publicKey()).sort(),
    );
    expect(funded.every((entry) => entry.envFileExisted)).toBe(true);
  });

  it('never logs a secret, even one a child process prints', async () => {
    await provision(options(), deps());
    const output = logs.join('\n');
    for (const secret of secrets()) {
      expect(output).not.toContain(secret);
    }
    expect(output).toContain('Deploy Signer:  <redacted secret>');
    expect(output).toContain(`https://stellar.expert/explorer/testnet/contract/${IDS.token}`);
  });

  it('refuses to replace an existing env or deployment file without --force, before any side effect', async () => {
    writeFileSync(path.join(dir, '.env.drill'), 'KEEP=me\n', 'utf8');
    await expect(provision(options(), deps())).rejects.toThrow('--force');
    rmSync(path.join(dir, '.env.drill'));
    writeFileSync(path.join(dir, 'drill.deployment.json'), '{}\n', 'utf8');
    await expect(provision(options(), deps())).rejects.toThrow('--force');
    expect(calls).toEqual([]);
    expect(funded).toEqual([]);
    expect(existsSync(path.join(dir, '.env.drill'))).toBe(false);
  });

  it('replaces both files with --force', async () => {
    writeFileSync(path.join(dir, '.env.drill'), 'OLD=1\n', 'utf8');
    writeFileSync(path.join(dir, 'drill.deployment.json'), '{}\n', 'utf8');
    await provision(options({ force: true }), deps());
    expect(readFileSync(path.join(dir, '.env.drill'), 'utf8')).toBe(renderEnvFile(keys));
  });

  it('names the failing step and its last 20 output lines, secrets redacted', async () => {
    const failingDeploy = async (_run: RunProcessOptions): Promise<ProcessResult> => ({
      code: 1,
      stdout: Array.from({ length: 25 }, (_unused, index) => `line ${index + 1}`).join('\n'),
      stderr: `error: signer ${keys.roles.manager.secret()} mismatch\n`,
    });
    const failure = provision(options(), deps({ runProcess: fakeRunProcess(failingDeploy) }));
    await expect(failure).rejects.toThrow('deploy.sh failed with exit code 1');
    const message = await failure.catch((error: unknown) => (error instanceof Error ? error.message : ''));
    const scoped = calls.at(-1)?.env.STELLAR_CONFIG_HOME;
    expect(scoped).toBeTruthy();
    expect(existsSync(scoped ?? '')).toBe(false);
    expect(message).toContain('line 25');
    expect(message).toContain('line 7');
    expect(message).not.toContain('line 6\n');
    expect(message).toContain('error: signer <redacted secret> mismatch');
    for (const secret of secrets()) {
      expect(message).not.toContain(secret);
    }
    expect(existsSync(path.join(dir, 'drill.deployment.json'))).toBe(false);
  });

  it('refuses a manifest whose admin is not the generated admin', async () => {
    const strangerDeploy = async (run: RunProcessOptions): Promise<ProcessResult> => {
      writeFileSync(
        path.join(run.cwd, 'deployment-manifest.json'),
        manifest(keys.roles.pauser.publicKey(), keys.roles.manager.publicKey()),
        'utf8',
      );
      return ok('');
    };
    await expect(provision(options(), deps({ runProcess: fakeRunProcess(strangerDeploy) }))).rejects.toThrow(
      'admin and manager must equal the generated admin and manager keys',
    );
  });

  it('uses Node + bundled npx-cli.js, Windows ACL commands and Git Bash without a shell', async () => {
    const npx = path.join(path.dirname(process.execPath), 'node_modules/npm/bin/npx-cli.js');
    const exists = (p: string): boolean => p === npx || p === GIT_BASH || existsSync(p);
    const workDir = 'drill work & QA';
    await provision(options({ workDir }), deps({ platform: 'win32', exists }));
    const [who, acl, generate, build, deploy] = calls;
    expect(who?.command.endsWith('whoami.exe')).toBe(true);
    expect(acl?.command.endsWith('icacls.exe')).toBe(true);
    expect(acl?.args).toEqual([who?.cwd, '/inheritancelevel:r', '/grant:r', '*S-1-5-21-1234:(OI)(CI)F']);
    expect(generate?.command).toBe(process.execPath);
    expect(generate?.args[0]).toBe(npx);
    expect(generate?.cwd).toBe(path.join(dir, workDir));
    expect(generate?.args.join(' ')).not.toContain(workDir);
    expect([build?.command, deploy?.command]).toEqual([GIT_BASH, GIT_BASH]);
    expect(calls.every((c) => !c.shell)).toBe(true);
  });

  it('rejects path escape, links and overlap before creating outputs, launching tools or funding', async () => {
    const bad = [{ workDir: '../outside' }, { workDir: '.git' }, { envPath: '.drill/wizard-config.json' },
      { envPath: 'same', deploymentPath: 'same' }];
    if (process.platform !== 'win32') {
      symlinkSync(dir, path.join(dir, 'linked'), 'dir');
      bad.push({ workDir: 'linked/work' });
    }
    for (const input of bad) await expect(provision(options(input), deps())).rejects.toThrow('invalid provision path');
    expect(calls).toHaveLength(0);
    expect(funded).toHaveLength(0);
    expect(existsSync(path.join(dir, '.env.drill'))).toBe(false);
  });

  it('requires npm launcher and private ACL before creating Windows keys or funding', async () => {
    const exists = (p: string): boolean => p === GIT_BASH || existsSync(p);
    await expect(provision(options(), deps({ platform: 'win32', exists: (p) => !p.endsWith('npx-cli.js') && exists(p) })))
      .rejects.toThrow('bundled npm');
    expect(calls).toHaveLength(0);
    let home = '';
    const runProcess: ProvisionDeps['runProcess'] = async (cmd, _args, opts) => {
      home = opts.cwd;
      if (cmd.endsWith('whoami.exe')) return ok('"fixture","S-1-5-21-1234"');
      return { code: 1, stdout: '', stderr: '' };
    };
    await expect(provision(options(), deps({ platform: 'win32', exists: (p) => p.endsWith('npx-cli.js') || exists(p), runProcess })))
      .rejects.toThrow('private ACL required');
    expect(home).toBeTruthy();
    expect(existsSync(home)).toBe(false);
    expect(funded).toHaveLength(0);
    expect(existsSync(path.join(dir, '.env.drill'))).toBe(false);
  });

  it('stops before writing anything when Git Bash is missing on Windows', async () => {
    const exists = (p: string): boolean => p !== GIT_BASH && existsSync(p);
    await expect(provision(options(), deps({ platform: 'win32', exists }))).rejects.toThrow(
      'Git Bash not found: install Git for Windows or set FIRE_DRILL_BASH',
    );
    expect(existsSync(path.join(dir, '.env.drill'))).toBe(false);
    expect(funded).toEqual([]);
  });
});
