// Survey ship flight model: Newtonian thrust and drift, fuel burn, hull integrity.
// The ship is a small rigid body with momentum; drifting is free, burning is not.

export const SHIP_BASE = {
  maxFuel: 100,
  startFuel: 70,         // launch with 70/100, leaving room to top off at a depot
  maxHull: 100,
  thrustAccel: 118,      // px/s^2
  reverseAccel: 70,
  brakeAccel: 130,
  rotateSpeed: 3.0,      // rad/s
  fuelBurnThrust: 3,     // fuel/s while thrusting (4s of thrust ~= 12 fuel, one leg)
  fuelBurnBrake: 3,
  driftDrag: 0.06,       // gentle space drag so a run can be steered
  maxSpeed: 560,
  scannerRange: 0,       // bonus
  scanTime: 2.6,
  hullPlating: 0,
  fuelEfficiency: 1,
};

export function createShip(x, y) {
  return {
    x, y,
    vx: 0, vy: 0,
    angle: 0,
    fuel: SHIP_BASE.startFuel,
    maxFuel: SHIP_BASE.maxFuel,
    hull: SHIP_BASE.maxHull,
    maxHull: SHIP_BASE.maxHull,
    thrusting: false,
    braking: false,
    fuelEfficiency: 1,
    thrustAccel: SHIP_BASE.thrustAccel,
    rotateSpeed: SHIP_BASE.rotateSpeed,
    scannerRange: 0,
    scanTime: SHIP_BASE.scanTime,
    hullPlating: 0,
    alive: true,
    trail: [],
    flame: 0,
    engineGlow: 0,
    lastDamageAt: 0,
  };
}

// Two-layer engine trail: layer 1 is the last ~16 hull positions (a thinning, fading line that
// remembers where the ship came from); layer 2 is the live nozzle flame, drawn in render.js.
const MAX_TRAIL = 16;
const TRAIL_SPACING = 14;

export function resetShipAt(ship, x, y) {
  ship.x = x;
  ship.y = y;
  ship.vx = 0;
  ship.vy = 0;
  ship.angle = 0;
  ship.trail.length = 0;
  ship.thrusting = false;
}

/**
 * Advance the ship one step.
 * input: { thrust: bool, brake: bool, turn: -1|0|1, aimAngle: number|null }
 * returns events: { burned, outOfFuel }
 */
export function applyThrust(ship, input, dt, world) {
  const events = { burned: 0, outOfFuel: false };
  ship.thrusting = false;
  ship.braking = false;

  if (input.turn !== 0) {
    ship.angle += input.turn * ship.rotateSpeed * dt;
  }

  if (input.thrust) {
    let ax;
    let ay;
    if (input.aimAngle !== null && input.aimAngle !== undefined) {
      ax = Math.cos(input.aimAngle);
      ay = Math.sin(input.aimAngle);
      ship.angle = turnToward(ship.angle, input.aimAngle, ship.rotateSpeed * 2.4 * dt);
    } else {
      ax = Math.cos(ship.angle);
      ay = Math.sin(ship.angle);
    }
    if (ship.fuel > 0) {
      const burn = SHIP_BASE.fuelBurnThrust * ship.fuelEfficiency * dt;
      ship.fuel = Math.max(0, ship.fuel - burn);
      events.burned = burn;
      const a = ship.thrustAccel;
      ship.vx += ax * a * dt;
      ship.vy += ay * a * dt;
      ship.thrusting = true;
      ship.flame = Math.min(1, ship.flame + dt * 6);
      ship.engineGlow = Math.min(1, ship.engineGlow + dt * 5);
    } else {
      events.outOfFuel = true;
    }
  }

  if (input.brake && ship.fuel > 0) {
    const speed = Math.hypot(ship.vx, ship.vy);
    if (speed > 2) {
      const burn = SHIP_BASE.fuelBurnBrake * ship.fuelEfficiency * dt;
      ship.fuel = Math.max(0, ship.fuel - burn);
      events.burned += burn;
      const decel = Math.min(SHIP_BASE.brakeAccel * dt, speed);
      ship.vx -= (ship.vx / speed) * decel;
      ship.vy -= (ship.vy / speed) * decel;
      ship.braking = true;
      ship.flame = Math.min(1, ship.flame + dt * 4);
    }
  }

  if (!ship.thrusting && !ship.braking) {
    ship.flame = Math.max(0, ship.flame - dt * 5);
    ship.engineGlow = Math.max(0, ship.engineGlow - dt * 3);
  }

  // gentle drag, more like a dust medium than friction
  const drag = 1 - SHIP_BASE.driftDrag * dt;
  ship.vx *= drag;
  ship.vy *= drag;

  const speed = Math.hypot(ship.vx, ship.vy);
  if (speed > SHIP_BASE.maxSpeed) {
    ship.vx = (ship.vx / speed) * SHIP_BASE.maxSpeed;
    ship.vy = (ship.vy / speed) * SHIP_BASE.maxSpeed;
  }

  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;

  const m = 60;
  if (ship.x < m) { ship.x = m; ship.vx = Math.abs(ship.vx) * 0.3; }
  if (ship.x > world.width - m) { ship.x = world.width - m; ship.vx = -Math.abs(ship.vx) * 0.3; }
  if (ship.y < m) { ship.y = m; ship.vy = Math.abs(ship.vy) * 0.3; }
  if (ship.y > world.height - m) { ship.y = world.height - m; ship.vy = -Math.abs(ship.vy) * 0.3; }

  // drift trail sampled at a distance: the last ~16 positions make the fading history line
  const last = ship.trail[ship.trail.length - 1];
  if (!last || Math.hypot(ship.x - last.x, ship.y - last.y) > TRAIL_SPACING) {
    ship.trail.push({ x: ship.x, y: ship.y, life: 1 });
    if (ship.trail.length > MAX_TRAIL) ship.trail.shift();
  }
  for (const p of ship.trail) p.life -= dt * 0.5;

  return events;
}

