// Bitcoin block verification in plain JavaScript: SHA-256, the 80-byte header, every transaction (SegWit too),
// transaction IDs, the merkle root, the SegWit witness commitment (BIP141), proof of work and weight.
// The same file runs in the browser, in a worker, in the API and in the poster.
const K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);
const W = new Int32Array(64);
function compress(H, b, o) {
  for (let i = 0; i < 16; i++, o += 4) W[i] = (b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3];
  for (let i = 16; i < 64; i++) {
    const x = W[i - 15], y = W[i - 2];
    W[i] = (W[i - 16] + (((x >>> 7) | (x << 25)) ^ ((x >>> 18) | (x << 14)) ^ (x >>> 3)) + W[i - 7] + (((y >>> 17) | (y << 15)) ^ ((y >>> 19) | (y << 13)) ^ (y >>> 10))) | 0;
  }
  let a = H[0], c1 = H[1], c2 = H[2], d = H[3], e = H[4], f = H[5], g = H[6], h = H[7];
  for (let i = 0; i < 64; i++) {
    const t1 = (h + (((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7))) + ((e & f) ^ (~e & g)) + K[i] + W[i]) | 0;
    const t2 = ((((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10))) + ((a & c1) ^ (a & c2) ^ (c1 & c2))) | 0;
    h = g; g = f; f = e; e = (d + t1) | 0; d = c2; c2 = c1; c1 = a; a = (t1 + t2) | 0;
  }
  H[0] = (H[0] + a) | 0; H[1] = (H[1] + c1) | 0; H[2] = (H[2] + c2) | 0; H[3] = (H[3] + d) | 0;
  H[4] = (H[4] + e) | 0; H[5] = (H[5] + f) | 0; H[6] = (H[6] + g) | 0; H[7] = (H[7] + h) | 0;
}
export function sha256(data) {
  const n = data.length, H = new Int32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]);
  const full = n >>> 6;
  for (let i = 0; i < full; i++) compress(H, data, i * 64);
  const rem = n - full * 64, tail = new Uint8Array(rem < 56 ? 64 : 128);
  tail.set(data.subarray(full * 64)); tail[rem] = 0x80;
  const bits = n * 8, hi = Math.floor(bits / 4294967296), lo = bits >>> 0, L = tail.length;
  tail[L - 8] = hi >>> 24; tail[L - 7] = hi >>> 16; tail[L - 6] = hi >>> 8; tail[L - 5] = hi;
  tail[L - 4] = lo >>> 24; tail[L - 3] = lo >>> 16; tail[L - 2] = lo >>> 8; tail[L - 1] = lo;
  for (let o = 0; o < L; o += 64) compress(H, tail, o);
  const out = new Uint8Array(32);
  for (let i = 0; i < 8; i++) { out[i * 4] = H[i] >>> 24; out[i * 4 + 1] = H[i] >>> 16; out[i * 4 + 2] = H[i] >>> 8; out[i * 4 + 3] = H[i]; }
  return out;
}
export const dsha = b => sha256(sha256(b));
const HX = Array.from({ length: 256 }, (_, i) => i.toString(16).padStart(2, '0'));
export const hex = b => { let s = ''; for (let i = 0; i < b.length; i++) s += HX[b[i]]; return s; };
export function unhex(s) { const o = new Uint8Array(s.length >> 1); for (let i = 0; i < o.length; i++) o[i] = parseInt(s.substr(i * 2, 2), 16); return o; }
export const rev = b => Uint8Array.from(b).reverse();
export const rhex = b => hex(rev(b));
const cat = (...parts) => { const o = new Uint8Array(parts.reduce((a, p) => a + p.length, 0)); let k = 0; for (const p of parts) { o.set(p, k); k += p.length; } return o; };
const u32 = (b, p) => (b[p] | (b[p + 1] << 8) | (b[p + 2] << 16) | (b[p + 3] << 24)) >>> 0;

// Bitcoin's compact size: 1, 3, 5 or 9 bytes. Returns [value, position after it].
export function varint(b, p) {
  const f = b[p];
  if (f < 0xfd) return [f, p + 1];
  if (f === 0xfd) return [b[p + 1] | (b[p + 2] << 8), p + 3];
  if (f === 0xfe) return [u32(b, p + 1), p + 5];
  return [u32(b, p + 1) + u32(b, p + 5) * 4294967296, p + 9];
}

export function parseHeader(h) {
  if (!h || h.length < 80) throw new Error('A header is 80 bytes.');
  h = h.subarray(0, 80);
  return {
    version: u32(h, 0), prev: rhex(h.subarray(4, 36)), merkle: rhex(h.subarray(36, 68)),
    time: u32(h, 68), bits: u32(h, 72), nonce: u32(h, 76), hash: rhex(dsha(h)),
  };
}
// target = mantissa × 256^(exponent − 3)
export function bitsToTarget(bits) {
  const exp = bits >>> 24, mant = BigInt(bits & 0x007fffff);
  return exp <= 3 ? mant >> BigInt(8 * (3 - exp)) : mant << BigInt(8 * (exp - 3));
}
const MAX_TARGET = bitsToTarget(0x1d00ffff);
export function powCheck(hashHex, bits) {
  const target = bitsToTarget(bits), h = BigInt('0x' + hashHex);
  let zeros = 0;
  for (const c of hashHex) { const v = parseInt(c, 16); if (v === 0) { zeros += 4; continue; } zeros += v >= 8 ? 0 : v >= 4 ? 1 : v >= 2 ? 2 : 3; break; }
  return {
    ok: target > 0n && h <= target,
    target: target.toString(16).padStart(64, '0'),
    zeros,
    difficulty: Number(MAX_TARGET) / Number(target || 1n),
    headroom: h > 0n ? Math.log2(Number(target) / Number(h)) : Infinity,   // bits to spare under the target
  };
}

