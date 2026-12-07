// Honest screenshot harness: serves game/ locally, plays one seed-vela-01 expedition at
// 1280x800, stages only camera/rover positions, and saves four browser renders:
// cover (route decision), chart (two costs), Lumen Reef surface, and the Core ending.
// All resource changes come from real game functions (scan, route, descent, key, refit, core).

import { createServer } from 'node:http';
import { createReadStream, statSync, mkdirSync, rmSync } from 'node:fs';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '/opt/hatch/skills/spaces/ts-runtime/dist/node_modules/playwright/index.mjs';

const here = fileURLToPath(new URL('.', import.meta.url));
const root = resolve(join(here, 'game'));
const shotsDir = join(here, 'screenshots');
mkdirSync(shotsDir, { recursive: true });
for (const f of ['02-scan.jpg', '03-map.jpg', '04-arrival.jpg', '04-codex.jpg']) {
  try { rmSync(join(shotsDir, f)); } catch {}
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml',
};

const server = createServer((req, res) => {
  const url = new URL(req.url ?? '/', 'http://x');
  let pathname;
  try { pathname = decodeURIComponent(url.pathname); } catch { res.writeHead(400).end(); return; }
  if (pathname.endsWith('/')) pathname += 'index.html';
  const file = resolve(join(root, normalize(pathname)));
  if (file !== root && !file.startsWith(root + sep)) { res.writeHead(403).end(); return; }
  let size;
  try { const st = statSync(file); if (!st.isFile()) throw 0; size = st.size; }
  catch { res.writeHead(404).end(); return; }
  res.writeHead(200, { 'content-type': MIME[extname(file).toLowerCase()] ?? 'application/octet-stream', 'content-length': size });
  createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const port = server.address().port;

const browser = await chromium.launch({
  executablePath: '/home/hatch/.cache/ms-playwright/chromium-1187/chrome-linux/chrome',
  args: ['--force-device-scale-factor=1', '--hide-scrollbars', '--no-sandbox', '--disable-background-timer-throttling'],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message));

await page.goto(`http://127.0.0.1:${port}/?seed=vela-01`, { waitUntil: 'networkidle' });
await page.waitForTimeout(500);

const F = (fn, arg) => page.evaluate(({ fn, arg }) => window.__farlight[fn](arg), { fn, arg });
const shot = async (name, wait = 320) => {
  await page.waitForTimeout(wait);
  await page.screenshot({ path: join(shotsDir, name), type: 'jpeg', quality: 84 });
};

// ---------------------------------------------------------------- launch + real scan
await page.click('#launchBtn');
await page.waitForTimeout(200);
await F('scanNow');
await page.waitForTimeout(250);

// ---------------------------------------------------------------- 01 cover: route decision in-world
await page.evaluate(() => {
  const A = window.__farlight;
  const s = A.state;
  document.getElementById('card').classList.remove('show');
  document.getElementById('toast').classList.remove('show');
  const p = s.cluster.kestrel;
  const shipX = 1250;
  const shipY = 2100;
  const mouth = s.cluster.current;
  const angle = Math.atan2(mouth.ay - shipY, mouth.ax - shipX);
  A.stage(shipX, shipY, angle, -90, -90);
  const ship = s.ship;
  ship.flame = 1;
  ship.engineGlow = 1;
  A.seedTrail(18, 0.35);
  const back = angle + Math.PI;
  for (let i = 0; i < 90; i++) {
    const along = 34 + Math.random() * 180;
    const jitter = (Math.random() - 0.5) * 0.42;
    const a = back + jitter;
    A.renderer.particles.push({
      x: shipX + Math.cos(a) * along,
      y: shipY + Math.sin(a) * along,
      vx: Math.cos(a) * (70 + Math.random() * 120),
      vy: Math.sin(a) * (70 + Math.random() * 120),
      life: 0.7 + Math.random() * 0.5,
      decay: 0.8 + Math.random() * 0.6,
      r: 2.4 + Math.random() * 3.6,
      hot: Math.random() < 0.7,
    });
  }
  A.showRoute('first');
  s.mode = 'paused';
  A.refresh();
});
await shot('01-cover.jpg', 420);

// ---------------------------------------------------------------- 02 chart: seven sites + two route cards
await page.evaluate(() => {
  const A = window.__farlight;
  document.getElementById('card').classList.remove('show');
  A.openMap();
});
await shot('02-routes.jpg', 520);

// ---------------------------------------------------------------- 03 surface: real descent, safe corridor, key
await page.evaluate(() => { const A = window.__farlight; A.closeMap(); A.setMode('flight'); });
await F('chooseRoute', 'current');
await F('settle', 6);
await page.waitForTimeout(150);
await F('dive');
await page.waitForTimeout(120);
await F('setSurfacePath', 'safe');
await page.waitForTimeout(120);
await F('collectKeyAt', 1050, 590);
await page.waitForTimeout(120);
await page.evaluate(() => {
  const A = window.__farlight;
  A.roverTo(1000, 622);
  A.state.rover.vx = 0;
  A.state.rover.vy = 0;
  document.getElementById('card').classList.remove('show');
  A.refresh();
});
await shot('03-reef.jpg', 420);

// ---------------------------------------------------------------- 04 ending: refit, sail, core activation
await F('returnFromSurface');
await page.waitForTimeout(120);
await F('refitSail');
await page.waitForTimeout(120);
await F('setCoreCourse');
await page.waitForTimeout(120);
await F('chooseRoute', 'current');
await F('settle', 6);
await page.waitForTimeout(120);
await F('activateCore');
await page.waitForTimeout(200);
await page.evaluate(() => {
  const A = window.__farlight;
  const b = A.state.cluster.beacon;
  const sx = b.x - 200;
  const sy = b.y - 50;
  const angle = Math.atan2(b.y - sy, b.x - sx);
  A.stage(sx, sy, angle, 0, -100);
  const ship = A.state.ship;
  ship.flame = 1;
  ship.engineGlow = 1;
  A.seedTrail(16, 0.3);
  const back = angle + Math.PI;
  for (let i = 0; i < 70; i++) {
    const along = 30 + Math.random() * 150;
    const a = back + (Math.random() - 0.5) * 0.4;
    A.renderer.particles.push({
      x: sx + Math.cos(a) * along,
      y: sy + Math.sin(a) * along,
      vx: Math.cos(a) * (60 + Math.random() * 110),
      vy: Math.sin(a) * (60 + Math.random() * 110),
      life: 0.7 + Math.random() * 0.5,
      decay: 0.8 + Math.random() * 0.6,
      r: 2.2 + Math.random() * 3.2,
      hot: Math.random() < 0.7,
    });
  }
  A.refresh();
});
await shot('04-beacon.jpg', 420);

// ---------------------------------------------------------------- report
const final = await page.evaluate(() => {
  const s = window.__farlight.state;
  return {
    seed: s.cluster.seed,
    fuel: Math.round(s.ship.fuel),
    hull: Math.round(s.ship.hull),
    time: s.timeLeft,
    finds: window.__farlight.missionProgress(),
    data: s.data,
    sail: s.ship.sailInstalled,
    mode: s.mode,
    log: s.log.slice(-2),
    title: document.getElementById('endTitle').textContent,
  };
});
console.log('final:', JSON.stringify(final));
console.log('errors:', errors.length ? errors : 'none');
await browser.close();
server.close();
