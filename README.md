# Velocity GP — Ember Circuit

[![make.fun](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/Shallowhave/velocity-gp/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/Shallowhave/velocity-gp/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)

A top-down 2D racing game for the [make.fun best racing game bounty](https://make.fun/bounty/best-racing-game-20261202-2000): three laps of the Ember Circuit against three rival drivers — Mara, Juno and Kai — with braking zones that reward going in late, grass that drags you down, and a chequered flag that means something.

## How to play

Open `game/index.html` in desktop Chrome (or run `node serve.ts` and visit http://localhost:8080/).

- **↑ / W** accelerate, **↓ / S** brake / reverse, **← → / A D** steer
- **Space** start the race, **R** restart, **M** mute
- Click **START RACE** on the title card, or press Space

First across the line after 3 laps wins. The HUD shows the lap counter, your position, speed in km/h, race time, last lap and best lap; the minimap shows the whole circuit and every car on it.

## What's inside

- `game/src/track.js` — the Ember Circuit: a Catmull-Rom closed loop with curvature, lap and off-track detection
- `game/src/car.js` — arcade car physics: steering grip, drift, grass drag, wall scrapes
- `game/src/rivals.js` — three AI drivers on the racing line who brake early for corners
- `game/src/scenery.js` — pre-rendered world: mown grass, trees, grandstand, billboards, tyre stacks
- `game/src/render.js` — track, cars, HUD, minimap and results/podium screens
- `game/src/audio.js` — synthesized WebAudio engine hum, tyre scrub, beeps and fanfare (no audio files)
- `game/src/shots.js` — the four staged screenshots (`?shot=1..4`)
- `game/src/main.js` — game loop, input, lap counting, countdown and race flow
- `main.ts` — hands the entry in: copies `game/` and `screenshots/` to the output directory and writes `dossier.json` with `buildDossier`

Screenshots are real renders of the game in a browser (`?shot=1` starting grid, `?shot=2` mid-race overtake, `?shot=3` crossing the finish line, `?shot=4` podium). `?autopilot=1` runs a demo drive.

## License

MIT — see [LICENSE](LICENSE).
