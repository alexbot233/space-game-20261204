// Fuel is the run's clock. Thrust burns it continuously, scans and landings cost a lump, and the
// tank can be refilled at a station for credits or once per landing from the lander's reserve.
import { PRICES } from './config.js';
import { canAfford, spendCredits } from './credits.js';
import { addLog, setToast } from './discovery.js';
import { maxFuel } from './upgrades.js';

export function fuelRatio(state) {
  return maxFuel(state.ship) === 0 ? 0 : Math.max(0, Math.min(1, state.ship.fuel / maxFuel(state.ship)));
}

export function canSpendFuel(state, amount) {
  return state.ship.fuel >= amount;
}

/** Burn `amount` fuel. Returns false when the tank was already dry. */
export function drainFuel(state, amount) {
  if (amount <= 0) return true;
  if (state.ship.fuel <= 0) return false;
  state.ship.fuel = Math.max(0, state.ship.fuel - amount);
  return true;
}

export function addFuel(state, amount) {
  state.ship.fuel = Math.min(maxFuel(state.ship), state.ship.fuel + amount);
}

export function fillFuel(state) {
  state.ship.fuel = maxFuel(state.ship);
}

/** What a full refuel costs at a station right now. */
export function refuelCost(state) {
  const missing = maxFuel(state.ship) - state.ship.fuel;
  if (missing <= 0.01) return 0;
  return Math.max(PRICES.refuelFloor, Math.ceil(missing * PRICES.refuelPerUnit));
}

/** Pay for and apply a station refuel. Returns what happened for the caller's sound/HUD. */
export function stationRefuel(state) {
  const cost = refuelCost(state);
  if (cost === 0) {
    setToast(state, 'Tank already full', 2.2, 'warn');
    return { ok: false, reason: 'full', cost: 0 };
  }
  if (!canAfford(state, cost)) {
    setToast(state, `Need ${cost} cr to refuel`, 2.2, 'warn');
    return { ok: false, reason: 'credits', cost };
  }
  spendCredits(state, cost);
  fillFuel(state);
  const stationName = state.docked !== null ? state.docked.planetName : 'the station';
  addLog(state, `Refuelled at ${stationName} (−${cost} cr)`, 'trade');
  setToast(state, `Tank filled · −${cost} cr`, 2.6, 'good');
  return { ok: true, reason: 'ok', cost };
}
