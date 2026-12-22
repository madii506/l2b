// "Now try it yourself": hash the newest block's real header in the browser, changing only the nonce, and show
// why nobody finds a block on a laptop. Real work, real numbers, stops itself after a minute.
import { miner, zeros, hashHex } from './sha-fast.js';
import { powCheck } from './btc.js';

const $ = (s, r = document) => r.querySelector(s);
const nf = (n, d = 0) => (n == null || !isFinite(n)) ? '—' : Number(n).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
const SUP = { '-': '⁻', 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹' };
const sci = (x, d = 1) => { if (!isFinite(x) || x <= 0) return '—'; const e = Math.floor(Math.log10(x)), m = x / 10 ** e; return `${m.toFixed(d)} × 10${String(e).split('').map(c => SUP[c]).join('')}`; };
const rate = r => r >= 1e9 ? (r / 1e9).toFixed(2) + ' GH/s' : r >= 1e6 ? (r / 1e6).toFixed(2) + ' MH/s' : r >= 1e3 ? (r / 1e3).toFixed(1) + ' kH/s' : nf(r) + ' H/s';
const YEAR = 31557600, UNIVERSE = 13.8e9;
function span(sec) {
  if (!isFinite(sec)) return ['—', ''];
  const y = sec / YEAR;
  if (y >= 1e6) return ['≈ ' + sci(y) + ' years', y > UNIVERSE ? `about ${nf(y / UNIVERSE, y / UNIVERSE < 100 ? 1 : 0)} times the age of the universe` : 'far longer than people have existed'];
  if (y >= 1) return ['≈ ' + nf(y, 0) + ' years', ''];
  const d = sec / 86400; if (d >= 1) return ['≈ ' + nf(d, 0) + ' days', ''];
  return ['≈ ' + nf(sec / 3600, 1) + ' hours', ''];
}
const targetZeros = hexTarget => { let z = 0; for (const c of hexTarget) { const v = parseInt(c, 16); if (v === 0) { z += 4; continue; } return z + (v >= 8 ? 0 : v >= 4 ? 1 : v >= 2 ? 2 : 3); } return z; };

export function startMine(root, { network, say }) {
  const go = $('#mineGo', root), win = $('#mineWin', root), feed = $('#mnFeed', root);
  const out = { rate: $('#mnRate', root), count: $('#mnCount', root), best: $('#mnBest', root), need: $('#mnNeed', root), share: $('#mnShare', root), time: $('#mnTime', root), timeSub: $('#mnTimeSub', root), bar: $('#mnBar', root), barTxt: $('#mnBarTxt', root) };
  const BUDGET = 60000, fine = matchMedia('(pointer: fine)').matches;
  const N = Math.max(1, Math.min(4, fine ? (navigator.hardwareConcurrency || 2) - 1 : 1));
  let header = null, info = null, need = 0, diff = 0;
  let workers = [], running = false, used = 0, runFrom = 0, total = 0, best = -1, bestHex = '', bestNonce = 0, hist = [], lastRow = 0, raf = 0, auto = false, finished = false, lastRate = 0;

  function setHeader(bytes, inf) {
    const fresh = header && inf.hash !== info.hash;
    header = bytes; info = inf;
    const pow = powCheck(inf.hash, inf.bits);
    need = targetZeros(pow.target); diff = pow.difficulty;
    out.need.innerHTML = `≈ ${need} zero bits<i>a hash at or under the target</i>`;
    win.disabled = false;
    if (fresh && running) { row({ note: `Block ${nf(inf.height)} just arrived. Switched to its header.` }); send(); }
    paint();
  }
  function row(r) {
    const li = document.createElement('li');
    if (r.note) { li.className = 'note'; li.textContent = r.note; }
    else {
      li.className = r.cls || '';
      const lead = r.hex.match(/^0*/)[0];
      li.innerHTML = `<span>${nf(r.nonce)}</span><code><b>${lead}</b>${r.hex.slice(lead.length, 40)}…</code><em>${r.z} bits${r.tag ? ' · ' + r.tag : ''}</em>`;
    }
    feed.prepend(li);
    while (feed.children.length > 8) feed.lastChild.remove();
  }
  function send() {
    if (!header) return;
    const start = (Math.random() * 2 ** 32) >>> 0;
    workers.forEach((w, i) => w.postMessage({ cmd: 'start', header: Array.from(header), start: (start + i) >>> 0, step: N, best }));
  }
  function start() {
    if (running || !header) return;
    if (finished) { used = 0; finished = false; }
    if (!workers.length) {
      for (let i = 0; i < N; i++) {
        const w = new Worker(new URL('./miner-worker.js', import.meta.url), { type: 'module' });
        w.onmessage = e => onMsg(e.data);
        workers.push(w);
      }
    }
    running = true; runFrom = performance.now();
    hist = [[runFrom, total]];
    go.textContent = 'Stop'; root.classList.add('on');
    send(); loop();
    say && say('Mining started');
  }
  function stop(reason) {
    if (!running) return;
    running = false; used += performance.now() - runFrom;
    workers.forEach(w => w.postMessage({ cmd: 'stop' }));
    root.classList.remove('on');
    if (reason === 'budget') {
      finished = true;
      workers.forEach(w => w.terminate()); workers = [];
      row({ note: `Stopped after a minute: ${nf(total)} hashes, best ${best} zero bits. The block needed about ${need}.` });
      go.textContent = 'Mine another minute';
    } else go.textContent = reason === 'away' ? 'Resume' : 'Start mining';
    out.rate.textContent = '—';
    paint();
  }
  function onMsg(m) {
    if (!running) return;
    total += m.n;
    const now = performance.now();
    hist.push([now, total]); while (hist.length > 2 && now - hist[0][0] > 1600) hist.shift();
    if (m.best > best) { best = m.best; bestHex = m.bestHex; bestNonce = m.bestNonce; row({ nonce: bestNonce, hex: bestHex, z: best, cls: 'best', tag: 'new best' }); lastRow = now; }
    else if (now - lastRow > 150) { row({ nonce: m.last.nonce, hex: m.last.hex, z: m.last.z }); lastRow = now; }
    if (used + (now - runFrom) >= BUDGET) stop('budget');
  }
  function curRate() { if (hist.length < 2) return 0; const [t0, c0] = hist[0], [t1, c1] = hist[hist.length - 1]; return t1 > t0 ? (c1 - c0) / ((t1 - t0) / 1000) : 0; }
  function paint() {
    const r = running ? curRate() : 0;
    if (running && r) out.rate.textContent = rate(r);
    out.count.textContent = total ? nf(total) : '—';
    out.best.innerHTML = best >= 0 ? `${best} zero bits<i>${bestHex.slice(0, 18)}…</i>` : '—';
    const show = r || lastRate;
    if (show) {
      lastRate = show;
      const net = network();
      out.share.textContent = net ? sci(show / net * 100) + ' %' : '—';
      const [a, b] = span(diff * 4294967296 / show);
      out.time.textContent = a; out.timeSub.textContent = b;
    }
    if (best >= 0 && need) {
      const k = Math.min(1, best / need);
      out.bar.style.transform = `scaleX(${k.toFixed(4)})`;
      const short = need - best;
      out.barTxt.innerHTML = short > 0 ? `${short} bits short. Each bit halves the odds, so the block is about ${sci(2 ** short)} times harder than your best hash.` : 'At or under the target bits.';
    }
  }
  function loop() { cancelAnimationFrame(raf); let last = 0; const tick = now => { if (!running) return; if (now - last > 160) { paint(); last = now; } raf = requestAnimationFrame(tick); }; raf = requestAnimationFrame(tick); }

  go.addEventListener('click', () => { auto = true; running ? stop('user') : start(); });
  win.addEventListener('click', () => {
    if (!header) return;
    const h = miner(header)(info.nonce), hex = hashHex(h), z = zeros(h);
    const ok = hex === info.hash && powCheck(hex, info.bits).ok;
    row({ nonce: info.nonce, hex, z, cls: 'win', tag: ok ? 'the real nonce · ≤ target ✓' : 'mismatch' });
    out.barTxt.innerHTML = ok ? `That nonce is the one the block's miner found among about 4.3 billion, after the whole network spent roughly ${sci(diff * 4294967296)} hashes looking.` : out.barTxt.innerHTML;
    say && say(ok ? 'The winning nonce checks out' : 'Mismatch');
  });
  // start by itself the first time it is seen; pause off screen; never more than a minute per press
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  new IntersectionObserver(es => {
    const e = es[0];
    if (e.isIntersecting && e.intersectionRatio >= 0.35) {
      if (!auto && !still) { auto = true; start(); }
      else if (root.dataset.away === '1' && !finished) { root.dataset.away = ''; start(); }
    } else if (!e.isIntersecting && running) { root.dataset.away = '1'; stop('away'); }
  }, { threshold: [0, 0.35] }).observe(root);
  document.addEventListener('visibilitychange', () => { if (document.hidden && running) { root.dataset.away = '1'; stop('away'); } });
  return { setHeader, get running() { return running; }, get total() { return total; } };
}