// One transaction, located inside the raw block without copying it.
function parseTx(b, p, keepOutputs) {
  const start = p; p += 4;
  let segwit = false;
  if (b[p] === 0x00 && b[p + 1] === 0x01) { segwit = true; p += 2; }
  const ioStart = p;
  let n, q;
  [n, p] = varint(b, p);
  const nin = n;
  for (let i = 0; i < nin; i++) { p += 36; [n, q] = varint(b, p); p = q + n + 4; }
  [n, p] = varint(b, p);
  const nout = n, outs = keepOutputs ? [] : null;
  for (let i = 0; i < nout; i++) { p += 8; [n, q] = varint(b, p); if (outs) outs.push(b.subarray(q, q + n)); p = q + n; }
  const ioEnd = p;
  let witness = null;
  if (segwit) {
    witness = [];
    for (let i = 0; i < nin; i++) {
      const items = []; [n, p] = varint(b, p);
      for (let k = 0, c = n; k < c; k++) { [n, q] = varint(b, p); items.push(b.subarray(q, q + n)); p = q + n; }
      witness.push(items);
    }
  }
  const lockStart = p; p += 4;
  if (p > b.length) throw new Error('A transaction runs past the end of the block.');
  return { start, end: p, segwit, ioStart, ioEnd, lockStart, nin, nout, outs, witness };
}
export function parseBlock(bytes) {
  if (!bytes || bytes.length < 81) throw new Error('Too short to be a block.');
  let [n, p] = varint(bytes, 80);
  const txs = new Array(n);
  for (let i = 0; i < n; i++) { txs[i] = parseTx(bytes, p, i === 0); p = txs[i].end; }
  if (p !== bytes.length) throw new Error(`The last transaction ends at byte ${p}, but the block has ${bytes.length}.`);
  return { header: bytes.subarray(0, 80), txs };
}
// txid hashes the transaction without its witness; wtxid hashes all of it
export function txid(b, t) {
  if (!t.segwit) return dsha(b.subarray(t.start, t.end));
  return dsha(cat(b.subarray(t.start, t.start + 4), b.subarray(t.ioStart, t.ioEnd), b.subarray(t.lockStart, t.lockStart + 4)));
}
export const wtxid = (b, t) => dsha(b.subarray(t.start, t.end));
// Hash pairs level by level; an odd one out is paired with itself.
export function merkleLevels(leaves) {
  const levels = [leaves], buf = new Uint8Array(64);
  let cur = leaves;
  while (cur.length > 1) {
    const next = [];
    for (let i = 0; i < cur.length; i += 2) { buf.set(cur[i], 0); buf.set(cur[i + 1] || cur[i], 32); next.push(dsha(buf)); }
    levels.push(next); cur = next;
  }
  return levels;
}
const same = (a, b) => { if (!a || !b || a.length !== b.length) return false; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false; return true; };

export function verifyBlock(bytes, onProgress) {
  const t0 = Date.now();
  const header = parseHeader(bytes);
  const { txs } = parseBlock(bytes);
  const n = txs.length;
  onProgress && onProgress('parse', n, n);
  const ids = new Array(n);
  for (let i = 0; i < n; i++) { ids[i] = txid(bytes, txs[i]); if (onProgress && (i & 63) === 63) onProgress('txids', i + 1, n); }
  onProgress && onProgress('txids', n, n);
  const levels = merkleLevels(ids), root = levels[levels.length - 1][0];
  const merkleOk = same(root, bytes.subarray(36, 68));
  // SegWit: the coinbase commits to the merkle root of every wtxid (the coinbase's own counts as zeros)
  let segwitTx = 0, wit = 0;
  for (const t of txs) if (t.segwit) { segwitTx++; wit += 2 + (t.lockStart - t.ioEnd); }
  const witness = { present: segwitTx > 0, ok: null, expected: null, computed: null, root: null };
  if (witness.present) {
    const cb = txs[0];
    let commit = null;
    for (const s of cb.outs) if (s.length >= 38 && s[0] === 0x6a && s[1] === 0x24 && s[2] === 0xaa && s[3] === 0x21 && s[4] === 0xa9 && s[5] === 0xed) commit = s.subarray(6, 38);
    const reserved = cb.witness && cb.witness[0] && cb.witness[0].length === 1 && cb.witness[0][0].length === 32 ? cb.witness[0][0] : null;
    const leaves = txs.map((t, i) => (i === 0 ? new Uint8Array(32) : wtxid(bytes, t)));
    const wroot = merkleLevels(leaves).pop()[0];
    witness.root = rhex(wroot);
    witness.expected = commit ? hex(commit) : null;
    if (reserved) { const c = dsha(cat(wroot, reserved)); witness.computed = hex(c); witness.ok = same(c, commit); }
    else witness.ok = false;
  }
  const size = bytes.length, base = size - wit;
  return {
    hash: header.hash, header, ntx: n, segwitTx, size, base, weight: base * 3 + size,
    merkle: { header: header.merkle, computed: rhex(root), ok: merkleOk, depth: levels.length - 1 },
    witness,
    pow: powCheck(header.hash, header.bits),
    firstTxids: ids.slice(0, 5).map(rhex),
    ms: Date.now() - t0,
  };
}
