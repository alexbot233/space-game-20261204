// The run's memory: the discovery log, the chart of visited systems, and the milestones that
// reward exploring. Every module reports what happened here, so the HUD, the log panel and the
// game-over screen all read one honest record.

const LOG_LIMIT = 140;

const MILESTONES = [
  { id: 'first_landing', text: 'First landing — boots on alien ground', when: (state) => state.stats.landed >= 1 },
  { id: 'first_crystal', text: 'First crystal recovered', when: (state) => state.stats.crystals >= 1 },
  { id: 'cartographer', text: 'Three systems charted', when: (state) => state.stats.charted >= 3 },
  { id: 'anomaly', text: 'Rare anomaly catalogued', when: (state) => state.stats.anomalies >= 1 },
  { id: 'wanderer', text: 'Five worlds walked', when: (state) => state.stats.landed >= 5 },
  { id: 'merchant', text: 'Two hundred credits earned', when: (state) => state.stats.earned >= 200 },
  { id: 'full_chart', text: 'The whole Vela Expanse charted', when: (state) => state.stats.charted >= state.systems.length },
];

/** Add one line to the discovery log (newest last). */
export function addLog(state, text, kind = 'info') {
  state.log.push({ t: state.time, text, kind });
  if (state.log.length > LOG_LIMIT) state.log.splice(0, state.log.length - LOG_LIMIT);
}

/** Show a short message above the HUD prompt. */
export function setToast(state, text, seconds = 2.6, tone = 'info') {
  // Toasts are rendered by the HUD; milestone tone is styled distinctly.
  state.toast = { text, life: seconds, max: seconds, tone };
}

/** Age the toast; called once per fixed step. */
export function updateDiscovery(state, dt) {
  if (state.toast !== null) {
    state.toast.life -= dt;
    if (state.toast.life <= 0) state.toast = null;
  }
}

function recountCharted(state) {
  let charted = 0;
  for (const system of state.systems) if (system.charted) charted += 1;
  state.stats.charted = charted;
}

/** Mark a system charted, recording the moment once. Returns true when this is new. */
export function chartSystem(state, system) {
  if (system.charted) return false;
  system.charted = true;
  recountCharted(state);
  addLog(state, `Charted ${system.name}`, 'system');
  checkMilestones(state);
  return true;
}

/** Enter a system: its star is charted and the moment is logged the first time. */
export function visitSystem(state, system) {
  if (!system.visited) {
    system.visited = true;
    addLog(state, `Entered ${system.name}`, 'system');
  }
  return chartSystem(state, system);
}

/** Record a landing on a world, once per world. */
export function landPlanet(state, system, planet) {
  chartSystem(state, system);
  if (planet.landed) return false;
  planet.landed = true;
  state.stats.landed += 1;
  addLog(state, `Landed on ${planet.name} · ${system.name}`, 'planet');
  checkMilestones(state);
  return true;
}

/** Record one collected crystal. First finds are logged with the world that yielded them. */
export function recordMineral(state, mineral, planetId, planetName) {
  state.stats.crystals += 1;
  if (mineral.rare) state.stats.anomalies += 1;
  const key = `${planetId}:${mineral.kind}`;
  if (!state.found[key]) {
    state.found[key] = true;
    addLog(state, `Found ${mineral.name} on ${planetName}`, mineral.rare ? 'anomaly' : 'mineral');
  }
  if (mineral.rare) addLog(state, `Rare anomaly: ${mineral.name} · ${planetName}`, 'anomaly');
  checkMilestones(state);
}

/** Award any milestones whose conditions now hold. */
export function checkMilestones(state) {
  for (const milestone of MILESTONES) {
    if (state.milestones[milestone.id]) continue;
    if (!milestone.when(state)) continue;
    state.milestones[milestone.id] = true;
    addLog(state, `Milestone — ${milestone.text}`, 'milestone');
    setToast(state, `Milestone: ${milestone.text}`, 3.4, 'milestone');
  }
}

/** How many milestones have been earned. */
export function milestoneCount(state) {
  return Object.keys(state.milestones).length;
}

/** The newest `count` log lines, oldest first. */
export function recentLog(state, count) {
  return state.log.slice(Math.max(0, state.log.length - count));
}
