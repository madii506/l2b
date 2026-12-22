// L2B QA: layout, honesty and the real verifier, at 1440 and 390.
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const A = process.env.BASE || 'http://localhost:8992', B = process.env.BASE_LEDGER || 'http://localhost:8993';
const res = []; const ok = (c, m) => { res.push([!!c, m]); if (!c) console.log('FAIL', m); };
const br = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const noise = e => /mempool\.space|net::ERR|favicon|Failed to load resource/.test(e);

async function page(base, w, h) {
  const p = await br.newPage({ viewport: { width: w, height: h } });
  p.errs = [];
  p.on('console', m => { if (m.type() === 'error' && !noise(m.text())) p.errs.push(m.text()); });
  p.on('pageerror', e => p.errs.push('PAGEERROR ' + e.message));
  await p.goto(base + '/', { waitUntil: 'networkidle' });
  await p.waitForTimeout(1500);
  return p;
}
async function overflow(p) {
  return p.evaluate(() => {
    const W = document.documentElement.clientWidth, bad = [];
    for (const el of document.querySelectorAll('body *')) {
      if (el.closest('.tl-track,.nav-links,canvas,.rail,.sr,svg,.hs code,.anat-bar,.flow,.cur,.prog')) continue;
      const r = el.getBoundingClientRect();
      if (r.width && (r.right > W + 1 || r.left < -1)) bad.push((el.className || el.tagName) + ' ' + Math.round(r.left) + '→' + Math.round(r.right));
    }
    return { W, docW: document.documentElement.scrollWidth, bad: bad.slice(0, 8) };
  });
}
async function verify(p, q, src = 'btc') {
  await p.evaluate(() => document.getElementById('verify').scrollIntoView());
  await p.waitForTimeout(400);
  if (src === 'sol') await p.click('.seg [data-src=sol]');
  await p.fill('#vfIn', q);
  await p.click('#vfGo');
  await p.waitForFunction(() => !document.getElementById('vfOut').classList.contains('hide'), null, { timeout: 30000 });
  return p.evaluate(() => ({ out: document.getElementById('vfOut').innerText, steps: [...document.querySelectorAll('#vfSteps li')].map(li => li.dataset.s + ':' + li.className + ':' + li.querySelector('em').textContent) }));
}

