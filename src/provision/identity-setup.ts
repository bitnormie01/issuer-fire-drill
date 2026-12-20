import type { Keypair } from '@stellar/stellar-sdk';
import type { ChainPort, TxReceipt } from '../core/chain-port.js';
import { addressVal, bytesVal, u32Val, u32VecVal } from '../core/scval.js';
import { claimSigningPublicKeyHex } from '../identity/claims.js';

export interface ClaimIssuerSetup {
  readonly claimIssuer: string;
  readonly identityWasmHash: string;
  readonly receipts: readonly TxReceipt[];
}

// Spec §9 step 7: the drill's own claim issuer, trusted by the CTI and holding the drill's claim-signing key.
export async function setupClaimIssuer(input: {
  chain: ChainPort;
  admin: Keypair;
  manager: Keypair;
  ctiId: string;
  claimSigningSecretHex: string;
  claimIssuerWasm: Uint8Array;
  identityWasm: Uint8Array;
  claimTopics: readonly number[];
}): Promise<ClaimIssuerSetup> {
  const { chain, admin, manager, ctiId } = input;
  // Validates the seed before any transaction; allow_key takes the raw 32-byte Ed25519 public key.
  const publicKey = Buffer.from(claimSigningPublicKeyHex(input.claimSigningSecretHex), 'hex');

  // 1. Upload both example wasms (the identity wasm is deployed later, once per onboarded actor).
  const claimIssuerWasmHash = await chain.uploadWasm(admin, input.claimIssuerWasm);
  const identityWasmHash = await chain.uploadWasm(admin, input.identityWasm);

  // 2. Deploy the claim issuer, owned by the admin.
  const deployed = await chain.deployContract(admin, claimIssuerWasmHash, [addressVal(admin.publicKey())]);
  const claimIssuer = deployed.contractId;

  // 3 and 4 use different signers, so they run concurrently.
  const trusted = chain.invoke(manager, {
    contractId: ctiId,
    method: 'add_trusted_issuer',
    args: [addressVal(claimIssuer), u32VecVal(input.claimTopics), addressVal(manager.publicKey())],
  });
  const allowed = (async (): Promise<TxReceipt[]> => {
    const receipts: TxReceipt[] = [];
    for (const topic of input.claimTopics) {
      receipts.push(
        await chain.invoke(admin, {
          contractId: claimIssuer,
          method: 'allow_key',
          args: [bytesVal(publicKey), addressVal(ctiId), u32Val(topic)],
        }),
      );
    }
    return receipts;
  })();
  const [trustReceipt, allowReceipts] = await Promise.all([trusted, allowed]);
  return { claimIssuer, identityWasmHash, receipts: [deployed.receipt, trustReceipt, ...allowReceipts] };
}
