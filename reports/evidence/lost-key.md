# Fire drill: Leaked key: freeze, recover identity and balance

Verdict: **PASS** · Mode: testnet · 2026-12-20T18:41:09.988Z

## Scenario

A holder's key leaks; the attacker moves 300 tokens to a mule. The issuer freezes both wallets, moves the holder's identity and balance to a new wallet, and returns the stolen tokens.

| actor | address |
| --- | --- |
| holder | [GDNTXZUKYSVPU2LPDHONIR3WTO7GMEJKFN3J7RUOUXDS3DIUWAO6XJKB](https://stellar.expert/explorer/testnet/account/GDNTXZUKYSVPU2LPDHONIR3WTO7GMEJKFN3J7RUOUXDS3DIUWAO6XJKB) |
| holderNew | [GA3IUH4PRZEFL5HNGS55CSW7THIG7LNBJHIQDIFFWLGW7NVWWDOKMAIX](https://stellar.expert/explorer/testnet/account/GA3IUH4PRZEFL5HNGS55CSW7THIG7LNBJHIQDIFFWLGW7NVWWDOKMAIX) |
| mule | [GDXALSYQZF6AQM26QPTC3OWDP3JNU7UCSXXNL3OXCUOUWS2TOCJK4TAT](https://stellar.expert/explorer/testnet/account/GDXALSYQZF6AQM26QPTC3OWDP3JNU7UCSXXNL3OXCUOUWS2TOCJK4TAT) |
| mule2 | [GBMOK4FIE7BDAIBY44NM63JQ2V4IKA3D4JMN4ZONSTI4VDQU7ZL3T2X2](https://stellar.expert/explorer/testnet/account/GBMOK4FIE7BDAIBY44NM63JQ2V4IKA3D4JMN4ZONSTI4VDQU7ZL3T2X2) |

## Timing

| measure | ledgers | seconds |
| --- | --- | --- |
| time to detect | 0 | — |
| time to contain | 2 | 10 |
| time to restore | 5 | 25 |

## Controls

| step | control | role | signer | within | landed (+ledgers) | tx | result |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `freeze-holder` | freeze holder | freezer | [GDLBA…BUCD](https://stellar.expert/explorer/testnet/account/GDLBA3Z5ZHTURSDC56FKMNW3U3V33CYMOLP2RPOEUYDXZKCWKJFWBUCD) | 3 | 6353694 (+1) | [a1853f9b…](https://stellar.expert/explorer/testnet/tx/a1853f9b8c3a527c283f70fe36c124defb665b3c852004731c13446a959f9192) | PASS |
| `freeze-mule` | freeze mule | freezer | [GDLBA…BUCD](https://stellar.expert/explorer/testnet/account/GDLBA3Z5ZHTURSDC56FKMNW3U3V33CYMOLP2RPOEUYDXZKCWKJFWBUCD) | 5 | 6353695 (+2) | [15b375a9…](https://stellar.expert/explorer/testnet/tx/15b375a94839d900d64037f1ab35e3b7a469f9b4489a499373fd2751e1ed46ab) | PASS |
| `move-identity` (restore) | recover identity holder → holderNew | manager | [GBOYQ…HNG3](https://stellar.expert/explorer/testnet/account/GBOYQ6FOBKMS5DSM7WJRY7S2SVMC5B32VC5JZNDYTAAFKUXYMGHCHNG3) | 3 | 6353696 (+1) | [95691829…](https://stellar.expert/explorer/testnet/tx/9569182956ba91605c3c7498e41ca78a192dd4329ca1f72a50ef62d185929237) | PASS |
| `move-balance` (restore) | recover balance holder → holderNew | recovery | [GDPUV…6D63](https://stellar.expert/explorer/testnet/account/GDPUVIACNPKHUAR77RD2C243HELAKGIUQE7LJHZR27SDA7HDH4ER6D63) | 5 | 6353697 (+2) | [9206ebb7…](https://stellar.expert/explorer/testnet/tx/9206ebb7dd583623a49fd4af50455393f48891d5911a26ebf9285b1cdd4bf754) | PASS |
| `unfreeze-new` (restore) | unfreeze holderNew | freezer | [GDLBA…BUCD](https://stellar.expert/explorer/testnet/account/GDLBA3Z5ZHTURSDC56FKMNW3U3V33CYMOLP2RPOEUYDXZKCWKJFWBUCD) | 7 | 6353698 (+3) | [c0080be8…](https://stellar.expert/explorer/testnet/tx/c0080be8aa207e21c077a7468ea892fdf6ed7fcc354c95099088e4f65e02ae55) | PASS |
| `return-stolen` (restore) | forced transfer 300.0000000 FDT mule → holderNew | forcedTransfer | [GAQIT…VDDV](https://stellar.expert/explorer/testnet/account/GAQIT5I56SALZJ7VVBLENPUKQXZ7FVPGK7V6PKQNNJV5YCGIW2XHVDDV) | 5 | 6353697 (+2) | [0554f983…](https://stellar.expert/explorer/testnet/tx/0554f983f8d9478e0a811af6a5b7ff0ee0945591a8691ee04d583fe7846830b9) | PASS |

## Containment checks

| phase | check | observed | ledger | result |
| --- | --- | --- | --- | --- |
| contained | holder is frozen | true | 6353695 | PASS |
| contained | mule is frozen | true | 6353695 | PASS |
| contained | transfer 1.0000000 FDT holder → mule2 fails with AddressFrozen | AddressFrozen | 6353695 | PASS |
| restored | balance of holder is 0.0000000 FDT | 0.0000000 FDT | 6353698 | PASS |
| restored | balance of holderNew is 1000.0000000 FDT | 1000.0000000 FDT | 6353698 | PASS |
| restored | holderNew is not frozen | false | 6353698 | PASS |
| restored | balance of mule is 0.0000000 FDT | 0.0000000 FDT | 6353698 | PASS |
| restored | transfer 1.0000000 FDT holderNew → mule2 succeeds | allowed | 6353698 | PASS |

## Timeline

| ledger | time (UTC) | actor/role | action | tx |
| --- | --- | --- | --- | --- |
| 6353686 | 2026-12-20 18:41:26 | holder | onboard holder: deploy identity contract | [f5c1bb0d…](https://stellar.expert/explorer/testnet/tx/f5c1bb0daaf3780f4643a342d5396ced38516e2a45a78b54998f65b4902599c1) |
| 6353686 | 2026-12-20 18:41:26 | mule | onboard mule: deploy identity contract | [13cc04ad…](https://stellar.expert/explorer/testnet/tx/13cc04aded007252921f382d993673d0e0988af8b7c3fc635f6840939ba644f1) |
| 6353686 | 2026-12-20 18:41:26 | mule2 | onboard mule2: deploy identity contract | [82248ff0…](https://stellar.expert/explorer/testnet/tx/82248ff07f2c1677ec755e44b6514be6c9d2c5849733cbf0799ef330c6697ce9) |
| 6353687 | 2026-12-20 18:41:31 | holder | onboard holder: add claim (topic 1) | [a52ff9b2…](https://stellar.expert/explorer/testnet/tx/a52ff9b2298628daed4bdf05de9df56293aba0d26d5b971c62abdcb421bc2935) |
| 6353687 | 2026-12-20 18:41:31 | mule | onboard mule: add claim (topic 1) | [7c8f150f…](https://stellar.expert/explorer/testnet/tx/7c8f150fd2e567e3d90d7590821aa422f08b6debc4adfb86c91c87018529017a) |
| 6353687 | 2026-12-20 18:41:31 | mule2 | onboard mule2: add claim (topic 1) | [7ab6298c…](https://stellar.expert/explorer/testnet/tx/7ab6298c8248bac9a72232dea8f79fdd8b14081362d9b2384f51eccf7050daf8) |
| 6353688 | 2026-12-20 18:41:36 | manager | onboard mule: register identity | [440e5461…](https://stellar.expert/explorer/testnet/tx/440e5461cedfe4a73753397d77bf17a132128f439eb82d8ca346469c85709096) |
| 6353689 | 2026-12-20 18:41:41 | manager | onboard holder: register identity | [21555fb7…](https://stellar.expert/explorer/testnet/tx/21555fb7ba70d8dd2e07384a347cf4f1e90767a09ffa3d4e408310af652418bc) |
| 6353690 | 2026-12-20 18:41:46 | manager | onboard mule2: register identity | [2363e14f…](https://stellar.expert/explorer/testnet/tx/2363e14f4a0f080409a6ce94a42aebc803ee0c1bd3309aa52b48ee8c0f8508ad) |
| 6353691 | 2026-12-20 18:41:51 | minter | mint 1000.0000000 FDT to holder | [2f10e81b…](https://stellar.expert/explorer/testnet/tx/2f10e81b9f71565e7297f57745ca9fead4be203264412680828714f2d4e3f0e5) |
| 6353693 | 2026-12-20 18:42:01 | holder | transfer 300.0000000 FDT holder → mule | [cf461eb2…](https://stellar.expert/explorer/testnet/tx/cf461eb20cedd3b10827a4d9c1840dbca1b668362fd59d1ee2ac794ee13580f6) |
| 6353694 | 2026-12-20 18:42:06 | freezer | freeze holder | [a1853f9b…](https://stellar.expert/explorer/testnet/tx/a1853f9b8c3a527c283f70fe36c124defb665b3c852004731c13446a959f9192) |
| 6353695 | 2026-12-20 18:42:11 | freezer | freeze mule | [15b375a9…](https://stellar.expert/explorer/testnet/tx/15b375a94839d900d64037f1ab35e3b7a469f9b4489a499373fd2751e1ed46ab) |
| 6353696 | 2026-12-20 18:42:16 | manager | recover identity holder → holderNew | [95691829…](https://stellar.expert/explorer/testnet/tx/9569182956ba91605c3c7498e41ca78a192dd4329ca1f72a50ef62d185929237) |
| 6353697 | 2026-12-20 18:42:21 | recovery | recover balance holder → holderNew | [9206ebb7…](https://stellar.expert/explorer/testnet/tx/9206ebb7dd583623a49fd4af50455393f48891d5911a26ebf9285b1cdd4bf754) |
| 6353697 | 2026-12-20 18:42:21 | forcedTransfer | forced transfer 300.0000000 FDT mule → holderNew | [0554f983…](https://stellar.expert/explorer/testnet/tx/0554f983f8d9478e0a811af6a5b7ff0ee0945591a8691ee04d583fe7846830b9) |
| 6353698 | 2026-12-20 18:42:26 | freezer | unfreeze holderNew | [c0080be8…](https://stellar.expert/explorer/testnet/tx/c0080be8aa207e21c077a7468ea892fdf6ed7fcc354c95099088e4f65e02ae55) |

## Signer contention

- `freezer` key [GDLBA…BUCD](https://stellar.expert/explorer/testnet/account/GDLBA3Z5ZHTURSDC56FKMNW3U3V33CYMOLP2RPOEUYDXZKCWKJFWBUCD) signed freeze-holder → freeze-mule one after another: +1 ledgers between first and last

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

Reproduce: `npm run fire-drill -- run lost-key`
