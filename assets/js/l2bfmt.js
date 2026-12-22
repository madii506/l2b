// The L2B wire format, shared by the page, the API and the poster.
//   A piece = a 20-byte label + up to 900 bytes of the raw Bitcoin block, carried as SPL Noop instruction data.
//   Label: "L2B" · version · height u32 LE · piece u16 LE · pieces u16 LE · first 8 bytes of the block hash.
//   Every piece of block N touches createWithSeed(System program, "l2b:N", Noop) and the L2B tag,
//   so any Solana RPC can list them. A seal (Memo + Noop tag) closes each block.
import { sha256, hex, unhex } from './btc.js';

export const NOOP = 'noopb9bkMVfRPU8AsbpTUg8AQkHtKwMYZiFUjNRtMmV';
export const MEMO = 'MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr';
export const SYSTEM = '11111111111111111111111111111111';
export const COMPUTE = 'ComputeBudget111111111111111111111111111111';
export const MAGIC = Uint8Array.of(0x4c, 0x32, 0x42);                 // "L2B"
export const VERSION = 1, HEADER = 20, PAYLOAD = 900, TX_LIMIT = 1232, BASE_FEE = 5000, PIECE_CU = 6000;

// ---- base58 (Bitcoin alphabet), the standard base-x algorithm
const ALPH = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
const MAP = new Int8Array(128).fill(-1); for (let i = 0; i < ALPH.length; i++) MAP[ALPH.charCodeAt(i)] = i;
export function b58encode(src) {
  if (!src.length) return '';
  let zeros = 0; while (zeros < src.length && src[zeros] === 0) zeros++;
  const size = (((src.length - zeros) * 138) / 100 + 1) >>> 0, b58 = new Uint8Array(size);
  let length = 0;
  for (let i = zeros; i < src.length; i++) {
    let carry = src[i], k = 0;
    for (let it = size - 1; (carry !== 0 || k < length) && it >= 0; it--, k++) { carry += 256 * b58[it]; b58[it] = carry % 58; carry = (carry / 58) | 0; }
    length = k;
  }
  let it = size - length; while (it !== size && b58[it] === 0) it++;
  let s = '1'.repeat(zeros); for (; it < size; it++) s += ALPH[b58[it]];
  return s;
}
export function b58decode(str) {
  if (!str.length) return new Uint8Array(0);
  let zeros = 0; while (zeros < str.length && str[zeros] === '1') zeros++;
  const size = (((str.length - zeros) * 733) / 1000 + 1) >>> 0, b256 = new Uint8Array(size);
  let length = 0;
  for (let i = zeros; i < str.length; i++) {
    const c = str.charCodeAt(i), v = c < 128 ? MAP[c] : -1;
    if (v < 0) throw new Error('Not base58: ' + str[i]);
    let carry = v, k = 0;
    for (let it = size - 1; (carry !== 0 || k < length) && it >= 0; it--, k++) { carry += 58 * b256[it]; b256[it] = carry % 256; carry = (carry / 256) | 0; }
    length = k;
  }
  let it = size - length; while (it !== size && b256[it] === 0) it++;
  const out = new Uint8Array(zeros + (size - it));
  out.set(b256.subarray(it), zeros);
  return out;
}
const utf8 = s => new TextEncoder().encode(s);
// Solana's createWithSeed: sha256(base ‖ seed ‖ owner)
export function addressWithSeed(base, seed, owner) {
  if (seed.length > 32) throw new Error('A seed is at most 32 bytes.');
  const a = b58decode(base), s = utf8(seed), o = b58decode(owner), buf = new Uint8Array(a.length + s.length + o.length);
  buf.set(a, 0); buf.set(s, a.length); buf.set(o, a.length + s.length);
  return b58encode(sha256(buf));
}
export const TAG_ALL = () => addressWithSeed(SYSTEM, 'l2b:all', NOOP);
export const TAG_SEAL = () => addressWithSeed(SYSTEM, 'l2b:seal', NOOP);
export const blockAddress = h => addressWithSeed(SYSTEM, 'l2b:' + h, NOOP);

