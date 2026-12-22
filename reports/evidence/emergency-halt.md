# Fire drill: Compromised integration: halt, seize, resume

Verdict: **PASS** · Mode: testnet · 2026-12-22T21:29:33.102Z

## Scenario

An integration holding a holder's key drains 900 tokens to an exploiter wallet. The issuer pauses the token, seizes the tokens back while paused, verifies nobody can transfer, then resumes.

| actor | address |
| --- | --- |
| holderA | [GCGILK3DX5MEXSD76SPVL57PUL4SRWUUXDER3XCIYEN262XX73LCZQPT](https://stellar.expert/explorer/testnet/account/GCGILK3DX5MEXSD76SPVL57PUL4SRWUUXDER3XCIYEN262XX73LCZQPT) |
| holderB | [GCPNSBZI6BFNELPHCF2C4INPU6XXU5DOQK7RPAMQU6HQSZ4S6ABV7MV5](https://stellar.expert/explorer/testnet/account/GCPNSBZI6BFNELPHCF2C4INPU6XXU5DOQK7RPAMQU6HQSZ4S6ABV7MV5) |
| exploiter | [GAKOPZNC7TKWSSCVX4OIVHOPZIIAKB6GYA54J5ODGS2XGNOYO7OHEQR3](https://stellar.expert/explorer/testnet/account/GAKOPZNC7TKWSSCVX4OIVHOPZIIAKB6GYA54J5ODGS2XGNOYO7OHEQR3) |

## Timing

| measure | ledgers | seconds |
| --- | --- | --- |
| time to detect | 0 | — |
| time to contain | 2 | 10 |
| time to restore | 3 | 15 |

## Controls

| step | control | role | signer | within | landed (+ledgers) | tx | result |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `halt` | pause the token | pauser | [GBPFK…EZA6](https://stellar.expert/explorer/testnet/account/GBPFKPRURXTZLMEKDZE6OJ3FBSEO7H25KR3CQUYXU4E7FUCITIQYEZA6) | 3 | 6390273 (+1) | [78cb4d4e…](https://stellar.expert/explorer/testnet/tx/78cb4d4e68ae749e4f4921096dd7898bf6f47ee84c8d6e4f6b3667ab159bfb9e) | PASS |
| `seize` | forced transfer the alerted amount exploiter → holderA | forcedTransfer | [GA5YY…HPOE](https://stellar.expert/explorer/testnet/account/GA5YYUUPF53FZ7YLWHOHTNQI5QGS2PZFZYG45ADYUFRDT54HQHIHHPOE) | 4 | 6390274 (+2) | [1e513f5d…](https://stellar.expert/explorer/testnet/tx/1e513f5d5fc69671e043215a3da14b43d7a04e4e937ac6c0ac15a9c1e77fda78) | PASS |
| `resume` (restore) | unpause the token | pauser | [GBPFK…EZA6](https://stellar.expert/explorer/testnet/account/GBPFKPRURXTZLMEKDZE6OJ3FBSEO7H25KR3CQUYXU4E7FUCITIQYEZA6) | 3 | 6390275 (+1) | [37dff58f…](https://stellar.expert/explorer/testnet/tx/37dff58f70602be9a2e1a3fba6dd246a55670f83e8beb19552a6b888fbf8ee74) | PASS |

## Containment checks

| phase | check | observed | ledger | result |
| --- | --- | --- | --- | --- |
| contained | token is paused | true | 6390274 | PASS |
| contained | transfer 1.0000000 FDT holderB → holderA fails with EnforcedPause | EnforcedPause | 6390274 | PASS |
| contained | transfer 1.0000000 FDT exploiter → holderB fails with EnforcedPause | EnforcedPause | 6390274 | PASS |
| contained | balance of exploiter is 0.0000000 FDT | 0.0000000 FDT | 6390274 | PASS |
| contained | balance of holderA is 1000.0000000 FDT | 1000.0000000 FDT | 6390274 | PASS |
| restored | token is not paused | false | 6390275 | PASS |
| restored | transfer 1.0000000 FDT holderB → holderA succeeds | allowed | 6390275 | PASS |

## Timeline

| ledger | time (UTC) | actor/role | action | tx |
| --- | --- | --- | --- | --- |
| 6390265 | 2026-12-22 21:29:42 | holderA | onboard holderA: deploy identity contract | [3cd70aa6…](https://stellar.expert/explorer/testnet/tx/3cd70aa65044a0a1b64f265c5cdad75879539e1ecdbdf8217adb9f197dc0ae24) |
| 6390265 | 2026-12-22 21:29:42 | holderB | onboard holderB: deploy identity contract | [f4f958ac…](https://stellar.expert/explorer/testnet/tx/f4f958acb6f6e80f1ecc9fe8edfd2cf4317b9a9247b72772a445b5fbf8874dde) |
| 6390265 | 2026-12-22 21:29:42 | exploiter | onboard exploiter: deploy identity contract | [e124331f…](https://stellar.expert/explorer/testnet/tx/e124331f3e7de48d0ddcaa92b0986ec3f4deee8753b00da7d72ad31235a239c1) |
| 6390266 | 2026-12-22 21:29:47 | holderA | onboard holderA: add claim (topic 1) | [56034c5f…](https://stellar.expert/explorer/testnet/tx/56034c5f4ac33af1780efb6983c285d2f82169a4d620c092132abcb27ee2419a) |
| 6390266 | 2026-12-22 21:29:47 | holderB | onboard holderB: add claim (topic 1) | [6cd758b9…](https://stellar.expert/explorer/testnet/tx/6cd758b94274f23ce661cf68c17baabd4e35e2be64a1e8d11f9c5abf4dde3b8a) |
| 6390266 | 2026-12-22 21:29:47 | exploiter | onboard exploiter: add claim (topic 1) | [12673309…](https://stellar.expert/explorer/testnet/tx/1267330916fad95bda5ec12c975b589e8390f0a57ee5903cf32da32546739eaf) |
| 6390267 | 2026-12-22 21:29:52 | manager | onboard holderB: register identity | [33740f82…](https://stellar.expert/explorer/testnet/tx/33740f82b1c3ea9ec4267f8aabe28608b17e477f87de1ca5cbd51ae84fcc12f7) |
| 6390268 | 2026-12-22 21:29:57 | manager | onboard holderA: register identity | [a6eb36e0…](https://stellar.expert/explorer/testnet/tx/a6eb36e0d53eef5408540f2b18dd595ad3ceabd151bb796dbbec9fd2860c2e12) |
| 6390269 | 2026-12-22 21:30:02 | manager | onboard exploiter: register identity | [e508317f…](https://stellar.expert/explorer/testnet/tx/e508317fef12890f2daac6cac62d8d0174f6316c64e9802cc36fdc54b0e031bb) |
| 6390270 | 2026-12-22 21:30:07 | minter | mint 1000.0000000 FDT to holderA | [1845fc54…](https://stellar.expert/explorer/testnet/tx/1845fc54780d913acf38aa7539d024653e38f5cea29bb538739258c26dc1bdd0) |
| 6390271 | 2026-12-22 21:30:12 | minter | mint 1000.0000000 FDT to holderB | [f2a8f716…](https://stellar.expert/explorer/testnet/tx/f2a8f7167faf3c10450e6e6ed89512550f926a1d5e887a809f514d47529d0cc4) |
| 6390272 | 2026-12-22 21:30:17 | holderA | transfer 900.0000000 FDT holderA → exploiter | [5f047688…](https://stellar.expert/explorer/testnet/tx/5f047688937e8a230bb92f8d0df15a8432ecd1ffc229a76e974aa1ba2c68eb3d) |
| 6390273 | 2026-12-22 21:30:22 | pauser | pause the token | [78cb4d4e…](https://stellar.expert/explorer/testnet/tx/78cb4d4e68ae749e4f4921096dd7898bf6f47ee84c8d6e4f6b3667ab159bfb9e) |
| 6390274 | 2026-12-22 21:30:27 | forcedTransfer | forced transfer the alerted amount exploiter → holderA | [1e513f5d…](https://stellar.expert/explorer/testnet/tx/1e513f5d5fc69671e043215a3da14b43d7a04e4e937ac6c0ac15a9c1e77fda78) |
| 6390275 | 2026-12-22 21:30:32 | pauser | unpause the token | [37dff58f…](https://stellar.expert/explorer/testnet/tx/37dff58f70602be9a2e1a3fba6dd246a55670f83e8beb19552a6b888fbf8ee74) |

## Signer contention

None.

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

Reproduce: `npm run fire-drill -- run emergency-halt`
