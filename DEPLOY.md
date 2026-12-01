# Deploying AI Jury Escrow to Bradbury

**Status: NOT DONE — this is the exact unblock list.** The contract has
never been deployed anywhere. The frontend is live, but it runs in
"not deployed" mode until the steps below are completed.

## What is needed (in order)

### 1. A deploy wallet with GEN — DECISION NEEDED (bos)
- The deployer needs a wallet on Bradbury (chain 4221) funded with GEN.
- **Do NOT use bos's main wallet `0x89deb88767bf5c1587174b98c6143fc166a0eb42`.**
  Use one of the six GenLayer testnet wallets (all currently **0 GEN**,
  verified via Bradbury RPC):
  - xbow `0xE0c14C694915E9523d37f2E6475ed26CA504ffd3`
  - zorin `0x5C74BcB9b3e9B6b0eB2A09708488c7b1FD9BB239`
  - terserah `0x25D6Da6EE4DCbE76Ab521a72659c3EC573859db1`
  - umar `0xa262b064F1845Fa551b65d13DD4D821a6D432334`
  - coupschips `0x42aa0910bFBC32c6C225E126430be5c67F8e9a6B`
  - inichiro `0x24e9d0b4F4170a8d9d6Dc806BD29dFD37088A386`
- These are Privy wallets — exporting one to MetaMask is a **bos step**
  (keys are not in this workspace).

### 2. GEN from the faucet — HUMAN STEP (bos, browser)
- Faucet: https://testnet-faucet.genlayer.foundation
- **100 GEN, 1 claim per wallet per 7 days**, needs GitHub login +
  Cloudflare Turnstile captcha.
- Turnstile **failed 3× in the cloud browser (25 Nov)** — claim it from a
  real browser/phone. Alternative faucet:
  https://genlayer-testnet.hub.caldera.xyz/
- Deployment fee budget: the deploy itself costs a small amount of GEN
  (consensus deposit); 100 GEN from one claim is far more than enough.
  The same wallet also needs a little GEN for the demo escrows
  (each demo escrow locks whole GEN, e.g. 1 GEN).

### 3. Deploy the contract — CLI (after 1 + 2)
```sh
npm install -g genlayer
genlayer network testnet-bradbury
# import the funded deploy wallet into the CLI/MetaMask first
genlayer deploy --contract contracts/ai_jury_escrow.py
```
What the deploy does (see `boilerplate/deploy/deployScript.ts` for the
SDK equivalent): `client.initializeConsensusSmartContract()`, then
`client.deployContract({ code, args: [] })`, then wait for the receipt
(`status ACCEPTED`) and print the contract address.

### 4. Point the frontend at it
- Paste the deployed address into `CONTRACT_ADDRESS` in
  `frontend/config.js`, commit + push. GitHub Pages picks it up within
  a minute or two — no rebuild needed.
- Sanity-check end-to-end in the live dApp with two wallets
  (buyer + seller): fund 1 GEN → claim delivery → confirm → withdraw.
  Then a second escrow: fund → claim → dispute → resolve (AI jury) →
  withdraw. Record the flow on video (see `frontend/video-plan.md`).

## Current blockers (1 Dec 2026)
- Bradbury RPC `https://rpc-bradbury.genlayer.com` was **unreachable from
  this VM** (20 s timeout, 1 Dec ~16:40 WIB; it answered 200 on 25 Nov).
  Fallback `https://rpc.testnet-chain.genlayer.com` also empty; Studio API
  empty too. Re-check before deploying — the deploy needs a live RPC.
- Faucet page itself is alive (HTTP 200).
- No deploy key is available to any agent — deployment waits on bos's
  decisions in steps 1–2 above.

## Cheaper interim option (if Bradbury stays blocked): Studionet
GenLayer Studio (https://studio.genlayer.com) runs **Studionet, chain
61999, gasless** — a 0-GEN account can deploy + write there. That would
prove the end-to-end flow (same contract, same frontend with
`chainId 61999` + `rpcUrl https://studio.genlayer.com/api`), but the
steward explicitly asked for **Bradbury**, so Studionet is a fallback
proof, not the submission target.
