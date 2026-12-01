// AI Jury Escrow — dApp logic (GenLayer Bradbury testnet, chain 4221).
//
// Talks to contracts/ai_jury_escrow.py through genlayer-js:
//   reads:  get_escrow_count, get_escrow, get_escrow_evidence, get_balance
//   writes: fund (payable), claim_delivery, confirm_delivery, open_dispute,
//           resolve_dispute (AI jury), appeal, withdraw
// Wallet: MetaMask (window.ethereum). No keys are ever handled by this page.

import { createClient } from "https://esm.sh/genlayer-js@1.1.8";
import { testnetBradbury } from "https://esm.sh/genlayer-js@1.1.8/chains";
import { CONFIG, WEI_PER_GEN } from "./config.js";

const $ = (id) => document.getElementById(id);

const state = {
  account: null,
  client: null,
  escrows: [],
  myBalanceWei: 0n,
};

// ---------- small helpers ----------

function log(msg, kind = "") {
  const li = document.createElement("li");
  if (kind) li.className = kind;
  li.textContent = `${new Date().toLocaleTimeString()} — ${msg}`;
  $("logList").prepend(li);
}

function shortAddr(a) {
  if (!a) return "—";
  return `${a.slice(0, 6)}…${a.slice(-4)}`;
}

function weiToGen(wei) {
  try {
    const w = BigInt(wei);
    const whole = w / WEI_PER_GEN;
    const frac = w % WEI_PER_GEN;
    if (frac === 0n) return whole.toString();
    return `${whole}.${frac.toString().padStart(18, "0").replace(/0+$/, "")}`;
  } catch {
    return String(wei);
  }
}

function genToWei(gen) {
  return BigInt(gen) * WEI_PER_GEN;
}

// genlayer-js may return plain objects or Maps for contract dicts.
function normalize(value) {
  if (value instanceof Map) {
    const obj = {};
    for (const [k, v] of value.entries()) obj[k] = normalize(v);
    return obj;
  }
  if (Array.isArray(value)) return value.map(normalize);
  return value;
}

function esc(cond, msg) {
  if (!cond) throw new Error(msg);
}

// ---------- wallet ----------

function isMetaMaskInstalled() {
  return typeof window.ethereum !== "undefined" && !!window.ethereum.isMetaMask;
}

async function ensureBradburyNetwork() {
  const chainId = await window.ethereum.request({ method: "eth_chainId" });
  if (parseInt(chainId, 16) === CONFIG.chainId) return;
  try {
    await window.ethereum.request({
      method: "wallet_switchEthereumChain",
      params: [{ chainId: CONFIG.chainIdHex }],
    });
  } catch (err) {
    if (err.code === 4902) {
      await window.ethereum.request({
        method: "wallet_addEthereumChain",
        params: [
          {
            chainId: CONFIG.chainIdHex,
            chainName: CONFIG.chainName,
            nativeCurrency: CONFIG.nativeCurrency,
            rpcUrls: [CONFIG.rpcUrl, CONFIG.rpcFallbackUrl],
            blockExplorerUrls: [CONFIG.explorerUrl],
          },
        ],
      });
    } else {
      throw err;
    }
  }
}

async function connectWallet() {
  if (!isMetaMaskInstalled()) {
    throw new Error("MetaMask is not installed. Install it, then connect.");
  }
  const accounts = await window.ethereum.request({ method: "eth_requestAccounts" });
  if (!accounts || accounts.length === 0) throw new Error("No account selected.");
  await ensureBradburyNetwork();
  state.account = accounts[0];
  state.client = await makeClient(state.account);
  renderWallet();
  log(`Connected ${shortAddr(state.account)} on Bradbury`, "ok");
  await refreshAll();
}

function disconnectWallet() {
  state.account = null;
  state.client = null;
  renderWallet();
  log("Disconnected (page state only — MetaMask stays connected in the browser).");
}

function renderWallet() {
  const connected = !!state.account;
  $("connectBtn").classList.toggle("hidden", connected);
  $("accountLabel").classList.toggle("hidden", !connected);
  $("disconnectBtn").classList.toggle("hidden", !connected);
  if (connected) {
    $("accountLabel").textContent = shortAddr(state.account);
    $("networkBadge").textContent = `Bradbury · ${shortAddr(state.account)}`;
    $("networkBadge").classList.add("ok");
  } else {
    $("networkBadge").textContent = "Bradbury · chain 4221";
    $("networkBadge").classList.remove("ok");
  }
}

