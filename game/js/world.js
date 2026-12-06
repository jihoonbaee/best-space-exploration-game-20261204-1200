// Seeded procedural star cluster: star systems, planets, hazards, depots, the Core Beacon.
// Pure data generation with a deterministic PRNG so a seed (?seed=) always yields the same cluster.

export const WORLD = { width: 14000, height: 10000 };

const SYSTEM_PREFIX = [
  'Ae', 'Va', 'Thal', 'Or', 'Kep', 'Ny', 'Ser', 'Cyr', 'Hel', 'Mor', 'Zan', 'Ith',
  'Vel', 'Ur', 'Oph', 'Lyr', 'Dra', 'Cal', 'Pyr', 'Tho', 'Ery', 'Syl', 'Mar', 'Nex',
  'Astra', 'Cor', 'Eos', 'Fen', 'Gal', 'Hal', 'Iri', 'Jun', 'Kir', 'Lum', 'Mira', 'Ner',
];
const SYSTEM_SUFFIX = ['ra', 'ris', 'os', 'ion', 'ea', 'um', 'ar', 'eth', 'ys', 'a', 'or', 'is', 'une', 'ath', 'ix', 'ova'];

const ROMAN = ['I', 'II', 'III', 'IV'];

export const PLANET_TYPES = {
  rocky: {
    label: 'ROCKY',
    base: 14,
    colors: ['#8a7f74', '#b3a28f', '#3f3833'],
    findings: [
      'Impact-glass plains hide seams of rare lanthanides.',
      'A dead world of black basalt and one iron sea.',
      'Fossil riverbeds trace a vanished atmosphere.',
      'Crustal fractures glow faintly with trapped heat.',
      'Magnetic dust forms slow spirals across the equator.',
    ],
  },
  ocean: {
    label: 'OCEAN',
    base: 16,
    colors: ['#2d6fa8', '#63c6e0', '#3f8f6a'],
    findings: [
      'Shallow seas teem with bioluminescent plankton blooms.',
      'Storm belts churn a world of warm, mineral-rich water.',
      'A single superocean rings a drowned volcanic ridge.',
      'Island chains exhale sulphur into a turquoise sky.',
      'Tidal ice grinds along the northern shelf.',
    ],
  },
  gas: {
    label: 'GAS GIANT',
    base: 12,
    colors: ['#c98f4e', '#e7c98e', '#8a5a3a'],
    findings: [
      'Banded storms older than the survey service itself.',
      'A hot spot radiates in the upper cloud deck.',
      'Ring lightning flickers between latitudinal jets.',
      'Metallic hydrogen hums beneath the visible bands.',
      'A great oval storm has raged for centuries.',
    ],
  },
  ice: {
    label: 'ICE',
    base: 13,
    colors: ['#bfe3f2', '#7fb4cc', '#e8f7ff'],
    findings: [
      'Cryovolcanoes vent nitrogen into a thin haze.',
      'A cracked shell of ice floats on a dark ocean.',
      'Frozen methane dunes migrate under weak winds.',
      'A bright polar cap reflects the cluster far sun.',
      'Geysers punch through the southern ice shelf.',
    ],
  },
  volcanic: {
    label: 'VOLCANIC',
    base: 18,
    colors: ['#3a2320', '#ff6a3d', '#7a2f22'],
    findings: [
      'Lava seas glow through a permanent ash twilight.',
      'Tidal heating drives chains of active calderas.',
      'A sulphur haze crackles with static discharge.',
      'Fresh basalt floods an ancient impact basin.',
      'Magma tubes vent glowing plumes into vacuum.',
    ],
  },
  ringed: {
    label: 'RINGED GIANT',
    base: 20,
    colors: ['#b98a5e', '#f0d6a8', '#6b4a33'],
    findings: [
      'A broad ice ring shepherds a hidden shepherd moon.',
      'Ring material glitters with captured comet dust.',
      'A gap in the rings marks an unseen moonlet.',
      'The ring plane casts a thin shadow across cloud tops.',
      'Ice boulders grind together in the outer ring.',
    ],
  },
};

