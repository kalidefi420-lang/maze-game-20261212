// Maze growing and solving. A perfect maze (recursive backtracker) plus a
// few loop openings on the deeper levels, amber doors planted on the true
// route so the Golden Gate really lies behind them, brass keys on the near
// side, thorns in dead ends, fireflies worth a detour. BFS is the solver
// the compass, click-to-walk and the screenshot autopilot all share.

import { mulberry32, shuffle } from './random.js';

export const DIRS = [
  { name: 'up', dx: 0, dy: -1, wall: 1, opposite: 4 },
  { name: 'right', dx: 1, dy: 0, wall: 2, opposite: 8 },
  { name: 'down', dx: 0, dy: 1, wall: 4, opposite: 1 },
  { name: 'left', dx: -1, dy: 0, wall: 8, opposite: 2 },
];
export const keyOf = (x, y) => `${x},${y}`;
export const edgeKey = (ax, ay, bx, by) =>
  ax < bx || (ax === bx && ay < by) ? `${ax},${ay}|${bx},${by}` : `${bx},${by}|${ax},${ay}`;

function carvePerfectMaze(w, h, rng) {
  const walls = new Uint8Array(w * h).fill(15);
  const seen = new Uint8Array(w * h);
  const stack = [[0, h - 1]];
  seen[(h - 1) * w] = 1;
  while (stack.length) {
    const [x, y] = stack[stack.length - 1];
    const options = DIRS.filter((d) => {
      const nx = x + d.dx, ny = y + d.dy;
      return nx >= 0 && ny >= 0 && nx < w && ny < h && !seen[ny * w + nx];
    });
    if (!options.length) { stack.pop(); continue; }
    const d = options[Math.floor(rng() * options.length)];
    const nx = x + d.dx, ny = y + d.dy;
    walls[y * w + x] &= ~d.wall;
    walls[ny * w + nx] &= ~d.opposite;
    seen[ny * w + nx] = 1;
    stack.push([nx, ny]);
  }
  return walls;
}

function openLoops(walls, w, h, count, rng, regionOf = null) {
  const candidates = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    // Never open a loop into the exit cell: the Gate stays a dead end.
    // A loop may only join cells in the same door-region, so a shortcut
    // can never slip around a locked amber door.
    const sameRegion = (nx, ny) => !regionOf || regionOf(x, y) === regionOf(nx, ny);
    if (x + 1 < w && (walls[y * w + x] & 2) && !(y === 0 && x + 1 === w - 1) && sameRegion(x + 1, y)) candidates.push([x, y, DIRS[1]]);
    if (y + 1 < h && (walls[y * w + x] & 4) && !(x === w - 1 && y + 1 === 0) && sameRegion(x, y + 1)) candidates.push([x, y, DIRS[2]]);
  }
  shuffle(rng, candidates);
  const opened = [];
  for (const [x, y, d] of candidates.slice(0, count)) {
    walls[y * w + x] &= ~d.wall;
    walls[(y + d.dy) * w + x + d.dx] &= ~d.opposite;
    opened.push([x, y, d]);
  }
  return opened;
}

// Breadth-first distances/parents. `blocked` holds edge keys that may not be
// crossed (closed doors); `costly` cells (thorns) are priced so routes bend
// around them when any alternative exists.
export function bfs(maze, from, blocked = new Set(), costly = new Set()) {
  const { w, h, walls } = maze;
  const dist = new Map([[keyOf(from.x, from.y), 0]]);
  const parent = new Map();
  const queue = [{ x: from.x, y: from.y, d: 0 }];
  const settled = new Set();
  while (queue.length) {
    let best = 0;
    for (let i = 1; i < queue.length; i++) if (queue[i].d < queue[best].d) best = i;
    const cur = queue.splice(best, 1)[0];
    const ck = keyOf(cur.x, cur.y);
    if (settled.has(ck)) continue;
    settled.add(ck);
    for (const d of DIRS) {
      if (walls[cur.y * w + cur.x] & d.wall) continue;
      const nx = cur.x + d.dx, ny = cur.y + d.dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      if (blocked.has(edgeKey(cur.x, cur.y, nx, ny))) continue;
      const nk = keyOf(nx, ny);
      const nd = cur.d + 1 + (costly.has(nk) ? 60 : 0);
      if (nd < (dist.get(nk) ?? Infinity)) {
        dist.set(nk, nd);
        parent.set(nk, ck);
        queue.push({ x: nx, y: ny, d: nd });
      }
    }
  }
  return { dist, parent };
}

