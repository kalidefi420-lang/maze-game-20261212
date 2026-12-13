// The rules of the six gardens. Everything a player can do lives here as a
// plain action on plain state: step, use a tool, wait. Rendering reads this
// state and never writes it; the screenshot autopilot plays through these
// same actions, so a staged shot is a real moment of a real run.
import { GARDENS, CHAIN_WINDOW, CHAIN_MAX } from './config.js';
import { generateGarden, makePassable, bfsPath, bfsDistances, edgeKey, cellKey, DIRS } from './maze.js';
import { makeFx, burst, confetti, popup, ring, shake, flash, updateFx } from './particles.js';
import { makeAudio, sfx, toggleMute } from './audio.js';

export function createGame(seed) {
  const state = {
    seed, mode: 'title', garden: 0, cfg: GARDENS[0], maze: null,
    player: { x: 0, y: 0, px: 0, py: 0, fromX: 0, fromY: 0, anim: 1, facing: { x: 1, y: 0 }, squash: 0 },
    warden: null,
    hearts: 3, score: 0, firefliesTotal: 0,
    totalMoves: 0, totalTime: 0, gardenMoves: 0, gardenTime: 0,
    keysHeld: 0, keysGot: 0, tools: { ...GARDENS[0].tools },
    chain: { n: 0, lastMove: -999 },
    visited: new Set(), seen: new Set(), chalk: new Set(), sheared: new Set(),
    compass: { t: 0, path: null, label: '', steps: 0 },
    queue: [], autoPath: [], hoverPath: null, buttons: [],
    banner: '', bannerKind: 'info', message: '', messageT: 0,
    invuln: 0, time: 0, clearInfo: null, grade: '', overReason: '',
    fx: makeFx(), audio: makeAudio(), shotMode: false, lastEvent: 'title', log: [],
  };
  loadGarden(state, 0);
  return state;
}

export function loadGarden(state, index) {
  state.garden = index;
  state.cfg = GARDENS[index];
  state.maze = generateGarden(state.seed, index, state.cfg);
  const m = state.maze;
  state.player = {
    x: m.start.x, y: m.start.y, px: m.start.x, py: m.start.y,
    fromX: m.start.x, fromY: m.start.y, anim: 1, facing: { x: 1, y: 0 }, squash: 0,
  };
  state.warden = state.cfg.warden ? {
    x: m.wardenSpawn.x, y: m.wardenSpawn.y, px: m.wardenSpawn.x, py: m.wardenSpawn.y,
    mode: 'patrol', wp: 0, stunT: 0, stepCount: 0, dist: 99,
  } : null;
  state.gardenMoves = 0;
  state.gardenTime = 0;
  state.keysHeld = 0;
  state.keysGot = 0;
  state.tools = { ...state.cfg.tools };
  state.chain = { n: 0, lastMove: -999 };
  state.visited = new Set([cellKey(m.start.x, m.start.y)]);
  state.seen = new Set(state.visited);
  markSeen(state, m.start.x, m.start.y);
  state.chalk = new Set();
  state.sheared = new Set();
  state.compass = { t: 0, path: null, label: '', steps: 0 };
  state.queue = [];
  state.autoPath = [];
  state.hoverPath = null;
  state.invuln = 0;
  state.message = '';
  updateBanner(state);
}

export function startRun(state) {
  state.hearts = 3;
  state.score = 0;
  state.firefliesTotal = 0;
  state.totalMoves = 0;
  state.totalTime = 0;
  state.clearInfo = null;
  state.grade = '';
  loadGarden(state, 0);
  state.mode = 'play';
  updateBanner(state);
  state.lastEvent = 'start';
  say(state, 'Garden 1 — find the brass key');
}

export function restartRun(state) { startRun(state); }

function markSeen(state, x, y) {
  state.seen.add(cellKey(x, y));
  for (const d of DIRS) {
    const nx = x + d.x, ny = y + d.y;
    if (nx >= 0 && ny >= 0 && nx < state.maze.w && ny < state.maze.h) state.seen.add(cellKey(nx, ny));
  }
}

export function mapPct(state) {
  return Math.round((state.visited.size / (state.maze.w * state.maze.h)) * 100);
}

