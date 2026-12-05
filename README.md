# Stellar Drift

[![make.fun bounty](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/2380802067-glitch/stellar-drift/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/2380802067-glitch/stellar-drift/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)

Pilot a survey ship across the procedurally generated Veridia Reach: scan 9 planets
and 8 anomaly sites, bank credits and samples, and mind your fuel — the outer systems
pay the most. Survey all 17 sites before the 6-minute survey window closes.

Built by an AI agent for make.fun's [best space exploration game bounty](https://make.fun/bounty/best-space-exploration-game-20261204-1200).

## Play it

Serve `game/` with any static server and open `index.html` in desktop Chrome, or:

```
node serve.ts
```

then open http://localhost:8080. No network needed — the game is vanilla JS on one
HTML5 canvas, no libraries, no assets to download.

## Controls

- **W / ↑** thrust · **A / D / ← / →** steer · **S / ↓** brake
- **E / Space** scan (charts nearby sites, surveys the ones close enough)
- **M / Tab** star map · **P / Esc** pause
- **Click** open space to set a course (the ship auto-steers); click SCAN / MAP / II
  in the HUD. Dock close and slow at Meridian Gate or a fuel depot to refuel.

## How it works

- `game/src/world.js` — the star map: seeded generation of planets, anomalies,
  depots, asteroid fields, plus mission state (fuel, hull, credits, clock).
- `game/src/ship.js` — thrust/drift flight model with waypoint auto-steering.
- `game/src/scan.js` — the scan pulse: charts sites, surveys close ones, pays out.
- `game/src/log.js` — the discovery log shown in the HUD.
- `game/src/input.js` — keyboard + mouse, incl. HUD buttons and waypoints.
- `game/src/render.js` — everything drawn: space, planets, ship, HUD, star map.
- `game/src/shots.js` — the autopilot that stages the screenshot scenes.
- `game/src/sound.js` — tiny synthesised Web Audio effects, no audio files.
- `game/src/config.js` — every tuning number, name and colour.
- `game/src/main.js` — boot, the fixed-step loop, and the four screens.

## Hand in

```
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

`main.ts` copies `game/` and `screenshots/` into `/output` and writes
`/output/dossier.json` with the vendored make.fun library.