// ---------- contract client (read-only client when wallet is absent) ----------

// Try the primary Bradbury RPC first, fall back to the secondary RPC
// if it is unreachable. Probes with a cheap eth_chainId call so a dead
// primary fails fast instead of hanging the dApp.
async function makeClient(account) {
  const endpoints = [CONFIG.rpcUrl, CONFIG.rpcFallbackUrl].filter(Boolean);
  let lastErr = null;
  for (const endpoint of endpoints) {
    const client = createClient({
      chain: testnetBradbury,
      ...(account ? { account } : {}),
      endpoint,
    });
    try {
      const chainId = await client.getChainId();
      if (Number(chainId) === CONFIG.chainId) return client;
      lastErr = new Error(`unexpected chainId ${chainId} from ${endpoint}`);
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr || new Error("All Bradbury RPC endpoints unreachable");
}

async function readClient() {
  if (state.client) return state.client;
  return makeClient();
}

function requireContract() {
  esc(CONFIG.contractAddress, "Contract is not deployed yet — set CONTRACT_ADDRESS in config.js after deploying to Bradbury.");
  return CONFIG.contractAddress;
}

function requireAccount() {
  esc(state.account, "Connect your wallet first.");
  esc(state.client, "Connect your wallet first.");
  return state.client;
}

// ---------- fee estimation (standard preset; best-effort) ----------

async function estimateFees(client, request) {
  try {
    if (typeof client.estimateTransactionFees !== "function") return undefined;
    const initial = await client.estimateTransactionFees({
      appealRounds: 1n,
      rotations: [0n, 0n],
    });
    let estimate = initial;
    if (
      typeof client.simulateWriteContract === "function" &&
      typeof client.estimateTransactionFeesFromSimulation === "function"
    ) {
      const simulation = await client.simulateWriteContract({
        ...request,
        includeReceipt: true,
        value: request.value ?? 0n,
        fees: txFees(initial),
      });
      estimate = await client.estimateTransactionFeesFromSimulation({
        appealRounds: 1n,
        rotations: [0n, 0n],
        simulation,
      });
    }
    return estimate;
  } catch (err) {
    console.warn("Fee estimation failed, continuing without preset:", err);
    return undefined;
  }
}

function txFees(estimate) {
  if (!estimate?.distribution) return undefined;
  const fees = { distribution: estimate.distribution };
  if (estimate.messageAllocations) fees.messageAllocations = estimate.messageAllocations;
  const feeValue = estimate.feeValue ?? estimate.fee_value;
  if (feeValue !== undefined) fees.feeValue = feeValue;
  return fees;
}

async function writeTx(functionName, args, opts = {}) {
  const client = requireAccount();
  const address = requireContract();
  const request = {
    address,
    functionName,
    args,
    value: opts.value ?? 0n,
  };
  const feeEstimate = await estimateFees(client, request);
  const fees = txFees(feeEstimate);
  const txHash = await client.writeContract({
    ...request,
    ...(fees ? { fees } : {}),
  });
  log(`${functionName} submitted: ${txHash}`);
  const receipt = await client.waitForTransactionReceipt({
    hash: txHash,
    status: "ACCEPTED",
    retries: opts.retries ?? 24,
    interval: opts.interval ?? 5000,
  });
  return { txHash, receipt };
}

async function readFn(functionName, args = []) {
  const client = await readClient();
  const address = requireContract();
  return normalize(
    await client.readContract({ address, functionName, args })
  );
}

// ---------- reads + rendering ----------

async function loadEscrows() {
  const count = Number(await readFn("get_escrow_count", []));
  $("escrowCount").textContent = count === 0
    ? "No escrows yet — fund the first one above."
    : `${count} escrow(s) on-chain. Newest first.`;
  const items = [];
  for (let i = count - 1; i >= 0; i--) {
    try {
      const e = await readFn("get_escrow", [`escrow-${i}`]);
      items.push(e);
    } catch (err) {
      console.warn(`get_escrow escrow-${i} failed:`, err);
    }
  }
  state.escrows = items;
  renderEscrows();
}

async function loadMyBalance() {
  if (!state.account) {
    $("myBalance").textContent = "—";
    return;
  }
  try {
    const bal = await readFn("get_balance", [state.account]);
    state.myBalanceWei = BigInt(bal);
    $("myBalance").textContent = weiToGen(state.myBalanceWei);
    $("withdrawBtn").disabled = state.myBalanceWei === 0n;
  } catch (err) {
    $("myBalance").textContent = "unavailable";
    console.warn("get_balance failed:", err);
  }
}

function canAct(escrow, role) {
  if (!state.account) return false;
  const me = state.account.toLowerCase();
  const isBuyer = escrow.buyer?.toLowerCase() === me;
  const isSeller = escrow.seller?.toLowerCase() === me;
  if (role === "seller") return isSeller;
  if (role === "buyer") return isBuyer;
  if (role === "party") return isBuyer || isSeller;
  return false;
}

function renderEscrows() {
  const list = $("escrowList");
  list.innerHTML = "";
  if (state.escrows.length === 0) {
    list.innerHTML = '<p class="muted">No escrows loaded yet.</p>';
    return;
  }
  for (const e of state.escrows) {
    const card = document.createElement("div");
    card.className = "escrow";
    const status = e.status || "?";
    card.innerHTML = `
      <header>
        <h3>${e.id || "?"} — ${escapeHtml(e.item || "")}</h3>
        <span class="pill ${status}">${status}</span>
      </header>
      <dl>
        <div><dt>Amount</dt><dd>${weiToGen(e.amount ?? 0)} GEN</dd></div>
        <div><dt>Buyer</dt><dd>${shortAddr(e.buyer)}</dd></div>
        <div><dt>Seller</dt><dd>${shortAddr(e.seller)}</dd></div>
        <div><dt>Qty ordered / claimed / delivered</dt><dd>${e.quantity_expected} / ${e.claimed_quantity} / ${e.quantity_delivered}</dd></div>
        <div><dt>Deadline</dt><dd>${escapeHtml(e.deadline || "")}</dd></div>
        <div><dt>Appeals</dt><dd>${e.appeals} / 3</dd></div>
        <div><dt>Verdict</dt><dd>refund ${weiToGen(e.refund_amount ?? 0)} GEN · release ${weiToGen(e.release_amount ?? 0)} GEN</dd></div>
        ${e.dispute_reason ? `<div><dt>Dispute reason</dt><dd>${escapeHtml(e.dispute_reason)}</dd></div>` : ""}
      </dl>
      <div class="evidence" id="ev-${e.id}"><span class="muted">Loading evidence…</span></div>
      <div class="actions" id="act-${e.id}"></div>
    `;
    list.appendChild(card);
    loadEvidence(e.id);
    renderActions(e);
  }
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  }[c]));
}

