import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { RpcChain } from '../chain/rpc-chain.js';
import { loadDeployment } from '../config/deployment.js';
import { loadEnvFileIfPresent, resolveClaimSigningSecret, resolveSigners } from '../config/secrets.js';
import { units } from '../core/playbook.js';
import type { DrillResult } from '../core/result.js';
import { ROLE_NAMES, TESTNET_PASSPHRASE, TESTNET_RPC_URL } from '../core/types.js';
import { runDrill, type DrillContext } from '../engine/runner.js';
import { WizardDevClaimsOnboarder } from '../identity/onboarder.js';
import { PLAYBOOKS, getPlaybook } from '../playbooks/index.js';
import { attach } from '../provision/attach.js';
import { runProcess } from '../provision/process.js';
import { CLAIM_SIGNING_ENV, ENV_NAMES } from '../provision/keys.js';
import { provision, type ProvisionDeps } from '../provision/provision.js';
import { readResults, utcStamp, writeHtml, writeReport } from '../report/write.js';
import { createSimEnvironment } from '../sim/sim-chain.js';
import { parseCli, type CliCommand } from './args.js';

export interface CliIo {
  readonly stdout: (line: string) => void;
  readonly stderr: (line: string) => void;
  readonly env: NodeJS.ProcessEnv;
  readonly cwd: string;
  readonly now: () => Date;
}

type RunCommand = Extract<CliCommand, { kind: 'run' }>;
type DemoCommand = Extract<CliCommand, { kind: 'demo' }>;
type ProvisionCommand = Extract<CliCommand, { kind: 'provision' }>;
type PlaybookToRun = ReturnType<typeof getPlaybook>;

const DEFAULT_REPORT_DIR = path.join('reports', 'runs');
const DEMO_WORK_DIR = path.join('.drill', 'demo');
const TESTNET_POLL_MS = 1000;
const SIM_POLL_MS = 20;
const SIM_LEDGER_MS = 250;
const DETECT_TIMEOUT_LEDGERS = 20;
const DEFAULT_ALERT_ABOVE = 200;
// Extra 10,000 XLM friendbot grants for the admin, which pays for seven Wasm uploads.
const ADMIN_TOP_UPS = 5;

const HELP = [
  'Issuer Fire Drill: incident-response drills for OpenZeppelin RWA Wizard tokens on Stellar testnet',
  '',
  'Usage:',
  '  fire-drill list',
  '  fire-drill run <playbook-id|all> [--simulate] [--deployment <path>] [--env <path>] [--report-dir <dir>] [--poll-ms <n>] [--alert-above <tokens>]',
  '  fire-drill report [--from <dir>] [--out <file.html>]',
  '  fire-drill attach --project <wizard project> [--env <path>] [--deployment <path>]',
  '  fire-drill provision [--deployment <path>] [--env <path>] [--work-dir <dir>] [--force]',
  '  fire-drill demo [--simulate]',
  '',
  'Testnet runs read the deployment file (default drill.deployment.json) and the role keys from the env file',
  '(default .env.drill). --simulate runs offline on an in-memory model of the token; nothing touches a network.',
  'Exit codes: 0 every drill passed, 1 a drill failed, 2 usage, configuration or environment error.',
];

function summary(result: DrillResult): string {
  const contain =
    result.timeToContain === null
      ? 'not contained'
      : `contain ${result.timeToContain.ledgers} ledgers / ${result.timeToContain.seconds} s`;
  return `${result.verdict} ${result.playbookId} (${contain})`;
}

async function runPlaybooks(
  playbooks: readonly PlaybookToRun[],
  ctx: DrillContext,
  report: { dir: string; stableNames: boolean },
  io: CliIo,
): Promise<number> {
  let passed = 0;
  const results: DrillResult[] = [];
  for (const playbook of playbooks) {
    const result = await runDrill(ctx, playbook);
    results.push(result);
    const written = writeReport(result, { dir: report.dir, stableNames: report.stableNames, now: io.now() });
    io.stdout(summary(result));
    for (const failure of result.failures) {
      io.stdout(`  - ${failure}`);
    }
    io.stdout(`  report: ${written.markdownPath}`);
    if (result.verdict === 'PASS') {
      passed += 1;
    }
  }
  io.stdout(`${passed}/${playbooks.length} playbooks PASS`);
  const htmlPath = path.join(report.dir, report.stableNames ? 'report.html' : `${utcStamp(io.now())}-report.html`);
  writeHtml(results, htmlPath);
  io.stdout(`visual report: ${htmlPath}`);
  return passed === playbooks.length ? 0 : 1;
}

