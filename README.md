# Duskline Grand Prix

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/shenxianlaodie/duskline-grand-prix/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/shenxianlaodie/duskline-grand-prix/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

An original top-down 2D canvas racing game for the make.fun
"Make the best racing game" bounty ($100, 50 paid places).

Race 3 laps against 3 AI rivals on three original circuits — Sunset Loop,
Harbour Hairpin and the coastal Dusk Coast — with four cars that drive
differently (top speed, acceleration, grip, steering). Brake early for the
hairpin, drift with Space, and watch the minimap: the field stays close
the whole race.

## How to play

- `↑` / `W` accelerate, `↓` / `S` brake and reverse, `←` `→` / `A` `D` steer
- `Space` handbrake — drift through corners (tyre smoke, speed kept)
- `P` pause, `R` restart, `Enter` start, `1`–`4` pick a car, `T` switch track

Run locally: `node serve.ts`, then open http://localhost:8080 in desktop
Chrome. No network requests, no build step — plain static files under `game/`.

## Files

- `game/src/config.js` — tracks, cars, race constants
- `game/src/track.js` — the circuit: Catmull-Rom centreline, progress, grid
- `game/src/cars.js` — player physics, AI rivals, collisions, positions
- `game/src/render.js` — track layer, cars, particles, HUD, minimap
- `game/src/scenery.js` — trackside scenery: dusk grass, infield lake, tyre stacks, floodlights, coast
- `game/src/input.js` — keyboard state
- `game/src/audio.js` — synthesised WebAudio engine, skids and fanfares
- `game/src/shots.js` — the four screenshot presets (`?shot=cover|drift|start|finish`)
- `game/src/main.js` — game loop and race state machine
