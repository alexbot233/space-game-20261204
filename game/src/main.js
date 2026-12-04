// Boot and the one loop. It owns the run's screens, translates input into game actions, advances
// the fixed-step simulation, keeps the camera and audio in step, and hands everything to the
// renderer. ?seed=N fixes the universe; ?shot=start|play|end stages the screenshot scene.
import {
  BEST_KEY, MAP, MINERALS, PLANET_TYPES, PRICES, SHIP, STEP,
} from './config.js';
import { createAudio } from './audio.js';
import { createCamera, followCamera, shakeCamera, snapCamera } from './camera.js';
import { sellAllCargo } from './credits.js';
import {
  addLog, chartSystem, landPlanet, setToast, updateDiscovery, visitSystem,
} from './discovery.js';
import { addBurst, addRing, addTrail, updateFx } from './fx.js';
import { canSpendFuel, drainFuel, stationRefuel } from './fuel.js';
import { ACTION, createInput } from './input.js';
import { createRenderer } from './render.js';
import {
  createRover, distanceToLander, interactRover, launchStatus, refuelAtShip, updateRover,
} from './rover.js';
import { SCREEN, galaxyMapHit, stationButtons, stationHit } from './screens.js';
import { createWorld, createSurface, nearestPlanet, nearestStation, nearestSystem, planetPosition, updateWorld, wrapValue } from './world.js';
import { createShip, collideAsteroids, repairHull, updateShip } from './ship.js';
import { stageShot } from './shots.js';
import { buyUpgrade, maxSpeedOf, scanCostOf, scanRangeOf } from './upgrades.js';

const MAX_FRAME = 0.22;
const MENU_ACTIONS = [ACTION.MENU1, ACTION.MENU2, ACTION.MENU3, ACTION.MENU4, ACTION.MENU5, ACTION.MENU6];

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const renderer = createRenderer(canvas, seed);

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Private windows can refuse storage; the best haul then lasts this visit only.
  }
}

function freshRun() {
  const world = createWorld(seed);
  world.ship = createShip(world.start.x, world.start.y);
  world.best = readBest();
  const startSystem = world.systems[0];
  startSystem.charted = true;
  startSystem.visited = true;
  world.stats.charted = 1;
  return world;
}

function announce(message) {
  if (status !== null) status.textContent = message;
}