async function loadEvidence(escrowId) {
  const box = $(`ev-${escrowId}`);
  if (!box) return;
  try {
    const urls = await readFn("get_escrow_evidence", [escrowId]);
    if (!urls || urls.length === 0) {
      box.innerHTML = '<span class="muted">No evidence attached.</span>';
      return;
    }
    box.innerHTML = `<span class="muted">Evidence:</span> ` + urls.map((u, i) =>
      `<a href="${escapeHtml(u)}" target="_blank" rel="noopener">[${i + 1}] ${escapeHtml(u)}</a>`
    ).join(" ");
  } catch (err) {
    box.innerHTML = '<span class="muted">Evidence unavailable.</span>';
  }
}

function actionBtn(label, disabled, onClick, cls = "") {
  const b = document.createElement("button");
  b.className = `btn small ${cls}`;
  b.textContent = label;
  b.disabled = !!disabled;
  b.addEventListener("click", onClick);
  return b;
}

function renderActions(e) {
  const box = $(`act-${e.id}`);
  if (!box) return;
  box.innerHTML = "";
  const status = e.status;
  const me = state.account ? state.account.toLowerCase() : "";

  // Claim delivery (seller, FUNDED)
  if (status === "FUNDED" && canAct(e, "seller")) {
    const qty = document.createElement("input");
    qty.type = "number"; qty.min = "0"; qty.max = String(e.quantity_expected);
    qty.value = String(e.quantity_expected); qty.placeholder = "Qty delivered";
    const ev = document.createElement("input");
    ev.type = "url"; ev.placeholder = "Evidence URL (https://…), optional";
    box.append(qty, ev, actionBtn("Claim delivery", false, () =>
      doClaimDelivery(e.id, Number(qty.value), ev.value.trim())));
  }
  // Confirm delivery (buyer, DELIVERED)
  if (status === "DELIVERED" && canAct(e, "buyer")) {
    box.append(actionBtn("Confirm delivery (full release)", false, () =>
      doWrite("confirm_delivery", [e.id], `Delivery confirmed for ${e.id}. Seller paid in full.`)));
  }
  // Open dispute (either party, FUNDED or DELIVERED)
  if ((status === "FUNDED" || status === "DELIVERED") && canAct(e, "party")) {
    const reason = document.createElement("input");
    reason.type = "text"; reason.maxLength = 200;
    reason.placeholder = "Dispute reason (letters/numbers/space - _ . ,)";
    box.append(reason, actionBtn("Open dispute", false, () =>
      doWrite("open_dispute", [e.id, reason.value.trim()], `Dispute opened for ${e.id}.`)));
  }
  // Resolve dispute (anyone, DISPUTED) — the AI jury runs here.
  if (status === "DISPUTED") {
    box.append(actionBtn(
      "Resolve dispute (AI jury)",
      !state.account,
      () => doResolve(e.id),
      "primary"
    ));
  }
  // Appeal (either party, RESOLVED, appeals left)
  if (status === "RESOLVED" && canAct(e, "party") && Number(e.appeals) < 3) {
    box.append(actionBtn(`Appeal (panel ${2 ** (Number(e.appeals) + 1)} rounds)`, false, () =>
      doWrite("appeal", [e.id], `Appeal filed for ${e.id}. It returns to DISPUTED for a bigger jury panel.`)));
  }
  if (!state.account) {
    const note = document.createElement("span");
    note.className = "muted";
    note.textContent = "Connect your wallet to act on this escrow.";
    box.append(note);
  }
  const ex = document.createElement("a");
  ex.href = `${CONFIG.explorerUrl}/address/${CONFIG.contractAddress}`;
  ex.target = "_blank"; ex.rel = "noopener"; ex.className = "muted";
  ex.textContent = "View contract on explorer";
  box.append(ex);
}

