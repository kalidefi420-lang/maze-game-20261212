// Deterministic screenshot staging. Each shot plays the real rules forward
// from a fresh world, steered by a BFS autopilot: explore until the map is
// honestly filled, detour to a firefly when it costs little, collect brass
// keys, cross amber doors, and (for the end shot) win all three levels.
// Same seed, same frame, always — nothing is faked or teleported.

import { DIRS, bfs, edgeKey, keyOf, pathTo, shortestPath } from './maze.js';
import { queueStep, startRun, nextLevel, useCompass } from './world.js';

function blockedDoors(world) {
  return new Set(world.level.doors.filter((d) => !d.open).map((d) => d.edge));
}
function thornCells(world) {
  return new Set(world.level.thorns.map((t) => keyOf(t.x, t.y)));
}

function walkPath(world, advance, path, paceMs, stopWhen = null) {
  if (!path) return 0;
  let steps = 0;
  for (let i = 1; i < path.length; i++) {
    if (stopWhen && stopWhen()) break;
    const dir = DIRS.find((d) =>
      world.player.x + d.dx === path[i].x && world.player.y + d.dy === path[i].y);
    if (!dir) break;
    queueStep(world, dir.name);
    advance(paceMs);
    steps++;
    if (world.screen !== 'play') break;
  }
  return steps;
}

function goTo(world, advance, cell, paceMs, extraCostly = new Set()) {
  const costly = new Set([...thornCells(world), ...extraCostly]);
  const path = shortestPath(world.level, world.player, cell, blockedDoors(world), costly);
  return walkPath(world, advance, path, paceMs);
}

// Wander like a player filling the map: always head for the nearest cell
// not yet walked, never through thorns, and leave `avoid` cells (the exit,
// an uncollected firefly, the key) for the finale.
function explore(world, advance, targetFraction, paceMs, avoid = new Set(), focus = null) {
  const total = world.level.w * world.level.h;
  const costly = new Set([...thornCells(world), ...avoid]);
  for (let guard = 0; guard < 600; guard++) {
    if (world.visited.size / total >= targetFraction || world.screen !== 'play') return;
    const result = bfs(world.level, world.player, blockedDoors(world), costly);
    const focusDist = focus ? bfs(world.level, focus, blockedDoors(world)).dist : null;
    const candidates = [];
    for (let y = 0; y < world.level.h; y++) for (let x = 0; x < world.level.w; x++) {
      const k = keyOf(x, y);
      if (world.visited.has(k) || avoid.has(k) || thornCells(world).has(k)) continue;
      const raw = result.dist.get(k);
      if (raw === undefined) continue;
      const d = raw + (focusDist ? (focusDist.get(k) ?? 99) * 0.6 : 0);
      candidates.push({ x, y, d });
    }
    candidates.sort((a, b) => a.d - b.d);
    // Nearest unvisited cell whose route stays out of the avoid set. (An
    // earlier version added blocked targets to `avoid`, which poisoned the
    // whole region beyond a firefly and stalled exploration at ~28%.)
    let path = null;
    for (const cand of candidates) {
      const p = pathTo(result, cand);
      if (p && !p.some((c) => avoid.has(keyOf(c.x, c.y)) &&
          !(c.x === world.player.x && c.y === world.player.y))) { path = p; break; }
    }
    if (!path) return;
    walkPath(world, advance, path, paceMs,
      () => world.visited.size / total >= targetFraction);
  }
}

// Detour to a firefly only when it costs at most six extra steps.
function fireflyDetour(world, advance, target, paceMs) {
  const plain = (from) => bfs(world.level, from, blockedDoors(world)).dist;
  const fromPlayer = plain(world.player);
  const direct = fromPlayer.get(keyOf(target.x, target.y));
  if (direct === undefined) return;
  for (const f of world.level.fireflies) {
    if (f.taken) continue;
    const toF = fromPlayer.get(keyOf(f.x, f.y));
    const fToTarget = plain(f).get(keyOf(target.x, target.y));
    if (toF !== undefined && fToTarget !== undefined && toF + fToTarget - direct <= 14) {
      goTo(world, advance, f, paceMs);
      return;
    }
  }
}

