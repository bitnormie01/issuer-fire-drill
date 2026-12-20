# Fire drill: Compromised integration: halt, seize, resume

Verdict: **PASS** · Mode: testnet · 2026-12-20T18:42:29.465Z

## Scenario

An integration holding a holder's key drains 900 tokens to an exploiter wallet. The issuer pauses the token, seizes the tokens back while paused, verifies nobody can transfer, then resumes.

| actor | address |
| --- | --- |
| holderA | [GBD6X2GSVLVM5DXGIVBMSVOPHQPBXBDSZFN7ANR737PL36O3WTI5CUCL](https://stellar.expert/explorer/testnet/account/GBD6X2GSVLVM5DXGIVBMSVOPHQPBXBDSZFN7ANR737PL36O3WTI5CUCL) |
| holderB | [GDOHVE6GXMJDQS2D75BJMU3PU2JGFLXFUEDT2X3JWB56QJSBR3TPQDWR](https://stellar.expert/explorer/testnet/account/GDOHVE6GXMJDQS2D75BJMU3PU2JGFLXFUEDT2X3JWB56QJSBR3TPQDWR) |
| exploiter | [GB3DRVROKZ43P422EROEP2YPZULG63FQGS5WCQ2PRK5OZON7WJS5FHE7](https://stellar.expert/explorer/testnet/account/GB3DRVROKZ43P422EROEP2YPZULG63FQGS5WCQ2PRK5OZON7WJS5FHE7) |

## Timing

| measure | ledgers | seconds |
| --- | --- | --- |
| time to detect | 0 | — |
| time to contain | 2 | 10 |
| time to restore | 4 | 20 |

## Controls

| step | control | role | signer | within | landed (+ledgers) | tx | result |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `halt` | pause the token | pauser | [GCDKM…TCZ3](https://stellar.expert/explorer/testnet/account/GCDKMBQTGEIRBYP52B3RANEC56DHT2S27ZRNJMSJN3DCMOYYIEZKTCZ3) | 3 | 6353714 (+1) | [da701860…](https://stellar.expert/explorer/testnet/tx/da701860b502a4edaa5c19b69382ac7d7826c33de61bec3fec23d99e5e7b4fd1) | PASS |
| `seize` | forced transfer 900.0000000 FDT exploiter → holderA | forcedTransfer | [GAQIT…VDDV](https://stellar.expert/explorer/testnet/account/GAQIT5I56SALZJ7VVBLENPUKQXZ7FVPGK7V6PKQNNJV5YCGIW2XHVDDV) | 4 | 6353715 (+2) | [01e613cd…](https://stellar.expert/explorer/testnet/tx/01e613cde07654ce6ca49a37158224357627da3163a1334c52725e132f5d8e08) | PASS |
| `resume` (restore) | unpause the token | pauser | [GCDKM…TCZ3](https://stellar.expert/explorer/testnet/account/GCDKMBQTGEIRBYP52B3RANEC56DHT2S27ZRNJMSJN3DCMOYYIEZKTCZ3) | 3 | 6353717 (+2) | [9befde17…](https://stellar.expert/explorer/testnet/tx/9befde171b20d0dae6b13140fcc23dd7cb81386c2217c92982f05f6178ffdf6f) | PASS |

## Containment checks

| phase | check | observed | ledger | result |
| --- | --- | --- | --- | --- |
| contained | token is paused | true | 6353715 | PASS |
| contained | transfer 1.0000000 FDT holderB → holderA fails with EnforcedPause | EnforcedPause | 6353715 | PASS |
| contained | transfer 1.0000000 FDT exploiter → holderB fails with EnforcedPause | EnforcedPause | 6353715 | PASS |
| contained | balance of exploiter is 0.0000000 FDT | 0.0000000 FDT | 6353715 | PASS |
| contained | balance of holderA is 1000.0000000 FDT | 1000.0000000 FDT | 6353715 | PASS |
| restored | token is not paused | false | 6353717 | PASS |
| restored | transfer 1.0000000 FDT holderB → holderA succeeds | allowed | 6353717 | PASS |

## Timeline

| ledger | time (UTC) | actor/role | action | tx |
| --- | --- | --- | --- | --- |
| 6353704 | 2026-12-20 18:42:56 | holderA | onboard holderA: deploy identity contract | [2ec4b1f1…](https://stellar.expert/explorer/testnet/tx/2ec4b1f107c46266fe9d43f64ac260b3f92bcebc287859569f7be37608e1d6c5) |
| 6353704 | 2026-12-20 18:42:56 | holderB | onboard holderB: deploy identity contract | [a5f71565…](https://stellar.expert/explorer/testnet/tx/a5f715653e6fc57556c31e8f5455df22fe827df67348730197052efea0779d88) |
| 6353704 | 2026-12-20 18:42:56 | exploiter | onboard exploiter: deploy identity contract | [1392f48b…](https://stellar.expert/explorer/testnet/tx/1392f48b71fc93c211f42a6af807c2dfa22c42db0d217cf6677d40cb97ec3ce9) |
| 6353705 | 2026-12-20 18:43:01 | holderA | onboard holderA: add claim (topic 1) | [aa8586f9…](https://stellar.expert/explorer/testnet/tx/aa8586f9ea18a95e8dbebf47ad8760580f1a3c4e956cbec4f7513932deb83113) |
| 6353705 | 2026-12-20 18:43:01 | holderB | onboard holderB: add claim (topic 1) | [351a398a…](https://stellar.expert/explorer/testnet/tx/351a398a77382a88ff9517f164f0524c958d2ea57532568b9fbf734ca11ee7bb) |
| 6353705 | 2026-12-20 18:43:01 | exploiter | onboard exploiter: add claim (topic 1) | [32784cca…](https://stellar.expert/explorer/testnet/tx/32784cca15f0f03d7f9ea73476fa8e9d59a96acd596174b1109fd9a5d6d9b212) |
| 6353706 | 2026-12-20 18:43:06 | manager | onboard exploiter: register identity | [a6110e41…](https://stellar.expert/explorer/testnet/tx/a6110e4143263eb536cde4d955b6c569d42a527ea9883271754167f39f9a4dfd) |
| 6353707 | 2026-12-20 18:43:11 | manager | onboard holderA: register identity | [147bf20f…](https://stellar.expert/explorer/testnet/tx/147bf20f494e55c278d5ee7b1e1896ba5f3e35e0162913196ad9ea0df1311ac3) |
| 6353708 | 2026-12-20 18:43:16 | manager | onboard holderB: register identity | [7c88c271…](https://stellar.expert/explorer/testnet/tx/7c88c2713d0f95004ed449bcbe92a2736308deb16931f85d591e1db93cfdd4a7) |
| 6353710 | 2026-12-20 18:43:26 | minter | mint 1000.0000000 FDT to holderA | [b7eaeeda…](https://stellar.expert/explorer/testnet/tx/b7eaeedac36ea3a183d4ebb7a02eee70a41a3cfed98bfa120c78d65ac4d8c57f) |
| 6353711 | 2026-12-20 18:43:31 | minter | mint 1000.0000000 FDT to holderB | [9b30a947…](https://stellar.expert/explorer/testnet/tx/9b30a9477aa68d117fbfba2dfd82b48736e07ff310506949a409b1d207374b3c) |
| 6353713 | 2026-12-20 18:43:41 | holderA | transfer 900.0000000 FDT holderA → exploiter | [0bb56679…](https://stellar.expert/explorer/testnet/tx/0bb5667901966fdc915dad7d524e5c0cb096df6aaabdbb97fe163241a2de3066) |
| 6353714 | 2026-12-20 18:43:46 | pauser | pause the token | [da701860…](https://stellar.expert/explorer/testnet/tx/da701860b502a4edaa5c19b69382ac7d7826c33de61bec3fec23d99e5e7b4fd1) |
| 6353715 | 2026-12-20 18:43:51 | forcedTransfer | forced transfer 900.0000000 FDT exploiter → holderA | [01e613cd…](https://stellar.expert/explorer/testnet/tx/01e613cde07654ce6ca49a37158224357627da3163a1334c52725e132f5d8e08) |
| 6353717 | 2026-12-20 18:44:01 | pauser | unpause the token | [9befde17…](https://stellar.expert/explorer/testnet/tx/9befde171b20d0dae6b13140fcc23dd7cb81386c2217c92982f05f6178ffdf6f) |

## Signer contention

None.

## Contracts

| contract | id |
| --- | --- |
| RWA token | [CAFOEDTVFD3VTTKQDKN3TGVJQ7IPKFBCQTLSYJAESJDMLVNF7HW3PYUO](https://stellar.expert/explorer/testnet/contract/CAFOEDTVFD3VTTKQDKN3TGVJQ7IPKFBCQTLSYJAESJDMLVNF7HW3PYUO) |
| identity registry storage | [CATGM72CFMDIPWBBNURSCM334YKJ3GI4CIKDAWACULSOGTO6YEAPMZ3S](https://stellar.expert/explorer/testnet/contract/CATGM72CFMDIPWBBNURSCM334YKJ3GI4CIKDAWACULSOGTO6YEAPMZ3S) |
| identity verifier | [CBDC3JXTH6EIDUSIOR3EX3AXAODDKIBE7VO45FJENIMIUBYRDSJ5VQVD](https://stellar.expert/explorer/testnet/contract/CBDC3JXTH6EIDUSIOR3EX3AXAODDKIBE7VO45FJENIMIUBYRDSJ5VQVD) |
| claim topics and issuers | [CAEFZZB37AG25PALXOR5P4R5KUXPSAGRL5SNYLN2S52XTV5Y42RSQXTS](https://stellar.expert/explorer/testnet/contract/CAEFZZB37AG25PALXOR5P4R5KUXPSAGRL5SNYLN2S52XTV5Y42RSQXTS) |
| compliance | [CAZE5VRGUDB4PLIPE4ZVCHCPP3VLTKEQ545VYAYWSSHIXHAE6Z3UV25Y](https://stellar.expert/explorer/testnet/contract/CAZE5VRGUDB4PLIPE4ZVCHCPP3VLTKEQ545VYAYWSSHIXHAE6Z3UV25Y) |
| claim issuer | [CAHLTG36VZ4IXO5FCXIRCR53ALYOESTAQYA6PJUC2E3QQBGN35FRIHVT](https://stellar.expert/explorer/testnet/contract/CAHLTG36VZ4IXO5FCXIRCR53ALYOESTAQYA6PJUC2E3QQBGN35FRIHVT) |

---

Reproduce: `npm run fire-drill -- run emergency-halt`