// ---------- writes ----------

async function doWrite(functionName, args, successMsg, opts = {}) {
  try {
    const { txHash } = await writeTx(functionName, args, opts);
    log(`${successMsg} Tx: ${txHash}`, "ok");
    await refreshAll();
  } catch (err) {
    log(`${functionName} failed: ${err.message || err}`, "err");
    alert(`${functionName} failed: ${err.message || err}`);
  }
}

async function doClaimDelivery(escrowId, qty, evidenceUrl) {
  if (!Number.isInteger(qty) || qty < 0) {
    alert("Quantity delivered must be a whole number ≥ 0.");
    return;
  }
  const urls = evidenceUrl ? [evidenceUrl] : [];
  if (urls.length > 0 && !/^https:\/\/\S+$/.test(urls[0])) {
    alert("Evidence URL must start with https:// and contain no spaces.");
    return;
  }
  await doWrite("claim_delivery", [escrowId, qty, JSON.stringify(urls)],
    `Delivery claimed for ${escrowId} (${qty} units).`);
}

async function doResolve(escrowId) {
  if (!confirm("Run the AI jury on this dispute? Validators will read the evidence and vote. This can take several minutes.")) return;
  try {
    const { txHash } = await writeTx("resolve_dispute", [escrowId], { retries: 120, interval: 10000 });
    log(`AI jury resolved ${escrowId}. Tx: ${txHash}`, "ok");
    await refreshAll();
  } catch (err) {
    log(`resolve_dispute failed: ${err.message || err}`, "err");
    alert(`resolve_dispute failed: ${err.message || err}`);
  }
}

