// World simulation: gardens, key and twin doors, relic dead-ends, shrine,
// six route-changing tools, foe turns, map charting, grades and win/lose.
// Pure logic (no DOM) so headless playtests and the staging autopilot drive
// exactly the rules a player gets.
import { GARDENS, gardenAt, parForRoute } from "./gardens.js";
import { generateMaze, bfsPath, bfsDistances, farthestCell, deadEndCells, openNeighbours, cutHedgeWall, cellIndex } from "./maze.js";
import { gardenRng, rngShuffle } from "./random.js";
import { FOE_KINDS, spawnFoe, gazeConeCells, patrollerNextStep, sentinelHuntStep, dashTelegraphCells, gazerRotatingCone, mirrorStep, foeAt } from "./foes.js";
import { RELICS, aggregateRelicMods, relicForGarden } from "./relics.js";
import { freshToolBelt, refillToolsForGarden, spendToolCharge } from "./tools.js";
import { addScore, bumpChain, breakChain, wrongTurnCost, flareStun, catchCheck, gazerSpottedCheck, applyCaught, chainMultiplier } from "./combat.js";
import { SCORE, START_HEARTS, MOVE_SECONDS } from "./config.js";

export function createRun(seed) {
  const state = {
    seed: String(seed == null ? "vesper" : seed),
    mode: "title", gardenIndex: 0, score: 0, chain: 1, chainMovesLeft: 0,
    hearts: START_HEARTS, maxHearts: START_HEARTS, mods: aggregateRelicMods([]),
    relicsCollected: [], grades: [], tools: freshToolBelt(null),
    events: [], banner: "", bannerUntil: 0, turn: 0, totalMoves: 0,
    paused: false, muted: false, loseReason: "", finalGrade: "",
    gardenStartScore: 0, compassUntilMove: -1, dashArmed: false,
  };
  startGarden(state, 0, true);
  state.mode = "title";
  return state;
}

