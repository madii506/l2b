// Local server: the static site plus a mock of /api/l2b built from real fixture blocks (the sandbox has no network).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as F from '../assets/js/l2bfmt.js';
import { verifyBlock, sha256, hex } from '../assets/js/btc.js';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const RAW = fs.readFileSync('./dev/fixtures/block413567.raw');
const V = verifyBlock(new Uint8Array(RAW));
const HDR = RAW.subarray(0, 80).toString('hex');
const LED = process.env.MOCK_LEDGER === '1';
const KEEPER = LED ? 'HV4oqnbAjBnF9wD3oGr5bY7q9QpGJ1uLhC3n8xZtTmBx' : null;
const PORT = Number(process.env.PORT || 8992);
const CSP = JSON.parse(fs.readFileSync(path.join(ROOT, 'vercel.json'), 'utf8')).headers[0].headers[0].value;
const NOW = Math.floor(Date.now() / 1000);
const GAPS = [612, 248, 1093, 377, 905, 64, 1530, 702, 455, 821, 133, 1190, 560, 288];   // seconds, like real Poisson gaps
const tip = { height: 413567, hash: V.hash, time: NOW - 463, txs: V.ntx, size: V.size, weight: V.weight, version: V.header.version, bits: V.header.bits, nonce: V.header.nonce, merkle: V.header.merkle, prev: V.header.prev, difficulty: V.pow.difficulty, header: HDR, pool: 'Mock pool', fees: 24000000, reward: 1274000000, medianFee: 30 };
let tAt = tip.time;
const blocks = [tip, ...Array.from({ length: 14 }, (_, i) => ({ ...tip, height: 413566 - i, hash: 'mock' + i, time: (tAt -= GAPS[i]), size: Math.round(1.1e6 + ((i * 7919) % 11) * 95000), header: null }))];
const SLOT0 = 340000000, T0 = Date.now();
const MOCK = {
  cfg: () => ({ keeper: KEEPER, tagAll: F.TAG_ALL(), tagSeal: F.TAG_SEAL(), noop: F.NOOP, memo: F.MEMO, header: F.HEADER, payload: F.PAYLOAD, txLimit: F.TX_LIMIT, baseFee: F.BASE_FEE, start: null, every: 1, confirmations: 2, ca: process.env.MOCK_CA || '', x: '', pool: 'pump', tps: 6 }),
  sol: () => ({ at: Date.now(), slot: SLOT0 + Math.floor((Date.now() - T0) / 402), slotMs: 402.3, tps: 3876, nonVoteTps: 1012, epoch: { epoch: 787, slotIndex: 178400, slotsInEpoch: 432000 }, samples: 6 }),
  btc: () => ({ at: Date.now(), source: 'fixtures', tip, blocks, prices: { btc: 88000, sol: 57.4 }, difficulty: { remainingBlocks: 1240, difficultyChange: 1.84, progressPercent: 38.5 }, hashrate: { current: 1.02e21, difficulty: 1.46e14 }, fees: { fastestFee: 4 } }),
  block: q => (String(q.h) === '413567' || q.h === V.hash) ? { ...tip, confirmations: 515000 } : { error: 'Only block 413567 is in the local fixtures.', status: 404 },
  ledger: () => LED ? { keeper: KEEPER, blocks: [{ height: 413567, hash: V.hash, bytes: RAW.length, chunks: F.chunkCount(RAW.length), sha256: hex(sha256(new Uint8Array(RAW))), sig: '4kYxMockSeaLSig11111111111111111111111111111111111111111111111111', slot: 340000000, time: Math.floor(Date.now() / 1000) - 600 }] } : { keeper: null, blocks: [] },
  status: () => ({ keeper: KEEPER, balance: LED ? 1.2345 : null, tip: 413568, sealed: LED ? 1 : 0, last: null, backlog: LED ? 0 : null }),
  chunks: q => {
    if (!LED || Number(q.h) !== 413567) return { error: 'No pieces for that height.', status: 404 };
    const all = F.splitBlock(413567, V.hash, new Uint8Array(RAW)).map(F.decodeChunk).reverse();   // RPCs list newest first
    const page = Number(q.page) || 0, per = 300;
    return { height: 413567, page, pages: Math.ceil(all.length / per), signatures: all.length, total: all[0].total, prefix: all[0].prefix, chunks: all.slice(page * per, page * per + per).map(c => ({ i: c.index, d: Buffer.from(c.payload).toString('base64') })) };
  },
};
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.json': 'application/json' };
http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  res.setHeader('Content-Security-Policy', CSP);
  if (u.pathname === '/api/l2b') {
    const q = Object.fromEntries(u.searchParams), a = q.a || 'cfg';
    setTimeout(() => {
      if (a === 'raw') {
        if (q.hash !== V.hash) { res.writeHead(404, { 'content-type': 'application/json' }); res.end('{"error":"not in fixtures"}'); return; }
        res.writeHead(200, { 'content-type': 'application/octet-stream', 'content-length': RAW.length }); res.end(RAW); return;
      }
      const out = MOCK[a] ? MOCK[a](q) : { error: 'Unknown action', status: 404 };
      res.writeHead(out.error ? out.status || 400 : 200, { 'content-type': 'application/json' });
      res.end(JSON.stringify(out.error ? { error: out.error } : out));
    }, 120);
    return;
  }
  let p = decodeURIComponent(u.pathname);
  if (p === '/') p = '/index.html';
  if (!path.extname(p) && fs.existsSync(path.join(ROOT, p + '.html'))) p += '.html';
  const file = path.join(ROOT, p);
  if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404, { 'content-type': TYPES['.html'] }); res.end(fs.readFileSync(path.join(ROOT, '404.html'))); return; }
  res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
}).listen(PORT, () => console.log('L2B dev on', PORT, LED ? '(mock ledger)' : ''));
