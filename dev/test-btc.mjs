// Tests the verifier against node:crypto and real blocks: mainnet 413,567 (Bitcoin Core's bench block),
// a testnet SegWit block and a mainnet SegWit block (rust-bitcoin's test data).
import fs from 'node:fs';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
import { sha256, hex, verifyBlock, parseHeader, powCheck } from '../assets/js/btc.js';

for (let i = 0; i < 300; i++) {
  const n = i < 200 ? i : Math.floor(Math.random() * 200000);
  const b = crypto.randomBytes(n);
  assert.equal(hex(sha256(new Uint8Array(b))), crypto.createHash('sha256').update(b).digest('hex'));
}
console.log('sha256 matches node:crypto on 300 inputs');

const F = new URL('./fixtures/', import.meta.url);
const raw = new Uint8Array(fs.readFileSync(new URL('block413567.raw', F)));
const v = verifyBlock(raw);
assert.equal(v.hash, '0000000000000000025aff8be8a55df8f89c77296db6198f272d6577325d4069');
assert.equal(v.ntx, 1557); assert.ok(v.merkle.ok); assert.ok(v.pow.ok); assert.equal(v.pow.zeros, 70);
assert.equal(v.witness.present, false); assert.equal(v.weight, v.size * 4);
console.log('mainnet 413,567:', { hash: v.hash, ntx: v.ntx, merkle: v.merkle.ok, depth: v.merkle.depth, pow: v.pow.ok, zeros: v.pow.zeros, difficulty: Math.round(v.pow.difficulty), size: v.size, weight: v.weight, ms: v.ms });

for (const f of fs.readdirSync(F).filter(f => /_block_[0-9a-f]{64}\.raw$/.test(f))) {
  const want = f.match(/([0-9a-f]{64})/)[1];
  const r = verifyBlock(new Uint8Array(fs.readFileSync(new URL(f, F))));
  assert.equal(r.hash, want); assert.ok(r.merkle.ok, 'merkle'); assert.ok(r.witness.present && r.witness.ok, 'witness commitment');
  assert.ok(r.weight <= 4000000 && r.base < r.size);
  console.log(f.split('_')[0], 'SegWit block:', { hash: r.hash.slice(0, 20) + '…', ntx: r.ntx, segwit: r.segwitTx, witness: r.witness.ok, pow: r.pow.ok, difficulty: +r.pow.difficulty.toFixed(2), weight: r.weight, ms: r.ms });
}
// a single flipped byte must break it
const bad = raw.slice(); bad[raw.length - 40] ^= 1;
assert.equal(verifyBlock(bad).merkle.ok, false);
const hb = raw.slice(0, 80); hb[76] ^= 1;
assert.equal(powCheck(parseHeader(hb).hash, parseHeader(hb).bits).ok, false);
console.log('tampering is caught: merkle and proof of work');
console.log('all btc tests ok');
