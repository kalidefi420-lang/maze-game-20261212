// Screenshot staging via the real rules: a solver autopilot plays gardens
// (key, twin doors, relics, shrine, flare, chalk) through movePlayer and
// useTool, then stops each shot on one loud moment — cover hunt, stunned
// sentinel deep biome, grade ladder, S-grade dawn.
import { bfsPath, bfsDistances, openNeighbours, cellIndex } from "./maze.js";
import { movePlayer, waitTurn, useTool, advanceGarden, restartGarden, isDoorClosed, dangerCells, mapPercent, exitSteps } from "./world.js";
import { FOE_KINDS } from "./foes.js";

function dangerPlus(state) {
  // Foe cells, gaze cones, and every cell a foe could step onto next turn.
  const danger = dangerCells(state);
  for (const foe of state.foes) {
    if (foe.stunned > 0) continue;
    if (foe.kind !== "sentinel" && foe.kind !== "warden" && foe.kind !== "dasher") continue;
    for (const n of openNeighbours(state.maze, foe.x, foe.y, null)) {
      danger.add(n.x + "," + n.y);
    }
  }
  return danger;
}

function pathTo(state, tx, ty, avoidDanger) {
  const danger = avoidDanger ? dangerPlus(state) : new Set();
  const blocked = (x, y) => {
    if (isDoorClosed(state, x, y) && !(x === tx && y === ty)) return true;
    if (avoidDanger && danger.has(x + "," + y) && !(x === tx && y === ty)) return true;
    return false;
  };
  const safe = bfsPath(state.maze, state.player.x, state.player.y, tx, ty, blocked);
  if (safe || avoidDanger) return safe;
  return bfsPath(state.maze, state.player.x, state.player.y, tx, ty,
    (x, y) => isDoorClosed(state, x, y) && !(x === tx && y === ty));
}

function cloneStateForSim(state) {
  // Fast manual clone of everything movePlayer/foeTurn can mutate.
  return {
    ...state,
    maze: { cols: state.maze.cols, rows: state.maze.rows, walls: Uint8Array.from(state.maze.walls) },
    player: { ...state.player, facing: { ...state.player.facing } },
    foes: state.foes.map((f) => ({ ...f, facing: { ...f.facing }, route: f.route, telegraph: f.telegraph ? f.telegraph.slice() : null })),
    doors: state.doors.map((d) => ({ ...d })),
    relicPickups: state.relicPickups.map((p) => ({ ...p })),
    shrine: state.shrine ? { ...state.shrine } : null,
    tools: { ...state.tools },
    mods: { ...state.mods },
    visited: new Set(state.visited),
    explored: new Set(state.explored),
    trail: state.trail.slice(),
    recentCells: state.recentCells.slice(),
    relicsCollected: state.relicsCollected.slice(),
    grades: state.grades.slice(),
    events: [],
  };
}

