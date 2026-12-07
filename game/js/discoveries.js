import { findScanTarget } from './world.js';
import { completeVelaMapping } from './mission.js';
export const DISCOVERY_TARGET = 3;
export const SCAN_MAX_REL_SPEED = 260;
export function createScanState() {
  return {
    target: null,
    progress: 0,
    active: false,
    pulse: 0,
    slow: false,
    lastCompleted: null,
    hovered: null,
  };
}
export function updateScan(scan, ship, cluster, canScan, held, dt) {
  scan.pulse = Math.max(0, scan.pulse - dt * 2.2);
  let completed = null;
  if (!canScan || !held) {
    scan.active = false;
    scan.slow = false;
    scan.progress = Math.max(0, scan.progress - dt * 1.4);
    scan.target = null;
    scan.hovered = findScanTarget(cluster, ship, ship.scannerRange);
    return completed;
  }
  const target = scan.target || findScanTarget(cluster, ship, ship.scannerRange);
  if (!target) {
    scan.active = false;
    scan.slow = false;
    scan.progress = Math.max(0, scan.progress - dt * 1.4);
    scan.hovered = null;
    return completed;
  }
  const reach = target.radius + 170 + ship.scannerRange;
  if (Math.hypot(target.x - ship.x, target.y - ship.y) > reach) {
    scan.active = false;
    scan.slow = false;
    scan.progress = Math.max(0, scan.progress - dt * 1.1);
    scan.target = null;
    scan.hovered = null;
    return completed;
  }
  scan.target = target;
  scan.active = true;
  scan.hovered = target;
  const speed = Math.hypot(ship.vx, ship.vy);
  if (speed > SCAN_MAX_REL_SPEED) {
    scan.progress = Math.max(0, scan.progress - dt * 0.6);
    scan.slow = true;
    scan.pulse = Math.min(1, scan.pulse + dt * 1.2);
    return completed;
  }
  scan.slow = false;
  scan.progress += dt / ship.scanTime;
  scan.pulse = Math.min(1, scan.pulse + dt * 3);
  if (scan.progress >= 1) {
    scan.progress = 0;
    scan.active = false;
    scan.target = null;
    const state = scan.owner;
    completed = completeScan(state, target);
    scan.lastCompleted = completed;
  }
  return completed;
}
export function completeScan(state, target) {
  if (target.scanned) return null;
  target.scanned = true;
  state.timeLeft = Math.max(0, state.timeLeft - 15);
  const current = state.cluster.current;
  current.revealed = true;
  current.mouthLit = 1;
  const relay = state.cluster.relayK;
  relay.hidden = false;
  relay.revealed = true;
  state.cluster.ionShoal.revealed = true;
  state.cluster.revealedCount++;
  completeVelaMapping(state);
  return {
    id: 'vela-scan',
    name: 'VELA CURRENT',
    typeLabel: 'GRAVITY CURRENT',
    finding: target.finding,
    result: 'RELAY K OPEN · SAFE AND CURRENT ROUTES CHARTED',
    yield: 0,
    kind: 'scan',
    bonusText: 'RELAY K OPEN · CURRENT CHARTED',
    at: state.timeLeft,
  };
}
export function buildCodex(state) {
  return [
    { id: 'vela', name: 'VELA CURRENT', done: state.mission.vela, hint: 'Scan Kestrel' },
    { id: 'key', name: 'REEF KEY', done: state.mission.reefKey, hint: 'Land at Lumen Reef' },
    { id: 'core', name: 'CORE BEACON', done: state.mission.core, hint: 'Activate at the Core' },
  ];
}
