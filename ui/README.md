# Hosting the UI

`ui/` is a static site — `index.html`, `app.js`, and `deployed.json` (written by `npm run deploy`). **No build step.** Host the folder anywhere.

## Your own domain / any static host
Upload the contents of `ui/` to your web root so `index.html` is served at `https://yourdomain.com/`. Done.

## GitHub Pages
1. Push your fork.
2. **Settings → Pages** → deploy from a branch. Either move `ui/` to a `/docs` folder and pick `/docs`, or publish the `ui` folder via an action.
3. (Optional) set a custom domain in the Pages settings.

## Netlify / Vercel / Cloudflare Pages
Create a project from your repo and set the **publish / output directory** to `ui`. No build command needed.

## Local preview
```bash
cd ui && python3 -m http.server 8080      # → http://localhost:8080
```
Opening `index.html` via `file://` won't work — `fetch('./deployed.json')` needs to be served over http.

## Notes
- `deployed.json` holds only **public** info (contract address, chain, token settings) — safe to publish.
- The UI reads token data through the `chain.rpc` from your config and sends transactions via the **visitor's own wallet**. It never has access to any private key.
- Re-point the UI at a new deployment by re-running `npm run deploy` (it overwrites `deployed.json`) and re-uploading.
- `ethers` is loaded from a CDN (`esm.sh`). To run fully self-hosted/offline, download `ethers@6` and change the import at the top of `app.js` to a local path.