export function autopilotStepToward(state, tx, ty) {
  if (state.mode !== "play") return false;
  if (state.player.x === tx && state.player.y === ty) return true;
  const foeNear = state.foes.some((f) => f.stunned <= 0 &&
    Math.abs(f.x - state.player.x) + Math.abs(f.y - state.player.y) <= 2);
  if (foeNear && state.tools.flare > 0) useTool(state, "flare");
  // Lookahead through the real rules: clone the state, try every step (and
  // waiting), and pick the one that makes progress without being caught —
  // the same timing judgement a player makes watching the gaze cone.
  state.events.length = 0;
  const distToTarget = bfsDistances(state.maze, tx, ty,
    (x, y) => isDoorClosed(state, x, y) && !(x === tx && y === ty));
  const distAt = (x, y) => {
    const d = distToTarget[cellIndex(state.maze.cols, x, y)];
    return d < 0 ? 999 : d;
  };
  if (distAt(state.player.x, state.player.y) >= 999) return false;
  const options = openNeighbours(state.maze, state.player.x, state.player.y,
    (x, y) => isDoorClosed(state, x, y))
    .map((n) => ({ dx: n.x - state.player.x, dy: n.y - state.player.y }));
  options.push({ dx: 0, dy: 0 }); // wait for the hunt to pass
  let best = null, bestScore = Infinity;
  for (const option of options) {
    const sim = cloneStateForSim(state);
    if (option.dx === 0 && option.dy === 0) waitTurn(sim);
    else movePlayer(sim, option.dx, option.dy);
    let score = distAt(sim.player.x, sim.player.y) * 10;
    if ((option.dx || option.dy) && sim.player.x === state.player.x && sim.player.y === state.player.y) {
      score += 600; // blocked by a foe body or hedge: never choose it
    }
    if (sim.hearts < state.hearts) score += 4000;
    if (sim.mode === "lost") score += 9000;
    if (sim.mode === "cleared" || sim.mode === "won") score -= 5000;
    const danger = dangerPlus(sim);
    if (danger.has(sim.player.x + "," + sim.player.y)) score += 12;
    for (const foe of sim.foes) {
      if (foe.stunned > 0) continue;
      const d = Math.abs(foe.x - sim.player.x) + Math.abs(foe.y - sim.player.y);
      if (d <= 1) score += 18;
      else if (d === 2 && (foe.kind === "sentinel" || foe.kind === "warden")) score += 6;
    }
    if (option.dx === 0 && option.dy === 0) {
      score += 14 + (state._autopilotWaits || 0) * 7; // waiting gets worse
    }
    // Loop-breaking: revisiting very recent cells costs, so timing dances
    // around a patroller resolve into progress instead of oscillation.
    const cellKey = sim.player.x + "," + sim.player.y;
    if (state.recentCells.includes(cellKey)) score += 12;
    score += state.trail.slice(-14).filter((c) => c.x === sim.player.x && c.y === sim.player.y).length * 3;
    if (score < bestScore) { bestScore = score; best = option; }
  }
  if (!best) return false;
  if (best.dx === 0 && best.dy === 0) {
    state._autopilotWaits = (state._autopilotWaits || 0) + 1;
    if (state._autopilotWaits > 6 && state.tools.flare > 0) {
      const foeClose = state.foes.some((f) => f.stunned <= 0 &&
        Math.abs(f.x - state.player.x) + Math.abs(f.y - state.player.y) <= 3);
      if (foeClose) useTool(state, "flare");
    }
    waitTurn(state);
  } else {
    state._autopilotWaits = 0;
    movePlayer(state, best.dx, best.dy);
  }
  return true;
}

export function autopilotGoTo(state, tx, ty, maxSteps) {
  let steps = 0;
  while (state.mode === "play" && steps < (maxSteps || 400)) {
    if (state.player.x === tx && state.player.y === ty) return true;
    if (!autopilotStepToward(state, tx, ty)) {
      // Blocked by danger or a thornbeast: flare if in range, then sidestep.
      const foeClose = state.foes.some((f) => f.stunned <= 0 &&
        Math.abs(f.x - state.player.x) + Math.abs(f.y - state.player.y) <= 3);
      if (state.tools.flare > 0 && foeClose) useTool(state, "flare");
      const options = openNeighbours(state.maze, state.player.x, state.player.y,
        (x, y) => isDoorClosed(state, x, y));
      let moved = false;
      for (const option of options) {
        const bx = state.player.x, by = state.player.y;
        movePlayer(state, option.x - bx, option.y - by);
        if (state.player.x !== bx || state.player.y !== by || state.mode !== "play") { moved = true; break; }
      }
      if (!moved) return false;
    }
    steps += 1;
  }
  return state.player.x === tx && state.player.y === ty;
}

