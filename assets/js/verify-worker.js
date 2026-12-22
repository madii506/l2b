// Runs the block verification off the main thread and reports progress.
import { verifyBlock } from './btc.js';
self.onmessage = e => {
  try {
    const bytes = new Uint8Array(e.data.bytes);
    let last = 0;
    const res = verifyBlock(bytes, (stage, done, total) => {
      const now = Date.now();
      if (stage !== 'txids' || now - last > 30 || done === total) { last = now; self.postMessage({ type: 'progress', stage, done, total }); }
    });
    self.postMessage({ type: 'done', res });
  } catch (err) {
    self.postMessage({ type: 'error', message: String(err && err.message || err) });
  }
};
