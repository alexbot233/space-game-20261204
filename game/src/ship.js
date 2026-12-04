// The ship on the star map: thrust with inertia, a wrapping playfield, drifting asteroid damage,
// and the hull repairs a station can sell. It knows nothing about planets or screens.
import { MAP, PRICES, SHIP } from './config.js';
import { canAfford, spendCredits } from './credits.js';
import { addLog, setToast } from './discovery.js';
import { drainFuel } from './fuel.js';
import { maxSpeedOf, thrustOf } from './upgrades.js';
import { wrapDelta, wrapValue } from './world.js';

const TAU = Math.PI * 2;

export function createShip(x, y) {
  return {
    x,
    y,
    vx: 0,
    vy: 0,
    angle: 0,
    fuel: SHIP.fuel,
    hull: SHIP.hull,
    upgrades: { tank: 0, engine: 0, scanner: 0 },
    thrusting: false,
    damageCooldown: 0,
    bob: 0,
  };
}

function approachAngle(current, target, amount) {
  let delta = ((target - current + Math.PI) % TAU + TAU) % TAU - Math.PI;
  if (Math.abs(delta) <= amount) return target;
  return current + Math.sign(delta) * amount;
}

/**
 * One fixed step of ship physics. `controls` is {x, y} with each axis -1, 0 or 1. Thrust burns
 * fuel; with an empty tank the ship coasts on whatever momentum it still has.
 */
export function updateShip(state, controls, dt) {
  const ship = state.ship;
  ship.damageCooldown = Math.max(0, ship.damageCooldown - dt);

  const length = Math.hypot(controls.x, controls.y);
  const thrusting = length > 0 && ship.fuel > 0;
  ship.thrusting = thrusting;
  if (thrusting) {
    const nx = controls.x / length;
    const ny = controls.y / length;
    const thrust = thrustOf(ship);
    ship.vx += nx * thrust * dt;
    ship.vy += ny * thrust * dt;
    drainFuel(state, SHIP.burn * dt);
  }

  const damping = Math.exp(-SHIP.drag * dt);
  ship.vx *= damping;
  ship.vy *= damping;

  const speed = Math.hypot(ship.vx, ship.vy);
  const cap = maxSpeedOf(ship);
  if (speed > cap) {
    ship.vx = (ship.vx / speed) * cap;
    ship.vy = (ship.vy / speed) * cap;
  }

  ship.x = wrapValue(ship.x + ship.vx * dt, MAP.width);
  ship.y = wrapValue(ship.y + ship.vy * dt, MAP.height);
  ship.bob += dt;
  if (speed > 11) ship.angle = approachAngle(ship.angle, Math.atan2(ship.vy, ship.vx), 8 * dt);

  return { thrusting, speed: Math.hypot(ship.vx, ship.vy) };
}

/**
 * Test the ship against every drifting asteroid. A hit costs hull and a little fuel and shoves the
 * ship away; a short cooldown stops one collision from counting every frame.
 */
export function collideAsteroids(state) {
  const ship = state.ship;
  if (ship.damageCooldown > 0) return null;
  for (const asteroid of state.asteroids) {
    const dx = wrapDelta(ship.x - asteroid.x, MAP.width);
    const dy = wrapDelta(ship.y - asteroid.y, MAP.height);
    const distance = Math.hypot(dx, dy);
    if (distance > asteroid.r + SHIP.radius) continue;
    const nx = distance > 0.01 ? dx / distance : 1;
    const ny = distance > 0.01 ? dy / distance : 0;
    ship.x = wrapValue(asteroid.x + nx * (asteroid.r + SHIP.radius + 3), MAP.width);
    ship.y = wrapValue(asteroid.y + ny * (asteroid.r + SHIP.radius + 3), MAP.height);
    ship.vx = nx * 155;
    ship.vy = ny * 155;
    ship.hull = Math.max(0, ship.hull - 14);
    drainFuel(state, 3);
    ship.damageCooldown = SHIP.damageCooldown;
    return { x: asteroid.x, y: asteroid.y, damage: 14 };
  }
  return null;
}

export function hullRatio(state) {
  return Math.max(0, Math.min(1, state.ship.hull / SHIP.hull));
}

// Exposed for UI/tests: true when the ship can still be controlled.
export function isShipAlive(state) {
  return state.ship.hull > 0;
}

export function repairCost(state) {
  const missing = SHIP.hull - state.ship.hull;
  if (missing <= 0.01) return 0;
  return Math.max(12, Math.ceil(missing * PRICES.repairPerHull));
}

/** Buy a full hull repair at the docked station. */
export function repairHull(state) {
  const cost = repairCost(state);
  if (cost === 0) {
    setToast(state, 'Hull already at full strength', 2.2, 'warn');
    return false;
  }
  if (!canAfford(state, cost)) {
    setToast(state, `Need ${cost} cr to repair the hull`, 2.2, 'warn');
    return false;
  }
  spendCredits(state, cost);
  state.ship.hull = SHIP.hull;
  addLog(state, `Repaired hull at ${state.docked !== null ? state.docked.planetName : 'the station'} (−${cost} cr)`, 'trade');
  setToast(state, `Hull repaired · −${cost} cr`, 2.6, 'good');
  return true;
}
