// Rules and state only — no drawing, no sound. The world emits events
// (step, firefly, thorn, locked, door, compass, clear, win, over) and the
// presentation layers turn them into juice. Movement is a 120 ms slide;
// input queued mid-slide is never dropped, so holding a direction flows.

import { LEVELS, RULES } from './config.js';
import { DIRS, generateLevel, keyOf, edgeKey, shortestPath } from './maze.js';

export function createWorld(seed) {
  const world = {
    seed,
    screen: 'title', // title | play | paused | clear | win | over
    levelIndex: 0,
    level: null,
    player: { x: 0, y: 0, fx: 0, fy: 0, facing: 'right' },
    slide: null, // {fromX, fromY, toX, toY, t}
    queue: [],
    autoPath: [],
    visited: new Set(),
    seen: new Set(),
    hearts: RULES.heartsPerRun,
    keysHeld: 0,
    compassUses: RULES.compassPerLevel,
    compassUntil: 0,
    levelFireflies: 0,
    bankedFireflies: 0,
    moves: 0,
    timeMs: 0,
    nowMs: 0,
    freezeMs: 0,
    slowMs: 0,
    hint: 'Reach the Golden Gate',
    hintUntil: 0,
    best: null,
    events: [],
    bumpAt: -9999,
  };
  loadLevel(world, 0);
  return world;
}

function levelSeed(world, index) {
  return (world.seed * 2654435761 + index * 40503 + 2024) >>> 0;
}

export function loadLevel(world, index) {
  world.levelIndex = index;
  world.level = generateLevel(LEVELS[index], levelSeed(world, index));
  const { start } = world.level;
  world.player = { x: start.x, y: start.y, fx: start.x, fy: start.y, facing: 'right' };
  world.slide = null;
  world.queue = [];
  world.autoPath = [];
  world.visited = new Set([keyOf(start.x, start.y)]);
  world.seen = new Set();
  markSeen(world);
  world.keysHeld = 0;
  world.compassUses = RULES.compassPerLevel;
  world.compassUntil = 0;
  world.levelFireflies = 0;
  setHint(world, 'Reach the Golden Gate', 0);
}

function markSeen(world) {
  const { x, y } = world.player;
  for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const nx = x + dx, ny = y + dy;
    if (nx >= 0 && ny >= 0 && nx < world.level.w && ny < world.level.h) world.seen.add(keyOf(nx, ny));
  }
}

function setHint(world, text, holdMs = 2600) {
  world.hint = text;
  world.hintUntil = holdMs ? world.nowMs + holdMs : 0;
}

export function startRun(world, seed = world.seed) {
  world.seed = seed;
  world.hearts = RULES.heartsPerRun;
  world.moves = 0;
  world.timeMs = 0;
  world.bankedFireflies = 0;
  loadLevel(world, 0);
  world.screen = 'play';
  world.events.push({ type: 'start' });
}

export function nextLevel(world) {
  world.bankedFireflies += world.levelFireflies;
  loadLevel(world, world.levelIndex + 1);
  world.screen = 'play';
}

export function retryLevel(world) {
  world.hearts = RULES.heartsPerRun;
  loadLevel(world, world.levelIndex);
  world.screen = 'play';
  setHint(world, 'The hedge gives you another chance');
}

export function queueStep(world, dirName) {
  if (world.screen !== 'play') return;
  world.autoPath = [];
  if (world.queue.length < 4) world.queue.push(dirName);
}

export function walkTo(world, cell) {
  if (world.screen !== 'play') return false;
  const blocked = new Set(world.level.doors.filter((d) => !d.open).map((d) => d.edge));
  const thorns = new Set(world.level.thorns.map((t) => keyOf(t.x, t.y)));
  const path = shortestPath(world.level, world.player, cell, blocked, thorns);
  if (!path || path.length < 2) return false;
  world.queue = [];
  world.autoPath = path.slice(1);
  return true;
}

export function useCompass(world) {
  if (world.screen !== 'play' || world.compassUses <= 0) return false;
  world.compassUses--;
  world.compassUntil = world.nowMs + RULES.compassMs;
  setHint(world, 'Compass points to the Gate');
  world.events.push({ type: 'compass', x: world.player.x, y: world.player.y });
  return true;
}

function tryStep(world, dir) {
  const level = world.level;
  const { x, y } = world.player;
  world.player.facing = dir.name;
  if (level.walls[y * level.w + x] & dir.wall) {
    if (world.nowMs - world.bumpAt > 220) {
      world.bumpAt = world.nowMs;
      world.events.push({ type: 'bump', x, y, dir: dir.name });
    }
    return;
  }
  const nx = x + dir.dx, ny = y + dir.dy;
  const door = level.doors.find((d) => !d.open && d.edge === edgeKey(x, y, nx, ny));
  if (door) {
    if (world.keysHeld >= door.need) {
      door.open = true;
      setHint(world, 'The amber door swings open');
      world.events.push({ type: 'door', x: nx, y: ny, door });
    } else {
      setHint(world, door.need > 1
        ? `Locked — this gate needs ${door.need} brass keys (${world.keysHeld}/${door.need})`
        : 'Locked — find the brass key');
      world.events.push({ type: 'locked', x: nx, y: ny, door });
      return;
    }
  }
  world.slide = { fromX: x, fromY: y, toX: nx, toY: ny, t: 0 };
  world.player.x = nx;
  world.player.y = ny;
  world.moves++;
  world.visited.add(keyOf(nx, ny));
  markSeen(world);
  world.events.push({ type: 'step', x: nx, y: ny });
}

