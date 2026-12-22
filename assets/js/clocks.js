// "Two clocks": Bitcoin's ten-minute blocks against Solana's sub-second slots, both live and measured.
import { chunkCount } from './l2bfmt.js';
const $ = (s, r = document) => r.querySelector(s);
const nf = (n, d = 0) => (n == null || !isFinite(n)) ? '—' : Number(n).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
const mmss = s => { s = Math.max(0, Math.floor(s)); if (s >= 3600) return Math.floor(s / 3600) + ' h ' + String(Math.floor(s % 3600 / 60)).padStart(2, '0') + ' min'; return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
const dur = s => s >= 60 ? `${Math.floor(s / 60)} min ${String(Math.round(s % 60)).padStart(2, '0')} s` : `${Math.round(s)} s`;

export function startClocks(root, { api, btc, cfg }) {
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let sol = null, solErr = false, visible = false, raf = 0, pollT = 0;
  const arc = $('#ckArc', root), arc2 = $('#ckArc2', root), tEl = $('#ckBtcT', root), lEl = $('#ckBtcL', root);
  const ring = $('#ckRing', root), rctx = ring.getContext('2d');
  const comb = $('#combCv', root), cctx = comb.getContext('2d');
  const slotNow = () => sol && sol.slotMs ? sol.slot + Math.max(0, Math.min(90000, Date.now() - sol.at)) / sol.slotMs : null;

  function gaps() {
    const B = btc(); if (!B || !B.blocks || B.blocks.length < 3) return;
    const bl = B.blocks.slice(0, 15), g = [];
    for (let i = 0; i < bl.length - 1; i++) g.push({ h: bl[i].height, s: Math.max(0, bl[i].time - bl[i + 1].time) });
    g.reverse();
    const cap = 45 * 60, max = Math.min(cap, Math.max(900, ...g.map(x => x.s)));
    const el = $('#ckGaps', root);
    el.innerHTML = `<i class="ten" style="bottom:${(600 / max * 100).toFixed(1)}%"><span>10:00</span></i>` + g.map((x, i) => `<div class="gp${x.s > 600 ? ' long' : ''}" style="--h:0%;--d:${i * 35}ms" data-h="${(Math.min(cap, x.s) / max * 100).toFixed(1)}" title="Block ${nf(x.h)} came ${mmss(x.s)} after the one before"><b>${Math.round(x.s / 60)}m</b></div>`).join('');
    requestAnimationFrame(() => el.querySelectorAll('.gp').forEach(d => d.style.setProperty('--h', d.dataset.h + '%')));
    const long = g.filter(x => x.s > 600).length;
    $('#ckGapsNote', root).textContent = `The last ${g.length} gaps, oldest on the left: ${long} ran past ten minutes, the longest ${mmss(Math.max(...g.map(x => x.s)))}, the shortest ${mmss(Math.min(...g.map(x => x.s)))}.`;
  }
  function stats() {
    const B = btc(), c = cfg() || {}, tps = c.tps || 6;
    $('#ksTps', root).textContent = nf(tps);
    const slotSec = sol && sol.slotMs ? sol.slotMs / 1000 : null;
    $('#ksSlots', root).textContent = slotSec ? '≈ ' + nf(600 / slotSec) : '—';
    if (B && B.tip) {
      const n = chunkCount(B.tip.size) + 1, secs = n / tps;
      $('#ksPieces', root).textContent = nf(n);
      $('#ksTime', root).textContent = dur(secs);
      $('#ksSpan', root).textContent = slotSec ? '≈ ' + nf(secs / slotSec) + ' slots' : '—';
    }
    if (sol) {
      $('#ckTps', root).textContent = sol.tps ? '≈ ' + nf(sol.tps) : '—';
      $('#ckNv', root).textContent = sol.nonVoteTps ? '≈ ' + nf(sol.nonVoteTps) : '—';
      $('#ckEp', root).textContent = sol.epoch ? `${nf(sol.epoch.epoch)} · ${nf(sol.epoch.slotIndex / sol.epoch.slotsInEpoch * 100, 0)}%` : '—';
      $('#ckSlotMs', root).textContent = sol.slotMs ? `${nf(sol.slotMs)} ms a slot, measured` : '';
      if (sol.slotMs) { $('#ckSlotH', root).textContent = `a slot every ${nf(sol.slotMs)} milliseconds`; $('#ckRingSpan', root).textContent = `about ${nf(150 * sol.slotMs / 1000)} seconds`; }
    } else if (solErr) {
      $('#ckSlotMs', root).textContent = 'Solana could not be read right now';
    }
  }
  async function poll() {
    try { const j = await api('sol'); if (j && j.slot) { sol = j; solErr = false; } } catch (e) { solErr = true; }
    stats();
  }
  function size(cv, ctx) { const d = Math.min(devicePixelRatio || 1, 2), w = cv.clientWidth, h = cv.clientHeight; if (cv.width !== Math.round(w * d)) { cv.width = Math.round(w * d); cv.height = Math.round(h * d); } ctx.setTransform(d, 0, 0, d, 0, 0); return [w, h]; }

  function drawRing() {
    const [w, h] = size(ring, rctx), cx = w / 2, cy = h / 2, R = Math.min(w, h) / 2 - 10;
    rctx.clearRect(0, 0, w, h);
    const s = slotNow(), N = 150;
    for (let i = 0; i < N; i++) {
      const a = -Math.PI / 2 + i / N * Math.PI * 2;
      let age = 999, frac = 0;
      if (s != null) { const cur = Math.floor(s); age = ((cur % N) - i + N) % N; frac = s - cur; }
      const lit = s != null && age === 0;
      const k = s == null ? 0.12 : Math.max(0.1, Math.pow(1 - (age + frac) / N, 1.6));
      const len = lit ? 18 : 8 + 6 * k;
      rctx.strokeStyle = lit ? '#14F195' : `rgba(${Math.round(153 - 91 * k)},${Math.round(69 + 148 * k)},${Math.round(255 - 44 * k)},${(0.18 + 0.75 * k).toFixed(3)})`;
      rctx.lineWidth = lit ? 3 : 2;
      rctx.beginPath(); rctx.moveTo(cx + Math.cos(a) * (R - len), cy + Math.sin(a) * (R - len)); rctx.lineTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R); rctx.stroke();
    }
    const el = $('#ckSlot', root); if (s != null) el.textContent = nf(Math.floor(s));
  }
  function drawBtc() {
    const B = btc(); if (!B || !B.tip) return;
    const el = Date.now() / 1000 - B.tip.time;
    const k1 = Math.min(1, el / 600), k2 = Math.max(0, Math.min(1, (el - 600) / 600));
    arc.style.strokeDasharray = `${(k1 * 1000).toFixed(1)} 1000`;
    arc2.style.strokeDasharray = `${(k2 * 1000).toFixed(1)} 1000`;
    arc2.style.opacity = k2 > 0 ? 1 : 0;
    tEl.textContent = mmss(el);
    lEl.textContent = 'Since block ' + nf(B.tip.height);
    root.classList.toggle('late', el > 600);
  }
  function drawComb() {
    const [w, h] = size(comb, cctx); cctx.clearRect(0, 0, w, h);
    const now = Date.now() / 1000, WIN = 600, x = t => w * (1 - (now - t) / WIN);
    const laneB = h * 0.3, laneS = h * 0.74;
    cctx.font = '500 11px M, monospace'; cctx.textBaseline = 'middle';
    // time grid, one line a minute
    for (let m = 0; m <= 10; m++) {
      const gx = w * (1 - m / 10);
      cctx.strokeStyle = 'rgba(255,255,255,.07)'; cctx.lineWidth = 1; cctx.beginPath(); cctx.moveTo(gx + 0.5, 8); cctx.lineTo(gx + 0.5, h - 18); cctx.stroke();
      const every = w < 520 ? 3 : w < 820 ? 2 : 1;
      if (m && m < 10 && m % every === 0) { cctx.fillStyle = 'rgba(255,255,255,.4)'; cctx.textAlign = 'center'; cctx.fillText(`−${m} min`, gx, h - 8); }
    }
    cctx.textAlign = 'left';
    // Solana: every slot in the window
    const s = slotNow();
    cctx.fillStyle = 'rgba(255,255,255,.55)'; cctx.fillText('SOLANA', 8, laneS - 34);
    if (s != null) {
      const sec = sol.slotMs / 1000, cur = Math.floor(s), n = Math.ceil(WIN / sec);
      for (let i = 0; i < n; i++) {
        const sl = cur - i, t = now - (s - sl) * sec, gx = x(t);
        if (gx < 0) break;
        const fresh = i < 3, minute = sl % 150 === 0;
        cctx.fillStyle = fresh ? '#14F195' : minute ? 'rgba(62,217,211,.9)' : `rgba(153,69,255,${(0.32 + 0.4 * (1 - i / n)).toFixed(3)})`;
        const hh = fresh ? 30 : minute ? 30 : 20;
        cctx.fillRect(gx, laneS - hh / 2, 1, hh);
      }
      cctx.fillStyle = 'rgba(255,255,255,.75)'; cctx.textAlign = 'right'; cctx.fillText(`${nf(n)} slots`, w - 8, laneS - 34); cctx.textAlign = 'left';
    } else {
      cctx.fillStyle = 'rgba(255,255,255,.4)'; cctx.fillText(solErr ? 'Solana could not be read right now.' : 'Reading Solana…', 8, laneS);
    }
    // Bitcoin: the blocks that landed in the window, and the wait since the last
    const B = btc();
    cctx.fillStyle = 'rgba(255,255,255,.55)'; cctx.fillText('BITCOIN', 8, laneB - 30);
    cctx.strokeStyle = 'rgba(255,255,255,.16)'; cctx.beginPath(); cctx.moveTo(0, laneB + 0.5); cctx.lineTo(w, laneB + 0.5); cctx.stroke();
    if (B && B.blocks) {
      const last = B.blocks[0], lx = Math.max(0, x(last.time));
      const g = cctx.createLinearGradient(lx, 0, w, 0); g.addColorStop(0, 'rgba(247,147,26,.05)'); g.addColorStop(1, 'rgba(247,147,26,.28)');
      cctx.fillStyle = g; cctx.fillRect(lx, laneB - 9, w - lx, 18);
      let any = 0;
      for (const b of B.blocks) {
        const bx = x(b.time); if (bx < -20) break;
        any++;
        cctx.fillStyle = '#F7931A'; cctx.fillRect(bx - 11, laneB - 11, 22, 22);
        cctx.fillStyle = '#FFB547'; cctx.fillRect(bx - 11, laneB - 11, 22, 5);
        cctx.fillStyle = '#fff'; cctx.textAlign = 'center'; cctx.fillText(nf(b.height), Math.max(30, Math.min(w - 34, bx)), laneB + 26); cctx.textAlign = 'left';
      }
      if (!any) { cctx.fillStyle = 'rgba(255,255,255,.75)'; cctx.fillText(`← block ${nf(last.height)}, ${mmss(now - last.time)} ago. No block yet in these ten minutes.`, 8, laneB + 26); }
    }
    cctx.fillStyle = '#fff'; cctx.fillRect(w - 1.5, 8, 1.5, h - 26);
  }
  function frame(t) {
    raf = 0; if (!visible || document.hidden) return;
    drawRing(); drawComb(); drawBtc();
    if (!still) raf = requestAnimationFrame(frame);
  }
  const kick = () => { if (!raf) raf = requestAnimationFrame(frame); };
  new IntersectionObserver(es => {
    visible = es[0].isIntersecting;
    if (visible) { kick(); if (Date.now() - pollT > 15000) { pollT = Date.now(); poll(); } }
  }, { rootMargin: '200px 0px' }).observe(root);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) kick(); });
  setInterval(() => { if (visible && !document.hidden) { pollT = Date.now(); poll(); } }, 20000);
  addEventListener('resize', kick);
  return { refresh() { gaps(); stats(); drawBtc(); kick(); }, get sol() { return sol; } };
}
