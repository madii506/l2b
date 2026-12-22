// quick look at the motion: hero mid-assembly and settled, then chosen sections, plus console errors
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const base = process.env.BASE || 'http://localhost:8992';
const W = Number(process.env.W || 1440), H = Number(process.env.H || 900), tag = process.env.TAG || 'v2';
const ids = (process.env.IDS || 'block,mine,clocks,budget,token').split(',').filter(Boolean);
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
const errs = [];
p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
p.on('pageerror', e => errs.push('PAGEERROR ' + e.message));
await p.goto(base + '/', { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(Number(process.env.T1 || 1100));
await p.screenshot({ path: `/home/claude/l2b/shots/${tag}-hero-a.jpg`, quality: 80 });
await p.waitForTimeout(2600);
await p.mouse.move(W * 0.68, H * 0.5);
await p.waitForTimeout(700);
await p.screenshot({ path: `/home/claude/l2b/shots/${tag}-hero-b.jpg`, quality: 80 });
for (const id of ids) {
  await p.evaluate(i => { const el = document.getElementById(i); window.scrollTo(0, el.getBoundingClientRect().top + scrollY - 70); }, id);
  await p.waitForTimeout(Number(process.env.WAIT || 2400));
  await p.screenshot({ path: `/home/claude/l2b/shots/${tag}-${id}.jpg`, quality: 78 });
}
console.log(JSON.stringify(errs.filter(e => !/mempool\.space|favicon|ERR_TUNNEL|ERR_PROXY|net::ERR/.test(e)), null, 1));
await b.close();
