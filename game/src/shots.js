// Screenshot staging by autopilot. Nothing here teleports or edits state:
// the pilot plans with Dijkstra (thorns and the warden cost extra), then
// walks Wren through the same step() and useTool() a player uses, ticking
// the clock as it goes. Each shot is a real moment of a real run.
import { DIRS, edgeKey, cellKey, bfsDistances, makePassable } from './maze.js';
import {
  startRun, step, tick, useTool, continueGarden, mapPct, checklist,
} from './world.js';

function dijkstra(state, opts = {}) {
  const m = state.maze;
  const wardenDist = state.warden
    ? bfsDistances(m, state.warden, makePassable(m, { doors: 'all', sheared: state.sheared }))
    : null;
  const doorEdges = new Set(m.doors.filter((d) => !d.open).map((d) => edgeKey(d.a.x, d.a.y, d.b.x, d.b.y)));
  const dist = new Map([[cellKey(state.player.x, state.player.y), 0]]);
  const prev = new Map();
  const open = [{ x: state.player.x, y: state.player.y, d: 0 }];
  const heapPush = (item) => {
    open.push(item);
    let i = open.length - 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (open[parent].d <= open[i].d) break;
      [open[parent], open[i]] = [open[i], open[parent]];
      i = parent;
    }
  };
  const heapPop = () => {
    const top = open[0];
    const last = open.pop();
    if (open.length) {
      open[0] = last;
      let i = 0;
      for (;;) {
        const l = i * 2 + 1, r = l + 1;
        let smallest = i;
        if (l < open.length && open[l].d < open[smallest].d) smallest = l;
        if (r < open.length && open[r].d < open[smallest].d) smallest = r;
        if (smallest === i) break;
        [open[smallest], open[i]] = [open[i], open[smallest]];
        i = smallest;
      }
    }
    return top;
  };
  while (open.length) {
    const cur = heapPop();
    if (cur.d > (dist.get(cellKey(cur.x, cur.y)) ?? Infinity)) continue;
    for (const dir of DIRS) {
      const n = { x: cur.x + dir.x, y: cur.y + dir.y };
      if (n.x < 0 || n.y < 0 || n.x >= m.w || n.y >= m.h) continue;
      const ek = edgeKey(cur.x, cur.y, n.x, n.y);
      if (m.walls.has(ek) && !state.sheared.has(ek)) continue;
      if (doorEdges.has(ek) && !opts.allowDoors) continue;
      if (opts.avoid && opts.avoid.has(cellKey(n.x, n.y))) continue;
      if (m.thorns.has(cellKey(n.x, n.y)) && !opts.allowThorn) continue;
      let cost = 1;
      if (n.x === m.exit.x && n.y === m.exit.y && !opts.toExit) cost += 120;
      if (wardenDist && !opts.brave && state.warden.stunT <= 0) {
        const wd = wardenDist.get(cellKey(n.x, n.y)) ?? 99;
        if (wd <= 1) cost += 220;
        else if (wd === 2) cost += 70;
        else if (wd === 3) cost += 20;
        else if (wd === 4) cost += 6;
      }
      const nd = cur.d + cost;
      if (nd < (dist.get(cellKey(n.x, n.y)) ?? Infinity)) {
        dist.set(cellKey(n.x, n.y), nd);
        prev.set(cellKey(n.x, n.y), cur);
        heapPush({ ...n, d: nd });
      }
    }
  }
  return { dist, prev };
}

function pathTo(prev, from, target) {
  if (from.x === target.x && from.y === target.y) return [{ ...from }];
  if (!prev.has(cellKey(target.x, target.y))) return null;
  const path = [{ x: target.x, y: target.y }];
  let cur = prev.get(cellKey(target.x, target.y));
  while (cur && !(cur.x === from.x && cur.y === from.y)) {
    path.unshift({ x: cur.x, y: cur.y });
    cur = prev.get(cellKey(cur.x, cur.y));
  }
  if (!cur) return null;
  path.unshift({ ...from });
  return path;
}

function walkPath(state, path, opts = {}) {
  if (!path) return false;
  for (let i = 1; i < path.length; i++) {
    if (state.mode !== 'play') return false;
    if (state.warden && !opts.noFlare && state.tools.flare > 0
      && state.warden.stunT <= 0 && wardenDist(state) <= 2) {
      useTool(state, 'flare');
    }
    const dir = { x: path[i].x - state.player.x, y: path[i].y - state.player.y };
    if (Math.abs(dir.x) + Math.abs(dir.y) !== 1) return false;
    if (!step(state, dir)) return false;
    tick(state, 0.13);
  }
  return true;
}