for (const [w, h] of [[1440, 900], [390, 844]]) {
  const tag = w > 500 ? 'desktop' : 'phone';
  const p = await page(A, w, h);
  ok(await p.title() === 'L2B', `${tag}: title is L2B`);
  const vals = await p.$$eval('input', els => els.filter(e => e.type !== 'range').map(e => e.value).filter(Boolean));
  ok(vals.length === 0, `${tag}: no pre-filled inputs (${vals.join(',')})`);
  const anchors = await p.$$eval('a[href^="#"]', as => as.map(a => a.getAttribute('href')).filter(h => h.length > 1 && !document.querySelector(h)));
  ok(anchors.length === 0, `${tag}: every # anchor resolves ${anchors.join(' ')}`);
  ok(await p.$$eval('#hdrGrid span', s => s.length) === 80, `${tag}: header grid has 80 bytes`);
  ok(await p.$$eval('.cost-bars .cb', s => s.length) === 15, `${tag}: 15 cost bars`);
  ok(await p.$$eval('#raceT tr', s => s.length) === 5, `${tag}: race table rows`);
  // the motion layer
  const mo = await p.evaluate(() => ({
    bg: (() => { const c = document.getElementById('bg'); return c.width > 0 && !!(c.getContext('webgl')); })(),
    split: document.querySelectorAll('.h2 .swi').length,
    eyebrows: [...document.querySelectorAll('.eyebrow')].map(e => (e.textContent.match(/\b(\d{2})\b/) || [])[1]).filter(Boolean),
    ghostBtn: getComputedStyle(document.querySelector('.btn.ghost')).position,
    snum: document.querySelectorAll('.snum').length,
    lenis: document.documentElement.classList.contains('lenis'),
    flowPaths: document.querySelectorAll('#tflow path.tf-p').length,
  }));
  ok(mo.bg, `${tag}: living background runs on WebGL`);
  ok(mo.split > 40, `${tag}: headings split into words (${mo.split})`);
  ok(mo.eyebrows.join(',') === Array.from({ length: 13 }, (_, i) => String(i + 1).padStart(2, '0')).join(','), `${tag}: section numbers run 01 to 13 (${mo.eyebrows.join(',')})`);
  ok(mo.ghostBtn !== 'absolute', `${tag}: ghost buttons are not hijacked by another class`);
  ok(mo.snum === 12, `${tag}: big section numbers on every band (${mo.snum})`);
  ok(mo.flowPaths === 4, `${tag}: fee flow drawn (${mo.flowPaths} paths)`);
  if (w > 500) ok(mo.lenis, `${tag}: smooth scrolling on with a fine pointer`);
  // the miner: starts by itself when seen, finds real hashes, and the winning nonce checks out
  await p.evaluate(() => document.getElementById('mine').scrollIntoView({ block: 'center' }));
  await p.waitForTimeout(3500);
  const mn = await p.evaluate(() => ({ count: document.getElementById('mnCount').textContent, rows: document.querySelectorAll('#mnFeed li').length, best: document.getElementById('mnBest').textContent }));
  const tried = Number(mn.count.replace(/,/g, ''));
  ok(tried > 50000 && mn.rows > 0, `${tag}: miner hashes in the browser (${mn.count} tried, best ${mn.best.slice(0, 14)})`);
  await p.click('#mineWin');
  const win = await p.$eval('#mnFeed li.win', el => el.innerText).catch(() => '');
  ok(/0000000000000000025aff8be8a55df8f89c/.test(win.replace(/\s/g, '')) && /target ✓/.test(win), `${tag}: the winning nonce reproduces the block hash (${win.replace(/\s+/g, ' ').slice(0, 70)})`);
  await p.click('#mineGo');
  // the two clocks
  await p.evaluate(() => document.getElementById('clocks').scrollIntoView());
  await p.waitForTimeout(2600);
  const ck = await p.evaluate(() => ({ slot: document.getElementById('ckSlot').textContent, gaps: document.querySelectorAll('#ckGaps .gp').length, pieces: document.getElementById('ksPieces').textContent, time: document.getElementById('ksTime').textContent, since: document.getElementById('ckBtcT').textContent, tps: document.getElementById('ckTps').textContent }));
  ok(/^\d{3},\d{3},\d{3}$/.test(ck.slot) && ck.tps !== '—', `${tag}: Solana slot counter runs (${ck.slot}, ${ck.tps} tx/s)`);
  ok(ck.gaps === 14 && /^\d+:\d\d$/.test(ck.since), `${tag}: Bitcoin clock and 14 real gaps (${ck.since})`);
  ok(ck.pieces === '1,112' && ck.time === '3 min 05 s', `${tag}: posting time computed (${ck.pieces} → ${ck.time})`);
  const addr = await p.$eval('#addrList', el => el.innerText);
  ok(addr.includes('EX3qSPHiN91RhVprnb2xfZJh4bvn3P1dHbDKMoHKBzVw') && addr.includes('A7zDF4xEStut4wCCzwWQCU8krRNStM3dkGu4h53cn41n'), `${tag}: tag addresses listed`);
  ok(addr.includes('5K8LFMRfav5iijTp4kyk7camsw8CFBa2SWjZX7zG4rr4'), `${tag}: block address computed in the browser`);
  // hash box after it scrolls in
  await p.evaluate(() => document.getElementById('hashBox').scrollIntoView({ block: 'center' }));
  await p.waitForTimeout(2200);
  const hs2 = await p.$eval('#hs2', el => el.textContent);
  ok(hs2 === '0000000000000000025aff8be8a55df8f89c77296db6198f272d6577325d4069', `${tag}: header hashed twice in the browser (${hs2.slice(0, 20)})`);
  ok((await p.$eval('#hfOk', el => el.textContent)).includes('✓'), `${tag}: proof of work checked`);
  // the seam scrubs
  await p.evaluate(() => { const s = document.getElementById('seam'); scrollTo(0, s.offsetTop + (s.offsetHeight - innerHeight) * 0.6); });
  await p.waitForTimeout(1200);
  const seam = await p.evaluate(() => ({ on: [...document.querySelectorAll('#seamSteps li')].findIndex(li => li.classList.contains('on')), n: document.getElementById('scN').textContent }));
  ok(seam.on >= 2 && seam.n !== '0', `${tag}: seam scrubs with scroll (step ${seam.on}, piece ${seam.n})`);
  // verifier: newest, by height, bad input
  let v = await verify(p, '');
  ok(/checks out/.test(v.out), `${tag}: newest block verifies (${v.out.slice(0, 60).replace(/\n/g, ' ')})`);
  ok(v.steps.filter(s => /:ok:/.test(s)).length >= 5, `${tag}: steps green ${v.steps.join(' | ')}`);
  if (w > 500) {
    v = await verify(p, '413567');
    ok(/checks out/.test(v.out) && /1,557/.test(v.out), `${tag}: block 413567 by height verifies`);
    v = await verify(p, 'abc');
    ok(/Type a block height/.test(v.out), `${tag}: bad input explains itself`);
    // nav links glide to their section and land under the nav
    await p.evaluate(() => scrollTo(0, 0)); await p.waitForTimeout(600);
    await p.click('.nav-links a[href="#ledger"]'); await p.waitForTimeout(2600);
    const top = await p.$eval('#ledger', el => Math.round(el.getBoundingClientRect().top));
    ok(top > 40 && top < 140, `${tag}: nav link glides to its section (top ${top}px)`);
    ok(await p.evaluate(() => location.hash) === '#ledger', `${tag}: the address bar follows the jump`);
    // a cost bar opens its block in the verifier
    await p.evaluate(() => document.getElementById('cost').scrollIntoView()); await p.waitForTimeout(900);
    await p.click('.cost-bars .cb[data-height="413567"]');
    await p.waitForFunction(() => document.getElementById('vfOut').classList.contains('hide'), null, { timeout: 10000 });
    await p.waitForFunction(() => !document.getElementById('vfOut').classList.contains('hide'), null, { timeout: 40000 });
    ok(/checks out/.test(await p.$eval('#vfOut', el => el.innerText)), `${tag}: a cost bar verifies its block`);
    const tok = await p.$eval('#caStrip', el => el.innerText);
    ok(/not live yet/.test(tok), `${tag}: anti-scam line before launch`);
  }
  // reveals finished at the bottom
  await p.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
  await p.waitForTimeout(1400);
  ok(await p.$$eval('.rv:not(.vis)', els => els.filter(e => e.getBoundingClientRect().bottom < 0).length) === 0, `${tag}: no reveal left hidden above the fold`);
  ok(await p.$$eval('.split:not(.split-in)', els => els.filter(e => e.getBoundingClientRect().bottom < 0).length) === 0, `${tag}: every heading above has risen`);
  const of = await overflow(p);
  ok(of.docW <= of.W && of.bad.length === 0, `${tag}: no horizontal overflow ${JSON.stringify(of)}`);
  const words = await p.$$eval('body', b => b[0].innerText);
  ok(!/\b(demo|preview|lorem|genuinely|honestly|straightforward)\b/i.test(words), `${tag}: no banned words`);
  ok(p.errs.length === 0, `${tag}: console clean ${JSON.stringify(p.errs.slice(0, 3))}`);
  await p.close();
}