export function startGarden(state, index, freshRun) {
  const garden = gardenAt(index);
  const rng = gardenRng(state.seed, index);
  state.gardenIndex = index;
  state.garden = garden;
  state.maze = { cols: garden.cols, rows: garden.rows, walls: generateMaze(garden.cols, garden.rows, rng, garden.loop) };
  state.start = { x: 0, y: garden.rows - 1 };
  const exitCell = farthestCell(state.maze, state.start.x, state.start.y, null);
  state.exit = { x: exitCell.x, y: exitCell.y };
  const distFromStart = bfsDistances(state.maze, state.start.x, state.start.y, null);
  const distToExit = bfsDistances(state.maze, state.exit.x, state.exit.y, null);
  const route = bfsPath(state.maze, state.start.x, state.start.y, state.exit.x, state.exit.y, null) || [];
  state.par = parForRoute(route.length); // refined below once objectives exist
  state.moves = 0; state.time = 0; state.turn = 0; state.graceTurns = 0;
  state.oil = garden.oil + state.mods.oilBonus;
  state.oilMax = state.oil;
  state.hasKey = false; state.keyTaken = false;
  state.player = { x: state.start.x, y: state.start.y, px: state.start.x, py: state.start.y, facing: { dx: 1, dy: 0 }, stepAnim: 0 };
  state.trail = [{ x: state.start.x, y: state.start.y }];
  state.recentCells = [];
  state.visited = new Set([state.start.x + "," + state.start.y]);
  state.explored = new Set();
  revealAround(state, state.start.x, state.start.y);
  state.gardenStartScore = state.score;
  if (!freshRun) refillToolsForGarden(state, state.mods);
  state.hearts = Math.min(state.maxHearts, state.hearts + (index > 0 ? 1 : 0));

  // Twin doors guard the last stretch of the exit route; the key, relics
  // and shrine must all be reachable WITHOUT passing a closed door, or the
  // garden would be impossible. Loops may bypass a door, so the Dawn Gate
  // itself stays locked until both doors are open (see movePlayer).
  const doorAt = (frac) => route[Math.max(1, Math.min(route.length - 2, Math.floor(route.length * frac)))];
  const d1 = doorAt(0.55), d2 = doorAt(0.8);
  state.doors = [
    { x: d1.x, y: d1.y, open: false, kind: "brass" },
    { x: d2.x, y: d2.y, open: false, kind: "vine" },
  ];
  if (d1.x === d2.x && d1.y === d2.y) state.doors.pop();
  const doorSet = new Set(state.doors.map((d) => d.x + "," + d.y));
  const distNoDoors = bfsDistances(state.maze, state.start.x, state.start.y,
    (x, y) => doorSet.has(x + "," + y));
  const reachableNoDoors = (c) => distNoDoors[cellIndex(garden.cols, c.x, c.y)] >= 0;
  const deadEnds = rngShuffle(rng, deadEndCells(state.maze)
    .filter((c) => !(c.x === state.start.x && c.y === state.start.y) &&
      !(c.x === state.exit.x && c.y === state.exit.y) && reachableNoDoors(c)));
  deadEnds.sort((a, b) => distFromStart[cellIndex(garden.cols, b.x, b.y)] - distFromStart[cellIndex(garden.cols, a.x, a.y)]);
  state.keyCell = deadEnds[0] || route[Math.floor(route.length / 3)];
  const relicCells = deadEnds.slice(1, 3);
  state.relicPickups = relicCells.map((cell, slot) => ({
    x: cell.x, y: cell.y, relic: relicForGarden(index, slot), taken: false,
  })).filter((p) => !state.relicsCollected.includes(p.relic.id));
  const shrineCell = route[Math.floor(route.length * 0.35)] || state.start;
  state.shrine = { x: shrineCell.x, y: shrineCell.y, lit: false };
  state.routeLength = route.length;
  // Par = the full objective route (key, twin doors, exit) with a little
  // slack, not just start→exit: grades must be earnable by a clean run.
  const legLength = (a, b) => {
    const path = bfsPath(state.maze, a.x, a.y, b.x, b.y,
      (x, y) => doorSet.has(x + "," + y) && !(x === b.x && y === b.y));
    return path ? path.length - 1 : route.length;
  };
  let objective = legLength(state.start, state.keyCell);
  let cursor = state.keyCell;
  for (const door of state.doors) { objective += legLength(cursor, door); cursor = door; }
  objective += legLength(cursor, state.exit);
  state.par = Math.ceil(objective * 1.18) + 8;
  spawnGardenFoes(state, rng, distFromStart);
  state.banner = garden.name.toUpperCase() + " — FIND THE KEY!";
  state.mode = "play";
  return state;
}

export function spawnGardenFoes(state, rng, distFromStart) {
  const garden = state.garden;
  // Keep spawns off the critical start→key and start→exit routes where
  // possible: a hunter camping the only corridor is a softlock, not depth.
  const critical = new Set();
  for (const target of [state.keyCell, state.exit]) {
    const path = bfsPath(state.maze, state.start.x, state.start.y, target.x, target.y, null) || [];
    for (const cell of path) critical.add(cell.x + "," + cell.y);
  }
  const candidates = [];
  for (let y = 0; y < garden.rows; y++) for (let x = 0; x < garden.cols; x++) {
    const d = distFromStart[cellIndex(garden.cols, x, y)];
    if (d >= 7 && !(x === state.exit.x && y === state.exit.y)) {
      candidates.push({ x, y, d, critical: critical.has(x + "," + y) ? 1 : 0 });
    }
  }
  const shuffled = rngShuffle(rng, candidates)
    .sort((a, b) => a.critical - b.critical);
  state.foes = garden.foes.map((kind, i) => {
    const cell = shuffled[(i * 3) % Math.max(1, shuffled.length)] || { x: garden.cols - 1, y: 0 };
    const route = [];
    const dist = bfsDistances(state.maze, cell.x, cell.y, null);
    let far = cell, farD = -1;
    for (let y = 0; y < garden.rows; y++) for (let x = 0; x < garden.cols; x++) {
      const d = dist[cellIndex(garden.cols, x, y)];
      if (d > farD && d <= 9) { farD = d; far = { x, y }; }
    }
    route.push({ x: cell.x, y: cell.y }, far);
    const foe = spawnFoe(kind, cell.x, cell.y, route);
    foe.facing = { dx: -1, dy: 0 };
    return foe;
  });
}

