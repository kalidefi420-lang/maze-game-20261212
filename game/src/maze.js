// Maze generation: seeded perfect maze + loop openings that can never bypass
// a door, exit in a far dead-end leaf, keys reachable in order before doors.
import { GARDENS } from './config.js';
import { rng, shuffle } from './random.js';

export const DIRS = [
  { dx: 0, dy: -1, bit: 1, opp: 4, name: 'N' },
  { dx: 1, dy: 0, bit: 2, opp: 8, name: 'E' },
  { dx: 0, dy: 1, bit: 4, opp: 1, name: 'S' },
  { dx: -1, dy: 0, bit: 8, opp: 2, name: 'W' },
];
export const idx = (lvl, x, y) => y * lvl.cols + x;
export const edgeKey = (x, y, d) => {
  const nx = x + DIRS[d].dx, ny = y + DIRS[d].dy;
  return x < nx || (x === nx && y < ny) ? `${x},${y}|${nx},${ny}` : `${nx},${ny}|${x},${y}`;
};

export function doorAt(lvl, x, y, d) {
  const k = edgeKey(x, y, d);
  return lvl.doors.find((dr) => dr.key === k) || null;
}
// Can we step from (x,y) in direction d? doorsOpen = how many doors (in order)
// count as open; avoid = Set of cell indices treated as blocked (thorns).
export function canStep(lvl, x, y, d, doorsOpen = 99, avoid = null) {
  const nx = x + DIRS[d].dx, ny = y + DIRS[d].dy;
  if (nx < 0 || ny < 0 || nx >= lvl.cols || ny >= lvl.rows) return false;
  if (lvl.walls[idx(lvl, x, y)] & DIRS[d].bit) return false;
  const dr = doorAt(lvl, x, y, d);
  if (dr && !dr.open && dr.order >= doorsOpen) return false;
  if (avoid && avoid.has(idx(lvl, nx, ny))) return false;
  return true;
}
export function bfs(lvl, sx, sy, doorsOpen = 99, avoid = null) {
  const dist = new Int32Array(lvl.cols * lvl.rows).fill(-1);
  const prev = new Int32Array(lvl.cols * lvl.rows).fill(-1);
  const q = [idx(lvl, sx, sy)]; dist[q[0]] = 0;
  for (let h = 0; h < q.length; h++) {
    const c = q[h], cx = c % lvl.cols, cy = (c / lvl.cols) | 0;
    for (let d = 0; d < 4; d++) {
      if (!canStep(lvl, cx, cy, d, doorsOpen, avoid)) continue;
      const n = idx(lvl, cx + DIRS[d].dx, cy + DIRS[d].dy);
      if (dist[n] === -1) { dist[n] = dist[c] + 1; prev[n] = c; q.push(n); }
    }
  }
  return { dist, prev };
}
export function pathTo(lvl, bfsRes, tx, ty) {
  const t = idx(lvl, tx, ty);
  if (bfsRes.dist[t] < 0) return null;
  const cells = [];
  for (let c = t; c !== -1; c = bfsRes.prev[c]) cells.push({ x: c % lvl.cols, y: (c / lvl.cols) | 0 });
  return cells.reverse();
}
const degree = (lvl, x, y) => 4 - [1, 2, 4, 8].filter((b) => lvl.walls[idx(lvl, x, y)] & b).length;

