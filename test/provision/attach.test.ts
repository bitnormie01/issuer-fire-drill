import { createHash } from 'node:crypto';
import { Keypair, StrKey } from '@stellar/stellar-sdk';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ROLE_NAMES, TESTNET_RPC_URL, type RoleName } from '../../src/core/types.js';
import { attach, type AttachDeps } from '../../src/provision/attach.js';
import { CLAIM_SIGNING_ENV, ENV_NAMES } from '../../src/provision/keys.js';
import { RwaModel } from '../../src/sim/rwa-model.js';
import { SimChain } from '../../src/sim/sim-chain.js';

const contractId = (name: string): string => StrKey.encodeContract(createHash('sha256').update(name).digest());
const IDS = {
  token: contractId('token'),
  irs: contractId('irs'),
  cti: contractId('cti'),
  verifier: contractId('verifier'),
  compliance: contractId('compliance'),
};
const WASM = { identity: Buffer.from('identity wasm'), claimIssuer: Buffer.from('claim issuer wasm') };
const sha256 = (bytes: Uint8Array): string => createHash('sha256').update(bytes).digest('hex');

// Someone's own deployment: one operations key holds four incident roles.
const admin = Keypair.random();
const manager = Keypair.random();
const operations = Keypair.random();
const roleKeys: Record<RoleName, Keypair> = {
  admin,
  manager,
  minter: operations,
  freezer: operations,
  partialFreezer: operations,
  forcedTransfer: operations,
  recovery: operations,
  pauser: Keypair.random(),
};

let chain: SimChain;
let files: Map<string, string>;
let env: NodeJS.ProcessEnv;

const manifest = (network: string): string =>
  JSON.stringify({
    network,
    tokenName: 'Harbor Note',
    tokenSymbol: 'HBN',
    admin: admin.publicKey(),
    manager: manager.publicKey(),
    deploySigner: 'x',
    adminSigner: 'x',
    managerSigner: 'x',
    deployedAt: '2026-12-23T00:00:00Z',
    contracts: {
      CTI_ADDRESS: IDS.cti,
      IRS_ADDRESS: IDS.irs,
      IDENTITY_VERIFIER_ADDRESS: IDS.verifier,
      COMPLIANCE_ADDRESS: IDS.compliance,
      RWA_TOKEN_ADDRESS: IDS.token,
    },
  });

const config = (decimals: number): string =>
  JSON.stringify({ token: { decimals }, identityVerification: { claimTopics: [{ id: 1, name: 'KYC' }] } });

const normal = (file: string): string => file.replace(/\\/g, '/');
const find = (suffix: string): string | undefined => [...files.keys()].find((name) => normal(suffix).endsWith(name));

function deps(): AttachDeps {
  return {
    chain,
    topUp: async () => undefined,
    exists: (file) => find(normal(file)) !== undefined,
    readText: (file) => files.get(find(normal(file)) ?? '') ?? '',
    readFile: (file) => (file.includes('claim') ? WASM.claimIssuer : WASM.identity),
    writeText: (file, text) => files.set(normal(file), text),
    appendText: (file, text) => files.set(normal(file), text),
    env,
    now: () => new Date('2026-12-23T00:00:00Z'),
    log: () => undefined,
  };
}

const options = {
  projectDir: 'project',
  envPath: 'my.env',
  deploymentPath: 'my.deployment.json',
  rpcUrl: TESTNET_RPC_URL,
};

beforeEach(async () => {
  const model = new RwaModel({
    tokenId: IDS.token,
    irsId: IDS.irs,
    ctiId: IDS.cti,
    identityVerifierId: IDS.verifier,
    complianceId: IDS.compliance,
    admin: admin.publicKey(),
    manager: manager.publicKey(),
    tokenRoles: {
      minter: operations.publicKey(),
      freezer: operations.publicKey(),
      partialFreezer: operations.publicKey(),
      forcedTransfer: operations.publicKey(),
      recovery: operations.publicKey(),
      pauser: roleKeys.pauser.publicKey(),
    },
  });
  model.registerWasm(sha256(WASM.identity), 'identity');
  model.registerWasm(sha256(WASM.claimIssuer), 'claimIssuer');
  chain = new SimChain(model, { ledgerMs: 5 });
  await chain.fund(manager.publicKey());
  await chain.fund(admin.publicKey());
  const { addressVal, u32Val } = await import('../../src/core/scval.js');
  await chain.invoke(manager, {
    contractId: IDS.cti,
    method: 'add_claim_topic',
    args: [u32Val(1), addressVal(manager.publicKey())],
  });
  files = new Map([
    ['project/deployment-manifest.json', manifest('Stellar Testnet')],
    ['project/config.json', config(7)],
    ['project/target/wasm32v1-none/release/rwa_claim_issuer_example.wasm', ''],
    ['project/target/wasm32v1-none/release/rwa_identity_example.wasm', ''],
  ]);
  env = Object.fromEntries(ROLE_NAMES.map((role) => [ENV_NAMES[role], roleKeys[role].secret()]));
});

afterEach(() => chain.close());

describe('attach', () => {
  it('writes a deployment file for a deployment made elsewhere, without any secret in it', async () => {
    const deployment = await attach(options, deps());
    expect(deployment.source.kind).toBe('byo');
    expect(deployment.token).toEqual({ name: 'Harbor Note', symbol: 'HBN', decimals: 7 });
    expect(deployment.roles.freezer.address).toBe(operations.publicKey());
    expect(files.get('my.env')).toContain(`${CLAIM_SIGNING_ENV}=`);
    const written = files.get('my.deployment.json') ?? '';
    for (const key of [admin, manager, operations]) {
      expect(written).not.toContain(key.secret());
    }
  });

  it('refuses a non-testnet manifest, other decimals, missing keys and an existing deployment file', async () => {
    files.set('project/deployment-manifest.json', manifest('Stellar Mainnet'));
    await expect(attach(options, deps())).rejects.toThrow('not a testnet deployment');
    files.set('project/deployment-manifest.json', manifest('Stellar Testnet'));
    files.set('project/config.json', config(2));
    await expect(attach(options, deps())).rejects.toThrow('assume 7 token decimals');
    files.set('project/config.json', config(7));
    env[ENV_NAMES.recovery] = '';
    await expect(attach(options, deps())).rejects.toThrow(ENV_NAMES.recovery);
    files.set('my.deployment.json', '{}');
    await expect(attach(options, deps())).rejects.toThrow('already exists');
  });
});
