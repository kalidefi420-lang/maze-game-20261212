// Screenshot staging: an autopilot that plays the real rules (BFS routes,
// real keys/doors/motes/tools/sentinel) to reach each staged moment.
// Every number on a screenshot is earned in the simulated run.
import { bfs, pathTo, idx, DIRS } from './maze.js';

const thornSet = (w) => new Set(w.lvl.thorns.map((t) => idx(w.lvl, t.x, t.y)));
function route(w, tx, ty, avoidExtra = null, brave = false) {
  const avoid = thornSet(w);
  if (avoidExtra) for (const i of avoidExtra) avoid.add(i);
  // Keep out of the sentinel's immediate neighbourhood while it is awake.
  if (!brave && w.sentinel && w.time >= w.sentinel.stunUntil) {
    const r = bfs(w.lvl, w.sentinel.x, w.sentinel.y, w.doorsOpenCount());
    for (let y = 0; y < w.lvl.rows; y++) for (let x = 0; x < w.lvl.cols; x++)
      if (r.dist[idx(w.lvl, x, y)] >= 0 && r.dist[idx(w.lvl, x, y)] <= 2) avoid.add(idx(w.lvl, x, y));
  }
  if (!(tx === w.lvl.exit.x && ty === w.lvl.exit.y)) avoid.add(idx(w.lvl, w.lvl.exit.x, w.lvl.exit.y));
  avoid.delete(idx(w.lvl, tx, ty));
  avoid.delete(idx(w.lvl, w.player.x, w.player.y));
  const doorsOpen = w.doorsOpenCount() + w.keysHeld;
  const r = bfs(w.lvl, w.player.x, w.player.y, doorsOpen, avoid);
  return pathTo(w.lvl, r, tx, ty);
}
function evade(w, dashOnly = false) {
  // Flare if we have one; otherwise dash to whichever open direction puts
  // the most maze between Mina and the sentinel.
  if (!dashOnly && w.tools.flare > 0 && w.useFlare()) return true;
  const p = w.player;
  let bestD = -1, bestScore = -1;
  for (let d = 0; d < 4; d++) {
    let x = p.x, y = p.y, steps = 0;
    while (steps < 3 && !(w.lvl.walls[idx(w.lvl, x, y)] & DIRS[d].bit)) {
      x += DIRS[d].dx; y += DIRS[d].dy; steps++;
      if (w.lvl.thorns.some((t) => t.x === x && t.y === y)) { steps = 0; break; }
    }
    if (!steps) continue;
    const r = bfs(w.lvl, w.sentinel.x, w.sentinel.y, w.doorsOpenCount());
    const dist = r.dist[idx(w.lvl, x, y)];
    if (dist > bestScore) { bestScore = dist; bestD = d; }
  }
  if (bestD >= 0 && w.useDash(bestD)) {
    let g = 0;
    while ((w.player.dashing || w.player.moving) && g++ < 120) w.step(1 / 60);
    return true;
  }
  return false;
}
function walk(w, cells, opts = {}) {
  if (!cells || cells.length < 2) return true;
  const target = cells[cells.length - 1];
  w.setPath(cells);
  let guard = 0;
  while ((w.player.path.length || w.player.moving) && w.mode === 'play' && guard++ < 6000) {
    if (!opts.noEvade && w.sentinel && w.time >= w.sentinel.stunUntil &&
        w.sentinel.state === 'hunt' && w.sentinelDist() <= (opts.evadeAt ?? 3)) {
      if (w.player.moving) { w.player.path = []; let g2 = 0; while (w.player.moving && g2++ < 60) w.step(1 / 60); }
      if (evade(w, opts.dashEvade)) {
        const replan = route(w, target.x, target.y, opts.avoid, opts.brave);
        if (replan && replan.length > 1) w.setPath(replan);
        continue;
      }
    }
    w.step(1 / 60);
    if (!opts.noEvade && guard % 14 === 0 && w.player.path.length && w.sentinel &&
        w.time >= w.sentinel.stunUntil && w.sentinelDist() <= 5) {
      const replan = route(w, target.x, target.y, opts.avoid, opts.brave);
      if (replan && replan.length > 1) w.setPath(replan);
    }
    if (opts.until && opts.until()) return true;
  }
  return w.mode === 'play';
}
const goto = (w, x, y, opts = {}) => {
  let cells = route(w, x, y, opts.avoid);
  if (!cells && opts.brave) cells = route(w, x, y, opts.avoid, true);
  return walk(w, cells, opts);
};
function settle(w, secs = 0.4) { const n = Math.round(secs * 60); for (let i = 0; i < n; i++) w.step(1 / 60); }

