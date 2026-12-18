import { describe, expect, it } from 'vitest';
import { CONTRACT_ERRORS, contractErrorName, parseContractErrorCode } from '../../src/core/errors.js';

describe('CONTRACT_ERRORS', () => {
  it('names every error code the drill can meet', () => {
    expect(CONTRACT_ERRORS).toEqual({
      100: 'InsufficientBalance',
      101: 'InsufficientAllowance',
      102: 'InvalidLiveUntilLedger',
      103: 'LessThanZero',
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
      320: 'IdentityOverwrite',
      321: 'IdentityNotFound',
      322: 'CountryDataNotFound',
      323: 'EmptyCountryList',
      324: 'MaxCountryEntriesReached',
      325: 'AccountRecovered',
      350: 'SigDataMismatch',
      351: 'KeyIsEmpty',
      352: 'KeyAlreadyAllowed',
      353: 'KeyNotFound',
      354: 'NotAllowed',
      1000: 'EnforcedPause',
      1001: 'ExpectedPause',
      2000: 'Unauthorized',
      2100: 'OwnerNotSet',
    });
  });
});

describe('parseContractErrorCode', () => {
  it('reads the code from a host error string', () => {
    expect(parseContractErrorCode('HostError: Error(Contract, #302)')).toBe(302);
    expect(parseContractErrorCode('Error(Contract, #1000) while simulating')).toBe(1000);
  });

  it('returns the first code when several appear', () => {
    expect(parseContractErrorCode('Error(Contract, #321) ... Error(Contract, #304)')).toBe(321);
  });

  it('returns null without a contract error', () => {
    expect(parseContractErrorCode('Error(Auth, InvalidAction)')).toBeNull();
    expect(parseContractErrorCode('')).toBeNull();
  });
});

describe('contractErrorName', () => {
  it('names known codes', () => {
    expect(contractErrorName(302)).toBe('AddressFrozen');
    expect(contractErrorName(1000)).toBe('EnforcedPause');
    expect(contractErrorName(2000)).toBe('Unauthorized');
  });

  it('falls back for unknown and missing codes', () => {
    expect(contractErrorName(9999)).toBe('Contract#9999');
    expect(contractErrorName(null)).toBe('Unknown');
  });
});
