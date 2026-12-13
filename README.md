# VESPER — nine night gardens, sentinel gaze, combo chains

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/kalidefi420-lang/maze-game-20261212/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/kalidefi420-lang/maze-game-20261212/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

Entry for the make.fun bounty [Make the best maze game](https://make.fun/c/best-maze-game-20261212-1200).

Mina, lantern-bearer, crosses nine seeded night gardens to the Dawn Gate.
Each garden is a perfect maze with loop openings that never bypass a door:
brass keys are reachable in order, amber doors sit on the true route, and
the exit hides in a dead-end leaf. Glowing motes chain into ×2…×6 combos
when collected within 18 moves; thorns and the magenta sentinel cost a
heart; shrines refill lantern oil, and relics permanently raise the score
multiplier. From Garden 3 the sentinel patrols, hunts within six cells,
and spots Mina inside its gaze cone.

## Tools

- **Compass (C)** — a bold gold route thread to the key, door, or gate (3 per garden).
- **Chalk (X)** — mark cells so the map remembers (Garden 2+).
- **Shears (F / click a wall)** — cut one wall into a permanent gap (Garden 3+).
- **Flare (Q)** — stun the sentinel for 6 seconds (Garden 3+).
- **Dash (Shift / double-tap)** — a 3-cell dash with i-frames and a stamina meter.

Move with WASD/arrows, click an adjacent cell, or click a charted cell to
auto-walk there. P pause, M sound (starts muted), R restart. Three hearts
for the whole run; every garden grades S/A/B/C with stars against par, and
clearing all nine earns a final grade.

## Run

```sh
node serve.ts          # then open http://localhost:8080
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts   # build the dossier
```

Plain static files, ES modules, no dependencies, no network. `?seed=N`
grows a different set of gardens. MIT licensed.
