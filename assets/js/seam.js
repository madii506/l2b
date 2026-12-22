// L2B seam: a Bitcoin block comes apart, piece by piece, into a grid of Solana transactions.
// Scrubbed by scroll: progress 0 → 1 over the pinned section.
export function startSeam(section, canvas, steps, onPiece) {
  const ctx = canvas.getContext('2d');
  const N = 6, VOX = N * N * N;                       // 216 voxels stand for the block's pieces
  const COLS = 24, ROWS = Math.ceil(VOX / COLS);
  const C30 = Math.cos(Math.PI / 6);
  let W = 0, H = 0, dpr = 1, p = 0, want = 0, raf = 0, T = 0, visible = false;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  // order: top layer first, front corner first, so the block visibly empties from the top
  const vox = [];
  for (let c = N - 1; c >= 0; c--) for (let s = 2 * (N - 1); s >= 0; s--) for (let a = 0; a < N; a++) { const b = s - a; if (b >= 0 && b < N) vox.push({ a, b, c }); }
  vox.forEach((v, i) => { v.i = i; v.t0 = (i / VOX) * 0.78 + 0.06; v.spin = (Math.random() - 0.5) * 2; });

  function size() {
    dpr = Math.min(devicePixelRatio || 1, 2);
    W = canvas.clientWidth; H = canvas.clientHeight;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    draw();
  }
  const ease = t => t < 0 ? 0 : t > 1 ? 1 : t * t * (3 - 2 * t);
  const lerp = (a, b, t) => a + (b - a) * t;

  function layout() {
    const narrow = W < 760;
    const s = narrow ? Math.min(W / 22, 15) : Math.min(W / 56, H / 34, 24);   // voxel size
    const cube = narrow ? [W * 0.5, H * 0.6] : [W * 0.73, H * 0.31];
    const gw = narrow ? W * 0.86 : Math.min(W * 0.42, 620);
    const tile = gw / COLS;
    const grid = narrow ? [W * 0.5 - gw / 2, H * 0.79] : [W * 0.73 - gw / 2, H * 0.62];
    return { s, cube, tile, grid, gw, narrow };
  }
  function vpos(L, v) {
    const { s, cube } = L, o = (N - 1) / 2;
    return [cube[0] + (v.a - v.b) * s * C30, cube[1] + (v.a + v.b - 2 * o) * s * 0.5 - (v.c - o) * s];
  }
  function tpos(L, i) {
    const { tile, grid } = L, r = Math.floor(i / COLS), c = i % COLS;
    return [grid[0] + c * tile + tile / 2, grid[1] + r * tile * 1.25 + tile / 2];
  }
  function voxel(x, y, s, alpha = 1, flash = 0) {
    const h = s * 0.5, w = s * C30;
    ctx.globalAlpha = alpha;
    ctx.fillStyle = flash > 0.02 ? `rgb(255,${Math.round(193 + 62 * flash)},${Math.round(103 + 152 * flash)})` : '#FFC167'; ctx.beginPath(); ctx.moveTo(x, y - h); ctx.lineTo(x + w, y); ctx.lineTo(x, y + h); ctx.lineTo(x - w, y); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#F7931A'; ctx.beginPath(); ctx.moveTo(x - w, y); ctx.lineTo(x, y + h); ctx.lineTo(x, y + h + s); ctx.lineTo(x - w, y + s); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#B9500B'; ctx.beginPath(); ctx.moveTo(x + w, y); ctx.lineTo(x, y + h); ctx.lineTo(x, y + h + s); ctx.lineTo(x + w, y + s); ctx.closePath(); ctx.fill();
    ctx.globalAlpha = 1;
  }
  function rr(x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }

  function draw() {
    ctx.clearRect(0, 0, W, H);
    if (!W) return;
    const L = layout();
    const { tile, grid, gw } = L;
    // ledger grid: Solana transactions waiting for their piece
    const gh = ROWS * tile * 1.25;
    ctx.font = '600 11px M, monospace'; ctx.fillStyle = 'rgba(255,255,255,.62)'; ctx.textBaseline = 'bottom';
    ctx.fillText('SOLANA · ONE TRANSACTION PER PIECE', grid[0], grid[1] - 12);
    const grad = ctx.createLinearGradient(grid[0], 0, grid[0] + gw, 0); grad.addColorStop(0, '#9945FF'); grad.addColorStop(1, '#14F195');
    for (let i = 0; i < VOX; i++) {
      const [x, y] = tpos(L, i), v = vox[i], land = ease(((p - v.t0) / 0.12 - 0.85) / 0.15);
      const w = tile * 0.8, h = tile;
      rr(x - w / 2, y - h / 2, w, h, Math.min(4, tile * 0.18));
      ctx.fillStyle = 'rgba(14,10,20,.55)'; ctx.fill();
      // empty slots breathe in a wave, waiting for their piece
      const wave = 0.5 + 0.5 * Math.sin(T * 2.1 - (i % COLS) * 0.35 - Math.floor(i / COLS) * 0.6);
      ctx.lineWidth = 1; ctx.strokeStyle = land > 0 ? grad : `rgba(255,255,255,${(0.1 + 0.14 * wave).toFixed(3)})`; ctx.stroke();
      if (land > 0) {
        ctx.globalAlpha = land;
        rr(x - w / 2 + 2, y - h / 2 + 2, w - 4, h - 4, Math.min(3, tile * 0.14));
        ctx.fillStyle = land < 1 ? '#FFD08A' : '#F7931A'; ctx.fill();
        ctx.globalAlpha = 1;
      }
      // a ripple where a piece lands
      const rip = ((p - v.t0) / 0.12 - 0.85) / 0.45;
      if (rip > 0 && rip < 1) {
        const g = 1 + rip * 1.6;
        ctx.globalAlpha = (1 - rip) * 0.8;
        rr(x - (w * g) / 2, y - (h * g) / 2, w * g, h * g, Math.min(6, tile * 0.3));
        ctx.strokeStyle = '#14F195'; ctx.lineWidth = 1.5; ctx.stroke();
        ctx.globalAlpha = 1;
      }
    }
    // the block: voxels still in place, drawn back to front
    const o = (N - 1) / 2;
    ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.font = '600 11px M, monospace'; ctx.textBaseline = 'bottom';
    const top = vpos(L, { a: 0, b: 0, c: N - 1 });
    ctx.textAlign = 'center';
    ctx.fillText('BITCOIN BLOCK', L.cube[0], top[1] - L.s * 1.6);
    ctx.textAlign = 'left';
    const left = vox.filter(v => p < v.t0).sort((x, y) => (x.a + x.b + x.c) - (y.a + y.b + y.c));
    for (const v of left) { const [x, y] = vpos(L, v); const fl = Math.pow(Math.max(0, Math.sin(T * 1.3 + v.i * 2.399)), 18); voxel(x, y - L.s * 0.5, L.s * 0.96, 1, fl); }
    // pieces in flight
    for (const v of vox) {
      const k = (p - v.t0) / 0.12;
      if (k <= 0 || k >= 1) continue;
      const [x0, y0] = vpos(L, v), [x1, y1] = tpos(L, v.i);
      const at = q => { const e = ease(q); return [lerp(x0, x1, e), lerp(y0, y1, e) - Math.sin(Math.PI * e) * 40, e]; };
      // a short trail behind each piece in flight
      for (let m = 5; m >= 1; m--) {
        const q = k - m * 0.045; if (q <= 0) continue;
        const [tx, ty, te] = at(q), tsz = lerp(L.s * 0.9, tile * 0.7, te) * (1 - m * 0.12);
        ctx.globalAlpha = 0.32 * (1 - m / 6);
        ctx.fillStyle = m > 2 ? '#9945FF' : '#FFB547';
        ctx.fillRect(tx - tsz / 2, ty - tsz / 2, tsz, tsz);
      }
      const [x, y, e] = at(k);
      const sz = lerp(L.s * 0.9, tile * 0.7, e);
      ctx.save(); ctx.translate(x, y); ctx.rotate(v.spin * Math.sin(Math.PI * e));
      ctx.fillStyle = e < 0.5 ? '#FFB547' : '#F7931A'; ctx.globalAlpha = 0.95;
      ctx.fillRect(-sz / 2, -sz / 2, sz, sz);
      ctx.restore(); ctx.globalAlpha = 1;
    }
  }
  let lastK = -1;
  function tick(now) {
    raf = 0;
    T = still ? 0 : (now || performance.now()) / 1000;
    p += (want - p) * 0.18;
    if (Math.abs(want - p) < 0.0005) p = want;
    draw();
    const k = Math.min(steps.length - 1, Math.floor(p * steps.length * 0.999));
    if (k !== lastK) { lastK = k; steps.forEach((li, i) => { li.classList.toggle('on', i === k); li.classList.toggle('done', i < k); }); }
    onPiece && onPiece(p);
    // keep breathing while on screen; otherwise only run until the pieces settle
    if (p !== want || (visible && !still && !document.hidden)) raf = requestAnimationFrame(tick);
  }
  function onScroll() {
    const r = section.getBoundingClientRect();
    const span = r.height - innerHeight;
    want = Math.max(0, Math.min(1, -r.top / Math.max(1, span)));
    if (!raf) raf = requestAnimationFrame(tick);
  }
  new IntersectionObserver(es => { visible = es[0].isIntersecting; if (visible && !raf) raf = requestAnimationFrame(tick); }).observe(section);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && visible && !raf) raf = requestAnimationFrame(tick); });
  addEventListener('scroll', onScroll, { passive: true });
  addEventListener('resize', () => { size(); onScroll(); });
  size(); onScroll();
}
