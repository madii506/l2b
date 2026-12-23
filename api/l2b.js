// L2B API (Vercel, Node 22). Reads Bitcoin from public explorers and L2B's own writes from Solana.
//   ?a=cfg      addresses, format constants, poster wallet (public key only), token config
//   ?a=btc      tip block (with its 80-byte header), the last 15 blocks, prices, difficulty, hashrate
//   ?a=block&h= one block by height or hash, with its header
//   ?a=raw&hash= the raw block bytes (for the in-browser verifier)
//   ?a=ledger   blocks the poster has sealed on Solana
//   ?a=chunks&h=&page=  the pieces of one block, read back from Solana
//   ?a=status   poster wallet balance and backlog
//   ?a=sol      Solana's clock: current slot, measured slot time, transactions a second, epoch
import * as F from '../assets/js/l2bfmt.js';

const MP = 'https://mempool.space/api', BS = 'https://blockstream.info/api';
const env = process.env;
const RPC = env.RPC_URL || (env.HELIUS_API_KEY ? `https://mainnet.helius-rpc.com/?api-key=${env.HELIUS_API_KEY}` : 'https://api.mainnet-beta.solana.com');
const KEEPER = (env.L2B_KEEPER_PUBKEY || '').trim() || null;
const SOL_MINT = 'So11111111111111111111111111111111111111112';

async function get(url, { ms = 7000, type = 'json' } = {}) {
  const c = new AbortController(), t = setTimeout(() => c.abort(), ms);
  try {
    const r = await fetch(url, { signal: c.signal, headers: { 'user-agent': 'l2b/1 (+https://github.com)' } });
    if (!r.ok) throw new Error(new URL(url).host + ' ' + r.status);
    return type === 'json' ? await r.json() : type === 'text' ? (await r.text()).trim() : new Uint8Array(await r.arrayBuffer());
  } finally { clearTimeout(t); }
}
const first = async (...fns) => { let e; for (const f of fns) { try { return await f(); } catch (x) { e = x; } } throw e; };

