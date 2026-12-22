// L2B page: live Bitcoin data, the descent, the verifier, the ledger.
import { sha256, dsha, hex, unhex, rhex, powCheck, parseHeader } from './btc.js';
import * as F from './l2bfmt.js';
import { startHero } from './hero.js';
import { startSeam } from './seam.js';
import { startBg } from './bg.js';
import { fx } from './fx.js';
import { startMine } from './mine.js';
import { startClocks } from './clocks.js';
import { raceChart, feeFlow } from './charts.js';
import { smoothScroll } from './smooth.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const nf = (n, d = 0) => (n == null || !isFinite(n)) ? '—' : Number(n).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
const usd = n => (n == null || !isFinite(n)) ? '—' : '$' + (n >= 1000 ? nf(n, 0) : n >= 10 ? nf(n, 2) : n >= 1 ? nf(n, 2) : nf(n, 4));
const sol = n => (n == null || !isFinite(n)) ? '—' : (n >= 100 ? nf(n, 1) : n >= 1 ? nf(n, 3) : nf(n, 5)) + ' SOL';
const mb = b => (b / 1e6).toFixed(2) + ' MB';
const short = (s, a = 6, b = 6) => s && s.length > a + b + 1 ? s.slice(0, a) + '…' + s.slice(-b) : (s || '—');
const say = t => { const el = $('#say'); if (el) el.textContent = t; };
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function ago(sec) {
  const s = Math.max(0, Math.round(Date.now() / 1000 - sec));
  if (s < 60) return s + ' s ago';
  const m = Math.round(s / 60); if (m < 60) return m + ' min ago';
  const h = Math.floor(m / 60); if (h < 48) return h + ' h ' + (m % 60) + ' min ago';
  const d = Math.floor(h / 24); return d < 730 ? nf(d) + ' days ago' : (d / 365.25).toFixed(1) + ' years ago';
}
function sci(x) {                                   // 4.2 × 10^23
  if (!isFinite(x) || x <= 0) return '—';
  const e = Math.floor(Math.log10(x)), m = x / Math.pow(10, e);
  return m.toFixed(2) + ' × 10<sup>' + e + '</sup>';
}
async function api(a, q = '') {
  const r = await fetch('/api/l2b?a=' + a + q, { cache: 'no-store' });
  let j = null; try { j = await r.json(); } catch (e) { /* not json */ }
  if (!r.ok) throw new Error((j && j.error) || ('HTTP ' + r.status));
  return j;
}
const copy = async (t, btn) => { try { await navigator.clipboard.writeText(t); const o = btn.textContent; btn.textContent = 'Copied'; setTimeout(() => (btn.textContent = o), 1400); say('Copied'); } catch (e) { say('Copy failed'); } };
const lamportsPerTx = micro => F.BASE_FEE + Math.ceil(micro * 6000 / 1e6);

const S = { cfg: null, btc: null, status: null, ledger: null, prio: 0, src: 'btc', lenis: null, bg: null, mine: null, clocks: null };
// scroll to an element, smoothly, under the nav
const goTo = el => { if (!el) return; if (S.lenis) S.lenis.scrollTo(el, { offset: el.id === 'top' ? 0 : -70, duration: 1.3 }); else el.scrollIntoView({ behavior: 'smooth' }); };

// numbers roll up the first time they are seen
const seen = new WeakSet();
const cio = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { seen.add(e.target); cio.unobserve(e.target); const r = e.target._roll; if (r) r(); } }), { threshold: 0.4 });
function roll(el, value, show) {
  if (!el) return;
  if (value == null || !isFinite(value) || matchMedia('(prefers-reduced-motion: reduce)').matches) { el.textContent = show(value); return; }
  const run = () => {
    const t0 = performance.now(), from = el._v || 0;
    (function tick(now) { const k = Math.min(1, (now - t0) / 1100), e = 1 - Math.pow(1 - k, 3); el.textContent = show(from + (value - from) * e); if (k < 1) requestAnimationFrame(tick); else el._v = value; })(t0);
  };
  if (seen.has(el)) run(); else { el._roll = run; el.textContent = show(el._v || 0); cio.observe(el); }
}

