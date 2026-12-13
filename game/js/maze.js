// Chunky hedge maze: recursive-backtracker generation with carved loops so
// tools and shortcuts change the route, plus BFS solvers the compass thread,
// the foes and the staging autopilot all share.
export const WALL_N = 1, WALL_E = 2, WALL_S = 4, WALL_W = 8;
export const DIRS = [
  { dx: 0, dy: -1, wall: WALL_N, opp: WALL_S, name: "north" },
  { dx: 1, dy: 0, wall: WALL_E, opp: WALL_W, name: "east" },
  { dx: 0, dy: 1, wall: WALL_S, opp: WALL_N, name: "south" },
  { dx: -1, dy: 0, wall: WALL_W, opp: WALL_E, name: "west" },
];
export function cellIndex(cols, x, y) { return y * cols + x; }
export function inBounds(cols, rows, x, y) { return x >= 0 && y >= 0 && x < cols && y < rows; }

export function generateMaze(cols, rows, rng, loopChance) {
  const walls = new Uint8Array(cols * rows).fill(15);
  const seen = new Uint8Array(cols * rows);
  const stack = [[0, rows - 1]];
  seen[cellIndex(cols, 0, rows - 1)] = 1;
  while (stack.length) {
    const [x, y] = stack[stack.length - 1];
    const options = [];
    for (const d of DIRS) {
      const nx = x + d.dx, ny = y + d.dy;
      if (inBounds(cols, rows, nx, ny) && !seen[cellIndex(cols, nx, ny)]) options.push(d);
    }
    if (!options.length) { stack.pop(); continue; }
    const d = options[Math.floor(rng() * options.length)];
    const nx = x + d.dx, ny = y + d.dy;
    walls[cellIndex(cols, x, y)] &= ~d.wall;
    walls[cellIndex(cols, nx, ny)] &= ~d.opp;
    seen[cellIndex(cols, nx, ny)] = 1;
    stack.push([nx, ny]);
  }
  // Carve loops: a perfect maze has one route; loops make dash, shears and
  // wrong turns meaningful instead of fatal.
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    for (const d of [DIRS[1], DIRS[2]]) {
      const nx = x + d.dx, ny = y + d.dy;
      if (!inBounds(cols, rows, nx, ny)) continue;
      if ((walls[cellIndex(cols, x, y)] & d.wall) && rng() < loopChance) {
        walls[cellIndex(cols, x, y)] &= ~d.wall;
        walls[cellIndex(cols, nx, ny)] &= ~d.opp;
      }
    }
  }
  return walls;
}

export function openNeighbours(maze, x, y, blocked) {
  const out = [];
  const w = maze.walls[cellIndex(maze.cols, x, y)];
  for (const d of DIRS) {
    if (w & d.wall) continue;
    const nx = x + d.dx, ny = y + d.dy;
    if (!inBounds(maze.cols, maze.rows, nx, ny)) continue;
    if (blocked && blocked(nx, ny)) continue;
    out.push({ x: nx, y: ny, dx: d.dx, dy: d.dy });
  }
  return out;
}

export function bfsDistances(maze, sx, sy, blocked) {
  const dist = new Int32Array(maze.cols * maze.rows).fill(-1);
  const queue = [[sx, sy]];
  dist[cellIndex(maze.cols, sx, sy)] = 0;
  for (let head = 0; head < queue.length; head++) {
    const [x, y] = queue[head];
    const d0 = dist[cellIndex(maze.cols, x, y)];
    for (const n of openNeighbours(maze, x, y, blocked)) {
      const i = cellIndex(maze.cols, n.x, n.y);
      if (dist[i] === -1) { dist[i] = d0 + 1; queue.push([n.x, n.y]); }
    }
  }
  return dist;
}

export function bfsPath(maze, sx, sy, tx, ty, blocked) {
  if (sx === tx && sy === ty) return [{ x: sx, y: sy }];
  const prev = new Int32Array(maze.cols * maze.rows).fill(-2);
  const queue = [[sx, sy]];
  prev[cellIndex(maze.cols, sx, sy)] = -1;
  for (let head = 0; head < queue.length; head++) {
    const [x, y] = queue[head];
    if (x === tx && y === ty) break;
    for (const n of openNeighbours(maze, x, y, blocked)) {
      const i = cellIndex(maze.cols, n.x, n.y);
      if (prev[i] === -2) { prev[i] = cellIndex(maze.cols, x, y); queue.push([n.x, n.y]); }
    }
  }
  const target = cellIndex(maze.cols, tx, ty);
  if (prev[target] === -2) return null;
  const path = [];
  let cur = target;
  while (cur !== -1) {
    path.push({ x: cur % maze.cols, y: Math.floor(cur / maze.cols) });
    cur = prev[cur];
  }
  return path.reverse();
}

export function farthestCell(maze, sx, sy, blocked) {
  const dist = bfsDistances(maze, sx, sy, blocked);
  let best = { x: sx, y: sy, dist: 0 };
  for (let y = 0; y < maze.rows; y++) for (let x = 0; x < maze.cols; x++) {
    const d = dist[cellIndex(maze.cols, x, y)];
    if (d > best.dist) best = { x, y, dist: d };
  }
  return best;
}

export function deadEndCells(maze) {
  const out = [];
  for (let y = 0; y < maze.rows; y++) for (let x = 0; x < maze.cols; x++) {
    if (openNeighbours(maze, x, y, null).length === 1) out.push({ x, y });
  }
  return out;
}

export function cutHedgeWall(maze, x, y, dx, dy) {
  const d = DIRS.find((dir) => dir.dx === dx && dir.dy === dy);
  if (!d) return false;
  const nx = x + dx, ny = y + dy;
  if (!inBounds(maze.cols, maze.rows, nx, ny)) return false;
  if (!(maze.walls[cellIndex(maze.cols, x, y)] & d.wall)) return false;
  maze.walls[cellIndex(maze.cols, x, y)] &= ~d.wall;
  maze.walls[cellIndex(maze.cols, nx, ny)] &= ~d.opp;
  return true;
}
