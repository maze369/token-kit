// app.js — static token UI. Zero build: ethers loaded from CDN. Reads deployed.json.
import { ethers } from 'https://esm.sh/ethers@6.13.0';

const ABI = [
  'function name() view returns (string)',
  'function symbol() view returns (string)',
  'function decimals() view returns (uint8)',
  'function totalSupply() view returns (uint256)',
  'function balanceOf(address) view returns (uint256)',
  'function transfer(address,uint256) returns (bool)',
  'function owner() view returns (address)',
  'function mintable() view returns (bool)',
  'function mint(address,uint256)',
  'function nextClaimAt(address) view returns (uint256)',
  'function claim()',
];

const $ = id => document.getElementById(id);
const short = a => a.slice(0, 6) + '…' + a.slice(-4);
const fmt = (x, d) => Number(ethers.formatUnits(x, d)).toLocaleString(undefined, { maximumFractionDigits: 6 });
const note = (el, msg, kind = '') => { el.textContent = msg || ''; el.className = 'note' + (kind ? ' ' + kind : ''); };

let D, ro, roToken, signer, signerToken, account;

async function init() {
  D = await fetch('./deployed.json').then(r => r.json()).catch(() => null);
  if (!D) { document.querySelector('.wrap').innerHTML = '<div class="card">No <code>deployed.json</code> yet — run <code>npm run deploy</code> first, then host this folder.</div>'; return; }

  document.title = D.ui?.title || D.token.name;
  $('title').textContent = D.ui?.title || D.token.name;
  $('t-name').textContent = D.token.name;
  $('t-sym').textContent = D.token.symbol; $('b-sym').textContent = D.token.symbol;
  $('t-mint').textContent = D.token.mintable ? 'mintable' : 'fixed supply';
  $('t-chain').textContent = `${D.chainName} (${D.chainId})`;
  const a = $('t-addr'); a.textContent = short(D.address);
  if (D.explorer) a.href = D.explorer + '/address/' + D.address; else a.removeAttribute('href');
  if (D.token.faucet?.enabled) { $('faucet-card').classList.remove('hide'); $('f-amt').textContent = D.token.faucet.amount + ' ' + D.token.symbol; }
  $('footer').innerHTML = D.ui?.url ? `<a href="${D.ui.url}">${D.ui.url.replace(/^https?:\/\//, '')}</a> · powered by token-kit` : 'powered by token-kit';

  ro = new ethers.JsonRpcProvider(D.rpc, D.chainId, { staticNetwork: true });
  roToken = new ethers.Contract(D.address, ABI, ro);
  refreshInfo();

  $('connect').onclick = connect;
  $('add-token').onclick = addToken;
  $('x-send').onclick = transfer;
  $('f-claim').onclick = claimFaucet;
  $('m-send').onclick = mint;
  if (window.ethereum?.selectedAddress) connect();
}

async function refreshInfo() {
  try { $('t-supply').textContent = fmt(await roToken.totalSupply(), D.token.decimals) + ' ' + D.token.symbol; } catch {}
  if (account) refreshBalance();
}
async function refreshBalance() {
  try {
    $('b-amt').textContent = fmt(await roToken.balanceOf(account), D.token.decimals);
    $('b-addr').textContent = 'connected: ' + short(account);
  } catch {}
}

async function connect() {
  if (!window.ethereum) return note($('x-note'), 'No wallet found — install MetaMask or a Web3 wallet.', 'err');
  await window.ethereum.request({ method: 'eth_requestAccounts' });
  await ensureNetwork();
  signer = await new ethers.BrowserProvider(window.ethereum).getSigner();
  account = await signer.getAddress();
  signerToken = new ethers.Contract(D.address, ABI, signer);
  $('connect').textContent = short(account);
  refreshBalance();
  if (D.token.mintable && account.toLowerCase() === (D.token.owner || '').toLowerCase()) $('mint-card').classList.remove('hide');
  if (D.token.faucet?.enabled) updateFaucet();
  window.ethereum.on?.('accountsChanged', () => location.reload());
  window.ethereum.on?.('chainChanged', () => location.reload());
}

async function ensureNetwork() {
  const hex = '0x' + D.chainId.toString(16);
  try { await window.ethereum.request({ method: 'wallet_switchEthereumChain', params: [{ chainId: hex }] }); }
  catch (e) {
    if (e.code === 4902) await window.ethereum.request({ method: 'wallet_addEthereumChain', params: [{
      chainId: hex, chainName: D.chainName, rpcUrls: [D.rpc],
      nativeCurrency: D.nativeCurrency || { name: 'Ether', symbol: 'ETH', decimals: 18 },
      blockExplorerUrls: D.explorer ? [D.explorer] : [],
    }] });
  }
}

async function withTx(el, ok, fn) {
  try { note(el, 'Confirm in wallet…'); const tx = await fn(); note(el, 'Pending…'); await tx.wait(); note(el, ok + ' ✓', 'ok'); refreshInfo(); }
  catch (e) { note(el, (e.shortMessage || e.reason || e.message || 'failed').slice(0, 140), 'err'); }
}

async function transfer() {
  if (!signer) return connect();
  const to = $('x-to').value.trim();
  if (!ethers.isAddress(to)) return note($('x-note'), 'Invalid recipient address', 'err');
  await withTx($('x-note'), 'Sent', () => signerToken.transfer(to, ethers.parseUnits($('x-amt').value.trim() || '0', D.token.decimals)));
}
async function mint() {
  if (!signer) return connect();
  const to = $('m-to').value.trim() || account;
  if (!ethers.isAddress(to)) return note($('m-note'), 'Invalid recipient address', 'err');
  await withTx($('m-note'), 'Minted', () => signerToken.mint(to, ethers.parseUnits($('m-amt').value.trim() || '0', D.token.decimals)));
}
async function claimFaucet() {
  if (!signer) return connect();
  await withTx($('f-note'), 'Claimed', () => signerToken.claim());
  setTimeout(updateFaucet, 1500);
}
async function updateFaucet() {
  if (!account) return;
  try {
    const next = Number(await roToken.nextClaimAt(account)) * 1000, now = Date.now();
    if (next > now) { $('f-claim').disabled = true; note($('f-info'), 'Next claim available in ~' + Math.ceil((next - now) / 60000) + ' min'); }
    else { $('f-claim').disabled = false; note($('f-info'), 'Available to claim now.'); }
  } catch {}
}
async function addToken() {
  if (!window.ethereum) return;
  await window.ethereum.request({ method: 'wallet_watchAsset', params: { type: 'ERC20', options: { address: D.address, symbol: D.token.symbol, decimals: D.token.decimals } } });
}

init();