// ---------------- the world: sky colour, falling bits, rail, nav ----------------
const hexRgb = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const zones = { l2: 'L2 · Bitcoin', seam: 'The seam', l1: 'L1 · Solana' };
let skyRgb = [232, 120, 15], zoneNow = 'l2';
const ZV = { l2: 0, seam: 1, l1: 2 };
function world() {
  const secs = $$('[data-bg]');
  const sky = $('#sky'), dot = $('#railDot'), now = $('#railNow'), meta = $('meta[name=theme-color]');
  const rails = $$('.rail li');
  let tops = [];
  const measure = () => { tops = secs.map(s => s.getBoundingClientRect().top + scrollY); };
  measure(); addEventListener('resize', measure); addEventListener('load', measure);
  if (window.ResizeObserver) new ResizeObserver(() => { measure(); onScroll(); }).observe(document.body);
  setTimeout(measure, 1200);
  function depthAt(y) {
    let i = 0; while (i < secs.length - 1 && tops[i + 1] <= y) i++;
    const a = ZV[secs[i].dataset.z] ?? 0, b = ZV[(secs[i + 1] || secs[i]).dataset.z] ?? a;
    const span = (tops[i + 1] || tops[i] + 1) - tops[i];
    let t = Math.max(0, Math.min(1, (y - tops[i]) / span)); t = t < 0.45 ? 0 : (t - 0.45) / 0.55; t = t * t * (3 - 2 * t);
    return a + (b - a) * t;
  }
  function onScroll() {
    if (S.bg) S.bg.depth(depthAt(scrollY), depthAt(scrollY + innerHeight));
    const y = scrollY + innerHeight * 0.5;
    let i = 0; while (i < secs.length - 1 && tops[i + 1] <= y) i++;
    const a = hexRgb(secs[i].dataset.bg), b = hexRgb((secs[i + 1] || secs[i]).dataset.bg);
    const span = (tops[i + 1] || tops[i] + 1) - tops[i];
    let t = Math.max(0, Math.min(1, (y - tops[i]) / span));
    t = t < 0.55 ? 0 : (t - 0.55) / 0.45; t = t * t * (3 - 2 * t);
    skyRgb = a.map((v, k) => Math.round(v + (b[k] - v) * t));
    const css = `rgb(${skyRgb.join(',')})`;
    sky.style.backgroundColor = css; document.body.style.backgroundColor = css;
    if (meta) meta.content = css;
    zoneNow = secs[i].dataset.z || 'l2';
    rails.forEach(li => li.classList.toggle('on', li.dataset.z === zoneNow));
    if (now) now.textContent = zones[zoneNow];
    $('#rail').classList.toggle('away', scrollY < innerHeight * 0.7);
    const p = scrollY / Math.max(1, document.documentElement.scrollHeight - innerHeight);
    if (dot) dot.style.top = (p * 248).toFixed(1) + 'px';
    $('#nav').classList.toggle('solid', scrollY > 40);
  }
  addEventListener('scroll', onScroll, { passive: true });
  addEventListener('resize', onScroll);
  onScroll();
  // nav: which section are we in
  const links = $$('.nav-links a').filter(a => a.getAttribute('href').startsWith('#'));
  const targets = links.map(a => $(a.getAttribute('href'))).filter(Boolean);
  const box = $('.nav-links'), ind = document.createElement('i'); ind.className = 'nav-ind'; box.prepend(ind);
  const slide = () => { const on = links.find(a => a.classList.contains('on')); if (!on) { ind.style.opacity = 0; return; } ind.style.opacity = 1; ind.style.width = on.offsetWidth + 'px'; ind.style.transform = `translateX(${on.offsetLeft - 4}px)`; };
  addEventListener('resize', slide);
  const io = new IntersectionObserver(es => {
    es.forEach(e => { if (e.isIntersecting) links.forEach(a => a.classList.toggle('on', a.getAttribute('href') === '#' + e.target.id)); });
    slide();
  }, { rootMargin: '-45% 0px -50% 0px' });
  targets.forEach(t => io.observe(t));
}

