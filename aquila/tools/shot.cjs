// usage: node tools/shot.mjs <url-path> <out.png> [width] [height] [waitExpr] [extraWaitMs]
const { chromium } = require('playwright');
(async () => {
const [, , path, out, w = '1400', h = '1700', waitExpr = 'window.DONE===true', extra = '300'] = process.argv;
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: +w, height: +h }, deviceScaleFactor: 1 });
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.log(m.type() + ': ' + m.text().slice(0, 400)); });
page.on('pageerror', (e) => { console.log('PAGEERROR: ' + String(e.stack || e).slice(0, 800)); process.exit(2); });
await page.goto('http://127.0.0.1:5173' + path);
await page.waitForFunction(waitExpr, null, { timeout: 90000 });
await page.waitForTimeout(+extra);
await page.screenshot({ path: out, timeout: 80000 });
await browser.close();
console.log('saved', out);
})();
