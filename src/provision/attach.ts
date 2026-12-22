import { randomBytes } from 'node:crypto';
import path from 'node:path';
import { Keypair } from '@stellar/stellar-sdk';
import { parseDeployment, serializeDeployment } from '../config/deployment.js';
import type { ChainPort } from '../core/chain-port.js';
import { TOKEN_DECIMALS } from '../core/playbook.js';
import { ROLE_NAMES, TESTNET_PASSPHRASE, type Deployment, type RoleName, type RoleRef } from '../core/types.js';
import { setupClaimIssuer } from './identity-setup.js';
import { CLAIM_SIGNING_ENV, ENV_NAMES } from './keys.js';
import { parseWizardManifest, toDeploymentContracts } from './wizard-manifest.js';
import { WIZARD_CLI_VERSION, wizardPaths } from './wizard-paths.js';

export interface AttachOptions {
  // The generated Wizard project you built and deployed (the folder holding deployment-manifest.json).
  readonly projectDir: string;
  readonly envPath: string;
  readonly deploymentPath: string;
  readonly rpcUrl: string;
}

export interface AttachDeps {
  readonly chain: ChainPort;
  readonly topUp: (address: string) => Promise<void>;
  readonly readFile: (p: string) => Uint8Array;
  readonly readText: (p: string) => string;
  readonly writeText: (p: string, s: string) => void;
  readonly appendText: (p: string, s: string) => void;
  readonly exists: (p: string) => boolean;
  readonly env: NodeJS.ProcessEnv;
  readonly now: () => Date;
  readonly log: (line: string) => void;
}

const COUNTRY_CODE = 756;

function json(deps: AttachDeps, file: string): unknown {
  if (!deps.exists(file)) {
    throw new Error(`${file} not found; --project must be a generated Wizard project that was built and deployed`);
  }
  try {
    return JSON.parse(deps.readText(file));
  } catch {
    throw new Error(`${file} is not valid JSON`);
  }
}

// The claim topics and decimals of the project's Wizard config (config.json).
function wizardConfig(value: unknown): { topics: number[]; decimals: number } {
  const config = value as {
    token?: { decimals?: unknown };
    identityVerification?: { claimTopics?: readonly { id?: unknown }[] };
  };
  const topics = (config.identityVerification?.claimTopics ?? []).map((topic) => Number(topic.id));
  if (topics.length === 0 || !topics.every((topic) => Number.isInteger(topic) && topic >= 0)) {
    throw new Error('config.json lists no usable claim topics');
  }
  return { topics, decimals: Number(config.token?.decimals) };
}

function roleKey(env: NodeJS.ProcessEnv, role: RoleName): Keypair {
  const name = ENV_NAMES[role];
  try {
    return Keypair.fromSecret(env[name] ?? '');
  } catch {
    throw new Error(`set ${name} to the ${role} secret key of your testnet deployment (one key may hold several roles)`);
  }
}

// Prepares a Wizard deployment made outside this tool for drills: adds a drill-only claim issuer as a trusted
// issuer (so the drill can onboard its own test wallets) and writes the deployment file.
export async function attach(options: AttachOptions, deps: AttachDeps): Promise<Deployment> {
  if (deps.exists(options.deploymentPath)) {
    throw new Error(`${options.deploymentPath} already exists; choose another --deployment path`);
  }
  const paths = wizardPaths(path.dirname(options.projectDir));
  const inProject = (file: string): string => path.join(options.projectDir, path.relative(paths.projectDir, file));
  const manifest = parseWizardManifest(json(deps, inProject(paths.manifestPath)));
  if (manifest.network !== 'Stellar Testnet') {
    throw new Error('refusing to attach: the deployment manifest is not a testnet deployment');
  }
  const config = wizardConfig(json(deps, path.join(options.projectDir, 'config.json')));
  if (config.decimals !== TOKEN_DECIMALS) {
    throw new Error(`the built-in playbooks assume ${TOKEN_DECIMALS} token decimals; this token has ${config.decimals}`);
  }
  for (const wasm of [paths.claimIssuerWasm, paths.identityWasm]) {
    if (!deps.exists(inProject(wasm))) {
      throw new Error(`${inProject(wasm)} not found: generate with --include-identity-support and run scripts/build.sh`);
    }
  }
  const keys = Object.fromEntries(ROLE_NAMES.map((role) => [role, roleKey(deps.env, role)])) as Record<RoleName, Keypair>;
  if (manifest.admin !== keys.admin.publicKey() || manifest.manager !== keys.manager.publicKey()) {
    throw new Error('the admin and manager keys do not match the deployment manifest');
  }
  let claimSeed = deps.env[CLAIM_SIGNING_ENV] ?? '';
  if (claimSeed === '') {
    claimSeed = randomBytes(32).toString('hex');
    deps.appendText(options.envPath, `\n${CLAIM_SIGNING_ENV}=${claimSeed}\n`);
    deps.log(`added a new drill claim-signing key to ${options.envPath} as ${CLAIM_SIGNING_ENV}`);
  }

  deps.log('funding the admin and manager keys with friendbot (upload fees exceed one grant)');
  await deps.topUp(keys.admin.publicKey());
  deps.log('adding the drill claim issuer to your trusted issuers');
  const setup = await setupClaimIssuer({
    chain: deps.chain,
    admin: keys.admin,
    manager: keys.manager,
    ctiId: manifest.contracts.CTI_ADDRESS,
    claimSigningSecretHex: claimSeed,
    claimIssuerWasm: deps.readFile(inProject(paths.claimIssuerWasm)),
    identityWasm: deps.readFile(inProject(paths.identityWasm)),
    claimTopics: config.topics,
  });

  const ref = (role: RoleName): RoleRef => ({ address: keys[role].publicKey(), secretEnv: ENV_NAMES[role] });
  const deployment = parseDeployment({
    network: 'testnet',
    rpcUrl: options.rpcUrl,
    networkPassphrase: TESTNET_PASSPHRASE,
    token: { name: manifest.tokenName, symbol: manifest.tokenSymbol, decimals: config.decimals },
    contracts: toDeploymentContracts(manifest, setup.claimIssuer),
    roles: Object.fromEntries(ROLE_NAMES.map((role) => [role, ref(role)])),
    onboarding: {
      kind: 'wizard-dev-claims',
      claimTopics: config.topics,
      claimSigningSecretEnv: CLAIM_SIGNING_ENV,
      identityWasmHash: setup.identityWasmHash,
      countryCode: COUNTRY_CODE,
    },
    source: { kind: 'byo', wizardCliVersion: WIZARD_CLI_VERSION, createdAt: deps.now().toISOString() },
  });
  deps.writeText(options.deploymentPath, serializeDeployment(deployment));
  deps.log(`wrote ${options.deploymentPath}`);
  return deployment;
}
