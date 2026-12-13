# VESPER — Eleven Night Gardens

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/kalidefi420-lang/maze-game-20261212/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/kalidefi420-lang/maze-game-20261212/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

Entry for the make.fun bounty **best-maze-game-20261212-1200** by
**kalidefi420-lang/maze-game-20261212**.

Mina crosses eleven bright hedge gardens by lantern light. Find the key,
open both doors, and reach the glowing Dawn Gate before the oil runs dry —
while seven kinds of foe hunt the corridors: gaze-hunting Sentinels,
route-bound Patrollers, telegraphed Dashers, rotating Gazers,
corridor-blocking Thornbeasts, move-mirroring Mirror Wisps, and the Dawn
Warden boss with a phase-two hunt.

- **11 gardens** with distinct biome palettes and floor patterns
- **7 foe kinds**, each with its own silhouette and behaviour
- **15 named relics**, each a real persistent modifier
- **6 tools** that change the route: compass thread, chalk map, shears,
  flare, dash, lantern oil
- Thick dotted glowing route thread, flower trail, charted minimap,
  goal-chain checklist, chain scoring to ×6, S/A/B/C garden grades
- Fully offline static files, WebAudio synth, deterministic `?seed=`,
  `?shot=1..4` staging, `render_game_to_text` / `advanceTime` hooks

## Play

Serve the `game/` folder and open it in a desktop browser:

```
node serve.ts
# http://127.0.0.1:8931/
```

Arrows / WASD / click to move · 1–6 tools · Space dash · Tab ladder ·
P pause · M mute · R restart · Enter confirm.

## Build

```
MAKEFUN_OUTPUT_DIR=/tmp/vesper-out node main.ts
```

Copies `game/` and `screenshots/` to the output directory and writes
`dossier.json` via `vendor/makefun-game.ts`. Two runs are byte-identical.

MIT licensed. All art is original canvas drawing; no external assets.
