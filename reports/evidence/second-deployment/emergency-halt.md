# Fire drill: Compromised integration: halt, seize, resume

Verdict: **PASS** · Mode: testnet · 2026-12-22T21:11:37.762Z

## Scenario

An integration holding a holder's key drains 900 tokens to an exploiter wallet. The issuer pauses the token, seizes the tokens back while paused, verifies nobody can transfer, then resumes.

| actor | address |
| --- | --- |
| holderA | [GDGAPSEE7AWWIA4H3A7MA5SDTCA6S57PMOMTZA4R4XYXHF5CRF4MUVXQ](https://stellar.expert/explorer/testnet/account/GDGAPSEE7AWWIA4H3A7MA5SDTCA6S57PMOMTZA4R4XYXHF5CRF4MUVXQ) |
| holderB | [GDGGH4LJ3QPOVUKPU5MZZXAASI2WKYO7CWYQTUFWPALEXU76SQY75DN5](https://stellar.expert/explorer/testnet/account/GDGGH4LJ3QPOVUKPU5MZZXAASI2WKYO7CWYQTUFWPALEXU76SQY75DN5) |
| exploiter | [GADVW5TSWQHHIBEGOLTMXWZWC2KO4TJFARK2G37LRUJAYBFNJSX7OCGW](https://stellar.expert/explorer/testnet/account/GADVW5TSWQHHIBEGOLTMXWZWC2KO4TJFARK2G37LRUJAYBFNJSX7OCGW) |

## Timing

| measure | ledgers | seconds |
| --- | --- | --- |
| time to detect | 0 | — |
| time to contain | 2 | 10 |
| time to restore | 4 | 20 |

## Controls

| step | control | role | signer | within | landed (+ledgers) | tx | result |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `halt` | pause the token | pauser | [GAJ34…NHO7](https://stellar.expert/explorer/testnet/account/GAJ34PYGZCWL7QQLEW4FPFV6DBVHHOGIHPVZFLLMENI67XF7LDK6NHO7) | 3 | 6390058 (+1) | [3f2cdc50…](https://stellar.expert/explorer/testnet/tx/3f2cdc50e9e97f64a8e39c26715fa248853d47f549a0d2b552541b44b6da6f4c) | PASS |
| `seize` | forced transfer the alerted amount exploiter → holderA | forcedTransfer | [GDFPV…SPHC](https://stellar.expert/explorer/testnet/account/GDFPVFNROYL6WQCAA7K24LHQU5IK2YVB3PMYKQ7OLISCCO3YLVW5SPHC) | 4 | 6390059 (+2) | [609a6dec…](https://stellar.expert/explorer/testnet/tx/609a6decfb966b0a4cf2628d90f8eb7ebe3ff7b05fb43e2fdc20b5dd4d1f5cb8) | PASS |
| `resume` (restore) | unpause the token | pauser | [GAJ34…NHO7](https://stellar.expert/explorer/testnet/account/GAJ34PYGZCWL7QQLEW4FPFV6DBVHHOGIHPVZFLLMENI67XF7LDK6NHO7) | 3 | 6390061 (+2) | [ccd7bb9f…](https://stellar.expert/explorer/testnet/tx/ccd7bb9fa989599cd0772802eda4177dc1c2b4c2652d0961f29209cca871d35b) | PASS |

## Containment checks

| phase | check | observed | ledger | result |
| --- | --- | --- | --- | --- |
| contained | token is paused | true | 6390059 | PASS |
| contained | transfer 1.0000000 HBN holderB → holderA fails with EnforcedPause | EnforcedPause | 6390059 | PASS |
| contained | transfer 1.0000000 HBN exploiter → holderB fails with EnforcedPause | EnforcedPause | 6390059 | PASS |
| contained | balance of exploiter is 0.0000000 HBN | 0.0000000 HBN | 6390059 | PASS |
| contained | balance of holderA is 1000.0000000 HBN | 1000.0000000 HBN | 6390059 | PASS |
| restored | token is not paused | false | 6390061 | PASS |
| restored | transfer 1.0000000 HBN holderB → holderA succeeds | allowed | 6390061 | PASS |

## Timeline

| ledger | time (UTC) | actor/role | action | tx |
| --- | --- | --- | --- | --- |
| 6390050 | 2026-12-22 21:11:47 | holderA | onboard holderA: deploy identity contract | [ca217062…](https://stellar.expert/explorer/testnet/tx/ca217062918d88ffa9f654f5587b831d7e6c94e3d93aca0c636069f9af54184c) |
| 6390050 | 2026-12-22 21:11:47 | holderB | onboard holderB: deploy identity contract | [fe22ced1…](https://stellar.expert/explorer/testnet/tx/fe22ced19f72d7ea6761e77f02e5ffc108d8e69ad95e68e4eb3f3d4b8b23a910) |
| 6390050 | 2026-12-22 21:11:47 | exploiter | onboard exploiter: deploy identity contract | [736e0bb7…](https://stellar.expert/explorer/testnet/tx/736e0bb7e61261d2800fbc29e4dcf323fee96ed8991e7f977eb0d15c5dc46f2f) |
| 6390051 | 2026-12-22 21:11:52 | holderA | onboard holderA: add claim (topic 1) | [64757717…](https://stellar.expert/explorer/testnet/tx/6475771784e4b970deb5273ce53e1f804fed872ff114db4dadead0e7198cbaad) |
| 6390051 | 2026-12-22 21:11:52 | holderB | onboard holderB: add claim (topic 1) | [9138ebff…](https://stellar.expert/explorer/testnet/tx/9138ebff4f5e3dd3968aabaeb1dad78d5d64beb1e53f3d70a8cb9058538726ad) |
| 6390051 | 2026-12-22 21:11:52 | exploiter | onboard exploiter: add claim (topic 1) | [34c8f7c3…](https://stellar.expert/explorer/testnet/tx/34c8f7c3066970b17f5242bc0a10bb993f8496d5b9ede662858ad564bfadbbf6) |
| 6390052 | 2026-12-22 21:11:57 | manager | onboard holderA: register identity | [c3f9187b…](https://stellar.expert/explorer/testnet/tx/c3f9187b9c58def3cddcc26f123ab8ce236a3cec9c4d531bb0c9fd431cd99553) |
| 6390053 | 2026-12-22 21:12:02 | manager | onboard holderB: register identity | [5029a049…](https://stellar.expert/explorer/testnet/tx/5029a049dfac44093ef4c6d1c14d303d40a3235bc6c1170e236cf69235e87d73) |
| 6390054 | 2026-12-22 21:12:07 | manager | onboard exploiter: register identity | [ed410738…](https://stellar.expert/explorer/testnet/tx/ed4107381671e681d763621a45011fca2a148714184b18e4fe0354c2ccdaef42) |
| 6390055 | 2026-12-22 21:12:12 | minter | mint 1000.0000000 HBN to holderA | [c82b27fe…](https://stellar.expert/explorer/testnet/tx/c82b27fe4b8cbdeadadb001bf84821aa4f9e3c1a7defa0af2f31c4c4bbc8ddfa) |
| 6390056 | 2026-12-22 21:12:17 | minter | mint 1000.0000000 HBN to holderB | [25a7bd2a…](https://stellar.expert/explorer/testnet/tx/25a7bd2a29d543da07875386450e891e7490c3c0e8c730475bee28799bd75039) |
| 6390057 | 2026-12-22 21:12:22 | holderA | transfer 900.0000000 HBN holderA → exploiter | [262fa04d…](https://stellar.expert/explorer/testnet/tx/262fa04d84b7ef1458e8ad42aee4289e17911599f06dce41ab3db10cc91d7c05) |
| 6390058 | 2026-12-22 21:12:27 | pauser | pause the token | [3f2cdc50…](https://stellar.expert/explorer/testnet/tx/3f2cdc50e9e97f64a8e39c26715fa248853d47f549a0d2b552541b44b6da6f4c) |
| 6390059 | 2026-12-22 21:12:32 | forcedTransfer | forced transfer the alerted amount exploiter → holderA | [609a6dec…](https://stellar.expert/explorer/testnet/tx/609a6decfb966b0a4cf2628d90f8eb7ebe3ff7b05fb43e2fdc20b5dd4d1f5cb8) |
| 6390061 | 2026-12-22 21:12:42 | pauser | unpause the token | [ccd7bb9f…](https://stellar.expert/explorer/testnet/tx/ccd7bb9fa989599cd0772802eda4177dc1c2b4c2652d0961f29209cca871d35b) |

## Signer contention

None.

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

Reproduce: `npm run fire-drill -- run emergency-halt`
