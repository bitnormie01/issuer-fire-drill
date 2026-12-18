export type RoleName =
  | 'admin'
  | 'manager'
  | 'minter'
  | 'freezer'
  | 'partialFreezer'
  | 'forcedTransfer'
  | 'recovery'
  | 'pauser';

export const ROLE_NAMES: readonly RoleName[] = [
  'admin',
  'manager',
  'minter',
  'freezer',
  'partialFreezer',
  'forcedTransfer',
  'recovery',
  'pauser',
];

export const TESTNET_PASSPHRASE = 'Test SDF Network ; September 2015';
export const TESTNET_RPC_URL = 'https://soroban-testnet.stellar.org';

export interface RoleRef {
  readonly address: string;
  readonly secretEnv: string;
}

export interface DeploymentContracts {
  readonly token: string;
  readonly identityRegistryStorage: string;
  readonly identityVerifier: string;
  readonly claimTopicsAndIssuers: string;
  readonly compliance: string;
  readonly claimIssuer: string;
}

export interface Deployment {
  readonly network: 'testnet' | 'simulated';
  readonly rpcUrl: string;
  readonly networkPassphrase: string;
  readonly token: { readonly name: string; readonly symbol: string; readonly decimals: number };
  readonly contracts: DeploymentContracts;
  readonly roles: Readonly<Record<RoleName, RoleRef>>;
  readonly onboarding: {
    readonly kind: 'wizard-dev-claims';
    readonly claimTopics: readonly number[];
    readonly claimSigningSecretEnv: string;
    readonly identityWasmHash: string;
    readonly countryCode: number;
  };
  readonly source: {
    readonly kind: 'provisioned' | 'byo' | 'simulated';
    readonly wizardCliVersion: string | null;
    readonly createdAt: string;
  };
}