function reveals() {
  const els = $$('.rv');
  const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('vis'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -8% 0px' });
  els.forEach(el => io.observe(el));
  const sweep = () => { const lim = innerHeight * 0.98; els.forEach(el => { if (!el.classList.contains('vis') && el.getBoundingClientRect().top < lim) el.classList.add('vis'); }); };
  addEventListener('scroll', sweep, { passive: true }); addEventListener('hashchange', () => setTimeout(sweep, 60)); setTimeout(sweep, 300);
}

function timeline() {
  const tr = $('#tlTrack'); if (!tr) return;
  let down = false, x0 = 0, s0 = 0, moved = false;
  tr.addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse') return; down = true; moved = false; x0 = e.clientX; s0 = tr.scrollLeft; tr.classList.add('drag'); });
  addEventListener('pointermove', e => { if (!down) return; const d = e.clientX - x0; if (Math.abs(d) > 3) moved = true; tr.scrollLeft = s0 - d; });
  addEventListener('pointerup', () => { if (!down) return; down = false; tr.classList.remove('drag'); });
  tr.addEventListener('click', e => { if (moved) e.preventDefault(); }, true);
}

// ---------------- 02 header bytes ----------------
const FIELDS = [
  ['version', 0, 4], ['prev', 4, 32], ['merkle', 36, 32], ['time', 68, 4], ['bits', 72, 4], ['nonce', 76, 4],
];
let hdrBytes = null, hdrInfo = null;
function renderHeader(tip) {
  const grid = $('#hdrGrid');
  if (!tip || !tip.header || tip.header.length !== 160) { $('#hdrSay').innerHTML = '<p class="muted">The newest header could not be read right now. The explorer may be busy; it retries every minute.</p>'; return; }
  hdrBytes = unhex(tip.header); hdrInfo = parseHeader(hdrBytes);
  grid.innerHTML = '';
  FIELDS.forEach(([f, o, n]) => { for (let i = o; i < o + n; i++) { const s = document.createElement('span'); s.className = 'f-' + f; s.dataset.f = f; s.style.setProperty('--k', i); s.textContent = hdrBytes[i].toString(16).padStart(2, '0'); grid.appendChild(s); } });
  grid.classList.remove('scan');
  const io = new IntersectionObserver(es => { if (es[0].isIntersecting) { $$('span', grid).forEach((s, i) => setTimeout(() => s.classList.add('in'), i * 14)); setTimeout(() => grid.classList.add('scan'), 80 * 14 + 400); io.disconnect(); } }, { threshold: 0.2 });
  io.observe(grid);
  showField('bits', false);
  renderHash();
  if (S.mine) S.mine.setHeader(hdrBytes, { ...hdrInfo, height: tip.height });
}
function showField(f, dim = true) {
  if (!hdrInfo) return;
  $$('#hdrLegend button').forEach(b => b.classList.toggle('on', b.dataset.f === f));
  $$('#hdrGrid span').forEach(s => s.classList.toggle('dim', dim && s.dataset.f !== f));
  const h = hdrInfo, b = hdrBytes;
  const raw = (o, n) => hex(b.subarray(o, o + n)).replace(/(..)/g, '$1 ').trim();
  const roll = ((h.version >>> 13) & 0xffff) !== 0;
  const T = {
    version: ['Version', `Four bytes, stored little-endian. Miners use the high bits to signal support for soft forks (BIP9), and bits 13 to 28 are free to roll while hashing (BIP320), which is why this number often looks random.${roll ? ' This miner rolled them.' : ''}`, `0x${h.version.toString(16).padStart(8, '0')} · bytes ${raw(0, 4)}`],
    prev: ['Previous block', 'The hash of the block before, stored byte-reversed. This field is the chain: rewrite an old block and every header after it stops pointing at it.', h.prev],
    merkle: ['Merkle root', 'A 32-byte fingerprint of every transaction in the block: transaction IDs hashed in pairs, level by level, until one hash is left. The verifier below rebuilds it from the raw block.', h.merkle],
    time: ['Time', 'Seconds since 1970, as the miner wrote it. It must be later than the median of the previous 11 blocks and no more than two hours ahead of the network.', `${new Date(h.time * 1000).toISOString().replace('T', ' ').slice(0, 19)} UTC · ${h.time}`],
    bits: ['Bits', 'The target in compact form: one byte of exponent, three of mantissa. Target = mantissa × 256^(exponent − 3). The block hash must be at or below it, and the target resets every 2,016 blocks to keep blocks near ten minutes apart.', `0x${h.bits.toString(16)} → target ${powCheck(h.hash, h.bits).target}`],
    nonce: ['Nonce', 'The number the miner kept changing to find a low enough hash. Four bytes give only about 4.3 billion tries per header, so miners also change the coinbase, the time and the version bits to get fresh ones.', `${nf(h.nonce)} · bytes ${raw(76, 4)}`],
  }[f];
  $('#hdrSay').innerHTML = `<h4>${T[0]}</h4><p>${T[1]}</p><code>${esc(T[2])}</code>`;
}
function renderHash() {
  if (!hdrBytes) return;
  const one = sha256(hdrBytes), two = sha256(one), hash = rhex(two);
  const pow = powCheck(hash, hdrInfo.bits);
  const hz = hash.replace(/^(0+)/, '<span class="z">$1</span>');
  const box = $('#hashBox');
  const fill = () => {
    $('#hsIn').textContent = hex(hdrBytes);
    $('#hs1').textContent = hex(one);
    $('#hs2').innerHTML = hz;
    $('#hfZeros').textContent = pow.zeros + ' bits';
    $('#hfTarget').textContent = pow.target;
    $('#hfWork').innerHTML = '≈ ' + sci(pow.difficulty * 4294967296);
    $('#hfOk').textContent = pow.ok && hash === hdrInfo.hash ? 'Hash ≤ target ✓' : 'Mismatch ✗';
  };
  const io = new IntersectionObserver(es => {
    if (!es[0].isIntersecting) return; io.disconnect();
    // type the digests in, then settle
    const tgt = [[$('#hsIn'), hex(hdrBytes)], [$('#hs1'), hex(one)], [$('#hs2'), hash]];
    let k = 0; const t0 = performance.now();
    (function tick(now) {
      const p = Math.min(1, (now - t0) / 1400);
      tgt.forEach(([el, s], i) => { const q = Math.max(0, Math.min(1, p * 1.6 - i * 0.3)); el.textContent = s.slice(0, Math.round(s.length * q)); });
      if (p < 1) requestAnimationFrame(tick); else fill();
      k++;
    })(t0);
  }, { threshold: 0.3 });
  io.observe(box);
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) fill();
}
function renderStats(B) {
  const t = B.tip;
  roll($('#tsHeight'), t.height, v => nf(v));
  $('#tsAgo').textContent = ago(t.time);
  roll($('#tsTxs'), t.txs, v => nf(v));
  $('#tsSize').textContent = mb(t.size);
  $('#tsWeight').textContent = t.weight ? (t.weight / 40000).toFixed(1) + '%' : '—';
  $('#tsFees').textContent = t.fees != null ? (t.fees / 1e8).toFixed(3) + ' BTC' : '—';
  $('#tsPool').textContent = t.pool || '—';
  const d = B.difficulty;
  $('#tsRetarget').textContent = d ? `${nf(d.remainingBlocks)} blocks · ${d.difficultyChange >= 0 ? '+' : ''}${d.difficultyChange.toFixed(1)}%` : '—';
  const live = $('#liveTip');
  $('#liveTipText').textContent = `Bitcoin block ${nf(t.height)} · found ${ago(t.time)}`;
  live.classList.remove('hide');
}

