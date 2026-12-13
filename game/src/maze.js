// Garden generation. A seeded perfect maze first, then three promises are
// planted and checked before any loop openings are cut:
//   1. the Golden Gate sits in a dead-end leaf, so the whole garden can be
//      explored without ending the level by accident;
//   2. every amber door stands on the true route and truly blocks it —
//      no loop opening may create a way around a door;
//   3. each brass key lies in the region before its own door, in order.
import { mulberry32, gardenSeed, shuffled } from './random.js';

export const DIRS = [
  { x: 1, y: 0, name: 'east' }, { x: -1, y: 0, name: 'west' },
  { x: 0, y: 1, name: 'south' }, { x: 0, y: -1, name: 'north' },
];
export const cellKey = (x, y) => `${x},${y}`;
export function edgeKey(ax, ay, bx, by) {
  return ax < bx || (ax === bx && ay < by) ? `${ax},${ay}|${bx},${by}` : `${bx},${by}|${ax},${ay}`;
}
export const inBounds = (m, x, y) => x >= 0 && y >= 0 && x < m.w && y < m.h;

// A passability test over edges. `doors` says which amber doors count as
// open: 'none', 'all', or a Set of door indexes. `sheared` is the set of
// hedge edges the shears have cut. `extra` may veto stepping into a cell.
export function makePassable(maze, { doors = 'none', sheared = null, extra = null } = {}) {
  const doorByEdge = new Map(maze.doors.map((d, i) => [edgeKey(d.a.x, d.a.y, d.b.x, d.b.y), i]));
  return (a, b) => {
    if (!inBounds(maze, b.x, b.y)) return false;
    const ek = edgeKey(a.x, a.y, b.x, b.y);
    if (maze.walls.has(ek) && !(sheared && sheared.has(ek))) return false;
    const di = doorByEdge.get(ek);
    if (di !== undefined && doors !== 'all' && !(doors instanceof Set && doors.has(di))) return false;
    if (extra && !extra(b)) return false;
    return true;
  };
}

export function bfsDistances(maze, from, passable) {
  const dist = new Map([[cellKey(from.x, from.y), 0]]);
  const queue = [from];
  for (let head = 0; head < queue.length; head++) {
    const c = queue[head];
    const d = dist.get(cellKey(c.x, c.y));
    for (const dir of DIRS) {
      const n = { x: c.x + dir.x, y: c.y + dir.y };
      if (dist.has(cellKey(n.x, n.y)) || !passable(c, n)) continue;
      dist.set(cellKey(n.x, n.y), d + 1);
      queue.push(n);
    }
  }
  return dist;
}

export function bfsPath(maze, from, to, passable) {
  if (from.x === to.x && from.y === to.y) return [{ ...from }];
  const prev = new Map([[cellKey(from.x, from.y), null]]);
  const queue = [from];
  for (let head = 0; head < queue.length; head++) {
    const c = queue[head];
    for (const dir of DIRS) {
      const n = { x: c.x + dir.x, y: c.y + dir.y };
      if (prev.has(cellKey(n.x, n.y)) || !passable(c, n)) continue;
      prev.set(cellKey(n.x, n.y), c);
      if (n.x === to.x && n.y === to.y) {
        const path = [n];
        let cur = c;
        while (cur) { path.unshift(cur); cur = prev.get(cellKey(cur.x, cur.y)); }
        return path;
      }
      queue.push(n);
    }
  }
  return null;
}

export function degree(maze, x, y) {
  let n = 0;
  for (const dir of DIRS) {
    const nx = x + dir.x, ny = y + dir.y;
    if (inBounds(maze, nx, ny) && !maze.walls.has(edgeKey(x, y, nx, ny))) n++;
  }
  return n;
}