export function wardenDist(state) {
  if (!state.warden) return 99;
  const dist = bfsDistances(state.maze, state.warden,
    makePassable(state.maze, { doors: 'all', sheared: state.sheared }));
  return dist.get(cellKey(state.player.x, state.player.y)) ?? 99;
}

function fleeStep(state, cell) {
  let bestDir = null, bestScore = -Infinity, bestWd = 0;
  const wardenMap = bfsDistances(state.maze, state.warden,
    makePassable(state.maze, { doors: 'all', sheared: state.sheared }));
  for (const dir of DIRS) {
    const n = { x: state.player.x + dir.x, y: state.player.y + dir.y };
    const ek = edgeKey(state.player.x, state.player.y, n.x, n.y);
    if (state.maze.walls.has(ek) && !state.sheared.has(ek)) continue;
    if (state.maze.thorns.has(cellKey(n.x, n.y))) continue;
    if (state.maze.doors.some((d) => !d.open && edgeKey(d.a.x, d.a.y, d.b.x, d.b.y) === ek)) continue;
    const wd = wardenMap.get(cellKey(n.x, n.y)) ?? 0;
    const score = wd * 10 - (Math.abs(n.x - cell.x) + Math.abs(n.y - cell.y));
    if (score > bestScore) { bestScore = score; bestDir = dir; bestWd = wd; }
  }
  return { dir: bestDir, wd: bestWd };
}

function goTo(state, cell, opts = {}) {
  let guard = 0;
  while (guard++ < 700 && state.mode === 'play') {
    if (state.player.x === cell.x && state.player.y === cell.y) return true;
    if (state.warden && !opts.noFlare && state.warden.stunT <= 0 && wardenDist(state) <= 2) {
      const flee = fleeStep(state, cell);
      if (flee.dir && flee.wd >= 4) {
        step(state, flee.dir); tick(state, 0.13); continue;
      }
      if (state.tools.flare > 0 && wardenDist(state) <= 2) {
        useTool(state, 'flare');
      } else if (flee.dir && flee.wd >= 2) {
        step(state, flee.dir); tick(state, 0.13); continue;
      } else if (state.tools.shears > 0) {
        // Cornered: cut through the hedge away from the warden.
        let cut = false;
        for (const dir of DIRS) {
          const n = { x: state.player.x + dir.x, y: state.player.y + dir.y };
          const ek = edgeKey(state.player.x, state.player.y, n.x, n.y);
          if (!state.maze.walls.has(ek) || state.sheared.has(ek)) continue;
          state.player.facing = dir;
          if (useTool(state, 'shears')) { cut = true; break; }
        }
        if (!cut && flee.dir) { step(state, flee.dir); tick(state, 0.13); continue; }
      } else if (flee.dir) {
        step(state, flee.dir); tick(state, 0.13); continue;
      }
    }
    let { prev } = dijkstra(state, opts);
    let path = pathTo(prev, state.player, cell);
    if (!path) {
      ({ prev } = dijkstra(state, { ...opts, allowThorn: true }));
      path = pathTo(prev, state.player, cell);
    }
    if (!path || path.length < 2) return false;
    const dir = { x: path[1].x - state.player.x, y: path[1].y - state.player.y };
    if (!step(state, dir)) return false;
    tick(state, 0.13);
  }
  return state.player.x === cell.x && state.player.y === cell.y;
}

function explore(state, pct, opts = {}) {
  let guard = 0;
  const chalkAt = (opts.chalkAt || []).slice();
  while (mapPct(state) < pct && guard++ < 260 && state.mode === 'play') {
    if (opts.dangerStop && state.hearts <= 1 && mapPct(state) >= 76) break;
    if (opts.moveCap && state.gardenMoves > opts.moveCap) break;
    const { dist, prev } = dijkstra(state, opts);
    const wardenMap = state.warden && state.warden.stunT <= 0
      ? bfsDistances(state.maze, state.warden, makePassable(state.maze, { doors: 'all', sheared: state.sheared }))
      : null;
    let best = null, bestCost = Infinity;
    for (let y = 0; y < state.maze.h; y++) for (let x = 0; x < state.maze.w; x++) {
      const ck = cellKey(x, y);
      if (state.visited.has(ck) || !dist.has(ck)) continue;
      if (x === state.maze.exit.x && y === state.maze.exit.y) continue;
      if (state.maze.thorns.has(ck)) continue;
      if (opts.avoid && opts.avoid.has(ck)) continue;
      let cost = dist.get(ck);
      if (wardenMap) {
        const wd = wardenMap.get(ck) ?? 99;
        if (wd < 7) cost += (7 - wd) * 9;
      }
      if (cost < bestCost) { bestCost = cost; best = { x, y }; }
    }
    if (!best) break;
    if (!goTo(state, best, opts)) break;
    if (chalkAt.length && mapPct(state) >= chalkAt[0]) {
      chalkAt.shift();
      useTool(state, 'chalk');
    }
  }
}