// ---------------- 03 seam + 04 piece ----------------
let tipPieces = null;
function seamText(B) {
  const t = B.tip; tipPieces = F.chunkCount(t.size);
  $('#ssSize').parentElement.innerHTML = `<b id="ssSize">${mb(t.size)}.</b> The newest Bitcoin block, every transaction and every signature in it.`;
  $('#ssPieces').textContent = `${nf(tipPieces)} transactions.`;
  $('#scOf').textContent = 'of ' + nf(tipPieces) + ' · block ' + nf(t.height);
  const le = (v, n) => Array.from({ length: n }, (_, i) => ((v >>> (8 * i)) & 0xff).toString(16).padStart(2, '0').toUpperCase()).join(' ');
  $('#lbH').textContent = le(t.height, 4);
  $('#lbT').textContent = le(tipPieces, 2);
  $('#lbP').textContent = t.hash.slice(0, 16).toUpperCase().replace(/(..)/g, '$1 ').trim();
}
const PARTS = [
  ['sig', 65, '#BE96FF', 'Signature', 'One Ed25519 signature from the poster wallet, plus a count byte. It is what makes the piece the poster\'s, and what the 5,000-lamport fee is charged for.'],
  ['hdr', 3, 'rgba(255,255,255,.5)', 'Message header', 'Three bytes saying how many signers and read-only accounts follow.'],
  ['keys', 161, '#3ED9D3', 'Five addresses', 'The poster wallet, this block\'s own address, the L2B tag, the Noop program and the compute budget program: 32 bytes each, plus a count.'],
  ['bh', 32, '#9945FF', 'Recent blockhash', 'Proves the transaction is fresh. Solana drops a transaction whose blockhash is older than about 150 blocks.'],
  ['cb', 20, '#7C6A98', 'Compute budget', 'Two tiny instructions that set a compute limit and a priority fee. Only included when Solana is busy.'],
  ['env', 7, '#C8C8D0', 'Instruction envelope', 'How many instructions, which program to call, which two addresses to tag, and how long the data is.'],
  ['lab', 20, '#14F195', 'L2B label', '“L2B”, a version byte, the block height, the piece number, the piece count and the first 8 bytes of the block hash.'],
  ['btc', 900, '#F7931A', 'Bitcoin bytes', 'The next 900 bytes of the raw Bitcoin block, exactly as Bitcoin nodes store it.'],
  ['spare', 24, 'rgba(255,255,255,.06)', 'Spare', 'Room left under Solana\'s 1,232-byte limit. The last piece of a block is usually shorter.'],
];
function anatomy() {
  const bar = $('#anatBar');
  const darkText = new Set(['sig', 'hdr', 'keys', 'env', 'lab', 'btc']);
  bar.innerHTML = PARTS.map(([k, n, c, t]) => `<div data-k="${k}" style="flex-grow:${n};background:${c};color:${darkText.has(k) ? '#120D1C' : '#fff'}"><b>${n}</b><span>${t}</span></div>`).join('');
  const show = k => { const p = PARTS.find(x => x[0] === k); $$('#anatBar div').forEach(d => d.classList.toggle('on', d.dataset.k === k)); $('#anatSay').innerHTML = `<h4>${p[3]} · ${p[1]} bytes</h4><p>${p[4]}</p>`; };
  $$('#anatBar div').forEach(d => { d.addEventListener('mouseenter', () => show(d.dataset.k)); d.addEventListener('click', () => show(d.dataset.k)); });
  show('btc');
}
function addresses() {
  const h = S.btc && S.btc.tip ? S.btc.tip.height : null;
  const rows = [
    ['L2B tag', 'Every piece the poster writes', F.TAG_ALL()],
    ['Seal tag', 'One seal per finished block', F.TAG_SEAL()],
    h != null ? [`Block ${nf(h)}`, 'This block\'s own address', F.blockAddress(h)] : null,
    ['Noop program', 'Takes the bytes, does nothing else', F.NOOP],
    ['Memo program', 'Carries the readable seal', F.MEMO],
    S.cfg && S.cfg.keeper ? ['Poster wallet', 'Signs and pays for every piece', S.cfg.keeper] : null,
  ].filter(Boolean);
  $('#addrList').innerHTML = rows.map(([n, d, a]) => `<div class="addr"><b>${n}<span>${d}</span></b><code title="${a}">${a}</code><div><button type="button" class="chip" data-copy="${a}">Copy</button><a class="chip" href="https://solscan.io/account/${a}" target="_blank" rel="noopener">Solscan ↗</a></div></div>`).join('');
  $$('#addrList [data-copy]').forEach(b => b.addEventListener('click', () => copy(b.dataset.copy, b)));
}

// ---------------- 05 cost ----------------
function cost() {
  const B = S.btc; if (!B || !B.blocks || !B.blocks.length) return;
  const per = lamportsPerTx(S.prio), price = B.prices && B.prices.sol;
  const blocks = B.blocks.slice(0, 15).reverse();
  const max = Math.max(...blocks.map(b => b.size));
  const bars = $('#costBars');
  bars.innerHTML = blocks.map((b, i) => { const c = F.chunkCount(b.size) + 1; const s = c * per / 1e9; return `<button type="button" class="cb" style="--d:${i * 40}ms" data-h="${(b.size / max * 100).toFixed(1)}" data-c="${s.toFixed(4)}" data-height="${b.height}" title="Block ${b.height}: ${mb(b.size)}, ${nf(c)} transactions, ${s.toFixed(5)} SOL. Click to verify it."><i>${b.height}</i></button>`; }).join('');
  $$('.cb', bars).forEach(el => el.addEventListener('click', () => verifyHeight(el.dataset.height)));
  requestAnimationFrame(() => $$('.cb', bars).forEach(el => el.style.setProperty('--h', el.dataset.h + '%')));
  const avg = blocks.reduce((a, b) => a + b.size, 0) / blocks.length;
  const perBlock = (F.chunkCount(avg) + 1) * per / 1e9;
  roll($('#cbBlock'), perBlock, sol); $('#cbBlockUsd').textContent = price ? usd(perBlock * price) + ` · ${mb(avg)}, ${nf(F.chunkCount(avg) + 1)} transactions` : `${mb(avg)}, ${nf(F.chunkCount(avg) + 1)} transactions`;
  roll($('#cbDay'), perBlock * 144, sol); $('#cbDayUsd').textContent = price ? usd(perBlock * 144 * price) : 'SOL price unavailable';
  roll($('#cbYear'), perBlock * 144 * 365, sol); $('#cbYearUsd').textContent = price ? usd(perBlock * 144 * 365 * price) : '';
  $('#tkDay').textContent = sol(perBlock * 144) + (price ? ' · ' + usd(perBlock * 144 * price) : '');
}

