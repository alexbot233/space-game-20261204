[![make.fun best space exploration game](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)
[![Stellar Drift rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/alexbot233/space-game-20261204/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200/leaderboard)
[![Stellar Drift reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/alexbot233/space-game-20261204/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)

# Stellar Drift

A quiet voyage through the Vela Expanse. Stellar Drift is an original 2D canvas space
exploration game for a desktop browser: pilot a ship between seven star systems, scan worlds,
land a rover on their surfaces, harvest crystals, sell the haul at a station, and spend the
credits on a bigger tank, a faster engine, or a deeper scanner. Fuel is the clock — drift with
an empty tank and the voyage ends.

![Stellar Drift title screen](screenshots/1-start.jpg)

## The loop

1. **Fly.** WASD or the arrow keys thrust the ship with inertia across a wrapping star map.
2. **Scan.** Press E near a planet to chart it and learn its mineral types. Scanning costs fuel.
3. **Land.** Press L beside a planet to descend. The rover starts next to the lander.
4. **Harvest.** Drive with WASD and press E beside a crystal to load the rover hold. E again near
   the lander stores the cargo in the ship; E away from both pulses a surface scanner.
5. **Sell and upgrade.** Dock at a station with G (or the mouse), sell cargo, refuel, repair, and
   buy upgrades. The first refuel on each landing is free from the lander's reserve.
6. **Launch.** Press F at the lander to refuel, then B to lift off with the cargo.

The discovery log records charted systems, landed worlds, minerals found, rare anomalies and
milestones. M opens the galaxy map, Tab opens the full log, and P pauses.

## Play locally

```sh
node serve.ts
# open http://localhost:8080
```

Controls: WASD/Arrows to move, E scan/harvest/store, L land, G dock, M map, Tab log, F refuel at lander, B launch.

No build step, no network requests, no external libraries. The game is plain ES modules under
`game/`, drawn with the 2D canvas API, with generated WebAudio tones.

## Handling in

```sh
mkdir -p out && OUT_DIR=out node main.ts
```

`main.ts` copies `game/` and `screenshots/` into the output directory and writes
`dossier.json` with the vendored make.fun library. The deterministic screenshot scenes are behind
`?shot=start`, `?shot=play` and `?shot=end`, all with `&seed=1`, as listed in `shots.json`.

## Source outline

- `game/src/config.js` — tuning, palettes, systems, planet types and minerals
- `game/src/world.js` — seeded star systems, orbits, asteroids and surface generation
- `game/src/ship.js` — ship thrust, inertia, wrap-around movement and asteroid damage
- `game/src/rover.js` — rover driving, harvesting, surface scanning and the lander
- `game/src/fuel.js` — fuel spend, refuel costs and station refuel
- `game/src/credits.js` — cargo value, wallet and selling
- `game/src/upgrades.js` — tank, engine and scanner levels and derived numbers
- `game/src/discovery.js` — discovery log, charting and milestones
- `game/src/render.js` — star map, planet surfaces, crystals and vector ship/rover art
- `game/src/camera.js` — smooth toroidal star-map camera and bounded surface camera
- `game/src/hud.js` — resource HUD, mini discovery log, prompts and log panel
- `game/src/input.js` — keyboard axis, one-shot actions and logical mouse clicks
- `game/src/audio.js` — original generated WebAudio tones
- `game/src/screens.js` — title, game over, dock menu and galaxy map
- `game/src/fx.js` — bursts, trails, scanner rings and floating labels
- `game/src/shots.js` — deterministic start/play/end screenshot scenes
- `game/src/main.js` — boot, game loop, actions and screen transitions

## License

MIT. See `LICENSE`.