function collectFireflies(state, opts = {}) {
  let guard = 0;
  while (guard++ < 12 && state.mode === 'play') {
    const left = state.maze.fireflies.filter((f) => !f.taken && !(opts.reserve && opts.reserve.has(cellKey(f.x, f.y))));
    if (!left.length) break;
    const { dist } = dijkstra(state, opts);
    left.sort((a, b) => (dist.get(cellKey(a.x, a.y)) ?? 999) - (dist.get(cellKey(b.x, b.y)) ?? 999));
    if (!goTo(state, left[0], opts)) break;
  }
}

function beyondDoor(state, door) {
  const route = state.maze.route;
  const ek = edgeKey(door.a.x, door.a.y, door.b.x, door.b.y);
  for (let i = 0; i + 1 < route.length; i++) {
    if (edgeKey(route[i].x, route[i].y, route[i + 1].x, route[i + 1].y) === ek) return route[i + 1];
  }
  return door.b;
}

// Play one garden through to its gate: keys in order, doors open, shrine,
// fireflies, charting, then out. Leaves state in 'clear' or 'win'.
function clearGardenAuto(state, { explorePct = 45, dangerStop = false, moveCap = 0 } = {}) {
  for (const key of state.maze.keys) {
    if (!key.taken) goTo(state, key, { allowDoors: true });
  }
  for (const door of state.maze.doors) {
    if (!door.open) goTo(state, beyondDoor(state, door), { allowDoors: true });
  }
  if (state.maze.shrine && !state.maze.shrine.used) goTo(state, state.maze.shrine);
  collectFireflies(state);
  explore(state, explorePct, { dangerStop, moveCap });
  goTo(state, state.maze.exit, { allowDoors: true, toExit: true });
}

function clearThrough(state, lastGarden, explorePct = 45) {
  let guard = 0;
  while (state.garden < lastGarden && state.mode === 'play' && guard++ < 8) {
    clearGardenAuto(state, { explorePct });
    if (state.mode === 'clear') continueGarden(state);
    else break;
  }
}

// Pace until the warden is hunting at a readable distance: close enough
// for the banner and the red eyes, far enough not to be caught on camera.
function lureWarden(state, want = 3, maxSteps = 70, avoid = null) {
  let guard = 0;
  while (guard++ < maxSteps && state.mode === 'play') {
    const d = wardenDist(state);
    if (d <= want + 1 && d >= 2) break;
    if (d < 2) {
      // Step away: neighbour that maximises warden distance.
      let bestDir = null, bestD = -1;
      for (const dir of DIRS) {
        const n = { x: state.player.x + dir.x, y: state.player.y + dir.y };
        const dist = bfsDistances(state.maze, state.warden,
          makePassable(state.maze, { doors: 'all', sheared: state.sheared }));
        const nd = dist.get(cellKey(n.x, n.y)) ?? -1;
        const ek = edgeKey(state.player.x, state.player.y, n.x, n.y);
        if (state.maze.walls.has(ek) && !state.sheared.has(ek)) continue;
        if (nd > bestD) { bestD = nd; bestDir = dir; }
      }
      if (!bestDir || !step(state, bestDir)) break;
      tick(state, 0.13);
    } else {
      const { prev } = dijkstra(state, { brave: true, noFlare: true, allowDoors: true, avoid });
      const path = pathTo(prev, state.player, state.warden);
      if (!path || path.length < 2) break;
      const dir = { x: path[1].x - state.player.x, y: path[1].y - state.player.y };
      const ek = edgeKey(state.player.x, state.player.y, path[1].x, path[1].y);
      if (state.maze.doors.some((d) => !d.open && edgeKey(d.a.x, d.a.y, d.b.x, d.b.y) === ek)) break;
      if (!step(state, dir)) break;
      tick(state, 0.13);
    }
  }
}

function shearNearCentre(state, avoid = null) {
  const m = state.maze;
  const cx = m.w / 2, cy = m.h / 2;
  const cells = [];
  for (let y = 1; y < m.h - 1; y++) for (let x = 1; x < m.w - 1; x++) {
    for (const dir of DIRS) {
      const ek = edgeKey(x, y, x + dir.x, y + dir.y);
      if (m.walls.has(ek) && !state.sheared.has(ek)) {
        cells.push({ x, y, dir, score: Math.abs(x - cx) + Math.abs(y - cy) });
        break;
      }
    }
  }
  cells.sort((a, b) => a.score - b.score);
  for (const c of cells.slice(0, 8)) {
    if (avoid && avoid.has(cellKey(c.x, c.y))) continue;
    if (goTo(state, c, { noFlare: true, avoid })) {
      state.player.facing = c.dir;
      if (useTool(state, 'shears')) return true;
    }
  }
  return false;
}

