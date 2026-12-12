// Maze generation: seeded recursive backtracker, loop openings that never
// bypass a locked door, and placement of keys, doors, thorns and fireflies.
// Also the BFS/Dijkstra solver the autopilot and click-to-walk share.

import { DIRS, DIR_NAMES } from './config.js';
import { shuffleInPlace } from './random.js';

export const cellKey = (x, y) => `${x},${y}`;
export const edgeKey = (ax, ay, bx, by) =>
  ax < bx || (ax === bx && ay < by) ? `${ax},${ay}|${bx},${by}` : `${bx},${by}|${ax},${ay}`;

export function doorOnEdge(maze, ax, ay, bx, by) {
  const key = edgeKey(ax, ay, bx, by);
  return maze.doors.find((d) => edgeKey(d.ax, d.ay, d.bx, d.by) === key) || null;
}

export function openDegree(maze, x, y) {
  const cell = maze.cells[y][x];
  return DIR_NAMES.filter((name) => !cell.walls[DIRS[name].wall]).length;
}

// Can Wren step from (x,y) in direction `name`? Locked doors block unless the
// matching brass key is held and the caller allows opening them on the way.
export function stepTarget(maze, x, y, name, opts = {}) {
  const dir = DIRS[name];
  const nx = x + dir.dx;
  const ny = y + dir.dy;
  if (nx < 0 || ny < 0 || nx >= maze.cols || ny >= maze.rows) return null;
  if (maze.cells[y][x].walls[dir.wall]) return null;
  const door = doorOnEdge(maze, x, y, nx, ny);
  if (door && !door.open) {
    const hasKey = opts.keysHeld && opts.keysHeld.has(door.id);
    if (!hasKey || !opts.allowLockedWithKey) return null;
  }
  return { x: nx, y: ny, door };
}

function neighbours(maze, x, y, opts) {
  const out = [];
  for (const name of DIR_NAMES) {
    const target = stepTarget(maze, x, y, name, opts);
    if (target) out.push({ ...target, dir: name });
  }
  return out;
}

// Dijkstra over cells; thorn tiles cost extra so routes bend around them.
export function findPath(maze, from, to, opts = {}) {
  const thornCost = opts.thornCost ?? 40;
  const dist = new Map([[cellKey(from.x, from.y), 0]]);
  const cameFrom = new Map();
  const queue = [{ x: from.x, y: from.y, cost: 0 }];
  while (queue.length) {
    let best = 0;
    for (let i = 1; i < queue.length; i++) if (queue[i].cost < queue[best].cost) best = i;
    const current = queue.splice(best, 1)[0];
    if (current.x === to.x && current.y === to.y) break;
    if (current.cost > (dist.get(cellKey(current.x, current.y)) ?? Infinity)) continue;
    for (const next of neighbours(maze, current.x, current.y, opts)) {
      const stepCost = 1 + (maze.thorns.has(cellKey(next.x, next.y)) ? thornCost : 0)
        + (next.door && !next.door.open ? 1 : 0);
      const total = current.cost + stepCost;
      const key = cellKey(next.x, next.y);
      if (total < (dist.get(key) ?? Infinity)) {
        dist.set(key, total);
        cameFrom.set(key, { x: current.x, y: current.y });
        queue.push({ x: next.x, y: next.y, cost: total });
      }
    }
  }
  if (!dist.has(cellKey(to.x, to.y))) return null;
  const path = [];
  let cursor = { x: to.x, y: to.y };
  while (!(cursor.x === from.x && cursor.y === from.y)) {
    path.unshift(cursor);
    cursor = cameFrom.get(cellKey(cursor.x, cursor.y));
    if (!cursor) return null;
  }
  return path;
}

// Cells reachable when the named doors stay shut (used to place each key on
// the correct side of its door and to prove loop openings never bypass one).
export function reachableWithDoorsShut(maze, from, shutDoorIds) {
  const seen = new Set([cellKey(from.x, from.y)]);
  const queue = [{ ...from }];
  while (queue.length) {
    const current = queue.shift();
    for (const name of DIR_NAMES) {
      const dir = DIRS[name];
      const nx = current.x + dir.dx;
      const ny = current.y + dir.dy;
      if (nx < 0 || ny < 0 || nx >= maze.cols || ny >= maze.rows) continue;
      if (maze.cells[current.y][current.x].walls[dir.wall]) continue;
      const door = doorOnEdge(maze, current.x, current.y, nx, ny);
      if (door && shutDoorIds.has(door.id)) continue;
      const key = cellKey(nx, ny);
      if (!seen.has(key)) {
        seen.add(key);
        queue.push({ x: nx, y: ny });
      }
    }
  }
  return seen;
}