// ---------------- 07 verify ----------------
function verifyHeight(h) {
  S.src = 'btc';
  $$('.seg button').forEach(x => { const on = x.dataset.src === 'btc'; x.classList.toggle('on', on); x.setAttribute('aria-checked', String(on)); });
  $('#vfIn').value = h;
  goTo($('#verify'));
  setTimeout(() => $('#vfForm').requestSubmit(), S.lenis ? 900 : 500);
}
const STEPS = ['get', 'parse', 'txids', 'merkle', 'witness', 'pow'];
const FAMOUS = {
  0: 'The genesis block, mined on 3 January 2009. Its coinbase carries a Times headline about a second bank bailout.',
  170: 'The first bitcoin sent from one person to another: Satoshi to Hal Finney, 12 January 2009.',
  57043: 'The pizza block: 10,000 BTC for two pizzas, 22 May 2010.',
  481824: 'The block where SegWit activated, 24 August 2017.',
  709632: 'The block where Taproot activated, 14 November 2021.',
  840000: 'The fourth halving, 20 April 2024: the subsidy dropped to 3.125 BTC.',
};
function setStep(k, state, note) {
  const li = $(`#vfSteps li[data-s="${k}"]`); if (!li) return;
  li.className = state || ''; if (note != null) $('em', li).textContent = note;
}
let tree = null;
function treeCanvas() {
  const cv = $('#vfTree'), ctx = cv.getContext('2d');
  let W = 0, H = 0, levels = [], shown = 0, raf = 0;
  const size = () => { const d = Math.min(devicePixelRatio || 1, 2); W = cv.clientWidth; H = cv.clientHeight; cv.width = W * d; cv.height = H * d; ctx.setTransform(d, 0, 0, d, 0, 0); draw(); };
  function draw() {
    ctx.clearRect(0, 0, W, H);
    if (!levels.length) return;
    const n = levels.length, rowH = (H - 60) / Math.max(1, n - 1);
    const vis = l => Math.min(levels[l], 96);
    const pos = (l, i) => { const v = vis(l), w = Math.min(W - 70, v * 9), x0 = (W - w) / 2 + 20; return [v === 1 ? W / 2 + 10 : x0 + i * (w / (v - 1)), H - 36 - l * rowH]; };
    for (let l = 0; l < n && l <= shown; l++) {
      const v = vis(l), top = l === n - 1;
      if (l < shown && l + 1 < n) {
        ctx.strokeStyle = 'rgba(255,255,255,.09)'; ctx.lineWidth = 1; ctx.beginPath();
        const up = vis(l + 1);
        for (let i = 0; i < v; i++) { const [x, y] = pos(l, i), [x2, y2] = pos(l + 1, Math.min(up - 1, Math.floor(i * up / v))); ctx.moveTo(x, y); ctx.lineTo(x2, y2); }
        ctx.stroke();
      }
      const sz = top ? 12 : Math.max(2.5, Math.min(7, 300 / v));
      ctx.fillStyle = top ? '#14F195' : l === 0 ? 'rgba(247,147,26,.95)' : (l % 2 ? 'rgba(153,69,255,.9)' : 'rgba(62,217,211,.9)');
      for (let i = 0; i < v; i++) { const [x, y] = pos(l, i); ctx.fillRect(x - sz / 2, y - sz / 2, sz, sz); }
      ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.font = '500 11px M, monospace'; ctx.textBaseline = 'middle';
      ctx.fillText(top ? 'root' : nf(levels[l]), 10, pos(l, 0)[1]);
    }
  }
  addEventListener('resize', size); size();
  return {
    set(count) { levels = []; let c = count; levels.push(c); while (c > 1) { c = Math.ceil(c / 2); levels.push(c); } shown = -1; draw(); },
    grow() { return new Promise(res => { const t0 = performance.now(); const n = levels.length; (function tick(now) { shown = Math.min(n - 1, Math.floor((now - t0) / 90)); draw(); if (shown < n - 1) raf = requestAnimationFrame(tick); else res(); })(t0); }); },
    clear() { levels = []; draw(); },
  };
}
async function download(hash, onBytes) {
  const tryUrl = async url => {
    const r = await fetch(url); if (!r.ok) throw new Error('HTTP ' + r.status);
    const len = Number(r.headers.get('content-length')) || 0;
    if (!r.body || !r.body.getReader) { const b = new Uint8Array(await r.arrayBuffer()); onBytes(b.length, b.length); return b; }
    const rd = r.body.getReader(), parts = []; let got = 0;
    for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); got += value.length; onBytes(got, len); }
    const out = new Uint8Array(got); let p = 0; for (const v of parts) { out.set(v, p); p += v.length; } return out;
  };
  try { return await tryUrl('https://mempool.space/api/block/' + hash + '/raw'); }
  catch (e) { return await tryUrl('/api/l2b?a=raw&hash=' + hash); }
}
async function fromSolana(height, onBytes) {
  const seal = S.ledger && S.ledger.blocks.find(b => b.height === height);
  if (!seal) throw new Error('Block ' + height + ' has not been written to Solana yet.');
  const got = []; let page = 0, pages = 1;
  while (page < pages) {
    const j = await api('chunks', '&h=' + height + '&page=' + page);
    pages = j.pages || 0;
    for (const c of j.chunks) { const bin = atob(c.d), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); got.push({ index: c.i, total: j.total, payload: u }); }
    onBytes(got.length, seal.chunks, true);
    page++;
  }
  const joined = F.joinChunks(got);
  if (!joined.ok) throw new Error(`${joined.missing.length} of ${joined.total} pieces are missing on Solana.`);
  if (hex(sha256(joined.raw)) !== seal.sha256) throw new Error('The rebuilt bytes do not match the seal.');
  return { bytes: joined.raw, seal };
}
function verify() {
  tree = treeCanvas();
  const form = $('#vfForm'), out = $('#vfOut'), go = $('#vfGo');
  $$('.seg button').forEach(b => b.addEventListener('click', () => {
    if (b.getAttribute('aria-disabled') === 'true') { say('Nothing has been written to Solana yet, so blocks come from a Bitcoin explorer for now.'); return; }
    S.src = b.dataset.src;
    $$('.seg button').forEach(x => { x.classList.toggle('on', x === b); x.setAttribute('aria-checked', String(x === b)); });
  }));
  $$('#vfFamous [data-h]').forEach(b => b.addEventListener('click', () => { if (go.disabled) return; $('#vfIn').value = b.dataset.h; form.requestSubmit(); }));
  form.addEventListener('submit', async e => {
    e.preventDefault();
    if (go.disabled) return;
    go.disabled = true; out.classList.add('hide'); out.classList.remove('badv');
    STEPS.forEach(k => setStep(k, '', ''));
    tree.clear(); $('#vfCap').textContent = 'The merkle tree draws itself here.';
    const t0 = performance.now();
    try {
      const q = $('#vfIn').value.trim();
      let hash, height;
      setStep('get', 'run', 'finding the block');
      if (!q) { if (!S.btc || !S.btc.tip) throw new Error('The newest block is not known yet; type a height or a hash.'); hash = S.btc.tip.hash; height = S.btc.tip.height; }
      else if (/^[0-9a-fA-F]{64}$/.test(q)) { hash = q.toLowerCase(); const b = await api('block', '&h=' + hash).catch(() => null); height = b ? b.height : null; }
      else if (/^\d{1,7}$/.test(q)) { const b = await api('block', '&h=' + q); hash = b.hash; height = b.height; }
      else throw new Error('Type a block height (like 840000) or a 64-character block hash.');
      let bytes, seal = null;
      if (S.src === 'sol') {
        const r = await fromSolana(height, (n, of) => setStep('get', 'run', `${nf(n)} / ${nf(of)} pieces from Solana`));
        bytes = r.bytes; seal = r.seal;
      } else {
        bytes = await download(hash, (n, len) => setStep('get', 'run', len ? `${(n / 1e6).toFixed(2)} / ${(len / 1e6).toFixed(2)} MB` : `${(n / 1e6).toFixed(2)} MB`));
      }
      setStep('get', 'ok', `${mb(bytes.length)}${seal ? ' · ' + nf(seal.chunks) + ' pieces' : ''}`);
      const res = await new Promise((resolve, reject) => {
        const w = new Worker(new URL('./verify-worker.js', import.meta.url), { type: 'module' });
        w.onmessage = m => {
          const d = m.data;
          if (d.type === 'progress') {
            if (d.stage === 'parse') { setStep('parse', 'ok', nf(d.total) + ' transactions'); setStep('txids', 'run', ''); tree.set(d.total); }
            if (d.stage === 'txids') setStep('txids', d.done === d.total ? 'ok' : 'run', `${nf(d.done)} / ${nf(d.total)}`);
          } else if (d.type === 'done') { w.terminate(); resolve(d.res); }
          else { w.terminate(); reject(new Error(d.message)); }
        };
        w.onerror = ev => { w.terminate(); reject(new Error(ev.message || 'The verifier could not start.')); };
        const copyBuf = bytes.slice().buffer;
        w.postMessage({ bytes: copyBuf }, [copyBuf]);
      });
      setStep('merkle', 'run', '');
      await tree.grow();
      setStep('merkle', res.merkle.ok ? 'ok' : 'bad', `${res.merkle.depth} levels · ${res.merkle.ok ? 'matches the header' : 'does not match'}`);
      $('#vfCap').textContent = `${nf(res.ntx)} transaction IDs, hashed in pairs, ${res.merkle.depth} times, into one root.`;
      setStep('witness', res.witness.present ? (res.witness.ok ? 'ok' : 'bad') : 'skip', res.witness.present ? (res.witness.ok ? 'commitment matches' : 'commitment mismatch') : 'no SegWit in this block');
      setStep('pow', res.pow.ok ? 'ok' : 'bad', `${res.pow.zeros} zero bits · ${res.pow.ok ? 'under the target' : 'above the target'}`);
      const hashOk = res.hash === hash;
      const good = hashOk && res.merkle.ok && res.pow.ok && res.witness.ok !== false;
      out.classList.toggle('badv', !good);
      const fact = height != null && FAMOUS[height] ? `<p class="sub small"><b>${FAMOUS[height]}</b></p>` : '';
      out.innerHTML = `<h3>${good ? `Block ${height != null ? nf(height) : ''} checks out.` : 'This block does not check out.'}</h3>${fact}
        <p class="sub small">${good ? `Every byte ${S.src === 'sol' ? 'read back from Solana' : 'downloaded from a Bitcoin explorer'} hashes to the header, and the header carries real proof of work. Done in ${nf(performance.now() - t0)} ms, ${nf(res.ms)} ms of it hashing.` : (hashOk ? 'One of the checks failed; see the red step above.' : 'The bytes hash to a different block than the one asked for.')}</p>
        <div class="kv">
          <div><span>Block hash</span><b>${res.hash}</b></div>
          <div><span>Merkle root, rebuilt</span><b>${res.merkle.computed}</b></div>
          <div><span>Merkle root, in the header</span><b>${res.merkle.header}</b></div>
          <div><span>Size and weight</span><b>${nf(res.size)} bytes · ${nf(res.weight)} WU (${(res.weight / 40000).toFixed(1)}% of the limit)</b></div>
          <div><span>Transactions</span><b>${nf(res.ntx)} · ${nf(res.segwitTx)} SegWit</b></div>
          <div><span>Difficulty</span><b>${nf(res.pow.difficulty, 0)}</b></div>
          ${seal ? `<div><span>Seal on Solana</span><b><a href="https://solscan.io/tx/${seal.sig}" target="_blank" rel="noopener">${short(seal.sig, 10, 10)} ↗</a></b></div>` : ''}
        </div>`;
      out.classList.remove('hide');
      say(good ? 'Block verified' : 'Block failed verification');
    } catch (err) {
      const run = STEPS.find(k => $(`#vfSteps li[data-s="${k}"]`).className === 'run') || 'get';
      setStep(run, 'bad', 'stopped');
      out.classList.add('badv'); out.classList.remove('hide');
      out.innerHTML = `<h3>Could not finish.</h3><p class="sub small">${esc(err.message || err)}</p>`;
    } finally { go.disabled = false; }
  });
}

