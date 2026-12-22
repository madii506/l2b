// Tries nonces on a real Bitcoin header and reports how many it tried and the best hash it found.
import { miner, zeros, hashHex } from './sha-fast.js';
let run = null, nonce = 0, step = 1, on = false, best = -1, bestHex = '', bestNonce = 0;
self.onmessage = e => {
  const m = e.data;
  if (m.cmd === 'start') {
    run = miner(new Uint8Array(m.header)); nonce = m.start >>> 0; step = m.step || 1; best = m.best ?? -1;
    if (!on) { on = true; loop(); }
  } else if (m.cmd === 'stop') on = false;
};
function loop() {
  if (!on) return;
  const t0 = Date.now(); let n = 0, h = null, newBest = false;
  while (Date.now() - t0 < 150) {
    for (let i = 0; i < 2048; i++) {
      h = run(nonce);
      const z = zeros(h);
      if (z > best) { best = z; bestHex = hashHex(h); bestNonce = nonce; newBest = true; }
      nonce = (nonce + step) >>> 0;
    }
    n += 2048;
  }
  self.postMessage({ n, best, bestHex, bestNonce, newBest, last: { nonce: (nonce - step) >>> 0, hex: hashHex(h), z: zeros(h) } });
  setTimeout(loop, 0);
}
