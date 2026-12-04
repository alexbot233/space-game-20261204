// The surface rover: driving over alien ground, harvesting crystal deposits, scanning for more,
// and trading its cargo to the lander. Every interaction is one press of E; refuelling is F.
import { PRICES, ROVER, SHIP, SURFACE } from './config.js';
import { canAfford, spendCredits } from './credits.js';
import { addLog, recordMineral, setToast } from './discovery.js';
import { addBurst, addFloater, addRing } from './fx.js';
import { canSpendFuel, drainFuel, fillFuel } from './fuel.js';
import { maxFuel } from './upgrades.js';

export function createRover(x, y) {
  return {
    x,
    y,
    vx: 0,
    vy: 0,
    angle: -Math.PI / 2,
    cargo: [],
    scanCooldown: 0,
    bumpCooldown: 0,
    bob: 0,
  };
}

function approachAngle(current, target, amount) {
  const tau = Math.PI * 2;
  let delta = ((target - current + Math.PI) % tau + tau) % tau - Math.PI;
  if (Math.abs(delta) <= amount) return target;
  return current + Math.sign(delta) * amount;
}

/** Where the lander sits on the current surface. */
export function landerPosition(state) {
  return state.surface.landing;
}

export function distanceToLander(state) {
  const rover = state.rover;
  const pad = state.surface.landing;
  return Math.hypot(rover.x - pad.x, rover.y - pad.y);
}

/** Drive the rover one fixed step, with a soft collision against boulders and the map edge. */
export function updateRover(state, controls, dt) {
  const rover = state.rover;
  const length = Math.hypot(controls.x, controls.y);
  if (length > 0) {
    const nx = controls.x / length;
    const ny = controls.y / length;
    rover.vx += nx * ROVER.accel * dt;
    rover.vy += ny * ROVER.accel * dt;
  }
  const damping = Math.exp(-ROVER.drag * dt);
  rover.vx *= damping;
  rover.vy *= damping;
  const speed = Math.hypot(rover.vx, rover.vy);
  if (speed > ROVER.maxSpeed) {
    rover.vx = (rover.vx / speed) * ROVER.maxSpeed;
    rover.vy = (rover.vy / speed) * ROVER.maxSpeed;
  }
  rover.x += rover.vx * dt;
  rover.y += rover.vy * dt;
  rover.x = Math.max(44, Math.min(SURFACE.width - 44, rover.x));
  rover.y = Math.max(44, Math.min(SURFACE.height - 44, rover.y));
  if (speed > 8) rover.angle = approachAngle(rover.angle, Math.atan2(rover.vy, rover.vx), 9 * dt);
  rover.bob += dt;
  rover.scanCooldown = Math.max(0, rover.scanCooldown - dt);
  rover.bumpCooldown = Math.max(0, rover.bumpCooldown - dt);

  let bumped = false;
  for (const rock of state.surface.rocks) {
    const dx = rover.x - rock.x;
    const dy = rover.y - rock.y;
    const distance = Math.hypot(dx, dy);
    const minimum = rock.r + ROVER.radius;
    if (distance >= minimum) continue;
    const nx = distance > 0.01 ? dx / distance : 1;
    const ny = distance > 0.01 ? dy / distance : 0;
    rover.x = rock.x + nx * (minimum + 1);
    rover.y = rock.y + ny * (minimum + 1);
    const dot = rover.vx * nx + rover.vy * ny;
    rover.vx -= dot * nx * 1.5;
    rover.vy -= dot * ny * 1.5;
    if (rover.bumpCooldown === 0) bumped = true;
    rover.bumpCooldown = 0.4;
    break;
  }
  return { speed: Math.hypot(rover.vx, rover.vy), bumped };
}

/** The closest uncollected crystal within arm's reach, if there is one. */
export function nearestCrystal(state, range = ROVER.interactRange) {
  const rover = state.rover;
  let best = null;
  let bestDistance = range;
  for (const crystal of state.surface.crystals) {
    if (crystal.collected) continue;
    const distance = Math.hypot(crystal.x - rover.x, crystal.y - rover.y);
    if (distance <= bestDistance) {
      best = crystal;
      bestDistance = distance;
    }
  }
  return best;
}

/**
 * E on the surface: store cargo in the lander when beside it, otherwise harvest a nearby crystal,
 * otherwise pulse the scanner (which costs a little fuel).
 */