const WRECK_FINDINGS = [
  'A hauler bridge, frozen mid-distress call.',
  'Cargo pods still warm from a failed reactor.',
  'The crew left a survey beacon running for decades.',
  'Hull plating etched by micrometeorites and time.',
];
const SIGNAL_FINDINGS = [
  'A repeating pulse, older than any known colony.',
  'A tight-beam carrier wave with no sender.',
  'Triangulated source: a drifting navigation buoy.',
  'A voice loop counting down to a date long past.',
];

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

export function generateCluster(seedString) {
  const seed = hashSeed(String(seedString));
  const rng = makeRng(seed);
  const usedNames = new Set();
  const cluster = {
    seed: String(seedString),
    seedHash: seed,
    systems: [],
    planets: [],
    sites: [],
    scanTargets: [],
    depots: [],
    hazards: [],
    wormholes: [],
    currents: [],
    routeReveal: 0,
    revealedCount: 0,
    bounds: { x: 0, y: 0, w: WORLD.width, h: WORLD.height },
  };

  const nameSystem = () => {
    for (let tries = 0; tries < 40; tries++) {
      const p = SYSTEM_PREFIX[Math.floor(rng() * SYSTEM_PREFIX.length)];
      const s = SYSTEM_SUFFIX[Math.floor(rng() * SYSTEM_SUFFIX.length)];
      const name = p + s;
      if (!usedNames.has(name)) {
        usedNames.add(name);
        return name;
      }
    }
    return 'Unnamed ' + usedNames.size;
  };

  // --- star systems: start near the entrance, spread the rest by best-candidate sampling ---
  const inset = 1000;
  const start = { x: 1550, y: 5350 };
  const systemPoints = [start];
  const candidates = 700;
  for (let i = 1; i < 40; i++) {
    let best = null;
    let bestDist = -1;
    for (let c = 0; c < candidates; c++) {
      const x = inset + rng() * (WORLD.width - inset * 2);
      const y = inset + rng() * (WORLD.height - inset * 2);
      let nearest = Infinity;
      for (const p of systemPoints) {
        const d = Math.hypot(p.x - x, p.y - y);
        if (d < nearest) nearest = d;
      }
      // keep clear of the Core Beacon
      const bd = Math.hypot(13200 - x, 4600 - y);
      if (bd < 900) nearest = 0;
      if (nearest > bestDist) {
        bestDist = nearest;
        best = { x, y };
      }
    }
    systemPoints.push(best);
  }

  const beacon = {
    id: 'beacon',
    kind: 'beacon',
    name: 'CORE BEACON',
    x: 13200,
    y: 4600,
    radius: 62,
    revealed: true,
    hidden: false,
  };
  cluster.beacon = beacon;

  let pid = 0;
  for (let si = 0; si < systemPoints.length; si++) {
    const sp = systemPoints[si];
    const name = si === 0 ? 'Kestrel Anchorage' : nameSystem();
    const system = {
      id: 'sys' + si,
      name,
      x: sp.x,
      y: sp.y,
      planets: [],
      visited: false,
    };

    const count = 1 + Math.floor(rng() * 3);
    const baseAngle = rng() * Math.PI * 2;
    for (let k = 0; k < count; k++) {
      const ang = baseAngle + (k * Math.PI * 2) / count + (rng() - 0.5) * 0.6;
      const dist = 170 + rng() * 220;
      const types = ['rocky', 'ocean', 'gas', 'ice', 'volcanic', 'ringed'];
      let type = types[Math.floor(rng() * types.length)];
      if (si === 0) type = k === 0 ? 'ringed' : type;
      const radius =
        type === 'ringed' ? 82 + rng() * 34 :
        type === 'gas' ? 64 + rng() * 26 :
        type === 'ocean' ? 46 + rng() * 22 :
        type === 'volcanic' ? 40 + rng() * 18 :
        34 + rng() * 20;
      const info = PLANET_TYPES[type];
      const yieldAmt = Math.round(info.base + rng() * 9);
      const finding = info.findings[Math.floor(rng() * info.findings.length)];
      let px = sp.x + Math.cos(ang) * dist;
      let py = sp.y + Math.sin(ang) * dist;
      // The starting sector is arranged the same way for every seed: one ringed world sits
      // due east of Kestrel Anchorage and is the discovery that maps the Vela current.
      if (si === 0 && k === 0) {
        px = sp.x + 330;
        py = sp.y - 20;
      }
      const planet = {
        id: 'p' + pid,
        kind: 'planet',
        systemId: system.id,
        systemName: name,
        name: name + ' ' + ROMAN[k % ROMAN.length],
        type,
        label: info.label,
        x: px,
        y: py,
        radius,
        ringTilt: (rng() - 0.5) * 0.5,
        seed: Math.floor(rng() * 1e9),
        yield: yieldAmt,
        finding,
        scanned: false,
        hidden: false,
        revealed: true,
        bonus: null,
      };
      system.planets.push(planet);
      cluster.planets.push(planet);
      cluster.scanTargets.push(planet);
      pid++;
    }
    cluster.systems.push(system);
  }

  // --- special sites ---
  const freeSpot = (minFromSystems, minFromOthers) => {
    for (let tries = 0; tries < 200; tries++) {
      const x = 700 + rng() * (WORLD.width - 1400);
      const y = 700 + rng() * (WORLD.height - 1400);
      if (Math.hypot(x - beacon.x, y - beacon.y) < 700) continue;
      let ok = true;
      for (const s of cluster.systems) {
        if (Math.hypot(s.x - x, s.y - y) < minFromSystems) { ok = false; break; }
      }
      if (!ok) continue;
      for (const s of cluster.sites) {
        if (Math.hypot(s.x - x, s.y - y) < minFromOthers) { ok = false; break; }
      }
      if (ok) return { x, y };
    }
    return { x: 700 + rng() * (WORLD.width - 1400), y: 700 + rng() * (WORLD.height - 1400) };
  };

  const DEPOT_CALLSIGNS = ['K-12', 'HALO', 'TENDER', 'MAST', 'LANTERN', 'CACHE', 'RELAY', 'VIGIL'];
  for (let i = 0; i < 8; i++) {
    const spot = freeSpot(560, 420);
    const depot = {
      id: 'depot' + i,
      kind: 'depot',
      name: 'DEPOT ' + DEPOT_CALLSIGNS[i],
      x: spot.x,
      y: spot.y,
      radius: 44,
      revealed: true,
      hidden: false,
      docked: false,
    };
    cluster.sites.push(depot);
    cluster.depots.push(depot);
  }

  const HULL_NAMES = ['Pale Lumen', 'Orison', 'Meridian', 'Quiet Hand', 'Sundog', 'Tessellate', 'Long Winter'];
  for (let i = 0; i < 7; i++) {
    const spot = freeSpot(520, 360);
    const wreck = {
      id: 'wreck' + i,
      kind: 'wreck',
      name: 'WRECK OF THE ' + HULL_NAMES[i].toUpperCase(),
      x: spot.x,
      y: spot.y,
      radius: 26,
      hidden: true,
      revealed: false,
      yield: 22 + Math.floor(rng() * 10),
      finding: WRECK_FINDINGS[i % WRECK_FINDINGS.length],
      label: 'DERELICT',
      scanned: false,
    };
    cluster.sites.push(wreck);
    cluster.scanTargets.push(wreck);
  }

  for (let i = 0; i < 7; i++) {
    const spot = freeSpot(520, 360);
    const signal = {
      id: 'signal' + i,
      kind: 'signal',
      name: 'SIGNAL ' + String.fromCharCode(65 + i) + '-' + (100 + Math.floor(rng() * 900)),
      x: spot.x,
      y: spot.y,
      radius: 22,
      hidden: true,
      revealed: false,
      yield: 18 + Math.floor(rng() * 10),
      finding: SIGNAL_FINDINGS[i % SIGNAL_FINDINGS.length],
      label: 'SIGNAL SOURCE',
      scanned: false,
    };
    cluster.sites.push(signal);
    cluster.scanTargets.push(signal);
  }

  for (let i = 0; i < 9; i++) {
    const spot = freeSpot(480, 300);
    const rad = 120 + rng() * 130;
    cluster.sites.push({
      id: 'rad' + i,
      kind: 'radiation',
      name: 'RADIATION BELT',
      x: spot.x,
      y: spot.y,
      radius: rad,
      revealed: true,
      hidden: false,
    });
    cluster.hazards.push(cluster.sites[cluster.sites.length - 1]);
  }

  for (let i = 0; i < 11; i++) {
    const spot = freeSpot(480, 320);
    const rad = 100 + rng() * 110;
    const rocks = [];
    for (let r = 0; r < 16; r++) {
      const a = rng() * Math.PI * 2;
      const d = rng() * rad * 0.85;
      rocks.push({ x: Math.cos(a) * d, y: Math.sin(a) * d, r: 4 + rng() * 12, spin: rng() * 6 });
    }
    const field = {
      id: 'rock' + i,
      kind: 'asteroid',
      name: 'ASTEROID FIELD',
      x: spot.x,
      y: spot.y,
      radius: rad,
      rocks,
      revealed: true,
      hidden: false,
    };
    cluster.sites.push(field);
    cluster.hazards.push(field);
  }

  // --- hidden wormhole pair: a genuine shortcut, revealed by some discoveries ---
  const whA = freeSpot(600, 500);
  const whB = freeSpot(600, 500);
  const wh1 = {
    id: 'wormhole1', kind: 'wormhole', name: 'WORMHOLE THETA', x: whA.x, y: whA.y,
    radius: 34, hidden: true, revealed: false, partner: 'wormhole2',
  };
  const wh2 = {
    id: 'wormhole2', kind: 'wormhole', name: 'WORMHOLE THETA-EXIT', x: whB.x, y: whB.y,
    radius: 34, hidden: true, revealed: false, partner: 'wormhole1',
  };
  cluster.sites.push(wh1, wh2);
  cluster.wormholes.push(wh1, wh2);

  // --- discovery bonuses, deterministic: some planets hide an upgrade or a site reveal ---
  const upgradeCycle = ['tank', 'scanner', 'plating', 'thrust'];
  let upgradeIdx = 0;
  let revealIdx = 0;
  for (let i = 0; i < cluster.planets.length; i++) {
    const p = cluster.planets[i];
    if (i % 7 === 3) {
      p.bonus = { kind: 'upgrade', upgrade: upgradeCycle[upgradeIdx % upgradeCycle.length] };
      upgradeIdx++;
    } else if (i % 11 === 6) {
      p.bonus = { kind: 'reveal', site: 'hidden' };
      revealIdx++;
    } else if (i % 5 === 2) {
      p.bonus = { kind: 'data', amount: 8 + Math.floor(rng() * 12) };
    }
  }
  cluster.revealIdx = revealIdx;

  // --- background sky: starfield seeds and nebula washes ---
  cluster.sky = {
    starSeed: (seed ^ 0x9e3779b9) >>> 0,
    nebulae: [],
    backgroundPlanets: [],
  };
  const NEB_COLORS = [
    ['#1b3a6b', '#0a1733'], ['#3a1b52', '#12081f'], ['#0f4a4a', '#04181c'],
    ['#4a2a12', '#160a04'], ['#123a5e', '#050f1c'], ['#2a1550', '#0a0418'],
    ['#0c3b52', '#031018'],
  ];
  for (let i = 0; i < 22; i++) {
    const c = NEB_COLORS[i % NEB_COLORS.length];
    cluster.sky.nebulae.push({
      x: rng() * WORLD.width,
      y: rng() * WORLD.height,
      r: 900 + rng() * 2100,
      color: c[0],
      inner: c[1],
      alpha: 0.2 + rng() * 0.18,
      phase: rng() * Math.PI * 2,
    });
  }

  // always-in-frame soft washes: screen-anchored so the centre of the frame never reads empty
  const WASH_LAYOUT = [
    { ax: 0.24, ay: 0.3, r: 0.58, color: '#1b3a6b', inner: '#0a1733', alpha: 0.22, phase: 0.6 },
    { ax: 0.78, ay: 0.6, r: 0.54, color: '#3a1b52', inner: '#12081f', alpha: 0.2, phase: 2.1 },
    { ax: 0.52, ay: 0.48, r: 0.46, color: '#0f4a4a', inner: '#04181c', alpha: 0.16, phase: 4.0 },
    { ax: 0.6, ay: 0.18, r: 0.4, color: '#4a2a12', inner: '#160a04', alpha: 0.12, phase: 5.3 },
    { ax: 0.34, ay: 0.8, r: 0.38, color: '#123a5e', inner: '#050f1c', alpha: 0.14, phase: 1.4 },
    { ax: 0.12, ay: 0.52, r: 0.36, color: '#2a1550', inner: '#0a0418', alpha: 0.13, phase: 3.2 },
    { ax: 0.9, ay: 0.28, r: 0.34, color: '#0c3b52', inner: '#031018', alpha: 0.12, phase: 0.9 },
    { ax: 0.68, ay: 0.86, r: 0.32, color: '#1b3a6b', inner: '#0a1733', alpha: 0.11, phase: 2.7 },
  ];
  cluster.sky.nebulaWashes = WASH_LAYOUT.map((w) => ({ ...w }));

  // distant background planets: soft scenery anchored in frame with a slow parallax drift
  const BG_LAYOUT = [
    { ax: 0.17, ay: 0.36, r: 118, type: 'ringed', alpha: 0.3 },
    { ax: 0.83, ay: 0.24, r: 92, type: 'gas', alpha: 0.26 },
    { ax: 0.41, ay: 0.82, r: 78, type: 'ice', alpha: 0.22 },
    { ax: 0.72, ay: 0.72, r: 54, type: 'rocky', alpha: 0.16 },
    { ax: 0.9, ay: 0.5, r: 34, type: 'volcanic', alpha: 0.18 },
    { ax: 0.08, ay: 0.62, r: 42, type: 'ocean', alpha: 0.16 },
    { ax: 0.62, ay: 0.12, r: 26, type: 'rocky', alpha: 0.14 },
    { ax: 0.3, ay: 0.14, r: 20, type: 'ice', alpha: 0.12 },
    { ax: 0.94, ay: 0.84, r: 30, type: 'gas', alpha: 0.14 },
  ];
  for (const bg of BG_LAYOUT) {
    cluster.sky.backgroundPlanets.push({
      ...bg,
      seed: Math.floor(rng() * 1e9),
    });
  }

  addStartingSector(cluster);

  return cluster;
}

