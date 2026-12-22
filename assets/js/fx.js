// L2B motion layer: headings that rise word by word, eyebrows that decode, magnetic buttons, cards that tilt
// toward the cursor, a trailing cursor ring, a scroll progress line, ghost section numbers and FAQ answers that
// slide open. Everything here is decoration; the page works without it.
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const fine = matchMedia('(pointer: fine)').matches;
const once = (els, cls, opts = {}) => {
  const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add(cls); if (opts.run) opts.run(e.target); io.unobserve(e.target); } }), { threshold: opts.threshold ?? 0.25, rootMargin: opts.margin || '0px 0px -6% 0px' });
  els.forEach(el => io.observe(el));
  // anchor jumps and fast scrolls can skip the observer: sweep what is already above the fold
  const sweep = () => els.forEach(el => { if (!el.classList.contains(cls) && el.getBoundingClientRect().top < innerHeight * 0.96) { el.classList.add(cls); if (opts.run) opts.run(el); io.unobserve(el); } });
  addEventListener('scroll', sweep, { passive: true }); setTimeout(sweep, 400);
};

// headings rise word by word; <em> keeps its italics
function split(el) {
  let i = 0;
  const walk = node => [...node.childNodes].forEach(n => {
    if (n.nodeType === 3) {
      const frag = document.createDocumentFragment();
      n.textContent.split(/([ \t\n\r]+)/).forEach(part => {
        if (!part) return;
        if (/^[ \t\n\r]+$/.test(part)) { frag.appendChild(document.createTextNode(' ')); return; }
        const o = document.createElement('span'); o.className = 'sw';
        const w = document.createElement('span'); w.className = 'swi'; w.style.setProperty('--i', i++); w.textContent = part;
        o.appendChild(w); frag.appendChild(o);
      });
      n.replaceWith(frag);
    } else if (n.nodeType === 1 && n.tagName !== 'BR') walk(n);
  });
  walk(el); el.classList.add('split');
}
function heads() {
  const els = $$('.h2, .close-h, .quote-q');
  els.forEach(split);
  if (still) { els.forEach(e => e.classList.add('split-in')); return; }
  once(els, 'split-in', { threshold: 0.2 });
}

// eyebrows decode from noise into their words
const GLYPHS = '01₿#%&$@ABCDEF<>/=+';
function decode(el) {
  const t = el._t; if (!t || still) return;
  const fin = t.dataset.text, n = fin.length, t0 = performance.now(), dur = 520 + n * 18;
  (function tick(now) {
    const k = Math.min(1, (now - t0) / dur);
    let s = '';
    for (let i = 0; i < n; i++) {
      const c = fin[i];
      if (c === ' ' || c === '—' || i < Math.floor(k * n * 1.05)) s += c;
      else s += GLYPHS[(Math.random() * GLYPHS.length) | 0];
    }
    t.textContent = s;
    if (k < 1) requestAnimationFrame(tick); else t.textContent = fin;
  })(t0);
}
function eyebrows() {
  const els = $$('.eyebrow');
  els.forEach(el => {
    const nodes = [...el.childNodes].filter(n => n.nodeType === 3 && n.textContent.trim());
    if (!nodes.length) return;
    const span = document.createElement('span'); span.className = 'eb-t';
    span.dataset.text = nodes.map(n => n.textContent).join('').trim();
    span.textContent = span.dataset.text;
    nodes.forEach(n => n.remove()); el.appendChild(document.createTextNode(' ')); el.appendChild(span); el._t = span;
  });
  once(els, 'eb-in', { threshold: 0.6, run: decode });
}

// big outlined section numbers drift behind each band
function ghosts() {
  const list = [];
  $$('.band').forEach(sec => {
    const eb = sec.querySelector('.eyebrow'); if (!eb) return;
    const m = ((eb.querySelector('.eb-t') || eb).dataset.text || eb.textContent).match(/\b(\d{2})\b/); if (!m) return;
    const g = document.createElement('span'); g.className = 'snum'; g.setAttribute('aria-hidden', 'true'); g.textContent = m[1];
    sec.prepend(g); list.push([sec, g]);
  });
  if (still || !list.length) return;
  let raf = 0;
  const run = () => {
    raf = 0;
    for (const [sec, g] of list) {
      const r = sec.getBoundingClientRect();
      if (r.bottom < -200 || r.top > innerHeight + 200) continue;
      const k = (r.top + r.height * 0.3 - innerHeight * 0.5) / innerHeight;
      g.style.transform = `translate3d(0, ${(k * -90).toFixed(1)}px, 0)`;
    }
  };
  addEventListener('scroll', () => { if (!raf) raf = requestAnimationFrame(run); }, { passive: true });
  run();
}

