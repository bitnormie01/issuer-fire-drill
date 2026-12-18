import { Networks } from '@stellar/stellar-sdk';
import { describe, expect, it } from 'vitest';
import { TxFailedError } from '../../src/core/chain-port.js';
import { ROLE_NAMES, TESTNET_PASSPHRASE, TESTNET_RPC_URL } from '../../src/core/types.js';

describe('core types', () => {
  it('lists the eight Wizard roles once each', () => {
    expect(ROLE_NAMES).toHaveLength(8);
    expect(new Set(ROLE_NAMES).size).toBe(8);
    expect(ROLE_NAMES).toEqual([
      'admin',
      'manager',
      'minter',
      'freezer',
      'partialFreezer',
      'forcedTransfer',
      'recovery',
      'pauser',
    ]);
  });

  it('pins the testnet network', () => {
    expect(TESTNET_PASSPHRASE).toBe(Networks.TESTNET);
    expect(TESTNET_RPC_URL).toBe('https://soroban-testnet.stellar.org');
  });
});

describe('TxFailedError', () => {
  it('carries the contract error code, hash and ledger', () => {
    const error = new TxFailedError('Error(Contract, #302)', 302, 'ab'.repeat(32), 1234);
    expect(error).toBeInstanceOf(Error);
    expect(error).toBeInstanceOf(TxFailedError);
    expect(error.name).toBe('TxFailedError');
    expect(error.message).toBe('Error(Contract, #302)');
    expect(error.errorCode).toBe(302);
    expect(error.hash).toBe('ab'.repeat(32));
    expect(error.ledger).toBe(1234);
  });

  it('allows unknown code, hash and ledger', () => {
    const error = new TxFailedError('account not found', null, null, null);
    expect(error.errorCode).toBeNull();
    expect(error.hash).toBeNull();
    expect(error.ledger).toBeNull();
  });
});
