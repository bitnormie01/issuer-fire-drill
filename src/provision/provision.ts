import path from 'node:path';
import { parseDeployment, serializeDeployment } from '../config/deployment.js';
import type { ChainPort } from '../core/chain-port.js';
import { ROLE_NAMES, TESTNET_PASSPHRASE, type Deployment, type RoleName, type RoleRef } from '../core/types.js';
import { setupClaimIssuer } from './identity-setup.js';
import { CLAIM_SIGNING_ENV, ENV_NAMES, generateProvisionKeys, writeEnvFile, type ProvisionKeys } from './keys.js';
import { ADMIN_ALIAS, MANAGER_ALIAS, checkLayout, checkedPath, withAliases, toolEnv, withPrivateHome } from './process-boundary.js';
import { npxCommand, resolveBash, type ProcessResult, type RunProcessOptions } from './process.js';
import { WIZARD_TEMPLATE_PATH, renderWizardConfig, writeWizardConfig } from './wizard-config.js';
import { parseWizardManifest, toDeploymentContracts } from './wizard-manifest.js';
import { WIZARD_CLI_PACKAGE, WIZARD_CLI_VERSION, wizardPaths } from './wizard-paths.js';

export interface ProvisionOptions {
  readonly repoRoot: string;
  readonly workDir: string;
  readonly deploymentPath: string;
  readonly envPath: string;
  readonly force: boolean;
  readonly rpcUrl: string;
}

export interface ProvisionDeps {
  readonly chain: ChainPort;
  readonly runProcess: (command: string, args: readonly string[], options: RunProcessOptions) => Promise<ProcessResult>;
  readonly readFile: (p: string) => Uint8Array;
  readonly readText: (p: string) => string;
  readonly writeText: (p: string, s: string) => void;
  readonly exists: (p: string) => boolean;
  // Adds more testnet XLM to an account than friendbot's single grant.
  readonly topUp: (address: string) => Promise<void>;
  readonly env: NodeJS.ProcessEnv;
  readonly platform: NodeJS.Platform;
  readonly now: () => Date;
  readonly log: (line: string) => void;
  readonly keys?: ProvisionKeys;
}

const CLAIM_TOPICS: readonly number[] = [1]; // the template's single KYC topic
const COUNTRY_CODE = 756; // CH, the Wizard demo country
const TOKEN_DECIMALS = 7; // token.decimals in the committed template
const OUTPUT_TAIL_LINES = 20;
const SECRET_KEY = /S[A-Z2-7]{55}/g;
const CONTRACT_EXPLORER = 'https://stellar.expert/explorer/testnet/contract/';

// deploy.sh redacts S… values itself; this second filter keeps a secret echoed by any tool out of logs and errors.
function redact(line: string, claimSeed: string): string {
  return line.replace(SECRET_KEY, '<redacted secret>').replaceAll(claimSeed, '<redacted secret>');
}

async function runStep(
  deps: ProvisionDeps,
  name: string,
  command: string,
  args: readonly string[],
  options: { cwd: string; env: NodeJS.ProcessEnv; shell?: boolean },
  claimSeed: string,
): Promise<void> {
  deps.log(redact(`${name}: ${command} ${args.join(' ')}`, claimSeed));
  const result = await deps.runProcess(command, args, { ...options, log: (line) => deps.log(redact(line, claimSeed)) });
  if (result.code !== 0) {
    const tail = `${result.stdout}\n${result.stderr}`
      .split(/\r?\n/)
      .filter((line) => line.trim().length > 0)
      .slice(-OUTPUT_TAIL_LINES)
      .map((line) => redact(line, claimSeed));
    throw new Error([`${name} failed with exit code ${result.code}; last output lines:`, ...tail].join('\n'));
  }
}

function parseJson(text: string, file: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    throw new Error(`${file} is not valid JSON`);
  }
}

