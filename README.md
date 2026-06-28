# token-kit

Configure, deploy, and host your own **ERC-20 token** — contract **and** UI, no code required. Clone it, edit one file, run one command, host a folder. MIT-licensed, free to use.

## What you get

- **`contracts/Token.sol`** — a configurable ERC-20: name · symbol · decimals · initial supply · optional **owner mint** · optional public **faucet** · holder **burn**. Plain OpenZeppelin, nothing exotic.
- **`npm run deploy`** — compiles + deploys to any EVM chain straight from your config, then writes `ui/deployed.json`.
- **`ui/`** — a static page (HTML + JS, **zero build**): connect wallet, see supply + your balance, transfer, claim the faucet, and (if you're the owner) mint. Host it on any domain.

## Quickstart

```bash
git clone <your-fork-of-this-repo> token-kit && cd token-kit
npm install

cp config.example.yaml config.yaml      # then edit config.yaml (see below)

PRIVATE_KEY=0xYOUR_DEPLOYER_KEY npm run deploy
```

`deploy` compiles `Token.sol`, deploys it with your settings, and writes `ui/deployed.json`. **Your key is read from the env var only — never written to disk.** Then host the `ui/` folder (see [`ui/README.md`](ui/README.md)).

## Configure (`config.yaml`)

| Field | Meaning |
|---|---|
| `token.name` / `symbol` / `decimals` | the basics (decimals usually 18) |
| `token.initialSupply` | whole tokens minted to the owner at deploy (`0` = none) |
| `token.mintable` | `true` = owner can mint more later · `false` = **fixed supply forever** |
| `token.owner` | address that owns the token + gets the supply (blank = the deployer) |
| `token.faucet.enabled` | `true` = anyone can `claim()` tokens from the UI |
| `token.faucet.amount` / `cooldownSeconds` | per-claim amount + wait between claims |
| `chain.name` / `chainId` / `rpc` / `explorer` | the EVM chain to deploy on |
| `chain.nativeCurrency` | the chain's gas coin (`name` / `symbol` / `decimals`) — used when the UI adds the network to a wallet |
| `chain.legacyGasPrice` | optional — pin a legacy gas price (wei) on chains that need it |
| `ui.title` / `url` | UI heading + the public URL you'll host it at |

## How it works

- The token is a standard ERC-20. `mint()` is owner-only and reverts entirely if you deployed with `mintable: false` — so a fixed-supply token is **credibly capped** on-chain. `claim()` is the public faucet (reverts if `amount` is 0). `burn()` lets any holder burn their own.
- The UI reads everything it needs from `ui/deployed.json` (address, chain, settings) — no secrets, safe to host publicly. It uses your `chain.rpc` for reads and the visitor's wallet for writes.

## Verify the contract (optional)

Standard build: **solc 0.8.22, optimizer 200 runs, evmVersion `shanghai`**, OpenZeppelin v5. Use those settings on your block explorer's verify form.

## Notes & safety

- The **faucet mints to anyone** — use it for testnets / giveaways, not a scarce mainnet token.
- This is a plain ERC-20 with no admin backdoors beyond optional `mint` (owner-only). **Read `contracts/Token.sol` before any mainnet use — no audit is implied.**
- Never paste your private key into a file or commit it. `config.yaml`, `node_modules/`, and `ui/deployed.json` are gitignored by default.

## License

MIT — do whatever you want.
