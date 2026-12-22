// L2B poster: writes every Bitcoin block, in full, into Solana, and seals it.
// One run: claim creator fees (first run of each hour), check the balance, pick the next block, verify it against its
// own proof of work, send every piece that is not on Solana yet, confirm, retry, then seal. A run that is cut short
// picks up where it stopped: the block's own address lists every piece already posted.
//
// Environment
//   L2B_KEEPER_KEY           the poster wallet's secret key (JSON array or base58). A GitHub secret, never in code.
//   RPC_URL | HELIUS_API_KEY Solana RPC (the public one works, slowly)
//   START_HEIGHT             first block when nothing is sealed yet (default: the newest confirmed block)
//   EVERY                    post every Nth block (default 1 = every block)
//   CONFIRMATIONS            Bitcoin confirmations to wait for (default 2)
//   TPS                      pieces sent per second (default 6)
//   PRIORITY_MICROLAMPORTS   priority fee per compute unit (default 0 = none)
//   MAX_SECONDS              stop sending after this long (default 500, inside a 10-minute schedule)
//   MIN_SOL                  never spend below this balance (default 0.02)
//   L2B_CA, L2B_POOL         claim the token's creator fees through PumpPortal once it exists (pool: pump by default)
//   DRY=1                    build and measure every transaction, send nothing
//   BLOCK_FILE               use this raw block file instead of downloading (its height comes from START_HEIGHT)
import fs from 'node:fs';
import { Keypair, PublicKey, Transaction, TransactionInstruction, ComputeBudgetProgram, VersionedTransaction } from '@solana/web3.js';
import * as F from '../assets/js/l2bfmt.js';
import { verifyBlock, sha256, hex } from '../assets/js/btc.js';

const env = process.env;
const RPC = env.RPC_URL || (env.HELIUS_API_KEY ? `https://mainnet.helius-rpc.com/?api-key=${env.HELIUS_API_KEY}` : 'https://api.mainnet-beta.solana.com');
const EVERY = Math.max(1, Number(env.EVERY) || 1), CONF = Math.max(1, Number(env.CONFIRMATIONS) || 2);
const TPS = Math.max(1, Number(env.TPS) || 6), PRIO = Math.max(0, Number(env.PRIORITY_MICROLAMPORTS) || 0);
const MAX_MS = (Number(env.MAX_SECONDS) || 500) * 1000, MIN_SOL = Number(env.MIN_SOL ?? 0.02);
const DRY = env.DRY === '1' || env.DRY === 'true';
const MP = 'https://mempool.space/api', BS = 'https://blockstream.info/api';
const T0 = Date.now();
const log = (...a) => console.log(`[${((Date.now() - T0) / 1000).toFixed(1)}s]`, ...a);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const left = () => MAX_MS - (Date.now() - T0);

