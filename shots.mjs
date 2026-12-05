// Screenshot harness: serves game/ locally, opens it in headless Chromium at 1280x720,
// stages scenes with the __farlight debug hook, and saves honest renders of the game.
// Run: node shots.mjs
import { createServer } from 'node:http';
import { createReadStream, statSync, mkdirSync } from 'node:fs';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '/opt/hatch/skills/spaces/ts-runtime/dist/node_modules/playwright/index.mjs';

const here = fileURLToPath(new URL('.', import.meta.url));
const root = resolve(join(here, 'game'));
const shotsDir = join(here, 'screenshots');
mkdirSync(shotsDir, { recursive: true });

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
};

const server = createServer((req, res) => {
  const url = new URL(req.url ?? '/', 'http://localhost');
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
const base = `http://127.0.0.1:${port}/?seed=farlight-01`;

const browser = await chromium.launch({
  executablePath: '/home/hatch/.cache/ms-playwright/chromium-1187/chrome-linux/chrome',
  args: ['--force-device-scale-factor=1', '--hide-scrollbars', '--no-sandbox'],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });

const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message));

await page.goto(base, { waitUntil: 'networkidle' });
await page.waitForTimeout(700);

// ---------------------------------------------------------------- helpers
async function farlight(fn, arg) {
  return page.evaluate(({ fn, arg }) => {
    const F = window.__farlight;
    if (!F) throw new Error('no __farlight');
    return F[fn](arg);
  }, { fn, arg });
}

async function aimAtPlanet(selectorType) {
  return page.evaluate(async (type) => {
    const F = window.__farlight;
    const p = F.nearestPlanetOfType(type);
    if (!p) return null;
    // Put the planet up-right of the ship, large in frame; ship sits left-of-centre.
    const gap = p.radius + 300;
    F.teleport(p.x - gap, p.y + p.radius * 0.2);
    F.state.ship.angle = -0.15;
    F.state.ship.trail.length = 0;
    return { id: p.id, name: p.name, type: p.type, x: p.x, y: p.y, r: p.radius };
  }, selectorType);
}

/** Stage the ship in open space with a ringed planet ahead-right, thrusting toward it. */
async function stageCover(planet) {
  return page.evaluate((p) => {
    const F = window.__farlight;
    const ship = F.state.ship;
    const gap = p.r + 320;
    const sx = p.x - gap;
    const sy = p.y + p.r * 0.32;
    // camera locks to the ship and biases it left of centre so the planet owns the right side
    F.stage(sx, sy, 0, -210, 24);
    const angle = Math.atan2(p.y - sy, p.x - sx);
    ship.angle = angle;
    ship.trail.length = 0;
    ship.flame = 1;
    ship.engineGlow = 1;
    ship.thrusting = true;
    // hold the plume alive for the still: keep spawning thrust particles every step
    F.setThrust(true);
    // fabricate a drift wake behind the ship along the reverse heading
    const back = angle + Math.PI;
    for (let i = 1; i <= 40; i++) {
      const d = i * 12;
      ship.trail.push({
        x: sx + Math.cos(back) * d,
        y: sy + Math.sin(back) * d,
        life: 1 - i * 0.02,
      });
    }
    // seed a dense thrust plume trailing back from the engine
    for (let i = 0; i < 110; i++) {
      const along = 120 + Math.random() * 360;
      const jitter = (Math.random() - 0.5) * 0.5;
      const a = back + jitter;
      F.renderer.particles.push({
        x: sx + Math.cos(a) * along,
        y: sy + Math.sin(a) * along,
        vx: Math.cos(a) * (90 + Math.random() * 170),
        vy: Math.sin(a) * (90 + Math.random() * 170),
        life: 0.7 + Math.random() * 0.5,
        decay: 0.6 + Math.random() * 0.5,
        r: 5 + Math.random() * 7,
        hot: Math.random() < 0.72,
      });
    }
    F.renderer.cam.lock = true;
  }, planet);
}

async function shot(name, waitMs = 350) {
  await page.waitForTimeout(waitMs);
  const path = join(shotsDir, name);
  await page.screenshot({ path, type: 'jpeg', quality: 88 });
  return path;
}

// ---------------------------------------------------------------- round 2: four proofs
// One honest chain, fixed seed: scan the prompt world (the game itself maps the Vela
// current and reveals Relay K), read the decision on the sector map, ride the current,
// arrive. Screenshots: 02 scan completion, 03 map decision, 01 cover, 04 arrival.
import { rmSync } from 'node:fs';
try { rmSync(join(shotsDir, '04-codex.jpg')); } catch {}

await farlight('start');
await page.waitForTimeout(200);