function runShot(name) {
  const scene = stageShot(name, seed);
  let painted = 0;
  function paint() {
    scene.state.uiMouse = { x: -1, y: -1 };
    renderer.draw(scene.state, {
      screen: scene.screen,
      camera: scene.camera,
      stationOpen: false,
      mapOpen: false,
      logOpen: false,
    });
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const audio = createAudio();
  const input = createInput(canvas, () => audio.unlock());
  let state = freshRun();
  let camera = createCamera(state.ship.x, state.ship.y);
  snapCamera(camera, state.ship.x, state.ship.y);
  let screen = SCREEN.TITLE;
  let mapOpen = false;
  let logOpen = false;
  let stationOpen = false;
  let paused = false;
  let accumulator = 0;
  let last = performance.now();

  function startRun() {
    state = freshRun();
    camera = createCamera(state.ship.x, state.ship.y);
    snapCamera(camera, state.ship.x, state.ship.y);
    screen = SCREEN.PLAY;
    mapOpen = false;
    logOpen = false;
    stationOpen = false;
    paused = false;
    accumulator = 0;
    state.strandedTimer = 0;
    addLog(state, 'Course set — the Vela Expanse awaits', 'info');
    setToast(state, 'WASD / Arrows to thrust · E scan · L land', 3.4, 'info');
    announce('Stellar Drift. Pilot the ship, scan a world, and land.');
    audio.unlock();
    audio.dock();
  }

  function endRun(title, cause) {
    if (screen === SCREEN.OVER) return;
    screen = SCREEN.OVER;
    state.over = { title, cause };
    const haul = Math.max(0, Math.floor(state.credits));
    if (haul > (state.best ?? 0)) {
      state.best = haul;
      saveBest(haul);
    }
    mapOpen = false;
    logOpen = false;
    stationOpen = false;
    audio.thrust(false);
    audio.gameover();
    announce(`Voyage over. ${title}. ${state.stats.charted} systems charted, ${state.stats.crystals} crystals, ${haul} credits.`);
  }

  function scanPlanet() {
    const near = nearestPlanet(state, state.ship.x, state.ship.y);
    if (near === null || near.distance > scanRangeOf(state.ship) + near.planet.radius) {
      setToast(state, 'No planet in scanner range', 2.2, 'warn');
      audio.alert();
      return;
    }
    if (near.planet.scanned) {
      setToast(state, `${near.planet.name} is already charted`, 2.2, 'warn');
      audio.alert();
      return;
    }
    const cost = scanCostOf(state.ship);
    if (!canSpendFuel(state, cost)) {
      setToast(state, `Need ${cost} fuel to scan`, 2.2, 'warn');
      audio.alert();
      return;
    }
    drainFuel(state, cost);
    near.planet.scanned = true;
    state.stats.scans += 1;
    chartSystem(state, near.system);
    const type = PLANET_TYPES[near.planet.type];
    const minerals = type.minerals.map((key) => MINERALS[key].name).join(', ');
    addLog(state, `Scanned ${near.planet.name} — ${type.label} world, ${minerals}`, 'scan');
    setToast(state, `Scan complete: ${near.planet.name} · ${minerals}`, 3.0, 'good');
    // Scanner pulse feedback: expanding rings + a small spark burst and a blip.
    addRing(state.fx, near.x, near.y, '#64e7ff', near.planet.radius + 110, 1.15, 2.5);
    addRing(state.fx, near.x, near.y, '#d7f7ff', near.planet.radius + 70, 0.75, 1.8);
    addBurst(state.fx, near.x, near.y, '#8fe9ff', 10, 90, 0.5);
    shakeCamera(camera, 2.5);
    audio.scan();
    announce(`Scanned ${near.planet.name}. ${type.label} world.`);
  }

  function tryLand() {
    const near = nearestPlanet(state, state.ship.x, state.ship.y);
    if (near === null || near.distance > near.planet.radius + SHIP.landRange) {
      setToast(state, 'Move closer to a planet to land', 2.2, 'warn');
      audio.alert();
      return;
    }
    if (!canSpendFuel(state, SHIP.landCost)) {
      setToast(state, `Need ${SHIP.landCost} fuel to land`, 2.2, 'warn');
      audio.alert();
      return;
    }
    drainFuel(state, SHIP.landCost);
    const surface = createSurface(state, near.system, near.planet);
    state.surface = surface;
    state.mode = 'surface';
    state.rover = createRover(surface.landing.x + 74, surface.landing.y + 30);
    state.rover.angle = -Math.PI / 2;
    state.docked = null;
    state.strandedTimer = 0;
    state.transition = { kind: 'land', t: 1.1, max: 1.1 };
    landPlanet(state, near.system, near.planet);
    snapCamera(camera, state.rover.x, state.rover.y);
    // Landing feedback: dust burst at the pad and a soft camera thump.
    addBurst(state.fx, surface.landing.x, surface.landing.y, '#ffd36e', 18, 140, 0.9);
    addRing(state.fx, surface.landing.x, surface.landing.y, '#9fe8ff', 120, 0.9, 2.0);
    shakeCamera(camera, 5);
    setToast(state, `Touchdown on ${near.planet.name} — E harvest, F refuel, B launch`, 3.4, 'good');
    audio.thrust(false);
    audio.land();
    announce(`Landed on ${near.planet.name}. Drive with WASD, harvest with E.`);
  }

  function tryDock() {
    const station = nearestStation(state, state.ship.x, state.ship.y);
    if (station === null || station.distance > station.planet.radius + SHIP.stationRange) {
      setToast(state, 'No station in docking range', 2.2, 'warn');
      audio.alert();
      return;
    }
    chartSystem(state, station.system);
    state.docked = {
      systemId: station.system.id,
      planetId: station.planet.id,
      planetName: station.planet.name,
      systemName: station.system.name,
    };
    stationOpen = true;
    if (state.stats.docks === 0) addLog(state, `Docked at ${station.planet.name} Station · ${station.system.name}`, 'trade');
    state.stats.docks += 1;
    audio.dock();
    announce(`Docked at ${station.planet.name} Station. Sell cargo, refuel, repair or upgrade.`);
  }

  function doStationAction(id) {
    if (id === 'sell') {
      const result = sellAllCargo(state);
      if (result.count > 0) audio.sell();
      else audio.alert();
      return;
    }
    if (id === 'refuel') {
      const result = stationRefuel(state);
      if (result.ok) audio.refuel();
      else audio.alert();
      return;
    }
    if (id === 'repair') {
      if (repairHull(state)) audio.buy();
      else audio.alert();
      return;
    }
    if (buyUpgrade(state, id)) audio.buy();
    else audio.alert();
  }

  function tryLaunch() {
    const statusInfo = launchStatus(state);
    if (!statusInfo.ok) {
      setToast(state,
        statusInfo.reason === 'far' ? 'Return to the lander to launch' : `Need ${SHIP.launchCost} fuel to launch`,
        2.2, 'warn');
      audio.alert();
      return;
    }
    const surface = state.surface;
    const system = state.systems[surface.systemId];
    const planet = system.planets.find((item) => item.id === surface.planetId);
    drainFuel(state, SHIP.launchCost);
    const loaded = state.rover.cargo.length;
    if (loaded > 0) {
      for (const item of state.rover.cargo) state.cargo.push(item);
      state.rover.cargo = [];
      addLog(state, `Loaded ${loaded} crystal${loaded === 1 ? '' : 's'} aboard the ship`, 'cargo');
    }
    const position = planetPosition(system, planet, state.time);
    state.ship.x = wrapValue(position.x + planet.radius + 72, MAP.width);
    state.ship.y = position.y;
    state.ship.vx = 0;
    state.ship.vy = 0;
    state.ship.angle = 0;
    state.mode = 'space';
    state.surface = null;
    state.rover = null;
    state.docked = null;
    state.strandedTimer = 0;
    state.transition = { kind: 'launch', t: 1.0, max: 1.0 };
    // Launch feedback: exhaust pop around the ship's new orbit position.
    addBurst(state.fx, state.ship.x, state.ship.y, '#ffd36e', 14, 120, 0.8);
    addRing(state.fx, state.ship.x, state.ship.y, '#ffd36e', 90, 0.8, 2.0);
    addLog(state, `Launched from ${planet.name} · ${system.name}`, 'planet');
    snapCamera(camera, state.ship.x, state.ship.y);
    setToast(state, `Lift off from ${planet.name}`, 2.6, 'good');
    audio.launch();
    announce(`Lifted off from ${planet.name}.`);
  }

  function handleRoverAction() {
    const result = interactRover(state);
    if (result.kind === 'collect') {
      // Pickup pop + sound feedback for the harvest moment.
      audio.collect();
      if (result.item.rare) audio.milestone();
      addRing(state.fx, state.rover.x, state.rover.y, result.item.glow ?? '#8fe9ff', 42, 0.45, 1.8);
      announce(`Harvested ${result.item.name}.`);
    } else if (result.kind === 'deposit') {
      audio.deposit();
      announce(`Stored ${result.count} crystals in the ship.`);
    } else if (result.kind === 'scan') {
      audio.scan();
    } else if (result.kind === 'full' || result.kind === 'no-fuel' || result.kind === 'far') {
      audio.alert();
    }
  }

  function handleRefuel() {
    const result = refuelAtShip(state);
    if (result.kind === 'refuel') audio.refuel();
    else audio.alert();
  }

  function handleActions() {
    const actions = input.takeActions();
    const click = input.takeClick();

    if (screen === SCREEN.TITLE) {
      if ((actions & ACTION.CONFIRM) !== 0 || click !== null) startRun();
      return;
    }
    if (screen === SCREEN.OVER) {
      if ((actions & ACTION.CONFIRM) !== 0 || click !== null) startRun();
      return;
    }

    if (stationOpen) {
      if ((actions & (ACTION.BACK | ACTION.DOCK)) !== 0) {
        stationOpen = false;
        audio.dock();
        announce('Undocked.');
        return;
      }
      for (let index = 0; index < MENU_ACTIONS.length; index += 1) {
        if ((actions & MENU_ACTIONS[index]) !== 0) {
          const buttons = stationButtons(state);
          if (buttons[index] !== undefined) doStationAction(buttons[index].id);
          return;
        }
      }
      if (click !== null) {
        const button = stationHit(state, click.x, click.y);
        if (button !== null) doStationAction(button.id);
      }
      return;
    }

    if (mapOpen) {
      if ((actions & (ACTION.MAP | ACTION.BACK)) !== 0) {
        mapOpen = false;
        return;
      }
      if (click !== null) {
        const system = galaxyMapHit(state, click.x, click.y);
        if (system !== null) {
          state.navTarget = system.id;
          setToast(state, `Course plotted: ${system.charted ? system.name : 'uncharted system'}`, 2.8, 'info');
          addLog(state, `Course plotted for ${system.charted ? system.name : 'an uncharted system'}`, 'info');
          audio.dock();
        }
      }
      return;
    }

    if (logOpen) {
      if ((actions & (ACTION.LOG | ACTION.BACK)) !== 0) logOpen = false;
      return;
    }

    if ((actions & ACTION.PAUSE) !== 0) {
      paused = !paused;
      announce(paused ? 'Paused.' : 'Resumed.');
      return;
    }
    if (paused) {
      if ((actions & ACTION.BACK) !== 0) paused = false;
      return;
    }

    if ((actions & ACTION.MAP) !== 0) {
      mapOpen = true;
      audio.dock();
      return;
    }
    if ((actions & ACTION.LOG) !== 0) {
      logOpen = true;
      return;
    }

    if (state.mode === 'space') {
      if ((actions & ACTION.INTERACT) !== 0) scanPlanet();
      if ((actions & ACTION.LAND) !== 0) tryLand();
      if ((actions & ACTION.DOCK) !== 0) tryDock();
    } else {
      if ((actions & ACTION.INTERACT) !== 0) handleRoverAction();
      if ((actions & ACTION.REFUEL) !== 0) handleRefuel();
      if ((actions & ACTION.LAUNCH) !== 0) tryLaunch();
    }
  }

  function checkGameOver(dt) {
    if (screen !== SCREEN.PLAY) return;
    if (state.ship.hull <= 0) {
      endRun('HULL FAILURE', 'The hull gave way between the stars.');
      return;
    }
    let stuck = false;
    if (state.mode === 'space') {
      const speed = Math.hypot(state.ship.vx, state.ship.vy);
      stuck = state.ship.fuel <= 0.01 && speed < 9;
    } else {
      stuck = state.ship.fuel < SHIP.launchCost
        && state.surface.refuelLeft <= 0
        && state.credits < PRICES.refuelFloor;
    }
    state.strandedTimer = stuck ? (state.strandedTimer ?? 0) + dt : 0;
    if (state.strandedTimer > (state.mode === 'space' ? 2.2 : 3.5)) {
      if (state.mode === 'space') {
        endRun('ADRIFT', 'Out of fuel with no momentum left. The Vela Expanse keeps its secrets.');
      } else {
        endRun('STRANDED', 'The lander cannot lift with a dry tank and no credits for fuel.');
      }
    }
  }

  function stepGame(dt) {
    updateWorld(state, dt);
    updateDiscovery(state, dt);
    updateFx(state.fx, dt);

    if (state.transition !== null) {
      state.transition.t -= dt;
      if (state.transition.t <= 0) state.transition = null;
      return;
    }

    const controls = input.axis();
    if (state.mode === 'space') {
      const shipState = updateShip(state, controls, dt);
      const impact = collideAsteroids(state);
      if (impact !== null) {
        addBurst(state.fx, state.ship.x, state.ship.y, '#ffb36b', 20, 190, 0.85);
        shakeCamera(camera, 10);
        setToast(state, 'Asteroid impact — hull damaged', 2.2, 'warn');
        audio.bump();
      }
      if (shipState.thrusting && Math.random() < 0.72) {
        const back = state.ship.angle + Math.PI;
        addTrail(state.fx,
          state.ship.x + Math.cos(back) * 15,
          state.ship.y + Math.sin(back) * 15,
          Math.random() < 0.5 ? '#64e7ff' : '#ffd36e',
          Math.cos(back) * 50, Math.sin(back) * 50);
      }
      const near = nearestSystem(state, state.ship.x, state.ship.y);
      if (near.distance < 380 && !near.system.charted) {
        visitSystem(state, near.system);
        setToast(state, `Charted ${near.system.name}`, 2.8, 'good');
        audio.dock();
      }
      followCamera(camera, state.ship, dt, { wrapWidth: MAP.width, wrapHeight: MAP.height, smooth: 7 });
    } else {
      const moved = updateRover(state, controls, dt);
      if (moved.bumped) {
        audio.bump();
        shakeCamera(camera, 4);
      }
      followCamera(camera, state.rover, dt, {
        bounds: { width: state.surface.width, height: state.surface.height, viewWidth: 1280, viewHeight: 720 },
        smooth: 8,
      });
    }
    checkGameOver(dt);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const elapsed = Math.min((now - last) / 1000, MAX_FRAME);
    last = now;

    handleActions();
    state.uiMouse = input.mouse();

    if (screen === SCREEN.TITLE) {
      updateWorld(state, elapsed);
      accumulator = 0;
    } else if (screen === SCREEN.PLAY && !mapOpen && !logOpen && !stationOpen && !paused) {
      accumulator += elapsed;
      while (accumulator >= STEP && screen === SCREEN.PLAY) {
        stepGame(STEP);
        accumulator -= STEP;
      }
      if (screen !== SCREEN.PLAY) accumulator = 0;
    } else {
      accumulator = 0;
    }

    if (screen === SCREEN.PLAY && state.mode === 'space' && !mapOpen && !logOpen && !stationOpen && !paused) {
      const speed = Math.hypot(state.ship.vx, state.ship.vy);
      audio.thrust(state.ship.thrusting, Math.min(1, speed / Math.max(1, maxSpeedOf(state.ship))));
    } else {
      audio.thrust(false);
    }

    renderer.draw(state, { screen, camera, stationOpen, mapOpen, logOpen });
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN.PLAY) {
      paused = true;
      audio.thrust(false);
      announce('Paused while the tab is hidden.');
    }
  });

  announce('Stellar Drift. Press Space or click to launch.');
  requestAnimationFrame(frame);
}

if (shot !== null) runShot(shot);
else runGame();