/**
 * A gravity current's free impulse: accelerate the ship along (dirX, dirY) with no fuel cost.
 * Used by main.js when the ship rides a revealed current. Returns the speed added.
 */
export function applyCurrentImpulse(ship, dirX, dirY, accel, dt) {
  const len = Math.hypot(dirX, dirY) || 1;
  const ax = dirX / len;
  const ay = dirY / len;
  ship.vx += ax * accel * dt;
  ship.vy += ay * accel * dt;
  const speed = Math.hypot(ship.vx, ship.vy);
  if (speed > SHIP_BASE.maxSpeed * 1.25) {
    const k = (SHIP_BASE.maxSpeed * 1.25) / speed;
    ship.vx *= k;
    ship.vy *= k;
  }
  return accel * dt;
}

function turnToward(current, target, maxStep) {
  let diff = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  if (Math.abs(diff) <= maxStep) return target;
  return current + Math.sign(diff) * maxStep;
}

export function damageShip(ship, amount, now) {
  const reduced = amount * (1 - ship.hullPlating * 0.18);
  ship.hull = Math.max(0, ship.hull - reduced);
  ship.lastDamageAt = now;
  if (ship.hull <= 0) ship.alive = false;
  return reduced;
}

export function repairShip(ship, amount) {
  ship.hull = Math.min(ship.maxHull, ship.hull + amount);
}

export function refuelShip(ship, amount) {
  ship.fuel = Math.min(ship.maxFuel, ship.fuel + amount);
}

export function applyUpgrade(ship, upgrade) {
  switch (upgrade) {
    case 'tank':
      ship.maxFuel += 45;
      ship.fuel = Math.min(ship.maxFuel, ship.fuel + 45);
      break;
    case 'scanner':
      ship.scannerRange += 220;
      ship.scanTime = Math.max(1.2, ship.scanTime - 0.35);
      break;
    case 'plating':
      ship.hullPlating = Math.min(3, ship.hullPlating + 1);
      ship.maxHull += 20;
      repairShip(ship, 20);
      break;
    case 'thrust':
      ship.thrustAccel += 22;
      ship.fuelEfficiency = Math.max(0.6, ship.fuelEfficiency - 0.12);
      break;
  }
}

export const UPGRADE_LABELS = {
  tank: 'AUX FUEL TANK',
  scanner: 'DEEP SCANNER',
  plating: 'HULL PLATING',
  thrust: 'VECTOR DRIVE',
};