function keeper() {
  const k = (env.L2B_KEEPER_KEY || '').trim();
  if (!k) return null;
  const bytes = k.startsWith('[') ? Uint8Array.from(JSON.parse(k)) : F.b58decode(k);
  return Keypair.fromSecretKey(bytes);
}
async function get(url, type = 'json', ms = 20000) {
  const c = new AbortController(), t = setTimeout(() => c.abort(), ms);
  try {
    const r = await fetch(url, { signal: c.signal, headers: { 'user-agent': 'l2b-poster/1' } });
    if (!r.ok) throw new Error(new URL(url).host + ' ' + r.status);
    return type === 'json' ? r.json() : type === 'text' ? (await r.text()).trim() : new Uint8Array(await r.arrayBuffer());
  } finally { clearTimeout(t); }
}
const first = async (...fns) => { let e; for (const f of fns) { try { return await f(); } catch (x) { e = x; } } throw e; };
async function rpc(calls) {
  const body = calls.map((c, i) => ({ jsonrpc: '2.0', id: i, method: c[0], params: c[1] }));
  for (let a = 0; a < 5; a++) {
    const r = await fetch(RPC, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    if (r.status === 429) { await sleep(800 * (a + 1)); continue; }
    if (!r.ok) throw new Error('solana rpc ' + r.status);
    const j = await r.json();
    return (Array.isArray(j) ? j : [j]).sort((x, y) => x.id - y.id).map(x => { if (x.error) throw new Error(x.error.message); return x.result; });
  }
  throw new Error('solana rpc keeps rate limiting');
}
const one = async (m, p) => (await rpc([[m, p]]))[0];
async function sigsFor(address, max) {
  const out = []; let before;
  while (out.length < max) {
    const res = await one('getSignaturesForAddress', [address, { limit: Math.min(1000, max - out.length), before, commitment: 'confirmed' }]);
    if (!res || !res.length) break;
    out.push(...res.filter(s => !s.err)); before = res[res.length - 1].signature;
    if (res.length < 1000) break;
  }
  return out;
}
async function txs(sigs) {
  const out = [];
  for (let i = 0; i < sigs.length; i += 50) {
    const res = await rpc(sigs.slice(i, i + 50).map(s => ['getTransaction', [s, { encoding: 'base64', maxSupportedTransactionVersion: 0, commitment: 'confirmed' }]]));
    res.forEach((r, k) => { if (r && r.transaction && !(r.meta && r.meta.err)) out.push({ sig: sigs[i + k], tx: F.readTx(Buffer.from(r.transaction[0], 'base64')) }); });
  }
  return out;
}
// the highest block this poster has sealed
async function lastSealed(me) {
  const sigs = (await sigsFor(F.TAG_SEAL(), 200)).map(s => s.signature);
  let best = null;
  for (const t of await txs(sigs)) {
    if (t.tx.signer !== me) continue;
    const m = t.tx.ixs.find(x => x.program === F.MEMO), s = m && F.parseSeal(Buffer.from(m.data).toString('utf8'));
    if (s && (best == null || s.height > best)) best = s.height;
  }
  return best;
}
// which pieces of block h are already on Solana
async function landed(h, me) {
  const got = new Set();
  const sigs = (await sigsFor(F.blockAddress(h), 6000)).map(s => s.signature);
  for (const t of await txs(sigs)) {
    if (t.tx.signer !== me) continue;
    for (const ix of t.tx.ixs) if (ix.program === F.NOOP) { const c = F.decodeChunk(ix.data); if (c && c.height === h) got.add(c.index); }
  }
  return got;
}
async function blockAt(h) {
  if (env.BLOCK_FILE) { const raw = new Uint8Array(fs.readFileSync(env.BLOCK_FILE)); return { raw, hash: verifyBlock(raw).hash }; }
  const hash = await first(() => get(MP + '/block-height/' + h, 'text'), () => get(BS + '/block-height/' + h, 'text'));
  const raw = await first(() => get(MP + '/block/' + hash + '/raw', 'bin', 60000), () => get(BS + '/block/' + hash + '/raw', 'bin', 60000));
  return { raw, hash };
}
const noop = (data, keys) => new TransactionInstruction({ programId: new PublicKey(F.NOOP), keys: keys.map(k => ({ pubkey: new PublicKey(k), isSigner: false, isWritable: false })), data: Buffer.from(data) });
function pieceTx(payer, blockhash, h, piece) {
  const t = new Transaction({ feePayer: payer.publicKey, recentBlockhash: blockhash });
  if (PRIO) t.add(ComputeBudgetProgram.setComputeUnitLimit({ units: F.PIECE_CU }), ComputeBudgetProgram.setComputeUnitPrice({ microLamports: PRIO }));
  t.add(noop(piece, [F.blockAddress(h), F.TAG_ALL()]));
  t.sign(payer);
  return t.serialize();
}
function sealTx(payer, blockhash, h, seal) {
  const t = new Transaction({ feePayer: payer.publicKey, recentBlockhash: blockhash });
  if (PRIO) t.add(ComputeBudgetProgram.setComputeUnitLimit({ units: 30000 }), ComputeBudgetProgram.setComputeUnitPrice({ microLamports: PRIO }));
  t.add(new TransactionInstruction({ programId: new PublicKey(F.MEMO), keys: [], data: Buffer.from(F.sealText(seal)) }));   // Memo takes no accounts
  t.add(noop(new TextEncoder().encode('l2b:seal:' + h), [F.TAG_SEAL(), F.blockAddress(h)]));
  t.sign(payer);
  return t.serialize();
}
const send = raw => one('sendTransaction', [Buffer.from(raw).toString('base64'), { encoding: 'base64', skipPreflight: true, maxRetries: 0 }]);
async function statuses(sigs) {
  const ok = new Set();
  for (let i = 0; i < sigs.length; i += 256) {
    const [r] = await rpc([['getSignatureStatuses', [sigs.slice(i, i + 256)]]]);
    (r.value || []).forEach((s, k) => { if (s && !s.err && (s.confirmationStatus === 'confirmed' || s.confirmationStatus === 'finalized')) ok.add(sigs[i + k]); });
  }
  return ok;
}
async function claimFees(payer) {
  const ca = (env.L2B_CA || '').trim();
  if (!ca || new Date().getUTCMinutes() >= 10) return;                      // the first run of each hour
  try {
    const r = await fetch('https://pumpportal.fun/api/trade-local', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ publicKey: payer.publicKey.toBase58(), action: 'collectCreatorFee', priorityFee: 0.000001, pool: env.L2B_POOL || 'pump', mint: ca }) });
    if (!r.ok) { log('creator fees: nothing to claim or PumpPortal said', r.status); return; }
    const tx = VersionedTransaction.deserialize(new Uint8Array(await r.arrayBuffer()));
    tx.sign([payer]);
    log('creator fees claimed:', await send(tx.serialize()));
  } catch (e) { log('creator fee claim skipped:', e.message); }
}

