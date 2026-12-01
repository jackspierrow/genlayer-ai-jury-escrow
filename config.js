// AI Jury Escrow — dApp configuration.
//
// HOW TO POINT THE APP AT THE DEPLOYED CONTRACT:
//   1. Deploy contracts/ai_jury_escrow.py to Bradbury (see ../DEPLOY.md).
//   2. Paste the deployed contract address into CONTRACT_ADDRESS below.
//   3. Commit + push — GitHub Pages serves this folder, no rebuild needed.
//
// Until CONTRACT_ADDRESS is set, the app runs in "not deployed" mode:
// it still loads, lets you connect a wallet, and shows the deployment
// status — but escrow actions are disabled with an explanation.

export const CONFIG = {
  // GenLayer Bradbury testnet (chain 4221 = 0x107d)
  chainId: 4221,
  chainIdHex: "0x107d",
  chainName: "GenLayer Bradbury Testnet",
  nativeCurrency: { name: "GEN", symbol: "GEN", decimals: 18 },
  rpcUrl: "https://rpc-bradbury.genlayer.com",
  rpcFallbackUrl: "https://rpc.testnet-chain.genlayer.com",
  explorerUrl: "https://explorer-bradbury.genlayer.com",
  faucetUrl: "https://testnet-faucet.genlayer.foundation",

  // Deployed AIJuryEscrow contract on Bradbury (empty = not deployed yet).
  contractAddress: "",

  // Project links
  repoUrl: "https://github.com/jackspierrow/genlayer-ai-jury-escrow",
  docsUrl: "https://docs.genlayer.com",
};

export const WEI_PER_GEN = 1000000000000000000n;
