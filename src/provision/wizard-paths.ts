import path from 'node:path';

export const WIZARD_CLI_PACKAGE = '@openzeppelin/rwa-wizard-cli';
export const WIZARD_CLI_VERSION = '0.2.0';

export interface WizardPaths {
  readonly workDir: string;
  readonly configPath: string;
  readonly projectDir: string;
  readonly buildScript: string;
  readonly deployScript: string;
  readonly manifestPath: string;
  readonly claimIssuerWasm: string;
  readonly identityWasm: string;
}

// Where `rwa-wizard generate --include-identity-support` puts things (spec §3.1, confirmed by the Day-1 spike).
// buildScript and deployScript are relative to projectDir, the cwd the scripts run in.
export function wizardPaths(workDir: string): WizardPaths {
  const projectDir = path.join(workDir, 'wizard');
  const release = path.join(projectDir, 'target', 'wasm32v1-none', 'release');
  return {
    workDir,
    configPath: path.join(workDir, 'wizard-config.json'),
    projectDir,
    buildScript: 'scripts/build.sh',
    deployScript: 'scripts/deploy.sh',
    manifestPath: path.join(projectDir, 'deployment-manifest.json'),
    claimIssuerWasm: path.join(release, 'rwa_claim_issuer_example.wasm'),
    identityWasm: path.join(release, 'rwa_identity_example.wasm'),
  };
}
