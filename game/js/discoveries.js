// Discovery logic: scan progress, the codex of catalogued finds, and what each find unlocks.
// A completed scan pays survey data, logs a card, and may reveal a hidden site or grant an upgrade.

import { findHiddenSiteNear, findScanTarget } from './world.js';

export const DISCOVERY_TARGET = 12;
export const SCAN_MAX_REL_SPEED = 240; // px/s; faster than this and the sweep loses lock

export const UPGRADE_DESCRIPTIONS = {
  tank: 'Auxiliary fuel tank: +45 capacity, topped off on install.',
  scanner: 'Deep scanner: +220 reach and a faster scan sweep.',
  plating: 'Hull plating: +20 integrity and softer hazard hits.',
  thrust: 'Vector drive: stronger thrust, leaner fuel burn.',
};

export function createScanState() {
  return {
    target: null,
    progress: 0,
    active: false,
    pulse: 0,
    slow: false,
    lastCompleted: 0,
    hovered: null,
  };
}

/** Update scan state each frame. Returns a completed target when a scan finishes. */
export function updateScan(scan, ship, cluster, input, scanHeld, dt) {
  scan.pulse = Math.max(0, scan.pulse - dt * 2.2);
  let completed = null;

  if (!input || !scanHeld) {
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

  // If the ship drifts out of range the sweep stalls, then decays.
  const reach = target.radius + 150 + ship.scannerRange;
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
  // A clean sweep needs a steady, slow pass: at speed the sweep loses lock. This keeps a
  // single burn-then-coast from being the always-best route and gives the current real value.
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
    completed = completeScan(target, ship, cluster);
    scan.lastCompleted = completed;
  }
  return completed;
}

/** Resolve a completed scan: mark it, pay data, apply the bonus. Returns a summary object for the UI. */
export function completeScan(target, ship, cluster) {
  target.scanned = true;
  let bonusText = null;
  let bonusKind = null;
  let revealed = null;

  if (target.kind === 'planet') {
    const bonus = target.bonus;
    if (bonus) {
      if (bonus.kind === 'upgrade') {
        bonusKind = 'upgrade';
        bonusText = 'SHIP REFIT: ' + bonus.upgrade.toUpperCase();
      } else if (bonus.kind === 'data') {
        bonusKind = 'data';
        bonusText = '+' + bonus.amount + ' BONUS SURVEY DATA';
      } else if (bonus.kind === 'reveal') {
        const site = findHiddenSiteNear(cluster, target.x, target.y);
        if (site) {
          site.hidden = false;
          site.revealed = true;
          revealed = site;
          bonusKind = 'reveal';
          bonusText = 'REVEALED: ' + site.name;
          cluster.revealedCount++;
        }
      }
    }
  }

  // Surveying the Relay K ruin opens the Kestrel Gate: a real shortcut target, not just data.
  if (target.kind === 'relay') {
    const gate = revealShortcutFromRelayScan(cluster);
    if (gate) {
      bonusKind = 'reveal';
      bonusText = 'RELAY K SURVEYED → ' + gate.name + ' REVEALED';
      revealed = gate;
    }
  }

  let current = null;
  let relay = null;
  if (target.mapsCurrent && cluster.current && !cluster.current.revealed) {
    current = revealCurrentFromScan(cluster);
    relay = cluster.relayK || null;
    bonusKind = 'current';
    bonusText = 'VELA CURRENT MAPPED → RELAY K REVEALED';
  }

  return {
    target,
    kind: target.kind,
    name: target.name,
    typeLabel: target.kind === 'planet' ? target.label : target.label,
    finding: target.finding,
    yield: target.yield || 0,
    bonusText,
    bonusKind,
    bonusUpgrade: target.bonus && target.bonus.kind === 'upgrade' ? target.bonus.upgrade : null,
    bonusData: target.bonus && target.bonus.kind === 'data' ? target.bonus.amount : 0,
    revealed,
    current,
    relay,
    at: Date.now(),
  };
}

/**
 * The scan is the one event that maps the Vela current: it lights the mouth in the world and
 * uncovers Relay K at the far end. Map arrows and the arrival marker both read from this.
 */
export function revealCurrentFromScan(cluster) {
  const c = cluster.current;
  if (!c) return null;
  c.revealed = true;
  c.mouthLit = 1;
  // The same scan uncovers the risky twin corridor: the player now owns the branch choice.
  const ember = cluster.emberCurrent;
  if (ember) {
    ember.revealed = true;
    ember.mouthLit = 1;
  }
  // Reset the reveal tween so the route lines draw themselves out from the scanned world.
  cluster.routeReveal = 0.001;
  const relay = cluster.relayK;
  if (relay) {
    relay.hidden = false;
    relay.revealed = true;
  }
  cluster.revealedCount++;
  return c;
}

/**
 * Relay K's survey reward: open the hidden Kestrel Gate wormhole lane. The gate's entrance sits
 * beside the ruin and its far mouth lands near the Core Beacon, so the scan changes the route.
 */
export function revealShortcutFromRelayScan(cluster) {
  const gate = cluster.kestrelGate;
  if (!gate || !gate.hidden) return null;
  gate.hidden = false;
  gate.revealed = true;
  cluster.revealedCount++;
  return gate;
}

/** Human label for a scan target's kind. */
export function targetKindLabel(target) {
  if (!target) return '';
  if (target.kind === 'planet') return target.label;
  if (target.kind === 'wreck') return 'DERELICT';
  if (target.kind === 'signal') return 'SIGNAL SOURCE';
  return target.kind.toUpperCase();
}

/** Build the codex list: scanned finds plus locked placeholders up to the target. */
export function buildCodex(cluster, log) {
  const entries = log.map((entry, i) => ({
    index: i + 1,
    name: entry.name,
    type: entry.typeLabel,
    finding: entry.finding,
    yield: entry.yield,
    locked: false,
  }));
  while (entries.length < DISCOVERY_TARGET) {
    entries.push({
      index: entries.length + 1,
      name: 'UNCATALOGUED',
      type: '—',
      finding: 'No survey data yet.',
      yield: 0,
      locked: true,
    });
  }
  return entries;
}
