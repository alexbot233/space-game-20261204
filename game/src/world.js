// The universe and its ground truth: seven star systems with orbiting worlds, drift asteroids,
// and a generator for each planet's rover surface. Nothing here draws or knows about screens. A
// world is a plain state object, so a run can be thrown away and rebuilt from its seed.
import {
  MAP, MINERALS, PLANET_NAMES, PLANET_TYPES, SURFACE, SYSTEMS,
} from './config.js';
import { between, createRandom, pick } from './random.js';

const TAU = Math.PI * 2;
const TYPE_KEYS = ['verdant', 'ice', 'ember', 'crystal', 'dusk'];

/** One position on a torus, the shortest way: -size/2 .. size/2. */
export function wrapDelta(delta, size) {
  return ((delta + size / 2) % size + size) % size - size / 2;
}

/** Wrap a coordinate into [0, size). */
export function wrapValue(value, size) {
  return ((value % size) + size) % size;
}

/** Distance on a wrapping map, on each axis. */
export function torusDistance(ax, ay, bx, by) {
  const dx = wrapDelta(bx - ax, MAP.width);
  const dy = wrapDelta(by - ay, MAP.height);
  return Math.hypot(dx, dy);
}

/** Where a planet is now: an elliptical orbit around its star, advanced by `time`. */
export function planetPosition(system, planet, time) {
  const angle = planet.angle + time * planet.speed;
  return {
    x: system.x + Math.cos(angle) * planet.orbit,
    y: system.y + Math.sin(angle) * planet.orbit * 0.72,
  };
}

/**
 * Build a fresh universe from a seed. The returned object is the entire run: ship and rover are
 * added by their own modules, while systems, asteroids and discovery state start here.
 */
export function createWorld(seed) {
  const random = createRandom((seed ^ 0x9e3779b9) >>> 0);
  const systems = [];
  let planetId = 0;
  let nameIndex = 0;

  for (let index = 0; index < SYSTEMS.length; index += 1) {
    const def = SYSTEMS[index];
    const count = 2 + (random() < 0.55 ? 1 : 0);
    const planets = [];
    for (let slot = 0; slot < count; slot += 1) {
      const typeKey = TYPE_KEYS[(index * 2 + slot + (seed & 3)) % TYPE_KEYS.length];
      const radius = between(random, 20, 35) + (typeKey === 'crystal' ? 4 : 0);
      planets.push({
        id: planetId,
        systemId: index,
        name: PLANET_NAMES[nameIndex % PLANET_NAMES.length],
        type: typeKey,
        orbit: 82 + slot * 66 + between(random, 0, 24),
      angle: random() * TAU,
      speed: (random() < 0.5 ? -1 : 1) * between(random, 0.018, 0.052),
        radius,
        station: slot === 0 && index % 2 === 0,
        scanned: false,
        landed: false,
        finds: {},
      });
      planetId += 1;
      nameIndex += 1;
    }
    systems.push({
      id: index,
      name: def.name,
      x: def.x,
      y: def.y,
      star: def.star,
      planets,
      charted: false,
      visited: false,
    });
  }

  const asteroids = [];
  for (let index = 0; index < 20; index += 1) {
    let x = 0;
    let y = 0;
    let tries = 0;
    do {
      x = between(random, 180, MAP.width - 180);
      y = between(random, 180, MAP.height - 180);
      tries += 1;
    } while (tries < 24 && systems.some((system) => torusDistance(x, y, system.x, system.y) < 340));
    const radius = between(random, 11, 29);
    asteroids.push({
      id: index,
      x,
      y,
      vx: between(random, -13, 13),
      vy: between(random, -13, 13),
      r: radius,
      rot: random() * TAU,
      spin: between(random, -0.32, 0.32),
      shape: Array.from({ length: 7 }, (_, point) => 0.72 + random() * 0.48 + Math.sin(point * 2.1) * 0.08),
    });
  }

  const startSystem = systems[0];
  const startPlanet = startSystem.planets[0];
  const startPos = planetPosition(startSystem, startPlanet, 0);
  const start = {
    x: wrapValue(startPos.x + startPlanet.radius + 86, MAP.width),
    y: startPos.y,
    systemId: 0,
    planetId: startPlanet.id,
  };

  return {
    seed: seed >>> 0,
    time: 0,
    mode: 'space',
    systems,
    asteroids,
    start,
    ship: null,
    rover: null,
    surface: null,
    cargo: [],
    credits: 0,
    log: [],
    milestones: {},
    found: {},
    stats: { charted: 0, landed: 0, crystals: 0, scans: 0, anomalies: 0, sold: 0, earned: 0, docks: 0 },
    navTarget: null,
    docked: null,
    toast: null,
    transition: null,
    over: null,
    fx: { particles: [], rings: [], floaters: [] },
  };
}