function arrive(world) {
  const level = world.level;
  const { x, y } = world.player;
  const firefly = level.fireflies.find((f) => !f.taken && f.x === x && f.y === y);
  if (firefly) {
    firefly.taken = true;
    world.levelFireflies++;
    const total = world.bankedFireflies + world.levelFireflies;
    setHint(world, `Firefly caught — ${total} of 11`);
    world.events.push({ type: 'firefly', x, y, total });
  }
  const key = level.keys.find((k) => !k.taken && k.x === x && k.y === y);
  if (key) {
    key.taken = true;
    world.keysHeld++;
    setHint(world, world.keysHeld > 1 ? `Brass keys held: ${world.keysHeld}` : 'Brass key in hand — find the amber door');
    world.events.push({ type: 'key', x, y });
  }
  if (level.thorns.some((t) => t.x === x && t.y === y)) {
    world.hearts--;
    world.timeMs += RULES.thornPenaltyMs;
    world.freezeMs = RULES.hitPauseMs;
    setHint(world, world.hearts > 0 ? 'Thorns! A heart lost, +5 seconds' : 'The thorns win — try again');
    world.events.push({ type: 'thorn', x, y, hearts: world.hearts });
    if (world.hearts <= 0) {
      world.screen = 'over';
      world.events.push({ type: 'over', x, y });
      return;
    }
  }
  if (x === level.exit.x && y === level.exit.y) {
    world.slowMs = 600;
    if (world.levelIndex < LEVELS.length - 1) {
      world.screen = 'clear';
      world.events.push({ type: 'clear', x, y });
    } else {
      world.screen = 'win';
      const run = {
        timeMs: world.timeMs,
        moves: world.moves,
        fireflies: world.bankedFireflies + world.levelFireflies,
      };
      if (!world.best || run.timeMs < world.best.timeMs) world.best = run;
      setHint(world, 'Run complete — the gate stands open', 0);
      world.events.push({ type: 'win', x, y });
    }
  }
}

export function updateWorld(world, dtMs) {
  world.nowMs += dtMs;
  if (world.hintUntil && world.nowMs > world.hintUntil) {
    world.hint = 'Reach the Golden Gate';
    world.hintUntil = 0;
  }
  if (world.screen !== 'play') return;
  if (world.freezeMs > 0) { world.freezeMs -= dtMs; return; }
  const scale = world.slowMs > 0 ? 0.35 : 1;
  if (world.slowMs > 0) world.slowMs -= dtMs;
  const dt = dtMs * scale;
  world.timeMs += dt;

  if (!world.slide) {
    let dir = null;
    if (world.queue.length) {
      const queued = world.queue.shift();
      dir = DIRS.find((d) => d.name === queued);
    }
    else if (world.autoPath.length) {
      const next = world.autoPath[0];
      dir = DIRS.find((d) => world.player.x + d.dx === next.x && world.player.y + d.dy === next.y);
      if (dir) world.autoPath.shift(); else world.autoPath = [];
    }
    if (dir) tryStep(world, dir);
  }
  if (world.slide) {
    const s = world.slide;
    s.t += dt / RULES.stepMs;
    const e = s.t >= 1 ? 1 : 1 - Math.pow(1 - s.t, 2); // ease-out slide
    world.player.fx = s.fromX + (s.toX - s.fromX) * e;
    world.player.fy = s.fromY + (s.toY - s.fromY) * e;
    if (s.t >= 1) {
      world.slide = null;
      world.player.fx = world.player.x;
      world.player.fy = world.player.y;
      arrive(world);
    }
  }
}

export function mapLitPercent(world) {
  return Math.round((world.visited.size / (world.level.w * world.level.h)) * 100);
}

// Display-only score: fireflies and map coverage earn, moves cost.
// Derived from state, never stored, so it cannot change the rules.
export function scoreOf(world) {
  const fireflies = world.bankedFireflies + world.levelFireflies;
  return Math.max(0, fireflies * 150 + mapLitPercent(world) * 5 - world.moves);
}

// The one-line objective for the HUD banner: key first, then the door
// it opens, then the Gate — always the next thing worth doing.
export function objectiveOf(world) {
  if (world.screen === 'win') return 'Run complete';
  if (world.screen === 'over') return 'Retry the level';
  const closed = world.level.doors.filter((d) => !d.open);
  if (closed.length) {
    const need = Math.max(...closed.map((d) => d.need));
    if (world.keysHeld >= need) return 'Unlock the amber door';
    const left = need - world.keysHeld;
    return left > 1 ? `Find ${left} brass keys` : 'Find the brass key';
  }
  return 'Reach the Golden Gate';
}

export function stateSummary(world) {
  return {
    screen: world.screen,
    level: world.levelIndex + 1,
    levelName: LEVELS[world.levelIndex].name,
    maze: { w: world.level.w, h: world.level.h },
    player: { x: world.player.x, y: world.player.y },
    exit: world.level.exit,
    timeMs: Math.round(world.timeMs),
    moves: world.moves,
    hearts: world.hearts,
    fireflies: world.bankedFireflies + world.levelFireflies,
    levelFireflies: world.levelFireflies,
    keysHeld: world.keysHeld,
    doorsOpen: world.level.doors.filter((d) => d.open).length,
    compassUses: world.compassUses,
    compassActive: world.nowMs < world.compassUntil,
    visited: world.visited.size,
    mapLit: mapLitPercent(world),
    score: scoreOf(world),
    par: LEVELS[world.levelIndex].par,
    objective: objectiveOf(world),
    hint: world.hint,
  };
}