// Spec §9 steps 1–8. The durable env file and disposable CLI store stay separate from public inputs and output.
export async function provision(options: ProvisionOptions, deps: ProvisionDeps): Promise<Deployment> {
  const at = (relative: string): string => path.resolve(options.repoRoot, relative);
  const envFile = checkedPath(options.repoRoot, options.envPath, 'file');
  const deploymentFile = checkedPath(options.repoRoot, options.deploymentPath, 'file');
  const work = checkedPath(options.repoRoot, options.workDir, 'dir');
  checkLayout(work, envFile, deploymentFile);
  const paths = wizardPaths(options.workDir);
  const projectDir = checkedPath(options.repoRoot, paths.projectDir, 'dir');
  for (const p of [paths.configPath, path.join(paths.projectDir, paths.buildScript), path.join(paths.projectDir, paths.deployScript),
    paths.manifestPath, paths.claimIssuerWasm, paths.identityWasm]) checkedPath(options.repoRoot, p, 'file');
  for (const file of [envFile, deploymentFile]) {
    if (deps.exists(file) && !options.force) {
      throw new Error(`${file} already exists; pass --force to provision a new deployment over it`);
    }
  }
  const bash = resolveBash(deps.env, deps.platform, deps.exists);
  const windows = deps.platform === 'win32';
  const npx = path.join(path.dirname(process.execPath), 'node_modules/npm/bin/npx-cli.js');
  if (windows && !deps.exists(npx)) throw new Error('install Node with bundled npm: npx-cli.js is missing');
  const baseEnv = toolEnv(deps.env);
  return withPrivateHome(options.repoRoot, deps.platform, baseEnv, deps.runProcess, async (home) => {
    // 1. Keys, saved before any network step so a funded key is never lost.
    const keys = deps.keys ?? generateProvisionKeys();
    writeEnvFile(envFile, keys, { force: options.force });
    deps.log(`wrote the role keys to ${envFile} (keep it private, never commit it)`);
    const address = (role: RoleName): string => keys.roles[role].publicKey();

    // 2. Fund every role account.
    deps.log(`funding ${ROLE_NAMES.length} role accounts with friendbot`);
    await Promise.all(ROLE_NAMES.map((role) => deps.chain.fund(address(role))));
    deps.log('topping up the admin account: testnet upload fees exceed one friendbot grant');
    await deps.topUp(address('admin'));

    // 3. Fill the committed Wizard config.
    const roleAddresses: Record<RoleName, string> = {
      admin: address('admin'),
      manager: address('manager'),
      minter: address('minter'),
      freezer: address('freezer'),
      partialFreezer: address('partialFreezer'),
      forcedTransfer: address('forcedTransfer'),
      recovery: address('recovery'),
      pauser: address('pauser'),
    };
    writeWizardConfig(at(paths.configPath), renderWizardConfig(deps.readText(at(WIZARD_TEMPLATE_PATH)), roleAddresses));

    // 4. The working directory is process metadata, not part of a command line.
    await runStep(
      deps,
      'rwa-wizard generate',
      windows ? process.execPath : npxCommand(deps.platform),
      [
        ...(windows ? [npx] : []),
        '--yes',
        `${WIZARD_CLI_PACKAGE}@${WIZARD_CLI_VERSION}`,
        'generate',
        '-c',
        'wizard-config.json',
        '-o',
        'wizard',
        '--include-identity-support',
      ],
      { cwd: work, env: baseEnv, shell: false },
      keys.claimSigningSecretHex,
    );

    // 5. Only the deploy step can resolve the two ephemeral aliases.
    await runStep(deps, 'build.sh', bash, [paths.buildScript], { cwd: projectDir, env: baseEnv }, keys.claimSigningSecretHex);
    const deployEnv: NodeJS.ProcessEnv = {
      ...baseEnv,
      STELLAR_CONFIG_HOME: home,
      SOURCE_ACCOUNT: ADMIN_ALIAS,
      ADMIN_SOURCE_ACCOUNT: ADMIN_ALIAS,
      MANAGER_SOURCE_ACCOUNT: MANAGER_ALIAS,
    };
    await withAliases(home, keys, () =>
      runStep(deps, 'deploy.sh', bash, [paths.deployScript], { cwd: projectDir, env: deployEnv }, keys.claimSigningSecretHex));

    // 6. Read what deploy.sh deployed and check it used our admin and manager.
    const manifestFile = at(paths.manifestPath);
    const manifest = parseWizardManifest(parseJson(deps.readText(manifestFile), manifestFile));
    if (manifest.admin !== address('admin') || manifest.manager !== address('manager')) {
      throw new Error(`${manifestFile}: admin and manager must equal the generated admin and manager keys`);
    }

    // 7. The drill's claim issuer.
    deps.log('setting up the drill claim issuer');
    const setup = await setupClaimIssuer({
      chain: deps.chain,
      admin: keys.roles.admin,
      manager: keys.roles.manager,
      ctiId: manifest.contracts.CTI_ADDRESS,
      claimSigningSecretHex: keys.claimSigningSecretHex,
      claimIssuerWasm: deps.readFile(at(paths.claimIssuerWasm)),
      identityWasm: deps.readFile(at(paths.identityWasm)),
      claimTopics: CLAIM_TOPICS,
    });

    // 8. The deployment file: public ids and env var NAMES only.
    const ref = (role: RoleName): RoleRef => ({ address: address(role), secretEnv: ENV_NAMES[role] });
    const deployment = parseDeployment({
      network: 'testnet',
      rpcUrl: options.rpcUrl,
      networkPassphrase: TESTNET_PASSPHRASE,
      token: { name: manifest.tokenName, symbol: manifest.tokenSymbol, decimals: TOKEN_DECIMALS },
      contracts: toDeploymentContracts(manifest, setup.claimIssuer),
      roles: {
        admin: ref('admin'),
        manager: ref('manager'),
        minter: ref('minter'),
        freezer: ref('freezer'),
        partialFreezer: ref('partialFreezer'),
        forcedTransfer: ref('forcedTransfer'),
        recovery: ref('recovery'),
        pauser: ref('pauser'),
      },
      onboarding: {
        kind: 'wizard-dev-claims',
        claimTopics: CLAIM_TOPICS,
        claimSigningSecretEnv: CLAIM_SIGNING_ENV,
        identityWasmHash: setup.identityWasmHash,
        countryCode: COUNTRY_CODE,
      },
      source: { kind: 'provisioned', wizardCliVersion: WIZARD_CLI_VERSION, createdAt: deps.now().toISOString() },
    } satisfies Deployment);
    deps.writeText(deploymentFile, serializeDeployment(deployment));
    deps.log(`wrote ${deploymentFile}`);
    for (const [name, id] of Object.entries(deployment.contracts)) {
      deps.log(`  ${name}: ${CONTRACT_EXPLORER}${id}`);
    }
    return deployment;
  });
}