// rebuilding a block from Solana (mock ledger made from the real format code)
{
  const p = await page(B, 1440, 900);
  ok(await p.$$eval('.lrow:not(.head)', r => r.length) === 1, 'ledger: one sealed block listed');
  await p.click('[data-rebuild="413567"]');
  await p.waitForFunction(() => !document.getElementById('vfOut').classList.contains('hide'), null, { timeout: 40000 });
  const out = await p.$eval('#vfOut', el => el.innerText);
  ok(/checks out/.test(out) && /read back from Solana/.test(out), 'ledger: block rebuilt from its pieces and verified');
  ok(p.errs.length === 0, 'ledger page console clean ' + JSON.stringify(p.errs.slice(0, 3)));
  await p.close();
}
// docs and 404
{
  const p = await br.newPage({ viewport: { width: 1440, height: 900 } });
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(A + '/docs', { waitUntil: 'networkidle' });
  ok(await p.title() === 'L2B · docs', 'docs: title');
  ok(await p.$$eval('#toc a', a => a.length) >= 15, 'docs: table of contents built');
  await p.fill('#addrH', '413567');
  ok(await p.$eval('#addrOut', el => el.textContent) === '5K8LFMRfav5iijTp4kyk7camsw8CFBa2SWjZX7zG4rr4', 'docs: address calculator matches web3.js');
  await p.click('.api-r[data-q="a=cfg"] button'); await p.waitForTimeout(600);
  ok(/"tagAll"/.test(await p.$eval('#apiOut', el => el.textContent)), 'docs: live API try works');
  const r = await p.goto(A + '/nowhere'); ok(r.status() === 404 && (await p.content()).includes('never'), '404 page');
  ok(errs.length === 0, 'docs: no page errors ' + errs.join(' '));
  await p.close();
}
await br.close();
const pass = res.filter(r => r[0]).length;
console.log(`\n${pass}/${res.length} checks passed`);
process.exit(pass === res.length ? 0 : 1);