// ---------------- 07 ledger ----------------
function ledger() {
  const c = S.cfg, st = S.status, L = S.ledger;
  const keeper = c && c.keeper;
  $('#poster').innerHTML = `
    <div><span>Poster wallet</span><b class="mono">${keeper ? `<a href="https://solscan.io/account/${keeper}" target="_blank" rel="noopener">${short(keeper, 8, 8)} ↗</a>` : 'Not set yet'}</b></div>
    <div><span>Balance</span><b>${st && st.balance != null ? sol(st.balance) : '—'}</b></div>
    <div><span>Blocks sealed</span><b>${L ? nf(L.blocks.length) : '—'}</b></div>
    <div><span>Behind Bitcoin</span><b>${st && st.backlog != null ? nf(st.backlog) + ' blocks' : '—'}</b></div>`;
  const list = $('#ledgerList');
  if (!L || !L.blocks.length) {
    list.innerHTML = `<div class="empty"><div class="stack"><i style="width:70px;background:#F7931A"></i><i style="width:110px;background:linear-gradient(90deg,#9945FF,#14F195)"></i><i style="width:86px;background:linear-gradient(90deg,#9945FF,#14F195);opacity:.6"></i></div>
      <h3>No Bitcoin block has been written into Solana yet.</h3>
      <p>${keeper ? 'The poster wallet is set. Its first seal appears here within minutes of its first run.' : 'The poster is built and waiting for its wallet. Once it is funded, the first sealed block lands here with every one of its pieces, and the verifier can rebuild it straight from Solana.'}</p></div>`;
    $('#tkBlocks').textContent = '0';
    return;
  }
  $('#srcSol').setAttribute('aria-disabled', 'false');
  $('#tkBlocks').textContent = nf(L.blocks.length);
  list.innerHTML = `<div class="lrow head"><span>Height</span><span>Block hash</span><span class="hide-s">Size</span><span class="hide-s">Pieces</span><span></span></div>` +
    L.blocks.slice(0, 30).map(b => `<div class="lrow"><span>${nf(b.height)}</span><code title="${b.hash}">${short(b.hash, 12, 8)}</code><span class="hide-s">${mb(b.bytes)}</span><span class="hide-s">${nf(b.chunks)}</span><span><button type="button" class="chip" data-rebuild="${b.height}">Rebuild ↻</button> <a class="chip" href="https://solscan.io/tx/${b.sig}" target="_blank" rel="noopener">Seal ↗</a></span></div>`).join('');
  $$('[data-rebuild]', list).forEach(btn => btn.addEventListener('click', () => {
    S.src = 'sol';
    $$('.seg button').forEach(x => { const on = x.dataset.src === 'sol'; x.classList.toggle('on', on); x.setAttribute('aria-checked', String(on)); });
    $('#vfIn').value = btn.dataset.rebuild;
    goTo($('#verify'));
    setTimeout(() => $('#vfForm').requestSubmit(), S.lenis ? 900 : 500);
  }));
}