/** Move time forward and let the asteroids drift (and wrap). */
export function updateWorld(state, dt) {
  state.time += dt;
  for (const asteroid of state.asteroids) {
    asteroid.x = wrapValue(asteroid.x + asteroid.vx * dt, MAP.width);
    asteroid.y = wrapValue(asteroid.y + asteroid.vy * dt, MAP.height);
    asteroid.rot += asteroid.spin * dt;
  }
}

/** The system whose star is nearest the given point. */
export function nearestSystem(state, x, y) {
  let best = null;
  let bestDistance = Infinity;
  for (const system of state.systems) {
    const distance = torusDistance(x, y, system.x, system.y);
    if (distance < bestDistance) {
      best = system;
      bestDistance = distance;
    }
  }
  return { system: best, distance: bestDistance };
}

/** The planet nearest a point, with its live orbit position and the distance to its centre. */
export function nearestPlanet(state, x, y) {
  let best = null;
  let bestDistance = Infinity;
  let bestPosition = null;
  for (const system of state.systems) {
    for (const planet of system.planets) {
      const position = planetPosition(system, planet, state.time);
      const distance = torusDistance(x, y, position.x, position.y);
      if (distance < bestDistance) {
        best = { system, planet, position };
        bestDistance = distance;
        bestPosition = position;
      }
    }
  }
  return best === null ? null : { system: best.system, planet: best.planet, x: bestPosition.x, y: bestPosition.y, distance: bestDistance };
}

/** The nearest planet that has a station ring, for docking. */
export function nearestStation(state, x, y) {
  let best = null;
  let bestDistance = Infinity;
  for (const system of state.systems) {
    for (const planet of system.planets) {
      if (!planet.station) continue;
      const position = planetPosition(system, planet, state.time);
      const distance = torusDistance(x, y, position.x, position.y);
      if (distance < bestDistance) {
        best = { system, planet, x: position.x, y: position.y, distance };
        bestDistance = distance;
      }
    }
  }
  return best;
}

/** The nearest moving asteroid, used for collision checks. */
export function nearestAsteroid(state, x, y) {
  let best = null;
  let bestDistance = Infinity;
  for (const asteroid of state.asteroids) {
    const distance = torusDistance(x, y, asteroid.x, asteroid.y);
    if (distance < bestDistance) {
      best = asteroid;
      bestDistance = distance;
    }
  }
  return best === null ? null : { asteroid: best, distance: bestDistance };
}

/** Pick a planet kind anywhere in the galaxy (used by the deterministic screenshot scenes). */
export function firstPlanetOfType(state, type) {
  for (const system of state.systems) {
    for (const planet of system.planets) if (planet.type === type) return { system, planet };
  }
  const system = state.systems[0];
  return { system, planet: system.planets[0] };
}

/** All mineral kinds a world can yield, primary first. */
export function mineralKindsFor(planet) {
  const type = PLANET_TYPES[planet.type];
  return type.minerals.slice();
}

/**
 * Generate the surface of one planet. The terrain, boulders and crystal deposits are deterministic
 * from the run's seed and the planet's id, and the whole thing is plain data the rover module
 * drives around. The landing pad sits at the centre with elbow room cleared for it.
 */