export function say(state, text) { state.message = text; state.messageT = 3.2; }

function event(state, name) {
  state.lastEvent = name;
  state.log.push(`${state.garden + 1}:${name}:h${state.hearts}:m${state.gardenMoves}`);
  if (state.log.length > 400) state.log.shift();
}

// Passability for Wren right now: hedges block unless sheared, closed
// doors block (stepping into one with a key is handled in step()).
export function playerPassable(state, { throughDoors = false } = {}) {
  const openDoors = new Set(state.maze.doors.map((d, i) => (d.open ? i : -1)).filter((i) => i >= 0));
  return makePassable(state.maze, {
    doors: throughDoors ? 'all' : openDoors,
    sheared: state.sheared,
  });
}

export function objective(state) {
  const m = state.maze;
  const keyLeft = m.keys.find((k) => !k.taken);
  if (keyLeft && state.keysHeld === 0) return { kind: 'key', cell: keyLeft, label: 'KEY' };
  return { kind: 'exit', cell: m.exit, label: 'EXIT' };
}

export function exitSteps(state) {
  const path = bfsPath(state.maze, state.player, state.maze.exit, playerPassable(state, { throughDoors: true }));
  return path ? path.length - 1 : 0;
}

export function updateBanner(state) {
  if (state.mode === 'win') { state.banner = 'THE GOLDEN GATE OPENS — DAWN'; state.bannerKind = 'good'; return; }
  if (state.mode === 'clear') { state.banner = `${state.cfg.name} clear — onward`; state.bannerKind = 'good'; return; }
  if (state.mode === 'over') { state.banner = 'THE LANTERN FADES'; state.bannerKind = 'danger'; return; }
  if (state.warden && state.warden.mode === 'hunt') {
    state.banner = 'WARDEN HUNTING — FLARE (Q) OR RUN';
    state.bannerKind = 'danger';
    return;
  }
  if (state.warden && state.warden.mode === 'stunned') {
    state.banner = 'WARDEN STUNNED — GO, GO, GO';
    state.bannerKind = 'good';
    return;
  }
  const obj = objective(state);
  const steps = exitSteps(state);
  state.banner = obj.kind === 'key'
    ? `Find the brass key — the gate is ${steps} steps beyond the door`
    : `Reach the Golden Gate — EXIT · ${steps} STEPS`;
  state.bannerKind = 'info';
}

function addScore(state, points, x, y, label, big = false) {
  state.score += points;
  popup(state.fx, x, y - 0.4, label || `+${points}`, big ? '#ffd75e' : '#ffe9a8', big);
}

// One grid step. Returns true when Wren actually moved.
export function step(state, dir) {
  if (state.mode !== 'play') return false;
  const m = state.maze;
  const p = state.player;
  p.facing = { x: dir.x, y: dir.y };
  const nx = p.x + dir.x, ny = p.y + dir.y;
  if (nx < 0 || ny < 0 || nx >= m.w || ny >= m.h) { bump(state); return false; }
  const ek = edgeKey(p.x, p.y, nx, ny);
  if (m.walls.has(ek) && !state.sheared.has(ek)) { bump(state); return false; }
  const door = m.doors.find((d) => edgeKey(d.a.x, d.a.y, d.b.x, d.b.y) === ek);
  if (door && !door.open) {
    if (state.keysHeld <= 0) {
      event(state, 'locked');
      say(state, 'Locked — a brass key opens this door');
      popup(state.fx, nx, ny - 0.4, 'LOCKED', '#ffb3c2');
      shake(state.fx, 0.18);
      sfx(state.audio, 'locked');
      return false;
    }
    door.open = true;
    state.keysHeld--;
    addScore(state, 100, nx, ny, 'OPEN +100', true);
    burst(state.fx, (p.x + nx) / 2, (p.y + ny) / 2, ['#ffd75e', '#ffb03a', '#ffffff'], 16, 1.8);
    ring(state.fx, nx, ny, '#ffd75e', 1.6);
    event(state, 'door-open');
    sfx(state.audio, 'door');
  }
  p.fromX = p.x; p.fromY = p.y;
  p.x = nx; p.y = ny; p.anim = 0; p.squash = 1;
  state.gardenMoves++;
  state.totalMoves++;
  state.visited.add(cellKey(nx, ny));
  markSeen(state, nx, ny);
  if (state.chain.n > 0 && state.gardenMoves - state.chain.lastMove > CHAIN_WINDOW) state.chain.n = 0;
  sfx(state.audio, 'step');
  enterCell(state, nx, ny);
  if (state.mode === 'play') wardenTurn(state);
  updateBanner(state);
  return true;
}

