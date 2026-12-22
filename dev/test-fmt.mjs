// Tests the L2B format against @solana/web3.js: base58, createWithSeed, transaction sizes, the reader, the seal.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { PublicKey, Keypair, Transaction, TransactionInstruction, ComputeBudgetProgram, SystemProgram } from '@solana/web3.js';
import * as F from '../assets/js/l2bfmt.js';
import { verifyBlock, sha256, hex } from '../assets/js/btc.js';

for (let i = 0; i < 200; i++) {
  const k = Keypair.generate().publicKey;
  assert.equal(F.b58encode(k.toBytes()), k.toBase58());
  assert.deepEqual([...F.b58decode(k.toBase58())], [...k.toBytes()]);
  const seed = 'l2b:' + Math.floor(Math.random() * 9e6);
  assert.equal(F.addressWithSeed(k.toBase58(), seed, F.NOOP), (await PublicKey.createWithSeed(k, seed, new PublicKey(F.NOOP))).toBase58());
}
console.log('base58 and createWithSeed match web3.js on 200 keys');
assert.equal(F.TAG_ALL(), 'EX3qSPHiN91RhVprnb2xfZJh4bvn3P1dHbDKMoHKBzVw');
assert.equal(F.TAG_SEAL(), 'A7zDF4xEStut4wCCzwWQCU8krRNStM3dkGu4h53cn41n');
assert.equal(F.blockAddress(413567), '5K8LFMRfav5iijTp4kyk7camsw8CFBa2SWjZX7zG4rr4');
console.log('tags:', F.TAG_ALL(), F.TAG_SEAL(), 'block 413567:', F.blockAddress(413567));

const raw = new Uint8Array(fs.readFileSync(new URL('./fixtures/block413567.raw', import.meta.url)));
const v = verifyBlock(raw);
const pieces = F.splitBlock(413567, v.hash, raw);
assert.equal(pieces.length, F.chunkCount(raw.length));
assert.equal(hex(pieces[0].subarray(0, 20)), '4c3242017f4f060000005704' + '0000000000000000');
const dec = pieces.map(F.decodeChunk);
const shuffled = [...dec, dec[7]].sort(() => Math.random() - 0.5);
const j = F.joinChunks(shuffled);
assert.ok(j.ok); assert.equal(hex(sha256(j.raw)), hex(sha256(raw)));
const gap = F.joinChunks(dec.filter(c => c.index !== 5 && c.index !== 900));
assert.deepEqual(gap.missing, [5, 900]);
console.log(`split and join: ${pieces.length} pieces round-trip shuffled with a duplicate; missing pieces are named`);

// sizes, measured with web3.js on the largest piece
const payer = Keypair.generate(), blockhash = Keypair.generate().publicKey.toBase58();
const pieceIx = d => new TransactionInstruction({ programId: new PublicKey(F.NOOP), keys: [{ pubkey: new PublicKey(F.blockAddress(413567)), isSigner: false, isWritable: false }, { pubkey: new PublicKey(F.TAG_ALL()), isSigner: false, isWritable: false }], data: Buffer.from(d) });
const build = (withBudget) => { const t = new Transaction({ feePayer: payer.publicKey, recentBlockhash: blockhash }); if (withBudget) t.add(ComputeBudgetProgram.setComputeUnitLimit({ units: F.PIECE_CU }), ComputeBudgetProgram.setComputeUnitPrice({ microLamports: 50000 })); t.add(pieceIx(pieces[1])); t.sign(payer); return t.serialize(); };
const a = build(true), b = build(false);
assert.ok(a.length <= F.TX_LIMIT);
console.log('tx bytes with compute budget', a.length, '· without', b.length, '· limit', F.TX_LIMIT);
const r = F.readTx(new Uint8Array(b));
assert.equal(r.signer, payer.publicKey.toBase58()); assert.equal(r.ixs[0].program, F.NOOP);
assert.equal(F.decodeChunk(r.ixs[0].data).index, 1);
const seal = F.sealText({ height: 413567, hash: v.hash, bytes: raw.length, chunks: pieces.length, sha256: hex(sha256(raw)) });
assert.deepEqual(F.parseSeal(seal), { version: 1, height: 413567, hash: v.hash, bytes: raw.length, chunks: pieces.length, sha256: hex(sha256(raw)) });
console.log('seal bytes', seal.length, '·', F.blockCost(raw.length));
assert.equal(F.blockCost(raw.length).sol, 0.00556);
console.log('all format tests ok');