// ---------------------------------------------------------------- starting sector
// A fixed, seed-independent opening: Kestrel Anchorage, the ringed world that scans into the Vela
// current, one depot one branch away, and Relay K at the current's far mouth. Every seed opens
// with the same readable decision, which keeps the tutorial beat and the cover shot honest.

export const START = { x: 1550, y: 5350 };
export const START_DEPOT_POS = { x: 2460, y: 5150 };
export const RELAY_K_POS = { x: 3380, y: 5620 };
export const VELA = {
  ax: 2100, ay: 5380,   // mouth (lights up once scanned)
  bx: 3380, by: 5620,   // far end, alongside Relay K
  width: 150,
};
// The risky twin of the Vela current: a hotter, lower corridor that scorches the hull while its
// ion scoop tops up the tank. Both mouths open on the same scan, so the branch is the player's.
export const EMBER = {
  ax: 2040, ay: 5520,
  bx: 3330, by: 5650,
  width: 105,
  hullDrain: 8.5,       // hull/s at full spine strength
  fuelScoop: 7.5,       // fuel/s at full spine strength (capped by the tank)
};

function addStartingSector(cluster) {
  // Prompt world: the ringed planet due east of spawn is always the current's chart key.
  const prompt = cluster.planets.find((p) => p.systemId === 'sys0');
  if (prompt) {
    prompt.mapsCurrent = true;
    prompt.name = 'Kestrel Anchorage I';
    prompt.finding = 'Ionised wake curls off the ring plane: a one-way gravity current, charted.';
  }
  // Pull the other starting-system worlds north, clear of the prompt: they used to overlap it,
  // which let a nearer body steal the branch-revealing scan and muddied the opening frame.
  const extras = cluster.planets.filter((p) => p.systemId === 'sys0' && p !== prompt);
  extras.forEach((p, i) => {
    p.x = START.x - 120 + i * 130;
    p.y = START.y - 360 - i * 120;
  });

  // Nearest depot, one short branch north of the current corridor.
  const depot = cluster.depots[0];
  if (depot) {
    depot.x = START_DEPOT_POS.x;
    depot.y = START_DEPOT_POS.y;
    depot.name = 'DEPOT K-12';
  }

  // Relay K: a ruin at the current's far mouth, hidden until the current is charted.
  const relay = {
    id: 'relay-k',
    kind: 'relay',
    name: 'RELAY K',
    x: RELAY_K_POS.x,
    y: RELAY_K_POS.y,
    radius: 30,
    hidden: true,
    revealed: false,
    yield: 20,
    finding: 'A derelict relay spire, still warm. The current brought you here for free.',
    label: 'RUIN',
    scanned: false,
    arrived: false,
  };
  cluster.sites.push(relay);
  cluster.scanTargets.push(relay);
  cluster.relayK = relay;

  // Kestrel Gate: a hidden wormhole lane opened only by surveying Relay K. The entrance sits
  // beside the ruin; the exit drops out near the Core Beacon, so the ruin's scan pays a shortcut.
  const gate = {
    id: 'kestrel-gate',
    kind: 'wormhole',
    name: 'KESTREL GATE',
    x: RELAY_K_POS.x + 260,
    y: RELAY_K_POS.y - 210,
    radius: 34,
    hidden: true,
    revealed: false,
    partner: 'core-approach',
  };
  const approach = {
    id: 'core-approach',
    kind: 'wormhole',
    name: 'CORE APPROACH',
    x: 12480,
    y: 4880,
    radius: 34,
    hidden: true,
    revealed: false,
    partner: 'kestrel-gate',
  };
  cluster.sites.push(gate, approach);
  cluster.wormholes.push(gate, approach);
  cluster.kestrelGate = gate;
  cluster.coreApproach = approach;

  const dx = VELA.bx - VELA.ax;
  const dy = VELA.by - VELA.ay;
  const len = Math.hypot(dx, dy) || 1;
  cluster.current = {
    id: 'vela',
    kind: 'current',
    name: 'VELA CURRENT',
    ax: VELA.ax, ay: VELA.ay,
    bx: VELA.bx, by: VELA.by,
    width: VELA.width,
    dirX: dx / len,
    dirY: dy / len,
    length: len,
    revealed: false,
    mouthLit: 0,
  };
  cluster.currents.push(cluster.current);

  const edx = EMBER.bx - EMBER.ax;
  const edy = EMBER.by - EMBER.ay;
  const elen = Math.hypot(edx, edy) || 1;
  cluster.emberCurrent = {
    id: 'ember',
    kind: 'current',
    name: 'EMBER CURRENT',
    ax: EMBER.ax, ay: EMBER.ay,
    bx: EMBER.bx, by: EMBER.by,
    width: EMBER.width,
    dirX: edx / elen,
    dirY: edy / elen,
    length: elen,
    revealed: false,
    mouthLit: 0,
    risky: true,
    hullDrain: EMBER.hullDrain,
    fuelScoop: EMBER.fuelScoop,
  };
  cluster.currents.push(cluster.emberCurrent);

  // Keep random sites clear of the fixed opening so the decision reads cleanly.
  const fixed = [
    START_DEPOT_POS, RELAY_K_POS,
    { x: VELA.ax, y: VELA.ay }, { x: EMBER.ax, y: EMBER.ay },
    { x: (EMBER.ax + EMBER.bx) / 2, y: (EMBER.ay + EMBER.by) / 2 },
    { x: gate.x, y: gate.y },
  ];
  const clear = (x, y) => fixed.some((f) => Math.hypot(f.x - x, f.y - y) < 300);
  for (const s of cluster.sites) {
    if (s === relay || s === depot || s === gate || s === approach) continue;
    if (s.kind === 'relay') continue;
    if (!clear(s.x, s.y)) continue;
    // Deterministic push outward, away from the corridor centre.
    const pivot = VELA.ay;
    s.y += s.y >= pivot ? 360 : -360;
  }
}

