import { createHash, createPrivateKey, createPublicKey, sign as ed25519Sign, verify as ed25519Verify } from 'node:crypto';
import { Keypair, Networks, StrKey } from '@stellar/stellar-sdk';
import { describe, expect, it } from 'vitest';
import { buildClaimMessage, claimSigningPublicKeyHex, signClaim } from '../../src/identity/claims.js';

// RFC 8032 §7.1 "TEST 1" Ed25519 key pair: 32-byte seed and its public key.
const SEED_HEX = '9d61b19deffd5a60ba844af492ec2cc44449c5697b326919703bac031cae7f60';
const PUBLIC_KEY_HEX = 'd75a980182b10ab7d54bfed3c964073a0ee172f3daa62325af021a68f707511a';

// The addresses used by the unit tests of the Wizard's tools/sign-claim, with their 32-byte payloads.
const CONTRACT = 'CAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD2KM';
const CONTRACT_RAW = Buffer.from(`${'00'.repeat(31)}01`, 'hex');
const ACCOUNT = 'GA5WUJ54Z23KILLCUOUNAKTPBVZWKMQVO4O6EQ5GHLAERIMLLHNCSKYH';
const ACCOUNT_RAW = Buffer.from('3b6a27bcceb6a42d62a3a8d02a6f0d73653215771de243a63ac048a18b59da29', 'hex');
// A contract id with a non-trivial payload, standing in for an actor's identity contract.
const IDENTITY_RAW = createHash('sha256').update('fire-drill-identity').digest();
const IDENTITY = StrKey.encodeContract(IDENTITY_RAW);

// sha256('Test SDF Network ; September 2015'), the testnet network id.
const TESTNET_NETWORK_ID_HEX = 'cee0302d59844d32bdca915c8203dd44b33fbb7edc19051ea37abedf28ecd472';
const MAINNET_PASSPHRASE = 'Public Global Stellar Network ; September 2015';

const SEED_ERROR = 'claim signing secret must be 64 hex characters (a 32-byte Ed25519 seed)';

// Everything below rebuilds the expected bytes by hand, independently of src/identity/claims.ts.
function u32be(value: number): Buffer {
  const out = Buffer.alloc(4);
  out.writeUInt32BE(value);
  return out;
}

function u64be(value: bigint): Buffer {
  const out = Buffer.alloc(8);
  out.writeBigUInt64BE(value);
  return out;
}

// ScVal::Address XDR: SCV_ADDRESS (18), then SC_ADDRESS_TYPE_CONTRACT (1) and the 32-byte contract hash.
function contractXdr(raw: Uint8Array): Buffer {
  return Buffer.concat([Buffer.from('00000012', 'hex'), Buffer.from('00000001', 'hex'), raw]);
}

// ScVal::Address XDR: SCV_ADDRESS (18), SC_ADDRESS_TYPE_ACCOUNT (0), PUBLIC_KEY_TYPE_ED25519 (0), 32-byte key.
function accountXdr(raw: Uint8Array): Buffer {
  return Buffer.concat([Buffer.from('00000012', 'hex'), Buffer.from('00000000', 'hex'), Buffer.from('00000000', 'hex'), raw]);
}

function expectedMessage(
  passphrase: string,
  issuerXdr: Buffer,
  identityXdr: Buffer,
  topic: number,
  nonce: number,
  claimData: Buffer,
): Buffer {
  return Buffer.concat([
    Buffer.from([0x01]),
    createHash('sha256').update(passphrase, 'utf8').digest(),
    issuerXdr,
    identityXdr,
    u32be(topic),
    u32be(nonce),
    claimData,
  ]);
}

function hex(bytes: Uint8Array): string {
  return Buffer.from(bytes).toString('hex');
}

// Ed25519 through node:crypto (PKCS#8 / SPKI DER prefixes for raw 32-byte keys), not through the Stellar SDK.
function nodeSign(message: Uint8Array): Buffer {
  const key = createPrivateKey({
    key: Buffer.concat([Buffer.from('302e020100300506032b657004220420', 'hex'), Buffer.from(SEED_HEX, 'hex')]),
    format: 'der',
    type: 'pkcs8',
  });
  return ed25519Sign(null, message, key);
}

function nodeVerify(message: Uint8Array, signature: Uint8Array): boolean {
  const key = createPublicKey({
    key: Buffer.concat([Buffer.from('302a300506032b6570032100', 'hex'), Buffer.from(PUBLIC_KEY_HEX, 'hex')]),
    format: 'der',
    type: 'spki',
  });
  return ed25519Verify(null, message, key, signature);
}

