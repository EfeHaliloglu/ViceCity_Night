// Duman testi: vite dev sunucusu + headless Chrome. Konsol hatası, bütçe (draw call / üçgen / ışık), trafik soak.
// Kullanım:
//   npm run check                        → doğrulama (hata varsa çıkış kodu 1)
//   node scripts/check.mjs --shot out.png --cam 28,14,34,0,3,-4 [--q "rain=1"] [--wait 6]   → ekran görüntüsü
// Chrome yolu: CHROME_PATH ortam değişkeni veya bilinen kurulum konumları.
import fs from 'node:fs';
import path from 'node:path';
import puppeteer from 'puppeteer-core';
import { createServer } from 'vite';

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf(`--${k}`); return i >= 0 ? args[i + 1] : d; };
const shotPath = opt('shot');
const cam = opt('cam');
const extraQuery = opt('q', '');
const waitSec = Number(opt('wait', 4));
const advSec = Number(opt('adv', 0));
const prodMode = args.includes('--prod'); // ?debug olmadan yükle (yükleme ekranı + giriş + adaptif kalite)
const calmMode = args.includes('--calm'); // prefers-reduced-motion emülasyonu
const clickAt = opt('click');   // "x,y": ekrana tıkla (tabela aç/kapa testi)
const keys = opt('keys', '');    // "KeyP,KeyR": tuşlara bas
const W = Number(opt('w', 1280)), H = Number(opt('h', 720));

const BUDGET = { calls: 250, triangles: 600_000, lights: 10 };

function findChrome() {
  const c = [
    process.env.CHROME_PATH,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser',
  ].filter(Boolean);
  return c.find((p) => fs.existsSync(p));
}

const exe = findChrome();
if (!exe) { console.error('Chrome bulunamadı (CHROME_PATH ayarla).'); process.exit(2); }

const server = await createServer({ logLevel: 'error', server: { port: 0, hmr: false }, optimizeDeps: { noDiscovery: true } });
await server.listen();
const base = server.resolvedUrls.local[0];

const browser = await puppeteer.launch({
  executablePath: exe,
  headless: 'new',
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl', '--no-sandbox', `--window-size=${W},${H}`],
  defaultViewport: { width: W, height: H },
});

let failed = false;
try {
  const page = await browser.newPage();
  const problems = [];
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) problems.push(`[${m.type()}] ${m.text()}`); });
  page.on('pageerror', (e) => problems.push(`[pageerror] ${e.message}`));
  page.on('requestfailed', (r) => problems.push(`[requestfailed] ${r.url()}`));
  page.on('response', (r) => { if (r.status() >= 400) problems.push(`[http ${r.status()}] ${r.url()}`); });

  if (calmMode) await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
  const q = ['debug', 'nointro', cam ? `cam=${cam}` : '', extraQuery].filter(Boolean).join('&');
  await page.goto(prodMode ? base : `${base}?${q}`, { waitUntil: 'load', timeout: 120000 });
  if (prodMode) await page.waitForFunction(() => !document.getElementById('boot'), { timeout: 240000, polling: 500 });
  else await page.waitForFunction(() => window.__info && window.__info.calls > 0, { timeout: 180000, polling: 500 });
  if (advSec > 0) await page.evaluate((s) => window.__advance(s), advSec);
  if (clickAt) { const [cx, cy] = clickAt.split(',').map(Number); await page.mouse.click(cx, cy); }
  for (const k of keys.split(',').filter(Boolean)) await page.keyboard.press(k);
  await new Promise((r) => setTimeout(r, waitSec * 1000));

  const info = prodMode ? { prod: true, calls: 0, triangles: 0 } : await page.evaluate(() => ({ ...window.__info, lights: window.__lights ?? null, frames: window.__frames ?? null }));
  console.log('info', JSON.stringify(info));

  if (shotPath) {
    fs.mkdirSync(path.dirname(path.resolve(shotPath)), { recursive: true });
    await page.screenshot({ path: shotPath });
    console.log('shot', shotPath);
  } else {
    // soak: sahne çizmeden 300 sn trafik simülasyonu
    const p2 = await browser.newPage();
    p2.on('pageerror', (e) => problems.push(`[pageerror soak] ${e.message}`));
    await p2.goto(`${base}?debug&nointro&soak=300`, { waitUntil: 'load', timeout: 120000 });
    await p2.waitForFunction(() => /^SOAK/.test(document.title), { timeout: 240000, polling: 500 });
    const title = await p2.title();
    console.log(title);
    const minGap = Number(/minGap=([-\d.]+)/.exec(title)?.[1]);
    if (!(minGap > 0)) { problems.push(`soak: araçlar iç içe geçti (minGap=${minGap})`); }
    if (info.calls > BUDGET.calls) problems.push(`bütçe: draw call ${info.calls} > ${BUDGET.calls}`);
    if (info.triangles > BUDGET.triangles) problems.push(`bütçe: üçgen ${info.triangles} > ${BUDGET.triangles}`);
    if (info.lights != null && info.lights > BUDGET.lights) problems.push(`bütçe: gerçek ışık ${info.lights} > ${BUDGET.lights}`);
  }

  if (problems.length) {
    failed = true;
    console.error('SORUNLAR:\n' + [...new Set(problems)].join('\n'));
  } else {
    console.log('OK: konsol temiz, bütçe içinde.');
  }
} finally {
  await browser.close();
  await server.close();
}
process.exit(failed ? 1 : 0);
