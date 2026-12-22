# Fire drill: Compromised integration: halt, seize, resume

Verdict: **FAIL** · Mode: testnet · 2026-12-22T21:15:10.444Z

Failures:

- step "halt" failed: Unauthorized
- step "seize" skipped: a step it depends on did not land
- step "resume" failed: Unauthorized
- contained check failed: token is paused (observed false)
- contained check failed: transfer 1.0000000 HBN holderB → holderA fails with EnforcedPause (observed allowed)
- contained check failed: transfer 1.0000000 HBN exploiter → holderB fails with EnforcedPause (observed allowed)
- contained check failed: balance of exploiter is 0.0000000 HBN (observed 900.0000000 HBN)
- contained check failed: balance of holderA is 1000.0000000 HBN (observed 100.0000000 HBN)

## Scenario

An integration holding a holder's key drains 900 tokens to an exploiter wallet. The issuer pauses the token, seizes the tokens back while paused, verifies nobody can transfer, then resumes.

| actor | address |
| --- | --- |
| holderA | [GBFHU6DY5YUWZYCYWUMCONJRIX3WWTEMQE7CS6NXIF3UOU675N2JETPF](https://stellar.expert/explorer/testnet/account/GBFHU6DY5YUWZYCYWUMCONJRIX3WWTEMQE7CS6NXIF3UOU675N2JETPF) |
| holderB | [GCNJRS4PD4UYQMJ3GVIDFUDZ4IJEXNHI6R6LGM5S4EVGITIJ6YVXYBO5](https://stellar.expert/explorer/testnet/account/GCNJRS4PD4UYQMJ3GVIDFUDZ4IJEXNHI6R6LGM5S4EVGITIJ6YVXYBO5) |
| exploiter | [GCJRKEJ744CO4EHT6MQL6DXMCLDUZKX5BQ5N22DH4PGL4A5VI3Z2N46I](https://stellar.expert/explorer/testnet/account/GCJRKEJ744CO4EHT6MQL6DXMCLDUZKX5BQ5N22DH4PGL4A5VI3Z2N46I) |

## Timing

| measure | ledgers | seconds |
| --- | --- | --- |
| time to detect | 0 | — |
| time to contain | not contained | — |
| time to restore | not restored | — |

## Controls

| step | control | role | signer | within | landed (+ledgers) | tx | result |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `halt` | pause the token | pauser | [GDFPV…SPHC](https://stellar.expert/explorer/testnet/account/GDFPVFNROYL6WQCAA7K24LHQU5IK2YVB3PMYKQ7OLISCCO3YLVW5SPHC) | 3 | — | — | FAIL (Unauthorized) |
| `seize` | forced transfer the alerted amount exploiter → holderA | forcedTransfer | [GDFPV…SPHC](https://stellar.expert/explorer/testnet/account/GDFPVFNROYL6WQCAA7K24LHQU5IK2YVB3PMYKQ7OLISCCO3YLVW5SPHC) | 4 | — | — | SKIPPED |
| `resume` (restore) | unpause the token | pauser | [GDFPV…SPHC](https://stellar.expert/explorer/testnet/account/GDFPVFNROYL6WQCAA7K24LHQU5IK2YVB3PMYKQ7OLISCCO3YLVW5SPHC) | 3 | — | — | FAIL (Unauthorized) |

## Containment checks

| phase | check | observed | ledger | result |
| --- | --- | --- | --- | --- |
| contained | token is paused | false | 6390101 | FAIL |
| contained | transfer 1.0000000 HBN holderB → holderA fails with EnforcedPause | allowed | 6390101 | FAIL |
| contained | transfer 1.0000000 HBN exploiter → holderB fails with EnforcedPause | allowed | 6390101 | FAIL |
| contained | balance of exploiter is 0.0000000 HBN | 900.0000000 HBN | 6390101 | FAIL |
| contained | balance of holderA is 1000.0000000 HBN | 100.0000000 HBN | 6390101 | FAIL |
| restored | token is not paused | false | 6390101 | PASS |
| restored | transfer 1.0000000 HBN holderB → holderA succeeds | allowed | 6390101 | PASS |

## Timeline

| ledger | time (UTC) | actor/role | action | tx |
| --- | --- | --- | --- | --- |
| 6390094 | 2026-12-22 21:15:27 | holderA | onboard holderA: deploy identity contract | [47ea7251…](https://stellar.expert/explorer/testnet/tx/47ea7251a800fbc5e9f793102cea3ae6f2657af3a3cf62b981c10ce556acbc11) |
| 6390094 | 2026-12-22 21:15:27 | holderB | onboard holderB: deploy identity contract | [3119460c…](https://stellar.expert/explorer/testnet/tx/3119460ca1b1f16ff7cf53f0c04d09a640e87fb307e58e53426568cb8a842517) |
| 6390094 | 2026-12-22 21:15:27 | exploiter | onboard exploiter: deploy identity contract | [acb47806…](https://stellar.expert/explorer/testnet/tx/acb4780628fd40b6005a37c27e1d8bb7245b0135a4aba114c8cec35303e978d6) |
| 6390095 | 2026-12-22 21:15:32 | holderA | onboard holderA: add claim (topic 1) | [9d339b50…](https://stellar.expert/explorer/testnet/tx/9d339b50bb165c54aca4f6d0531b543052030ec429da322785961382b025947a) |
| 6390095 | 2026-12-22 21:15:32 | holderB | onboard holderB: add claim (topic 1) | [60b8733f…](https://stellar.expert/explorer/testnet/tx/60b8733f305a0339f3eae0ab7872beaf00822de0aac8421f9f51c045d9a97196) |
| 6390095 | 2026-12-22 21:15:32 | exploiter | onboard exploiter: add claim (topic 1) | [2ffb420b…](https://stellar.expert/explorer/testnet/tx/2ffb420b9e96c4bd9880d7d702a7097c50b1aa4c2d7dc53c0ff1f5b428c34df6) |
| 6390096 | 2026-12-22 21:15:37 | manager | onboard holderB: register identity | [5ce2e65c…](https://stellar.expert/explorer/testnet/tx/5ce2e65c00e41e3ce495684f267f2fcb52c8500cb841b43d6cdf111b254e8914) |
| 6390097 | 2026-12-22 21:15:42 | manager | onboard holderA: register identity | [0647a23f…](https://stellar.expert/explorer/testnet/tx/0647a23ffacdae5b4e26b322bb480faa296f2dbc9279e8d4c67bc4c8e3a1dc8b) |
| 6390098 | 2026-12-22 21:15:47 | manager | onboard exploiter: register identity | [ab7fc997…](https://stellar.expert/explorer/testnet/tx/ab7fc997354a9c65b16d739fdb33a2c8300d81919d52640c61cdb437fb1ac695) |
| 6390099 | 2026-12-22 21:15:52 | minter | mint 1000.0000000 HBN to holderA | [0e3b81c4…](https://stellar.expert/explorer/testnet/tx/0e3b81c45b2134f34017d0be4b2a22a86cbb0c3c4fec30a015571bea34df6d91) |
| 6390100 | 2026-12-22 21:15:57 | minter | mint 1000.0000000 HBN to holderB | [51558c13…](https://stellar.expert/explorer/testnet/tx/51558c13faa5736da170a211509ecb5ce83e5092f66bb27a8c3aba004a30cc00) |
| 6390101 | 2026-12-22 21:16:02 | holderA | transfer 900.0000000 HBN holderA → exploiter | [b7f02396…](https://stellar.expert/explorer/testnet/tx/b7f023967f4d0935873a4adeab7b6c2d845355bb8c19d56eee3785bbc9bb094c) |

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
