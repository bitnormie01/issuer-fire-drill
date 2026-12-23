# Day-1 Wizard pipeline findings

Live OpenZeppelin RWA Wizard 0.2.0 spike on **Stellar testnet**, with fresh faucet-funded burner roles. Only public evidence is recorded here.

Stellar CLI version: stellar 30.0.1 (f2a7b74175c34585f3b30a1abf42a2d41cbcc390)
Rust target wasm32v1-none installed: yes
Wizard generate command: npx --yes @openzeppelin/rwa-wizard-cli@0.2.0 generate -c config.json -o wizard --include-identity-support
Wizard validate result: Configuration is valid
build.sh result: Build complete.
Wasm files found: claim_topics_issuers.wasm, compliance.wasm, identity_registry_storage.wasm, identity_verifier.wasm, rwa_claim_issuer_example.wasm, rwa_identity_example.wasm, rwa_token.wasm
deployment-manifest.json keys: network, tokenName, tokenSymbol, admin, manager, deploySigner, adminSigner, managerSigner, deployedAt, contracts; contracts: CTI_ADDRESS, IRS_ADDRESS, IDENTITY_VERIFIER_ADDRESS, COMPLIANCE_ADDRESS, RWA_TOKEN_ADDRESS
RWA_TOKEN_ADDRESS: CBHAFIBYLR4TFDOTSOY5YNDQX5STXMGXNZTTI5NYSFIRF2VV75BJ3QGZ
stellar keys address with a secret key: yes GALARAXUCHTW5PUC4IUS3A3VZNZPE2DYC2E3EAYFHBCLN5QOW4J7LXMZ
set_address_frozen tx: f1595b3fdc3cfccbe2c16df60c85c1033d110649a180a36b86f5e8708de82a70
pause tx: b9738d17a8bc947e0325abc9ddbe506027113806ab5d51469f24c7c0a873d083
unpause tx: 8d911850a10739628e942b8d77a07cfaf67c63ee5f094b7e48a9f940719865bc
Deviations from spec §3: Stellar CLI 30.0.1 exposes `keys secret` and `--caller` for pause and unpause. The cloud CLI required a disposable cache and a local-only adapter over verified HTTPS to the official testnet RPC. The generated deploy script consumed CLI aliases supplied through its source-account environment variables. A 502 followed the Compliance Wasm upload; after independently confirming the transaction and code hash, the same generated constructor resumed with `--wasm-hash`, reusing the three verified prior contracts. Contract layout, manifest field names, network, and Wasm filenames matched the plan.

Each of the three control transaction hashes returned `SUCCESS` from the official Stellar testnet RPC.
