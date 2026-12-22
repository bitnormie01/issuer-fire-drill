# Fire drill: Leaked key: freeze, recover identity and balance

Verdict: **PASS** · Mode: testnet · 2026-12-22T21:28:18.018Z

## Scenario

A holder's key leaks; the attacker moves 300 tokens to a mule. The issuer freezes both wallets, moves the holder's identity and balance to a new wallet, and returns the stolen tokens.

| actor | address |
| --- | --- |
| holder | [GBG5ONSSJD6TIYGXM654FO7XFVBWHGDBV6D32RXLRJCU3GBLNFBSKQAU](https://stellar.expert/explorer/testnet/account/GBG5ONSSJD6TIYGXM654FO7XFVBWHGDBV6D32RXLRJCU3GBLNFBSKQAU) |
| holderNew | [GDDS3E77TCHF6IOLFNXZHSKRP2JG644LYRI4KIYEOZAEPJFY2ADOJOXR](https://stellar.expert/explorer/testnet/account/GDDS3E77TCHF6IOLFNXZHSKRP2JG644LYRI4KIYEOZAEPJFY2ADOJOXR) |
| mule | [GAZVXZOI27HY7V6APKE75AFIJT77S3ORUSJTZFC5IY6TCAV4HRY25KLJ](https://stellar.expert/explorer/testnet/account/GAZVXZOI27HY7V6APKE75AFIJT77S3ORUSJTZFC5IY6TCAV4HRY25KLJ) |
| mule2 | [GDM5P5T5NF47WNPUINUL5SBMNQ6WMTNMQWWJVG2P3Q5MDSRERY7RQFIZ](https://stellar.expert/explorer/testnet/account/GDM5P5T5NF47WNPUINUL5SBMNQ6WMTNMQWWJVG2P3Q5MDSRERY7RQFIZ) |

## Timing

| measure | ledgers | seconds |
| --- | --- | --- |
| time to detect | 0 | — |
| time to contain | 2 | 10 |
| time to restore | 5 | 25 |

## Controls

| step | control | role | signer | within | landed (+ledgers) | tx | result |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `freeze-holder` | freeze holder | freezer | [GDT3A…GVA6](https://stellar.expert/explorer/testnet/account/GDT3AF4UMJEUGDDPIRWHRUFDDO6DTHYXVNZCHX6RTBJUY5XIAY6KGVA6) | 3 | 6390259 (+1) | [2c99ca34…](https://stellar.expert/explorer/testnet/tx/2c99ca34e942621e7cccd808967f3a226206bfff13dcba36d19d152d9ca11db3) | PASS |
| `freeze-mule` | freeze mule | freezer | [GDT3A…GVA6](https://stellar.expert/explorer/testnet/account/GDT3AF4UMJEUGDDPIRWHRUFDDO6DTHYXVNZCHX6RTBJUY5XIAY6KGVA6) | 5 | 6390260 (+2) | [60ac1489…](https://stellar.expert/explorer/testnet/tx/60ac1489bc0edaaeb934b2a30cc52eb040bee72ee97faafd57a17ffa1821b333) | PASS |
| `move-identity` (restore) | recover identity holder → holderNew | manager | [GDSF6…7PUB](https://stellar.expert/explorer/testnet/account/GDSF6IUWNZUXP6LDGMX4BOINUIHZZMRL52B4LQZAB6IIHXB3U6MJ7PUB) | 3 | 6390261 (+1) | [6791ba33…](https://stellar.expert/explorer/testnet/tx/6791ba33d9a4f4ab4520d05542da164060f45adf2f054e56f583c13412500a42) | PASS |
| `move-balance` (restore) | recover balance holder → holderNew | recovery | [GD6DZ…57VE](https://stellar.expert/explorer/testnet/account/GD6DZJS44ESY6I4YYXJ2BYAAJEMQLONPY3RSGYMTRTXHYLWVUPEH57VE) | 5 | 6390262 (+2) | [3fa4ed6b…](https://stellar.expert/explorer/testnet/tx/3fa4ed6ba509a98673d09fe6748261ca0f7fd9c9b63af674e007b61459077c98) | PASS |
| `unfreeze-new` (restore) | unfreeze holderNew | freezer | [GDT3A…GVA6](https://stellar.expert/explorer/testnet/account/GDT3AF4UMJEUGDDPIRWHRUFDDO6DTHYXVNZCHX6RTBJUY5XIAY6KGVA6) | 7 | 6390263 (+3) | [3ed4bf14…](https://stellar.expert/explorer/testnet/tx/3ed4bf14dc8bc2bef550f2fc02bed8d1b6b9e9814ea2660db29c79839b9d7bd7) | PASS |
| `return-stolen` (restore) | forced transfer the alerted amount mule → holderNew | forcedTransfer | [GA5YY…HPOE](https://stellar.expert/explorer/testnet/account/GA5YYUUPF53FZ7YLWHOHTNQI5QGS2PZFZYG45ADYUFRDT54HQHIHHPOE) | 5 | 6390262 (+2) | [a820d897…](https://stellar.expert/explorer/testnet/tx/a820d897a1f649d7c69012ec428515542fff492199404b7640ca757cf1eddbca) | PASS |

## Containment checks

| phase | check | observed | ledger | result |
| --- | --- | --- | --- | --- |
| contained | holder is frozen | true | 6390260 | PASS |
| contained | mule is frozen | true | 6390260 | PASS |
| contained | transfer 1.0000000 FDT holder → mule2 fails with AddressFrozen | AddressFrozen | 6390260 | PASS |
| restored | balance of holder is 0.0000000 FDT | 0.0000000 FDT | 6390263 | PASS |
| restored | balance of holderNew is 1000.0000000 FDT | 1000.0000000 FDT | 6390263 | PASS |
| restored | holderNew is not frozen | false | 6390263 | PASS |
| restored | balance of mule is 0.0000000 FDT | 0.0000000 FDT | 6390263 | PASS |
| restored | transfer 1.0000000 FDT holderNew → mule2 succeeds | allowed | 6390263 | PASS |

## Timeline

| ledger | time (UTC) | actor/role | action | tx |
| --- | --- | --- | --- | --- |
| 6390251 | 2026-12-22 21:28:32 | holder | onboard holder: deploy identity contract | [0c618217…](https://stellar.expert/explorer/testnet/tx/0c61821715ab75527f1181799c7e93e38d0a3e558d36a9f9e004b3e4ae4451b6) |
| 6390251 | 2026-12-22 21:28:32 | mule | onboard mule: deploy identity contract | [3251384b…](https://stellar.expert/explorer/testnet/tx/3251384b32b0d57cce0b0d484592805480af631df069b5bd4d840d355d60c874) |
| 6390251 | 2026-12-22 21:28:32 | mule2 | onboard mule2: deploy identity contract | [b8dbc505…](https://stellar.expert/explorer/testnet/tx/b8dbc505707fd2ce358a95f2bbad908f4f2c1608e720195a3d6c5884cd1fb7d8) |
| 6390252 | 2026-12-22 21:28:37 | holder | onboard holder: add claim (topic 1) | [34389f28…](https://stellar.expert/explorer/testnet/tx/34389f281195cf92444705ad62e6bb8e8490631bebac3dfec60563906b89fab9) |
| 6390252 | 2026-12-22 21:28:37 | mule | onboard mule: add claim (topic 1) | [f634fecd…](https://stellar.expert/explorer/testnet/tx/f634fecd324eabfad31b0bd18250b57f24e4d7dd1ed9e13ee0cc224ab690caa7) |
| 6390252 | 2026-12-22 21:28:37 | mule2 | onboard mule2: add claim (topic 1) | [564b63de…](https://stellar.expert/explorer/testnet/tx/564b63decbba6ca844b66805b870fbb37a965c0e00725bec76593f14606c0708) |
| 6390253 | 2026-12-22 21:28:42 | manager | onboard mule2: register identity | [db63921c…](https://stellar.expert/explorer/testnet/tx/db63921c8e21c436f2e61e29c22e5e4978f25f7e64452b8f9f797807b71f356c) |
| 6390254 | 2026-12-22 21:28:47 | manager | onboard holder: register identity | [777fc36e…](https://stellar.expert/explorer/testnet/tx/777fc36e1ce1030a04e882a333916aa85bdba241f6d968fe1afd5ff9d964359d) |
| 6390255 | 2026-12-22 21:28:52 | manager | onboard mule: register identity | [ad069677…](https://stellar.expert/explorer/testnet/tx/ad069677465fb0a17c77eed4f1735cbea5d86279886ad14f66cb698a7bc5d006) |
| 6390257 | 2026-12-22 21:29:02 | minter | mint 1000.0000000 FDT to holder | [14463f36…](https://stellar.expert/explorer/testnet/tx/14463f3659d5e120533b1365b0d312ffde602b49fb729aea08bfb700f26edff8) |
| 6390258 | 2026-12-22 21:29:07 | holder | transfer 300.0000000 FDT holder → mule | [c1b9c6f6…](https://stellar.expert/explorer/testnet/tx/c1b9c6f646996b6c2eb9c084880bbeb7c189dd7596a15ffc34d35b72edf1abe1) |
| 6390259 | 2026-12-22 21:29:12 | freezer | freeze holder | [2c99ca34…](https://stellar.expert/explorer/testnet/tx/2c99ca34e942621e7cccd808967f3a226206bfff13dcba36d19d152d9ca11db3) |
| 6390260 | 2026-12-22 21:29:17 | freezer | freeze mule | [60ac1489…](https://stellar.expert/explorer/testnet/tx/60ac1489bc0edaaeb934b2a30cc52eb040bee72ee97faafd57a17ffa1821b333) |
| 6390261 | 2026-12-22 21:29:22 | manager | recover identity holder → holderNew | [6791ba33…](https://stellar.expert/explorer/testnet/tx/6791ba33d9a4f4ab4520d05542da164060f45adf2f054e56f583c13412500a42) |
| 6390262 | 2026-12-22 21:29:27 | recovery | recover balance holder → holderNew | [3fa4ed6b…](https://stellar.expert/explorer/testnet/tx/3fa4ed6ba509a98673d09fe6748261ca0f7fd9c9b63af674e007b61459077c98) |
| 6390262 | 2026-12-22 21:29:27 | forcedTransfer | forced transfer the alerted amount mule → holderNew | [a820d897…](https://stellar.expert/explorer/testnet/tx/a820d897a1f649d7c69012ec428515542fff492199404b7640ca757cf1eddbca) |
| 6390263 | 2026-12-22 21:29:32 | freezer | unfreeze holderNew | [3ed4bf14…](https://stellar.expert/explorer/testnet/tx/3ed4bf14dc8bc2bef550f2fc02bed8d1b6b9e9814ea2660db29c79839b9d7bd7) |

## Signer contention

- `freezer` key [GDT3A…GVA6](https://stellar.expert/explorer/testnet/account/GDT3AF4UMJEUGDDPIRWHRUFDDO6DTHYXVNZCHX6RTBJUY5XIAY6KGVA6) signed freeze-holder → freeze-mule one after another: +1 ledgers between first and last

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

Reproduce: `npm run fire-drill -- run lost-key`
