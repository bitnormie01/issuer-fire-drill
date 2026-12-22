# Fire drill: Leaked key: freeze, recover identity and balance

Verdict: **PASS** · Mode: testnet · 2026-12-22T21:10:22.663Z

## Scenario

A holder's key leaks; the attacker moves 300 tokens to a mule. The issuer freezes both wallets, moves the holder's identity and balance to a new wallet, and returns the stolen tokens.

| actor | address |
| --- | --- |
| holder | [GBWFJXHHF55NIOOB5D2CX3THAYUUAIIFWPQ7MZWZF2FURBVNDIMJ73YH](https://stellar.expert/explorer/testnet/account/GBWFJXHHF55NIOOB5D2CX3THAYUUAIIFWPQ7MZWZF2FURBVNDIMJ73YH) |
| holderNew | [GBBVHHNDRFBCUNBYE7WFDESVLIJJK4YCKLEBMLTFA7QECO7L3ZXHBPVW](https://stellar.expert/explorer/testnet/account/GBBVHHNDRFBCUNBYE7WFDESVLIJJK4YCKLEBMLTFA7QECO7L3ZXHBPVW) |
| mule | [GDM7CBQ4YM4ECY7Z5E243AY62WPJPCD6AENWA5EG7RSX4XI3S6T4ZUMY](https://stellar.expert/explorer/testnet/account/GDM7CBQ4YM4ECY7Z5E243AY62WPJPCD6AENWA5EG7RSX4XI3S6T4ZUMY) |
| mule2 | [GCWGDR6QSVQSHLJK7UOEQXUE373WMWEUGEIMTT7BCLA6GKLR626XLLHZ](https://stellar.expert/explorer/testnet/account/GCWGDR6QSVQSHLJK7UOEQXUE373WMWEUGEIMTT7BCLA6GKLR626XLLHZ) |

## Timing

| measure | ledgers | seconds |
| --- | --- | --- |
| time to detect | 0 | — |
| time to contain | 2 | 10 |
| time to restore | 7 | 35 |

## Controls

| step | control | role | signer | within | landed (+ledgers) | tx | result |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `freeze-holder` | freeze holder | freezer | [GDFPV…SPHC](https://stellar.expert/explorer/testnet/account/GDFPVFNROYL6WQCAA7K24LHQU5IK2YVB3PMYKQ7OLISCCO3YLVW5SPHC) | 3 | 6390042 (+1) | [bf933868…](https://stellar.expert/explorer/testnet/tx/bf933868add3370a933c8add29bd1d3c4be60c0588a7b8f67ea5c35869b8cac0) | PASS |
| `freeze-mule` | freeze mule | freezer | [GDFPV…SPHC](https://stellar.expert/explorer/testnet/account/GDFPVFNROYL6WQCAA7K24LHQU5IK2YVB3PMYKQ7OLISCCO3YLVW5SPHC) | 5 | 6390043 (+2) | [bf6b324d…](https://stellar.expert/explorer/testnet/tx/bf6b324d3b8510c628f882becbe3d064272b83a1ca19b7bc3450b067c13d6bc8) | PASS |
| `move-identity` (restore) | recover identity holder → holderNew | manager | [GAZWF…5H6T](https://stellar.expert/explorer/testnet/account/GAZWFUKXESLO7I3XVCBNF5F2HBFK7QDLUFUQ7VTHLLIQQ2CGKOFU5H6T) | 3 | 6390045 (+2) | [11c249e0…](https://stellar.expert/explorer/testnet/tx/11c249e0ac99643c07e133a06cb763a8c54be5e4b45221c4527486ef0788ae76) | PASS |
| `move-balance` (restore) | recover balance holder → holderNew | recovery | [GDFPV…SPHC](https://stellar.expert/explorer/testnet/account/GDFPVFNROYL6WQCAA7K24LHQU5IK2YVB3PMYKQ7OLISCCO3YLVW5SPHC) | 5 | 6390046 (+3) | [4a876342…](https://stellar.expert/explorer/testnet/tx/4a876342641323b9dacbd45afe1255b8dc6e532b2c407b860d2354dcdf969f76) | PASS |
| `unfreeze-new` (restore) | unfreeze holderNew | freezer | [GDFPV…SPHC](https://stellar.expert/explorer/testnet/account/GDFPVFNROYL6WQCAA7K24LHQU5IK2YVB3PMYKQ7OLISCCO3YLVW5SPHC) | 7 | 6390047 (+4) | [825c02ad…](https://stellar.expert/explorer/testnet/tx/825c02adb0b7fef17cd2c0d44d6ca4a03362406a8c9f3672151e30acc220079e) | PASS |
| `return-stolen` (restore) | forced transfer the alerted amount mule → holderNew | forcedTransfer | [GDFPV…SPHC](https://stellar.expert/explorer/testnet/account/GDFPVFNROYL6WQCAA7K24LHQU5IK2YVB3PMYKQ7OLISCCO3YLVW5SPHC) | 5 | 6390048 (+5) | [e4e313aa…](https://stellar.expert/explorer/testnet/tx/e4e313aa01180600d2a7b4e3ec6531c3d90336a0289d5316783b040f6e7de5a3) | PASS |

## Containment checks

| phase | check | observed | ledger | result |
| --- | --- | --- | --- | --- |
| contained | holder is frozen | true | 6390043 | PASS |
| contained | mule is frozen | true | 6390043 | PASS |
| contained | transfer 1.0000000 HBN holder → mule2 fails with AddressFrozen | AddressFrozen | 6390043 | PASS |
| restored | balance of holder is 0.0000000 HBN | 0.0000000 HBN | 6390048 | PASS |
| restored | balance of holderNew is 1000.0000000 HBN | 1000.0000000 HBN | 6390048 | PASS |
| restored | holderNew is not frozen | false | 6390048 | PASS |
| restored | balance of mule is 0.0000000 HBN | 0.0000000 HBN | 6390048 | PASS |
| restored | transfer 1.0000000 HBN holderNew → mule2 succeeds | allowed | 6390048 | PASS |

## Timeline

| ledger | time (UTC) | actor/role | action | tx |
| --- | --- | --- | --- | --- |
| 6390035 | 2026-12-22 21:10:32 | holder | onboard holder: deploy identity contract | [adc18851…](https://stellar.expert/explorer/testnet/tx/adc188512ca7ab2beaa309079bbe12703f8d273c4f03766a303dd1bb7930f944) |
| 6390035 | 2026-12-22 21:10:32 | mule | onboard mule: deploy identity contract | [c6f4b1c9…](https://stellar.expert/explorer/testnet/tx/c6f4b1c9541e991c18276e6ba2ec2f2ab2e4ef4c315fa9dec9585f66905437db) |
| 6390035 | 2026-12-22 21:10:32 | mule2 | onboard mule2: deploy identity contract | [d5f08e27…](https://stellar.expert/explorer/testnet/tx/d5f08e2744194f96d8737c7dfae3ce095d49cc6b403e94dac0ac11daa45be009) |
| 6390036 | 2026-12-22 21:10:37 | holder | onboard holder: add claim (topic 1) | [288b6c7d…](https://stellar.expert/explorer/testnet/tx/288b6c7d3b4b7cb614e1c01f37f6b4ca43d7b787d1bc9fc6ce518e63e8590a47) |
| 6390036 | 2026-12-22 21:10:37 | mule | onboard mule: add claim (topic 1) | [17aabe7c…](https://stellar.expert/explorer/testnet/tx/17aabe7c920fcaad892abb294c66204d1c9d08d1f5ca1642bc08cbc534c248f7) |
| 6390036 | 2026-12-22 21:10:37 | mule2 | onboard mule2: add claim (topic 1) | [811d87c6…](https://stellar.expert/explorer/testnet/tx/811d87c6f0dee31a8d6a2fdb69dc7e6df50f7534160b0baa399bf9cbce4df2df) |
| 6390037 | 2026-12-22 21:10:42 | manager | onboard mule2: register identity | [39d94da0…](https://stellar.expert/explorer/testnet/tx/39d94da0cebf6eae4d2320e9cb8f56529c0f5192ba59f8a8afabd076b9f63045) |
| 6390038 | 2026-12-22 21:10:47 | manager | onboard holder: register identity | [ca384d70…](https://stellar.expert/explorer/testnet/tx/ca384d702e5295e25291f4158f790c2ed2d013b3da9933239968440e54858859) |
| 6390039 | 2026-12-22 21:10:52 | manager | onboard mule: register identity | [387c6ad1…](https://stellar.expert/explorer/testnet/tx/387c6ad10ffd51d85db83d479f258e5a7735ba09de896c85664540d248086fc9) |
| 6390040 | 2026-12-22 21:10:57 | minter | mint 1000.0000000 HBN to holder | [797b8349…](https://stellar.expert/explorer/testnet/tx/797b8349c75e4ac43d82ecbabcad97679c8d7144dd21f30920b40bdb5ddca5db) |
| 6390041 | 2026-12-22 21:11:02 | holder | transfer 300.0000000 HBN holder → mule | [412fd925…](https://stellar.expert/explorer/testnet/tx/412fd92516e722fb204f6ba81d300abf4c68a2a5e071f5a058a244624249adbd) |
| 6390042 | 2026-12-22 21:11:07 | freezer | freeze holder | [bf933868…](https://stellar.expert/explorer/testnet/tx/bf933868add3370a933c8add29bd1d3c4be60c0588a7b8f67ea5c35869b8cac0) |
| 6390043 | 2026-12-22 21:11:12 | freezer | freeze mule | [bf6b324d…](https://stellar.expert/explorer/testnet/tx/bf6b324d3b8510c628f882becbe3d064272b83a1ca19b7bc3450b067c13d6bc8) |
| 6390045 | 2026-12-22 21:11:22 | manager | recover identity holder → holderNew | [11c249e0…](https://stellar.expert/explorer/testnet/tx/11c249e0ac99643c07e133a06cb763a8c54be5e4b45221c4527486ef0788ae76) |
| 6390046 | 2026-12-22 21:11:27 | recovery | recover balance holder → holderNew | [4a876342…](https://stellar.expert/explorer/testnet/tx/4a876342641323b9dacbd45afe1255b8dc6e532b2c407b860d2354dcdf969f76) |
| 6390047 | 2026-12-22 21:11:32 | freezer | unfreeze holderNew | [825c02ad…](https://stellar.expert/explorer/testnet/tx/825c02adb0b7fef17cd2c0d44d6ca4a03362406a8c9f3672151e30acc220079e) |
| 6390048 | 2026-12-22 21:11:37 | forcedTransfer | forced transfer the alerted amount mule → holderNew | [e4e313aa…](https://stellar.expert/explorer/testnet/tx/e4e313aa01180600d2a7b4e3ec6531c3d90336a0289d5316783b040f6e7de5a3) |

## Signer contention

- `freezer` key [GDFPV…SPHC](https://stellar.expert/explorer/testnet/account/GDFPVFNROYL6WQCAA7K24LHQU5IK2YVB3PMYKQ7OLISCCO3YLVW5SPHC) signed freeze-holder → freeze-mule one after another: +1 ledgers between first and last
- `recovery` key [GDFPV…SPHC](https://stellar.expert/explorer/testnet/account/GDFPVFNROYL6WQCAA7K24LHQU5IK2YVB3PMYKQ7OLISCCO3YLVW5SPHC) signed move-balance → unfreeze-new → return-stolen one after another: +2 ledgers between first and last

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

Reproduce: `npm run fire-drill -- run lost-key`