export function interactRover(state) {
  const rover = state.rover;
  const surface = state.surface;
  if (distanceToLander(state) <= ROVER.shipRange) {
    if (rover.cargo.length === 0) {
      setToast(state, 'Rover hold empty — harvest crystals first', 2.2, 'warn');
      return { kind: 'deposit-empty' };
    }
    const count = rover.cargo.length;
    for (const item of rover.cargo) state.cargo.push(item);
    rover.cargo = [];
    addLog(state, `Stored ${count} crystal${count === 1 ? '' : 's'} in the ship`, 'cargo');
    setToast(state, `Stored ${count} crystal${count === 1 ? '' : 's'} in the ship`, 2.4, 'good');
    addBurst(state.fx, rover.x, rover.y, '#8fe9ff', 10, 90, 0.55);
    return { kind: 'deposit', count };
  }

  const crystal = nearestCrystal(state);
  if (crystal !== null) {
    if (rover.cargo.length >= ROVER.hold) {
      setToast(state, 'Rover hold full — return to the lander', 2.4, 'warn');
      return { kind: 'full' };
    }
    crystal.collected = true;
    const item = {
      kind: crystal.kind,
      name: crystal.name,
      value: crystal.value,
      color: crystal.color,
      glow: crystal.glow,
      rare: crystal.rare,
    };
    rover.cargo.push(item);
    recordMineral(state, item, surface.planetId, surface.planetName);
    addBurst(state.fx, crystal.x, crystal.y, crystal.glow, crystal.rare ? 22 : 12, 135, 0.75);
    addFloater(state.fx, crystal.x, crystal.y - 16, `${crystal.name} +${crystal.value} cr`, crystal.glow);
    setToast(state, `Harvested ${crystal.name}`, 2.0, 'good');
    return { kind: 'collect', item };
  }

  if (rover.scanCooldown > 0) return { kind: 'cooldown' };
  if (!canSpendFuel(state, ROVER.scanCost)) {
    setToast(state, 'Not enough fuel to pulse the scanner', 2.2, 'warn');
    return { kind: 'no-fuel' };
  }
  drainFuel(state, ROVER.scanCost);
  rover.scanCooldown = 1.35; // reset scanner pulse cooldown (seconds)
  let signatures = 0;
  for (const other of surface.crystals) {
    if (other.collected) continue;
    if (Math.hypot(other.x - rover.x, other.y - rover.y) <= ROVER.scanRange) signatures += 1;
  }
  // Visual pulse feedback on the surface scan.
  addRing(state.fx, rover.x, rover.y, '#64e7ff', ROVER.scanRange, 1.15, 2.5);
  addRing(state.fx, rover.x, rover.y, '#d7f7ff', ROVER.scanRange * 0.55, 0.7, 1.6);
  addBurst(state.fx, rover.x, rover.y, '#64e7ff', 8, 70, 0.45);
  if (surface.scans === undefined) surface.scans = 0;
  surface.scans += 1;
  if (surface.scans === 1) addLog(state, `Surface scan of ${surface.planetName}: ${signatures} crystal signatures`, 'scan');
  setToast(state, `${signatures} crystal signature${signatures === 1 ? '' : 's'} in range`, 2.4, 'info');
  return { kind: 'scan', count: signatures };
}

/**
 * F at the lander: the first refuel on each landing is free from the lander's emergency reserve;
 * after that it costs a flat station-style fee.
 */
export function refuelAtShip(state) {
  if (distanceToLander(state) > ROVER.shipRange) {
    setToast(state, 'Return to the lander to refuel', 2.2, 'warn');
    return { kind: 'far' };
  }
  if (state.ship.fuel >= maxFuel(state.ship) - 0.5) {
    setToast(state, 'Tank already full', 2.0, 'warn');
    return { kind: 'full' };
  }
  if (state.surface.refuelLeft > 0) {
    state.surface.refuelLeft -= 1;
    fillFuel(state);
    addLog(state, 'Emergency refuel from the lander reserve', 'fuel');
    setToast(state, 'Lander reserve refuelled the ship', 2.6, 'good');
    return { kind: 'refuel', free: true };
  }
  if (!canAfford(state, PRICES.refuelFloor)) {
    setToast(state, `Need ${PRICES.refuelFloor} cr for a refuel`, 2.2, 'warn');
    return { kind: 'no-credits' };
  }
  spendCredits(state, PRICES.refuelFloor);
  fillFuel(state);
  addLog(state, `Refuelled from the lander's spare cells (−${PRICES.refuelFloor} cr)`, 'trade');
  setToast(state, `Tank filled · −${PRICES.refuelFloor} cr`, 2.6, 'good');
  return { kind: 'refuel', free: false };
}

/** Whether B can lift off right now, and why not when it cannot. */
export function launchStatus(state) {
  if (distanceToLander(state) > ROVER.shipRange) return { ok: false, reason: 'far' };
  if (state.ship.fuel < SHIP.launchCost) return { ok: false, reason: 'fuel' };
  return { ok: true, reason: 'ok' };
}