async function doFund(ev) {
  ev.preventDefault();
  const msg = $("fundMsg");
  msg.textContent = "";
  msg.className = "msg";
  try {
    const seller = $("sellerInput").value.trim();
    const item = $("itemInput").value.trim();
    const qty = Number($("qtyInput").value);
    const amountGen = Number($("amountInput").value);
    const deadline = $("deadlineInput").value;
    esc(/^0x[0-9a-fA-F]{40}$/.test(seller), "Seller must be a valid 0x address.");
    esc(state.account && seller.toLowerCase() !== state.account.toLowerCase(), "Buyer and seller must be different.");
    esc(/^[A-Za-z0-9 _\-.,]{1,64}$/.test(item), "Item: 1–64 chars, letters/numbers/space - _ . , only.");
    esc(Number.isInteger(qty) && qty > 0, "Quantity must be a whole number > 0.");
    esc(Number.isInteger(amountGen) && amountGen > 0, "Amount must be whole GEN > 0.");
    esc(/^\d{4}-\d{2}-\d{2}$/.test(deadline), "Deadline must be a date (YYYY-MM-DD).");
    msg.textContent = "Submitting… confirm the transaction in MetaMask.";
    const { txHash } = await writeTx("fund", [seller, item, qty, deadline], { value: genToWei(amountGen) });
    msg.textContent = `Escrow funded! Tx: ${txHash}`;
    msg.className = "msg ok";
    log(`Escrow funded: ${amountGen} GEN for "${item}" (seller ${shortAddr(seller)}). Tx: ${txHash}`, "ok");
    $("fundForm").reset();
    $("qtyInput").value = "1";
    $("amountInput").value = "1";
    await refreshAll();
  } catch (err) {
    msg.textContent = `Failed: ${err.message || err}`;
    msg.className = "msg err";
    log(`fund failed: ${err.message || err}`, "err");
  }
}

async function doWithdraw() {
  const msg = $("withdrawMsg");
  msg.textContent = "";
  msg.className = "msg";
  try {
    const { txHash } = await writeTx("withdraw", []);
    msg.textContent = `Withdrawn! Tx: ${txHash}`;
    msg.className = "msg ok";
    log(`Withdrew claimable balance. Tx: ${txHash}`, "ok");
    await refreshAll();
  } catch (err) {
    msg.textContent = `Failed: ${err.message || err}`;
    msg.className = "msg err";
    log(`withdraw failed: ${err.message || err}`, "err");
  }
}

async function refreshAll() {
  if (!CONFIG.contractAddress) return;
  try {
    await loadEscrows();
    await loadMyBalance();
  } catch (err) {
    log(`Refresh failed: ${err.message || err}`, "err");
  }
}

// ---------- deploy status + init ----------

async function renderDeployStatus() {
  const banner = $("deployBanner");
  const statusEl = $("deployStatus");
  const detailEl = $("deployDetail");
  if (!CONFIG.contractAddress) {
    banner.classList.remove("ok");
    statusEl.textContent = "NOT DEPLOYED on Bradbury yet";
    detailEl.innerHTML =
      `The escrow contract has not been deployed to Bradbury (chain 4221) yet, so actions are disabled. ` +
      `The page itself is live — connect a wallet and the UI will activate once a contract address is set in <code>config.js</code>. ` +
      `Deploy steps: <a href="${CONFIG.repoUrl}/blob/main/DEPLOY.md" target="_blank" rel="noopener">DEPLOY.md</a> · ` +
      `faucet: <a href="${CONFIG.faucetUrl}" target="_blank" rel="noopener">100 GEN / 7 days</a>.`;
    $("fundBtn").disabled = true;
    $("withdrawBtn").disabled = true;
    $("escrowCount").textContent = "Contract not deployed — nothing to list.";
    return;
  }
  banner.classList.add("ok");
  statusEl.textContent = "DEPLOYED";
  detailEl.innerHTML =
    `Contract <code>${escapeHtml(CONFIG.contractAddress)}</code> on Bradbury. ` +
    `<a href="${CONFIG.explorerUrl}/address/${CONFIG.contractAddress}" target="_blank" rel="noopener">View on explorer</a>`;
  $("fundBtn").disabled = false;
}

function init() {
  $("connectBtn").addEventListener("click", () =>
    connectWallet().catch((err) => {
      log(`Connect failed: ${err.message || err}`, "err");
      alert(`Connect failed: ${err.message || err}`);
    }));
  $("disconnectBtn").addEventListener("click", disconnectWallet);
  $("fundForm").addEventListener("submit", doFund);
  $("withdrawBtn").addEventListener("click", doWithdraw);
  $("refreshBtn").addEventListener("click", refreshAll);
  if (window.ethereum) {
    window.ethereum.on("accountsChanged", async (accounts) => {
      state.account = accounts[0] || null;
      state.client = state.account
        ? await makeClient(state.account)
        : null;
      renderWallet();
      refreshAll();
    });
    window.ethereum.on("chainChanged", () => window.location.reload());
  }
  renderDeployStatus();
  if (CONFIG.contractAddress) refreshAll();
  log("AI Jury Escrow dApp loaded. " + (CONFIG.contractAddress ? "Contract configured." : "Contract not deployed yet — read-only status mode."));
}

init();
