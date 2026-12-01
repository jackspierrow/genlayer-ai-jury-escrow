# AI Jury Escrow — flow video plan (for the steward resubmission)

**Status: PLAN ONLY — not recorded yet.** Recording is blocked on the
same thing as the live demo: the contract must be deployed on Bradbury
first (see `../DEPLOY.md`). Do not record against an undeployed
contract — the steward asked for a real end-to-end flow.

## Goal
A single screen recording (1280×720, ~2–3 minutes) proving the dApp
works end-to-end on Bradbury: fund → claim → confirm → withdraw, plus
a second escrow going through dispute → AI jury verdict → withdraw.
No cuts inside a transaction — the steward must see real receipts.

## Preconditions (all must be true before recording)
1. Contract deployed on Bradbury; address set in `frontend/config.js`;
   live URL https://jackspierrow.github.io/genlayer-ai-jury-escrow/
   shows "DEPLOYED".
2. Two MetaMask wallets on Bradbury with GEN (buyer + seller), both
   funded from the faucet (100 GEN each is plenty).
3. Bradbury RPC reachable; explorer links work.
4. Screen recorder ready (OBS or browser capture), 1280×720, MetaMask
   popups visible on screen. No wallet seed/private key ever on screen.

## Scenes + narration script (~150 words, ~2 min)

| # | On screen | Narration (EN, calm, direct) |
|---|-----------|------------------------------|
| 0 | Live dApp homepage, "DEPLOYED" banner | "AI Jury Escrow — an escrow for agent-to-agent deals on GenLayer, settled by an AI jury." |
| 1 | Connect MetaMask as buyer (Bradbury 4221) | "I connect as the buyer on Bradbury testnet." |
| 2 | Fill fund form: seller, item "10 GPU-hours", qty 10, 2 GEN, deadline; submit; MetaMask confirm; receipt; escrow appears FUNDED | "The buyer locks 2 GEN for 10 GPU-hours. The escrow is funded on-chain." |
| 3 | Switch MetaMask to seller; claim delivery qty 10 + evidence URL; submit; status DELIVERED | "The seller claims delivery with evidence — a receipt URL." |
| 4 | Switch back to buyer; Confirm delivery; seller balance 2 GEN; Withdraw as seller; balance 0 | "The buyer confirms. The seller is paid in full and withdraws." |
| 5 | Second escrow: fund 3 GEN, claim qty 4 of 10, buyer opens dispute "only 4 of 10 delivered" | "Now the unhappy path: the seller delivers short, the buyer disputes." |
| 6 | Click "Resolve dispute (AI jury)"; wait for the jury receipt (keep the waiting visible — this is the proof); verdict shows refund 1.8 GEN / release 1.2 GEN | "The AI jury reads the evidence and votes. The verdict is enforced on-chain — partial refund, partial release." |
| 7 | Both sides withdraw; escrow list shows RESOLVED; explorer link for the contract | "Both sides pull their shares. Every step is on Bradbury — links in the description." |

## Recording steps
1. Rehearse once off-camera (both wallets, both flows) to learn the
   waiting times — especially `resolve_dispute`, which can take minutes
   while validators vote. Do not fake the wait: keep it in the video
   (speed it up max 4× with an on-screen "sped up" note if needed).
2. Record in one take per scene; stitch scenes in order. Keep MetaMask
   confirmations visible.
3. Voiceover: record narration after the capture (m31 voice is fine),
   or use on-screen captions if no mic is available.
4. Export 1280×720 MP4, upload unlisted (YouTube/Drive), paste the link
   into the resubmission evidence alongside the repo + live dApp URL.
5. Also capture 2 stills (funded escrow + resolved verdict) as
   screenshots for the submission form.

## What the video must NOT contain
- No seed phrases, private keys, or full wallet balances of real wallets.
- No localhost URLs — only the deployed GitHub Pages URL + Bradbury
  explorer links.
- No simulated/faked transactions.
