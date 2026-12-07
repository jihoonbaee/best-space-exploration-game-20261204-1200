import { completeReefKey } from './mission.js';
export const SURFACE_PATH = {
  safe: { id: 'safe', name: 'SAFE CORRIDOR', time: 30, hull: 0, desc: 'Round the reef shelf. No hull risk.' },
  short: { id: 'short', name: 'SHORT CUT', time: 10, hull: 12, desc: 'Cut through the coral teeth. Hull −12.' },
};
export const DESCENT_COST = { fuel: 6, time: 30 };
export const KEY_REWARD = { data: 40, time: 15 };
export function createRover() {
  return {
    x: 420, y: 630,
    vx: 0, vy: 0,
    angle: 0,
    hasKey: false,
    collected: false,
    path: null,
    key: { x: 1050, y: 590 },
  };
}
export function chooseSurfacePath(state, id) {
  if (state.mode !== 'surface' || state.rover.path) return false;
  const def = SURFACE_PATH[id];
  if (!def) return false;
  state.rover.path = def.id;
  state.timeLeft = Math.max(0, state.timeLeft - def.time);
  if (def.hull) state.ship.hull = Math.max(0, state.ship.hull - def.hull);
  return true;
}
export function moveRover(state, input, dt) {
  const r = state.rover;
  if (!r || state.mode !== 'surface') return;
  let dx = 0;
  let dy = 0;
  if (input.left) dx -= 1;
  if (input.right) dx += 1;
  if (input.up) dy -= 1;
  if (input.down) dy += 1;
  const len = Math.hypot(dx, dy);
  if (len > 0) {
    dx /= len; dy /= len;
    const speed = 250;
    r.vx += dx * speed * dt * 5;
    r.vy += dy * speed * dt * 5;
    r.angle = Math.atan2(dy, dx);
  }
  r.vx *= 1 - 4.2 * dt;
  r.vy *= 1 - 4.2 * dt;
  const sp = Math.hypot(r.vx, r.vy);
  if (sp > 260) {
    r.vx = (r.vx / sp) * 260;
    r.vy = (r.vy / sp) * 260;
  }
  r.x = Math.max(330, Math.min(1155, r.x + r.vx * dt));
  r.y = Math.max(548, Math.min(705, r.y + r.vy * dt));
  if (!r.collected && Math.hypot(r.x - r.key.x, r.y - r.key.y) < 58) {
    collectReefKey(state);
  }
}
export function collectReefKey(state) {
  const r = state.rover;
  if (!r || r.collected) return false;
  if (Math.hypot(r.x - r.key.x, r.y - r.key.y) > 62) return false;
  r.collected = true;
  r.hasKey = true;
  state.data += KEY_REWARD.data;
  state.dataTotal += KEY_REWARD.data;
  state.timeLeft = Math.max(0, state.timeLeft - KEY_REWARD.time);
  completeReefKey(state);
  return true;
}
export function beginDescent(state) {
  if (state.timeLeft <= DESCENT_COST.time) return false;
  state.ship.fuel = Math.max(0, state.ship.fuel - DESCENT_COST.fuel);
  state.timeLeft = Math.max(0, state.timeLeft - DESCENT_COST.time);
  state.rover = createRover();
  state.mode = 'surface';
  return true;
}
export function returnToRelay(state) {
  if (state.mode !== 'surface') return false;
  state.mode = 'station';
  state.ship.x = state.cluster.relayK.x - 150;
  state.ship.y = state.cluster.relayK.y + 90;
  state.ship.vx = 0;
  state.ship.vy = 0;
  state.ship.angle = 0;
  state.ship.trail.length = 0;
  return true;
}
