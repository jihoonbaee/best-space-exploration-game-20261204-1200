import { generateCluster, START, findNearbySite, currentAt } from './world.js';
import {
  createShip, applyThrust, applyCurrentImpulse, damageShip,
} from './ship.js';
import {
  createScanState, updateScan, completeScan,
} from './discoveries.js';
import { quoteRouteCost, applyRouteCost, formatClock } from './routes.js';
import {
  createMission, missionProgress, activateCoreBeacon, checkRunEnd, MISSION_TOTAL,
} from './mission.js';
import { recordDiscovery } from './journal.js';
import {
  createRover, beginDescent, moveRover, collectReefKey, chooseSurfacePath,
  returnToRelay, DESCENT_COST,
} from './rover.js';
import { installCurrentSail, repairHullAtRelay } from './refit.js';
import {
  createRenderer, drawScene, updateCamera, spawnThrustParticle, spawnScanPulse,
  spawnDiscoveryBurst, shakeCamera,
} from './render.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { createHud } from './hud.js';
const seedParam = new URLSearchParams(location.search).get('seed') || 'vela-01';
const canvas = document.getElementById('space');
const renderer = createRenderer(canvas);
renderer.resize();
window.addEventListener('resize', () => renderer.resize());
const input = createInput(canvas);
const audio = createAudio();
const hud = createHud();
const state = {
  cluster: generateCluster(seedParam),
  ship: createShip(START.x, START.y),
  scan: createScanState(),
  mission: createMission(),
  rover: createRover(),
  data: 0,
  dataTotal: 0,
  log: [],
  notes: [],
  timeLeft: 6 * 60,
  elapsed: 0,
  mode: 'title',
  muted: false,
  now: 0,
  nearSite: null,
  transit: null,
  stationKind: null,
  route: {
    visible: false,
    stage: 'first',
    committed: false,
    choice: null,
    trail: [{ x: START.x, y: START.y }],
    fuelAtChoice: 0,
    hullAtChoice: 0,
    timeAtChoice: 0,
  },
  _lastHurtSound: 0,
};
state.scan.owner = state;
state.ship.angle = -0.05;
let last = performance.now();
let accumulator = 0;
const STEP = 1 / 60;
function frame(now) {
  const dtRaw = Math.min(0.05, (now - last) / 1000);
  last = now;
  state.now = now / 1000;
  if (state.mode === 'flight' || state.mode === 'transit' || state.mode === 'surface') {
    accumulator += dtRaw;
    let steps = 0;
    while (accumulator >= STEP && steps < 5) {
      step(STEP);
      accumulator -= STEP;
      steps++;
    }
  } else {
    accumulator = 0;
  }
  renderFrame(dtRaw);
  requestAnimationFrame(frame);
}
function step(dt) {
  state.elapsed += dt;
  if (state.mode === 'flight') stepFlight(dt);
  else if (state.mode === 'transit') stepTransit(dt);
  else if (state.mode === 'surface') stepSurface(dt);
  updateCamera(renderer, state.ship, dt, Math.hypot(state.ship.vx, state.ship.vy));
  hud.update(state);
}
function stepFlight(dt) {
  const flight = input.flight();
  const aim = screenToWorldAngle(state.ship, input.mouse);
  applyThrust(state.ship, {
    thrust: flight.thrust,
    brake: flight.brake,
    turn: flight.turn,
    aimAngle: flight.thrust ? aim : null,
  }, dt, { width: 6400, height: 4000 });
  if (state.ship.thrusting) {
    const count = Math.random() < 0.65 ? 3 : 2;
    for (let i = 0; i < count; i++) spawnThrustParticle(renderer, state.ship, dt);
  }
  audio.setThrust(state.ship.thrusting || state.ship.braking, Math.min(1, Math.hypot(state.ship.vx, state.ship.vy) / 400));
  const canScan = !state.route.visible && !state.mission.vela;
  const completed = updateScan(state.scan, state.ship, state.cluster, canScan, flight.scan, dt);
  if (state.scan.active && Math.random() < dt * 6) spawnScanPulse(renderer, state.scan.target);
  if (completed) resolveScan(completed);
  const hit = currentAt(state.cluster, state.ship.x, state.ship.y);
  if (hit) {
    applyCurrentImpulse(state.ship, state.cluster.current.dirX, state.cluster.current.dirY, 520, dt * (0.35 + hit.strength * 0.65));
  }
  applyHazards(dt);
  state.nearSite = findNearbySite(state.cluster, state.ship, 110);
  pushTrail();
  const runEnd = checkRunEnd(state);
  if (runEnd) endGame(runEnd.win, runEnd.reason);
}
function stepSurface(dt) {
  const drive = {
    left: input.anyDown('KeyA', 'ArrowLeft'),
    right: input.anyDown('KeyD', 'ArrowRight'),
    up: input.anyDown('KeyW', 'ArrowUp'),
    down: input.anyDown('KeyS', 'ArrowDown'),
  };
  moveRover(state, drive, dt);
  const runEnd = checkRunEnd(state);
  if (runEnd) endGame(runEnd.win, runEnd.reason);
}
function pushTrail() {
  const t = state.route.trail;
  const lastP = t[t.length - 1];
  if (!lastP || Math.hypot(state.ship.x - lastP.x, state.ship.y - lastP.y) > 60) {
    t.push({ x: state.ship.x, y: state.ship.y });
    if (t.length > 80) t.shift();
  }
}
function applyHazards(dt) {
  const shoal = state.cluster.ionShoal;
  if (!shoal.revealed) return;
  const d = Math.hypot(shoal.x - state.ship.x, shoal.y - state.ship.y);
  if (d < shoal.radius) {
    const intensity = 1 - d / shoal.radius;
    damageShip(state.ship, (shoal.damageRate || 34) * (0.35 + 0.65 * intensity) * dt, state.now);
    shakeCamera(renderer, 0.12 * intensity);
    if (state.now - state._lastHurtSound > 0.6) {
      state._lastHurtSound = state.now;
      audio.damageThud();
    }
  }
}
function resolveScan(result) {
  if (!result) return;
  hud.showCard(result);
  hud.toast('VELA CURRENT MAPPED — ROUTE DECISION OPEN');
  spawnDiscoveryBurst(renderer, state.cluster.kestrel);
  shakeCamera(renderer, 0.25);
  audio.discoveryChime();
  state.route.visible = true;
  state.route.stage = 'first';
  state.route.committed = false;
  state.route.choice = null;
  hud.showRoute(state, 'first');
}
function chooseRoute(choice) {
  const stage = state.route.stage;
  if (!state.route.visible || state.route.committed) return false;
  if (stage === 'core' && !state.mission.reefKey) {
    hud.toast('REEF KEY REQUIRED BEFORE THE CORE COURSE');
    return false;
  }
  if (stage === 'first' && !state.mission.vela) return false;
  const cost = quoteRouteCost(stage, choice, state);
  if (!cost) return false;
  if (state.ship.fuel < cost.fuel) {
    hud.toast('NOT ENOUGH FUEL FOR ' + cost.name + ' — NEED ' + cost.fuel);
    return false;
  }
  state.route.fuelAtChoice = state.ship.fuel;
  state.route.hullAtChoice = state.ship.hull;
  state.route.timeAtChoice = state.timeLeft;
  const ledger = applyRouteCost(state, cost);
  state.route.committed = true;
  state.route.choice = choice;
  state.route.visible = false;
  hud.hideRoute();
  hud.hideMap();
  audio.uiClick();
  if (stage === 'first') {
    if (choice === 'current') {
      recordDiscovery(state, {
        id: 'vela-crossing',
        name: 'VELA CROSSING',
        result: 'RELAY K REACHED · FUEL −' + ledger.fuel + ' · HULL −' + ledger.hull,
        kind: 'route',
      });
      hud.toast('VELA CROSSING — HULL −' + ledger.hull + ' · FUEL −' + ledger.fuel);
      const c = state.cluster.current;
      beginTransit([
        { x: state.ship.x, y: state.ship.y },
        { x: c.ax, y: c.ay },
        { x: (c.ax + c.bx) / 2, y: (c.ay + c.by) / 2 },
        { x: c.bx, y: c.by },
      ], 3.1, () => arriveRelay());
    } else {
      recordDiscovery(state, {
        id: 'safe-leg-1',
        name: 'SAFE LEG 1',
        result: 'DEPOT K-12 · FUEL −' + ledger.fuel + ' · 0:00 ARRIVAL',
        kind: 'route',
      });
      hud.toast('SAFE ROUTE — TWO BURNS TO RELAY K');
      beginTransit([{ x: state.ship.x, y: state.ship.y }, { x: state.cluster.depot.x, y: state.cluster.depot.y }], 2.0, () => {
        dockAtDepot();
      });
    }
  } else {
    recordDiscovery(state, {
      id: 'core-crossing',
      name: choice === 'current' ? 'SAILING THE VELA' : 'SAFE BURN TO CORE',
      result: 'CORE APPROACH · FUEL −' + ledger.fuel + ' · HULL −' + ledger.hull,
      kind: 'route',
    });
    hud.toast('CORE COURSE — ' + formatClock(ledger.time) + ' BURN');
    beginTransit([{ x: state.ship.x, y: state.ship.y }, { x: state.cluster.beacon.x, y: state.cluster.beacon.y }], 2.6, () => {
      arriveCore();
    });
  }
  return true;
}
function beginTransit(points, dur, onDone) {
  state.mode = 'transit';
  state.transit = { points, t: 0, dur: Math.max(0.8, dur), onDone };
  state.ship.vx = 0;
  state.ship.vy = 0;
  state.ship.trail.length = 0;
}
function stepTransit(dt) {
  const tr = state.transit;
  if (!tr) { state.mode = 'flight'; return; }
  tr.t += dt / tr.dur;
  const t = Math.min(1, tr.t);
  const pts = tr.points;
  const seg = 1 / Math.max(1, pts.length - 1);
  const idx = Math.min(pts.length - 2, Math.floor(t / seg));
  const local = (t - idx * seg) / seg;
  const a = pts[idx];
  const b = pts[idx + 1];
  state.ship.x = a.x + (b.x - a.x) * local;
  state.ship.y = a.y + (b.y - a.y) * local;
  state.ship.angle = Math.atan2(b.y - a.y, b.x - a.x);
  state.ship.flame = 1;
  state.ship.engineGlow = 1;
  pushTrail();
  if (Math.random() < 0.8) spawnThrustParticle(renderer, state.ship, dt);
  if (t >= 1) {
    state.transit = null;
    state.ship.x = pts[pts.length - 1].x;
    state.ship.y = pts[pts.length - 1].y;
    state.ship.vx = 0;
    state.ship.vy = 0;
    state.mode = 'flight';
    tr.onDone();
  }
}
function arriveRelay() {
  const relay = state.cluster.relayK;
  relay.arrived = true;
  relay.hidden = false;
  relay.revealed = true;
  state.ship.x = relay.x - 150;
  state.ship.y = relay.y + 90;
  state.ship.angle = 0;
  state.ship.trail.length = 0;
  state.nearSite = relay;
  recordDiscovery(state, {
    id: 'relay-arrival',
    name: 'RELAY K REACHED',
    result: 'REFIT CRADLE ONLINE · DIVE TO LUMEN REEF',
    kind: 'arrival',
  });
  hud.toast('RELAY K — REFIT CRADLE ONLINE');
  audio.discoveryChime();
  openRelayStation();
}
function arriveCore() {
  const b = state.cluster.beacon;
  state.ship.x = b.x - 130;
  state.ship.y = b.y + 60;
  state.ship.angle = 0;
  state.nearSite = b;
  recordDiscovery(state, {
    id: 'core-approach',
    name: 'CORE REACHED',
    result: 'ACTIVATE WITH THE REEF KEY · 0:15',
    kind: 'arrival',
  });
  hud.toast('CORE BEACON IN RANGE — PRESS E TO ACTIVATE');
}
function dockAtDepot() {
  const depot = state.cluster.depot;
  state.ship.x = depot.x - 90;
  state.ship.y = depot.y + 60;
  state.ship.vx = 0;
  state.ship.vy = 0;
  state.nearSite = depot;
  state.mode = 'station';
  state.stationKind = 'depot';
  recordDiscovery(state, {
    id: 'depot-arrival',
    name: 'DEPOT K-12 REACHED',
    result: 'REFUEL OPTIONAL +0:30 · CONTINUE TO RELAY K',
    kind: 'arrival',
  });
  hud.hideRoute();
  hud.showStation(state);
  showDepotActions();
}
function openRelayStation() {
  state.mode = 'station';
  state.stationKind = 'relay';
  state.nearSite = state.cluster.relayK;
  hud.hideRoute();
  hud.showStation(state);
  bindStationActions();
}
function showDepotActions() {
  const actions = [
    '<button class="station-action" data-act="refuel">REFUEL TO 80<span>+0:30 · FUEL ' + Math.round(state.ship.fuel) + '/80</span></button>',
    '<button class="station-action core" data-act="continue">CONTINUE TO RELAY K<span>SECOND LEG ALREADY PAID · 2 LEGS TOTAL</span></button>',
    '<button class="station-action ghost" data-act="undock">UNDOCK<span>FLY MANUALLY</span></button>',
  ];
  hud.els.stationActions.innerHTML = actions.join('');
  bindStationActions();
}
function bindStationActions() {
  hud.els.stationActions.querySelectorAll('[data-act]').forEach((btn) => {
    btn.addEventListener('click', () => stationAction(btn.dataset.act));
  });
}
function stationAction(act) {
  if (state.mode !== 'station') return;
  if (act === 'dive') {
    if (!beginDescent(state)) { hud.toast('NOT ENOUGH TIME TO DESCEND'); return; }
    hud.hideStation();
    hud.showSurface(state);
    hud.toast('DESCENT — FUEL −' + DESCENT_COST.fuel + ' · THE SURFACE IS YOURS');
    audio.uiClick();
    return;
  }
  if (act === 'refit:sail') {
    const res = installCurrentSail(state);
    if (!res.ok) { hud.toast(res.reason); return; }
    hud.toast('CURRENT SAIL INSTALLED — VELA COST F4 · H8');
    audio.discoveryChime();
    hud.showStation(state);
    bindStationActions();
    return;
  }
  if (act === 'refit:repair') {
    const res = repairHullAtRelay(state);
    if (!res.ok) { hud.toast(res.reason); return; }
    hud.toast('HULL RESTORED TO 100');
    hud.showStation(state);
    bindStationActions();
    return;
  }
  if (act === 'core') {
    hud.hideStation();
    state.mode = 'flight';
    state.route.visible = true;
    state.route.stage = 'core';
    state.route.committed = false;
    state.route.choice = null;
    hud.showRoute(state, 'core');
    return;
  }
  if (act === 'refuel') {
    state.timeLeft = Math.max(0, state.timeLeft - 30);
    state.ship.fuel = state.ship.maxFuel;
    recordDiscovery(state, { id: 'depot-refuel', name: 'DEPOT REFUEL', result: 'FUEL 80 · TIME −0:30', kind: 'refit' });
    hud.toast('FUEL TOPPED OFF TO 80');
    showDepotActions();
    return;
  }
  if (act === 'continue') {
    hud.hideStation();
    const depot = state.cluster.depot;
    const relay = state.cluster.relayK;
    beginTransit([{ x: depot.x, y: depot.y }, { x: relay.x, y: relay.y }], 2.0, () => {
      recordDiscovery(state, { id: 'safe-leg-2', name: 'SAFE LEG 2', result: 'RELAY K REACHED · HULL INTACT', kind: 'route' });
      arriveRelay();
    });
    return;
  }
  if (act === 'undock') {
    hud.hideStation();
    state.mode = 'flight';
  }
}
function returnFromSurface() {
  if (!state.rover || !state.rover.collected) { hud.toast('RECOVER THE REEF KEY FIRST'); return; }
  returnToRelay(state);
  hud.hideSurface();
  openRelayStation();
  hud.toast('BACK AT RELAY K — FIT THE SAIL OR SET THE CORE COURSE');
}
function activateCore() {
  if (state.mode === 'end') return;
  const res = activateCoreBeacon(state);
  if (!res.ok) { hud.toast(res.reason); return; }
  endGame(true, 'CORE ONLINE');
}
function interact() {
  if (state.mode === 'surface') {
    if (state.rover && state.rover.collected) returnFromSurface();
    else if (state.rover) collectReefKey(state);
    return;
  }
  if (state.mode === 'station') { stationAction('undock'); return; }
  if (state.mode !== 'flight') return;
  const site = state.nearSite;
  if (!site) {
    if (state.mission.reefKey && Math.hypot(state.cluster.beacon.x - state.ship.x, state.cluster.beacon.y - state.ship.y) < state.cluster.beacon.radius + 180) {
      activateCore();
    }
    return;
  }
  if (site.kind === 'depot') { dockAtDepot(); return; }
  if (site.kind === 'relay') { openRelayStation(); return; }
  if (site.kind === 'beacon') { activateCore(); return; }
  if (site.kind === 'cache' && !site.collected) {
    site.collected = true;
    state.ship.fuel = Math.min(state.ship.maxFuel, state.ship.fuel + 12);
    recordDiscovery(state, { id: 'ice-well', name: 'ICE WELL', result: 'FUEL +12 · CACHE EMPTY', kind: 'cache' });
    hud.toast('SCOOPED ICE — FUEL +12');
    return;
  }
  if (site.kind === 'wreck' && !site.salvaged) {
    site.salvaged = true;
    state.data += 20;
    state.dataTotal += 20;
    state.ship.hull = Math.max(1, state.ship.hull - 12);
    recordDiscovery(state, { id: 'long-winter', name: 'LONG WINTER', result: 'DATA +20 · HULL −12', kind: 'salvage' });
    hud.toast('BLACK BOX RECOVERED — DATA +20 · HULL −12');
  }
}
function startGame() {
  hud.hideTitle();
  state.mode = 'flight';
  audio.unlock();
  hud.toast('LAUNCH — KESTREL-9 ON THE VELA LINE');
}
function endGame(win, reason) {
  if (state.mode === 'end') return;
  hud.hideRoute();
  hud.hideStation();
  hud.hideSurface();
  hud.hideMap();
  hud.showEnd(state, win, reason);
  if (win) audio.discoveryChime(); else audio.damageThud();
}
function resetRun(seed) {
  const nextSeed = seed || state.cluster.seed;
  state.cluster = generateCluster(nextSeed);
  state.ship = createShip(START.x, START.y);
  state.scan = createScanState();
  state.scan.owner = state;
  state.mission = createMission();
  state.rover = createRover();
  state.data = 0;
  state.dataTotal = 0;
  state.log = [];
  state.notes = [];
  state.timeLeft = 6 * 60;
  state.elapsed = 0;
  state.mode = 'title';
  state.transit = null;
  state.stationKind = null;
  state.nearSite = null;
  state.route = {
    visible: false, stage: 'first', committed: false, choice: null,
    trail: [{ x: START.x, y: START.y }], fuelAtChoice: 0, hullAtChoice: 0, timeAtChoice: 0,
  };
  renderer.particles.length = 0;
  renderer.bursts.length = 0;
  hud.hideCard();
  hud.hideRoute();
  hud.hideMap();
  hud.hideStation();
  hud.hideSurface();
  hud.hideEnd();
  hud.hidePause();
  hud.setSeed(state.cluster.seed);
  updateCamera(renderer, state.ship, 1, 0);
  renderer.cam.x = state.ship.x;
  renderer.cam.y = state.ship.y;
  hud.showTitle();
}
function toggleMap() {
  if (state.mode === 'map') { hud.hideMap(); state.mode = state.transit ? 'transit' : 'flight'; return; }
  if (state.mode === 'flight' || state.mode === 'station') {
    if (state.route.visible) {
      hud.showMap(state);
    } else {
      state.route.visible = true;
      state.route.stage = state.mission.reefKey ? 'core' : 'first';
      state.route.committed = false;
      hud.showMap(state);
    }
  }
}
function closeMap() {
  if (state.mode === 'map') {
    hud.hideMap();
    state.mode = 'flight';
  }
}
function pauseGame() {
  if (state.mode !== 'flight' && state.mode !== 'station' && state.mode !== 'surface') return;
  state._pauseBack = state.mode;
  state.mode = 'paused';
  hud.showPause(state);
}
function resumeGame() {
  if (state.mode !== 'paused') return;
  state.mode = state._pauseBack || 'flight';
  hud.hidePause();
}
function renderFrame(dt) {
  drawScene(renderer, { ...state, dt });
}
function screenToWorldAngle(ship, mouse) {
  const dx = mouse.x - renderer.width / 2;
  const dy = mouse.y - renderer.height / 2;
  if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return ship.angle;
  return Math.atan2(dy, dx);
}
hud.setSeed(state.cluster.seed);
hud.setLog(state);
updateCamera(renderer, state.ship, 1, 0);
renderer.cam.x = state.ship.x;
renderer.cam.y = state.ship.y;
document.getElementById('launchBtn').addEventListener('click', startGame);
document.getElementById('endRestart').addEventListener('click', () => { resetRun(); startGame(); });
document.getElementById('resumeBtn').addEventListener('click', resumeGame);
document.getElementById('restartBtn').addEventListener('click', () => { resetRun(); });
document.getElementById('muteBtn').addEventListener('click', () => {
  state.muted = !state.muted;
  audio.setMuted(state.muted);
  hud.els.muteBtn.textContent = state.muted ? 'SOUND OFF' : 'SOUND ON';
  audio.unlock();
});
document.getElementById('routeSafe').addEventListener('click', () => chooseRoute('safe'));
document.getElementById('routeCurrent').addEventListener('click', () => chooseRoute('current'));
document.getElementById('mapSafeBtn').addEventListener('click', () => { if (chooseRoute('safe')) closeMap(); });
document.getElementById('mapCurrentBtn').addEventListener('click', () => { if (chooseRoute('current')) closeMap(); });
document.getElementById('pathSafe').addEventListener('click', () => chooseSurfacePath(state, 'safe'));
document.getElementById('pathShort').addEventListener('click', () => chooseSurfacePath(state, 'short'));
document.getElementById('surfaceReturn').addEventListener('click', returnFromSurface);
input.onPressed((code) => {
  if (state.mode === 'title') {
    if (code === 'Enter' || code === 'Space') startGame();
    return;
  }
  if (state.mode === 'end') {
    if (code === 'Enter' || code === 'Space') { resetRun(); startGame(); }
    return;
  }
  if (code === 'Escape') {
    if (state.mode === 'map') closeMap();
    else if (state.mode === 'paused') resumeGame();
    else pauseGame();
    return;
  }
  if (code === 'KeyP') {
    if (state.mode === 'paused') resumeGame(); else pauseGame();
    return;
  }
  if (state.mode === 'paused') return;
  if (code === 'KeyM' || code === 'Tab') { toggleMap(); return; }
  if (state.mode === 'map') { if (code === 'Digit1') { if (chooseRoute('safe')) closeMap(); } else if (code === 'Digit2') { if (chooseRoute('current')) closeMap(); } return; }
  if (state.mode === 'surface') {
    if (code === 'Digit1') chooseSurfacePath(state, 'safe');
    else if (code === 'Digit2') chooseSurfacePath(state, 'short');
    else if (code === 'KeyE') returnFromSurface();
    return;
  }
  if (state.mode === 'station') {
    if (code === 'KeyE' || code === 'Escape') stationAction('undock');
    return;
  }
  if (state.mode === 'flight') {
    if (state.route.visible && (code === 'Digit1' || code === 'Digit2')) {
      chooseRoute(code === 'Digit1' ? 'safe' : 'current');
      return;
    }
    if (code === 'KeyE' || code === 'Enter') { interact(); return; }
  }
});
window.__farlight = {
  get state() { return state; },
  get renderer() { return renderer; },
  start() { startGame(); },
  reset(seed) { resetRun(seed); },
  teleport(x, y) {
    state.ship.x = x; state.ship.y = y;
    state.ship.vx = 0; state.ship.vy = 0;
    state.ship.trail.length = 0;
    renderer.cam.x = x; renderer.cam.y = y;
    updateCamera(renderer, state.ship, 1, 0);
    renderer.cam.x = x; renderer.cam.y = y;
  },
  stage(x, y, angle, biasX = 0, biasY = 0) {
    state.ship.x = x; state.ship.y = y;
    state.ship.vx = 0; state.ship.vy = 0;
    state.ship.angle = angle;
    state.ship.trail.length = 0;
    renderer.cam.x = x; renderer.cam.y = y;
    renderer.cam.biasX = biasX; renderer.cam.biasY = biasY;
    renderer.cam.lock = true;
    updateCamera(renderer, state.ship, 1, 0);
  },
  setCameraBias(bx, by) { renderer.cam.biasX = bx; renderer.cam.biasY = by; },
  setCameraLock(on) { renderer.cam.lock = !!on; },
  setThrust(on) { state.ship.thrusting = !!on; state.ship.flame = on ? 1 : 0; state.ship.engineGlow = on ? 1 : 0; },
  seedTrail(count = 20, spread = 0.4) {
    const ship = state.ship;
    const back = ship.angle + Math.PI;
    ship.trail.length = 0;
    for (let i = 1; i <= count; i++) {
      const d = i * 12;
      const jitter = Math.sin(i * 0.7) * spread * 18;
      ship.trail.push({
        x: ship.x + Math.cos(back) * d - Math.sin(back) * jitter,
        y: ship.y + Math.sin(back) * d + Math.cos(back) * jitter,
        life: 1 - i / (count + 4),
      });
    }
  },
  setFuel(n) { state.ship.fuel = Math.max(0, Math.min(state.ship.maxFuel, n)); },
  setHull(n) { state.ship.hull = Math.max(0, Math.min(state.ship.maxHull, n)); },
  setTime(sec) { state.timeLeft = Math.max(0, sec); },
  setData(n) { state.data = n; },
  scanNow() {
    if (state.mission.vela) return null;
    const result = completeScan(state, state.cluster.kestrel);
    resolveScan(result);
    return result;
  },
  scanProgress(v) {
    state.scan.owner = state;
    state.scan.target = state.cluster.kestrel;
    state.scan.active = true;
    state.scan.progress = v;
    state.scan.pulse = 1;
  },
  showRoute(stage) {
    state.route.visible = true;
    state.route.stage = stage || (state.mission.reefKey ? 'core' : 'first');
    state.route.committed = false;
    hud.showRoute(state, state.route.stage);
  },
  hideRoute() { state.route.visible = false; hud.hideRoute(); },
  chooseRoute(id) { return chooseRoute(id); },
  arriveRelay() { arriveRelay(); },
  openRelay() { openRelayStation(); },
  dive() { stationAction('dive'); },
  setSurfacePath(id) { return chooseSurfacePath(state, id); },
  roverTo(x, y) { if (state.rover) { state.rover.x = x; state.rover.y = y; } },
  collectKeyAt(x, y) {
    if (state.rover) { state.rover.x = x; state.rover.y = y; }
    return collectReefKey(state);
  },
  returnFromSurface() { returnFromSurface(); },
  refitSail() { const r = installCurrentSail(state); hud.showStation(state); bindStationActions(); return r; },
  setCoreCourse() { stationAction('core'); },
  activateCore() { activateCore(); },
  interact() { interact(); },
  showCard(entry) { hud.showCard(entry); },
  hideCard() { hud.hideCard(); },
  toast(msg) { hud.toast(msg); },
  openMap() { hud.showMap(state); },
  closeMap() { closeMap(); },
  showSurface() { hud.showSurface(state); },
  hideSurface() { hud.hideSurface(); },
  showStation() { hud.showStation(state); bindStationActions(); },
  hideStation() { hud.hideStation(); },
  forcedTransit(points, dur, cb) { beginTransit(points, dur, cb); },
  setMode(mode) { state.mode = mode; },
  settle(seconds = 4) {
    const n = Math.max(1, Math.round(seconds * 60));
    for (let i = 0; i < n; i++) {
      if (state.mode === 'transit') stepTransit(1 / 60);
      else if (state.mode === 'flight') stepFlight(1 / 60);
      else if (state.mode === 'surface') stepSurface(1 / 60);
      else break;
    }
    hud.update(state);
  },
  jumpToRelay() {
    const r = state.cluster.relayK;
    r.arrived = true; r.hidden = false; r.revealed = true;
    this.teleport(r.x - 150, r.y + 90);
    state.nearSite = r;
  },
  jumpToCore() {
    const b = state.cluster.beacon;
    this.teleport(b.x - 130, b.y + 60);
    state.nearSite = b;
  },
  missionProgress() { return missionProgress(state); },
  refresh() { hud.update(state); },
};
requestAnimationFrame((t) => { last = t; frame(t); });
