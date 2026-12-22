// L2B docs: table of contents, live address calculator, live API tries.
import { blockAddress } from './l2bfmt.js';
import { startBg } from './bg.js';
import { smoothScroll } from './smooth.js';
try { const bg = startBg(document.getElementById('bg')); if (bg) bg.depth(2, 2); } catch (e) { /* no WebGL: the page is still the page */ }
smoothScroll(-84);
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const say = t => { const el = $('#say'); if (el) el.textContent = t; };
const secs = $$('.dz-main section[id]');
$('#toc').innerHTML = secs.map(s => `<a href="#${s.id}">${s.querySelector('h2').textContent}</a>`).join('');
const links = [...$$('.dz-left a'), ...$$('#toc a')];
const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) links.forEach(a => a.classList.toggle('on', a.getAttribute('href') === '#' + e.target.id)); }), { rootMargin: '-30% 0px -60% 0px' });
secs.forEach(s => io.observe(s));
$('#copyLink').addEventListener('click', async e => { try { await navigator.clipboard.writeText(location.href); e.target.textContent = 'Copied'; setTimeout(() => (e.target.textContent = 'Copy link'), 1400); } catch (x) { say('Copy failed'); } });
$('#addrH').addEventListener('input', e => {
  const v = e.target.value.trim();
  $('#addrOut').textContent = /^\d{1,7}$/.test(v) ? blockAddress(Number(v)) : '—';
});
$$('.api-r button').forEach(b => b.addEventListener('click', async () => {
  const q = b.closest('.api-r').dataset.q, out = $('#apiOut');
  out.classList.remove('hide'); out.textContent = 'GET /api/l2b?' + q + ' …';
  const t0 = performance.now();
  try {
    const r = await fetch('/api/l2b?' + q, { cache: 'no-store' });
    const j = await r.json();
    out.textContent = `GET /api/l2b?${q} · ${r.status} · ${Math.round(performance.now() - t0)} ms\n\n` + JSON.stringify(j, null, 2).slice(0, 6000);
  } catch (e) { out.textContent = 'GET /api/l2b?' + q + ' failed: ' + e.message; }
}));