// ---- pieces
export const chunkCount = size => Math.ceil(size / PAYLOAD);
export function encodeChunk(height, index, total, hashHex, payload) {
  if (payload.length > PAYLOAD) throw new Error('A piece carries at most 900 bytes.');
  const b = new Uint8Array(HEADER + payload.length);
  b.set(MAGIC, 0); b[3] = VERSION;
  b[4] = height & 255; b[5] = (height >>> 8) & 255; b[6] = (height >>> 16) & 255; b[7] = (height >>> 24) & 255;
  b[8] = index & 255; b[9] = (index >>> 8) & 255;
  b[10] = total & 255; b[11] = (total >>> 8) & 255;
  b.set(unhex(hashHex.slice(0, 16)), 12);
  b.set(payload, HEADER);
  return b;
}
export function decodeChunk(b) {
  if (!b || b.length < HEADER || b[0] !== MAGIC[0] || b[1] !== MAGIC[1] || b[2] !== MAGIC[2] || b[3] !== VERSION) return null;
  return {
    height: (b[4] | (b[5] << 8) | (b[6] << 16) | (b[7] << 24)) >>> 0,
    index: b[8] | (b[9] << 8), total: b[10] | (b[11] << 8),
    prefix: hex(b.subarray(12, 20)), payload: b.subarray(HEADER),
  };
}
export function splitBlock(height, hashHex, raw) {
  const total = chunkCount(raw.length), out = [];
  for (let i = 0; i < total; i++) out.push(encodeChunk(height, i, total, hashHex, raw.subarray(i * PAYLOAD, (i + 1) * PAYLOAD)));
  return out;
}
// Put pieces back in order. Duplicates are fine; a missing piece is reported, never guessed.
export function joinChunks(chunks) {
  if (!chunks.length) return { ok: false, missing: [], total: 0 };
  const total = chunks[0].total, by = new Array(total);
  for (const c of chunks) if (c.total === total && c.index < total && !by[c.index]) by[c.index] = c.payload;
  const missing = []; for (let i = 0; i < total; i++) if (!by[i]) missing.push(i);
  if (missing.length) return { ok: false, missing, total };
  const raw = new Uint8Array(by.reduce((a, p) => a + p.length, 0));
  let k = 0; for (const p of by) { raw.set(p, k); k += p.length; }
  return { ok: true, raw, total };
}

// ---- the seal: one readable line per finished block
export const sealText = s => `l2b seal v${VERSION} h=${s.height} hash=${s.hash} bytes=${s.bytes} chunks=${s.chunks} sha256=${s.sha256}`;
export function parseSeal(t) {
  const m = /^l2b seal v(\d+) h=(\d+) hash=([0-9a-f]{64}) bytes=(\d+) chunks=(\d+) sha256=([0-9a-f]{64})$/.exec(String(t).trim());
  return m ? { version: +m[1], height: +m[2], hash: m[3], bytes: +m[4], chunks: +m[5], sha256: m[6] } : null;
}

// ---- the bill: every piece and the seal carry one signature
export function blockCost(size, prio = 0) {
  const txs = chunkCount(size) + 1, per = BASE_FEE + (prio ? Math.ceil((prio * PIECE_CU) / 1e6) : 0);
  return { txs, lamports: txs * per, sol: (txs * per) / 1e9 };
}

// ---- read a raw Solana transaction (legacy or v0): signer, keys, instructions
function cu16(b, p) { let v = 0, s = 0, x; do { x = b[p++]; v |= (x & 0x7f) << s; s += 7; } while (x & 0x80); return [v, p]; }
export function readTx(bytes) {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let [n, p] = cu16(b, 0);
  const sigs = [];
  for (let i = 0; i < n; i++, p += 64) sigs.push(b.subarray(p, p + 64));
  const versioned = (b[p] & 0x80) !== 0;
  if (versioned) p++;
  p += 3;                                            // header: signers, read-only signed, read-only unsigned
  [n, p] = cu16(b, p);
  const keys = [];
  for (let i = 0; i < n; i++, p += 32) keys.push(b58encode(b.subarray(p, p + 32)));
  p += 32;                                           // recent blockhash
  [n, p] = cu16(b, p);
  const ixs = [];
  for (let i = 0; i < n; i++) {
    const prog = b[p++]; let c;
    [c, p] = cu16(b, p); const acc = [];
    for (let k = 0; k < c; k++) acc.push(keys[b[p++]] || null);
    [c, p] = cu16(b, p);
    ixs.push({ program: keys[prog] || null, accounts: acc, data: b.subarray(p, p + c) }); p += c;
  }
  return { signer: keys[0] || null, signature: sigs[0] ? b58encode(sigs[0]) : null, keys, ixs, versioned };
}