export function revealAround(state, cx, cy) {
  const radius = 1 + state.mods.mapRadius;
  for (let y = cy - radius; y <= cy + radius; y++) {
    for (let x = cx - radius; x <= cx + radius; x++) {
      if (x < 0 || y < 0 || x >= state.maze.cols || y >= state.maze.rows) continue;
      if (Math.abs(x - cx) + Math.abs(y - cy) <= radius) state.explored.add(x + "," + y);
    }
  }
}
export function mapPercent(state) {
  return Math.round(100 * state.explored.size / (state.maze.cols * state.maze.rows));
}
export function doorsOpenCount(state) { return state.doors.filter((d) => d.open).length; }
export function exitSteps(state) {
  const path = bfsPath(state.maze, state.player.x, state.player.y, state.exit.x, state.exit.y,
    (x, y) => isDoorClosed(state, x, y));
  return path ? path.length - 1 : -1;
}
export function isDoorClosed(state, x, y) {
  return state.doors.some((d) => !d.open && d.x === x && d.y === y);
}
export function checklist(state) {
  return [
    { label: "KEY", done: state.hasKey },
    { label: "DOORS " + doorsOpenCount(state) + "/" + state.doors.length, done: doorsOpenCount(state) === state.doors.length },
    { label: "EXIT", done: state.player.x === state.exit.x && state.player.y === state.exit.y, steps: exitSteps(state) },
    { label: "RELIC", done: state.relicPickups.every((p) => p.taken) && state.relicPickups.length > 0 },
  ];
}
export function routeThreadCells(state) {
  // The golden thread: through closed doors it points at the next goal,
  // otherwise straight to the Dawn Gate.
  let target = state.exit;
  if (!state.hasKey) target = state.keyCell;
  else {
    const closed = state.doors.find((d) => !d.open);
    if (closed) target = closed;
  }
  const path = bfsPath(state.maze, state.player.x, state.player.y, target.x, target.y,
    (x, y) => isDoorClosed(state, x, y) && !(x === target.x && y === target.y));
  return path || [];
}

function blockedForPlayer(state, x, y) {
  if (isDoorClosed(state, x, y)) return true;
  // An awake foe's body blocks the corridor; a stunned or scared one can
  // be slipped past — that is what the flare is for.
  const foe = foeAt(state.foes, x, y);
  if (foe && foe.stunned <= 0 && foe.scared <= 0) return true;
  return false;
}

export function tryOpenAdjacentDoors(state) {
  let opened = 0;
  if (!state.hasKey) return 0;
  for (const door of state.doors) {
    if (door.open) continue;
    const dist = Math.abs(door.x - state.player.x) + Math.abs(door.y - state.player.y);
    if (dist <= 1) {
      door.open = true; opened += 1;
      bumpChain(state);
      addScore(state, SCORE.door, "door", door, true);
      state.events.push({ type: "burst", x: door.x, y: door.y, color: "#ffd166" });
      state.events.push({ type: "sound", name: "door" });
    }
  }
  if (opened && doorsOpenCount(state) === state.doors.length) {
    state.banner = "BOTH DOORS OPEN — EXIT IN SIGHT!";
  } else if (opened) {
    state.banner = "DOOR OPEN — ONE TO GO!";
  }
  return opened;
}

