// quick look: screenshots of each section + console errors
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const base = process.env.BASE || 'http://localhost:8992';
const W = Number(process.env.W || 1440), H = Number(process.env.H || 900);
const tag = process.env.TAG || 'd';
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
const errs = [];
p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
p.on('pageerror', e => errs.push('PAGEERROR ' + e.message));
await p.goto(base + '/', { waitUntil: 'networkidle' });
await p.waitForTimeout(2600);
await p.screenshot({ path: `/home/claude/l2b/shots/${tag}-00-hero.jpg`, quality: 80 });
const ids = (process.env.IDS || 'sentence,block,piece,cost,verify,ledger,budget,trust,road,token,faq,close').split(',');
for (const id of ids) {
  await p.evaluate(i => { const el = document.getElementById(i); window.scrollTo(0, el.getBoundingClientRect().top + scrollY - 10); }, id);
  await p.waitForTimeout(1300);
  await p.screenshot({ path: `/home/claude/l2b/shots/${tag}-${id}.jpg`, quality: 78 });
}
// seam mid-way
await p.evaluate(() => { const s = document.getElementById('seam'); window.scrollTo(0, s.offsetTop + (s.offsetHeight - innerHeight) * 0.55); });
await p.waitForTimeout(1500);
await p.screenshot({ path: `/home/claude/l2b/shots/${tag}-seam.jpg`, quality: 78 });
console.log(JSON.stringify(errs.filter(e => !/mempool\.space|favicon|ERR_TUNNEL|ERR_PROXY|net::ERR/.test(e)), null, 1));
console.log('all errors', errs.length);
await b.close();
