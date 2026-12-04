// The deterministic screenshot scenes behind ?shot=start|play|end. Each one builds the same world
// from the seed, then stages a real game state (title backdrop, a working surface scene, or the
// game-over screen) and hands it to the normal renderer. Nothing here fakes pixels: the HUD, the
// rover, the lander, the crystals and the log are the game's own modules drawing live state.
// The same seed always produces the same scene for reproducible screenshots.
import { MINERALS, ROVER } from './config.js';
import { createCamera, snapCamera } from './camera.js';
import { createWorld, createSurface, firstPlanetOfType, planetPosition } from './world.js';
import { createShip } from './ship.js';
import { createRover } from './rover.js';
import { SCREEN } from './screens.js';
import { createRandom } from './random.js';

function makeShip(state) {
  const ship = createShip(state.start.x, state.start.y);
  state.ship = ship;
  return ship;
}

function logAt(state, t, text, kind) {
  state.log.push({ t, text, kind });
}

function itemOf(kind) {
  const mineral = MINERALS[kind];
  return {
    kind,
    name: mineral.name,
    value: mineral.value,
    color: mineral.color,
    glow: mineral.glow,
    rare: mineral.rare === true,
  };
}

function stagedCrystal(kind, x, y, id, phase) {
  const mineral = MINERALS[kind];
  return {
    id,
    x,
    y,
    kind,
    name: mineral.name,
    value: mineral.value,
    color: mineral.color,
    glow: mineral.glow,
    rare: mineral.rare === true,
    size: mineral.rare ? 15 : 10,
    phase,
    collected: false,
    seen: true,
  };
}

function seedCommonLog(state) {
  logAt(state, 2, 'Charted Vela Reach', 'system');
  logAt(state, 9, 'Scanned Lorn — Verdant world, Amber Spore', 'scan');
  logAt(state, 14, 'Landed on Lorn · Vela Reach', 'planet');
  logAt(state, 15, 'Milestone — First landing — boots on alien ground', 'milestone');
  logAt(state, 22, 'Found Amber Spore on Lorn', 'mineral');
}

function stageStart(seed) {
  const state = createWorld(seed);
  const ship = makeShip(state);
  const system = state.systems[0];
  const planet = system.planets[0];
  system.charted = true;
  system.visited = true;
  planet.scanned = true;
  planet.landed = false;
  state.stats.charted = 1;
  state.found['0:spore'] = true;
  seedCommonLog(state);
  state.time = 18.4;
  state.best = 612;

  const position = planetPosition(system, planet, state.time);
  ship.x = 0;
  ship.y = 0;
  ship.angle = -0.62;
  const camera = createCamera(0, 0);
  // Frame a planet and the ship in the upper-left of the title screen, above the panel.
  camera.x = position.x + 390;
  camera.y = position.y + 210;
  ship.x = position.x + planet.radius + 86;
  ship.y = position.y;
  snapCamera(camera, camera.x, camera.y);
  return { state, camera, screen: SCREEN.TITLE };
}

function stagePlay(seed) {
  const state = createWorld(seed);
  makeShip(state);
  const { system, planet } = firstPlanetOfType(state, 'crystal');
  system.charted = true;
  system.visited = true;
  planet.scanned = true;
  planet.landed = true;

  const surface = createSurface(state, system, planet);
  state.mode = 'surface';
  state.surface = surface;
  const rover = createRover(surface.landing.x + 218, surface.landing.y + 30);
  rover.angle = -0.5;
  state.rover = rover;

  // Make a clear little stage around the rover and add a rich, visible cluster of deposits.
  surface.rocks = surface.rocks.filter((rock) => Math.hypot(rock.x - rover.x, rock.y - rover.y) > 130);
  const offsets = [
    ['crystal', 138, -96, 0.3],
    ['crystal', 238, 34, 1.7],
    ['ice', 86, 154, 2.6],
    ['pearl', -158, 96, 4.1],
    ['crystal', 306, -142, 5.3],
    ['ice', -246, -122, 0.9],
  ];
  offsets.forEach(([kind, dx, dy, phase], index) => {
    const x = rover.x + dx;
    const y = rover.y + dy;
    surface.rocks = surface.rocks.filter((rock) => Math.hypot(rock.x - x, rock.y - y) > rock.r + 42);
    surface.crystals.push(stagedCrystal(kind, x, y, 100 + index, phase));
  });

  rover.cargo = [itemOf('crystal'), itemOf('ice'), itemOf('crystal')];
  state.cargo = [itemOf('crystal'), itemOf('crystal'), itemOf('ice'), itemOf('pearl')];
  state.credits = 212;
  state.best = 612;
  state.ship.fuel = 58;
  state.ship.hull = 86;
  state.ship.upgrades.tank = 1;
  state.ship.upgrades.scanner = 1;
  state.stats = {
    charted: 4, landed: 2, crystals: 7, scans: 4, anomalies: 1, sold: 3, earned: 325, docks: 2,
  };
  for (let index = 0; index < 4; index += 1) state.systems[index].charted = true;
  state.systems[0].visited = true;
  state.systems[1].visited = true;
  state.milestones = {
    first_landing: true,
    first_crystal: true,
    cartographer: true,
    anomaly: true,
  };
  state.surface.scans = 1;
  state.surface.refuelLeft = 1;
  state.time = 73.5;
  state.log = [];
  logAt(state, 2, 'Charted Vela Reach', 'system');
  logAt(state, 9, 'Scanned Lorn — Verdant world, Amber Spore', 'scan');
  logAt(state, 14, 'Landed on Lorn · Vela Reach', 'planet');
  logAt(state, 15, 'Milestone — First landing — boots on alien ground', 'milestone');
  logAt(state, 22, 'Found Amber Spore on Lorn', 'mineral');
  logAt(state, 31, 'Charted Cinderfall', 'system');
  logAt(state, 38, 'Charted Orion Spur', 'system');
  logAt(state, 44, 'Milestone — Three systems charted', 'milestone');
  logAt(state, 51, 'Sold 3 crystals for 108 cr at Lorn Station', 'trade');
  logAt(state, 58, 'Charted Tessera', 'system');
  logAt(state, 63, `Landed on ${planet.name} · ${system.name}`, 'planet');
  logAt(state, 66, `Found Resonance Shard on ${planet.name}`, 'mineral');
  logAt(state, 69, `Rare anomaly: Void Pearl · ${planet.name}`, 'anomaly');
  logAt(state, 72, 'Milestone — Rare anomaly catalogued', 'milestone');

  state.toast = { text: '3 crystal signatures in range', life: 2.4, max: 2.4, tone: 'info' };
  const random = createRandom((seed * 17 + 5) >>> 0);
  const ring = { x: rover.x, y: rover.y, color: '#64e7ff', maxRadius: ROVER.scanRange, life: 0.62, maxLife: 1.15, width: 2.5 };
  state.fx.rings.push(ring);
  state.fx.rings.push({ ...ring, life: 0.28, maxLife: 1.15 });
  for (let index = 0; index < 14; index += 1) {
    const angle = random() * Math.PI * 2;
    const speed = 30 + random() * 80;
    state.fx.particles.push({
      x: rover.x + offsets[0][1],
      y: rover.y + offsets[0][2],
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      color: MINERALS.crystal.glow,
      size: 1.5 + random() * 2.2,
      life: 0.35 + random() * 0.4,
      maxLife: 0.75,
      gravity: 0,
    });
  }
  state.fx.floaters.push({ x: rover.x + offsets[0][1], y: rover.y + offsets[0][2] - 20, text: 'Resonance Shard +34 cr', color: MINERALS.crystal.glow, life: 0.85, maxLife: 1.1 });

  const camera = createCamera(rover.x, rover.y);
  snapCamera(camera, rover.x, rover.y);
  return { state, camera, screen: SCREEN.PLAY };
}