async function run(command: RunCommand, io: CliIo): Promise<number> {
  const playbooks = command.target === 'all' ? PLAYBOOKS : [getPlaybook(command.target)];
  const report = {
    dir: path.resolve(io.cwd, command.reportDir ?? DEFAULT_REPORT_DIR),
    stableNames: command.reportDir !== null,
  };
  const log = (line: string): void => io.stdout(`  ${line}`);

  if (command.simulate) {
    const env = await createSimEnvironment({ ledgerMs: SIM_LEDGER_MS });
    try {
      const ctx: DrillContext = {
        chain: env.chain,
        deployment: env.deployment,
        signers: env.signers,
        onboarder: new WizardDevClaimsOnboarder({
          chain: env.chain,
          deployment: env.deployment,
          manager: env.signers.manager,
          claimSigningSecretHex: env.claimSigningSecretHex,
          now: io.now,
        }),
        pollIntervalMs: command.pollMs ?? SIM_POLL_MS,
        detectTimeoutLedgers: DETECT_TIMEOUT_LEDGERS,
        alertThreshold: units(command.alertAbove ?? DEFAULT_ALERT_ABOVE),
        log,
      };
      return await runPlaybooks(playbooks, ctx, report, io);
    } finally {
      env.chain.close();
    }
  }

  // Testnet. process.loadEnvFile fills process.env (io.env in production) and never overrides a set value.
  loadEnvFileIfPresent(path.resolve(io.cwd, command.envPath));
  const deployment = loadDeployment(path.resolve(io.cwd, command.deploymentPath));
  const signers = resolveSigners(deployment, io.env);
  const claimSigningSecretHex = resolveClaimSigningSecret(deployment, io.env);
  const chain = new RpcChain({ rpcUrl: deployment.rpcUrl, networkPassphrase: deployment.networkPassphrase });
  const ctx: DrillContext = {
    chain,
    deployment,
    signers,
    onboarder: new WizardDevClaimsOnboarder({
      chain,
      deployment,
      manager: signers.manager,
      claimSigningSecretHex,
      now: io.now,
    }),
    pollIntervalMs: command.pollMs ?? TESTNET_POLL_MS,
    detectTimeoutLedgers: DETECT_TIMEOUT_LEDGERS,
    alertThreshold: units(command.alertAbove ?? DEFAULT_ALERT_ABOVE),
    log,
  };
  return runPlaybooks(playbooks, ctx, report, io);
}

async function provisionTestnet(command: Omit<ProvisionCommand, 'kind'>, io: CliIo): Promise<void> {
  const chain = new RpcChain({ rpcUrl: TESTNET_RPC_URL, networkPassphrase: TESTNET_PASSPHRASE });
  const deps: ProvisionDeps = {
    chain,
    topUp: (address) => chain.topUp(address, ADMIN_TOP_UPS),
    runProcess,
    readFile: (p) => readFileSync(p),
    readText: (p) => readFileSync(p, 'utf8'),
    writeText: (p, s) => {
      mkdirSync(path.dirname(p), { recursive: true });
      writeFileSync(p, s, 'utf8');
    },
    exists: existsSync,
    env: io.env,
    platform: process.platform,
    now: io.now,
    log: io.stdout,
  };
  await provision(
    {
      repoRoot: io.cwd,
      workDir: command.workDir,
      deploymentPath: command.deploymentPath,
      envPath: command.envPath,
      force: command.force,
      rpcUrl: TESTNET_RPC_URL,
    },
    deps,
  );
  const names = [...ROLE_NAMES.map((role) => ENV_NAMES[role]), CLAIM_SIGNING_ENV];
  io.stdout(`provisioned ${command.deploymentPath}; secrets ${names.join(', ')} are in ${command.envPath} (never printed)`);
}

async function demo(command: DemoCommand, io: CliIo): Promise<number> {
  const runAll: RunCommand = {
    kind: 'run',
    target: 'all',
    simulate: command.simulate,
    deploymentPath: command.deploymentPath,
    envPath: command.envPath,
    reportDir: null,
    pollMs: null,
    alertAbove: null,
  };
  if (!command.simulate && !existsSync(path.resolve(io.cwd, command.deploymentPath))) {
    // The demo owns its git-ignored pair: a leftover demo env without a deployment holds only throwaway
    // testnet keys from an interrupted provision, so it is replaced.
    io.stdout(`no ${command.deploymentPath} yet: provisioning a fresh testnet deployment with new keys`);
    await provisionTestnet(
      { deploymentPath: command.deploymentPath, envPath: command.envPath, workDir: DEMO_WORK_DIR, force: true },
      io,
    );
  }
  return run(runAll, io);
}

// Exit codes: 0 all PASS, 1 any FAIL, 2 usage, configuration, guard or environment error.
export async function runCli(argv: readonly string[], io: CliIo): Promise<number> {
  try {
    const command = parseCli(argv);
    switch (command.kind) {
      case 'help':
        for (const line of HELP) {
          io.stdout(line);
        }
        return 0;
      case 'list':
        for (const playbook of PLAYBOOKS) {
          io.stdout(`${playbook.id}  ${playbook.title}`);
        }
        return 0;
      case 'run':
        return await run(command, io);
      case 'report': {
        const outPath = path.resolve(io.cwd, command.outPath);
        writeHtml(readResults(path.resolve(io.cwd, command.fromDir)), outPath);
        io.stdout(`visual report: ${outPath}`);
        return 0;
      }
      case 'attach': {
        const envPath = path.resolve(io.cwd, command.envPath);
        loadEnvFileIfPresent(envPath);
        const chain = new RpcChain({ rpcUrl: TESTNET_RPC_URL, networkPassphrase: TESTNET_PASSPHRASE });
        await attach(
          {
            projectDir: path.resolve(io.cwd, command.projectDir),
            envPath,
            deploymentPath: path.resolve(io.cwd, command.deploymentPath),
            rpcUrl: TESTNET_RPC_URL,
          },
          {
            chain,
            topUp: (address) => chain.topUp(address, ADMIN_TOP_UPS),
            readFile: (file) => readFileSync(file),
            readText: (file) => readFileSync(file, 'utf8'),
            writeText: (file, text) => writeFileSync(file, text, 'utf8'),
            appendText: (file, text) => appendFileSync(file, text, 'utf8'),
            exists: existsSync,
            env: io.env,
            now: io.now,
            log: io.stdout,
          },
        );
        return 0;
      }
      case 'provision':
        await provisionTestnet(command, io);
        return 0;
      case 'demo':
        return await demo(command, io);
    }
  } catch (error) {
    const [first = '', ...rest] = (error instanceof Error ? error.message : String(error)).split('\n');
    io.stderr(`error: ${first}`);
    for (const line of rest) {
      io.stderr(line);
    }
    return 2;
  }
}
