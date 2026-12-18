// Contract error codes of the OZ stellar-contracts pin used by the RWA Wizard (commit 4114bb8e, v0.8.0-rc.3).
export const CONTRACT_ERRORS: Readonly<Record<number, string>> = {
  // FungibleTokenError
  100: 'InsufficientBalance',
  101: 'InsufficientAllowance',
  102: 'InvalidLiveUntilLedger',
  103: 'LessThanZero',
  // RWAError
  300: 'InsufficientBalance',
  301: 'LessThanZero',
  302: 'AddressFrozen',
  303: 'InsufficientFreeTokens',
  304: 'IdentityVerificationFailed',
  307: 'ComplianceNotSet',
  308: 'OnchainIdNotSet',
  309: 'VersionNotSet',
  310: 'ClaimTopicsAndIssuersNotSet',
  311: 'IdentityRegistryStorageNotSet',
  312: 'IdentityVerifierNotSet',
  313: 'IdentityMismatch',
  // IRSError
  320: 'IdentityOverwrite',
  321: 'IdentityNotFound',
  322: 'CountryDataNotFound',
  323: 'EmptyCountryList',
  324: 'MaxCountryEntriesReached',
  325: 'AccountRecovered',
  // ClaimIssuerError
  350: 'SigDataMismatch',
  351: 'KeyIsEmpty',
  352: 'KeyAlreadyAllowed',
  353: 'KeyNotFound',
  354: 'NotAllowed',
  // PausableError
  1000: 'EnforcedPause',
  1001: 'ExpectedPause',
  // AccessControlError
  2000: 'Unauthorized',
  // OwnableError
  2100: 'OwnerNotSet',
};

const CONTRACT_ERROR_PATTERN = /Error\(Contract, #(\d+)\)/;

export function parseContractErrorCode(message: string): number | null {
  const match = CONTRACT_ERROR_PATTERN.exec(message);
  const digits = match?.[1];
  return digits === undefined ? null : Number(digits);
}

export function contractErrorName(code: number | null): string {
  if (code === null) {
    return 'Unknown';
  }
  return CONTRACT_ERRORS[code] ?? `Contract#${code}`;
}
