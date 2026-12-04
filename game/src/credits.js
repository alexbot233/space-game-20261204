// Money and cargo. Crystals live in the ship's hold until they are sold at a station; credits buy
// fuel, repairs and upgrades. This module owns the wallet and the tally of a run's earnings.
import { addLog, checkMilestones, setToast } from './discovery.js';

export function cargoCount(state) {
  return state.cargo.length;
}

export function cargoValue(state) {
  let total = 0;
  for (const item of state.cargo) total += item.value;
  return total;
}

export function addCredits(state, amount) {
  if (amount <= 0) return;
  state.credits += amount;
  state.stats.earned += amount;
}

export function canAfford(state, amount) {
  return state.credits >= amount;
}

/** Pay `amount` credits, or return false and leave the wallet untouched. */
export function spendCredits(state, amount) {
  if (amount <= 0) return true;
  if (state.credits < amount) return false;
  state.credits -= amount;
  return true;
}

/**
 * Sell every crystal in the hold at the current station. Returns the count and the credits paid,
 * or zeros when the hold is empty. The station's name is read from `state.docked`.
 */
export function sellAllCargo(state) {
  if (state.cargo.length === 0) {
    setToast(state, 'Hold empty — nothing to sell', 2.2, 'warn');
    return { count: 0, total: 0 };
  }
  const count = state.cargo.length;
  const total = cargoValue(state);
  state.cargo = [];
  addCredits(state, total);
  state.stats.sold += count;
  const where = state.docked !== null ? state.docked.planetName : 'the station';
  addLog(state, `Sold ${count} crystal${count === 1 ? '' : 's'} for ${total} cr at ${where}`, 'trade');
  setToast(state, `Sold ${count} crystal${count === 1 ? '' : 's'} · +${total} cr`, 2.8, 'good');
  checkMilestones(state);
  return { count, total };
}