function explore(w, targetPct, opts = {}) {
  let guard = 0;
  while (w.mapPct < targetPct && w.mode === 'play' && guard++ < 700) {
    const avoid = thornSet(w);
    if (opts.avoid) for (const i of opts.avoid) avoid.add(i);
    const doorsOpen = w.doorsOpenCount() + w.keysHeld;
    const r = bfs(w.lvl, w.player.x, w.player.y, doorsOpen, avoid);
    let best = null, bestD = 1e9;
    for (let y = 0; y < w.lvl.rows; y++) for (let x = 0; x < w.lvl.cols; x++) {
      const i = idx(w.lvl, x, y);
      if (w.visited.has(i) || r.dist[i] < 0 || r.dist[i] >= bestD) continue;
      if (x === w.lvl.exit.x && y === w.lvl.exit.y) continue;
      if (opts.avoid && opts.avoid.has(i)) continue;
      best = { x, y }; bestD = r.dist[i];
    }
    if (!best) break;
    walk(w, pathTo(w.lvl, r, best.x, best.y), { flareAt: 3 });
  }
}
function collectMotes(w, opts = {}) {
  let guard = 0;
  while (guard++ < 24 && w.mode === 'play') {
    const left = w.lvl.motes.filter((m) => !m.taken && !(opts.skip && opts.skip.has(idx(w.lvl, m.x, m.y))));
    if (!left.length) break;
    left.sort((a, b) => {
      const da = (route(w, a.x, a.y) || []).length, db = (route(w, b.x, b.y) || []).length;
      return (da || 999) - (db || 999);
    });
    const before = w.motesGot;
    if (!goto(w, left[0].x, left[0].y, { flareAt: 3, avoid: opts.avoid })) break;
    if (w.motesGot === before) break;
  }
}
function openNextDoor(w, opts = {}) {
  const door = w.lvl.doors.find((d) => !d.open);
  if (!door) return true;
  const key = w.lvl.keys.find((k) => !k.taken);
  if (w.keysHeld === 0 && key) goto(w, key.x, key.y, { avoid: opts.avoid, brave: opts.brave });
  const dir = DIRS[door.d];
  // Stand on the near side, then step through (the step itself opens it).
  const sides = [{ x: door.x, y: door.y }, { x: door.x + dir.dx, y: door.y + dir.dy }];
  const near = route(w, sides[0].x, sides[0].y, opts.avoid) ? sides[0] : sides[1];
  goto(w, near.x, near.y, { avoid: opts.avoid, brave: opts.brave });
  const far = near === sides[0] ? sides[1] : sides[0];
  return goto(w, far.x, far.y, { avoid: opts.avoid, brave: opts.brave });
}
function playGarden(w, opts = {}) {
  let doorGuard = 0;
  while (w.lvl.doors.some((d) => !d.open) && w.mode === 'play' && doorGuard++ < 10)
    openNextDoor(w, { ...opts, brave: doorGuard > 4 });
  if (opts.collect !== false) collectMotes(w, opts);
  if (w.lvl.relic && !w.lvl.relic.taken && opts.relic !== false)
    goto(w, w.lvl.relic.x, w.lvl.relic.y, { flareAt: 3, avoid: opts.avoid });
  if (w.lvl.shrine && !w.shrineUsed && opts.shrine !== false)
    goto(w, w.lvl.shrine.x, w.lvl.shrine.y, { flareAt: 3, avoid: opts.avoid });
  if (opts.explore) explore(w, opts.explore, opts);
  if (opts.exit !== false) {
    let tries = 0;
    while (w.mode === 'play' && tries++ < 14) {
      goto(w, w.lvl.exit.x, w.lvl.exit.y, { brave: tries > 5 });
      if (w.mode !== 'play') break;
      if (w.sentinel && w.sentinelDist() <= 4) evade(w); else settle(w, 0.8);
    }
  }
  settle(w, 0.25);
}
function advanceGardens(w, uptoIdx, opts = {}) {
  let guard = 0;
  while (w.gardenIdx < uptoIdx && w.mode !== 'over' && w.mode !== 'win' && guard++ < 40) {
    if (w.mode === 'clear') { w.nextGarden(); continue; }
    playGarden(w, { explore: 60, ...opts });
    if (w.mode === 'clear') w.nextGarden();
  }
}
function resetChain(w) {
  // Walk a small back-and-forth until the chain window lapses (real moves).
  let guard = 0;
  while (w.chain.n > 0 && guard++ < 40 && w.mode === 'play') {
    const p = w.player;
    const d = DIRS.findIndex((dd, di) => {
      const nx = p.x + dd.dx, ny = p.y + dd.dy;
      return !(w.lvl.walls[idx(w.lvl, p.x, p.y)] & dd.bit) &&
        !w.lvl.motes.some((m) => !m.taken && m.x === nx && m.y === ny) &&
        !w.lvl.thorns.some((t) => t.x === nx && t.y === ny);
    });
    if (d < 0) break;
    const nx = p.x + DIRS[d].dx, ny = p.y + DIRS[d].dy;
    goto(w, nx, ny); goto(w, p.x, p.y);
  }
}