function crossDoor(world, advance, door, paceMs) {
  if (door.open) return;
  const reachable = bfs(world.level, world.player, blockedDoors(world)).dist;
  const [near, far] = reachable.has(keyOf(door.a.x, door.a.y)) ? [door.a, door.b] : [door.b, door.a];
  goTo(world, advance, near, paceMs);
  const dir = DIRS.find((d) => near.x + d.dx === far.x && near.y + d.dy === far.y);
  if (dir) {
    queueStep(world, dir.name);
    advance(paceMs);
  }
}

function solveLevel(world, advance, paceMs, exploreFraction) {
  const avoid = new Set([keyOf(world.level.exit.x, world.level.exit.y)]);
  explore(world, advance, exploreFraction, paceMs, avoid);
  world.level.doors.forEach((door, i) => {
    const key = world.level.keys[i];
    if (key && !key.taken) {
      fireflyDetour(world, advance, key, paceMs);
      goTo(world, advance, key, paceMs);
    }
    crossDoor(world, advance, door, paceMs);
  });
  // Sweep up fireflies before the gate only when the detour is cheap:
  // extra steps versus heading straight to the exit, not raw distance.
  // (Raw-distance sweeps backtracked across whole levels and inflated the
  // end shot to 830 moves; a real player detours when it costs little.)
  for (let sweep = 0; sweep < 5; sweep++) {
    const dist = bfs(world.level, world.player, blockedDoors(world)).dist;
    const exitKey = keyOf(world.level.exit.x, world.level.exit.y);
    const direct = dist.get(exitKey);
    if (direct === undefined) break;
    let best = null;
    for (const f of world.level.fireflies) {
      if (f.taken || !dist.has(keyOf(f.x, f.y))) continue;
      const fToExit = bfs(world.level, f, blockedDoors(world)).dist.get(exitKey);
      if (fToExit === undefined) continue;
      const extra = dist.get(keyOf(f.x, f.y)) + fToExit - direct;
      if (extra <= 26 && (!best || extra < best.extra)) best = { f, extra };
    }
    if (!best) break;
    goTo(world, advance, best.f, paceMs);
  }
  goTo(world, advance, world.level.exit, paceMs);
}

// Rich mid-Level-1 moment, played honestly: explore to the target map
// fill biased toward the centre, collect every firefly (the least-
// blocking, most central one last, so its +1 popup is still in the air),
// then walk a few quick steps back toward the middle. Only ONE firefly
// is reserved for that finale — avoiding both stalls exploration at
// ~28% because every route onward crosses a firefly cell.
function midL1(world, advance, targetFraction, paceMs) {
  const centre = { x: Math.floor(world.level.w / 2), y: Math.floor(world.level.h / 2) };
  let finale = null, finaleScore = -Infinity;
  for (const f of world.level.fireflies) {
    const sealed = new Set(DIRS.map((d) => edgeKey(f.x, f.y, f.x + d.dx, f.y + d.dy)));
    const reach = bfs(world.level, world.player, sealed).dist.size;
    const centrality = -(Math.abs(f.x - centre.x) + Math.abs(f.y - centre.y));
    const score = reach * 100 + centrality; // least-blocking, then most central
    if (score > finaleScore) { finaleScore = score; finale = f; }
  }
  const avoid = new Set([
    keyOf(world.level.exit.x, world.level.exit.y),
    ...(finale ? [keyOf(finale.x, finale.y)] : []),
  ]);
  explore(world, advance, targetFraction, paceMs, avoid, centre);
  // Any non-finale firefly still out there gets collected first, so the
  // cover shows both caught; the finale lands last with a fresh popup.
  for (const f of world.level.fireflies) {
    if (!f.taken && f !== finale) goTo(world, advance, f, paceMs);
  }
  const remaining = world.level.fireflies.filter((f) => !f.taken);
  if (remaining.length) {
    const target = remaining.includes(finale) ? finale : remaining[0];
    const unvisited = new Set();
    for (let y = 0; y < world.level.h; y++) for (let x = 0; x < world.level.w; x++) {
      if (!world.visited.has(keyOf(x, y))) unvisited.add(keyOf(x, y));
    }
    const costly = new Set([...thornCells(world), ...unvisited]);
    const path = shortestPath(world.level, world.player, target, blockedDoors(world), costly);
    if (path) {
      walkPath(world, advance, path.slice(0, -1), 340);
      walkPath(world, advance, path.slice(-2), 200); // land on the firefly, popup fresh
    }
    // Keep walking toward the centre at a brisk pace; the popup lives
    // 1450 ms, so about ten quick steps leave it visible (fading, where
    // the firefly was caught) while Wren ends near the middle.
    const fromHere = bfs(world.level, world.player, blockedDoors(world),
      new Set([...thornCells(world), keyOf(world.level.exit.x, world.level.exit.y)]));
    let bestCell = null, bestScore = Infinity;
    for (const [k, d] of fromHere.dist) {
      if (d < 3 || d > 11) continue;
      const [x, y] = k.split(',').map(Number);
      const score = Math.abs(x - centre.x) + Math.abs(y - centre.y) + d * 0.1;
      if (score < bestScore) { bestScore = score; bestCell = { x, y }; }
    }
    if (bestCell) walkPath(world, advance, pathTo(fromHere, bestCell), 105);
  }
  advance(40);
}

