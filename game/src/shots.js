// Deterministic screenshot staging: each shot plays the real rules forward
// from a fresh world, steered by a BFS autopilot that detours for fireflies
// and keys when cheap and bends around thorn tiles. Same seed, same frame.

import { DIRS, DIR_NAMES } from './config.js';
import { cellKey, findPath, openDegree, reachableWithDoorsShut } from './maze.js';
import { mapFillFraction } from './minimap.js';

const FRAME = 1 / 60;

function directionTo(world, cell) {
  return DIR_NAMES.find((name) =>
    world.player.x + DIRS[name].dx === cell.x && world.player.y + DIRS[name].dy === cell.y);
}

// Walk Wren to a cell through the real step rules (doors open on the way if
// the brass key is held). Returns false if no route exists under `opts`.
export function autopilotTo(world, advance, target, opts = {}) {
  for (let guard = 0; guard < 6000; guard++) {
    if (world.player.x === target.x && world.player.y === target.y && !world.slide) return true;
    if (world.screen !== 'play') return world.player.x === target.x && world.player.y === target.y;
    if (world.slide) {
      advance(FRAME);
      continue;
    }
    const path = findPath(world.maze, world.player, target, {
      keysHeld: opts.keysHeld ?? world.keysHeld,
      allowLockedWithKey: opts.allowLockedWithKey ?? true,
    });
    if (!path || !path.length) return false;
    const result = world.tryStep(directionTo(world, path[0]));
    if (result === 'wall' || result === 'locked') return false;
    advance(FRAME);
  }
  return false;
}

function idle(world, advance, seconds) {
  // Thinking time: the run timer counts while Wren stands and plans.
  let remaining = seconds;
  while (remaining > 0) {
    advance(Math.min(FRAME, remaining));
    remaining -= FRAME;
  }
}

function nearestFirefly(world) {
  let best = null;
  for (const fly of world.maze.fireflies) {
    if (fly.taken) continue;
    const path = findPath(world.maze, world.player, fly, {
      keysHeld: world.keysHeld, allowLockedWithKey: true,
    });
    if (path && (!best || path.length < best.path.length)) best = { fly, path };
  }
  return best;
}

// Explore far dead ends (never thorn cells) until the minimap is lit enough.
function exploreUntilLit(world, advance, targetFraction, opts = {}) {
  const maxRounds = opts.maxRounds ?? 8;
  for (let round = 0; round < maxRounds && mapFillFraction(world) < targetFraction; round++) {
    const region = opts.shutDoorIds
      ? reachableWithDoorsShut(world.maze, world.player, opts.shutDoorIds)
      : null;
    const candidates = [];
    for (let y = 0; y < world.maze.rows; y++) {
      for (let x = 0; x < world.maze.cols; x++) {
        if (world.maze.thorns.has(cellKey(x, y))) continue;
        if (region && !region.has(cellKey(x, y))) continue;
        if (world.seen.has(cellKey(x, y))) continue;
        candidates.push({ x, y, dead: openDegree(world.maze, x, y) === 1 ? 1 : 0 });
      }
    }
    if (!candidates.length) break;
    // Nearest unlit dead end first: exploration a player would actually do,
    // not a teleporting sweep of the whole hedge.
    candidates.sort((a, b) =>
      ((Math.abs(a.x - world.player.x) + Math.abs(a.y - world.player.y)) - a.dead * 4)
      - ((Math.abs(b.x - world.player.x) + Math.abs(b.y - world.player.y)) - b.dead * 4));
    const target = candidates[0];
    if (!autopilotTo(world, advance, target, opts)) break;
  }
}

function stagePlay(world, advance) {
  world.startPlay();
  // Walk the real route to a mid-maze firefly (not a corner, where the +1
  // popup would clip), padding with thinking time so the clock reads ~0:42.
  let target = null;
  for (const fly of world.maze.fireflies) {
    const path = findPath(world.maze, world.player, fly, {
      keysHeld: world.keysHeld, allowLockedWithKey: true,
    });
    if (!path) continue;
    const border = fly.x === 0 || fly.y === 0
      || fly.x === world.maze.cols - 1 || fly.y === world.maze.rows - 1;
    const score = path.length + (border ? 10000 : 0);
    if (!target || score < target.score) target = { fly, path, score };
  }
  if (target) {
    const beforeLast = target.path[target.path.length - 2];
    if (beforeLast) autopilotTo(world, advance, beforeLast);
    idle(world, advance, Math.max(0, 41.6 - world.timer));
    autopilotTo(world, advance, target.fly);
  }
  advance(0.18); // let the +1 popup rise into frame
}

function stageDoors(world, advance) {
  world.startPlay();
  const fly = nearestFirefly(world);
  if (fly && fly.path.length <= 45) autopilotTo(world, advance, fly.fly);
  autopilotTo(world, advance, world.maze.exit); // finish Dusk Hedge for real
  world.primaryAction(); // into Thorn Gallery
  const key = world.maze.keys[0];
  const door = world.maze.doors[0];
  const shut = { keysHeld: new Set(), allowLockedWithKey: false, shutDoorIds: new Set([door.id]) };
  autopilotTo(world, advance, key, shut);
  exploreUntilLit(world, advance, 0.5, { ...shut, maxRounds: 5 });
  // Stand on the near side of the amber door, key in hand.
  autopilotTo(world, advance, { x: door.ax, y: door.ay }, shut);
  idle(world, advance, Math.max(0, 124 - world.timer)); // human pace, clock ~2:04
  world.useCompass();
  const toward = directionTo(world, { x: door.bx, y: door.by });
  world.tryStep(toward); // the brass key turns: door opens, gold burst
  advance(0.45);
}

function stageEnd(world, advance) {
  world.startPlay();
  for (let level = 0; level < 3; level++) {
    idle(world, advance, 78); // a human pace: reading the hedge, planning
    for (const key of world.maze.keys) {
      if (!key.taken) autopilotTo(world, advance, key);
    }
    // Cheap firefly detours on the way out (at most 16 extra steps each).
    for (let detour = 0; detour < 4; detour++) {
      const direct = findPath(world.maze, world.player, world.maze.exit, {
        keysHeld: world.keysHeld, allowLockedWithKey: true,
      });
      const fly = nearestFirefly(world);
      if (!direct || !fly) break;
      const viaFly = findPath(world.maze, fly.fly, world.maze.exit, {
        keysHeld: world.keysHeld, allowLockedWithKey: true,
      });
      if (!viaFly || fly.path.length + viaFly.length - direct.length > 16) break;
      autopilotTo(world, advance, fly.fly);
    }
    autopilotTo(world, advance, world.maze.exit);
    if (world.screen === 'clear') world.primaryAction();
  }
  advance(1.5); // confetti rain settles into the win panel frame
}

export function stageShot(name, world, advance) {
  if (name === 'start') {
    advance(FRAME * 2);
  } else if (name === 'play') {
    stagePlay(world, advance);
  } else if (name === 'doors') {
    stageDoors(world, advance);
  } else if (name === 'end') {
    stageEnd(world, advance);
  }
  return {
    shot: name,
    screen: world.screen,
    level: world.levelIndex + 1,
    timer: Math.round(world.timer * 10) / 10,
    moves: world.moves,
    fireflies: world.firefliesTotal,
    mapLit: Math.round(mapFillFraction(world) * 100),
  };
}
