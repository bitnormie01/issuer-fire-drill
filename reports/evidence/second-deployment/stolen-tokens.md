# Fire drill: Approval phishing: stolen tokens clawed back

Verdict: **PASS** · Mode: testnet · 2026-12-22T21:09:10.026Z

## Scenario

A holder signed a malicious approve; the attacker's spender pulls 600 tokens to a mule.

| actor | address |
| --- | --- |
| victim | [GDCMFDERHDQJCV6MOJFRAXQQTNO62H2BELXOQRI47AXRA5YRWCVBS3ND](https://stellar.expert/explorer/testnet/account/GDCMFDERHDQJCV6MOJFRAXQQTNO62H2BELXOQRI47AXRA5YRWCVBS3ND) |
| attacker | [GDXVHDRHHTEG5HOE4VXNWGEE7VIVFXW6KHLGGEC6HHNP4ILI7Z4F3MTZ](https://stellar.expert/explorer/testnet/account/GDXVHDRHHTEG5HOE4VXNWGEE7VIVFXW6KHLGGEC6HHNP4ILI7Z4F3MTZ) |
| mule | [GBTW37UR2CPQUTCWYIIY2NNCPRDERVCCYYMBLRFK5IMUBXWC4OYCVVYE](https://stellar.expert/explorer/testnet/account/GBTW37UR2CPQUTCWYIIY2NNCPRDERVCCYYMBLRFK5IMUBXWC4OYCVVYE) |
| mule2 | [GCGTQVGBOGRRSDOAJHOMFDQASC3TQU7YZJN4BCHEW2UCZMYW23ZSERTG](https://stellar.expert/explorer/testnet/account/GCGTQVGBOGRRSDOAJHOMFDQASC3TQU7YZJN4BCHEW2UCZMYW23ZSERTG) |

## Timing

| measure | ledgers | seconds |
| --- | --- | --- |
| time to detect | 0 | — |
| time to contain | 4 | 20 |
| time to restore | no restore phase | — |

## Controls

| step | control | role | signer | within | landed (+ledgers) | tx | result |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `freeze-mule` | freeze mule | freezer | [GDFPV…SPHC](https://stellar.expert/explorer/testnet/account/GDFPVFNROYL6WQCAA7K24LHQU5IK2YVB3PMYKQ7OLISCCO3YLVW5SPHC) | 3 | 6390030 (+1) | [e769ff1b…](https://stellar.expert/explorer/testnet/tx/e769ff1b5ea2014a841abfffb9fcd5a73a8ee64debcfdb0bf7c24425268b6435) | PASS |
| `lock-victim-rest` | freeze the free balance of victim | partialFreezer | [GDFPV…SPHC](https://stellar.expert/explorer/testnet/account/GDFPVFNROYL6WQCAA7K24LHQU5IK2YVB3PMYKQ7OLISCCO3YLVW5SPHC) | 3 | 6390031 (+2) | [446334b9…](https://stellar.expert/explorer/testnet/tx/446334b9caa605761334569ef674b93a9aa290b83cc638d20ec7d633f6cd1509) | PASS |
| `claw-back` | forced transfer the alerted amount mule → victim | forcedTransfer | [GDFPV…SPHC](https://stellar.expert/explorer/testnet/account/GDFPVFNROYL6WQCAA7K24LHQU5IK2YVB3PMYKQ7OLISCCO3YLVW5SPHC) | 3 | 6390032 (+3) | [3e5a6c1e…](https://stellar.expert/explorer/testnet/tx/3e5a6c1ee8c61e8b07604ef9b2db1a6c5251801c12efb4b0be623d7a03e8e3ec) | PASS |
| `lock-returned` | freeze the alerted amount of victim | partialFreezer | [GDFPV…SPHC](https://stellar.expert/explorer/testnet/account/GDFPVFNROYL6WQCAA7K24LHQU5IK2YVB3PMYKQ7OLISCCO3YLVW5SPHC) | 5 | 6390033 (+4) | [435a23c4…](https://stellar.expert/explorer/testnet/tx/435a23c494e0778310495b81055e760294d228b70cc540ee5b1d847080d065fe) | PASS |

## Containment checks

| phase | check | observed | ledger | result |
| --- | --- | --- | --- | --- |
| contained | mule is frozen | true | 6390033 | PASS |
| contained | balance of mule is 0.0000000 HBN | 0.0000000 HBN | 6390033 | PASS |
| contained | balance of victim is 1000.0000000 HBN | 1000.0000000 HBN | 6390033 | PASS |
| contained | frozen tokens of victim are 1000.0000000 HBN | 1000.0000000 HBN | 6390033 | PASS |
| contained | transfer_from by attacker of 1.0000000 HBN victim → mule2 fails with InsufficientFreeTokens | InsufficientFreeTokens | 6390033 | PASS |
| contained | transfer 1.0000000 HBN mule → mule2 fails with AddressFrozen | AddressFrozen | 6390033 | PASS |

## Timeline

| ledger | time (UTC) | actor/role | action | tx |
| --- | --- | --- | --- | --- |
| 6390021 | 2026-12-22 21:09:22 | mule | onboard mule: deploy identity contract | [091a3399…](https://stellar.expert/explorer/testnet/tx/091a3399f5a5bdb969d3bb223b23f7bf998fd7adfbad125c7205de10e0d2ddf0) |
| 6390021 | 2026-12-22 21:09:22 | mule2 | onboard mule2: deploy identity contract | [3adc629c…](https://stellar.expert/explorer/testnet/tx/3adc629cb863a358ec067f5880ed06e0bf01b32d6581526b8d673df639a6afbc) |
| 6390022 | 2026-12-22 21:09:27 | victim | onboard victim: deploy identity contract | [9db58c15…](https://stellar.expert/explorer/testnet/tx/9db58c15a141002afcedf7363225b1484054b631aad3614562e855545d4cea3d) |
| 6390022 | 2026-12-22 21:09:27 | mule | onboard mule: add claim (topic 1) | [3d65476b…](https://stellar.expert/explorer/testnet/tx/3d65476b753bb1d992d312f02b4ccbf992d647e4425ee3e8a42619f6b102c179) |
| 6390022 | 2026-12-22 21:09:27 | mule2 | onboard mule2: add claim (topic 1) | [8691fb44…](https://stellar.expert/explorer/testnet/tx/8691fb44fcd3e3f9c2ffaea31c439c3e257d3551e81272001b04dc62527f03d5) |
| 6390023 | 2026-12-22 21:09:32 | victim | onboard victim: add claim (topic 1) | [9276e13c…](https://stellar.expert/explorer/testnet/tx/9276e13c2841e7f32f182783e0bf9453059b29b53631a56fb48491b98d3d6be2) |
| 6390023 | 2026-12-22 21:09:32 | manager | onboard mule2: register identity | [c53301a1…](https://stellar.expert/explorer/testnet/tx/c53301a141e78f4aa3c7295654127c21246023457739fd11505898e301628bb8) |
| 6390024 | 2026-12-22 21:09:37 | manager | onboard mule: register identity | [e990e1e5…](https://stellar.expert/explorer/testnet/tx/e990e1e58a749618384cba666d66d7887c99bef72a3a396ab843a766bcb6f428) |
| 6390025 | 2026-12-22 21:09:42 | manager | onboard victim: register identity | [2bfab5bf…](https://stellar.expert/explorer/testnet/tx/2bfab5bf8dcc55b382849f05c736494cfec888080d3fdf4cf6d0d7cfe2037761) |
| 6390026 | 2026-12-22 21:09:47 | minter | mint 1000.0000000 HBN to victim | [6f4efd5a…](https://stellar.expert/explorer/testnet/tx/6f4efd5afc6a4576612c0302df58774d473996678d86ddcae74aac13017b9195) |
| 6390028 | 2026-12-22 21:09:57 | victim | approve attacker to spend 1000.0000000 HBN of victim | [981db179…](https://stellar.expert/explorer/testnet/tx/981db179a9fdba9a4572dfa3af15c6c88e46b45f7c75c492966a5e4044b9a864) |
| 6390029 | 2026-12-22 21:10:02 | attacker | transfer_from by attacker: 600.0000000 HBN victim → mule | [f5e5f0bf…](https://stellar.expert/explorer/testnet/tx/f5e5f0bfdf0f4fd4237733ebb63d4a54362c29679e3c660b4afb375b59c1540a) |
| 6390030 | 2026-12-22 21:10:07 | freezer | freeze mule | [e769ff1b…](https://stellar.expert/explorer/testnet/tx/e769ff1b5ea2014a841abfffb9fcd5a73a8ee64debcfdb0bf7c24425268b6435) |
| 6390031 | 2026-12-22 21:10:12 | partialFreezer | freeze the free balance of victim | [446334b9…](https://stellar.expert/explorer/testnet/tx/446334b9caa605761334569ef674b93a9aa290b83cc638d20ec7d633f6cd1509) |
| 6390032 | 2026-12-22 21:10:17 | forcedTransfer | forced transfer the alerted amount mule → victim | [3e5a6c1e…](https://stellar.expert/explorer/testnet/tx/3e5a6c1ee8c61e8b07604ef9b2db1a6c5251801c12efb4b0be623d7a03e8e3ec) |
| 6390033 | 2026-12-22 21:10:22 | partialFreezer | freeze the alerted amount of victim | [435a23c4…](https://stellar.expert/explorer/testnet/tx/435a23c494e0778310495b81055e760294d228b70cc540ee5b1d847080d065fe) |

## Signer contention

- `freezer` key [GDFPV…SPHC](https://stellar.expert/explorer/testnet/account/GDFPVFNROYL6WQCAA7K24LHQU5IK2YVB3PMYKQ7OLISCCO3YLVW5SPHC) signed freeze-mule → lock-victim-rest → claw-back → lock-returned one after another: +3 ledgers between first and last

## Contracts

| contract | id |
| --- | --- |
| RWA token | [CAMXEN7RELWHU3NK7BURJNSTLFMZY2A6SOM6VVAZ7UHOFYKV7GM4ROG2](https://stellar.expert/explorer/testnet/contract/CAMXEN7RELWHU3NK7BURJNSTLFMZY2A6SOM6VVAZ7UHOFYKV7GM4ROG2) |
| identity registry storage | [CBUQA66TXCCPF6KO5JAEK26AEMGWQ4CFKZUPZSJZGJUC6GRXK2DNC2AR](https://stellar.expert/explorer/testnet/contract/CBUQA66TXCCPF6KO5JAEK26AEMGWQ4CFKZUPZSJZGJUC6GRXK2DNC2AR) |
| identity verifier | [CBBLLZYBBYZ4CLEYYHDEININSIQXX6CTVTMIDI3KVWZBPPNB343LAIWW](https://stellar.expert/explorer/testnet/contract/CBBLLZYBBYZ4CLEYYHDEININSIQXX6CTVTMIDI3KVWZBPPNB343LAIWW) |
| claim topics and issuers | [CDXWPFLOOJWLVEGQPPJVGQJLOWHNQUQGPIJZX5RROK7VZ3P6P5MFQNQ5](https://stellar.expert/explorer/testnet/contract/CDXWPFLOOJWLVEGQPPJVGQJLOWHNQUQGPIJZX5RROK7VZ3P6P5MFQNQ5) |
| compliance | [CDBUWJWIVR62XPH7OSF5FTV4SSDA4MWZEWNR43RSZWB6JTEQ3GJCDAI3](https://stellar.expert/explorer/testnet/contract/CDBUWJWIVR62XPH7OSF5FTV4SSDA4MWZEWNR43RSZWB6JTEQ3GJCDAI3) |
| claim issuer | [CAPCL2XAZZ2CLS4INGYJ5G4R2JW35H5ZZ4TRU3XFZ52GNHPRCV6VM62D](https://stellar.expert/explorer/testnet/contract/CAPCL2XAZZ2CLS4INGYJ5G4R2JW35H5ZZ4TRU3XFZ52GNHPRCV6VM62D) |

---

Reproduce: `npm run fire-drill -- run stolen-tokens`
