# Fire drill: Approval phishing: stolen tokens clawed back

Verdict: **PASS** · Mode: testnet · 2026-12-22T21:27:19.988Z

## Scenario

A holder signed a malicious approve; the attacker's spender pulls 600 tokens to a mule.

| actor | address |
| --- | --- |
| victim | [GAT6B6DWPDDZCH7E6ZT3IEM7MV6LVX6ERMWJOES3AIKCGN4F6PMCXHUS](https://stellar.expert/explorer/testnet/account/GAT6B6DWPDDZCH7E6ZT3IEM7MV6LVX6ERMWJOES3AIKCGN4F6PMCXHUS) |
| attacker | [GARXGCP72M5KEGTWPGLGTM4HMLABL73VZB2SMDIV7HRYE5JOQTZ5V3LZ](https://stellar.expert/explorer/testnet/account/GARXGCP72M5KEGTWPGLGTM4HMLABL73VZB2SMDIV7HRYE5JOQTZ5V3LZ) |
| mule | [GDQY5XVDCZFJFO2WVOMQVP5KYKIJNGNQLIJMKCVON7QDXEIQ7V4JI2LM](https://stellar.expert/explorer/testnet/account/GDQY5XVDCZFJFO2WVOMQVP5KYKIJNGNQLIJMKCVON7QDXEIQ7V4JI2LM) |
| mule2 | [GAONSKMXTC4MQ3R4F3XAMKPYUZQ3I7KU5NFTJNLQ5NJ4DM5KV24ANNOK](https://stellar.expert/explorer/testnet/account/GAONSKMXTC4MQ3R4F3XAMKPYUZQ3I7KU5NFTJNLQ5NJ4DM5KV24ANNOK) |

## Timing

| measure | ledgers | seconds |
| --- | --- | --- |
| time to detect | 0 | — |
| time to contain | 2 | 10 |
| time to restore | no restore phase | — |

## Controls

| step | control | role | signer | within | landed (+ledgers) | tx | result |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `freeze-mule` | freeze mule | freezer | [GDT3A…GVA6](https://stellar.expert/explorer/testnet/account/GDT3AF4UMJEUGDDPIRWHRUFDDO6DTHYXVNZCHX6RTBJUY5XIAY6KGVA6) | 3 | 6390247 (+1) | [42db95d0…](https://stellar.expert/explorer/testnet/tx/42db95d06f053f58a528e037b80489e4de4001b01381fd75e8303a365fb52c2f) | PASS |
| `lock-victim-rest` | freeze the free balance of victim | partialFreezer | [GA6MW…MZAG](https://stellar.expert/explorer/testnet/account/GA6MW3XD5TPPCE5XYORBIBJHVZ5K6ZLWJHWVRQG35DEAOL3ISESXMZAG) | 3 | 6390247 (+1) | [91f19fc7…](https://stellar.expert/explorer/testnet/tx/91f19fc75c44cdb3aaffb5c66bbac78010322246b31f6e0b183e6c0dd3a6dbcd) | PASS |
| `claw-back` | forced transfer the alerted amount mule → victim | forcedTransfer | [GA5YY…HPOE](https://stellar.expert/explorer/testnet/account/GA5YYUUPF53FZ7YLWHOHTNQI5QGS2PZFZYG45ADYUFRDT54HQHIHHPOE) | 3 | 6390247 (+1) | [3af9acb6…](https://stellar.expert/explorer/testnet/tx/3af9acb6766964edff3af941fc74680df4bf3b0bbcd69f39ca7eb8d76858c983) | PASS |
| `lock-returned` | freeze the alerted amount of victim | partialFreezer | [GA6MW…MZAG](https://stellar.expert/explorer/testnet/account/GA6MW3XD5TPPCE5XYORBIBJHVZ5K6ZLWJHWVRQG35DEAOL3ISESXMZAG) | 5 | 6390248 (+2) | [af3c28dd…](https://stellar.expert/explorer/testnet/tx/af3c28dd99e3f7cccd185b98d1098e28ad2044a33643a6e6e2f406508b5f4347) | PASS |

## Containment checks

| phase | check | observed | ledger | result |
| --- | --- | --- | --- | --- |
| contained | mule is frozen | true | 6390248 | PASS |
| contained | balance of mule is 0.0000000 FDT | 0.0000000 FDT | 6390248 | PASS |
| contained | balance of victim is 1000.0000000 FDT | 1000.0000000 FDT | 6390248 | PASS |
| contained | frozen tokens of victim are 1000.0000000 FDT | 1000.0000000 FDT | 6390248 | PASS |
| contained | transfer_from by attacker of 1.0000000 FDT victim → mule2 fails with InsufficientFreeTokens | InsufficientFreeTokens | 6390248 | PASS |
| contained | transfer 1.0000000 FDT mule → mule2 fails with AddressFrozen | AddressFrozen | 6390248 | PASS |

## Timeline

| ledger | time (UTC) | actor/role | action | tx |
| --- | --- | --- | --- | --- |
| 6390239 | 2026-12-22 21:27:32 | victim | onboard victim: deploy identity contract | [f017335b…](https://stellar.expert/explorer/testnet/tx/f017335b489cb4aee308f6b4d5a51ab1a870c2ea86c0b06748a2d88121c39a4d) |
| 6390239 | 2026-12-22 21:27:32 | mule | onboard mule: deploy identity contract | [44fb15e9…](https://stellar.expert/explorer/testnet/tx/44fb15e915abe057fcc633bed7843bf8a28cf4311f9bd38d0712a7286b7f4fa4) |
| 6390239 | 2026-12-22 21:27:32 | mule2 | onboard mule2: deploy identity contract | [40a265b8…](https://stellar.expert/explorer/testnet/tx/40a265b85db05683b847f7e7cc4d48036404553712b1d9532c9b4d6675352ab6) |
| 6390240 | 2026-12-22 21:27:37 | victim | onboard victim: add claim (topic 1) | [04b0b322…](https://stellar.expert/explorer/testnet/tx/04b0b322ce512368acfee9c35be77f22681cfeb5986eb7717655afd11a3d74f2) |
| 6390240 | 2026-12-22 21:27:37 | mule | onboard mule: add claim (topic 1) | [276bff50…](https://stellar.expert/explorer/testnet/tx/276bff5084ea5844621b15cd1bf92634699b4c56c4e50407d7fb49d9dee3add7) |
| 6390240 | 2026-12-22 21:27:37 | mule2 | onboard mule2: add claim (topic 1) | [8c1ce1bf…](https://stellar.expert/explorer/testnet/tx/8c1ce1bf62db20ef518609853487e65d44d2eb37364b325f465e9cf4eaf7ea82) |
| 6390241 | 2026-12-22 21:27:42 | manager | onboard mule2: register identity | [fa489e8d…](https://stellar.expert/explorer/testnet/tx/fa489e8da37b269e9412b0d52af924363d2a5cd9557913217cb1e3339d7509cf) |
| 6390242 | 2026-12-22 21:27:47 | manager | onboard mule: register identity | [9c35acda…](https://stellar.expert/explorer/testnet/tx/9c35acdabb4437794f1cd7965993e30201813939c19a9c5bf9b77a76ae9e1a39) |
| 6390243 | 2026-12-22 21:27:52 | manager | onboard victim: register identity | [d51ec678…](https://stellar.expert/explorer/testnet/tx/d51ec678d08c061570d2643265d70965dc71244f5f296c45de694c87076d5e1d) |
| 6390244 | 2026-12-22 21:27:57 | minter | mint 1000.0000000 FDT to victim | [f7e6b400…](https://stellar.expert/explorer/testnet/tx/f7e6b4006b2d8e081800d35cf426c8abf03ff20a902f9eafafc55e80b124d7ee) |
| 6390245 | 2026-12-22 21:28:02 | victim | approve attacker to spend 1000.0000000 FDT of victim | [893738e8…](https://stellar.expert/explorer/testnet/tx/893738e8434dff8a904887e9101c85562ba917adf59fd1a33207eaa3ee7ed18f) |
| 6390246 | 2026-12-22 21:28:07 | attacker | transfer_from by attacker: 600.0000000 FDT victim → mule | [700fde67…](https://stellar.expert/explorer/testnet/tx/700fde67bec75697a624254f328f2bd146e92eaafa1f8c97f3fdcb41ecd7673d) |
| 6390247 | 2026-12-22 21:28:12 | freezer | freeze mule | [42db95d0…](https://stellar.expert/explorer/testnet/tx/42db95d06f053f58a528e037b80489e4de4001b01381fd75e8303a365fb52c2f) |
| 6390247 | 2026-12-22 21:28:12 | partialFreezer | freeze the free balance of victim | [91f19fc7…](https://stellar.expert/explorer/testnet/tx/91f19fc75c44cdb3aaffb5c66bbac78010322246b31f6e0b183e6c0dd3a6dbcd) |
| 6390247 | 2026-12-22 21:28:12 | forcedTransfer | forced transfer the alerted amount mule → victim | [3af9acb6…](https://stellar.expert/explorer/testnet/tx/3af9acb6766964edff3af941fc74680df4bf3b0bbcd69f39ca7eb8d76858c983) |
| 6390248 | 2026-12-22 21:28:17 | partialFreezer | freeze the alerted amount of victim | [af3c28dd…](https://stellar.expert/explorer/testnet/tx/af3c28dd99e3f7cccd185b98d1098e28ad2044a33643a6e6e2f406508b5f4347) |

## Signer contention

- `partialFreezer` key [GA6MW…MZAG](https://stellar.expert/explorer/testnet/account/GA6MW3XD5TPPCE5XYORBIBJHVZ5K6ZLWJHWVRQG35DEAOL3ISESXMZAG) signed lock-victim-rest → lock-returned one after another: +1 ledgers between first and last

## Contracts

| contract | id |
| --- | --- |
| RWA token | [CA7MOKWB5UQNCOJ7FI46A64CRFWWPH4VQMOWU2O4DTTIVQCB77OJOAD3](https://stellar.expert/explorer/testnet/contract/CA7MOKWB5UQNCOJ7FI46A64CRFWWPH4VQMOWU2O4DTTIVQCB77OJOAD3) |
| identity registry storage | [CBRGJCCDMAKOXWAN6Z4WMBQR3JLETYJNGGVMLP2JES4QPQ2HL2DCGAWT](https://stellar.expert/explorer/testnet/contract/CBRGJCCDMAKOXWAN6Z4WMBQR3JLETYJNGGVMLP2JES4QPQ2HL2DCGAWT) |
| identity verifier | [CCK2GNYTBSVEPPBJINBUB4UZEUOA7PVFTCBRDWMFH6FPSPSH7RWUXPC5](https://stellar.expert/explorer/testnet/contract/CCK2GNYTBSVEPPBJINBUB4UZEUOA7PVFTCBRDWMFH6FPSPSH7RWUXPC5) |
| claim topics and issuers | [CD7E444OLLQPOLVBBBRY5OUUNQ6II3QM4P33OZPMBJFGY75C7BBJAN6M](https://stellar.expert/explorer/testnet/contract/CD7E444OLLQPOLVBBBRY5OUUNQ6II3QM4P33OZPMBJFGY75C7BBJAN6M) |
| compliance | [CCKKWFJCJ6KR55SV2UMGYSZ7IPCQRCEU6R7RIF3H3O4K4VFNQ5377JKU](https://stellar.expert/explorer/testnet/contract/CCKKWFJCJ6KR55SV2UMGYSZ7IPCQRCEU6R7RIF3H3O4K4VFNQ5377JKU) |
| claim issuer | [CANQFZYACXYD4WJ4WRJDFJKYSWQIK6Z3AB23DBDZN7MWAR3UKO34C2BN](https://stellar.expert/explorer/testnet/contract/CANQFZYACXYD4WJ4WRJDFJKYSWQIK6Z3AB23DBDZN7MWAR3UKO34C2BN) |

---

Reproduce: `npm run fire-drill -- run stolen-tokens`