export function generate(gardenIdx, seed) {
  const g = GARDENS[gardenIdx];
  const rand = rng((seed * 2654435761 + gardenIdx * 40503 + 97) >>> 0);
  const { cols, rows } = g;
  const walls = new Uint8Array(cols * rows).fill(15);
  const seen = new Uint8Array(cols * rows);
  const stack = [{ x: 0, y: rows - 1 }]; seen[idx({ cols }, 0, rows - 1)] = 1;
  while (stack.length) {
    const c = stack[stack.length - 1];
    const opts = DIRS.map((d, di) => ({ d, di, nx: c.x + d.dx, ny: c.y + d.dy }))
      .filter((o) => o.nx >= 0 && o.ny >= 0 && o.nx < cols && o.ny < rows && !seen[o.ny * cols + o.nx]);
    if (!opts.length) { stack.pop(); continue; }
    const o = opts[Math.floor(rand() * opts.length)];
    walls[c.y * cols + c.x] &= ~o.d.bit;
    walls[o.ny * cols + o.nx] &= ~o.d.opp;
    seen[o.ny * cols + o.nx] = 1;
    stack.push({ x: o.nx, y: o.ny });
  }
  const lvl = { gardenIdx, cols, rows, walls, doors: [], sheared: new Set(),
    start: { x: 0, y: rows - 1 }, exit: null, keys: [], motes: [], thorns: [],
    shrine: null, relic: null, sentinelSpawn: null, parMoves: 0, parTime: 0 };
  const fromStart = bfs(lvl, lvl.start.x, lvl.start.y);
  // Exit: farthest dead-end leaf (never the start).
  let best = -1;
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    if (x === lvl.start.x && y === lvl.start.y) continue;
    const d = fromStart.dist[idx(lvl, x, y)];
    const score = d + (degree(lvl, x, y) === 1 ? cols * 2 : 0);
    if (score > best) { best = score; lvl.exit = { x, y }; }
  }
  const route = pathTo(lvl, fromStart, lvl.exit.x, lvl.exit.y);
  lvl.routeLen = route.length - 1;
  // Doors sit on the true route.
  const fracs = g.keys === 1 ? [0.55] : [0.36, 0.72];
  fracs.forEach((f, order) => {
    const i = Math.max(2, Math.min(route.length - 3, Math.floor(route.length * f)));
    const a = route[i], b = route[i + 1];
    const d = DIRS.findIndex((dd) => a.x + dd.dx === b.x && a.y + dd.dy === b.y);
    lvl.doors.push({ x: a.x, y: a.y, d, order, open: false, key: edgeKey(a.x, a.y, d) });
  });
  const taken = new Set([idx(lvl, lvl.start.x, lvl.start.y), idx(lvl, lvl.exit.x, lvl.exit.y)]);
  const pickCell = (ok, preferLeaf = true) => {
    const cands = [];
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      if (taken.has(idx(lvl, x, y)) || !ok(x, y)) continue;
      cands.push({ x, y, leaf: degree(lvl, x, y) === 1, d: fromStart.dist[idx(lvl, x, y)] });
    }
    if (!cands.length) return null;
    shuffle(cands, rand);
    cands.sort((a, b) => ((preferLeaf && b.leaf) - (preferLeaf && a.leaf)) || (b.d - a.d));
    const top = cands.slice(0, Math.max(1, Math.floor(cands.length / 4)));
    const c = top[Math.floor(rand() * top.length)];
    taken.add(idx(lvl, c.x, c.y));
    return { x: c.x, y: c.y };
  };
  // Keys in order: key i reachable with doors < i open, not with fewer.
  for (let i = 0; i < g.keys; i++) {
    const reach = bfs(lvl, lvl.start.x, lvl.start.y, i).dist;
    const reachPrev = i === 0 ? null : bfs(lvl, lvl.start.x, lvl.start.y, i - 1).dist;
    const key = pickCell((x, y) => reach[idx(lvl, x, y)] > 4 &&
      (!reachPrev || reachPrev[idx(lvl, x, y)] === -1));
    lvl.keys.push({ ...key, order: i, taken: false });
  }
  // Loop openings: only kept if they never bypass a door or strand a key.
  const loopTries = Math.floor(cols * rows / 9);
  for (let t = 0; t < loopTries; t++) {
    const x = Math.floor(rand() * cols), y = Math.floor(rand() * rows);
    const d = Math.floor(rand() * 2) * 2 + 1; // E or S
    const nx = x + DIRS[d].dx, ny = y + DIRS[d].dy;
    if (nx >= cols || ny >= rows || !(walls[idx(lvl, x, y)] & DIRS[d].bit)) continue;
    walls[idx(lvl, x, y)] &= ~DIRS[d].bit; walls[idx(lvl, nx, ny)] &= ~DIRS[d].opp;
    let ok = bfs(lvl, lvl.start.x, lvl.start.y, 0).dist[idx(lvl, lvl.exit.x, lvl.exit.y)] === -1;
    for (let i = 0; ok && i < g.keys; i++) {
      const r = bfs(lvl, lvl.start.x, lvl.start.y, i).dist;
      ok = r[idx(lvl, lvl.keys[i].x, lvl.keys[i].y)] >= 0 &&
           r[idx(lvl, lvl.exit.x, lvl.exit.y)] === -1;
      // A loop must not let Mina reach a later key before its door opens.
      if (ok && i > 0) {
        const prev = bfs(lvl, lvl.start.x, lvl.start.y, i - 1).dist;
        ok = prev[idx(lvl, lvl.keys[i].x, lvl.keys[i].y)] === -1;
      }
    }
    if (!ok) { walls[idx(lvl, x, y)] |= DIRS[d].bit; walls[idx(lvl, nx, ny)] |= DIRS[d].opp; }
  }
  const routeSet = new Set(route.map((c) => idx(lvl, c.x, c.y)));
  const far = (minD) => (x, y) => fromStart.dist[idx(lvl, x, y)] >= minD;
  for (let i = 0; i < g.motes; i++) {
    const m = pickCell(far(3), false); if (m) lvl.motes.push({ ...m, taken: false });
  }
  for (let i = 0; i < g.thorns; i++) {
    // Thorns must never seal off part of the garden: every non-thorn cell
    // stays reachable (doors open) without stepping on a thorn.
    const t = pickCell((x, y) => {
      if (!far(5)(x, y) || routeSet.has(idx(lvl, x, y))) return false;
      const avoid = new Set(lvl.thorns.map((th) => idx(lvl, th.x, th.y)));
      avoid.add(idx(lvl, x, y));
      const r = bfs(lvl, lvl.start.x, lvl.start.y, 99, avoid).dist;
      for (let cy = 0; cy < rows; cy++) for (let cx = 0; cx < cols; cx++)
        if (!avoid.has(idx(lvl, cx, cy)) && r[idx(lvl, cx, cy)] < 0) return false;
      return true;
    }, false);
    if (t) lvl.thorns.push(t);
  }
  if (gardenIdx >= 1) lvl.shrine = pickCell(far(6));
  if (gardenIdx >= 2) { const r = pickCell(far(8)); if (r) lvl.relic = { ...r, taken: false }; }
  if (g.sentinel > 0) {
    // The sentinel guards the exit approach: spawn a few cells from the gate.
    const fromExit = bfs(lvl, lvl.exit.x, lvl.exit.y).dist;
    lvl.sentinelSpawn = pickCell((x, y) => {
      const de = fromExit[idx(lvl, x, y)];
      return de >= 3 && de <= 9 && fromStart.dist[idx(lvl, x, y)] >= cols;
    }, false) || pickCell(far(Math.floor(cols * 0.8)), false);
  }
  // Par rewards charting most of the garden, not just sprinting the route.
  lvl.parMoves = Math.round(cols * rows * 2.05);
  lvl.parTime = Math.round(lvl.parMoves * 0.8);
  return lvl;
}