export function autopilotPlayGarden(state, opts) {
  // Full clear through the real rules: key, doors, relics, shrine, exit.
  const options = opts || {};
  let guard = 0;
  while (state.mode === "play" && guard < 6) {
    guard += 1;
    if (!state.keyTaken) autopilotGoTo(state, state.keyCell.x, state.keyCell.y, 300);
    for (const pickup of state.relicPickups) {
      if (!pickup.taken && state.mode === "play") autopilotGoTo(state, pickup.x, pickup.y, 300);
    }
    if (state.shrine && !state.shrine.lit && state.mode === "play") {
      autopilotGoTo(state, state.shrine.x, state.shrine.y, 300);
    }
    for (const door of state.doors) {
      if (!door.open && state.mode === "play") {
        // Step beside the door; adjacency opens it with the key. Only
        // beside-cells actually reachable without passing a closed door.
        const beside = openNeighbours(state.maze, door.x, door.y, null)
          .filter((c) => !isDoorClosed(state, c.x, c.y))
          .map((c) => ({
            cell: c,
            path: bfsPath(state.maze, state.player.x, state.player.y, c.x, c.y,
              (x, y) => isDoorClosed(state, x, y)),
          }))
          .filter((entry) => entry.path)
          .sort((a, b) => a.path.length - b.path.length);
        for (const entry of beside) {
          autopilotGoTo(state, entry.cell.x, entry.cell.y, 220);
          if (door.open || state.mode !== "play") break;
        }
      }
    }
    if (options.stopStepsFromExit != null && state.mode === "play") {
      return autopilotApproachExit(state, options.stopStepsFromExit);
    }
    if (state.mode === "play") autopilotGoTo(state, state.exit.x, state.exit.y, 300);
    if (state.mode === "cleared") return true;
    if (state.mode === "lost") return false;
  }
  return state.mode === "cleared" || state.mode === "won";
}

export function autopilotApproachExit(state, stopSteps) {
  let guard = 0;
  while (state.mode === "play" && guard < 300) {
    const steps = exitSteps(state);
    if (steps === stopSteps) return true;
    if (steps >= 0 && steps < stopSteps) {
      // Back off along the trail until the distance is right.
      const back = state.trail[state.trail.length - 2];
      if (!back) return false;
      const dx = Math.sign(back.x - state.player.x), dy = Math.sign(back.y - state.player.y);
      if (!movePlayer(state, dx, dy)) return false;
    } else {
      if (!autopilotStepToward(state, state.exit.x, state.exit.y)) return false;
    }
    guard += 1;
  }
  return exitSteps(state) === stopSteps;
}

export function autopilotClearGardens(state, count) {
  let retries = 0;
  for (let i = 0; i < count; i++) {
    if (state.mode === "title") state.mode = "play";
    autopilotPlayGarden(state);
    if (state.mode === "cleared") { advanceGarden(state); retries = 0; }
    else if (state.mode === "won") break;
    else if (retries < 3) {
      // Lost or stuck: retry the garden with a fresh heart pool, as a
      // player would. Score rolls back to the garden start.
      retries += 1;
      state.hearts = state.maxHearts;
      restartGarden(state);
      i -= 1;
    } else break;
  }
  return state;
}

function chartMapTo(state, targetPercent) {
  let guard = 0;
  while (mapPercent(state) < targetPercent && state.tools.chalk > 0 && guard < 8) {
    useTool(state, "chalk");
    guard += 1;
    if (mapPercent(state) >= targetPercent) break;
    // Walk toward the least-charted corner to chalk a new area.
    const corners = [
      { x: 0, y: 0 }, { x: state.maze.cols - 1, y: 0 },
      { x: 0, y: state.maze.rows - 1 }, { x: state.maze.cols - 1, y: state.maze.rows - 1 },
    ];
    const corner = corners[guard % corners.length];
    autopilotGoTo(state, corner.x, corner.y, 120);
  }
}

