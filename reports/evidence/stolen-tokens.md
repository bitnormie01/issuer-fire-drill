# Fire drill: Approval phishing: stolen tokens clawed back

Verdict: **PASS** · Mode: testnet · 2026-12-20T18:39:53.893Z

## Scenario

A holder signed a malicious approve; the attacker's spender pulls 600 tokens to a mule.

| actor | address |
| --- | --- |
| victim | [GDGJ6ELQ4VGI565UCK7VBNQH2YDDW3GMM3UR7X4CNFOPV6KHVX37RBOM](https://stellar.expert/explorer/testnet/account/GDGJ6ELQ4VGI565UCK7VBNQH2YDDW3GMM3UR7X4CNFOPV6KHVX37RBOM) |
| attacker | [GAB7IWAY3LOSJXPR4MFEPBOWBSYKXZSNLIJIHWTIAAFPTKAZ25ZCIX76](https://stellar.expert/explorer/testnet/account/GAB7IWAY3LOSJXPR4MFEPBOWBSYKXZSNLIJIHWTIAAFPTKAZ25ZCIX76) |
| mule | [GDRBO52A44T3JC5XP5SKCQEHFMXNKNULO25ASE5S6UXTT7PQ76XTW2E6](https://stellar.expert/explorer/testnet/account/GDRBO52A44T3JC5XP5SKCQEHFMXNKNULO25ASE5S6UXTT7PQ76XTW2E6) |
| mule2 | [GBXPVIGTBJB75LLZCL454SZ5AQVL52USZ6BHFQC2Y7CWYWSTZRDIBPRN](https://stellar.expert/explorer/testnet/account/GBXPVIGTBJB75LLZCL454SZ5AQVL52USZ6BHFQC2Y7CWYWSTZRDIBPRN) |

## Timing

| measure | ledgers | seconds |
| --- | --- | --- |
| time to detect | 0 | — |
| time to contain | 2 | 10 |
| time to restore | no restore phase | — |

## Controls

| step | control | role | signer | within | landed (+ledgers) | tx | result |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `freeze-mule` | freeze mule | freezer | [GDLBA…BUCD](https://stellar.expert/explorer/testnet/account/GDLBA3Z5ZHTURSDC56FKMNW3U3V33CYMOLP2RPOEUYDXZKCWKJFWBUCD) | 3 | 6353681 (+1) | [a6d06b94…](https://stellar.expert/explorer/testnet/tx/a6d06b947d1baa48d33338c0249c3219b5f819bcf87683fd7b39f7edaacc193d) | PASS |
| `lock-victim-rest` | freeze the free balance of victim | partialFreezer | [GCLUN…OYS6](https://stellar.expert/explorer/testnet/account/GCLUNIAHRN2FAFHZCUAM447B2UTTE2QRYNNBDKHQ6AG2FWNL2P7KOYS6) | 3 | 6353681 (+1) | [d88d5118…](https://stellar.expert/explorer/testnet/tx/d88d5118e05a157630f7ff1ebc1f5e0bd45e62fcc1b99f3b1fcf3bb42aa66781) | PASS |
| `claw-back` | forced transfer 600.0000000 FDT mule → victim | forcedTransfer | [GAQIT…VDDV](https://stellar.expert/explorer/testnet/account/GAQIT5I56SALZJ7VVBLENPUKQXZ7FVPGK7V6PKQNNJV5YCGIW2XHVDDV) | 3 | 6353681 (+1) | [e5f33701…](https://stellar.expert/explorer/testnet/tx/e5f3370171494d8da145a64f630364224de1236729a7c28f167199be98a34571) | PASS |
| `lock-returned` | freeze 600.0000000 FDT of victim | partialFreezer | [GCLUN…OYS6](https://stellar.expert/explorer/testnet/account/GCLUNIAHRN2FAFHZCUAM447B2UTTE2QRYNNBDKHQ6AG2FWNL2P7KOYS6) | 5 | 6353682 (+2) | [42ddc1c2…](https://stellar.expert/explorer/testnet/tx/42ddc1c2e4b57e4958ef7decd4aef709061d191f98cc5b5b77fadf2f8faf3e4b) | PASS |

## Containment checks

| phase | check | observed | ledger | result |
| --- | --- | --- | --- | --- |
| contained | mule is frozen | true | 6353682 | PASS |
| contained | balance of mule is 0.0000000 FDT | 0.0000000 FDT | 6353682 | PASS |
| contained | balance of victim is 1000.0000000 FDT | 1000.0000000 FDT | 6353682 | PASS |
| contained | frozen tokens of victim are 1000.0000000 FDT | 1000.0000000 FDT | 6353682 | PASS |
| contained | transfer_from by attacker of 1.0000000 FDT victim → mule2 fails with InsufficientFreeTokens | InsufficientFreeTokens | 6353682 | PASS |
| contained | transfer 1.0000000 FDT mule → mule2 fails with AddressFrozen | AddressFrozen | 6353682 | PASS |

## Timeline

| ledger | time (UTC) | actor/role | action | tx |
| --- | --- | --- | --- | --- |
| 6353672 | 2026-12-20 18:40:16 | victim | onboard victim: deploy identity contract | [54d6c5a9…](https://stellar.expert/explorer/testnet/tx/54d6c5a99fbeef8ab47d72e8e099183228a28fe282e63961bb26c6a2a9622c6a) |
| 6353672 | 2026-12-20 18:40:16 | mule | onboard mule: deploy identity contract | [c8f99998…](https://stellar.expert/explorer/testnet/tx/c8f99998d68f2a20f528dadc72c6ae11caea3c44634c273548d049146d756619) |
| 6353672 | 2026-12-20 18:40:16 | mule2 | onboard mule2: deploy identity contract | [6d5539f8…](https://stellar.expert/explorer/testnet/tx/6d5539f812fe88923fe5b0646c5c38fbd79618b7b9a535af49552a0f194f3ffd) |
| 6353673 | 2026-12-20 18:40:21 | victim | onboard victim: add claim (topic 1) | [3cb7a4f5…](https://stellar.expert/explorer/testnet/tx/3cb7a4f5d53a7333e4a44707e9a0b58147e43597a840bcbf6c9931cf38d4a726) |
| 6353673 | 2026-12-20 18:40:21 | mule | onboard mule: add claim (topic 1) | [44e40ce6…](https://stellar.expert/explorer/testnet/tx/44e40ce6bdf2ca0cf1e5a35e249722d719d34da6a776a28bcbc400844c2d86c8) |
| 6353673 | 2026-12-20 18:40:21 | mule2 | onboard mule2: add claim (topic 1) | [69830a9e…](https://stellar.expert/explorer/testnet/tx/69830a9ef87c750cf76e148f9c8d2c9fee2ac97d69fadcd3f40bf64892e6fd32) |
| 6353674 | 2026-12-20 18:40:26 | manager | onboard mule2: register identity | [b4aafc36…](https://stellar.expert/explorer/testnet/tx/b4aafc36205031f51966189f92a62d75179c0b19b1079a7f2a9d00ed807c126c) |
| 6353675 | 2026-12-20 18:40:31 | manager | onboard mule: register identity | [664f215b…](https://stellar.expert/explorer/testnet/tx/664f215b413787bb383319b850bac1c3ac2570e465d0aaaf5c6def1994a23173) |
| 6353676 | 2026-12-20 18:40:36 | manager | onboard victim: register identity | [86b062da…](https://stellar.expert/explorer/testnet/tx/86b062da59a99fa5d7042a6add40994fe78ed47995d9e087c6034c8a538951c4) |
| 6353677 | 2026-12-20 18:40:41 | minter | mint 1000.0000000 FDT to victim | [931aa575…](https://stellar.expert/explorer/testnet/tx/931aa57598fac994a3eea973a95d5b293b0f148ff8f7dc0e2c99a6e8c6349610) |
| 6353678 | 2026-12-20 18:40:46 | victim | approve attacker to spend 1000.0000000 FDT of victim | [77995cb7…](https://stellar.expert/explorer/testnet/tx/77995cb75c0e035a7fa21deaa2c1e563a2b1dd3d8a92dea9d8f123950ce7484c) |
| 6353680 | 2026-12-20 18:40:56 | attacker | transfer_from by attacker: 600.0000000 FDT victim → mule | [dfa560db…](https://stellar.expert/explorer/testnet/tx/dfa560db73cc6e34400c3b3e8804791104a39793e781975cbcc1b5d5c1f7947b) |
| 6353681 | 2026-12-20 18:41:01 | freezer | freeze mule | [a6d06b94…](https://stellar.expert/explorer/testnet/tx/a6d06b947d1baa48d33338c0249c3219b5f819bcf87683fd7b39f7edaacc193d) |
| 6353681 | 2026-12-20 18:41:01 | partialFreezer | freeze the free balance of victim | [d88d5118…](https://stellar.expert/explorer/testnet/tx/d88d5118e05a157630f7ff1ebc1f5e0bd45e62fcc1b99f3b1fcf3bb42aa66781) |
| 6353681 | 2026-12-20 18:41:01 | forcedTransfer | forced transfer 600.0000000 FDT mule → victim | [e5f33701…](https://stellar.expert/explorer/testnet/tx/e5f3370171494d8da145a64f630364224de1236729a7c28f167199be98a34571) |
| 6353682 | 2026-12-20 18:41:06 | partialFreezer | freeze 600.0000000 FDT of victim | [42ddc1c2…](https://stellar.expert/explorer/testnet/tx/42ddc1c2e4b57e4958ef7decd4aef709061d191f98cc5b5b77fadf2f8faf3e4b) |

## Signer contention

- `partialFreezer` key [GCLUN…OYS6](https://stellar.expert/explorer/testnet/account/GCLUNIAHRN2FAFHZCUAM447B2UTTE2QRYNNBDKHQ6AG2FWNL2P7KOYS6) signed lock-victim-rest → lock-returned one after another: +1 ledgers between first and last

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

Reproduce: `npm run fire-drill -- run stolen-tokens`
