// Screenshot test for the invitation.
// Serves ./site on a local port, opens it in Chromium (Playwright) at three sizes,
// takes JPEG screenshots at the cover, the opener, door phase q = .30 .40 .62 .85,
// the start of every scene, the middle of every join, the mandap and the closing screen,
// and prints every console message and page error.
// Usage:  node tools/screens.js [outDir]       (default: tools/shots)
// Optional: SIZES=1440x810 node tools/screens.js   GROOM=1 for the #groom link
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..', 'site');
const OUT = path.resolve(process.argv[2] || path.join(__dirname, 'shots'));
const SIZES = (process.env.SIZES || '1440x810,844x390,390x844').split(',').map(s => s.split('x').map(Number));
const GROOM = !!process.env.GROOM;
const TYPES = { '.html': 'text/html; charset=utf-8', '.webp': 'image/webp', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg' };

function serve() {
  return new Promise(res => {
    const srv = http.createServer((req, rsp) => {
      let p = decodeURIComponent(req.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html';
      const f = path.join(ROOT, path.normalize(p).replace(/^(\.\.[/\\])+/, ''));
      if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { rsp.writeHead(404); return rsp.end('not found'); }
      rsp.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' });
      fs.createReadStream(f).pipe(rsp);
    });
    srv.listen(0, '127.0.0.1', () => res(srv));
  });
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const srv = await serve();
  const url = `http://127.0.0.1:${srv.address().port}/index.html${GROOM ? '#groom' : ''}`;
  const browser = await chromium.launch({ args: ['--no-sandbox'] });
  const problems = [];
  for (const [w, h] of SIZES) {
    const tag = `${w}x${h}${GROOM ? '-groom' : ''}`;
    const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
    page.on('console', m => { const t = `[${tag}] console.${m.type()}: ${m.text()}`; console.log(t); if (m.type() === 'error' && !/favicon/.test(m.text())) problems.push(t); });
    page.on('pageerror', e => { const t = `[${tag}] pageerror: ${e.message}`; console.log(t); problems.push(t); });
    page.on('requestfailed', r => { if (!/favicon|closing\.webp/.test(r.url())) { const t = `[${tag}] requestfailed: ${r.url()}`; console.log(t); } });
    await page.goto(url, { waitUntil: 'networkidle' });
    await page.evaluate(() => document.fonts.ready);
    const shot = async name => page.screenshot({ path: path.join(OUT, `${tag}-${name}.jpg`), type: 'jpeg', quality: 80 });
    await shot('00-cover');
    await page.click('#openBtn');
    await page.waitForTimeout(1200);
    // load every lazy scene image before stepping through
    await page.evaluate(() => Promise.all(Array.from(document.images).map(i => { i.loading = 'eager'; return i.complete ? 0 : new Promise(r => { i.onload = i.onerror = r; }); })));
    const info = await page.evaluate(() => ({ A: __inv.A, D: __inv.D, L: __inv.L, xs: __inv.xs, joins: __inv.joins, sw: __inv.sw, vw: __inv.vw }));
    const go = async (p, name, wait = 900) => {
      await page.evaluate(v => { const s = document.getElementById('scroller'); s.scrollLeft = v; s.dispatchEvent(new Event('scroll')); }, Math.round(p));
      await page.waitForTimeout(wait);
      await shot(name);
    };
    await go(0, '01-opener');
    if (info.A > 0) await go(info.A, '02-opener-end');
    for (const q of [0.30, 0.40, 0.62, 0.85]) await go(info.A + q * info.D, `03-door-q${q.toFixed(2)}`);
    const names = ['scene2', 'scene3', 'scene4', 'scene5', 'scene6', 'exit', 'mandap', 'closing'];
    for (let k = 0; k < info.xs.length; k++) {
      await go(info.xs[k] + (k ? info.sw * 0.045 : 0), `10-${k}-${names[k]}-start`, 1400);
      if (k < info.joins.length) await go(info.joins[k], `11-${k}-join-${names[k]}-${names[k + 1]}`);
    }
    await go(info.xs[6] + (info.sw - info.vw) / 2, '20-mandap-mid', 1800);
    await go(info.L, '30-closing', 1500);
    // open one event sheet and the board sheet for a visual check
    await go(info.xs[4] + 0.045 * info.sw, '40-events', 2600);
    const b = await page.$('.banner'); if (b) { await b.click({ force: true }); await page.waitForTimeout(500); await shot('41-sheet'); await page.click('#sheetClose'); }
    // language check
    await page.click('[data-lang=hi]'); await go(info.xs[0] + 0.3 * info.sw, '50-hindi-scene2', 1200);
    await page.click('[data-lang=gu]'); await go(info.L, '51-gujarati-closing', 1200);
    await page.click('[data-lang=en]');
    await page.close();
  }
  await browser.close(); srv.close();
  console.log(problems.length ? `\n${problems.length} problem(s):\n` + problems.join('\n') : '\nNo console errors.');
  console.log('screenshots in', OUT);
})();