export function createSurface(state, system, planet) {
  const seed = (Math.imul(state.seed, 0x9e3779b1) ^ Math.imul(planet.id + 1, 0x85ebca6b) ^ 0x27d4eb2f) >>> 0;
  const random = createRandom(seed);
  const type = PLANET_TYPES[planet.type];
  const landing = { x: SURFACE.width / 2, y: SURFACE.height / 2 };
  const patches = [];
  const craters = [];
  const pebbles = [];

  for (let index = 0; index < 30; index += 1) {
    patches.push({
      x: between(random, 0, SURFACE.width),
      y: between(random, 0, SURFACE.height),
      r: between(random, 80, 330),
      color: random() < 0.5 ? type.ground2 : type.decal,
      alpha: between(random, 0.08, 0.24),
    });
  }
  for (let index = 0; index < 22; index += 1) {
    craters.push({
      x: between(random, 80, SURFACE.width - 80),
      y: between(random, 80, SURFACE.height - 80),
      r: between(random, 16, 62),
      alpha: between(random, 0.10, 0.26),
    });
  }
  for (let index = 0; index < 90; index += 1) {
    pebbles.push({
      x: between(random, 0, SURFACE.width),
      y: between(random, 0, SURFACE.height),
      r: between(random, 1, 3.4),
      alpha: between(random, 0.18, 0.5),
    });
  }

  const rocks = [];
  for (let index = 0; index < 32; index += 1) {
    for (let attempt = 0; attempt < 30; attempt += 1) {
      const x = between(random, 110, SURFACE.width - 110);
      const y = between(random, 110, SURFACE.height - 110);
      const r = between(random, 20, 54);
      if (Math.hypot(x - landing.x, y - landing.y) < 220 + r) continue;
      if (rocks.some((rock) => Math.hypot(x - rock.x, y - rock.y) < r + rock.r + 28)) continue;
      rocks.push({
        x, y, r,
        seed: random() * 100,
        shade: between(random, 0.82, 1.18),
        points: Array.from({ length: 8 }, (_, point) => 0.78 + random() * 0.36 + Math.sin(point * 1.7) * 0.06),
      });
      break;
    }
  }

  const crystals = [];
  const targetCount = 18 + Math.floor(random() * 7);
  for (let index = 0; index < targetCount; index += 1) {
    for (let attempt = 0; attempt < 40; attempt += 1) {
      const x = between(random, 120, SURFACE.width - 120);
      const y = between(random, 120, SURFACE.height - 120);
      if (Math.hypot(x - landing.x, y - landing.y) < 150) continue;
      if (rocks.some((rock) => Math.hypot(x - rock.x, y - rock.y) < rock.r + 34)) continue;
      if (crystals.some((crystal) => Math.hypot(x - crystal.x, y - crystal.y) < 54)) continue;
      let kind = random() < 0.72 ? type.minerals[0] : pick(random, type.minerals);
      if (type.rareChance !== undefined && random() < type.rareChance) kind = 'pearl';
      const mineral = MINERALS[kind];
      crystals.push({
        id: crystals.length,
        x, y,
        kind,
        name: mineral.name,
        value: mineral.value,
        color: mineral.color,
        glow: mineral.glow,
        rare: mineral.rare === true,
        size: between(random, 8, 15) * (mineral.rare ? 1.25 : 1),
        phase: random() * TAU,
        collected: false,
        seen: true,
      });
      break;
    }
  }

  return {
    systemId: system.id,
    systemName: system.name,
    planetId: planet.id,
    planetName: planet.name,
    planetType: planet.type,
    typeKey: planet.type,
    type,
    width: SURFACE.width,
    height: SURFACE.height,
    landing,
    rocks,
    crystals,
    patches,
    craters,
    pebbles,
    refuelLeft: 1, // one free emergency refuel per landing from the lander reserve
    scans: 0,
    seed,
  };
}
