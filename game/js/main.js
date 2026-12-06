// Boot and game loop: owns the single game state, wires input, ship, world, scanning,
// rendering and HUD, and exposes the __farlight debug hook used only for screenshots.

import { generateCluster, WORLD, findScanTarget, currentAt, START } from './world.js';
import {
  createShip, applyThrust, damageShip, resetShipAt, applyUpgrade, UPGRADE_LABELS, repairShip,
  refuelShip, applyCurrentImpulse,
} from './ship.js';
import {
  createScanState, updateScan, buildCodex, DISCOVERY_TARGET,
} from './discoveries.js';
import {
  createRenderer, drawScene, drawClusterMap, updateCamera, spawnThrustParticle, spawnScanPulse,
  spawnDiscoveryBurst, shakeCamera,
} from './render.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { createHud } from './hud.js';

const RUN_SECONDS = 18 * 60;

const canvas = document.getElementById('space');
const renderer = createRenderer(canvas);
renderer.resize();
window.addEventListener('resize', () => renderer.resize());

const input = createInput(canvas);
const audio = createAudio();
const hud = createHud();

const seedParam = new URLSearchParams(location.search).get('seed') || 'farlight-01';

const state = {
  cluster: generateCluster(seedParam),
  ship: createShip(START.x, START.y),
  scan: createScanState(),
  data: 0,
  log: [],
  notes: [],
  timeLeft: RUN_SECONDS,
  elapsed: 0,
  visitedSystems: 0,
  mode: 'title',
  muted: false,
  now: 0,
  dataTotal: 0,
  // branch choice + the measured trade of a risky ride
  branchChoice: null,
  emberRide: null,
  // debug staging flags
  staged: false,
  debugThrust: false,
};

state.ship.angle = 0;

let last = performance.now();
let accumulator = 0;
const STEP = 1 / 60;

const visited = new Set();

// ---------------------------------------------------------------- loop