function collectAtPlayerCell(state) {
  const p = state.player;
  if (!state.keyTaken && p.x === state.keyCell.x && p.y === state.keyCell.y) {
    state.keyTaken = true; state.hasKey = true;
    bumpChain(state);
    addScore(state, SCORE.key, "key", p, true);
    state.banner = "KEY FOUND — OPEN BOTH DOORS!";
    state.events.push({ type: "burst", x: p.x, y: p.y, color: "#ffb020" });
    state.events.push({ type: "sound", name: "key" });
  }
  for (const pickup of state.relicPickups) {
    if (!pickup.taken && p.x === pickup.x && p.y === pickup.y) {
      pickup.taken = true;
      state.relicsCollected.push(pickup.relic.id);
      state.mods = aggregateRelicMods(state.relicsCollected);
      state.maxHearts = START_HEARTS + state.mods.hearts;
      if (pickup.relic.mod.hearts) state.hearts += pickup.relic.mod.hearts;
      bumpChain(state);
      addScore(state, SCORE.relic, "relic", p, true);
      state.banner = "RELIC — " + pickup.relic.name.toUpperCase() + "!";
      state.events.push({ type: "burst", x: p.x, y: p.y, color: pickup.relic.color });
      state.events.push({ type: "sound", name: "relic" });
    }
  }
  if (state.shrine && !state.shrine.lit && p.x === state.shrine.x && p.y === state.shrine.y) {
    state.shrine.lit = true;
    bumpChain(state);
    addScore(state, SCORE.shrine, "shrine", p, true);
    state.banner = "SHRINE LIT — SAFE RETURN POINT!";
    state.events.push({ type: "burst", x: p.x, y: p.y, color: "#7bf1d3" });
    state.events.push({ type: "sound", name: "shrine" });
  }
}

export function movePlayer(state, dx, dy) {
  if (state.mode !== "play" || state.paused) return false;
  const p = state.player;
  p.facing = { dx, dy };
  const steps = state.dashArmed ? 3 : 1;
  let moved = false;
  for (let i = 0; i < steps; i++) {
    const nx = p.x + dx, ny = p.y + dy;
    const open = openNeighbours(state.maze, p.x, p.y, null).some((n) => n.x === nx && n.y === ny);
    if (!open || blockedForPlayer(state, nx, ny)) {
      if (!moved) {
        state.events.push({ type: "bump", x: p.x, y: p.y, dx, dy });
        state.events.push({ type: "sound", name: "bump" });
      }
      break;
    }
    p.px = p.x; p.py = p.y;
    p.x = nx; p.y = ny; p.stepAnim = 1;
    moved = true;
    state.moves += 1; state.totalMoves += 1;
    state.time += MOVE_SECONDS;
    state.oil -= MOVE_SECONDS * 0.55;
    const key = nx + "," + ny;
    if (!state.visited.has(key)) {
      state.visited.add(key);
      state.score += SCORE.firstVisit;
    } else if (state.recentCells.includes(key)) {
      wrongTurnCost(state, p);
    }
    state.recentCells.push(key);
    if (state.recentCells.length > 6) state.recentCells.shift();
    state.trail.push({ x: nx, y: ny });
    if (state.trail.length > 90) state.trail.shift();
    revealAround(state, nx, ny);
    collectAtPlayerCell(state);
    tryOpenAdjacentDoors(state);
    if (state.chainMovesLeft > 0) {
      state.chainMovesLeft -= 1;
      if (state.chainMovesLeft === 0) breakChain(state);
    }
    const caughtBy = catchCheck(state);
    if (caughtBy) { applyCaught(state, caughtBy); state.dashArmed = false; return true; }
    if (p.x === state.exit.x && p.y === state.exit.y) {
      if (doorsOpenCount(state) === state.doors.length && state.hasKey) {
        clearGarden(state);
      } else {
        state.banner = "DAWN GATE LOCKED — OPEN BOTH DOORS!";
        state.events.push({ type: "sound", name: "bump" });
      }
      state.dashArmed = false;
      return true;
    }
    if (state.oil <= 0) {
      state.mode = "lost";
      state.loseReason = "The lantern oil ran dry.";
      state.events.push({ type: "sound", name: "lose" });
      return true;
    }
  }
  state.dashArmed = false;
  if (moved) foeTurn(state, { dx, dy });
  return moved;
}

export function waitTurn(state) {
  if (state.mode !== "play" || state.paused) return false;
  state.moves += 1; state.time += MOVE_SECONDS; state.oil -= MOVE_SECONDS * 0.55;
  foeTurn(state, { dx: 0, dy: 0 });
  return true;
}