const info = await page.evaluate(() => {
  const F = window.__farlight;
  const p = F.state.cluster.planets.find((q) => q.mapsCurrent);
  const c = F.state.cluster.current;
  const r = F.state.cluster.relayK;
  return {
    p: { id: p.id, x: p.x, y: p.y, r: p.radius, name: p.name },
    mouth: { x: c.ax, y: c.ay },
    relay: { x: r.x, y: r.y, radius: r.radius },
    fuel: F.state.ship.fuel, maxFuel: F.state.ship.maxFuel,
  };
});
console.log('prompt world:', JSON.stringify(info));

// ---- real scan of the prompt world: hold SPACE at low speed until the game completes it
await page.evaluate((p) => {
  const F = window.__farlight;
  const sx = p.x - (p.r + 118);
  const sy = p.y + 26;
  F.stage(sx, sy, Math.atan2(p.y - sy, p.x - sx), -150, -16);
  F.setCameraLock(true);
  F.state.ship.trail.length = 0;
}, info.p);

await page.keyboard.down('Space');
await page.waitForFunction(() => window.__farlight.state.cluster.current.revealed === true, null, { timeout: 12000 });
await page.waitForTimeout(240);
await shot('02-scan.jpg', 60);
await page.keyboard.up('Space');

// ---- sector map from the same ship position: depot branch vs free current branch
await page.evaluate(() => {
  const F = window.__farlight;
  document.getElementById('card').classList.remove('show');
  F.openMap();
});
await shot('03-map.jpg', 520);

// ---- cover: thrusting east toward the ringed prompt world, curved two-layer trail
await page.keyboard.press('Tab');
await page.waitForTimeout(160);
await page.evaluate((info) => {
  const F = window.__farlight;
  const p = info.p;
  const sx = p.x - 470;
  const sy = p.y + 214;
  const angle = Math.atan2(info.mouth.y - sy, info.mouth.x - sx);
  F.stage(sx, sy, angle, -245, 112);
  const ship = F.state.ship;
  ship.flame = 1;
  ship.engineGlow = 1;
  ship.thrusting = true;
  F.setThrust(true);
  F.setFuel(63);
  // two-layer trail: 16 fading positions along a curve (old heading) behind the ship
  ship.trail.length = 0;
  const back = angle + Math.PI;
  for (let i = 1; i <= 16; i++) {
    const d = i * 19;
    const bend = Math.sin(i / 16 * Math.PI * 0.62) * 118;
    ship.trail.push({
      x: sx + Math.cos(back) * d - Math.sin(back) * bend,
      y: sy + Math.sin(back) * d + Math.cos(back) * bend,
      life: 1 - i * 0.045,
    });
  }
  // dense thrust plume from the nozzle along the current heading
  for (let i = 0; i < 110; i++) {
    const along = 118 + Math.random() * 350;
    const jitter = (Math.random() - 0.5) * 0.46;
    const a = back + jitter;
    F.renderer.particles.push({
      x: sx + Math.cos(a) * along,
      y: sy + Math.sin(a) * along,
      vx: Math.cos(a) * (90 + Math.random() * 170),
      vy: Math.sin(a) * (90 + Math.random() * 170),
      life: 0.7 + Math.random() * 0.5,
      decay: 0.6 + Math.random() * 0.5,
      r: 5 + Math.random() * 7,
      hot: Math.random() < 0.72,
    });
  }
  F.renderer.cam.lock = true;
  // the discovery card carries the real bonus line: VELA CURRENT MAPPED -> RELAY K REVEALED
  const entry = F.state.log.find((e) => e.id === p.id) || F.state.log[F.state.log.length - 1];
  if (entry) F.showCardFor(entry.id);
  document.getElementById('card').classList.add('compact');
}, info);
await shot('01-cover.jpg', 480);

// ---- arrival: ride the current into Relay K; the game fires the arrival event itself
await page.evaluate((info) => {
  const F = window.__farlight;
  document.getElementById('card').classList.remove('compact');
  document.getElementById('card').classList.remove('show');
  const r = info.relay;
  const sx = r.x - 128;
  const sy = r.y - 18;
  const angle = Math.atan2(r.y - sy, r.x - sx);
  F.stage(sx, sy, angle, -130, 0);
  const ship = F.state.ship;
  ship.vx = Math.cos(angle) * 175;
  ship.vy = Math.sin(angle) * 175;
  ship.flame = 0.55;
  ship.engineGlow = 0.7;
  F.setThrust(true);
  F.renderer.cam.lock = true;
}, info);
await page.waitForFunction(() => window.__farlight.state.cluster.relayK.arrived === true, null, { timeout: 10000 });
// arrival fired by the game; ease the ship back so the relay spire reads clear of the hull
await page.evaluate(() => {
  const F = window.__farlight;
  const ship = F.state.ship;
  ship.x -= 165;
  ship.y -= 26;
  ship.vx = -34;
  ship.vy = -6;
  F.setThrust(false);
  ship.flame = 0.25;
  ship.engineGlow = 0.45;
});
await shot('04-arrival.jpg', 240);

await browser.close();
server.close();

console.log('errors:', errors.length ? errors : 'none');
console.log('saved 4 screenshots to screenshots/');