function frame(now) {
  const dtRaw = Math.min(0.05, (now - last) / 1000);
  last = now;
  state.now = now / 1000;

  if (state.mode === 'play') {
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
  state.timeLeft = Math.max(0, state.timeLeft - dt);

  const flight = input.flight();
  const aim = screenToWorldAngle(state.ship, input.mouse);
  const events = applyThrust(state.ship, {
    thrust: flight.thrust,
    brake: flight.brake,
    turn: flight.turn,
    aimAngle: flight.thrust ? aim : null,
  }, dt, WORLD);

  // staged screenshot thrust: hold the plume and glow without moving the ship
  if (state.debugThrust && !state.ship.thrusting) {
    state.ship.thrusting = true;
    state.ship.flame = 1;
    state.ship.engineGlow = 1;
  }

  if (state.ship.thrusting) {
    const count = Math.random() < 0.65 ? 3 : 2;
    for (let i = 0; i < count; i++) spawnThrustParticle(renderer, state.ship, dt);
  }

  audio.setThrust(state.ship.thrusting || state.ship.braking, Math.min(1, Math.hypot(state.ship.vx, state.ship.vy) / 400));

  if (events.outOfFuel && !state._outOfFuelWarned) {
    state._outOfFuelWarned = true;
    hud.toast('FUEL EMPTY — drifting. Find a depot or the beacon.');
    addNote('Ran out of fuel. Drifting on momentum.');
  }
  if (state.ship.fuel > 2 && state._outOfFuelWarned) state._outOfFuelWarned = false;

  // scanning
  const completed = updateScan(state.scan, state.ship, state.cluster, state.mode === 'play', flight.scan, dt);
  if (state.scan.active && Math.random() < dt * 6) spawnScanPulse(renderer, state.scan.target);
  if (completed) resolveDiscovery(completed);

  // gravity current: a free impulse while the ship rides a revealed corridor
  updateRouteReveal(dt);
  applyCurrent(dt);

  // hazards
  applyHazards(dt);

  // wormholes
  checkWormhole();

  // depot proximity
  state.nearDepot = findNearbyDepot();

  // beacon check
  const beacon = state.cluster.beacon;
  const bd = Math.hypot(beacon.x - state.ship.x, beacon.y - state.ship.y);
  if (bd < beacon.radius + 40 && state.mode === 'play') {
    if (state.log.length >= DISCOVERY_TARGET) {
      endGame(true);
    } else if (!state._beaconWarned || state.now - state._beaconWarned > 4) {
      state._beaconWarned = state.now;
      hud.toast('BEACON LOCKED — ' + (DISCOVERY_TARGET - state.log.length) + ' more discovery needed');
    }
  }

  // hull loss
  if (state.ship.hull <= 0) endGame(false);

  // clock
  if (state.timeLeft <= 0) endGame(false, 'window');

  // visited systems count
  for (const sys of state.cluster.systems) {
    if (!visited.has(sys.id) && Math.hypot(sys.x - state.ship.x, sys.y - state.ship.y) < 420) {
      visited.add(sys.id);
      state.visitedSystems = visited.size;
    }
  }

  updateCamera(renderer, state.ship, dt, Math.hypot(state.ship.vx, state.ship.vy));
  hud.update(state);
}

function updateRouteReveal(dt) {
  const c = state.cluster.current;
  if (!c || !c.revealed) return;
  if (state.cluster.routeReveal < 1) {
    state.cluster.routeReveal = Math.min(1, state.cluster.routeReveal + dt / 0.8);
  }
}

function applyCurrent(dt) {
  const ship = state.ship;
  // Hysteresis: stay on the branch already being ridden where the twin corridors overlap.
  const hit = currentAt(state.cluster, ship.x, ship.y, state.ridingBranch);
  state.ridingCurrent = !!hit;
  state.ridingBranch = hit && hit.current ? hit.current.id : null;
  if (hit) {
    const cur = hit.current;
    const strength = 0.35 + hit.strength * 0.65;

    if (cur.id === 'ember') {
      // The risky branch: the hot corridor burns hull while its ion scoop refills the tank.
      if (state.branchChoice !== 'ember') {
        state.branchChoice = 'ember';
        state.emberRide = { startHull: ship.hull, startFuel: ship.fuel, hullLost: 0, fuelGained: 0 };
        addNote('Chose the Ember current — trading hull for fuel.');
        hud.toast('EMBER CURRENT — HULL SCORCHED · FUEL SCOOPED');
      }
      // The toll is banked on the way to the ruin; after arrival the current releases the ship.
      if (!state.cluster.relayK.arrived) {
        const hullBefore = ship.hull;
        const fuelBefore = ship.fuel;
        damageShip(ship, cur.hullDrain * strength * dt, state.now);
        refuelShip(ship, cur.fuelScoop * strength * dt);
        const ride = state.emberRide;
        ride.hullLost += Math.max(0, hullBefore - ship.hull);
        ride.fuelGained += Math.max(0, ship.fuel - fuelBefore);
        if (state.now - (state._currentToastAt || 0) > 3) {
          state._currentToastAt = state.now;
          hud.toast('EMBER CURRENT — HULL -' + Math.round(ride.hullLost) + ' · FUEL +' + Math.round(ride.fuelGained));
        }
      }
    } else {
      if (state.branchChoice !== 'vela') {
        state.branchChoice = 'vela';
        addNote('Chose the Vela current — a free ride toward Relay K.');
      }
      if (state.now - (state._currentToastAt || 0) > 3) {
        state._currentToastAt = state.now;
        hud.toast('RIDING THE VELA CURRENT — free impulse toward Relay K');
      }
    }

    // Free impulse along the one-way spine; stronger on the centre line. No fuel is burned.
    applyCurrentImpulse(ship, cur.dirX, cur.dirY, 520, dt * strength);
    // The flow hugs the ship: a lateral nudge back toward the spine keeps an off-angle entry
    // riding the chosen branch instead of skidding out into the twin corridor.
    const sx = cur.ax + (cur.bx - cur.ax) * hit.t;
    const sy = cur.ay + (cur.by - cur.ay) * hit.t;
    ship.vx += (sx - ship.x) * 1.15 * dt;
    ship.vy += (sy - ship.y) * 1.15 * dt;
  } else {
    state._currentToastAt = 0;
  }

  // Arrival is checked every step, not only while inside a corridor: the consequence must fire
  // even if momentum carries the ship across the last few pixels of open space to the ruin.
  const relay = state.cluster.relayK;
  if (relay && !relay.arrived && Math.hypot(relay.x - ship.x, relay.y - ship.y) < relay.radius + 46) {
    relay.arrived = true;
    relay.hidden = false;
    relay.revealed = true;
    if (state.emberRide && state.branchChoice === 'ember') {
      const toll = state.emberRide;
      const h = Math.round(toll.hullLost);
      const f = Math.round(toll.fuelGained);
      hud.toast('RELAY K REACHED — EMBER TOLL: HULL -' + h + ' · FUEL +' + f);
      addNote('Ember current: hull -' + h + ', fuel +' + f + ' → Relay K.');
    } else {
      hud.toast('RELAY K REACHED — the current carried you past the depot');
      addNote('Arrived at Relay K, carried by the Vela current.');
    }
  }
}

function applyHazards(dt) {
  const ship = state.ship;
  let dmg = 0;
  let hitShake = 0;
  for (const h of state.cluster.hazards) {
    const d = Math.hypot(h.x - ship.x, h.y - ship.y);
    if (h.kind === 'radiation' && d < h.radius) {
      const intensity = 1 - d / h.radius;
      dmg += 3.2 * intensity * dt;
      // radiation slingshot: nudge velocity along current heading
      const sp = Math.hypot(ship.vx, ship.vy) || 1;
      ship.vx += (ship.vx / sp) * 24 * intensity * dt;
      ship.vy += (ship.vy / sp) * 24 * intensity * dt;
      hitShake = Math.max(hitShake, 0.06 * intensity);
    } else if (h.kind === 'asteroid' && d < h.radius) {
      for (const rock of h.rocks) {
        const rx = h.x + rock.x;
        const ry = h.y + rock.y;
        const rd = Math.hypot(rx - ship.x, ry - ship.y);
        if (rd < rock.r + 12) {
          const impact = Math.min(1, Math.hypot(ship.vx, ship.vy) / 300);
          dmg += (6 + impact * 18) * dt * 4;
          // bounce
          const nx = (ship.x - rx) / (rd || 1);
          const ny = (ship.y - ry) / (rd || 1);
          ship.vx += nx * 40 * dt * 6;
          ship.vy += ny * 40 * dt * 6;
          hitShake = Math.max(hitShake, 0.5 * impact + 0.15);
        }
      }
    }
  }
  if (dmg > 0) {
    damageShip(ship, dmg, state.now);
    if (hitShake > 0) shakeCamera(renderer, hitShake * 0.4);
    if (state.now - (state._lastHurtSound || 0) > 0.5 && dmg > 0.4) {
      state._lastHurtSound = state.now;
      audio.damageThud();
    }
  }
}

function checkWormhole() {
  const ship = state.ship;
  for (const wh of state.cluster.wormholes) {
    if (wh.hidden) continue;
    if (Math.hypot(wh.x - ship.x, wh.y - ship.y) < wh.radius + 14) {
      if (state.now - (state._warpCooldown || 0) < 2) continue;
      const partner = state.cluster.wormholes.find((w) => w.id === wh.partner);
      if (!partner) continue;
      ship.x = partner.x;
      ship.y = partner.y;
      ship.trail.length = 0;
      partner.hidden = false;
      partner.revealed = true;
      state._warpCooldown = state.now + 2;
      audio.warp();
      shakeCamera(renderer, 0.8);
      hud.toast('WORMHOLE TRANSIT — ' + partner.name);
      addNote('Transited ' + wh.name + ' — a shortcut through the cluster.');
      updateCamera(renderer, ship, 1, 0);
      break;
    }
  }
}

function findNearbyDepot() {
  for (const d of state.cluster.depots) {
    if (Math.hypot(d.x - state.ship.x, d.y - state.ship.y) < d.radius + 70) return d;
  }
  return null;
}

// ---------------------------------------------------------------- discoveries

function resolveDiscovery(result) {
  const target = result.target;
  if (result.kind === 'planet' || result.kind === 'wreck' || result.kind === 'signal' || result.kind === 'relay') {
    const entry = {
      id: target.id,
      name: result.name,
      typeLabel: result.typeLabel,
      finding: result.finding,
      yield: result.yield,
      kind: result.kind,
      bonusText: result.bonusText || '',
      at: state.elapsed,
    };
    state.log.push(entry);
    state.data += result.yield;
    state.dataTotal += result.yield;

    if (result.bonusKind === 'upgrade' && result.bonusUpgrade) {
      applyUpgrade(state.ship, result.bonusUpgrade);
      addNote('Refit installed: ' + UPGRADE_LABELS[result.bonusUpgrade] + '.');
    }
    if (result.bonusKind === 'data' && result.bonusData) {
      state.data += result.bonusData;
      state.dataTotal += result.bonusData;
    }
    if (result.revealed) {
      addNote('Discovery revealed ' + result.revealed.name + ' on the chart.');
    }
    if (result.current) {
      addNote('Vela current mapped → Relay K revealed.');
      state._currentRevealedAt = state.elapsed;
    }
    if (result.kind === 'relay' && result.revealed) {
      addNote('Relay K surveyed → ' + result.revealed.name + ' shortcut opened.');
    }
    addNote('Catalogued ' + result.name + ' (+' + result.yield + ' data).');

    hud.setLog(state.log);
    hud.showCard(entry, () => { hud.hideCard(); });
    spawnDiscoveryBurst(renderer, target);
    shakeCamera(renderer, 0.25);
    audio.discoveryChime();
    state.scan.lastCompleted = entry;

    if (state.log.length >= DISCOVERY_TARGET && !state._catalogueDone) {
      state._catalogueDone = true;
      hud.toast('CATALOGUE COMPLETE — dock at the CORE BEACON');
      addNote('Catalogue complete. Set course for the Core Beacon.');
    }
  }
}

// ---------------------------------------------------------------- modes / overlays

function startGame() {
  hud.els.title.classList.remove('show');
  state.mode = 'play';
  audio.unlock();
  addNote('Launch: Kestrel-9 departed Kestrel Anchorage.');
}

function pauseGame() {
  if (state.mode !== 'play') return;
  state.mode = 'paused';
  hud.showPause(state);
}

function resumeGame() {
  hud.els.pause.classList.remove('show');
  hud.els.help.classList.remove('show');
  if (state.mode === 'paused') state.mode = 'play';
}

function toggleHelp() {
  if (hud.els.help.classList.contains('show')) {
    hud.els.help.classList.remove('show');
    if (state.mode === 'help') state.mode = 'paused';
    else if (state.mode === 'paused') hud.showPause(state);
    return;
  }
  hud.els.help.classList.add('show');
  hud.els.pause.classList.remove('show');
  if (state.mode === 'play') { state.mode = 'paused'; }
}

function openCodex() {
  if (state.mode === 'play') state.mode = 'codex';
  else if (state.mode === 'codex') { state.mode = 'play'; hud.els.codex.classList.remove('show'); return; }
  hud.showCodex(state, buildCodex(state.cluster, state.log));
}

function closeCodex() {
  hud.els.codex.classList.remove('show');
  if (state.mode === 'codex') state.mode = 'play';
}

function openMap() {
  if (state.mode === 'map') { closeMap(); return; }
  if (state.mode !== 'play') return;
  state.mode = 'map';
  document.body.classList.add('map-open');
  hud.showMap(state);
}

function closeMap() {
  hud.hideMap();
  document.body.classList.remove('map-open');
  if (state.mode === 'map') state.mode = 'play';
}

function openDepot() {
  const depot = state.nearDepot;
  if (!depot) return;
  state.mode = 'depot';
  state.ship.vx = 0;
  state.ship.vy = 0;
  const before = { fuel: state.ship.fuel, hull: state.ship.hull };
  state.ship.fuel = state.ship.maxFuel;
  repairShip(state.ship, 8);
  hud.toast('DOCKED — fuel topped off');
  if (state.ship.fuel > before.fuel || state.ship.hull > before.hull) addNote('Docked at ' + depot.name + ' — refuelled and patched.');
  audio.uiClick();
  hud.showDepot(state, depot, depotItems(), buyDepotItem, closeDepot);
  state._activeDepot = depot;
}

function closeDepot() {
  hud.els.depot.classList.remove('show');
  if (state.mode === 'depot') state.mode = 'play';
  state._activeDepot = null;
}

function depotItems() {
  const s = state.ship;
  return [
    { key: 'repair', name: 'HULL REPAIR', desc: 'Restore 40 integrity.', cost: 14, maxed: s.hull >= s.maxHull },
    { key: 'tank', name: 'AUX FUEL TANK', desc: '+45 fuel capacity.', cost: 30, maxed: s.maxFuel >= 120 + 45 * 3 },
    { key: 'scanner', name: 'DEEP SCANNER', desc: '+220 scan reach, faster sweep.', cost: 26, maxed: s.scannerRange >= 220 * 3 },
    { key: 'plating', name: 'HULL PLATING', desc: '+20 integrity, softer hazard hits.', cost: 34, maxed: s.hullPlating >= 3 },
    { key: 'thrust', name: 'VECTOR DRIVE', desc: '+thrust, leaner fuel burn.', cost: 32, maxed: s.thrustAccel >= 118 + 22 * 3 },
  ];
}

function buyDepotItem(idx) {
  if (state.mode !== 'depot') return;
  const items = depotItems();
  const it = items[idx];
  if (!it || it.maxed) return;
  if (state.data < it.cost) {
    hud.toast('NOT ENOUGH SURVEY DATA (' + it.cost + ' needed)');
    return;
  }
  state.data -= it.cost;
  audio.uiClick();
  if (it.key === 'repair') {
    repairShip(state.ship, 40);
    addNote('Bought hull repair at ' + (state._activeDepot ? state._activeDepot.name : 'depot') + '.');
  } else {
    applyUpgrade(state.ship, it.key);
    addNote('Bought ' + it.name + ' at ' + (state._activeDepot ? state._activeDepot.name : 'depot') + '.');
  }
  hud.showDepot(state, state._activeDepot, depotItems(), buyDepotItem, closeDepot);
}

function addNote(text) {
  state.notes.push(text);
  if (state.notes.length > 10) state.notes.shift();
}

function endGame(win, reason) {
  if (state.mode === 'end') return;
  state.mode = 'end';
  hud.hideCard();
  hud.hideMap();
  hud.els.codex.classList.remove('show');
  hud.els.depot.classList.remove('show');
  hud.showEnd(state, win);
  if (win) audio.discoveryChime();
  else audio.damageThud();
}

function restartRun(seed) {
  const newSeed = seed || state.cluster.seed;
  state.cluster = generateCluster(newSeed);
  state.ship = createShip(START.x, START.y);
  state.scan = createScanState();
  state.data = 0;
  state.log = [];
  state.notes = [];
  state.timeLeft = RUN_SECONDS;
  state.elapsed = 0;
  state.visitedSystems = 0;
  state.dataTotal = 0;
  state.mode = 'title';
  state._catalogueDone = false;
  state._outOfFuelWarned = false;
  state._currentRevealedAt = 0;
  state.ridingCurrent = false;
  state.ridingBranch = null;
  state.branchChoice = null;
  state.emberRide = null;
  visited.clear();
  renderer.particles.length = 0;
  renderer.bursts.length = 0;
  hud.setLog(state.log);
  hud.hideCard();
  hud.els.end.classList.remove('show');
  hud.els.pause.classList.remove('show');
  hud.els.codex.classList.remove('show');
  hud.els.depot.classList.remove('show');
  hud.els.help.classList.remove('show');
  hud.hideMap();
  hud.els.title.classList.add('show');
  hud.els.seedLabel.textContent = 'SEED ' + state.cluster.seed;
  updateCamera(renderer, state.ship, 1, 0);
  renderer.cam.x = state.ship.x;
  renderer.cam.y = state.ship.y;
  state.staged = false;
}

// ---------------------------------------------------------------- render

function renderFrame(dt) {
  const s = { ...state, dt };
  drawScene(renderer, s);
  if (state.mode === 'map') {
    drawClusterMap(renderer, state, { routeTo: state.cluster.beacon });
  }
}

function screenToWorldAngle(ship, mouse) {
  const cx = renderer.width / 2;
  const cy = renderer.height / 2;
  const dx = mouse.x - cx;
  const dy = mouse.y - cy;
  if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return ship.angle;
  return Math.atan2(dy, dx);
}

// ---------------------------------------------------------------- wiring

hud.els.seedLabel.textContent = 'SEED ' + state.cluster.seed;
hud.els.endSeed.textContent = 'SEED ' + state.cluster.seed;
hud.setLog(state.log);
updateCamera(renderer, state.ship, 1, 0);
renderer.cam.x = state.ship.x;
renderer.cam.y = state.ship.y;

document.getElementById('launchBtn').addEventListener('click', startGame);
document.getElementById('resumeBtn').addEventListener('click', resumeGame);
document.getElementById('restartBtn').addEventListener('click', () => { restartRun(); });
document.getElementById('pauseHelpBtn').addEventListener('click', () => {
  hud.els.pause.classList.remove('show');
  hud.els.help.classList.add('show');
});
document.getElementById('endRestart').addEventListener('click', () => { restartRun(); });
hud.els.muteBtn.addEventListener('click', () => {
  state.muted = !state.muted;
  audio.setMuted(state.muted);
  hud.els.muteBtn.textContent = state.muted ? 'SOUND OFF' : 'SOUND ON';
  audio.unlock();
});

document.getElementById('codex').addEventListener('click', (e) => {
  if (e.target.id === 'codex') closeCodex();
});
document.getElementById('depot').addEventListener('click', (e) => {
  if (e.target.id === 'depot') closeDepot();
});
document.getElementById('pause').addEventListener('click', (e) => {
  if (e.target.id === 'pause') resumeGame();
});
document.getElementById('help').addEventListener('click', (e) => {
  if (e.target.id === 'help') toggleHelp();
});

input.onPressed((code) => {
  if (state.mode === 'title') {
    if (code === 'Enter' || code === 'Space') startGame();
    return;
  }
  if (state.mode === 'end') {
    if (code === 'Enter' || code === 'Space') restartRun();
    return;
  }
  if (code === 'Escape') {
    if (state.mode === 'map') closeMap();
    else if (state.mode === 'codex') closeCodex();
    else if (state.mode === 'depot') closeDepot();
    else if (state.mode === 'paused') resumeGame();
    else if (state.mode === 'play') pauseGame();
    return;
  }
  if (code === 'KeyH') { toggleHelp(); return; }
  if (code === 'KeyP') {
    if (state.mode === 'play') pauseGame();
    else if (state.mode === 'paused') resumeGame();
    return;
  }
  if (state.mode === 'paused' || state.mode === 'help') return;
  if (code === 'KeyC' || code === 'KeyJ') { openCodex(); return; }
  if (code === 'Tab' || code === 'KeyM') { openMap(); return; }
  if (state.mode === 'map') { if (code === 'Tab' || code === 'KeyM') closeMap(); return; }
  if (code === 'KeyE') {
    if (state.mode === 'play' && state.nearDepot) openDepot();
    else if (state.mode === 'depot') closeDepot();
    return;
  }
  if (state.mode === 'depot' && /^Digit[1-9]$/.test(code)) {
    const idx = Number(code.slice(5)) - 1;
    buyDepotItem(idx);
  }
});

// ---------------------------------------------------------------- debug hook (screenshots only)

window.__farlight = {
  get state() { return state; },
  get renderer() { return renderer; },
  teleport(x, y) {
    state.ship.x = x;
    state.ship.y = y;
    state.ship.vx = 0;
    state.ship.vy = 0;
    state.ship.trail.length = 0;
    renderer.cam.x = x;
    renderer.cam.y = y;
    updateCamera(renderer, state.ship, 1, 0);
    renderer.cam.x = x;
    renderer.cam.y = y;
  },
  /** Put the ship at (x,y) facing `angle`, with the camera framed so the ship sits off-centre. */
  stage(x, y, angle, biasX = 0, biasY = 0) {
    state.ship.x = x;
    state.ship.y = y;
    state.ship.vx = 0;
    state.ship.vy = 0;
    state.ship.angle = angle;
    state.ship.trail.length = 0;
    renderer.cam.x = x;
    renderer.cam.y = y;
    renderer.cam.biasX = biasX;
    renderer.cam.biasY = biasY;
    renderer.cam.lock = true;
    updateCamera(renderer, state.ship, 1, 0);
  },
  setCameraBias(bx, by) { renderer.cam.biasX = bx; renderer.cam.biasY = by; },
  setCameraLock(on) { renderer.cam.lock = !!on; },
  setThrust(on) { state.debugThrust = !!on; },
  /** Seed a ready-made thrust plume + trail behind the ship so a still frame shows motion. */
  seedTrail(count = 40, spread = 0.55) {
    const ship = state.ship;
    const back = ship.angle + Math.PI;
    for (let i = 0; i < count; i++) {
      const d = 30 + (i / count) * 230 + Math.random() * 18;
      const jitter = (Math.random() - 0.5) * spread * (1 + i * 0.05);
      renderer.particles.push({
        x: ship.x + Math.cos(back + jitter) * d,
        y: ship.y + Math.sin(back + jitter) * d,
        vx: Math.cos(back + jitter) * (90 + Math.random() * 120),
        vy: Math.sin(back + jitter) * (90 + Math.random() * 120),
        life: 0.55 + Math.random() * 0.45,
        decay: 0.9 + Math.random() * 0.7,
        r: 2.4 + Math.random() * 3.8,
        hot: Math.random() < 0.62,
      });
    }
  },
  setFuel(n) { state.ship.fuel = Math.max(0, Math.min(state.ship.maxFuel, n)); },
  setHull(n) { state.ship.hull = Math.max(0, Math.min(state.ship.maxHull, n)); },
  setData(n) { state.data = n; },
  setTime(sec) { state.timeLeft = sec; },
  grantDiscovery(id) {
    const target = state.cluster.scanTargets.find((t) => t.id === id) ||
      state.cluster.planets.find((p) => p.name === id) ||
      state.cluster.sites.find((s) => s.id === id);
    if (!target) return null;
    if (target.hidden) { target.hidden = false; target.revealed = true; }
    target.scanned = true;
    const entry = {
      id: target.id,
      name: target.name,
      typeLabel: target.label || target.kind.toUpperCase(),
      finding: target.finding || 'A curious find on the survey sweep.',
      yield: target.yield || 15,
      kind: target.kind,
      at: state.elapsed,
    };
    state.log.push(entry);
    state.data += entry.yield;
    state.dataTotal += entry.yield;
    hud.setLog(state.log);
    addNote('Catalogued ' + entry.name + ' (+' + entry.yield + ' data).');
    return entry;
  },
  showCardFor(id) {
    const entry = state.log.find((e) => e.id === id) || state.log[state.log.length - 1];
    if (entry) hud.showCard(entry);
    return entry;
  },
  start() { startGame(); },
  openCodex() { hud.showCodex(state, buildCodex(state.cluster, state.log)); state.mode = 'codex'; },
  openMap() { state.mode = 'map'; document.body.classList.add('map-open'); hud.showMap(state); },
  openDepot() { if (state.nearDepot) openDepot(); },
  pause() { pauseGame(); },
  nearestPlanetOfType(type) {
    let best = null;
    let bd = Infinity;
    for (const p of state.cluster.planets) {
      if (type && p.type !== type) continue;
      const d = Math.hypot(p.x - state.ship.x, p.y - state.ship.y);
      if (d < bd) { bd = d; best = p; }
    }
    return best;
  },
  planetById(id) { return state.cluster.planets.find((p) => p.id === id) || null; },
  planetList() { return state.cluster.planets.map((p) => ({ id: p.id, name: p.name, type: p.type, x: p.x, y: p.y, scanned: p.scanned })); },
  logged() { return state.log.length; },
  beginScan(id) {
    const p = this.planetById(id) || state.cluster.planets[0];
    state.scan.target = p;
    state.scan.active = true;
    state.scan.progress = 0.45;
    state.mode = 'play';
  },
  setScanProgress(v) { state.scan.progress = v; state.scan.active = true; },
  catalogue() {
    for (const p of state.cluster.planets) {
      if (state.log.length >= 12) break;
      if (p.scanned) continue;
      this.grantDiscovery(p.id);
    }
  },
};

// ensure the title screen is shown with correct seed
hud.els.seedLabel.textContent = 'SEED ' + state.cluster.seed;

requestAnimationFrame((t) => {
  last = t;
  frame(t);
});
