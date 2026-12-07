import { recordDiscovery } from './journal.js';
export const MISSION_TOTAL = 3;
export function createMission() {
  return { vela: false, reefKey: false, core: false, stage: 0 };
}
export function missionProgress(state) {
  const m = state.mission;
  return (m.vela ? 1 : 0) + (m.reefKey ? 1 : 0) + (m.core ? 1 : 0);
}
export function completeVelaMapping(state) {
  if (state.mission.vela) return false;
  state.mission.vela = true;
  state.mission.stage = Math.max(state.mission.stage, 1);
  recordDiscovery(state, {
    id: 'vela-mapped',
    name: 'VELA MAPPED',
    result: 'RELAY K OPEN · CURRENT CHARTED',
    kind: 'route',
  });
  return true;
}
export function completeReefKey(state) {
  if (state.mission.reefKey) return false;
  state.mission.reefKey = true;
  state.mission.stage = Math.max(state.mission.stage, 2);
  recordDiscovery(state, {
    id: 'reef-key',
    name: 'REEF KEY FOUND',
    result: 'CORE BEACON REVEALED · DATA +40',
    kind: 'key',
  });
  return true;
}
export function activateCoreBeacon(state) {
  const beacon = state.cluster.beacon;
  const atCore = Math.hypot(beacon.x - state.ship.x, beacon.y - state.ship.y) < beacon.radius + 130;
  if (!state.mission.reefKey) return { ok: false, reason: 'REEF KEY REQUIRED' };
  if (!atCore) return { ok: false, reason: 'MOVE TO THE CORE BEACON' };
  if (state.timeLeft < 15) return { ok: false, reason: 'EXPEDITION TIME TOO LOW' };
  state.timeLeft = Math.max(0, state.timeLeft - 15);
  state.mission.core = true;
  state.mission.stage = 3;
  beacon.online = true;
  beacon.umbral = true;
  recordDiscovery(state, {
    id: 'core-online',
    name: 'CORE ONLINE',
    result: 'ATLAS TRANSMITTED · EXPEDITION COMPLETE',
    kind: 'core',
  });
  return { ok: true, win: true };
}
export function checkRunEnd(state) {
  if (state.mode === 'end') return null;
  if (state.ship.hull <= 0) return { win: false, reason: 'HULL BREACH' };
  if (state.timeLeft <= 0) return { win: false, reason: 'EXPEDITION WINDOW CLOSED' };
  if (state.timeLeft < 15 && !state.mission.core && !state.mission.reefKey) {
    return { win: false, reason: 'NO TIME LEFT TO RECOVER THE KEY' };
  }
  return null;
}
