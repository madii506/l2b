// Two drawn explanations: the attacker's odds from the Bitcoin whitepaper, and where $L2B's creator fees go.
const nf = (n, d = 0) => Number(n).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---- the race: chance an attacker with share q ever catches up from z blocks behind (whitepaper, section 11)
export function raceChart(cv, attacker) {
  const ctx = cv.getContext('2d');
  const QS = [[0.1, '#14F195'], [0.2, '#3ED9D3'], [0.3, '#BE96FF'], [0.4, '#FFB547'], [0.45, '#FF7A7A']];
  const Z = 12, LO = -7;                              // y axis: 10^0 down to 10^-7
  const data = QS.map(([q]) => Array.from({ length: Z + 1 }, (_, z) => Math.max(10 ** (LO - 1), attacker(q, z))));
  let prog = still() ? 1 : 0, hover = -1, W = 0, H = 0;
  const pad = { l: 70, r: 18, t: 50, b: 40 };
  const X = z => pad.l + (W - pad.l - pad.r) * z / Z;
  const Y = v => pad.t + (H - pad.t - pad.b) * (-Math.log10(Math.max(v, 10 ** LO)) / -LO);
  const pct = v => v >= 0.995 ? '≈100%' : v >= 0.01 ? (v * 100).toFixed(1) + '%' : v >= 1e-5 ? (v * 100).toPrecision(2) + '%' : '<0.001%';
  function draw() {
    const d = Math.min(devicePixelRatio || 1, 2); W = cv.clientWidth; H = cv.clientHeight;
    if (cv.width !== Math.round(W * d)) { cv.width = Math.round(W * d); cv.height = Math.round(H * d); }
    ctx.setTransform(d, 0, 0, d, 0, 0); ctx.clearRect(0, 0, W, H);
    ctx.font = '500 11px M, monospace'; ctx.textBaseline = 'middle';
    for (let e = 0; e >= LO; e--) {
      const y = Y(10 ** e);
      ctx.strokeStyle = 'rgba(255,255,255,.08)'; ctx.beginPath(); ctx.moveTo(pad.l, y + 0.5); ctx.lineTo(W - pad.r, y + 0.5); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,.45)'; ctx.textAlign = 'right'; ctx.fillText(e === 0 ? '100%' : e === -1 ? '10%' : e === -2 ? '1%' : `${(10 ** (e + 2)).toFixed(-e - 2)}%`, pad.l - 10, y);
    }
    ctx.textAlign = 'center';
    for (let z = 0; z <= Z; z += 2) { ctx.fillStyle = 'rgba(255,255,255,.45)'; ctx.fillText(String(z), X(z), H - pad.b + 18); }
    ctx.fillText('blocks behind', (pad.l + W - pad.r) / 2, H - 8);
    // the markers: L2B waits for 2, the old rule of thumb is 6
    const narrowC = W < 560;
    [[2, narrowC ? 'L2B: 2' : 'L2B posts after 2'], [6, narrowC ? 'classic: 6' : 'the classic 6']].forEach(([z, t]) => {
      ctx.setLineDash([4, 5]); ctx.strokeStyle = z === 2 ? 'rgba(20,241,149,.7)' : 'rgba(255,255,255,.3)';
      ctx.beginPath(); ctx.moveTo(X(z) + 0.5, pad.t); ctx.lineTo(X(z) + 0.5, H - pad.b); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = z === 2 ? '#14F195' : 'rgba(255,255,255,.6)'; ctx.textAlign = 'left'; ctx.fillText(t, X(z) + 6, H - pad.b - 12);
    });
    // curves, drawn up to prog
    data.forEach((pts, k) => {
      const col = QS[k][1], upto = prog * Z;
      ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.beginPath();
      for (let z = 0; z <= Z; z++) {
        if (z > upto + 1) break;
        let x = X(z), y = Y(pts[z]);
        if (z > upto) { const f = upto - (z - 1); x = X(z - 1) + (x - X(z - 1)) * f; y = Y(pts[z - 1]) + (y - Y(pts[z - 1])) * f; }
        z ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
      }
      ctx.stroke();
      for (let z = 0; z <= Math.min(Z, Math.floor(upto)); z++) { ctx.fillStyle = col; ctx.beginPath(); ctx.arc(X(z), Y(pts[z]), z === hover ? 4.5 : 2.5, 0, Math.PI * 2); ctx.fill(); }
    });
    // legend
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.fillText('ATTACKER’S SHARE OF THE HASHRATE', 18, 20);
    const step = Math.min(84, (W - 36) / QS.length);
    QS.forEach(([q, col], k) => { const lx = 18 + k * step, ly = 38; ctx.fillStyle = col; ctx.fillRect(lx, ly - 1.5, 16, 3); ctx.fillStyle = 'rgba(255,255,255,.8)'; ctx.fillText(`${Math.round(q * 100)}%`, lx + 22, ly); });
    if (hover >= 0 && prog >= 1) {
      const x = X(hover);
      ctx.strokeStyle = 'rgba(255,255,255,.5)'; ctx.beginPath(); ctx.moveTo(x + 0.5, pad.t); ctx.lineTo(x + 0.5, H - pad.b); ctx.stroke();
      const lines = QS.map(([q, col], k) => [col, `${Math.round(q * 100)}%  →  ${pct(data[k][hover])}`]);
      const bw = 186, bh = 26 + lines.length * 18, bx = x + 14 + bw > W - pad.r ? x - 14 - bw : x + 14, by = pad.t + 26;
      ctx.fillStyle = 'rgba(14,10,20,.92)'; ctx.fillRect(bx, by, bw, bh); ctx.strokeStyle = 'rgba(255,255,255,.18)'; ctx.strokeRect(bx + 0.5, by + 0.5, bw - 1, bh - 1);
      ctx.fillStyle = '#fff'; ctx.fillText(`${hover} block${hover === 1 ? '' : 's'} behind`, bx + 12, by + 14);
      lines.forEach(([col, t], i) => { ctx.fillStyle = col; ctx.fillText(t, bx + 12, by + 34 + i * 18); });
    }
  }
  const grow = () => { const t0 = performance.now(); (function tick(now) { prog = Math.min(1, (now - t0) / 1700); draw(); if (prog < 1) requestAnimationFrame(tick); })(t0); };
  new IntersectionObserver((es, io) => { if (es[0].isIntersecting) { io.disconnect(); still() ? draw() : grow(); } }, { threshold: 0.35 }).observe(cv);
  cv.addEventListener('pointermove', e => { const r = cv.getBoundingClientRect(); const z = Math.round((e.clientX - r.left - pad.l) / (W - pad.l - pad.r) * Z); const n = z >= 0 && z <= Z ? z : -1; if (n !== hover) { hover = n; draw(); } });
  cv.addEventListener('pointerleave', () => { hover = -1; draw(); });
  addEventListener('resize', draw);
  draw();
}

