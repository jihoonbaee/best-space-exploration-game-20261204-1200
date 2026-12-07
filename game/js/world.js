export const WORLD = { width: 6400, height: 4000 };
export const START = { x: 1250, y: 2100 };
export const SITES = {
  kestrel: { x: 1700, y: 2050 },
  depot: { x: 1850, y: 1750 },
  relay: { x: 3320, y: 2380 },
  reef: { x: 3500, y: 3300 },
  ice: { x: 2200, y: 520 },
  wreck: { x: 4380, y: 1520 },
  core: { x: 5200, y: 2200 },
};
export const VELA = {
  ax: 1990, ay: 2140,
  bx: 3320, by: 2380,
  width: 140,
};
export const ION_SHOAL = { x: 2660, y: 2260, radius: 155 };
const ROMAN = ['I', 'II', 'III'];
export function hashSeed(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
export function makeRng(seed) {
  let a = seed >>> 0;
  return function rng() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function generateCluster(seedString = 'vela-01') {
  const seed = hashSeed(String(seedString));
  const rng = makeRng(seed);
  const kestrel = {
    id: 'kestrel',
    kind: 'planet',
    systemId: 'sys-kestrel',
    systemName: 'KESTREL',
    name: 'KESTREL',
    type: 'ringed',
    label: 'RINGED WORLD',
    x: SITES.kestrel.x,
    y: SITES.kestrel.y,
    radius: 255,
    ringTilt: -0.18,
    seed: 4711,
    yield: 0,
    finding: 'Ionised wake curls off the ring plane: a one-way gravity current, charted.',
    scanned: false,
    hidden: false,
    revealed: true,
    mapsCurrent: true,
    bonus: null,
  };
  const lumen = {
    id: 'lumen',
    kind: 'planet',
    systemId: 'sys-reef',
    systemName: 'LUMEN REEF',
    name: 'LUMEN REEF',
    type: 'reef',
    label: 'TERRACOTTA SHELF',
    x: SITES.reef.x,
    y: SITES.reef.y,
    radius: 238,
    ringTilt: 0.1,
    seed: 8821,
    yield: 0,
    finding: 'A bright shelf of rust and cyan coral. A biological key is down in the reef.',
    scanned: false,
    hidden: false,
    revealed: true,
    mapsCurrent: false,
    bonus: null,
  };
  const coreShell = {
    id: 'core-shell',
    kind: 'planet',
    systemId: 'sys-core',
    systemName: 'CORE SHELL',
    name: 'CORE SHELL',
    type: 'volcanic',
    label: 'FRACTURED SHELL',
    x: 5320,
    y: 1840,
    radius: 330,
    ringTilt: 0.1,
    seed: 3391,
    yield: 0,
    finding: 'A cracked world. The Core Beacon hangs in its failing gravity well.',
    scanned: false,
    hidden: false,
    revealed: true,
    mapsCurrent: false,
    bonus: null,
  };
  const depot = {
    id: 'depot-k12',
    kind: 'depot',
    name: 'DEPOT K-12',
    x: SITES.depot.x,
    y: SITES.depot.y,
    radius: 44,
    revealed: true,
    hidden: false,
    docked: false,
  };
  const relayK = {
    id: 'relay-k',
    kind: 'relay',
    name: 'RELAY K',
    x: SITES.relay.x,
    y: SITES.relay.y,
    radius: 30,
    hidden: true,
    revealed: false,
    yield: 0,
    finding: 'A broken ring station at the current mouth. Its refit cradle still has power.',
    label: 'RELAY STATION',
    scanned: false,
    arrived: false,
  };
  const iceWell = {
    id: 'ice-well',
    kind: 'cache',
    name: 'ICE WELL',
    x: SITES.ice.x,
    y: SITES.ice.y,
    radius: 34,
    hidden: false,
    revealed: true,
    collected: false,
    yield: 0,
    label: 'FUEL CACHE',
  };
  const wreck = {
    id: 'wreck-long-winter',
    kind: 'wreck',
    name: 'WRECK LONG WINTER',
    x: SITES.wreck.x,
    y: SITES.wreck.y,
    radius: 34,
    hidden: false,
    revealed: true,
    salvaged: false,
    yield: 20,
    finding: 'A hauler split along its spine. Survey data survives in the black box.',
    label: 'DERELICT',
    scanned: false,
  };
  const beacon = {
    id: 'beacon',
    kind: 'beacon',
    name: 'CORE BEACON',
    x: SITES.core.x,
    y: SITES.core.y,
    radius: 78,
    revealed: true,
    hidden: false,
    online: false,
  };
  const current = {
    id: 'vela',
    kind: 'current',
    name: 'VELA CURRENT',
    ax: VELA.ax, ay: VELA.ay,
    bx: VELA.bx, by: VELA.by,
    width: VELA.width,
    dirX: (VELA.bx - VELA.ax) / Math.hypot(VELA.bx - VELA.ax, VELA.by - VELA.ay),
    dirY: (VELA.by - VELA.ay) / Math.hypot(VELA.bx - VELA.ax, VELA.by - VELA.ay),
    length: Math.hypot(VELA.bx - VELA.ax, VELA.by - VELA.ay),
    revealed: false,
    mouthLit: 0,
  };
  const ionShoal = {
    id: 'ion-shoal',
    kind: 'ionshoal',
    name: 'ION SHOALS',
    label: 'HULL HAZARD',
    x: ION_SHOAL.x,
    y: ION_SHOAL.y,
    radius: ION_SHOAL.radius,
    damageRate: 34,
    revealed: false,
    hidden: false,
  };
  const systems = [
    { id: 'sys-kestrel', name: 'KESTREL', x: SITES.kestrel.x, y: SITES.kestrel.y, planets: [kestrel] },
    { id: 'sys-depot', name: 'DEPOT K-12', x: SITES.depot.x, y: SITES.depot.y, planets: [] },
    { id: 'sys-relay', name: 'RELAY K', x: SITES.relay.x, y: SITES.relay.y, planets: [] },
    { id: 'sys-reef', name: 'LUMEN REEF', x: SITES.reef.x, y: SITES.reef.y, planets: [lumen] },
    { id: 'sys-ice', name: 'ICE WELL', x: SITES.ice.x, y: SITES.ice.y, planets: [] },
    { id: 'sys-wreck', name: 'LONG WINTER', x: SITES.wreck.x, y: SITES.wreck.y, planets: [] },
    { id: 'sys-core', name: 'CORE BEACON', x: SITES.core.x, y: SITES.core.y, planets: [] },
  ];
  const sites = [depot, relayK, iceWell, wreck];
  const cluster = {
    seed: String(seedString),
    seedHash: seed,
    systems,
    planets: [kestrel, lumen, coreShell],
    sites,
    scanTargets: [kestrel],
    depots: [depot],
    hazards: [ionShoal],
    wormholes: [],
    currents: [current],
    revealedCount: 0,
    bounds: { x: 0, y: 0, w: WORLD.width, h: WORLD.height },
    beacon,
    current,
    ionShoal,
    relayK,
    reef: lumen,
    depot,
    iceWell,
    wreck,
    kestrel,
  };
  cluster.sky = buildSky(rng, seed);
  return cluster;
}
function buildSky(rng, seed) {
  const NEB_COLORS = [
    ['#1b3a6b', '#0a1733'], ['#3a1b52', '#12081f'], ['#0f4a4a', '#04181c'],
    ['#4a2a12', '#160a04'], ['#123a5e', '#050f1c'], ['#2a1550', '#0a0418'],
  ];
  const nebulae = [];
  for (let i = 0; i < 18; i++) {
    const c = NEB_COLORS[i % NEB_COLORS.length];
    nebulae.push({
      x: rng() * WORLD.width,
      y: rng() * WORLD.height,
      r: 800 + rng() * 1700,
      color: c[0], inner: c[1],
      alpha: 0.18 + rng() * 0.16,
      phase: rng() * Math.PI * 2,
    });
  }
  const WASH_LAYOUT = [
    { ax: 0.24, ay: 0.3, r: 0.58, color: '#1b3a6b', inner: '#0a1733', alpha: 0.22, phase: 0.6 },
    { ax: 0.78, ay: 0.6, r: 0.54, color: '#3a1b52', inner: '#12081f', alpha: 0.2, phase: 2.1 },
    { ax: 0.52, ay: 0.48, r: 0.46, color: '#0f4a4a', inner: '#04181c', alpha: 0.16, phase: 4.0 },
    { ax: 0.6, ay: 0.18, r: 0.4, color: '#4a2a12', inner: '#160a04', alpha: 0.12, phase: 5.3 },
    { ax: 0.34, ay: 0.8, r: 0.38, color: '#123a5e', inner: '#050f1c', alpha: 0.14, phase: 1.4 },
    { ax: 0.12, ay: 0.52, r: 0.36, color: '#2a1550', inner: '#0a0418', alpha: 0.13, phase: 3.2 },
  ];
  const BG_LAYOUT = [
    { ax: 0.17, ay: 0.36, r: 118, type: 'ringed', alpha: 0.22 },
    { ax: 0.83, ay: 0.24, r: 92, type: 'gas', alpha: 0.2 },
    { ax: 0.41, ay: 0.82, r: 78, type: 'ice', alpha: 0.16 },
    { ax: 0.72, ay: 0.72, r: 54, type: 'rocky', alpha: 0.13 },
    { ax: 0.9, ay: 0.5, r: 34, type: 'volcanic', alpha: 0.15 },
    { ax: 0.08, ay: 0.62, r: 42, type: 'ocean', alpha: 0.13 },
  ];
  return {
    starSeed: (seed ^ 0x9e3779b9) >>> 0,
    nebulae,
    nebulaWashes: WASH_LAYOUT.map((w) => ({ ...w })),
    backgroundPlanets: BG_LAYOUT.map((bg) => ({ ...bg, seed: Math.floor(rng() * 1e9) })),
  };
}
export function currentAt(cluster, x, y) {
  const c = cluster.current;
  if (!c || !c.revealed) return null;
  const dx = c.bx - c.ax;
  const dy = c.by - c.ay;
  const len2 = dx * dx + dy * dy || 1;
  let t = ((x - c.ax) * dx + (y - c.ay) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  const px = c.ax + dx * t;
  const py = c.ay + dy * t;
  const d = Math.hypot(x - px, y - py);
  if (d > c.width) return null;
  return { t, d, strength: 1 - d / c.width };
}
export function findScanTarget(cluster, ship, rangeBonus = 0) {
  let best = null;
  let bestD = Infinity;
  for (const t of cluster.scanTargets) {
    if (t.scanned || t.hidden) continue;
    const reach = t.radius + 170 + rangeBonus;
    const d = Math.hypot(t.x - ship.x, t.y - ship.y);
    if (d <= reach && d < bestD) {
      best = t;
      bestD = d;
    }
  }
  return best;
}
export function findNearbySite(cluster, ship, range = 110) {
  let best = null;
  let bestD = Infinity;
  const all = [cluster.depot, cluster.relayK, cluster.iceWell, cluster.wreck, cluster.beacon];
  for (const s of all) {
    if (!s || s.hidden) continue;
    const d = Math.hypot(s.x - ship.x, s.y - ship.y);
    if (d < s.radius + range && d < bestD) {
      best = s;
      bestD = d;
    }
  }
  return best;
}
export function siteLabel(site) {
  if (!site) return '';
  if (site.kind === 'planet') return site.label || 'PLANET';
  if (site.kind === 'depot') return 'FUEL DEPOT';
  if (site.kind === 'relay') return 'RELAY STATION';
  if (site.kind === 'cache') return 'FUEL CACHE';
  if (site.kind === 'wreck') return 'DERELICT';
  if (site.kind === 'beacon') return 'CORE BEACON';
  return site.kind.toUpperCase();
}