async function rpcBatch(calls) {
  const body = calls.map((c, i) => ({ jsonrpc: '2.0', id: i, method: c[0], params: c[1] }));
  for (let a = 0; a < 3; a++) {
    const r = await fetch(RPC, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    if (r.status === 429) { await new Promise(s => setTimeout(s, 700 * (a + 1))); continue; }
    if (!r.ok) throw new Error('solana rpc ' + r.status);
    const j = await r.json();
    return (Array.isArray(j) ? j : [j]).sort((x, y) => x.id - y.id).map(x => x.result);
  }
  throw new Error('solana rpc is rate limiting');
}
async function sigsFor(address, max) {
  const out = []; let before;
  while (out.length < max) {
    const [res] = await rpcBatch([['getSignaturesForAddress', [address, { limit: Math.min(1000, max - out.length), before, commitment: 'confirmed' }]]]);
    if (!res || !res.length) break;
    out.push(...res.filter(s => !s.err)); before = res[res.length - 1].signature;
    if (res.length < 1000) break;
  }
  return out;
}
async function txs(sigs) {
  const out = [];
  for (let i = 0; i < sigs.length; i += 50) {
    const res = await rpcBatch(sigs.slice(i, i + 50).map(s => ['getTransaction', [s, { encoding: 'base64', maxSupportedTransactionVersion: 0, commitment: 'confirmed' }]]));
    res.forEach((r, k) => { if (r && r.transaction && !(r.meta && r.meta.err)) out.push({ sig: sigs[i + k], slot: r.slot, time: r.blockTime, fee: r.meta ? r.meta.fee : null, tx: F.readTx(Buffer.from(r.transaction[0], 'base64')) }); });
  }
  return out;
}

function shapeBlock(b) {
  const x = b.extras || {};
  return {
    height: b.height, hash: b.id, time: b.timestamp, txs: b.tx_count, size: b.size, weight: b.weight,
    version: b.version, bits: b.bits, nonce: b.nonce, merkle: b.merkle_root, prev: b.previousblockhash, difficulty: b.difficulty,
    header: x.header || null, pool: x.pool ? x.pool.name : null, fees: x.totalFees ?? null, reward: x.reward ?? null,
    medianFee: x.medianFee ?? null, segwitTxs: x.segwitTotalTxs ?? null,
  };
}

async function prices() {
  const [btc, sol] = await Promise.allSettled([
    first(async () => (await get(MP + '/v1/prices')).USD, async () => +(await get('https://api.coinbase.com/v2/prices/BTC-USD/spot')).data.amount),
    first(async () => +(await get('https://lite-api.jup.ag/price/v3?ids=' + SOL_MINT))[SOL_MINT].usdPrice, async () => +(await get('https://api.coinbase.com/v2/prices/SOL-USD/spot')).data.amount),
  ]);
  return { btc: btc.status === 'fulfilled' ? btc.value : null, sol: sol.status === 'fulfilled' ? sol.value : null };
}

const A = {
  async cfg() {
    return {
      keeper: KEEPER, tagAll: F.TAG_ALL(), tagSeal: F.TAG_SEAL(), noop: F.NOOP, memo: F.MEMO,
      header: F.HEADER, payload: F.PAYLOAD, txLimit: F.TX_LIMIT, baseFee: F.BASE_FEE,
      start: Number(env.START_HEIGHT) || null, every: Number(env.EVERY) || 1, confirmations: Number(env.CONFIRMATIONS) || 2, tps: Number(env.TPS) || 6,
      ca: (env.L2B_CA || '4PcUWhSXJFnpszKZrrtpfvoPsqAiJQy6nCDyT9txZjmB').trim(), x: (env.L2B_X || '').trim(), pool: (env.L2B_POOL || 'raydium').trim(),
    };
  },
  async btc() {
    let source = 'mempool.space', blocks;
    try { blocks = (await get(MP + '/v1/blocks')).map(shapeBlock); }
    catch (e) { source = 'blockstream.info'; blocks = (await get(BS + '/blocks')).map(shapeBlock); }
    const tip = blocks[0];
    if (tip && !tip.header) tip.header = await first(() => get(MP + '/block/' + tip.hash + '/header', { type: 'text' }), () => get(BS + '/block/' + tip.hash + '/header', { type: 'text' })).catch(() => null);
    const [p, diff, hr, fees] = await Promise.allSettled([prices(), get(MP + '/v1/difficulty-adjustment'), get(MP + '/v1/mining/hashrate/3d'), get(MP + '/v1/fees/recommended')]);
    const v = r => (r.status === 'fulfilled' ? r.value : null);
    const h = v(hr);
    return {
      at: Date.now(), source, tip, blocks,
      prices: v(p) || { btc: null, sol: null },
      difficulty: v(diff), hashrate: h ? { current: h.currentHashrate, difficulty: h.currentDifficulty } : null, fees: v(fees),
    };
  },
  async block(q) {
    let h = String(q.h || '').trim();
    if (!/^\d{1,7}$/.test(h) && !/^[0-9a-f]{64}$/i.test(h)) return { error: 'Give a block height (like 840000) or a 64-character block hash.', status: 400 };
    const hash = /^\d+$/.test(h) ? await first(() => get(MP + '/block-height/' + h, { type: 'text' }), () => get(BS + '/block-height/' + h, { type: 'text' })) : h.toLowerCase();
    const [b, header, tip] = await Promise.all([
      first(() => get(MP + '/block/' + hash), () => get(BS + '/block/' + hash)),
      first(() => get(MP + '/block/' + hash + '/header', { type: 'text' }), () => get(BS + '/block/' + hash + '/header', { type: 'text' })),
      first(() => get(MP + '/blocks/tip/height', { type: 'text' }), () => get(BS + '/blocks/tip/height', { type: 'text' })),
    ]);
    const out = shapeBlock(b); out.header = header; out.confirmations = Number(tip) - out.height + 1;
    return out;
  },
  async ledger() {
    if (!KEEPER) return { keeper: null, blocks: [] };
    const sigs = (await sigsFor(F.TAG_SEAL(), 120)).map(s => s.signature);
    const blocks = [];
    for (const t of await txs(sigs)) {
      if (t.tx.signer !== KEEPER) continue;
      const memo = t.tx.ixs.find(x => x.program === F.MEMO);
      const s = memo && F.parseSeal(Buffer.from(memo.data).toString('utf8'));
      if (s) blocks.push({ ...s, sig: t.sig, slot: t.slot, time: t.time });
    }
    blocks.sort((a, b) => b.height - a.height);
    return { keeper: KEEPER, blocks };
  },
  async chunks(q) {
    if (!KEEPER) return { error: 'The poster has no wallet yet, so nothing has been written to Solana.', status: 404 };
    const h = Number(q.h), page = Math.max(0, Number(q.page) || 0), per = 300;
    if (!Number.isInteger(h) || h < 0) return { error: 'Give a block height.', status: 400 };
    const sigs = (await sigsFor(F.blockAddress(h), 6000)).map(s => s.signature);
    const slice = sigs.slice(page * per, page * per + per);
    const out = [];
    let total = null, prefix = null;
    for (const t of await txs(slice)) {
      if (t.tx.signer !== KEEPER) continue;
      for (const ix of t.tx.ixs) if (ix.program === F.NOOP) {
        const c = F.decodeChunk(ix.data);
        if (c && c.height === h) { total = c.total; prefix = c.prefix; out.push({ i: c.index, d: Buffer.from(c.payload).toString('base64') }); }
      }
    }
    return { height: h, page, pages: Math.ceil(sigs.length / per), signatures: sigs.length, total, prefix, chunks: out };
  },
  async sol() {
    const [slot, perf, epoch] = await rpcBatch([['getSlot', [{ commitment: 'confirmed' }]], ['getRecentPerformanceSamples', [6]], ['getEpochInfo', [{ commitment: 'confirmed' }]]]);
    if (!slot) throw new Error('solana rpc returned no slot');
    const s = (perf || []).filter(x => x && x.numSlots > 0 && x.samplePeriodSecs > 0);
    const sum = k => s.reduce((a, x) => a + (x[k] || 0), 0);
    const secs = sum('samplePeriodSecs'), slots = sum('numSlots');
    const nv = s.length && s.every(x => x.numNonVoteTransactions != null) ? sum('numNonVoteTransactions') / secs : null;
    return {
      at: Date.now(), slot,
      slotMs: slots ? secs * 1000 / slots : null,
      tps: secs ? sum('numTransactions') / secs : null, nonVoteTps: nv,
      epoch: epoch ? { epoch: epoch.epoch, slotIndex: epoch.slotIndex, slotsInEpoch: epoch.slotsInEpoch } : null,
      samples: s.length,
    };
  },
  async status() {
    const [tipR, balR, ledR] = await Promise.allSettled([
      first(() => get(MP + '/blocks/tip/height', { type: 'text' }), () => get(BS + '/blocks/tip/height', { type: 'text' })),
      KEEPER ? rpcBatch([['getBalance', [KEEPER, { commitment: 'confirmed' }]]]) : Promise.resolve(null),
      A.ledger(),
    ]);
    const tip = tipR.status === 'fulfilled' ? Number(tipR.value) : null;
    const bal = balR.status === 'fulfilled' && balR.value ? balR.value[0].value / 1e9 : null;
    const led = ledR.status === 'fulfilled' ? ledR.value.blocks : [];
    const last = led[0] || null;
    return { keeper: KEEPER, balance: bal, tip, sealed: led.length, last, backlog: last && tip ? Math.max(0, tip - (Number(env.CONFIRMATIONS) || 2) + 1 - last.height) : null };
  },
};

export default async function handler(req, res) {
  const q = req.query || Object.fromEntries(new URL(req.url, 'http://x').searchParams);
  const a = String(q.a || 'cfg');
  try {
    if (a === 'raw') {
      const hash = String(q.hash || '').toLowerCase();
      if (!/^[0-9a-f]{64}$/.test(hash)) { res.status(400).json({ error: 'Give a 64-character block hash.' }); return; }
      const bytes = await first(() => get(MP + '/block/' + hash + '/raw', { type: 'bin', ms: 20000 }), () => get(BS + '/block/' + hash + '/raw', { type: 'bin', ms: 20000 }));
      if (bytes.length > 4400000) { res.status(413).json({ error: 'This block is larger than this server can relay; fetch it from mempool.space directly.', size: bytes.length }); return; }
      res.setHeader('content-type', 'application/octet-stream');
      res.setHeader('cache-control', 'public, max-age=31536000, s-maxage=31536000, immutable');
      res.status(200).end(Buffer.from(bytes));
      return;
    }
    if (!A[a]) { res.status(404).json({ error: 'Unknown action. Try ?a=cfg, btc, block, raw, ledger, chunks, status or sol.' }); return; }
    const out = await A[a](q);
    const ttl = { cfg: 60, btc: 15, block: out && out.confirmations > 6 ? 86400 : 20, ledger: 30, chunks: 600, status: 20, sol: 4 }[a] || 30;
    res.setHeader('cache-control', `public, s-maxage=${ttl}, stale-while-revalidate=${ttl * 4}`);
    if (out && out.error) { res.status(out.status || 400).json({ error: out.error }); return; }
    res.status(200).json(out);
  } catch (e) {
    res.setHeader('cache-control', 'public, s-maxage=5');
    res.status(502).json({ error: String(e && e.message || e).slice(0, 200) });
  }
}