function shotInfo(state, name) {
  return {
    shot: name, mode: state.mode, garden: state.garden + 1, score: state.score,
    map: mapPct(state), moves: state.gardenMoves, par: state.maze.parMoves,
    time: Math.round(state.gardenTime), parTime: state.maze.parTime,
    totalMoves: state.totalMoves, totalTime: Math.round(state.totalTime),
    hearts: state.hearts, fireflies: state.firefliesTotal, chain: state.chain.n,
    keysHeld: state.keysHeld, tools: { ...state.tools },
    chalk: state.chalk.size, sheared: state.sheared.size,
    wardenMode: state.warden ? state.warden.mode : 'none',
    wardenDist: wardenDist(state),
    player: { x: state.player.x, y: state.player.y },
    checklist: checklist(state).map((c) => `${c.done ? '✓' : '○'} ${c.label}`),
    grade: state.grade, lastEvent: state.lastEvent,
    popups: state.fx.popups.map((p) => p.text),
  };
}

export function stageShot(state, name) {
  startRun(state);
  if (name === 'play') {
    // Garden 2, rose biome: chalk down, key in hand, compass thread lit,
    // and the amber door swinging open on camera.
    clearThrough(state, 1, 48);
    explore(state, 38, { chalkAt: [16, 30] });
    const key = state.maze.keys[0];
    if (!key.taken) goTo(state, key);
    useTool(state, 'compass');
    goTo(state, beyondDoor(state, state.maze.doors[0]), { allowDoors: true });
    tick(state, 0.2);
  } else if (name === 'deep') {
    // Garden 5, violet and dense: second key held, charting deep, then a
    // flare in the warden's face.
    clearThrough(state, 4, 45);
    goTo(state, state.maze.keys[0], { allowDoors: true });
    goTo(state, beyondDoor(state, state.maze.doors[0]), { allowDoors: true });
    if (!state.maze.keys[1].taken) goTo(state, state.maze.keys[1]);
    if (state.maze.shrine && !state.maze.shrine.used) goTo(state, state.maze.shrine);
    explore(state, 58, { chalkAt: [30, 46] });
    collectFireflies(state);
    lureWarden(state, 3);
    useTool(state, 'flare');
    tick(state, 0.28);
  } else if (name === 'end') {
    // The whole campaign, charting the Dawn Gate deeply before the exit.
    clearThrough(state, 5, 48);
    clearGardenAuto(state, { explorePct: 86, dangerStop: true, moveCap: 1050 });
    tick(state, 1.15);
  } else {
    // Cover: Garden 3 mid-run event. Two fireflies are reserved near the
    // centre so the chain popup fires last, with the warden hunting.
    clearThrough(state, 2, 50);
    const m = state.maze;
    const cx = m.w / 2, cy = m.h / 2;
    const preDoor = bfsDistances(m, m.start, makePassable(m, { doors: 'none' }));
    let pair = null, pairScore = Infinity;
    for (const a of m.fireflies) for (const b of m.fireflies) {
      if (a === b) continue;
      if (!preDoor.has(cellKey(a.x, a.y)) || !preDoor.has(cellKey(b.x, b.y))) continue;
      const distMap = bfsDistances(m, a, makePassable(m, {
        doors: 'none', extra: (c) => !m.thorns.has(cellKey(c.x, c.y)),
      }));
      const d = distMap.get(cellKey(b.x, b.y)) ?? 999;
      if (d > 12) continue;
      const score = Math.abs(b.x - cx) + Math.abs(b.y - cy) + d * 0.4;
      if (score < pairScore) { pairScore = score; pair = [a, b]; }
    }
    const reserve = new Set(pair ? pair.map((f) => cellKey(f.x, f.y)) : []);
    if (!m.keys[0].taken) goTo(state, m.keys[0], { avoid: reserve });
    if (m.shrine && !m.shrine.used) goTo(state, m.shrine, { avoid: reserve });
    explore(state, 70, { avoid: reserve, chalkAt: [26, 48, 64] });
    shearNearCentre(state, reserve);
    if (state.chalk.size < 2) useTool(state, 'chalk');
    if (pair) {
      // Lure the warden in first, then collect both reserved fireflies
      // back to back so the chain popup is the frozen event.
      goTo(state, pair[0], { noFlare: true, brave: true });
      goTo(state, pair[1], { noFlare: true, brave: true });
      lureWarden(state, 3, 16);
    }
    useTool(state, 'compass');
    tick(state, 0.2);
  }
  return shotInfo(state, name);
}