// ---------------- 08 budget ----------------
function attacker(q, z) {                           // Bitcoin whitepaper, section 11
  const p = 1 - q, lambda = z * (q / p);
  let sum = 1;
  for (let k = 0; k <= z; k++) {
    let poisson = Math.exp(-lambda);
    for (let i = 1; i <= k; i++) poisson *= lambda / i;
    sum -= poisson * (1 - Math.pow(q / p, z - k));
  }
  return Math.max(0, sum);
}
let raceDrawn = false;
function budget() {
  if (!raceDrawn && $('#raceCv')) { raceDrawn = true; raceChart($('#raceCv'), attacker); }
  const qs = [0.1, 0.25, 0.3, 0.45], zs = [1, 2, 6, 12];
  const pct = x => x >= 0.995 ? '≈100%' : x >= 0.01 ? (x * 100).toFixed(1) + '%' : x >= 0.0001 ? (x * 100).toFixed(3) + '%' : '<0.01%';
  $('#raceT').innerHTML = `<tr><th>Attacker's share</th>${zs.map(z => `<th>${z} block${z > 1 ? 's' : ''} behind</th>`).join('')}</tr>` +
    qs.map(q => `<tr><td>${Math.round(q * 100)}%</td>${zs.map(z => { const v = attacker(q, z); return `<td class="${v < 0.01 ? 'lo' : v < 0.2 ? 'mid' : 'hi'}">${pct(v)}</td>`; }).join('')}</tr>`).join('');
  const B = S.btc; if (!B) return;
  if (B.hashrate && B.hashrate.current) roll($('#bdHash'), B.hashrate.current / 1e18, v => nf(v, 0) + ' EH/s');
  const diff = (B.hashrate && B.hashrate.difficulty) || (B.tip && B.tip.difficulty);
  if (diff) roll($('#bdDiff'), diff / 1e12, v => nf(v, 1) + ' T');
  const fees = B.blocks.filter(b => b.fees != null).map(b => b.fees);
  const avgFee = fees.length ? fees.reduce((a, b) => a + b, 0) / fees.length / 1e8 : 0;
  const reward = 3.125 + avgFee;
  roll($('#bdReward'), reward, v => v.toFixed(3) + ' BTC');
  if (B.prices && B.prices.btc) roll($('#bdUsd'), reward * B.prices.btc, usd);
}

