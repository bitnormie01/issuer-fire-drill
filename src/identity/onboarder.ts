import type { Keypair } from '@stellar/stellar-sdk';
import type { ChainPort } from '../core/chain-port.js';
import { addressVal, bytesVal, countryProfilesVal, stringVal, u32Val } from '../core/scval.js';
import type { Deployment } from '../core/types.js';
import type { LabeledReceipt, Onboarder } from '../engine/runner.js';
import { claimSigningPublicKeyHex, signClaim } from './claims.js';

const ED25519_CLAIM_SCHEME = 101;
const CLAIM_URI = 'fire-drill://kyc';
const CLAIM_VALID_FOR_DAYS = 7;
// created_at is back-dated one minute so a ledger clock slightly behind ours still accepts the claim.
const CLOCK_SKEW_SECONDS = 60;

// Onboards a drill actor the way a Wizard dev deployment expects (spec §5.5, D19): the actor deploys its own
// identity contract and signs its own add_claim (one per claim topic, signed with the drill's claim key);
// only the IRS registration is signed by the manager.
export class WizardDevClaimsOnboarder implements Onboarder {
  private readonly chain: ChainPort;
  private readonly deployment: Deployment;
  private readonly manager: Keypair;
  private readonly now: () => Date;
  // A private field: never enumerable, serialized or shown by util.inspect.
  readonly #claimSigningSecretHex: string;

  constructor(options: {
    chain: ChainPort;
    deployment: Deployment;
    manager: Keypair;
    claimSigningSecretHex: string;
    now: () => Date;
  }) {
    // Fails fast on a malformed seed; the error message never contains the secret.
    claimSigningPublicKeyHex(options.claimSigningSecretHex);
    this.chain = options.chain;
    this.deployment = options.deployment;
    this.manager = options.manager;
    this.now = options.now;
    this.#claimSigningSecretHex = options.claimSigningSecretHex;
  }

  async onboard(actor: Keypair): Promise<readonly LabeledReceipt[]> {
    const { contracts, onboarding, networkPassphrase } = this.deployment;
    const address = actor.publicKey();
    const receipts: LabeledReceipt[] = [];

    // 1. The actor deploys its identity contract, owned by itself.
    const deployed = await this.chain.deployContract(actor, onboarding.identityWasmHash, [addressVal(address)]);
    const identity = deployed.contractId;
    receipts.push({ label: 'deploy identity contract', signer: 'actor', receipt: deployed.receipt });

    // 2. One Wizard-format signed claim per topic, added by the actor (add_claim is only_owner).
    const createdAt = BigInt(Math.floor(this.now().getTime() / 1000) - CLOCK_SKEW_SECONDS);
    for (const topic of onboarding.claimTopics) {
      const claim = signClaim({
        secretSeedHex: this.#claimSigningSecretHex,
        claimIssuer: contracts.claimIssuer,
        identity,
        topic,
        nonce: 0,
        createdAt,
        validForDays: CLAIM_VALID_FOR_DAYS,
        networkPassphrase,
      });
      const receipt = await this.chain.invoke(actor, {
        contractId: identity,
        method: 'add_claim',
        args: [
          u32Val(topic),
          u32Val(ED25519_CLAIM_SCHEME),
          addressVal(contracts.claimIssuer),
          bytesVal(claim.signature),
          bytesVal(claim.data),
          stringVal(CLAIM_URI),
        ],
      });
      receipts.push({ label: `add claim (topic ${topic})`, signer: 'actor', receipt });
    }

    // 3. The manager registers the identity and its country profile in the identity registry storage.
    const registered = await this.chain.invoke(this.manager, {
      contractId: contracts.identityRegistryStorage,
      method: 'add_identity_country_data',
      args: [
        addressVal(address),
        addressVal(identity),
        countryProfilesVal(onboarding.countryCode),
        addressVal(this.manager.publicKey()),
      ],
    });
    receipts.push({ label: 'register identity', signer: 'manager', receipt: registered });
    return receipts;
  }
}