// buttons lean toward the cursor
function magnetic() {
  if (!fine || still) return;
  $$('.btn').forEach(b => {
    b.addEventListener('pointermove', e => {
      if (e.pointerType !== 'mouse') return;
      const r = b.getBoundingClientRect();
      const dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
      b.style.transform = `translate(${(dx * 0.16).toFixed(1)}px, ${(dy * 0.26 - 2).toFixed(1)}px)`;
    });
    b.addEventListener('pointerleave', () => { b.style.transform = ''; });
  });
}

// cards tilt toward the cursor, with a soft light where it points
function tilt() {
  if (!fine || still) return;
  $$('.card, .road-s, .tl-item, .big-num, .tok-nums > div, .tf-n, .clock').forEach(el => {
    el.classList.add('tilt');
    el.addEventListener('pointermove', e => {
      if (e.pointerType !== 'mouse') return;
      const r = el.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
      el.style.setProperty('--gx', (x * 100).toFixed(1) + '%'); el.style.setProperty('--gy', (y * 100).toFixed(1) + '%');
      const amp = r.width > 420 ? 0.45 : 1;
      el.style.transform = `perspective(900px) rotateX(${((0.5 - y) * 7 * amp).toFixed(2)}deg) rotateY(${((x - 0.5) * 9 * amp).toFixed(2)}deg) translateY(-3px)`;
    });
    el.addEventListener('pointerleave', () => { el.style.transform = ''; });
  });
}

// a ring that trails the cursor and opens over anything you can press
function cursor() {
  if (!fine || still) return;
  const ring = document.createElement('div'); ring.className = 'cur'; ring.setAttribute('aria-hidden', 'true');
  document.body.appendChild(ring);
  let x = -100, y = -100, tx = -100, ty = -100, raf = 0;
  const tick = () => { x += (tx - x) * 0.2; y += (ty - y) * 0.2; ring.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`; raf = Math.abs(tx - x) + Math.abs(ty - y) > 0.3 ? requestAnimationFrame(tick) : 0; };
  addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse') return;
    tx = e.clientX; ty = e.clientY; ring.classList.add('show');
    ring.classList.toggle('hot', !!(e.target.closest && e.target.closest('a, button, summary, input, label, .chip, [data-f], .anat-bar div, canvas.hot')));
    if (!raf) raf = requestAnimationFrame(tick);
  }, { passive: true });
  addEventListener('pointerdown', () => ring.classList.add('down'));
  addEventListener('pointerup', () => ring.classList.remove('down'));
  addEventListener('mouseout', e => { if (!e.relatedTarget) ring.classList.remove('show'); });
}

// a thin line along the top shows how far down you are
function progress() {
  const bar = document.createElement('div'); bar.className = 'prog'; bar.setAttribute('aria-hidden', 'true'); bar.innerHTML = '<i></i>';
  document.body.appendChild(bar);
  const i = bar.firstChild; let raf = 0;
  const run = () => { raf = 0; const p = scrollY / Math.max(1, document.documentElement.scrollHeight - innerHeight); i.style.transform = `scaleX(${Math.max(0, Math.min(1, p)).toFixed(4)})`; };
  addEventListener('scroll', () => { if (!raf) raf = requestAnimationFrame(run); }, { passive: true });
  addEventListener('resize', run); run();
}

// FAQ answers slide open and closed
function faq() {
  $$('.faq details').forEach(d => {
    const sum = d.querySelector('summary'), body = d.querySelector('p');
    if (!sum || !body || still) return;
    sum.addEventListener('click', e => {
      e.preventDefault();
      if (d._anim) return;
      const ease = 'cubic-bezier(.2,.72,.2,1)';
      body.style.overflow = 'hidden';
      if (!d.open) {
        d.open = true;
        const h = body.scrollHeight;
        d._anim = body.animate([{ height: '0px', opacity: 0, marginBottom: '0px', transform: 'translateY(-6px)' }, { height: h + 'px', opacity: 1, marginBottom: '24px', transform: 'none' }], { duration: 460, easing: ease });
        d._anim.onfinish = () => { d._anim = null; body.style.overflow = ''; };
      } else {
        d._anim = body.animate([{ height: body.offsetHeight + 'px', opacity: 1, marginBottom: '24px' }, { height: '0px', opacity: 0, marginBottom: '0px' }], { duration: 340, easing: ease });
        d._anim.onfinish = () => { d.open = false; d._anim = null; body.style.overflow = ''; };
      }
    });
  });
}

export function fx() {
  heads(); eyebrows(); ghosts(); magnetic(); tilt(); cursor(); progress(); faq();
  once($$('.band, .seam, .close'), 'lit', { threshold: 0.05 });
}