// ---- the fee flow: trades → creator fee → poster wallet → Solana fees → Bitcoin on Solana
export function feeFlow(root) {
  const svg = root.querySelector('svg'), nodes = [...root.querySelectorAll('.tf-n')];
  const NS = 'http://www.w3.org/2000/svg';
  let paths = [], dots = [], raf = 0, visible = false, wide = true;
  function layout() {
    const W = root.clientWidth; wide = W >= 860;
    root.classList.toggle('vert', !wide);
    let H;
    if (wide) {
      // a loop: along the top, down the right side, back along the bottom
      H = 350; const nw = Math.min(240, W / 4.4);
      const at = [[1 / 6, 0.2], [3 / 6, 0.2], [5 / 6, 0.2], [5 / 6, 0.8], [1 / 6, 0.8]];
      nodes.forEach((n, i) => { const cx = at[i][0] * W, cy = at[i][1] * H; n.style.width = nw + 'px'; n.style.left = (cx - nw / 2) + 'px'; n.style.top = (cy - n.offsetHeight / 2) + 'px'; n._c = [cx, cy]; });
    } else {
      let y = 0;
      nodes.forEach(n => { n.style.width = (W - 56) + 'px'; n.style.left = '48px'; n.style.top = y + 'px'; n._c = [20, y + n.offsetHeight / 2]; y += n.offsetHeight + 34; });
      H = y - 34;
    }
    root.style.height = H + 'px';
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.setAttribute('width', W); svg.setAttribute('height', H);
    svg.innerHTML = '';
    paths = [];
    const defs = document.createElementNS(NS, 'defs');
    defs.innerHTML = '<marker id="tfArrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="rgba(255,255,255,.55)"/></marker>';
    svg.appendChild(defs);
    for (let i = 0; i < nodes.length - 1; i++) {
      const a = nodes[i], b = nodes[i + 1];
      let d;
      if (wide) {
        const [ax, ay] = a._c, [bx, by] = b._c;
        if (Math.abs(by - ay) > Math.abs(bx - ax)) {         // down the side
          const x = ax, y0 = a.offsetTop + a.offsetHeight + 4, y1 = b.offsetTop - 6;
          d = `M${x},${y0} L${x},${y1}`;
        } else {                                              // across
          const dir = bx > ax ? 1 : -1;
          const x0 = dir > 0 ? a.offsetLeft + a.offsetWidth + 4 : a.offsetLeft - 4, x1 = dir > 0 ? b.offsetLeft - 6 : b.offsetLeft + b.offsetWidth + 6;
          d = `M${x0},${ay} L${x1},${by}`;
        }
      } else {
        const x = 20, y0 = a.offsetTop + a.offsetHeight / 2, y1 = b.offsetTop + b.offsetHeight / 2;
        d = `M${x},${y0} L${x},${y1}`;
      }
      const base = document.createElementNS(NS, 'path'); base.setAttribute('d', d); base.setAttribute('class', 'tf-p');
      if (wide) base.setAttribute('marker-end', 'url(#tfArrow)');
      svg.appendChild(base);
      paths.push({ el: base, len: base.getTotalLength(), i });
    }
    if (!wide) nodes.forEach(n => { const c = document.createElementNS(NS, 'circle'); c.setAttribute('cx', 20); c.setAttribute('cy', n.offsetTop + n.offsetHeight / 2); c.setAttribute('r', 6); c.setAttribute('class', 'tf-hub'); svg.appendChild(c); });
    dots.forEach(d => d.el.remove());
    dots = [];
    paths.forEach(p => { const n = Math.max(2, Math.round(p.len / 70)); for (let k = 0; k < n; k++) { const c = document.createElementNS(NS, 'circle'); c.setAttribute('r', 4); c.setAttribute('class', 'tf-d s' + p.i); svg.appendChild(c); dots.push({ el: c, p, ph: k / n, last: 0 }); } });
    place(performance.now());
  }
  function place(now) {
    const t = now / 1000;
    for (const d of dots) {
      const f = (t * (90 / Math.max(90, d.p.len)) * 0.55 + d.ph) % 1;
      const pt = d.p.el.getPointAtLength(f * d.p.len);
      d.el.setAttribute('cx', pt.x.toFixed(1)); d.el.setAttribute('cy', pt.y.toFixed(1));
      d.el.style.opacity = (Math.min(1, f * 6) * Math.min(1, (1 - f) * 6)).toFixed(2);
      if (f < d.last) { const n = nodes[d.p.i + 1]; n.classList.remove('hit'); void n.offsetWidth; n.classList.add('hit'); }
      d.last = f;
    }
  }
  function frame(now) { raf = 0; if (!visible || document.hidden) return; place(now); raf = requestAnimationFrame(frame); }
  new IntersectionObserver(es => { visible = es[0].isIntersecting; if (visible && !raf && !still()) raf = requestAnimationFrame(frame); }).observe(root);
  addEventListener('resize', layout);
  layout();
  if (document.fonts) document.fonts.ready.then(layout);
  return { layout };
}