export function foeTurn(state, playerDelta) {
  state.turn += 1;
  for (const foe of state.foes) {
    foe.px = foe.x; foe.py = foe.y;
    if (foe.stunned > 0) { foe.stunned -= 1; continue; }
    if (foe.scared > 0) foe.scared -= 1;
    const spec = FOE_KINDS[foe.kind];
    if (foe.kind === "gazer") { gazerRotatingCone(foe, state.turn); continue; }
    if (foe.kind === "thornbeast") continue;
    if (state.turn % 2 === 1) continue; // foes move every other step; Mina is faster
    let next = null;
    if (foe.kind === "patroller") next = patrollerNextStep(state.maze, foe);
    else if (foe.kind === "mirror") next = mirrorStep(state.maze, foe, playerDelta);
    else if (foe.kind === "dasher") {
      if (foe.telegraph && foe.telegraph.length) {
        const charge = foe.telegraph[foe.telegraph.length - 1];
        next = charge; foe.telegraph = null;
        state.events.push({ type: "burst", x: foe.x, y: foe.y, color: spec.color });
      } else {
        const cells = dashTelegraphCells(state.maze, foe, state.player);
        const aligned = cells.some((c) => c.x === state.player.x && c.y === state.player.y);
        if (aligned && cells.length) { foe.telegraph = cells; continue; }
        next = sentinelHuntStep(state.maze, foe, state.player, (x, y) => isDoorClosed(state, x, y));
      }
    } else {
      next = sentinelHuntStep(state.maze, foe, state.player, (x, y) => isDoorClosed(state, x, y));
      if (foe.kind === "warden" && foe.phase === 2) {
        // Phase two: a second hunt step each turn.
        if (next) { foe.facing = { dx: next.x - foe.x, dy: next.y - foe.y }; foe.x = next.x; foe.y = next.y; }
        next = sentinelHuntStep(state.maze, foe, state.player, (x, y) => isDoorClosed(state, x, y));
      }
    }
    if (next && !isDoorClosed(state, next.x, next.y)) {
      foe.facing = { dx: Math.sign(next.x - foe.x), dy: Math.sign(next.y - foe.y) };
      foe.x = next.x; foe.y = next.y;
    } else if (foe.kind === "sentinel" || foe.kind === "warden") {
      foe.facing = { dx: Math.sign(state.player.x - foe.x) || foe.facing.dx, dy: 0 };
      if (Math.abs(state.player.y - foe.y) > Math.abs(state.player.x - foe.x)) {
        foe.facing = { dx: 0, dy: Math.sign(state.player.y - foe.y) };
      }
    }
  }
  if (state.graceTurns > 0) state.graceTurns -= 1;
  const caughtBy = catchCheck(state, true);
  if (caughtBy && state.mode === "play") { applyCaught(state, caughtBy); return; }
  if (gazerSpottedCheck(state) && state.mode === "play") {
    breakChain(state);
    state.oil -= 8;
    state.banner = "SPOTTED BY THE GAZER — CHAIN BROKEN!";
    state.events.push({ type: "sound", name: "wrong" });
    state.graceTurns = Math.max(state.graceTurns, 3);
  }
}