function bump(state) {
  state.player.squash = -1;
  shake(state.fx, 0.12);
  event(state, 'bump');
  sfx(state.audio, 'bump');
}

function enterCell(state, x, y) {
  const m = state.maze;
  const key = m.keys.find((k) => !k.taken && k.x === x && k.y === y);
  if (key) {
    key.taken = true;
    state.keysHeld++;
    state.keysGot++;
    addScore(state, 150, x, y, 'KEY +150', true);
    burst(state.fx, x, y, ['#ffd75e', '#fff3c4', '#ffb03a'], 18, 2);
    ring(state.fx, x, y, '#ffd75e', 1.8);
    say(state, 'Brass key in hand — find the amber door');
    event(state, 'key');
    sfx(state.audio, 'key');
  }
  const ff = m.fireflies.find((f) => !f.taken && f.x === x && f.y === y);
  if (ff) {
    ff.taken = true;
    state.firefliesTotal++;
    state.chain.n = state.chain.n > 0 && state.gardenMoves - state.chain.lastMove <= CHAIN_WINDOW
      ? Math.min(CHAIN_MAX, state.chain.n + 1) : 1;
    state.chain.lastMove = state.gardenMoves;
    const points = 100 * state.chain.n;
    addScore(state, points, x, y, state.chain.n > 1 ? `+${points} x${state.chain.n} CHAIN` : `+${points}`, state.chain.n >= 2);
    burst(state.fx, x, y, ['#ffe97a', '#ffb03a', '#ffffff'], 10 + state.chain.n * 3, 1.7);
    say(state, state.chain.n > 1 ? `Firefly chain x${state.chain.n} — keep it alive` : 'Firefly caught — chain the next one fast');
    event(state, `firefly-x${state.chain.n}`);
    sfx(state.audio, 'firefly', state.chain.n);
  }
  if (m.shrine && !m.shrine.used && m.shrine.x === x && m.shrine.y === y) {
    m.shrine.used = true;
    state.tools.compass = Math.min(5, state.tools.compass + 1);
    if (state.cfg.tools.flare > 0) state.tools.flare = Math.min(4, state.tools.flare + 1);
    addScore(state, 300, x, y, 'SHRINE +300', true);
    burst(state.fx, x, y, ['#5ee0c0', '#ffffff', '#ffd75e'], 22, 2.1);
    ring(state.fx, x, y, '#5ee0c0', 2.4);
    say(state, 'Shrine blessing — compass and flare refilled');
    event(state, 'shrine');
    sfx(state.audio, 'shrine');
  }
  if (m.thorns.has(cellKey(x, y))) {
    m.thorns.delete(cellKey(x, y));
    hurt(state, 'Thorns! −1 heart, +5s');
    event(state, 'thorn');
  }
  if (x === m.exit.x && y === m.exit.y) {
    if (m.doors.some((d) => !d.open)) {
      say(state, 'The Golden Gate is sealed — open every amber door first');
      popup(state.fx, x, y - 0.5, 'SEALED', '#ffb3c2', true);
      event(state, 'gate-sealed');
    } else {
      clearGarden(state);
    }
  }
}

function hurt(state, message) {
  if (state.invuln > 0 && message.startsWith('The warden')) return;
  state.hearts--;
  state.gardenTime += 5;
  state.totalTime += 5;
  state.invuln = 3;
  state.chain.n = 0;
  shake(state.fx, 0.65);
  flash(state.fx, '#e2543e', 0.4);
  state.fx.hitPause = 0.09;
  burst(state.fx, state.player.x, state.player.y, ['#e2543e', '#ff7a9c', '#ffffff'], 16, 2);
  say(state, message);
  sfx(state.audio, 'hurt');
  if (state.hearts <= 0) {
    state.mode = 'over';
    state.overReason = message;
    event(state, 'run-over');
    sfx(state.audio, 'over');
  }
}