function stageEnd(seed) {
  const state = createWorld(seed);
  const ship = makeShip(state);
  const { system, planet } = firstPlanetOfType(state, 'ember');
  const position = planetPosition(system, planet, 300);
  ship.x = position.x + planet.radius + 120;
  ship.y = position.y - 44;
  ship.angle = 2.3;
  ship.fuel = 0;
  ship.hull = 37;
  ship.upgrades.tank = 1;
  ship.upgrades.engine = 1;
  ship.upgrades.scanner = 1;
  state.time = 312.8;
  state.mode = 'space';
  state.credits = 468;
  state.best = 612;
  state.stats = {
    charted: 5, landed: 3, crystals: 14, scans: 9, anomalies: 1, sold: 9, earned: 486, docks: 3,
  };
  for (let index = 0; index < 5; index += 1) state.systems[index].charted = true;
  state.systems[0].visited = true;
  state.systems[1].visited = true;
  state.systems[2].visited = true;
  state.milestones = {
    first_landing: true,
    first_crystal: true,
    cartographer: true,
    anomaly: true,
    wanderer: false,
    merchant: true,
  };
  state.cargo = [itemOf('ember'), itemOf('crystal'), itemOf('pearl')];
  state.log = [];
  logAt(state, 10, 'Charted Vela Reach', 'system');
  logAt(state, 26, 'Charted Cinderfall', 'system');
  logAt(state, 41, 'Charted Aurora Well', 'system');
  logAt(state, 44, 'Milestone — Three systems charted', 'milestone');
  logAt(state, 58, 'Landed on Sable · Cinderfall', 'planet');
  logAt(state, 62, 'Found Resonance Shard on Sable', 'mineral');
  logAt(state, 79, 'Landed on Wisp · Aurora Well', 'planet');
  logAt(state, 94, 'Charted Kestrel Rift', 'system');
  logAt(state, 118, 'Charted Lumen Expanse', 'system');
  logAt(state, 141, 'Milestone — Two hundred credits earned', 'milestone');
  logAt(state, 188, 'Found Void Pearl on Morrow', 'anomaly');
  logAt(state, 190, 'Milestone — Rare anomaly catalogued', 'milestone');
  logAt(state, 233, 'Landed on Morrow · Kestrel Rift', 'planet');
  logAt(state, 301, 'Sold 9 crystals for 486 cr at Cinderfall Station', 'trade');
  logAt(state, 312, 'Out of fuel — drifting between the stars', 'system');
  state.over = {
    title: 'ADRIFT',
    cause: 'Out of fuel between the stars. The Vela Expanse keeps its secrets.',
  };
  state.navTarget = system.id;

  const camera = createCamera(ship.x, ship.y);
  snapCamera(camera, ship.x, ship.y);
  return { state, camera, screen: SCREEN.OVER };
}

/**
 * Build the named scene. `start` and anything unknown give the title backdrop, `play` a working
 * surface scene, `end` the game-over screen. The same seed always gives the same scene.
 */
export function stageShot(name, seed) {
  if (name === 'play') return stagePlay(seed);
  if (name === 'end') return stageEnd(seed);
  return stageStart(seed);
}