function thrownMessage(action: () => unknown): string {
  try {
    action();
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
  throw new Error('expected the call to throw');
}

describe('claimSigningPublicKeyHex', () => {
  it('derives the raw Ed25519 public key from a 32-byte hex seed', () => {
    expect(claimSigningPublicKeyHex(SEED_HEX)).toBe(PUBLIC_KEY_HEX);
    expect(claimSigningPublicKeyHex(SEED_HEX.toUpperCase())).toBe(PUBLIC_KEY_HEX);
  });

  it('rejects a seed that is not 64 hex characters, without echoing it', () => {
    const bad = ['', 'abcd', SEED_HEX.slice(2), `${SEED_HEX}00`, `zz${SEED_HEX.slice(2)}`, ` ${SEED_HEX.slice(1)}`];
    for (const seed of bad) {
      const message = thrownMessage(() => claimSigningPublicKeyHex(seed));
      expect(message).toBe(SEED_ERROR);
    }
  });
});

describe('buildClaimMessage', () => {
  const claimData = Buffer.from('000102030405060708090a0b0c0d0e0f', 'hex');

  it('lays out domain, network id, issuer, identity, topic, nonce and claim data for a contract identity', () => {
    const message = buildClaimMessage({
      networkPassphrase: Networks.TESTNET,
      claimIssuer: CONTRACT,
      identity: IDENTITY,
      topic: 1,
      nonce: 0,
      claimData,
    });
    const expected = expectedMessage(Networks.TESTNET, contractXdr(CONTRACT_RAW), contractXdr(IDENTITY_RAW), 1, 0, claimData);
    expect(hex(message)).toBe(hex(expected));
    expect(message.length).toBe(1 + 32 + 40 + 40 + 4 + 4 + 16);
    expect(message[0]).toBe(0x01);
    expect(hex(message.subarray(1, 33))).toBe(TESTNET_NETWORK_ID_HEX);
    expect(hex(message.subarray(33, 73))).toBe(`0000001200000001${hex(CONTRACT_RAW)}`);
    expect(hex(message.subarray(73, 113))).toBe(`0000001200000001${hex(IDENTITY_RAW)}`);
    expect(hex(message.subarray(113, 121))).toBe('0000000100000000');
    expect(hex(message.subarray(121))).toBe(hex(claimData));
  });

  it('encodes a G… identity as 44 bytes of address XDR', () => {
    const message = buildClaimMessage({
      networkPassphrase: Networks.TESTNET,
      claimIssuer: CONTRACT,
      identity: ACCOUNT,
      topic: 7,
      nonce: 3,
      claimData,
    });
    const expected = expectedMessage(Networks.TESTNET, contractXdr(CONTRACT_RAW), accountXdr(ACCOUNT_RAW), 7, 3, claimData);
    expect(hex(message)).toBe(hex(expected));
    expect(message.length).toBe(1 + 32 + 40 + 44 + 4 + 4 + 16);
    expect(hex(message.subarray(73, 117))).toBe(`000000120000000000000000${hex(ACCOUNT_RAW)}`);
    expect(hex(message.subarray(117, 125))).toBe('0000000700000003');
  });

  it('binds the network passphrase', () => {
    const input = { claimIssuer: CONTRACT, identity: IDENTITY, topic: 1, nonce: 0, claimData };
    const testnet = buildClaimMessage({ ...input, networkPassphrase: Networks.TESTNET });
    const mainnet = buildClaimMessage({ ...input, networkPassphrase: MAINNET_PASSPHRASE });
    expect(hex(mainnet.subarray(1, 33))).toBe(createHash('sha256').update(MAINNET_PASSPHRASE).digest('hex'));
    expect(hex(mainnet.subarray(33))).toBe(hex(testnet.subarray(33)));
    expect(hex(mainnet)).not.toBe(hex(testnet));
  });

  it('rejects a topic or nonce that is not a u32', () => {
    const input = { networkPassphrase: Networks.TESTNET, claimIssuer: CONTRACT, identity: IDENTITY, claimData };
    for (const topic of [-1, 2 ** 32, 1.5, Number.NaN]) {
      expect(() => buildClaimMessage({ ...input, topic, nonce: 0 })).toThrow(/topic must be a u32/);
    }
    for (const nonce of [-1, 2 ** 32, 0.5]) {
      expect(() => buildClaimMessage({ ...input, topic: 1, nonce })).toThrow(/nonce must be a u32/);
    }
    expect(buildClaimMessage({ ...input, topic: 2 ** 32 - 1, nonce: 2 ** 32 - 1 }).length).toBe(137);
  });

  it('rejects an address that is neither a C… contract nor a G… account', () => {
    const input = { networkPassphrase: Networks.TESTNET, topic: 1, nonce: 0, claimData };
    expect(() => buildClaimMessage({ ...input, claimIssuer: 'not-an-address', identity: IDENTITY })).toThrow(
      'claimIssuer must be a C… contract or G… account address',
    );
    expect(() => buildClaimMessage({ ...input, claimIssuer: CONTRACT, identity: `${IDENTITY.slice(0, -1)}A` })).toThrow(
      'identity must be a C… contract or G… account address',
    );
  });
});

describe('signClaim', () => {
  const createdAt = 1_797_595_140n;

  it('signs the documented message and returns public key ‖ signature', () => {
    const claim = signClaim({
      secretSeedHex: SEED_HEX,
      claimIssuer: CONTRACT,
      identity: IDENTITY,
      topic: 1,
      nonce: 0,
      createdAt,
      validForDays: 7,
      networkPassphrase: Networks.TESTNET,
    });
    const claimData = Buffer.concat([u64be(createdAt), u64be(createdAt + 7n * 86_400n)]);
    expect(hex(claim.data)).toBe(hex(claimData));
    expect(claim.data.length).toBe(16);
    expect(claim.signature.length).toBe(96);

    const message = expectedMessage(Networks.TESTNET, contractXdr(CONTRACT_RAW), contractXdr(IDENTITY_RAW), 1, 0, claimData);
    const publicKey = claim.signature.subarray(0, 32);
    const signature = claim.signature.subarray(32);
    expect(hex(publicKey)).toBe(PUBLIC_KEY_HEX);
    // Ed25519 is deterministic: node:crypto must produce exactly the same 64 bytes.
    expect(hex(signature)).toBe(hex(nodeSign(message)));
    expect(nodeVerify(message, signature)).toBe(true);
    const verifier = Keypair.fromPublicKey(StrKey.encodeEd25519PublicKey(Buffer.from(PUBLIC_KEY_HEX, 'hex')));
    expect(verifier.verify(message, signature)).toBe(true);

    const tampered = Buffer.from(message);
    tampered[tampered.length - 1] = (tampered[tampered.length - 1] ?? 0) ^ 0xff;
    expect(verifier.verify(tampered, signature)).toBe(false);
  });

  it('encodes claim data that decodes back to created_at and valid_until', () => {
    const claim = signClaim({
      secretSeedHex: SEED_HEX,
      claimIssuer: CONTRACT,
      identity: ACCOUNT,
      topic: 1,
      nonce: 0,
      createdAt,
      validForDays: 30,
      networkPassphrase: Networks.TESTNET,
    });
    const data = Buffer.from(claim.data);
    expect(data.readBigUInt64BE(0)).toBe(createdAt);
    expect(data.readBigUInt64BE(8)).toBe(createdAt + 30n * 86_400n);
    const message = expectedMessage(Networks.TESTNET, contractXdr(CONTRACT_RAW), accountXdr(ACCOUNT_RAW), 1, 0, data);
    expect(nodeVerify(message, claim.signature.subarray(32))).toBe(true);
  });

  it('rejects invalid inputs without echoing the secret', () => {
    const input = {
      secretSeedHex: SEED_HEX,
      claimIssuer: CONTRACT,
      identity: IDENTITY,
      topic: 1,
      nonce: 0,
      createdAt,
      validForDays: 7,
      networkPassphrase: Networks.TESTNET,
    };
    const messages = [
      thrownMessage(() => signClaim({ ...input, secretSeedHex: SEED_HEX.slice(1) })),
      thrownMessage(() => signClaim({ ...input, secretSeedHex: `${SEED_HEX.slice(0, 62)}xy` })),
      thrownMessage(() => signClaim({ ...input, validForDays: 0 })),
      thrownMessage(() => signClaim({ ...input, validForDays: 1.5 })),
      thrownMessage(() => signClaim({ ...input, createdAt: -1n })),
      thrownMessage(() => signClaim({ ...input, createdAt: 2n ** 64n - 1n })),
      thrownMessage(() => signClaim({ ...input, topic: -1 })),
    ];
    expect(messages[0]).toBe(SEED_ERROR);
    expect(messages[1]).toBe(SEED_ERROR);
    expect(messages[2]).toMatch(/validForDays must be an integer/);
    expect(messages[3]).toMatch(/validForDays must be an integer/);
    expect(messages[4]).toMatch(/must fit in a u64/);
    expect(messages[5]).toMatch(/must fit in a u64/);
    expect(messages[6]).toMatch(/topic must be a u32/);
    for (const message of messages) {
      expect(message).not.toContain(SEED_HEX);
      expect(message).not.toContain(SEED_HEX.slice(0, 16));
    }
  });
});
