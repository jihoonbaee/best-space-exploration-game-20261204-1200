# Farlight Cartographer: Vela Expedition

[![make.fun best space exploration game](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/competition/best-space-exploration-game-20261204-1200)
[![make.fun rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/dopamine-stack/farlight-cartographer/rank.svg)](https://make.fun/competition/best-space-exploration-game-20261204-1200)
[![make.fun reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/dopamine-stack/farlight-cartographer/reward.svg)](https://make.fun/competition/best-space-exploration-game-20261204-1200)

A hand-painted, offline Canvas 2D space survey game. Chart the Vela current at
Kestrel, choose between a fuel-heavy safe line and a hull-chewing gravity
current, land a six-wheel rover on Lumen Reef for the biological key, refit the
Current Sail at Relay K, and wake the Core Beacon before the six-minute
expedition window closes.

## Run

```sh
node serve.ts            # serves game/ on http://localhost:8080
```

No build step, no bundler, no external assets or network requests. The entry
point `main.ts` copies `game/` and `screenshots/` beside itself into the output
directory and writes `dossier.json` with the vendored make.fun library.

## Controls

- **Mouse + W** aim and thrust · **S** brake · **A/D** turn
- **Space** hold to scan or act · **M** Vela Atlas
- **1 / 2** choose a route · **E** dock / dive / activate · **P** pause

## Verification

- `node playtest.mjs` — real mouse/keyboard run from launch to `ATLAS COMPLETE`
- `node playtest-safe.mjs` — the safe Depot route also reaches the Core
- `node mechanic-tests.mjs` — scan/unlock/reward/refit once-only, win and loss states
- `node shots.mjs` — four 1280×800 browser renders from one seed-`vela-01` run
- `node main.ts` twice from a foreign cwd — byte-identical `dossier.json`

Seed `vela-01`; deterministic map, deterministic dossier.

MIT licensed.