export function pathTo(bfsResult, to) {
  const { dist, parent } = bfsResult;
  let k = keyOf(to.x, to.y);
  if (!dist.has(k)) return null;
  const cells = [];
  while (k) {
    const [x, y] = k.split(',').map(Number);
    cells.push({ x, y });
    k = parent.get(k);
  }
  return cells.reverse();
}

export function shortestPath(maze, from, to, blocked, costly) {
  return pathTo(bfs(maze, from, blocked, costly), to);
}

function degree(walls, w, x, y) {
  return DIRS.filter((d) => !(walls[y * w + x] & d.wall)).length;
}

export function generateLevel(def, seed) {
  const rng = mulberry32(seed);
  const { w, h } = def;
  // The Golden Gate must be a dead end. If the exit cell has two openings,
  // the whole branch beyond it is unreachable without ending the level
  // (seed 7 L1: only 50/165 cells explorable, map could never pass 30%).
  // Re-carve with the same seeded stream until the exit is a leaf; the
  // maze stays perfect and fully connected, so every cell can be walked
  // and lit on the minimap before the Gate is taken.
  let walls = carvePerfectMaze(w, h, rng);
  for (let tries = 0; tries < 80 && degree(walls, w, w - 1, 0) !== 1; tries++) {
    walls = carvePerfectMaze(w, h, rng);
  }
  const maze = { w, h, walls, start: { x: 0, y: h - 1 }, exit: { x: w - 1, y: 0 } };

  // Doors sit on the true route of the perfect maze, planted before any
  // loop openings exist, so the Gate really lies behind them.
  const route = shortestPath(maze, maze.start, maze.exit);
  const doors = [];
  // Pick each door edge on the route so the region before it holds a fair
  // share of the maze — the key hunt needs room, and the map should be
  // honestly half-lit by the time the amber door swings.
  const regionTargets = def.doors === 1 ? [0.55] : def.doors === 2 ? [0.34, 0.68] : [];
  let minIndex = 1;
  for (const target of regionTargets) {
    let best = null;
    for (let i = minIndex; i < route.length - 1; i++) {
      const a = route[i], b = route[i + 1];
      const edge = edgeKey(a.x, a.y, b.x, b.y);
      const blocked = new Set([...doors.map((d) => d.edge), edge]);
      const region = bfs(maze, maze.start, blocked).dist.size / (w * h);
      const edgePenalty = (b.x >= w - 2 || b.y <= 1) ? 0.08 : 0;
      // A door beside the Gate (or beside the previous door) makes the
      // key hunt pointless even when its region share looks right, so
      // doors are pushed toward the middle of the maze in space, too.
      const exitDist = Math.abs(b.x - (w - 1)) + Math.abs(b.y);
      const exitPenalty = Math.max(0, 8 - exitDist) * 0.02;
      const prev = doors[doors.length - 1];
      const prevPenalty = prev
        ? Math.max(0, 7 - (Math.abs(b.x - prev.b.x) + Math.abs(b.y - prev.b.y))) * 0.015 : 0;
      const score = Math.abs(region - target) + Math.max(0, 9 - (route.length - 1 - i)) * 0.035
        + edgePenalty + exitPenalty + prevPenalty;
      if (!best || score < best.score) best = { i, a, b, edge, score };
    }
    doors.push({ a: best.a, b: best.b, edge: best.edge, need: doors.length + 1, open: false });
    minIndex = best.i + 2;
  }
  // Loop openings (shortcuts) only inside one door-region: label each
  // cell by which side of the locked doors it sits on, then open loops
  // that join cells with the same label. (Planting doors after loops and
  // regrowing bypasses shut left some seeds with a Gate reachable
  // without the key, because the tree path moved around the door.)
  const doorEdges = new Set(doors.map((d) => d.edge));
  const regionLabel = new Int16Array(w * h).fill(-1);
  let nextLabel = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (regionLabel[y * w + x] !== -1) continue;
    const label = nextLabel++;
    const stack = [[x, y]];
    regionLabel[y * w + x] = label;
    while (stack.length) {
      const [cx, cy] = stack.pop();
      for (const d of DIRS) {
        if (walls[cy * w + cx] & d.wall) continue;
        const nx = cx + d.dx, ny = cy + d.dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        if (doorEdges.has(edgeKey(cx, cy, nx, ny))) continue;
        if (regionLabel[ny * w + nx] !== -1) continue;
        regionLabel[ny * w + nx] = label;
        stack.push([nx, ny]);
      }
    }
  }
  openLoops(walls, w, h, def.loops, rng, (x, y) => regionLabel[y * w + x]);

  // Nothing may hide beyond the Golden Gate: stepping on the exit ends the
  // level, so every key, thorn and firefly must be reachable without it.
  const exitEdges = new Set(DIRS.map((d) =>
    edgeKey(maze.exit.x, maze.exit.y, maze.exit.x + d.dx, maze.exit.y + d.dy)));
  const reachableNoExit = bfs(maze, maze.start, exitEdges).dist;

  // Keys: key n must be reachable once doors before it are open, and far
  // enough from the start to be a real detour. Dead ends preferred.
  const taken = new Set([keyOf(maze.start.x, maze.start.y), keyOf(maze.exit.x, maze.exit.y)]);
  const keys = [];
  for (let n = 0; n < def.doors; n++) {
    const blocked = new Set(doors.slice(n).map((d) => d.edge));
    const { dist } = bfs(maze, maze.start, blocked);
    const spots = [];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const k = keyOf(x, y);
      if (taken.has(k) || !dist.has(k) || !reachableNoExit.has(k)) continue;
      spots.push({ x, y, score: dist.get(k) + (degree(walls, w, x, y) === 1 ? 14 : 0) + rng() * 6 });
    }
    spots.sort((a, b) => b.score - a.score);
    const pick = spots[0];
    keys.push({ x: pick.x, y: pick.y, taken: false });
    taken.add(keyOf(pick.x, pick.y));
  }

  const fromStart = bfs(maze, maze.start).dist;
  const onRoute = new Set(route.map((c) => keyOf(c.x, c.y)));
  const spreadPick = (count, scoreFn) => {
    const spots = [];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const k = keyOf(x, y);
      if (taken.has(k) || !reachableNoExit.has(k)) continue;
      spots.push({ x, y, score: scoreFn(x, y, k) });
    }
    spots.sort((a, b) => b.score - a.score);
    const picks = [];
    for (const s of spots) {
      if (picks.length >= count) break;
      if (picks.some((p) => Math.abs(p.x - s.x) + Math.abs(p.y - s.y) < 4)) continue;
      picks.push(s);
      taken.add(keyOf(s.x, s.y));
    }
    for (const s of spots) { // top up if the spread rule starved us
      if (picks.length >= count) break;
      if (!taken.has(keyOf(s.x, s.y))) { picks.push(s); taken.add(keyOf(s.x, s.y)); }
    }
    return picks;
  };

  // Thorns: dead ends and tempting wrong turns, never on the true route's
  // early steps, so a careful player can always walk clean.
  const thorns = spreadPick(def.thorns, (x, y, k) =>
    (degree(walls, w, x, y) === 1 ? 30 : 0) + (onRoute.has(k) ? -18 : 8) +
    Math.min(20, fromStart.get(k) ?? 0) * 0.4 + rng() * 8)
    .map(({ x, y }) => ({ x, y }));

  // Fireflies: off-route glows worth leaving the path for.
  const fireflies = spreadPick(def.fireflies, (x, y, k) =>
    (degree(walls, w, x, y) === 1 ? 16 : 0) + (onRoute.has(k) ? 0 : 10) -
    Math.abs((fromStart.get(k) ?? 0) - route.length * 0.42) * 0.45 + rng() * 8)
    .map(({ x, y }) => ({ x, y, taken: false }));

  return { ...maze, doors, keys, thorns, fireflies, routeLength: route.length };
}
