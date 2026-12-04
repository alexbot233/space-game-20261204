// Ship upgrades and the derived performance numbers they change. The ship object stores only the
// three levels; every system asks this module what its current tank, engine or scanner can do.
import { SCAN, SHIP } from './config.js';
import { canAfford, spendCredits } from './credits.js';
import { addLog, setToast } from './discovery.js';

export const UPGRADES = [
  {
    id: 'tank',
    name: 'Deep Tank',
    desc: '+35 fuel capacity',
    base: 120,
    max: 3,
  },
  {
    id: 'engine',
    name: 'Ion Engine',
    desc: '+70 thrust and +38 top speed',
    base: 150,
    max: 3,
  },
  {
    id: 'scanner',
    name: 'Deep Scanner',
    desc: '+110 scan range, −2 scan fuel',
    base: 110,
    max: 3,
  },
];

export function levelOf(ship, id) {
  return ship.upgrades[id] ?? 0;
}

export function maxFuel(ship) {
  return SHIP.fuel + levelOf(ship, 'tank') * 35;
}

export function thrustOf(ship) {
  return SHIP.accel + levelOf(ship, 'engine') * 70;
}

export function maxSpeedOf(ship) {
  return SHIP.maxSpeed + levelOf(ship, 'engine') * 38;
}

export function scanRangeOf(ship) {
  return SCAN.range + levelOf(ship, 'scanner') * 110;
}

export function scanCostOf(ship) {
  return Math.max(2, SCAN.cost - levelOf(ship, 'scanner') * 2);
}

/** The next price of an upgrade, or null when it is already at its top level. */
export function costOf(ship, id) {
  const def = UPGRADES.find((upgrade) => upgrade.id === id);
  if (def === undefined) return null;
  const level = levelOf(ship, id);
  if (level >= def.max) return null;
  return def.base * (level + 1);
}

/** Everything a station menu needs to draw one upgrade row. */
export function upgradeRows(state) {
  const ship = state.ship;
  return UPGRADES.map((def) => {
    const level = levelOf(ship, def.id);
    const maxed = level >= def.max;
    const cost = maxed ? null : def.base * (level + 1);
    return {
      ...def,
      level,
      maxed,
      cost,
      affordable: cost !== null && canAfford(state, cost),
    };
  });
}

/** Buy one level of an upgrade. Returns true when the purchase went through. */
export function buyUpgrade(state, id) {
  const def = UPGRADES.find((upgrade) => upgrade.id === id);
  if (def === undefined) return false;
  const ship = state.ship;
  const level = levelOf(ship, id);
  if (level >= def.max) {
    setToast(state, `${def.name} is already at its limit`, 2.2, 'warn');
    return false;
  }
  const cost = def.base * (level + 1);
  if (!canAfford(state, cost)) {
    setToast(state, `Need ${cost} cr for ${def.name}`, 2.2, 'warn');
    return false;
  }
  spendCredits(state, cost);
  ship.upgrades[id] = level + 1;
  if (id === 'tank') ship.fuel = Math.min(maxFuel(ship), ship.fuel + 35);
  addLog(state, `Installed ${def.name} Mk ${level + 2} (−${cost} cr)`, 'trade');
  setToast(state, `${def.name} Mk ${level + 2} installed`, 2.8, 'good');
  return true;
}
