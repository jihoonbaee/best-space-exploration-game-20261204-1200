// Screenshot harness: serves game/ locally, opens it in headless Chromium at 1280x720,
// stages scenes with the __farlight debug hook, and saves honest renders of the game.
// Run: node shots.mjs
import { createServer } from 'node:http';
import { createReadStream, statSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '/opt/hatch/skills/spaces/ts-runtime/dist/node_modules/playwright/index.mjs';

const here = fileURLToPath(new URL('.', import.meta.url));
const root = resolve(join(here, 'game'));
const shotsDir = join(here, 'screenshots');
mkdirSync(shotsDir, { recursive: true });
// Clear old renders first: the sheet must never mix frames from an earlier build.
for (const f of readdirSync(shotsDir)) {
  if (/\.(jpe?g|png)$/i.test(f)) rmSync(join(shotsDir, f), { force: true });
}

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

// ---------------------------------------------------------------- four proofs
// One honest chain on the fixed seed. The player thrusts out of Kestrel Anchorage, brakes to a
// clean scan of the ringed prompt world, reads the two-route decision on the map, rides the Vela
// current past the depot to Relay K, then surveys the ruin to open the next shortcut.
await farlight('start');
await page.waitForTimeout(260);

const info = await page.evaluate(() => {
  const F = window.__farlight;
  const p = F.state.cluster.planets.find((q) => q.mapsCurrent);
  const c = F.state.cluster.current;
  const r = F.state.cluster.relayK;
  const d = F.state.cluster.depots[0];
  const g = F.state.cluster.kestrelGate;
  return {
    p: { id: p.id, x: p.x, y: p.y, r: p.radius, name: p.name },
    mouth: { x: c.ax, y: c.ay },
    relay: { x: r.x, y: r.y, radius: r.radius },
    depot: { x: d.x, y: d.y, name: d.name },
    gate: g ? { x: g.x, y: g.y, name: g.name } : null,
    fuel: F.state.ship.fuel, maxFuel: F.state.ship.maxFuel,
  };
});
console.log('opening sector:', JSON.stringify(info));

// ---- spend one real tank leg so the fuel readout reflects flight, then frame the scan
await page.mouse.move(640, 360);
await page.keyboard.down('KeyW');
await page.waitForTimeout(1200);
await page.keyboard.up('KeyW');
await page.keyboard.down('KeyS');
await page.waitForTimeout(1200);
await page.keyboard.up('KeyS');

const approach = await page.evaluate(({ p }) => {
  const F = window.__farlight;
  const s = F.state.ship;
  const sx = p.x - (p.r + 105);
  const sy = p.y + 30;
  F.stage(sx, sy, Math.atan2(p.y - sy, p.x - sx), 0, 0);
  F.setCameraLock(true);
  s.trail.length = 0;
  return {
    dist: Math.round(Math.hypot(p.x - s.x, p.y - s.y)),
    speed: Math.round(Math.hypot(s.vx, s.vy)),
    fuel: Math.round(s.fuel),
    reach: Math.round(p.r + 150 + s.scannerRange),
  };
}, info);
console.log('scan position:', JSON.stringify(approach));

await page.keyboard.down('Space');
await page.waitForFunction(() => window.__farlight.state.cluster.current.revealed === true, null, { timeout: 14000 });
await page.keyboard.up('Space');
await page.waitForTimeout(420);
await page.evaluate(() => document.getElementById('card').classList.remove('show'));

const afterScan = await page.evaluate(() => {
  const F = window.__farlight;
  return {
    currentRevealed: F.state.cluster.current.revealed,
    relayRevealed: F.state.cluster.relayK.revealed,
    finds: F.state.log.length,
    fuel: Math.round(F.state.ship.fuel),
    data: F.state.data,
    banner: document.getElementById('routeMain').textContent,
  };
});
console.log('after scan:', JSON.stringify(afterScan));

// ---- 02 map: the local route decision, depot branch vs free current branch
await page.evaluate(() => {
  document.getElementById('card').classList.remove('show');
  window.__farlight.openMap();
});
await shot('02-map.jpg', 620);
await page.keyboard.press('Tab');
await page.waitForTimeout(320);

// ---- put the ship on the corridor; the current itself supplies the push from here on
const entering = await page.evaluate(({ mouth }) => {
  const F = window.__farlight;
  const c = F.state.cluster.current;
  const s = F.state.ship;
  const t = 0.45;
  const sx = c.ax + (c.bx - c.ax) * t;
  const sy = c.ay + (c.by - c.ay) * t;
  F.stage(sx, sy, Math.atan2(c.dirY, c.dirX), -250, 22);
  F.setCameraLock(false);
  s.trail.length = 0;
  return {
    x: Math.round(s.x), y: Math.round(s.y),
    riding: !!F.state.ridingCurrent, fuel: Math.round(s.fuel),
  };
}, info);
await page.waitForTimeout(260);
console.log('entering current:', JSON.stringify(entering));

// cover: ship pushed along the lit Vela corridor with Relay K ahead, real thrust plume + trail
await page.evaluate(() => {
  const F = window.__farlight;
  F.setCameraBias(-250, 22);
  F.setCameraLock(false);
});
await page.waitForTimeout(90);
await page.evaluate(() => {
  const F = window.__farlight;
  const p = F.state.cluster.planets.find((q) => q.mapsCurrent);
  F.showCardFor(p.id);
  document.getElementById('card').classList.add('compact');
});
await page.keyboard.down('KeyW');
await shot('01-cover.jpg', 320);
await page.keyboard.up('KeyW');
await page.evaluate(() => {
  document.getElementById('card').classList.remove('compact');
  document.getElementById('card').classList.remove('show');
});

const coverState = await page.evaluate(() => {
  const F = window.__farlight;
  const s = F.state.ship;
  const r = F.state.cluster.relayK;
  return {
    x: Math.round(s.x), y: Math.round(s.y), fuel: Math.round(s.fuel),
    riding: !!F.state.ridingCurrent, relayDist: Math.round(Math.hypot(r.x - s.x, r.y - s.y)),
    trail: s.trail.length,
  };
});
console.log('cover state:', JSON.stringify(coverState));

// ---- 03 consequence: ride the current into Relay K; the game fires the arrival event itself
await page.waitForFunction(() => window.__farlight.state.cluster.relayK.arrived === true, null, { timeout: 8000 });
await page.waitForTimeout(120);
await page.evaluate(({ relay }) => {
  const F = window.__farlight;
  const s = F.state.ship;
  const sx = relay.x - 178;
  const sy = relay.y + 4;
  F.stage(sx, sy, Math.atan2(relay.y - sy, relay.x - sx), 180, 22);
  F.setThrust(false);
  s.flame = 0.3;
  s.engineGlow = 0.45;
  s.trail.length = 0;
}, info);
await shot('03-arrival.jpg', 300);

const arrivalState = await page.evaluate(() => {
  const F = window.__farlight;
  return {
    arrived: F.state.cluster.relayK.arrived,
    fuel: Math.round(F.state.ship.fuel),
    finds: F.state.log.length,
    banner: document.getElementById('routeMain').textContent,
    toast: document.getElementById('toast').textContent,
  };
});
console.log('arrival:', JSON.stringify(arrivalState));

// ---- 04 discovery: survey the ruin at low speed; the scan opens Kestrel Gate
await page.evaluate(({ relay }) => {
  const F = window.__farlight;
  const s = F.state.ship;
  const c = F.state.cluster.current;
  // park just outside the current corridor but inside the ruin's scan reach, so the sweep can
  // finish without the current shoving the ship past Relay K at speed
  const nx = -c.dirY, ny = c.dirX;
  const sx = relay.x - nx * 170;
  const sy = relay.y - ny * 170;
  F.stage(sx, sy, Math.atan2(relay.y - sy, relay.x - sx), 120, -20);
  s.trail.length = 0;
  F.setThrust(false);
  document.getElementById('card').classList.remove('show');
  // lock the sweep onto the ruin so a nearer stray body cannot steal the scan
  F.state.scan.target = F.state.cluster.relayK;
  F.state.scan.active = true;
  F.state.scan.progress = 0;
}, info);
const relayScanStart = await page.evaluate(() => {
  const F = window.__farlight;
  const t = F.state.cluster.relayK;
  const s = F.state.ship;
  return {
    dist: Math.round(Math.hypot(t.x - s.x, t.y - s.y)),
    reach: Math.round(t.radius + 150 + s.scannerRange),
    hidden: t.hidden, scanned: t.scanned,
    hover: F.state.scan.hovered ? F.state.scan.hovered.name : null,
    target: F.state.scan.target ? F.state.scan.target.name : null,
    speed: Math.round(Math.hypot(s.vx, s.vy)),
    log: F.state.log.map((e) => e.name + ' +' + e.yield),
  };
});
console.log('relay scan start:', JSON.stringify(relayScanStart));
await page.keyboard.down('Space');
await page.waitForFunction(() => window.__farlight.state.cluster.relayK.scanned === true, null, { timeout: 10000 });
await page.keyboard.up('Space');
await page.waitForTimeout(420);
await shot('04-unlock.jpg', 200);

const unlockState = await page.evaluate(() => {
  const F = window.__farlight;
  return {
    relayScanned: F.state.cluster.relayK.scanned,
    gateRevealed: F.state.cluster.kestrelGate ? !F.state.cluster.kestrelGate.hidden : null,
    finds: F.state.log.length,
    fuel: Math.round(F.state.ship.fuel),
    card: document.getElementById('cardTitle').textContent,
    bonus: document.getElementById('cardBonus').textContent,
    banner: document.getElementById('routeMain').textContent,
  };
});
console.log('unlock:', JSON.stringify(unlockState));

await browser.close();
server.close();

console.log('errors:', errors.length ? errors : 'none');
console.log('saved 4 screenshots to screenshots/');
