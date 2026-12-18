import { Keypair, StrKey, scValToNative, xdr } from '@stellar/stellar-sdk';
import { describe, expect, it } from 'vitest';
import {
  addressVal,
  boolVal,
  bytesVal,
  countryProfilesVal,
  i128Val,
  scToAddress,
  scToBigInt,
  scToBool,
  scToSymbol,
  stringVal,
  symbolVal,
  topicFilterSegment,
  u32Val,
  u32VecVal,
} from '../../src/core/scval.js';

const account = Keypair.random().publicKey();
const contract = StrKey.encodeContract(Buffer.alloc(32, 7));

describe('ScVal builders', () => {
  it('builds addresses for accounts and contracts', () => {
    expect(addressVal(account).type).toBe('scvAddress');
    expect(scToAddress(addressVal(account))).toBe(account);
    expect(scToAddress(addressVal(contract))).toBe(contract);
  });

  it('builds numeric, bool, symbol, bytes and string values', () => {
    expect(i128Val(-5n).type).toBe('scvI128');
    expect(scToBigInt(i128Val(10000000000n))).toBe(10000000000n);
    expect(scToBigInt(i128Val(-5n))).toBe(-5n);
    expect(u32Val(7).type).toBe('scvU32');
    expect(scValToNative(u32Val(7))).toBe(7);
    expect(scToBool(boolVal(true))).toBe(true);
    expect(scToSymbol(symbolVal('transfer'))).toBe('transfer');
    const bytes = bytesVal(new Uint8Array([1, 2, 3]));
    expect(bytes.type).toBe('scvBytes');
    expect(Buffer.from(scValToNative(bytes)).toString('hex')).toBe('010203');
    expect(stringVal('fire-drill://kyc').type).toBe('scvString');
    expect(scValToNative(stringVal('fire-drill://kyc'))).toBe('fire-drill://kyc');
  });

  it('builds a u32 vector', () => {
    const vec = u32VecVal([1, 7]);
    expect(vec.type).toBe('scvVec');
    expect(scValToNative(vec)).toEqual([1, 7]);
  });

  it('builds the Wizard CountryData profile list byte for byte', () => {
    expect(countryProfilesVal(756).toXDR('base64')).toBe(
      'AAAAEAAAAAEAAAABAAAAEQAAAAEAAAACAAAADwAAAAdjb3VudHJ5AAAAABAAAAABAAAAAgAAAA8AAAAKSW5kaXZpZHVhbAAAAAAAEAAAAAEAAAACAAAADwAAAAlSZXNpZGVuY2UAAAAAAAADAAAC9AAAAA8AAAAIbWV0YWRhdGEAAAAB',
    );
  });

  it('encodes topic filter segments as base64 symbol XDR', () => {
    expect(topicFilterSegment('transfer')).toBe('AAAADwAAAAh0cmFuc2Zlcg==');
    expect(xdr.ScVal.fromXDR(topicFilterSegment('transfer'), 'base64').type).toBe('scvSymbol');
  });
});

describe('ScVal readers reject the wrong kind', () => {
  it('throws TypeError', () => {
    expect(() => scToBigInt(boolVal(true))).toThrow(TypeError);
    expect(() => scToBool(i128Val(1n))).toThrow(TypeError);
    expect(() => scToAddress(symbolVal('transfer'))).toThrow(TypeError);
    expect(() => scToSymbol(addressVal(account))).toThrow(TypeError);
  });

  it('reads other integer kinds as bigint', () => {
    expect(scToBigInt(u32Val(42))).toBe(42n);
  });
});