function placeSentinelNear(state, tilesAway, stunned) {
  const sentinel = state.foes.find((f) => f.kind === "sentinel") || state.foes[0];
  if (!sentinel) return null;
  const p = state.player;
  const candidates = [];
  for (let y = 0; y < state.maze.rows; y++) for (let x = 0; x < state.maze.cols; x++) {
    const dist = Math.abs(x - p.x) + Math.abs(y - p.y);
    if (dist === tilesAway && !(x === state.exit.x && y === state.exit.y)) {
      candidates.push({ x, y });
    }
  }
  // Prefer a cell on Mina's row/column so the gaze cone points straight at her.
  candidates.sort((a, b) => {
    // Same row/column for a straight gaze, prefer west/north of Mina so
    // the sentinel and its cone stay fully in frame, away from the rail;
    // never on the maze edge where the silhouette would clip.
    const edge = (c) => (c.x <= 0 || c.y <= 0 || c.x >= state.maze.cols - 1 || c.y >= state.maze.rows - 1) ? 6 : 0;
    const score = (c) => (c.x === p.x || c.y === p.y ? 0 : 3) +
      (c.x > p.x ? 2 : 0) + (c.y > p.y ? 1 : 0) + edge(c);
    return score(a) - score(b);
  });
  const cell = candidates[0];
  if (!cell) return sentinel;
  sentinel.x = cell.x; sentinel.y = cell.y;
  sentinel.px = cell.x; sentinel.py = cell.y;
  sentinel.facing = Math.abs(p.x - cell.x) >= Math.abs(p.y - cell.y)
    ? { dx: Math.sign(p.x - cell.x) || 1, dy: 0 }
    : { dx: 0, dy: Math.sign(p.y - cell.y) || 1 };
  sentinel.stunned = stunned ? 5 : 0;
  return sentinel;
}

export function stageShot(state, shot) {
  state.events.length = 0;
  if (shot === 1) {
    // Cover: Garden 8/11, both doors open, EXIT 5 steps, sentinel 2 tiles.
    autopilotClearGardens(state, 7);
    autopilotPlayGarden(state, { stopStepsFromExit: 5 });
    chartMapTo(state, 84);
    autopilotApproachExit(state, 5);
    state.chain = 5;
    state.chainMovesLeft = 14;
    placeSentinelNear(state, 2, false);
    state.banner = "BOTH DOORS OPEN — EXIT IN SIGHT!";
    state.stagedPopupText = "+700  ×5 CHAIN";
  } else if (shot === 2) {
    // Deep biome: Garden 10/11, sentinel stunned at boss scale, EXIT 3 steps.
    autopilotClearGardens(state, 9);
    autopilotPlayGarden(state, { stopStepsFromExit: 3 });
    autopilotApproachExit(state, 3);
    // Pose a clean run, not the autopilot's detours: moves inside par
    // (clock follows moves) and two relics still unclaimed at Garden 10,
    // so the HUD numbers agree with each other.
    state.moves = Math.min(state.moves, Math.max(0, state.par - 4));
    state.time = state.moves * 1.2;
    while (state.relicsCollected.length > 13) state.relicsCollected.pop();
    state.chain = 5;
    state.chainMovesLeft = 14;
    const sentinel = placeSentinelNear(state, 1, false);
    if (sentinel && state.tools.flare > 0) useTool(state, "flare");
    if (sentinel) sentinel.stunned = Math.max(sentinel.stunned, 5);
    state.banner = "FLARE HIT — SENTINEL STUNNED!";
    state.stagedPopupText = "+900  ×5 CHAIN";
  } else if (shot === 3) {
    // Ladder: seven gardens cleared, grades on the tiles, collection rows.
    // Stage over the cover moment (Garden 8, doors open, map charted) so
    // the rail still shows a finished checklist and a real score/time.
    autopilotClearGardens(state, 7);
    autopilotPlayGarden(state, { stopStepsFromExit: 5 });
    chartMapTo(state, 84);
    autopilotApproachExit(state, 5);
    state.mode = "ladder";
    state.banner = "";
    state.stagedPopupText = "";
  } else if (shot === 4) {
    // Dawn: all eleven gardens cleared through the real rules, S grade.
    autopilotClearGardens(state, 11);
    if (state.mode !== "won") {
      autopilotPlayGarden(state);
    }
    chartMapTo(state, 88);
    state.banner = "DAWN BREAKS — ALL 11 GARDENS CLEAR!";
  }
  // Settle every actor on its cell: a staged shot must not catch Mina
  // mid-step, sliding her pill over the sentinel callout.
  state.player.px = state.player.x;
  state.player.py = state.player.y;
  state.player.stepAnim = 0;
  for (const foe of state.foes) { foe.px = foe.x; foe.py = foe.y; }
  state.events.length = 0;
  return state;
}

export { FOE_KINDS };