function plainDistances(maze, from) {
  const dist = new Map([[cellKey(from.x, from.y), 0]]);
  const queue = [{ ...from }];
  while (queue.length) {
    const current = queue.shift();
    for (const next of neighbours(maze, current.x, current.y, { allowLockedWithKey: true, keysHeld: new Set(maze.doors.map((d) => d.id)) })) {
      const key = cellKey(next.x, next.y);
      if (!dist.has(key)) {
        dist.set(key, dist.get(cellKey(current.x, current.y)) + 1);
        queue.push(next);
      }
    }
  }
  return dist;
}

function carvePerfectMaze(cols, rows, rng) {
  const cells = [];
  for (let y = 0; y < rows; y++) {
    const row = [];
    for (let x = 0; x < cols; x++) row.push({ x, y, walls: { n: true, e: true, s: true, w: true } });
    cells.push(row);
  }
  const visited = new Set([cellKey(0, rows - 1)]);
  const stack = [{ x: 0, y: rows - 1 }];
  while (stack.length) {
    const current = stack[stack.length - 1];
    const options = DIR_NAMES
      .map((name) => ({ name, x: current.x + DIRS[name].dx, y: current.y + DIRS[name].dy }))
      .filter((o) => o.x >= 0 && o.y >= 0 && o.x < cols && o.y < rows && !visited.has(cellKey(o.x, o.y)));
    if (!options.length) {
      stack.pop();
      continue;
    }
    const chosen = options[Math.floor(rng() * options.length)];
    cells[current.y][current.x].walls[DIRS[chosen.name].wall] = false;
    cells[chosen.y][chosen.x].walls[DIRS[DIRS[chosen.name].opposite].wall] = false;
    visited.add(cellKey(chosen.x, chosen.y));
    stack.push({ x: chosen.x, y: chosen.y });
  }
  return cells;
}

// A few loop openings on later levels: shortcuts for explorers, but a loop is
// only kept if every locked door is still the only way to the Golden Gate.
function addLoopOpenings(maze, count, rng) {
  let added = 0;
  for (let attempt = 0; attempt < count * 40 && added < count; attempt++) {
    const x = Math.floor(rng() * maze.cols);
    const y = Math.floor(rng() * maze.rows);
    const name = DIR_NAMES[Math.floor(rng() * DIR_NAMES.length)];
    const dir = DIRS[name];
    const nx = x + dir.dx;
    const ny = y + dir.dy;
    if (nx < 0 || ny < 0 || nx >= maze.cols || ny >= maze.rows) continue;
    if (!maze.cells[y][x].walls[dir.wall]) continue;
    maze.cells[y][x].walls[dir.wall] = false;
    maze.cells[ny][nx].walls[DIRS[dir.opposite].wall] = false;
    const exitKey = cellKey(maze.exit.x, maze.exit.y);
    const bypasses = maze.doors.some((door) =>
      reachableWithDoorsShut(maze, maze.start, new Set([door.id])).has(exitKey));
    if (bypasses) {
      maze.cells[y][x].walls[dir.wall] = true;
      maze.cells[ny][nx].walls[DIRS[dir.opposite].wall] = true;
    } else {
      added++;
    }
  }
}

function placeDoorsOnSolution(maze, doorCount) {
  const solution = findPath(maze, maze.start, maze.exit, { thornCost: 0 });
  const route = [maze.start, ...solution];
  const fractions = doorCount === 1 ? [0.62] : [0.38, 0.72];
  const usedEdges = new Set();
  fractions.forEach((fraction, id) => {
    let index = Math.min(route.length - 2, Math.max(1, Math.floor(route.length * fraction)));
    while (index < route.length - 1 && usedEdges.has(edgeKey(route[index].x, route[index].y, route[index + 1].x, route[index + 1].y))) index++;
    const a = route[index];
    const b = route[index + 1];
    usedEdges.add(edgeKey(a.x, a.y, b.x, b.y));
    maze.doors.push({ id, ax: a.x, ay: a.y, bx: b.x, by: b.y, open: false, rattle: 0 });
  });
}

function farDeadEndFirst(maze, candidates, distFromStart, rng) {
  return candidates
    .map((cell) => ({
      cell,
      score: (openDegree(maze, cell.x, cell.y) === 1 ? 1000 : 0)
        + (distFromStart.get(cellKey(cell.x, cell.y)) || 0) + rng() * 6,
    }))
    .sort((a, b) => b.score - a.score)
    .map((entry) => entry.cell);
}