async function postBlock(payer, h) {
  const me = payer.publicKey.toBase58();
  const { raw, hash } = await blockAt(h);
  const v = verifyBlock(raw);
  if (v.hash !== hash || !v.merkle.ok || !v.pow.ok || v.witness.ok === false) throw new Error(`Block ${h} failed verification; nothing sent.`);
  const pieces = F.splitBlock(h, v.hash, raw), total = pieces.length;
  const seal = { height: h, hash: v.hash, bytes: raw.length, chunks: total, sha256: hex(sha256(raw)) };
  log(`block ${h} ${v.hash.slice(0, 16)}… ${raw.length} bytes, ${v.ntx} txs, ${total} pieces, verified`);
  if (DRY) {
    const p = Keypair.generate(), bh = Keypair.generate().publicKey.toBase58();
    const sizes = pieces.map(pc => pieceTx(p, bh, h, pc).length);
    log(`DRY: ${total} pieces, largest tx ${Math.max(...sizes)} bytes (limit ${F.TX_LIMIT}), seal tx ${sealTx(p, bh, h, seal).length} bytes, cost ${F.blockCost(raw.length, PRIO).sol} SOL`);
    return true;
  }
  const done = await landed(h, me);
  log(`${done.size} of ${total} pieces already on Solana`);
  const cost = F.blockCost(raw.length, PRIO).sol, [bal] = await rpc([['getBalance', [me, { commitment: 'confirmed' }]]]);
  if (bal.value / 1e9 < MIN_SOL + cost * (1 - done.size / total)) { log(`balance ${bal.value / 1e9} SOL is below what block ${h} needs plus the ${MIN_SOL} SOL floor; stopping`); return false; }
  for (let round = 1; round <= 4 && done.size < total; round++) {
    let { blockhash } = (await one('getLatestBlockhash', [{ commitment: 'confirmed' }])).value, bhAt = Date.now();
    const sent = new Map();
    for (let i = 0; i < total; i++) {
      if (done.has(i)) continue;
      if (left() < 25000) { log('out of time for this run; the next run resumes here'); break; }
      if (Date.now() - bhAt > 30000) { blockhash = (await one('getLatestBlockhash', [{ commitment: 'confirmed' }])).value.blockhash; bhAt = Date.now(); }
      try { sent.set(await send(pieceTx(payer, blockhash, h, pieces[i])), i); } catch (e) { log('send failed for piece', i, e.message); }
      await sleep(1000 / TPS);
    }
    log(`round ${round}: sent ${sent.size}, confirming`);
    const sigs = [...sent.keys()];
    for (let w = 0; w < 12 && sigs.some(s => !done.has(sent.get(s))); w++) {
      await sleep(4000);
      for (const s of await statuses(sigs)) done.add(sent.get(s));
    }
    log(`round ${round}: ${done.size} of ${total} confirmed`);
    if (left() < 25000) break;
  }
  if (done.size < total) { log(`block ${h}: ${total - done.size} pieces still missing; the next run continues`); return false; }
  const { blockhash } = (await one('getLatestBlockhash', [{ commitment: 'confirmed' }])).value;
  const sig = await send(sealTx(payer, blockhash, h, seal));
  for (let w = 0; w < 10; w++) { await sleep(3000); if ((await statuses([sig])).has(sig)) { log(`block ${h} sealed: ${sig}`); return true; } }
  log(`seal for block ${h} not confirmed yet (${sig}); the next run checks again`);
  return false;
}

async function main() {
  const payer = keeper();
  if (!payer && !DRY) { log('No L2B_KEEPER_KEY set: nothing to send. Set it as a GitHub secret to start posting.'); return; }
  if (DRY && env.BLOCK_FILE) { await postBlock(payer || Keypair.generate(), Number(env.START_HEIGHT) || 0); return; }
  if (payer) await claimFees(payer);
  const me = payer ? payer.publicKey.toBase58() : null;
  if (me) {
    const [bal] = await rpc([['getBalance', [me, { commitment: 'confirmed' }]]]);
    log(`poster ${me}: ${bal.value / 1e9} SOL`);
    if (bal.value / 1e9 < MIN_SOL) { log(`below the ${MIN_SOL} SOL floor; not posting`); return; }
  }
  const tip = Number(await first(() => get(MP + '/blocks/tip/height', 'text'), () => get(BS + '/blocks/tip/height', 'text')));
  const top = tip - CONF + 1;
  const last = me ? await lastSealed(me) : null;
  let h = last != null ? last + EVERY : (Number(env.START_HEIGHT) || top - (top % EVERY));
  log(`bitcoin tip ${tip}, confirmed to ${top}, last sealed ${last ?? 'none'}, next ${h}`);
  while (h <= top && left() > 60000) {
    const ok = await postBlock(payer || Keypair.generate(), h);
    if (!ok || DRY) break;
    h += EVERY;
  }
  if (h > top) log('caught up with Bitcoin');
}
main().catch(e => { console.error('poster error:', e.message); process.exit(1); });
