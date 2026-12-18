import { createHash } from 'node:crypto';
import { Address, Keypair, StrKey } from '@stellar/stellar-sdk';

// Byte-for-byte the format of the Wizard's tools/sign-claim (OpenZeppelin claim issuer, Ed25519 scheme 101):
//   claim_data = u64be(created_at) ‖ u64be(valid_until)
//   message    = 0x01 ‖ sha256(network passphrase) ‖ xdr(ScVal::Address(claim issuer))
//                ‖ xdr(ScVal::Address(identity)) ‖ u32be(topic) ‖ u32be(nonce) ‖ claim_data
//   signature  = ed25519 public key (32 bytes) ‖ ed25519 signature of message (64 bytes)
// The secret seed is never logged and never placed in an error message.

const CLAIM_MESSAGE_DOMAIN = 0x01;
const U32_MAX = 0xffff_ffff;
const U64_MAX = 0xffff_ffff_ffff_ffffn;
const SECONDS_PER_DAY = 86_400n;
const SEED_HEX = /^[0-9a-fA-F]{64}$/;

function signingKey(secretSeedHex: string): Keypair {
  if (!SEED_HEX.test(secretSeedHex)) {
    throw new Error('claim signing secret must be 64 hex characters (a 32-byte Ed25519 seed)');
  }
  return Keypair.fromRawEd25519Seed(Buffer.from(secretSeedHex, 'hex'));
}

function requireU32(value: number, name: string): void {
  if (!Number.isInteger(value) || value < 0 || value > U32_MAX) {
    throw new RangeError(`${name} must be a u32 (an integer from 0 to ${U32_MAX}), got ${value}`);
  }
}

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

// Soroban's Address::to_xdr is the XDR of ScVal::Address: 40 bytes for a C… contract, 44 bytes for a G… account.
function addressXdr(address: string, name: string): Uint8Array {
  if (!StrKey.isValidContract(address) && !StrKey.isValidEd25519PublicKey(address)) {
    throw new Error(`${name} must be a C… contract or G… account address`);
  }
  return new Address(address).toScVal().toXDR();
}

export function claimSigningPublicKeyHex(secretSeedHex: string): string {
  return Buffer.from(signingKey(secretSeedHex).rawPublicKey()).toString('hex');
}

export function buildClaimMessage(input: {
  networkPassphrase: string;
  claimIssuer: string;
  identity: string;
  topic: number;
  nonce: number;
  claimData: Uint8Array;
}): Uint8Array {
  requireU32(input.topic, 'topic');
  requireU32(input.nonce, 'nonce');
  const networkId = createHash('sha256').update(input.networkPassphrase, 'utf8').digest();
  return new Uint8Array(
    Buffer.concat([
      Buffer.from([CLAIM_MESSAGE_DOMAIN]),
      networkId,
      addressXdr(input.claimIssuer, 'claimIssuer'),
      addressXdr(input.identity, 'identity'),
      u32be(input.topic),
      u32be(input.nonce),
      input.claimData,
    ]),
  );
}

export function signClaim(input: {
  secretSeedHex: string;
  claimIssuer: string;
  identity: string;
  topic: number;
  nonce: number;
  createdAt: bigint;
  validForDays: number;
  networkPassphrase: string;
}): { readonly data: Uint8Array; readonly signature: Uint8Array } {
  const key = signingKey(input.secretSeedHex);
  if (!Number.isInteger(input.validForDays) || input.validForDays < 1 || input.validForDays > U32_MAX) {
    throw new RangeError(`validForDays must be an integer from 1 to ${U32_MAX}`);
  }
  const validUntil = input.createdAt + BigInt(input.validForDays) * SECONDS_PER_DAY;
  if (input.createdAt < 0n || validUntil > U64_MAX) {
    throw new RangeError('createdAt and valid_until must fit in a u64');
  }
  const data = new Uint8Array(Buffer.concat([u64be(input.createdAt), u64be(validUntil)]));
  const message = buildClaimMessage({
    networkPassphrase: input.networkPassphrase,
    claimIssuer: input.claimIssuer,
    identity: input.identity,
    topic: input.topic,
    nonce: input.nonce,
    claimData: data,
  });
  const signature = new Uint8Array(Buffer.concat([key.rawPublicKey(), key.sign(message)]));
  return { data, signature };
}
