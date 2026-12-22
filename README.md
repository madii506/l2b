# L2B · Bitcoin is now a Solana layer 2

Every Bitcoin block, in full, written into Solana and checked against Bitcoin's own proof of work.

## What is in here

| Path | What it does |
|---|---|
| `index.html`, `docs.html`, `404.html` | The site (static, no build step). `<title>` is `L2B`. |
| `assets/js/btc.js` | Bitcoin block verification in plain JS: SHA-256, SegWit parser, txids, merkle root, witness commitment, proof of work, weight. Tested on real blocks: mainnet 413,567 (Bitcoin Core's bench block), a mainnet SegWit block and a testnet SegWit block (rust-bitcoin's test data). |
| `assets/js/l2bfmt.js` | The L2B wire format: 20-byte label + 900-byte pieces, `createWithSeed` addresses, the seal, base58, a raw Solana tx reader. Shared by page, API and poster. |
| `assets/js/app.js`, `hero.js`, `seam.js`, `verify-worker.js` | The page: WebGL hero (assembles on load, comes apart on scroll), scroll scenes, live data, the in-browser verifier (runs in a worker). |
| `assets/js/bg.js` | The living background: one WebGL layer of dust, currents and falling bits whose colours follow the descent from Bitcoin to Solana. |
| `assets/js/fx.js` | Motion layer: word-by-word headings, decoding eyebrows, magnetic buttons, tilting cards, cursor ring, progress line, section numbers, FAQ slides. |
| `assets/js/mine.js`, `miner-worker.js`, `sha-fast.js` | "Try it yourself": hashes the newest real header in the browser with a midstate SHA-256 (1+ MH/s a core), stops after a minute. |
| `assets/js/clocks.js` | "Two clocks": time since the last Bitcoin block, the last 14 real gaps, Solana's live slot, the last ten minutes of both chains. |
| `assets/js/charts.js` | The attacker-odds chart (whitepaper section 11) and the fee flow loop. |
| `assets/js/vendor/lenis.mjs` | Lenis 1.3.4 (MIT) for smooth scrolling on desktop. |
| `api/l2b.js` | Vercel function: `cfg`, `btc`, `block`, `raw`, `ledger`, `chunks`, `status`, `sol`. Bitcoin from mempool.space (Blockstream fallback), SOL price from Jupiter (Coinbase fallback), Solana via `RPC_URL` / `HELIUS_API_KEY`. |
| `scripts/poster.mjs` | The poster: verifies each block, sends its pieces, resumes after interruptions, seals it, claims creator fees about hourly. |
| `.github/workflows/poster.yml` | Runs the poster every 10 minutes. |
| `dev/` | Local mock server and the QA suite (not deployed). |

## Addresses (derived, nobody holds a key)

- L2B tag (every piece): `EX3qSPHiN91RhVprnb2xfZJh4bvn3P1dHbDKMoHKBzVw`
- Seal tag (one per block): `A7zDF4xEStut4wCCzwWQCU8krRNStM3dkGu4h53cn41n`
- Block N: `createWithSeed(SystemProgram, "l2b:" + N, Noop)`

## Deploy

1. Upload everything to the GitHub repo (the workflow file needs `.github/workflows/poster.yml`).
2. Import the repo on Vercel. No build command. Node 22.
3. Vercel environment variables (all optional until launch):
   - `L2B_KEEPER_PUBKEY` the poster wallet's **public** key (the site shows it and reads its seals)
   - `RPC_URL` or `HELIUS_API_KEY` (public RPC works but is rate limited)
   - `L2B_CA`, `L2B_X`, `L2B_POOL` (pump by default) once the token exists
   - `START_HEIGHT`, `EVERY`, `CONFIRMATIONS`, `TPS` (same values as the poster)
4. GitHub → Settings → Secrets and variables → Actions:
   - secret `L2B_KEEPER_KEY` (the poster wallet's secret key: set it yourself, never in the code)
   - secret `RPC_URL` or `HELIUS_API_KEY`
   - variables `START_HEIGHT`, `EVERY`, `L2B_CA`, `L2B_POOL` as needed
5. After the first deploy, change `og:image` / `twitter:image` in `index.html` and `docs.html` to the absolute URL (`https://<domain>/og.jpg`) so X shows the card.

## Money

- Base fee 5,000 lamports per piece. A 1.6 MB block is about 1,779 transactions, 0.0089 SOL.
- Every block (144 a day): about 1.3 SOL a day at today's sizes. `EVERY=6` posts one block an hour: about 0.21 SOL a day.
- Launch the token from the poster wallet so its creator fees land there; the poster claims them about hourly.
- The poster stops itself below 0.02 SOL.

## Honest status

- Format, verification and the poster's dry run are tested on real Bitcoin blocks. The poster has not sent a mainnet transaction yet: its first run is its first test. Watch the first workflow log.
- Step 2 (the on-chain judge) and step 3 (the way home) are designs in the docs, not code.

## Local

```
npm install
node dev/server.mjs                 # http://localhost:8992 with fixture data
MOCK_LEDGER=1 PORT=8993 node dev/server.mjs
node dev/qa.mjs                     # the QA suite at 1440 and 390
node dev/test-btc.mjs && node dev/test-fmt.mjs
DRY=1 BLOCK_FILE=<raw block> START_HEIGHT=<h> node scripts/poster.mjs
```