// ---------------- 11 token ----------------
function token() {
  const c = S.cfg || {}, st = S.status;
  $('#tkBal').textContent = st && st.balance != null ? sol(st.balance) : '—';
  $('#tfBal').textContent = st && st.balance != null ? 'balance ' + sol(st.balance) : (c.keeper ? 'balance —' : 'wallet not set yet');
  const nb = S.ledger ? S.ledger.blocks.length : 0;
  $('#tfBlocks').textContent = nb ? nf(nb) + ' block' + (nb === 1 ? '' : 's') + ' sealed' : 'no blocks yet';
  $('#tkWallet').textContent = c.keeper ? c.keeper : 'no wallet yet';
  const ca = $('#caStrip'), end = $('#navEnd');
  end.innerHTML = '';
  if (c.ca) {
    const buy = c.pool === 'pump' || !c.pool ? `https://pump.fun/coin/${c.ca}` : `https://jup.ag/swap/SOL-${c.ca}`;
    ca.innerHTML = `<p><b>$L2B</b> &middot; the only official address. Anything else is not L2B.</p><code>${c.ca}</code><button class="chip" type="button" id="caCopy">Copy</button><a class="chip" href="${buy}" target="_blank" rel="noopener">Buy ↗</a><a class="chip" href="https://dexscreener.com/solana/${c.ca}" target="_blank" rel="noopener">Chart ↗</a>`;
    $('#caCopy').addEventListener('click', e => copy(c.ca, e.target));
    end.insertAdjacentHTML('beforeend', `<a href="${buy}" target="_blank" rel="noopener">Buy $L2B</a>`);
  } else {
    ca.innerHTML = `<p><b>The token is not live yet.</b> Its address will appear here and in the pinned post at the same moment. Anyone posting an address before then is not L2B.</p>`;
  }
  if (c.x) end.insertAdjacentHTML('afterbegin', `<a href="https://x.com/${encodeURIComponent(c.x.replace('@', ''))}" target="_blank" rel="noopener">X</a>`);
}

// ---------------- the flow: recent blocks marching into Solana ----------------
function flow() {
  const B = S.btc, el = $('#flowIn'); if (!B || !B.blocks || !el) return;
  const items = B.blocks.slice(0, 15).map(b => `<span><b>Bitcoin ${nf(b.height)}</b><i>${mb(b.size)}</i><em>&rarr;</em><b class="s">${nf(F.chunkCount(b.size))} pieces</b><i>${((F.chunkCount(b.size) + 1) * F.BASE_FEE / 1e9).toFixed(4)} SOL</i></span>`).join('');
  el.innerHTML = items + items;
  $('#flow').classList.remove('hide');
}

// ---------------- boot ----------------
async function load() {
  const [cfg, btc] = await Promise.allSettled([api('cfg'), api('btc')]);
  if (cfg.status === 'fulfilled') S.cfg = cfg.value;
  if (btc.status === 'fulfilled') S.btc = btc.value;
  addresses(); token();
  if (S.btc && S.btc.tip) { renderHeader(S.btc.tip); renderStats(S.btc); seamText(S.btc); cost(); flow(); }
  if (S.clocks) S.clocks.refresh();
  else $('#hdrSay').innerHTML = '<p class="muted">Bitcoin data is not reachable right now. The page retries every minute, and the verifier still works with a height or hash.</p>';
  budget(); addresses();
  const [st, led] = await Promise.allSettled([api('status'), api('ledger')]);
  if (st.status === 'fulfilled') S.status = st.value;
  if (led.status === 'fulfilled') S.ledger = led.value;
  ledger(); token();
}
async function smooth() { S.lenis = await smoothScroll(-70); }
function boot() {
  $$('.hero-h .w').forEach((w, i) => w.style.setProperty('--i', i));
  try { S.bg = startBg($('#bg')); } catch (e) { S.bg = null; }
  smooth();
  world(); reveals(); timeline(); anatomy(); budget(); verify();
  fx();
  S.mine = startMine($('#mine'), { network: () => S.btc && S.btc.hashrate ? S.btc.hashrate.current : null, say });
  S.clocks = startClocks($('#clocks'), { api, btc: () => S.btc, cfg: () => S.cfg });
  feeFlow($('#tflow'));
  $$('#hdrLegend button').forEach(b => { b.addEventListener('mouseenter', () => showField(b.dataset.f)); b.addEventListener('click', () => showField(b.dataset.f)); });
  $('#hdrLegend').addEventListener('mouseleave', () => { const on = $('#hdrLegend button.on'); if (on) showField(on.dataset.f, false); });
  $('#hdrGrid').addEventListener('mouseover', e => { const f = e.target.dataset && e.target.dataset.f; if (f) showField(f); });
  $('#hdrGrid').addEventListener('mouseleave', () => { const on = $('#hdrLegend button.on'); if (on) showField(on.dataset.f, false); });
  $('#prio').addEventListener('input', e => { S.prio = Number(e.target.value); $('#prioOut').textContent = nf(S.prio); cost(); });
  startSeam($('#seam'), $('#seamCv'), $$('#seamSteps li'), p => { const n = tipPieces || 1780; $('#scN').textContent = nf(Math.round(p * n)); });
  startHero($('#heroGl')).catch(() => { /* no WebGL: the headline stands on its own */ });
  load();
  setInterval(async () => {
    try {
      S.btc = await api('btc');
      if (S.btc.tip && (!hdrInfo || S.btc.tip.hash !== hdrInfo.hash)) {
        const fresh = !!hdrInfo;
        renderHeader(S.btc.tip); seamText(S.btc); addresses(); flow();
        if (fresh) { const l = $('#liveTip'); l.classList.remove('new'); void l.offsetWidth; l.classList.add('new'); say('New Bitcoin block ' + S.btc.tip.height); }
      }
      renderStats(S.btc); cost(); budget();
      if (S.clocks) S.clocks.refresh();
    } catch (e) { /* keep the last good numbers */ }
  }, 60000);
  setInterval(() => { if (S.btc && S.btc.tip) { $('#tsAgo').textContent = ago(S.btc.tip.time); $('#liveTipText').textContent = `Bitcoin block ${nf(S.btc.tip.height)} · found ${ago(S.btc.tip.time)}`; } }, 15000);
}
boot();