export function stageShot(world, shot) {
  world.startRun();
  if (shot === 'play') {
    playGarden(world, { explore: 62 });
    world.nextGarden(); // Garden 2, teal biome
    explore(world, 46);
    const key = world.lvl.keys.find((k) => !k.taken);
    if (key) goto(world, key.x, key.y);
    world.useCompass();
    // Dash in whichever direction has room; freeze mid-dash for the trail.
    for (let attempt = 0; attempt < 4 && world.dashStam >= 100; attempt++) {
      let dashed = false;
      for (let d = 0; d < 4; d++) {
      const p = world.player;
      let room = 0, x = p.x, y = p.y;
      while (room < 3 && !(world.lvl.walls[idx(world.lvl, x, y)] & DIRS[d].bit)) { x += DIRS[d].dx; y += DIRS[d].dy; room++; }
        if (room >= 2) { dashed = world.useDash(d); break; }
      }
      if (dashed) break;
      const pth = route(world, world.objective.x, world.objective.y);
      if (pth) walk(world, pth.slice(0, 7));
    }
    settle(world, 0.16);
    return;
  }
  if (shot === 'cover') {
    advanceGardens(world, 6); // Gardens 1-6 cleared for real; now Thorn Court 7/9
    // Reserve the 4 motes closest to the exit for the final chain.
    const fromExit = bfs(world.lvl, world.lvl.exit.x, world.lvl.exit.y).dist;
    const reserve = [...world.lvl.motes]
      .filter((m) => { const d = fromExit[idx(world.lvl, m.x, m.y)]; return d >= 5 && d <= 18; })
      .sort((a, b) => fromExit[idx(world.lvl, a.x, a.y)] - fromExit[idx(world.lvl, b.x, b.y)])
      .slice(0, 4);
    while (reserve.length < 4) {
      const extra = [...world.lvl.motes].filter((m) => !reserve.includes(m))
        .sort((a, b) => fromExit[idx(world.lvl, a.x, a.y)] - fromExit[idx(world.lvl, b.x, b.y)])[0];
      if (!extra) break;
      reserve.push(extra);
    }
    const avoid = new Set(reserve.map((m) => idx(world.lvl, m.x, m.y)));
    openNextDoor(world, { avoid });                    // door 1
    openNextDoor(world, { avoid });                    // door 2 (explore needs the far side)
    collectMotes(world, { skip: avoid, avoid });
    if (world.lvl.relic) goto(world, world.lvl.relic.x, world.lvl.relic.y, { flareAt: 3, avoid });
    if (world.lvl.shrine) goto(world, world.lvl.shrine.x, world.lvl.shrine.y, { flareAt: 3, avoid });
    world.useChalk();
    explore(world, 78, { avoid });
    world.useChalk();
    // Shear one visible wall gap near the player.
    for (let d = 0; d < 4; d++) if (world.useShears(d)) break;
    explore(world, 81, { avoid });
    resetChain(world);
    world.popups = [];
    // Final chain: collect the reserved motes nearest-first.
    const freezeReady = () => world.chain.n >= 4 && world.exitSteps() >= 6 && world.exitSteps() <= 10 &&
      world.sentinelDist() >= 2 && world.sentinelDist() <= 5 &&
      world.banner && world.time < world.banner.until;
    const ordered = [...reserve].filter((m) => !m.taken);
    let guard = 0;
    while (ordered.length && guard++ < 6 && !freezeReady()) {
      ordered.sort((a, b) => ((route(world, a.x, a.y, null, true) || []).length || 999) - ((route(world, b.x, b.y, null, true) || []).length || 999));
      const m = ordered.shift();
      if (!ordered.length) world.popups = [];
      goto(world, m.x, m.y, { noEvade: true, brave: true, until: freezeReady });
    }
    if (!freezeReady()) {
      const path = route(world, world.lvl.exit.x, world.lvl.exit.y, null, true) || [];
      const stopAt = Math.max(0, path.length - 1 - 9);
      walk(world, path.slice(0, stopAt + 1), { dashEvade: true, brave: true, evadeAt: 1,
        until: () => freezeReady() || (world.exitSteps() <= 9 && world.sentinelDist() >= 2) });
    }
    // Dash away from the gate (i-frames through the tailgating sentinel) so
    // Mina and the sentinel separate by a few cells and the gold route
    // thread to the EXIT stretches across the frame.
    if (world.exitSteps() < 6 && world.mode === 'play') {
      const fromExit = bfs(world.lvl, world.lvl.exit.x, world.lvl.exit.y).dist;
      let bestDir = -1, bestScore = -1;
      for (let d = 0; d < 4; d++) {
        let x = world.player.x, y = world.player.y, steps = 0;
        while (steps < 3 && !(world.lvl.walls[idx(world.lvl, x, y)] & DIRS[d].bit)) {
          const nx = x + DIRS[d].dx, ny = y + DIRS[d].dy;
          if (nx === world.lvl.exit.x && ny === world.lvl.exit.y) break;
          if (world.lvl.thorns.some((t) => t.x === nx && t.y === ny)) break;
          x = nx; y = ny; steps++;
        }
        if (!steps) continue;
        const es = fromExit[idx(world.lvl, x, y)];
        if (es < 5 || es > 11) continue;
        const score = es + Math.min(6, world.sentinelDist());
        if (score > bestScore) { bestScore = score; bestDir = d; }
      }
      if (bestDir >= 0 && world.useDash(bestDir)) settle(world, 0.42);
    }
    world.useCompass();
    // Nudge time so popups/banner read fresh, sentinel eased into place.
    if (world.sentinel) { world.sentinel.px = world.sentinel.x; world.sentinel.py = world.sentinel.y; }
    world.popups = world.popups.filter((p) => p.big);
    return;
  }
  if (shot === 'deep') {
    advanceGardens(world, 7); // Gloam Reach 8/9
    openNextDoor(world);
    const key2 = world.lvl.keys.find((k) => !k.taken);
    if (key2 && world.keysHeld === 0) goto(world, key2.x, key2.y, { flareAt: 3 });
    collectMotes(world);
    explore(world, 63);
    openNextDoor(world); // second door open, banner up
    // Walk toward the sentinel until close, then flare-stun it in frame.
    let guard = 0;
    while (world.sentinel && world.sentinelDist() > 4 && guard++ < 30 && world.mode === 'play') {
      goto(world, world.sentinel.x, world.sentinel.y, { brave: true, noEvade: true, until: () => world.sentinelDist() <= 4 });
      if (world.sentinelDist() <= 4) break;
      settle(world, 0.3);
    }
    world.useFlare();
    // Step clear of the stunned sentinel so both actors and the gate read.
    const exitPath = route(world, world.lvl.exit.x, world.lvl.exit.y, null, true);
    if (exitPath && exitPath.length > 5) walk(world, exitPath.slice(0, 5), { noEvade: true, brave: true });
    world.useCompass();
    settle(world, 0.35);
    if (world.sentinel) { world.sentinel.px = world.sentinel.x; world.sentinel.py = world.sentinel.y; }
    return;
  }
  if (shot === 'end') {
    advanceGardens(world, 8);
    playGarden(world, { explore: 90 }); // Dawn Gate, charted deep, then exit -> win
    settle(world, 0.3);
    return;
  }
}