export function generateGarden(seed, index, cfg) {
  const rng = mulberry32(gardenSeed(seed, index));
  const { w, h } = cfg;
  const maze = {
    w, h, walls: new Set(), doors: [], keys: [], thorns: new Set(),
    fireflies: [], shrine: null, wardenSpawn: null, waypoints: [],
    start: { x: 0, y: h - 1 }, exit: null, route: [], parMoves: 0, parTime: 0,
  };
  // Start fully hedged, then carve a perfect maze with a backtracker.
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (x + 1 < w) maze.walls.add(edgeKey(x, y, x + 1, y));
    if (y + 1 < h) maze.walls.add(edgeKey(x, y, x, y + 1));
  }
  const carved = new Set([cellKey(maze.start.x, maze.start.y)]);
  const stack = [{ ...maze.start }];
  while (stack.length) {
    const c = stack[stack.length - 1];
    const options = DIRS
      .map((d) => ({ x: c.x + d.x, y: c.y + d.y }))
      .filter((n) => inBounds(maze, n.x, n.y) && !carved.has(cellKey(n.x, n.y)));
    if (!options.length) { stack.pop(); continue; }
    const n = options[Math.floor(rng() * options.length)];
    maze.walls.delete(edgeKey(c.x, c.y, n.x, n.y));
    carved.add(cellKey(n.x, n.y));
    stack.push(n);
  }

  const open = makePassable(maze, { doors: 'all' });
  const distFromStart = bfsDistances(maze, maze.start, open);
  // The gate: the farthest dead-end leaf, so Wren can chart the whole
  // garden and still choose the moment she steps through.
  let bestExit = null, bestScore = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (x === maze.start.x && y === maze.start.y) continue;
    if (degree(maze, x, y) !== 1) continue;
    const score = distFromStart.get(cellKey(x, y)) + rng() * 6;
    if (score > bestScore) { bestScore = score; bestExit = { x, y }; }
  }
  maze.exit = bestExit;
  maze.route = bfsPath(maze, maze.start, maze.exit, open);
  const onRoute = new Set(maze.route.map((c) => cellKey(c.x, c.y)));

  // Doors on the true route. Each candidate is judged by the size of the
  // region it seals off, so the first garden area stays generous to chart
  // before the key is ever needed.
  const regionSize = (doorEdges) => {
    const blocked = new Set(doorEdges.map((d) => edgeKey(d.a.x, d.a.y, d.b.x, d.b.y)));
    const pass = (a, b) => inBounds(maze, b.x, b.y)
      && !maze.walls.has(edgeKey(a.x, a.y, b.x, b.y)) && !blocked.has(edgeKey(a.x, a.y, b.x, b.y));
    return bfsDistances(maze, maze.start, pass).size;
  };
  const targets = cfg.keys === 1 ? [0.8] : [0.45, 0.78];
  const chosen = [];
  for (let k = 0; k < cfg.keys; k++) {
    let pick = null, pickScore = Infinity;
    const lo = Math.floor(maze.route.length * (k === 0 ? 0.3 : 0.55));
    const hi = Math.floor(maze.route.length * 0.92);
    for (let i = lo; i < hi; i++) {
      const cand = { a: maze.route[i], b: maze.route[i + 1] };
      if (chosen.some((d) => edgeKey(d.a.x, d.a.y, d.b.x, d.b.y) === edgeKey(cand.a.x, cand.a.y, cand.b.x, cand.b.y))) continue;
      if (chosen.length && i <= maze.route.findIndex((c) => c.x === chosen[chosen.length - 1].b.x && c.y === chosen[chosen.length - 1].b.y)) continue;
      const frac = regionSize([...chosen, cand]) / (w * h);
      const score = Math.abs(frac - targets[k]) + rng() * 0.01;
      if (score < pickScore) { pickScore = score; pick = cand; }
    }
    chosen.push(pick);
  }
  maze.doors = chosen.map((d) => ({ a: { ...d.a }, b: { ...d.b }, open: false }));

  // Keys, in order: key k must be reachable once doors before it are open,
  // and unreachable before that. Dead ends off the route score best.
  const taken = new Set([cellKey(maze.start.x, maze.start.y), cellKey(maze.exit.x, maze.exit.y)]);
  for (let k = 0; k < cfg.keys; k++) {
    const reach = bfsDistances(maze, maze.start, makePassable(maze, { doors: new Set([...Array(k).keys()]) }));
    let pick = null, pickScore = -Infinity;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const ck = cellKey(x, y);
      if (taken.has(ck) || !reach.has(ck)) continue;
      const score = reach.get(ck) * 0.6 + (degree(maze, x, y) === 1 ? 14 : 0)
        - (onRoute.has(ck) ? 10 : 0) + rng() * 8;
      if (score > pickScore) { pickScore = score; pick = { x, y }; }
    }
    maze.keys.push({ ...pick, taken: false });
    taken.add(cellKey(pick.x, pick.y));
  }

  // Loop openings for kinder routing — each one must keep every promise:
  // the gate stays sealed without its doors, keys stay in their regions,
  // and the exit leaf keeps its single entrance.
  const promisesHold = () => {
    const sealed = bfsDistances(maze, maze.start, makePassable(maze, { doors: 'none' }));
    if (sealed.has(cellKey(maze.exit.x, maze.exit.y))) return false;
    for (let k = 0; k < cfg.keys; k++) {
      const before = bfsDistances(maze, maze.start, makePassable(maze, { doors: new Set([...Array(k).keys()]) }));
      if (!before.has(cellKey(maze.keys[k].x, maze.keys[k].y))) return false;
    }
    return degree(maze, maze.exit.x, maze.exit.y) === 1;
  };
  const wallList = shuffled([...maze.walls], rng);
  let loopsWanted = Math.round(w * h * 0.07);
  for (const ek of wallList) {
    if (loopsWanted <= 0) break;
    const [a, b] = ek.split('|').map((s) => { const [x, y] = s.split(',').map(Number); return { x, y }; });
    if ((a.x === maze.exit.x && a.y === maze.exit.y) || (b.x === maze.exit.x && b.y === maze.exit.y)) continue;
    maze.walls.delete(ek);
    if (promisesHold()) loopsWanted--;
    else maze.walls.add(ek);
  }
  maze.route = bfsPath(maze, maze.start, maze.exit, makePassable(maze, { doors: 'all' }));

  // Scatter the living things. Dead ends and off-route cells first, with
  // breathing room between picks so the garden reads at a glance.
  const dist = bfsDistances(maze, maze.start, makePassable(maze, { doors: 'all' }));
  const maxDist = Math.max(...dist.values());
  const scatter = (count, scoreFn, minSep) => {
    const cells = [];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const ck = cellKey(x, y);
      if (taken.has(ck)) continue;
      cells.push({ x, y, score: scoreFn(x, y, ck) });
    }
    cells.sort((p, q) => q.score - p.score);
    const picks = [];
    for (const c of cells) {
      if (picks.length >= count) break;
      if (picks.some((p) => Math.abs(p.x - c.x) + Math.abs(p.y - c.y) < minSep)) continue;
      picks.push({ x: c.x, y: c.y });
      taken.add(cellKey(c.x, c.y));
    }
    return picks;
  };
  if (cfg.shrine) {
    // Before the last door, so the blessing is usable mid-garden.
    const beforeLast = bfsDistances(maze, maze.start, makePassable(maze, {
      doors: new Set([...Array(Math.max(0, cfg.keys - 1)).keys()]),
    }));
    const [s] = scatter(1, (x, y, ck) => (beforeLast.has(ck) ? dist.get(ck) : -999)
      + (degree(maze, x, y) === 1 ? 16 : 0) - (onRoute.has(ck) ? 8 : 0) + rng() * 6, 0);
    maze.shrine = { ...s, used: false };
  }
  maze.fireflies = scatter(cfg.fireflies,
    (x, y, ck) => (degree(maze, x, y) === 1 ? 12 : 0) - (onRoute.has(ck) ? 4 : 0) + rng() * 14, 3)
    .map((c) => ({ ...c, taken: false }));
  // Thorns sting, but they must never seal a corridor: a thorn cell is
  // only planted if every key, firefly, shrine and the gate stay reachable
  // with all thorn cells treated as blocked.
  const specials = [...maze.keys, ...maze.fireflies, maze.exit, ...(maze.shrine ? [maze.shrine] : [])];
  const thornCandidates = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const ck = cellKey(x, y);
    if (taken.has(ck)) continue;
    thornCandidates.push({
      x, y,
      score: (degree(maze, x, y) <= 2 ? 8 : 0) - (onRoute.has(ck) ? 12 : 0) + rng() * 10,
    });
  }
  thornCandidates.sort((a, b) => b.score - a.score);
  for (const c of thornCandidates) {
    if (maze.thorns.size >= cfg.thorns) break;
    if ([...maze.thorns].some((ck) => {
      const [tx, ty] = ck.split(',').map(Number);
      return Math.abs(tx - c.x) + Math.abs(ty - c.y) < 3;
    })) continue;
    const blocked = new Set([...maze.thorns, cellKey(c.x, c.y)]);
    const reach = bfsDistances(maze, maze.start, makePassable(maze, {
      doors: 'all', extra: (cell) => !blocked.has(cellKey(cell.x, cell.y)),
    }));
    if (!specials.every((sp) => reach.has(cellKey(sp.x, sp.y)))) continue;
    maze.thorns.add(cellKey(c.x, c.y));
    taken.add(cellKey(c.x, c.y));
  }
  // Guarantee a chainable firefly pair before the first door: two lights
  // within a short walk, so the combo chain is always on the table.
  {
    const preDoor = bfsDistances(maze, maze.start, makePassable(maze, { doors: 'none' }));
    const early = maze.fireflies.filter((f) => preDoor.has(cellKey(f.x, f.y)));
    let chainable = false;
    for (const a of early) {
      const d = bfsDistances(maze, a, makePassable(maze, {
        doors: 'none', extra: (c) => !maze.thorns.has(cellKey(c.x, c.y)),
      }));
      if (early.some((b) => b !== a && (d.get(cellKey(b.x, b.y)) ?? 999) <= 12)) chainable = true;
    }
    if (!chainable && maze.fireflies.length >= 2) {
      const anchor = (early.length ? early : maze.fireflies).slice()
        .sort((a, b) => (Math.abs(a.x - w / 2) + Math.abs(a.y - h / 2))
          - (Math.abs(b.x - w / 2) + Math.abs(b.y - h / 2)))[0];
      const d = bfsDistances(maze, anchor, makePassable(maze, { doors: 'none' }));
      let best = null, bestScore = -Infinity;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const ck = cellKey(x, y);
        const dd = d.get(ck);
        if (dd === undefined || dd < 5 || dd > 11 || taken.has(ck)) continue;
        const score = (degree(maze, x, y) === 1 ? 10 : 0) - Math.abs(dd - 8) - (Math.abs(x - w / 2) + Math.abs(y - h / 2)) * 0.8 + rng() * 5;
        if (score > bestScore) { bestScore = score; best = { x, y }; }
      }
      if (best) {
        const mover = maze.fireflies.find((f) => f !== anchor && !early.includes(f))
          || maze.fireflies.find((f) => f !== anchor);
        taken.delete(cellKey(mover.x, mover.y));
        mover.x = best.x; mover.y = best.y;
        taken.add(cellKey(best.x, best.y));
      }
    }
  }
  if (cfg.warden) {
    const [spawn] = scatter(1, (x, y, ck) => (dist.get(ck) > maxDist * 0.55 ? dist.get(ck) : -99) + rng() * 8, 0);
    maze.wardenSpawn = spawn;
    maze.waypoints = scatter(4, (x, y, ck) => (degree(maze, x, y) === 1 ? 10 : 0) + rng() * 16, 5);
    // Waypoints are patrol stops, not pickups: free their cells again.
    for (const wp of maze.waypoints) taken.delete(cellKey(wp.x, wp.y));
  }
  maze.parMoves = Math.round(w * h * cfg.par);
  maze.parTime = Math.round(maze.parMoves * 0.85);
  return maze;
}

// The promises, checked from outside — the seed sweep leans on this.
export function validateGarden(seed, index, cfg) {
  const m = generateGarden(seed, index, cfg);
  const all = bfsDistances(m, m.start, makePassable(m, { doors: 'all' }));
  const sealed = bfsDistances(m, m.start, makePassable(m, { doors: 'none' }));
  const checks = {
    exitLeaf: degree(m, m.exit.x, m.exit.y) === 1,
    exitReachable: all.has(cellKey(m.exit.x, m.exit.y)),
    gateSealed: !sealed.has(cellKey(m.exit.x, m.exit.y)),
    keysInOrder: m.keys.every((key, k) => {
      const reach = bfsDistances(m, m.start, makePassable(m, { doors: new Set([...Array(k).keys()]) }));
      return reach.has(cellKey(key.x, key.y));
    }),
    counts: m.keys.length === cfg.keys && m.doors.length === cfg.keys
      && m.fireflies.length === cfg.fireflies && m.thorns.size === cfg.thorns,
    wardenFar: !cfg.warden || (all.get(cellKey(m.wardenSpawn.x, m.wardenSpawn.y)) > 6),
  };
  checks.ok = Object.values(checks).every(Boolean);
  return checks;
}
