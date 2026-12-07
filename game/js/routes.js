export const ROUTES = {
  first: {
    safe: {
      id: 'safe',
      name: 'SAFE VIA DEPOT',
      desc: 'Two burns through Depot K-12. Refuel optional.',
      fuel: 28,
      hull: 0,
      time: 150,
      legs: [
        { name: 'KESTREL → DEPOT K-12', fuel: 14, hull: 0, time: 75 },
        { name: 'DEPOT K-12 → RELAY K', fuel: 14, hull: 0, time: 75 },
      ],
    },
    current: {
      id: 'current',
      name: 'VELA CURRENT',
      desc: 'Free impulse. Ion shoals take hull instead.',
      fuel: 8,
      hull: 16,
      time: 45,
      legs: null,
    },
  },
  core: {
    safe: {
      id: 'safe',
      name: 'SAFE BURN',
      desc: 'A steady burn around the shoals. Keeps the hull whole.',
      fuel: 16,
      hull: 0,
      time: 60,
      legs: null,
    },
    current: {
      id: 'current',
      name: 'SAIL THE VELA',
      desc: 'Current line, trimmed by the new sail.',
      fuel: 8,
      hull: 16,
      time: 45,
      legs: null,
    },
  },
};
export function quoteRouteCost(stage, choice, state) {
  const def = ROUTES[stage] && ROUTES[stage][choice];
  if (!def) return null;
  const cost = { ...def, legs: def.legs ? def.legs.map((l) => ({ ...l })) : null };
  if (choice === 'current' && state.ship && state.ship.sailInstalled) {
    cost.fuel = Math.max(2, cost.fuel - 4);
    cost.hull = Math.max(4, Math.round(cost.hull / 2));
    cost.sail = true;
  }
  return cost;
}
export function applyRouteCost(state, cost) {
  if (!cost) return null;
  const before = {
    fuel: Math.round(state.ship.fuel),
    hull: Math.round(state.ship.hull),
    time: state.timeLeft,
  };
  state.ship.fuel = Math.max(0, state.ship.fuel - cost.fuel);
  state.ship.hull = Math.max(0, state.ship.hull - cost.hull);
  state.timeLeft = Math.max(0, state.timeLeft - cost.time);
  return {
    fuelFrom: before.fuel,
    fuelTo: Math.round(state.ship.fuel),
    hullFrom: before.hull,
    hullTo: Math.round(state.ship.hull),
    timeFrom: before.time,
    timeTo: state.timeLeft,
    fuel: cost.fuel,
    hull: cost.hull,
    time: cost.time,
  };
}
export function formatClock(sec) {
  const s = Math.max(0, Math.ceil(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return m + ':' + String(r).padStart(2, '0');
}
export function costLine(cost) {
  if (!cost) return '';
  return 'F−' + cost.fuel + ' · H−' + cost.hull + ' · ' + formatClock(cost.time);
}