export function useTool(state, toolId) {
  if (state.mode !== "play" || state.paused) return false;
  const p = state.player;
  if (toolId === "dash") {
    if (!spendToolCharge(state, "dash")) return false;
    state.dashArmed = true;
    state.banner = "DASH READY — PICK A DIRECTION!";
    state.events.push({ type: "sound", name: "dash" });
    return true;
  }
  if (!spendToolCharge(state, toolId)) {
    state.events.push({ type: "sound", name: "bump" });
    return false;
  }
  if (toolId === "compass") {
    state.compassUntilMove = state.moves + 40;
    state.banner = "COMPASS THREAD — FOLLOW THE GOLD!";
    revealAround(state, state.exit.x, state.exit.y);
  } else if (toolId === "chalk") {
    for (let y = p.y - 3; y <= p.y + 3; y++) for (let x = p.x - 3; x <= p.x + 3; x++) {
      if (x >= 0 && y >= 0 && x < state.maze.cols && y < state.maze.rows) state.explored.add(x + "," + y);
    }
    addScore(state, SCORE.chainPickupBase, "chalk", p, false);
    state.banner = "CHALK MAP — " + mapPercent(state) + "% CHARTED!";
  } else if (toolId === "shears") {
    const cut = cutHedgeWall(state.maze, p.x, p.y, p.facing.dx, p.facing.dy);
    if (!cut) { state.tools.shears += 1; state.banner = "NO HEDGE THAT WAY — FACE ONE!"; return false; }
    bumpChain(state);
    addScore(state, SCORE.chainPickupBase, "shears", p, true);
    state.banner = "SHEARS — NEW SHORTCUT CUT!";
    state.events.push({ type: "burst", x: p.x + p.facing.dx, y: p.y + p.facing.dy, color: "#2ed573" });
  } else if (toolId === "flare") {
    const radius = 3 + state.mods.flareRadius;
    const stunned = flareStun(state, radius);
    if (stunned) bumpChain(state);
    state.banner = stunned ? "FLARE HIT — " + stunned + " STUNNED!" : "FLARE — NOTHING IN RANGE!";
    state.events.push({ type: "burst", x: p.x, y: p.y, color: "#ff6b35" });
    state.events.push({ type: "shake", amount: 0.35 });
  } else if (toolId === "oil") {
    state.oil = Math.min(state.oilMax + 120, state.oil + 90);
    state.banner = "LANTERN REFILLED — +90s OIL!";
  }
  state.events.push({ type: "sound", name: toolId });
  return true;
}

export function gradeForGarden(state) {
  const ratio = state.moves / Math.max(1, state.par);
  if (ratio <= 0.85) return "S";
  if (ratio <= 1.05) return "A";
  if (ratio <= 1.35) return "B";
  return "C";
}

export function clearGarden(state) {
  const parBonus = Math.max(0, Math.round(SCORE.parBonusMax * (1 - state.moves / (state.par * 1.6))));
  addScore(state, SCORE.gardenClear + parBonus, "clear", state.exit, false);
  const grade = gradeForGarden(state);
  state.grades[state.gardenIndex] = grade;
  state.events.push({ type: "burst", x: state.exit.x, y: state.exit.y, color: "#ffd166" });
  state.events.push({ type: "sound", name: "clear" });
  if (state.gardenIndex >= GARDENS.length - 1) {
    state.mode = "won";
    const sCount = state.grades.filter((g) => g === "S").length;
    const aOrBetter = state.grades.filter((g) => g === "S" || g === "A").length;
    state.finalGrade = aOrBetter >= 6 ? "S" : aOrBetter >= 4 || sCount >= 3 ? "A" : "B";
    state.banner = "DAWN BREAKS — ALL 11 GARDENS CLEAR!";
  } else {
    state.mode = "cleared";
    state.banner = "GARDEN CLEAR — GRADE " + grade + "!";
  }
  return grade;
}

export function advanceGarden(state) {
  if (state.mode !== "cleared") return false;
  startGarden(state, state.gardenIndex + 1, false);
  return true;
}

export function restartGarden(state) {
  state.score = state.gardenStartScore;
  state.hearts = state.maxHearts;
  breakChain(state);
  startGarden(state, state.gardenIndex, false);
  state.score = state.gardenStartScore;
  return true;
}

export function dangerCells(state) {
  const set = new Set();
  for (const foe of state.foes) {
    if (foe.stunned > 0) continue;
    set.add(foe.x + "," + foe.y);
    if (foe.kind === "gazer") continue; // spots, does not catch
    for (const c of gazeConeCells(state.maze, foe)) set.add(c.x + "," + c.y);
    if (foe.telegraph) for (const c of foe.telegraph) set.add(c.x + "," + c.y);
  }
  return set;
}

export { chainMultiplier, RELICS };