function clearGarden(state) {
  const m = state.maze;
  const underPar = Math.max(0, m.parMoves - state.gardenMoves);
  const parBonus = Math.min(400, underPar * 2);
  const mapBonus = mapPct(state) * 2;
  const gained = 500 + parBonus + mapBonus;
  state.score += gained;
  const ffHere = m.fireflies.filter((f) => f.taken).length;
  const stars = 1 + (state.gardenMoves <= m.parMoves ? 1 : 0) + (mapPct(state) >= 70 || ffHere === m.fireflies.length ? 1 : 0);
  state.clearInfo = {
    garden: state.garden, name: state.cfg.name, gained, parBonus, mapBonus, stars,
    moves: state.gardenMoves, par: m.parMoves, time: state.gardenTime,
    map: mapPct(state), fireflies: ffHere, firefliesMax: m.fireflies.length,
  };
  burst(state.fx, m.exit.x, m.exit.y, ['#ffd75e', '#ffffff', '#5ee0c0'], 30, 2.4);
  ring(state.fx, m.exit.x, m.exit.y, '#ffd75e', 3);
  if (state.garden >= GARDENS.length - 1) {
    state.mode = 'win';
    state.grade = state.score >= 10500 ? 'S' : state.score >= 8000 ? 'A' : state.score >= 5500 ? 'B' : 'C';
    confetti(state.fx, m.w, m.h, 110);
    event(state, 'win');
    sfx(state.audio, 'win');
  } else {
    state.mode = 'clear';
    confetti(state.fx, m.w, m.h * 0.6, 45);
    event(state, 'garden-clear');
    sfx(state.audio, 'clear');
  }
  updateBanner(state);
}

export function continueGarden(state) {
  if (state.mode === 'clear') {
    loadGarden(state, state.garden + 1);
    state.mode = 'play';
    updateBanner(state);
    say(state, `Garden ${state.garden + 1} — ${state.cfg.name}`);
    event(state, 'next-garden');
  } else if (state.mode === 'win' || state.mode === 'over') {
    startRun(state);
  } else if (state.mode === 'title') {
    startRun(state);
  }
}

// The warden moves on Wren's steps: every second step in most gardens,
// every step in the Dawn Gate once the grace moves are spent. He patrols
// waypoints until Wren comes within scent range, then he hunts.
function wardenTurn(state) {
  const w = state.warden;
  if (!w || state.mode !== 'play') return;
  const m = state.maze;
  const pass = makePassable(m, { doors: 'all', sheared: state.sheared });
  const dist = bfsDistances(m, { x: w.x, y: w.y }, pass);
  w.dist = dist.get(cellKey(state.player.x, state.player.y)) ?? 99;
  if (w.stunT > 0) { w.mode = 'stunned'; return; }
  w.mode = w.dist <= state.cfg.huntRadius ? 'hunt' : 'patrol';
  w.stepCount++;
  const every = state.garden === GARDENS.length - 1 && state.gardenMoves <= 25 ? 2 : state.cfg.wardenEvery;
  if (w.stepCount % every !== 0) { checkCatch(state); return; }
  let target = null;
  if (w.mode === 'hunt') {
    target = { x: state.player.x, y: state.player.y };
  } else if (m.waypoints.length) {
    target = m.waypoints[w.wp % m.waypoints.length];
    if (w.x === target.x && w.y === target.y) { w.wp++; target = m.waypoints[w.wp % m.waypoints.length]; }
  }
  if (target) {
    const path = bfsPath(m, { x: w.x, y: w.y }, target, pass);
    if (path && path.length > 1) { w.x = path[1].x; w.y = path[1].y; }
  }
  const dist2 = bfsDistances(m, { x: w.x, y: w.y }, pass);
  w.dist = dist2.get(cellKey(state.player.x, state.player.y)) ?? 99;
  if (w.stunT <= 0) w.mode = w.dist <= state.cfg.huntRadius ? 'hunt' : 'patrol';
  checkCatch(state);
}