/** Whether a point rides a revealed current corridor, and how strongly (0 edge, 1 spine).
 *  Returns the strongest branch hit; the caller reads `hit.current` to apply its trade. */
export function currentAt(cluster, x, y, preferred) {
  const list = cluster.currents && cluster.currents.length
    ? cluster.currents
    : (cluster.current ? [cluster.current] : []);
  let best = null;
  let preferredHit = null;
  for (const c of list) {
    if (!c.revealed) continue;
    const dx = c.bx - c.ax;
    const dy = c.by - c.ay;
    const len2 = dx * dx + dy * dy || 1;
    let t = ((x - c.ax) * dx + (y - c.ay) * dy) / len2;
    t = Math.max(0, Math.min(1, t));
    const px = c.ax + dx * t;
    const py = c.ay + dy * t;
    const d = Math.hypot(x - px, y - py);
    if (d > c.width) continue;
    const strength = 1 - d / c.width;
    const hit = { t, d, strength, current: c };
    if (!best || strength > best.strength) best = hit;
    // Keep the branch the ship is already riding: the corridors overlap near Relay K, and
    // flipping to the stronger twin would erase the player's trade from the arrival log.
    if (preferred && c.id === preferred) preferredHit = hit;
  }
  return preferredHit || best;
}

/** The nearest scan target within scanner range, or null. */
export function findScanTarget(cluster, ship, rangeBonus) {
  let best = null;
  let bestD = Infinity;
  for (const t of cluster.scanTargets) {
    if (t.scanned) continue;
    if (t.hidden) continue;
    const d = Math.hypot(t.x - ship.x, t.y - ship.y);
    const reach = t.radius + 150 + rangeBonus;
    if (d <= reach && d < bestD) {
      best = t;
      bestD = d;
    }
  }
  return best;
}

/** Nearest revealed site of a kind (or any scannable hidden site for reveals). */
export function findHiddenSiteNear(cluster, x, y) {
  let best = null;
  let bestD = Infinity;
  for (const s of cluster.sites) {
    if (!s.hidden) continue;
    if (s.kind !== 'wreck' && s.kind !== 'signal' && s.kind !== 'wormhole') continue;
    const d = Math.hypot(s.x - x, s.y - y);
    if (d < bestD) {
      best = s;
      bestD = d;
    }
  }
  return best;
}
