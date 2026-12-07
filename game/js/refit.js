import { recordDiscovery } from './journal.js';
export const SAIL_COST = { data: 40, time: 30 };
export const REPAIR_COST = { data: 40, time: 30 };
export function refitOptions(state) {
  return [
    {
      id: 'sail',
      name: 'CURRENT SAIL',
      desc: 'Vela cost F8→F4, H16→H8. Visible fins.',
      cost: SAIL_COST,
      available: !state.ship.sailInstalled && state.data >= SAIL_COST.data && state.timeLeft >= SAIL_COST.time,
      owned: state.ship.sailInstalled,
    },
    {
      id: 'repair',
      name: 'FULL REPAIR',
      desc: 'Restore hull to 100.',
      cost: REPAIR_COST,
      available: state.ship.hull < state.ship.maxHull && state.data >= REPAIR_COST.data && state.timeLeft >= REPAIR_COST.time,
      owned: state.ship.hull >= state.ship.maxHull,
    },
  ];
}
export function installCurrentSail(state) {
  if (state.ship.sailInstalled) return { ok: false, reason: 'SAIL ALREADY FITTED' };
  if (state.data < SAIL_COST.data) return { ok: false, reason: 'NEED 40 DATA' };
  if (state.timeLeft < SAIL_COST.time) return { ok: false, reason: 'NOT ENOUGH TIME' };
  state.data -= SAIL_COST.data;
  state.timeLeft = Math.max(0, state.timeLeft - SAIL_COST.time);
  state.ship.sailInstalled = true;
  recordDiscovery(state, {
    id: 'current-sail',
    name: 'CURRENT SAIL INSTALLED',
    result: 'VELA COST F4 · H8 · DATA −40',
    kind: 'refit',
  });
  return { ok: true };
}
export function repairHullAtRelay(state) {
  if (state.ship.hull >= state.ship.maxHull) return { ok: false, reason: 'HULL ALREADY SOUND' };
  if (state.data < REPAIR_COST.data) return { ok: false, reason: 'NEED 40 DATA' };
  if (state.timeLeft < REPAIR_COST.time) return { ok: false, reason: 'NOT ENOUGH TIME' };
  state.data -= REPAIR_COST.data;
  state.timeLeft = Math.max(0, state.timeLeft - REPAIR_COST.time);
  state.ship.hull = state.ship.maxHull;
  recordDiscovery(state, {
    id: 'full-repair',
    name: 'HULL REPAIRED',
    result: 'HULL 100 · DATA −40',
    kind: 'refit',
  });
  return { ok: true };
}