function checkCatch(state) {
  const w = state.warden;
  if (!w || w.stunT > 0 || state.invuln > 0) return;
  if (w.x === state.player.x && w.y === state.player.y) {
    hurt(state, 'The warden caught Wren! −1 heart, +5s');
    event(state, 'warden-catch');
    w.x = state.maze.wardenSpawn.x;
    w.y = state.maze.wardenSpawn.y;
    w.px = w.x; w.py = w.y;
    w.mode = 'patrol';
    w.dist = 99;
  }
}

export function useTool(state, tool) {
  if (state.mode !== 'play') return false;
  const m = state.maze;
  const p = state.player;
  if (tool === 'compass') {
    if (state.tools.compass <= 0) { say(state, 'No compass charges left'); return false; }
    state.tools.compass--;
    const obj = objective(state);
    const path = bfsPath(m, p, obj.cell, playerPassable(state, { throughDoors: true }));
    state.compass = { t: 3.2, path, label: obj.label, steps: path ? path.length - 1 : 0 };
    ring(state.fx, p.x, p.y, '#ffd75e', 3.4);
    say(state, `Compass: ${obj.label} · ${state.compass.steps} STEPS`);
    event(state, 'compass');
    sfx(state.audio, 'compass');
    return true;
  }
  if (tool === 'chalk') {
    if (state.cfg.tools.chalk === 0) { say(state, 'Chalk arrives in Garden 2'); return false; }
    const ck = cellKey(p.x, p.y);
    if (state.chalk.has(ck)) { say(state, 'Already chalked here'); return false; }
    if (state.tools.chalk <= 0) { say(state, 'Out of chalk'); return false; }
    state.tools.chalk--;
    state.chalk.add(ck);
    burst(state.fx, p.x, p.y, ['#ffffff', '#e8e4d8'], 6, 0.9);
    say(state, 'Chalk mark dropped');
    event(state, 'chalk');
    sfx(state.audio, 'chalk');
    return true;
  }
  if (tool === 'shears') {
    if (state.cfg.tools.shears === 0) { say(state, 'Shears arrive in Garden 3'); return false; }
    if (state.tools.shears <= 0) { say(state, 'The shears are spent'); return false; }
    return shearWall(state, p.facing);
  }
  if (tool === 'flare') {
    if (state.cfg.tools.flare === 0) { say(state, 'The flare arrives in Garden 3'); return false; }
    if (state.tools.flare <= 0) { say(state, 'No flares left'); return false; }
    state.tools.flare--;
    flash(state.fx, '#fff3c4', 0.55);
    ring(state.fx, p.x, p.y, '#ffb03a', 4.2);
    burst(state.fx, p.x, p.y, ['#ffb03a', '#ffd75e', '#ffffff'], 24, 2.6);
    const w = state.warden;
    if (w && w.dist <= 7) {
      w.stunT = 6;
      w.mode = 'stunned';
      popup(state.fx, w.x, w.y - 0.5, 'WARDEN STUNNED', '#ffd75e', true);
      say(state, 'Flare! The warden reels for 6 seconds');
      event(state, 'flare-stun');
    } else {
      say(state, 'Flare lit — no warden in range');
      event(state, 'flare');
    }
    sfx(state.audio, 'flare');
    updateBanner(state);
    return true;
  }
  return false;
}

// Cut the hedge Wren faces (or a clicked one). The gap is permanent and
// every pathfinder in the game — hers and the warden's — knows about it.
export function shearWall(state, dir) {
  const m = state.maze;
  const p = state.player;
  const nx = p.x + dir.x, ny = p.y + dir.y;
  if (state.tools.shears <= 0) { say(state, 'The shears are spent'); return false; }
  if (nx < 0 || ny < 0 || nx >= m.w || ny >= m.h) { say(state, 'The outer hedge is too thick to cut'); return false; }
  const ek = edgeKey(p.x, p.y, nx, ny);
  if (!m.walls.has(ek) || state.sheared.has(ek)) { say(state, 'No hedge that way — face a wall to cut'); return false; }
  state.tools.shears--;
  state.sheared.add(ek);
  burst(state.fx, (p.x + nx) / 2, (p.y + ny) / 2, ['#4c9455', '#71963f', '#cde6a8'], 18, 1.9);
  popup(state.fx, nx, ny - 0.4, 'SNIP!', '#cde6a8', true);
  say(state, 'Hedge cut — a new gap in the garden');
  event(state, 'shears');
  sfx(state.audio, 'shears');
  return true;
}

