// Every tuning number, name and colour for Stellar Drift lives here. The playfield is a fixed
// 1280x720 logical area; the renderer scales it to the window, so nothing below depends on the
// size of the screen. The space map and each planetary surface are larger than the view and are
// explored through a camera.

/** The logical canvas size every scene is composed in. */
export const FIELD = { width: 1280, height: 720 };

/** The simulation runs at a fixed 60 updates a second whatever the display's refresh rate. */
export const STEP = 1 / 60;

/** The star map wraps at its edges: fly off one side and come back on the other. */
export const MAP = { width: 3600, height: 2400 };

/** Each landing site is a bounded stretch of surface, larger than one screen. */
export const SURFACE = { width: 2200, height: 1500 };

/** The ship: base hull, fuel, steering and the prices its actions cost in fuel. */
export const SHIP = {
  radius: 14,
  accel: 315,
  maxSpeed: 268,
  drag: 0.85,
  burn: 1.15,
  landRange: 58,
  stationRange: 92,
  landCost: 10,
  launchCost: 6,
  hull: 100,
  fuel: 100,
  damageCooldown: 0.9, // seconds of invulnerability after an asteroid hit
};

/** The rover: a light, grippy surface vehicle with a small cargo hold. */
export const ROVER = {
  radius: 13,
  accel: 585,
  maxSpeed: 232,
  drag: 4.2,
  hold: 8,
  interactRange: 66,
  shipRange: 104,
  scanCost: 2,
  scanRange: 370,
  scanCooldown: 1.35,
};

/** Scanning a planet from orbit costs fuel; a better scanner reaches further and costs less. */
export const SCAN = { range: 325, cost: 6 };

/** Station service prices. Refuel is priced per missing fuel unit; repair per missing hull. */
export const PRICES = { refuelPerUnit: 0.9, repairPerHull: 1.4, refuelFloor: 18 };

/** Colours shared by the HUD, panels and overlays. */
export const PALETTE = {
  space: '#050811',
  deep: '#0a1224',
  panel: '#0d1728',
  panelSoft: 'rgba(10, 19, 34, 0.82)',
  panelEdge: '#264563',
  text: '#eaf5ff',
  muted: '#84a0bd',
  faint: '#48647e',
  accent: '#64e7ff',
  accentSoft: 'rgba(100, 231, 255, 0.16)',
  gold: '#ffd36e',
  goldSoft: 'rgba(255, 211, 110, 0.18)',
  good: '#6df2a6',
  danger: '#ff6b74',
  fuel: '#62e6ff',
  hull: '#97a9ff',
  white: '#ffffff',
};

/** Fonts: one humanist stack for chrome, one monospaced stack for numbers and the log. */
export const FONT = '"Trebuchet MS", "Segoe UI", system-ui, sans-serif';
export const MONO = '"SFMono-Regular", Consolas, "Liberation Mono", monospace';

/** Where the best haul is remembered between visits (this browser only). */
export const BEST_KEY = 'stellar-drift.best';

/** The seven systems of the Vela Expanse, hand placed so the map reads well at a glance. */
export const SYSTEMS = [
  { name: 'Vela Reach', x: 720, y: 1270, star: '#8fe9ff' },
  { name: 'Cinderfall', x: 1430, y: 720, star: '#ffb36b' },
  { name: 'Aurora Well', x: 1960, y: 1500, star: '#9fffd0' },
  { name: 'Kestrel Rift', x: 2810, y: 760, star: '#ff9de0' },
  { name: 'Lumen Expanse', x: 3050, y: 1760, star: '#ffe08a' },
  { name: 'Tessera', x: 1210, y: 1990, star: '#9fb6ff' },
  { name: 'Orion Spur', x: 2390, y: 1090, star: '#d6b5ff' },
];

/** A pool of original world names; each generated planet takes the next one in order. */
export const PLANET_NAMES = [
  'Lorn', 'Ithaca', 'Sable', 'Vesper', 'Morrow', 'Perihelion', 'Nyx', 'Halcyon',
  'Rook', 'Ostara', 'Wisp', 'Corvid', 'Aster', 'Brume', 'Fable', 'Glimmer',
  'Hollow', 'Juno', 'Kite', 'Mica', 'Nadir', 'Quill', 'Rill', 'Solace',
];

/**
 * Five planetary archetypes, each with a distinct palette and its own minerals. `body`/`light`/
 * `dark` draw the sphere from orbit; `ground`/`ground2`/`decal` make the rover surface read at a
 * glance. Every world is landable, so a promising mineral never hides behind a gas giant.
 */
export const PLANET_TYPES = {
  verdant: {
    label: 'Verdant',
    body: '#2f8f63', light: '#8fe3a8', dark: '#12523f', rim: '#59d79b',
    ground: '#143f33', ground2: '#1d5544', decal: '#2b7359', accent: '#7bf0b0',
    minerals: ['spore', 'ferrite'],
  },
  ice: {
    label: 'Glacial',
    body: '#4f9fc4', light: '#c8f2ff', dark: '#1d4d6e', rim: '#8fe6ff',
    ground: '#173648', ground2: '#204a5f', decal: '#356f8a', accent: '#9fe8ff',
    minerals: ['ice', 'ferrite'],
  },
  ember: {
    label: 'Ember',
    body: '#a34534', light: '#ffad6d', dark: '#4e1717', rim: '#ff7a4f',
    ground: '#351a1a', ground2: '#452121', decal: '#6b2e27', accent: '#ff9a5c',
    minerals: ['ember', 'ferrite'],
  },
  crystal: {
    label: 'Crystalline',
    body: '#6b4fa8', light: '#d3b4ff', dark: '#2a1d52', rim: '#c99bff',
    ground: '#221a3b', ground2: '#2e234d', decal: '#4b3a74', accent: '#c99bff',
    minerals: ['crystal', 'ice'],
    rareChance: 0.12,
  },
  dusk: {
    label: 'Dusk',
    body: '#416f9b', light: '#a9d4ff', dark: '#1b3450', rim: '#7ad7ff',
    ground: '#15293b', ground2: '#1d3a50', decal: '#2f5876', accent: '#7ad7ff',
    minerals: ['dusk', 'ferrite'],
  },
};

/** Every mineral: display name, sale value, crystal colours. `rare` feeds the anomaly milestone. */
export const MINERALS = {
  ferrite: { name: 'Ferrite Shard', value: 12, color: '#b8c6d8', glow: '#eef5ff' },
  spore: { name: 'Amber Spore', value: 16, color: '#ffcf6e', glow: '#fff0bc' },
  ice: { name: 'Glacier Prism', value: 18, color: '#8fe9ff', glow: '#dbF8ff' },
  ember: { name: 'Ember Quartz', value: 26, color: '#ff8a5c', glow: '#ffd0b0' },
  crystal: { name: 'Resonance Shard', value: 34, color: '#bb8cff', glow: '#eeddff' },
  dusk: { name: 'Dusk Opal', value: 22, color: '#6fb8ff', glow: '#c9e4ff' },
  pearl: { name: 'Void Pearl', value: 95, color: '#ff78cf', glow: '#ffd9f0', rare: true },
};
