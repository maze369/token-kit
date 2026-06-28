#!/usr/bin/env node
// deploy.mjs — compile + deploy contracts/Token.sol from config.yaml,
// then write ui/deployed.json so the UI knows the address + settings.
//
//   PRIVATE_KEY=0x<64hex> npm run deploy        (CONFIG=path overrides config.yaml)
import { ethers } from 'ethers';
import solc from 'solc';
import { parse as parseYaml } from 'yaml';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const die = m => { console.error('✗ ' + m); process.exit(1); };

const PK = process.env.PRIVATE_KEY;
const CONFIG_PATH = process.env.CONFIG || path.join(ROOT, 'config.yaml');
if (!PK || !/^0x[0-9a-fA-F]{64}$/.test(PK)) die('set PRIVATE_KEY=0x<64-hex> (the deployer wallet)');
if (!fs.existsSync(CONFIG_PATH)) die(`no config: ${CONFIG_PATH}  —  run: cp config.example.yaml config.yaml`);

const cfg = parseYaml(fs.readFileSync(CONFIG_PATH, 'utf8')) || {};
const t = cfg.token || {}, ch = cfg.chain || {};
for (const [k, v] of Object.entries({ 'token.name': t.name, 'token.symbol': t.symbol, 'chain.rpc': ch.rpc, 'chain.chainId': ch.chainId }))
  if (v == null || v === '') die(`config.yaml missing ${k}`);
const decimals = Number(t.decimals ?? 18);
const fa = (t.faucet && t.faucet.enabled) ? t.faucet : null;

// ── compile (resolve OpenZeppelin imports from node_modules) ──────────────
const SRC = fs.readFileSync(path.join(ROOT, 'contracts', 'Token.sol'), 'utf8');
const findImport = p => {
  for (const fp of [path.join(ROOT, 'node_modules', p), path.join(ROOT, p)]) {
    try { return { contents: fs.readFileSync(fp, 'utf8') }; } catch {}
  }
  return { error: 'not found: ' + p };
};
console.log('• compiling Token.sol …');
const out = JSON.parse(solc.compile(JSON.stringify({
  language: 'Solidity',
  sources: { 'Token.sol': { content: SRC } },
  settings: { optimizer: { enabled: true, runs: 200 }, evmVersion: 'shanghai', outputSelection: { '*': { '*': ['abi', 'evm.bytecode.object'] } } },
}), { import: findImport }));
const fatal = (out.errors || []).filter(e => e.severity === 'error');
if (fatal.length) die('compile failed:\n' + fatal.map(e => e.formattedMessage).join('\n'));
const art = out.contracts['Token.sol'].Token;

// ── deploy ────────────────────────────────────────────────────────────────
const provider = new ethers.JsonRpcProvider(ch.rpc, Number(ch.chainId), { staticNetwork: true });
const wallet = new ethers.Wallet(PK, provider);
const owner = (t.owner && /^0x[0-9a-fA-F]{40}$/.test(t.owner)) ? ethers.getAddress(t.owner) : wallet.address;
const initialSupply = ethers.parseUnits(String(t.initialSupply ?? 0), decimals);
const faucetAmount = fa ? ethers.parseUnits(String(fa.amount ?? 0), decimals) : 0n;
const faucetCooldown = fa ? BigInt(Math.trunc(Number(fa.cooldownSeconds ?? 86400))) : 0n;
const overrides = ch.legacyGasPrice ? { gasPrice: BigInt(ch.legacyGasPrice) } : {};

console.log(`• deployer ${wallet.address}  →  ${ch.name || 'chain'} (${ch.chainId})`);
console.log(`• ${t.name} (${t.symbol}), ${decimals} dec, supply ${t.initialSupply ?? 0}, mintable ${!!t.mintable}, faucet ${fa ? fa.amount + '/' + (fa.cooldownSeconds ?? 86400) + 's' : 'off'}, owner ${owner}`);

const factory = new ethers.ContractFactory(art.abi, '0x' + art.evm.bytecode.object, wallet);
const token = await factory.deploy(t.name, t.symbol, decimals, initialSupply, !!t.mintable, faucetAmount, faucetCooldown, owner, overrides);
console.log('• deploy tx', token.deploymentTransaction().hash);
await token.waitForDeployment();
const address = await token.getAddress();
console.log('✓ Token deployed at', address);

// ── write ui/deployed.json ──────────────────────────────────────────────────
const nc = ch.nativeCurrency || {};
const deployed = {
  address,
  chainId: Number(ch.chainId),
  chainName: ch.name || '',
  rpc: ch.rpc,
  explorer: (ch.explorer || '').replace(/\/$/, ''),
  nativeCurrency: { name: nc.name || 'Ether', symbol: nc.symbol || 'ETH', decimals: Number(nc.decimals ?? 18) },
  token: {
    name: t.name, symbol: t.symbol, decimals, mintable: !!t.mintable, owner,
    faucet: fa ? { enabled: true, amount: String(fa.amount), cooldownSeconds: Number(fa.cooldownSeconds ?? 86400) } : { enabled: false },
  },
  ui: { title: (cfg.ui && cfg.ui.title) || t.name, url: (cfg.ui && cfg.ui.url) || '' },
};
fs.writeFileSync(path.join(ROOT, 'ui', 'deployed.json'), JSON.stringify(deployed, null, 2));
console.log('✓ wrote ui/deployed.json');
console.log(`\nExplorer: ${deployed.explorer ? deployed.explorer + '/address/' + address : '(set chain.explorer in config)'}`);
console.log('Next: host the ui/ folder on your domain — see ui/README.md.');