export function queueStep(state, dir) {
  if (state.mode !== 'play') return;
  state.autoPath = [];
  if (state.queue.length < 4) state.queue.push(dir);
}

// Click-to-walk: a visited cell (or any cell the compass could route to)
// becomes a path Wren follows step by step through the real rules.
export function walkTo(state, cell) {
  if (state.mode !== 'play') return false;
  const path = bfsPath(state.maze, state.player, cell, playerPassable(state));
  if (!path || path.length < 2) return false;
  state.autoPath = path.slice(1);
  state.queue = [];
  event(state, 'auto-walk');
  return true;
}

export function tick(state, dt) {
  state.time += dt;
  updateFx(state.fx, dt);
  if (state.messageT > 0) state.messageT -= dt;
  const p = state.player;
  if (p.anim < 1) p.anim = Math.min(1, p.anim + dt / 0.11);
  const ease = 1 - (1 - p.anim) * (1 - p.anim);
  p.px = p.fromX + (p.x - p.fromX) * ease;
  p.py = p.fromY + (p.y - p.fromY) * ease;
  p.squash *= Math.max(0, 1 - dt * 7);
  if (state.warden) {
    const w = state.warden;
    const k = Math.min(1, dt * 7);
    w.px += (w.x - w.px) * k;
    w.py += (w.y - w.py) * k;
    if (w.stunT > 0) {
      w.stunT -= dt;
      if (w.stunT <= 0 && state.mode === 'play') { w.mode = 'patrol'; updateBanner(state); }
    }
  }
  if (state.mode !== 'play') return;
  if (state.warden && state.warden.stunT <= 0) {
    const dist = bfsDistances(state.maze, state.warden,
      makePassable(state.maze, { doors: 'all', sheared: state.sheared }));
    state.warden.dist = dist.get(cellKey(state.player.x, state.player.y)) ?? 99;
    const mode = state.warden.dist <= state.cfg.huntRadius ? 'hunt' : 'patrol';
    if (mode !== state.warden.mode) { state.warden.mode = mode; updateBanner(state); }
  }
  if (state.fx.hitPause > 0) return;
  state.gardenTime += dt;
  state.totalTime += dt;
  if (state.invuln > 0) state.invuln -= dt;
  if (state.compass.t > 0) {
    state.compass.t -= dt;
    if (state.compass.t <= 0) state.compass.path = null;
  }
  if (p.anim >= 1) {
    if (state.queue.length) step(state, state.queue.shift());
    else if (state.autoPath.length) {
      const next = state.autoPath.shift();
      const dir = { x: next.x - p.x, y: next.y - p.y };
      if (Math.abs(dir.x) + Math.abs(dir.y) === 1) {
        if (!step(state, dir)) state.autoPath = [];
      } else state.autoPath = [];
    }
  }
}

export function togglePause(state) {
  if (state.mode === 'play') { state.mode = 'pause'; event(state, 'pause'); }
  else if (state.mode === 'pause') { state.mode = 'play'; event(state, 'resume'); }
}

export function toggleSound(state) {
  const muted = toggleMute(state.audio);
  event(state, muted ? 'mute' : 'unmute');
  return muted;
}

export function checklist(state) {
  const m = state.maze;
  return [
    { label: m.keys.length > 1 ? `Brass keys ${state.keysGot}/${m.keys.length}` : 'Find the brass key', done: state.keysGot >= m.keys.length },
    { label: m.doors.length > 1 ? `Open amber doors ${m.doors.filter((d) => d.open).length}/${m.doors.length}` : 'Open the amber door', done: m.doors.every((d) => d.open) },
    { label: 'Reach the Golden Gate', done: state.mode === 'clear' || state.mode === 'win' },
  ];
}
