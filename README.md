# Ember Lantern Maze — Six Gardens

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/kalidefi420-lang/maze-game-20261212/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/kalidefi420-lang/maze-game-20261212/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

Entry for the make.fun bounty [Make the best maze game](https://make.fun/c/best-maze-game-20261212-1200).

Wren, the lantern-bearer, crosses six hedge gardens to the Golden Gate.
Each garden is a seeded maze with brass keys, amber doors planted on the
true route, fireflies that chain into combos, thorns, a shrine, and — from
Garden 3 — a warden who patrols the hedge and hunts by lantern-light.

## Tools

- **Compass (C)** — a gold route thread to the key or the gate, 3 per garden.
- **Chalk (X)** — mark cells so the map remembers (Garden 2+).
- **Shears (F / Space)** — cut one hedge wall into a permanent gap (Garden 3+).
- **Flare (Q)** — stun the hunting warden for 6 seconds (Garden 3+).

Move with WASD/arrows or click a lit cell to walk there. P pause, M sound,
R restart. Fireflies collected within 18 moves of each other chain
x2, x3, x4, x5. Three hearts for the whole run; clear all six gardens for
a grade.

## Run

```sh
node serve.ts          # then open http://localhost:8080
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts   # build the dossier
```

Plain static files, ES modules, no dependencies, no network. `?seed=N`
grows a different set of gardens. MIT licensed.