export function generateMaze(level, rng) {
  const maze = {
    cols: level.cols,
    rows: level.rows,
    cells: carvePerfectMaze(level.cols, level.rows, rng),
    start: { x: 0, y: level.rows - 1 },
    exit: { x: level.cols - 1, y: 0 },
    doors: [],
    keys: [],
    thorns: new Set(),
    fireflies: [],
  };
  if (level.doors > 0) placeDoorsOnSolution(maze, level.doors);
  if (level.loops > 0) addLoopOpenings(maze, level.loops, rng);

  const distFromStart = plainDistances(maze, maze.start);
  const taken = new Set([cellKey(maze.start.x, maze.start.y), cellKey(maze.exit.x, maze.exit.y)]);
  // The playable hedge: stepping on the Golden Gate ends the level, so no
  // key, firefly or thorn may hide in cells only reachable through it.
  const playable = new Set([cellKey(maze.start.x, maze.start.y)]);
  const frontier = [{ ...maze.start }];
  while (frontier.length) {
    const current = frontier.shift();
    for (const next of neighbours(maze, current.x, current.y, {
      keysHeld: new Set(maze.doors.map((d) => d.id)), allowLockedWithKey: true,
    })) {
      const key = cellKey(next.x, next.y);
      if (key === cellKey(maze.exit.x, maze.exit.y) || playable.has(key)) continue;
      playable.add(key);
      frontier.push(next);
    }
  }
  const allCells = [];
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      if (playable.has(cellKey(x, y))) allCells.push({ x, y });
    }
  }

  // Each brass key waits on the near side of its own door (and past the door
  // before it), tucked into a far dead end so finding it is a real detour.
  for (const door of maze.doors) {
    const shutFromHere = new Set(maze.doors.filter((d) => d.id >= door.id).map((d) => d.id));
    const region = reachableWithDoorsShut(maze, maze.start, shutFromHere);
    const earlier = door.id === 0 ? new Set()
      : reachableWithDoorsShut(maze, maze.start, new Set(maze.doors.filter((d) => d.id >= door.id - 1).map((d) => d.id)));
    let candidates = allCells.filter((c) => region.has(cellKey(c.x, c.y)) && !taken.has(cellKey(c.x, c.y)));
    const betweenDoors = candidates.filter((c) => !earlier.has(cellKey(c.x, c.y)));
    if (betweenDoors.length >= 3) candidates = betweenDoors;
    const spot = farDeadEndFirst(maze, candidates, distFromStart, rng)[0];
    maze.keys.push({ id: door.id, x: spot.x, y: spot.y, taken: false });
    taken.add(cellKey(spot.x, spot.y));
  }

  // Fireflies reward detours at every stage of the route: dead ends banded
  // by distance from the start, so the first catch comes early and the last
  // one still asks for a real detour near the gate.
  const flyCandidates = allCells.filter((c) => !taken.has(cellKey(c.x, c.y)));
  const maxDist = Math.max(...flyCandidates.map((c) => distFromStart.get(cellKey(c.x, c.y)) || 0));
  for (let i = 0; i < level.fireflies; i++) {
    const desired = (maxDist * (i + 1)) / (level.fireflies + 0.5);
    const ranked = flyCandidates
      .filter((c) => !taken.has(cellKey(c.x, c.y)))
      .map((cell) => ({
        cell,
        score: Math.abs((distFromStart.get(cellKey(cell.x, cell.y)) || 0) - desired)
          - (openDegree(maze, cell.x, cell.y) === 1 ? 14 : 0)
          + rng() * 5
          + (maze.fireflies.some((f) => Math.abs(f.x - cell.x) + Math.abs(f.y - cell.y) < 4) ? 60 : 0),
      }))
      .sort((a, b) => a.score - b.score);
    if (!ranked.length) break;
    const spot = ranked[0].cell;
    maze.fireflies.push({ x: spot.x, y: spot.y, taken: false });
    taken.add(cellKey(spot.x, spot.y));
  }

  // Thorns punish wrong turns: dead ends first, never on the solution route,
  // never beside the start, so a careful player can always walk clean.
  const solution = new Set([maze.start, ...findPath(maze, maze.start, maze.exit, {
    thornCost: 0,
    keysHeld: new Set(maze.doors.map((d) => d.id)),
    allowLockedWithKey: true,
  })].map((c) => cellKey(c.x, c.y)));
  const thornCandidates = farDeadEndFirst(maze, allCells.filter((c) =>
    !taken.has(cellKey(c.x, c.y)) && !solution.has(cellKey(c.x, c.y))
    && Math.abs(c.x - maze.start.x) + Math.abs(c.y - maze.start.y) > 2), distFromStart, rng);
  for (const cell of thornCandidates.slice(0, level.thorns)) {
    maze.thorns.add(cellKey(cell.x, cell.y));
    taken.add(cellKey(cell.x, cell.y));
  }
  return maze;
}