export function stageShot(name, world, advance) {
  startRun(world);
  if (name === 'start') {
    // The cover is gameplay, not the title screen: a rich mid-Level-1
    // moment — map over half lit, both fireflies caught, +1 popup in
    // the air, Gate glowing, thorns on show. (The title screen still
    // greets real players; only this staging changed.)
    midL1(world, advance, 0.52, 380);
    return;
  }
  if (name === 'play') {
    // Early Level 2 with the compass firing: bigger maze, brass key and
    // closed amber door labelled, objective switched to the key hunt.
    solveLevel(world, advance, 300, 0.10);
    if (world.screen === 'clear') nextLevel(world);
    const avoid = new Set([
      keyOf(world.level.exit.x, world.level.exit.y),
      ...world.level.keys.map((k) => keyOf(k.x, k.y)),
    ]);
    explore(world, advance, 0.30, 300, avoid);
    useCompass(world);
    advance(190); // compass ring + arrow fresh
    return;
  }
  if (name === 'doors') {
    solveLevel(world, advance, 260, 0.26);
    if (world.screen === 'clear') nextLevel(world);
    const avoid = new Set([
      keyOf(world.level.exit.x, world.level.exit.y),
      ...world.level.keys.map((k) => keyOf(k.x, k.y)),
    ]);
    explore(world, advance, 0.42, 260, avoid);
    const key = world.level.keys[0];
    if (key && !key.taken) goTo(world, advance, key, 260);
    const door = world.level.doors[0];
    if (door) {
      const reachable = bfs(world.level, world.player, blockedDoors(world)).dist;
      const [near, far] = reachable.has(keyOf(door.a.x, door.a.y)) ? [door.a, door.b] : [door.b, door.a];
      goTo(world, advance, near, 260);
      const dir = DIRS.find((d) => near.x + d.dx === far.x && near.y + d.dy === far.y);
      if (dir) {
        queueStep(world, dir.name);
        advance(300); // through the amber door, burst still in the air
        const back = DIRS.find((d) => d.dx === -dir.dx && d.dy === -dir.dy);
        queueStep(world, back.name);
        advance(170); // step back beside the open door for the portrait
      }
    }
    useCompass(world);
    advance(190); // compass ring + arrow fresh
    return;
  }
  if (name === 'end') {
    const fractions = [0.14, 0.16, 0.16];
    for (let level = 0; level < 3; level++) {
      solveLevel(world, advance, 460, fractions[level]);
      if (world.screen === 'clear') nextLevel(world);
    }
    advance(850); // confetti spread over the win panel
  }
}
