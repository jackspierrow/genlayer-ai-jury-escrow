# AI Jury Escrow — dApp frontend

Static single-page dApp for the AI Jury Escrow Intelligent Contract, built
for the GenLayer Season 2 Builder program. It talks to
`contracts/ai_jury_escrow.py` on **Bradbury testnet (chain 4221)** through
`genlayer-js` (loaded from the esm.sh CDN — no build step, no bundler).

Live demo: **https://jackspierrow.github.io/genlayer-ai-jury-escrow/**

## What you can do here

- **Connect MetaMask** (auto-adds/switches to Bradbury, chain 4221).
- **Fund an escrow** — buyer locks whole GEN for a seller, item, quantity
  and deadline.
- **Claim delivery** — seller claims a quantity and attaches up to 4
  evidence URLs.
- **Confirm / dispute** — buyer confirms for a full release, or either
  party opens a dispute with a reason.
- **Resolve dispute** — anyone triggers the AI jury; independent AI
  validators read the evidence and vote under `strict_eq` consensus, and
  the verdict is enforced on-chain. (This can take several minutes.)
- **Appeal** — either party, max 3 times; each appeal doubles the jury
  panel (1 → 2 → 4 → 8 rounds).
- **Withdraw** — pull claimable payouts from the ledger.

## Run locally

```sh
# from this folder
python3 -m http.server 8080
# open http://localhost:8080
```

No install step — the page loads `genlayer-js@1.1.8` from esm.sh at
runtime. MetaMask is required for writes; reads work without a wallet
once the contract is deployed.

## Point it at a deployed contract

1. Deploy the contract to Bradbury (see `../DEPLOY.md`).
2. Paste the contract address into `CONTRACT_ADDRESS` in `config.js`.
3. Commit + push — GitHub Pages serves this folder directly.

Until the address is set, the app runs in "not deployed" mode: it loads,
shows the deployment status, and disables escrow actions instead of
failing silently.

## Files

- `index.html` — page structure
- `styles.css` — dark theme
- `app.js` — wallet + contract logic (reads/writes, fee estimation, roles)
- `config.js` — network + contract address (edit after deploy)
- `logo.png` — project logo

## How the contract is called

`genlayer-js` `createClient({ chain: testnetBradbury, account, endpoint })`,
then `client.readContract({ address, functionName, args })` and
`client.writeContract({ address, functionName, args, value, fees })`,
with `client.waitForTransactionReceipt({ hash, status: "ACCEPTED" })`.
Fee presets use `estimateTransactionFees` + `simulateWriteContract`
(standard preset: 1 appeal round); estimation failures fall back to a
write without preset fees.
