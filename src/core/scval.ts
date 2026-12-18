import { Address, nativeToScVal, scValToNative, xdr } from '@stellar/stellar-sdk';

export function addressVal(address: string): xdr.ScVal {
  return new Address(address).toScVal();
}

export function i128Val(value: bigint): xdr.ScVal {
  return nativeToScVal(value, { type: 'i128' });
}

export function u32Val(value: number): xdr.ScVal {
  return nativeToScVal(value, { type: 'u32' });
}

export function boolVal(value: boolean): xdr.ScVal {
  return xdr.ScVal.scvBool(value);
}

export function symbolVal(value: string): xdr.ScVal {
  return xdr.ScVal.scvSymbol(value);
}

export function bytesVal(value: Uint8Array): xdr.ScVal {
  return xdr.ScVal.scvBytes(value);
}

export function stringVal(value: string): xdr.ScVal {
  return xdr.ScVal.scvString(value);
}

export function u32VecVal(values: readonly number[]): xdr.ScVal {
  return xdr.ScVal.scvVec(values.map((value) => u32Val(value)));
}

// Vec<CountryData> with one entry:
// map { country: vec[Symbol("Individual"), vec[Symbol("Residence"), u32 code]], metadata: void }
export function countryProfilesVal(countryCode: number): xdr.ScVal {
  const country = xdr.ScVal.scvVec([
    symbolVal('Individual'),
    xdr.ScVal.scvVec([symbolVal('Residence'), u32Val(countryCode)]),
  ]);
  const profile = xdr.ScVal.scvMap([
    new xdr.ScMapEntry({ key: symbolVal('country'), val: country }),
    new xdr.ScMapEntry({ key: symbolVal('metadata'), val: xdr.ScVal.scvVoid() }),
  ]);
  return xdr.ScVal.scvVec([profile]);
}

export function topicFilterSegment(symbol: string): string {
  return symbolVal(symbol).toXDR('base64');
}

const INTEGER_KINDS: ReadonlySet<string> = new Set([
  'scvU32',
  'scvI32',
  'scvU64',
  'scvI64',
  'scvU128',
  'scvI128',
  'scvU256',
  'scvI256',
]);

export function scToBigInt(value: xdr.ScVal): bigint {
  if (!INTEGER_KINDS.has(value.type)) {
    throw new TypeError(`expected an integer ScVal, got ${value.type}`);
  }
  const native: unknown = scValToNative(value);
  if (typeof native === 'bigint') {
    return native;
  }
  if (typeof native === 'number') {
    return BigInt(native);
  }
  throw new TypeError(`expected an integer ScVal, got ${value.type}`);
}

export function scToBool(value: xdr.ScVal): boolean {
  if (value.type !== 'scvBool') {
    throw new TypeError(`expected scvBool, got ${value.type}`);
  }
  return value.b;
}

export function scToAddress(value: xdr.ScVal): string {
  if (value.type !== 'scvAddress') {
    throw new TypeError(`expected scvAddress, got ${value.type}`);
  }
  const native: unknown = scValToNative(value);
  if (typeof native !== 'string') {
    throw new TypeError('scvAddress did not decode to a string');
  }
  return native;
}

export function scToSymbol(value: xdr.ScVal): string {
  if (value.type !== 'scvSymbol') {
    throw new TypeError(`expected scvSymbol, got ${value.type}`);
  }
  const native: unknown = scValToNative(value);
  if (typeof native !== 'string') {
    throw new TypeError('scvSymbol did not decode to a string');
  }
  return native;
}
