// Boot, the one loop, screens wiring and the deterministic test hooks.
// Fixed 1/60 s simulation steps however fast or slow the display runs;
// leaving the tab pauses a running game. ?seed=N fixes the mazes and
// ?shot=start|play|doors|end stages a screenshot scene through real rules.

import { BUTTONS, LEVELS, VIEW, mazeOrigin } from './config.js';
import {
  createWorld, startRun, nextLevel, retryLevel, queueStep, walkTo,
  useCompass, updateWorld, stateSummary,
} from './world.js';
import { shortestPath, keyOf } from './maze.js';
import { attachInput } from './input.js';
import { wakeAudio, toggleMute, isMuted, sfx } from './audio.js';
import { createJuice, burst, confetti, popup, updateJuice, drawJuice } from './particles.js';
import { drawGame, cellCenterPx } from './render.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const seedParam = params.get('seed');
const seed = seedParam !== null ? Number(seedParam) >>> 0 : Math.floor(Math.random() * 1e9);
const world = createWorld(seed);
const juice = createJuice();
let hoverPath = [];

function drainEvents() {
  for (const e of world.events.splice(0)) {
    const at = e.x !== undefined ? cellCenterPx(world, e) : null;
    switch (e.type) {
      case 'step':
        juice.squashUntil = juice.nowMs + 150;
        burst(juice, at.x, at.y + at.cell * 0.34, { count: 3, color: 'rgba(230,205,160,0.8)', speed: 42, life: 340, size: 2.4, gravity: -30 });
        sfx.step();
        break;
      case 'bump': juice.trauma = Math.min(1, juice.trauma + 0.08); sfx.bump(); break;
      case 'firefly':
        burst(juice, at.x, at.y, { count: 12, color: '#ffd76a' });
        popup(juice, at.x, at.y - at.cell * 0.4, '+1');
        juice.flashGold = 0.55;
        sfx.firefly();
        break;
      case 'key':
        burst(juice, at.x, at.y, { count: 14, color: '#ffe14d' });
        popup(juice, at.x, at.y - at.cell * 0.4, 'KEY', '#ffe14d');
        sfx.key();
        break;
      case 'thorn':
        juice.trauma = Math.min(1, juice.trauma + 0.55);
        juice.flashRed = 1;
        juice.heartPopUntil = juice.nowMs + 420;
        burst(juice, at.x, at.y, { count: 12, color: '#f2607e', speed: 110 });
        popup(juice, at.x, at.y - at.cell * 0.4, '+5s', '#ff8fa3');
        sfx.thorn();
        break;
      case 'locked':
        juice.doorRattle = { door: e.door, until: juice.nowMs + 320 };
        juice.trauma = Math.min(1, juice.trauma + 0.14);
        sfx.locked();
        break;
      case 'door':
        burst(juice, at.x, at.y, { count: 20, color: '#ffd76a', speed: 160 });
        popup(juice, at.x, at.y - at.cell * 0.4, 'OPEN', '#ffe14d');
        juice.zoomUntil = juice.nowMs + 130;
        juice.flashGold = 0.6;
        sfx.door();
        break;
      case 'compass':
        juice.rings.push({ x: at.x, y: at.y, radius: at.cell * 2.6, age: 0, life: 720 });
        sfx.compass();
        break;
      case 'clear':
        confetti(juice, VIEW.w);
        juice.flashGold = 0.8;
        sfx.clear();
        break;
      case 'win':
        confetti(juice, VIEW.w);
        juice.flashGold = 1;
        sfx.win();
        break;
      case 'over':
        juice.flashRed = 1;
        juice.trauma = Math.min(1, juice.trauma + 0.4);
        sfx.over();
        break;
      default: break;
    }
  }
}

const STEP_MS = 1000 / 60;
let input = null;
function stepSim() {
  if (input && world.screen === 'play' && !world.slide && !world.queue.length && !world.autoPath.length) {
    const held = input.heldDirection();
    if (held) queueStep(world, held);
  }
  updateWorld(world, STEP_MS);
  drainEvents();
  updateJuice(juice, STEP_MS);
}
function advance(ms) {
  const steps = Math.max(0, Math.round(ms / STEP_MS));
  for (let i = 0; i < steps; i++) stepSim();
}
function draw() {
  drawGame(ctx, world, juice, hoverPath);
  drawJuice(ctx, juice);
}

function primaryAction() {
  if (world.screen === 'title') startRun(world);
  else if (world.screen === 'clear') nextLevel(world);
  else if (world.screen === 'win') startRun(world, ((world.seed * 1103515245 + 12345) >>> 0) || 7);
  else if (world.screen === 'over') retryLevel(world);
  else if (world.screen === 'paused') world.screen = 'play';
}

const inRect = (p, r) => p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
function cellAt(p) {
  const o = mazeOrigin(LEVELS[world.levelIndex]);
  const x = Math.floor((p.x - o.x) / o.cell);
  const y = Math.floor((p.y - o.y) / o.cell);
  if (x < 0 || y < 0 || x >= world.level.w || y >= world.level.h) return null;
  return { x, y };
}

input = attachInput(canvas, {
  key(code, dir) {
    wakeAudio();
    if (dir) { queueStep(world, dir); return; }
    if (code === 'Space' || code === 'Enter') primaryAction();
    else if (code === 'KeyC') useCompass(world);
    else if (code === 'KeyM') toggleMute();
    else if (code === 'KeyR' && (world.screen === 'play' || world.screen === 'paused')) startRun(world);
    else if (code === 'KeyP' || code === 'Escape') {
      if (world.screen === 'play') world.screen = 'paused';
      else if (world.screen === 'paused') world.screen = 'play';
    }
  },
  click(p) {
    wakeAudio();
    if (inRect(p, BUTTONS.mute)) { toggleMute(); return; }
    if (inRect(p, BUTTONS.pause) && (world.screen === 'play' || world.screen === 'paused')) {
      world.screen = world.screen === 'play' ? 'paused' : 'play';
      return;
    }
    if (inRect(p, BUTTONS.restart) && world.screen !== 'title') { startRun(world); return; }
    if (world.screen === 'play' && inRect(p, BUTTONS.compass)) { useCompass(world); return; }
    if (world.screen !== 'play') {
      if (world.screen === 'title' || inRect(p, BUTTONS.panel)) primaryAction();
      return;
    }
    const cell = cellAt(p);
    if (!cell) return;
    const dx = cell.x - world.player.x, dy = cell.y - world.player.y;
    if (Math.abs(dx) + Math.abs(dy) === 1) {
      queueStep(world, dx === 1 ? 'right' : dx === -1 ? 'left' : dy === 1 ? 'down' : 'up');
    } else if (world.visited.has(keyOf(cell.x, cell.y))) {
      walkTo(world, cell);
    }
  },
  hover(p) {
    hoverPath = [];
    if (world.screen !== 'play') return;
    const cell = cellAt(p);
    if (!cell || !world.visited.has(keyOf(cell.x, cell.y))) return;
    const blocked = new Set(world.level.doors.filter((d) => !d.open).map((d) => d.edge));
    const thorns = new Set(world.level.thorns.map((t) => keyOf(t.x, t.y)));
    const path = shortestPath(world.level, world.player, cell, blocked, thorns);
    if (path) hoverPath = path.slice(1);
  },
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden && world.screen === 'play') world.screen = 'paused';
});

// Deterministic hooks for headless playtests and screenshot capture.
window.render_game_to_text = () => JSON.stringify({ ...stateSummary(world), seed: world.seed, muted: isMuted() });
window.advanceTime = (ms) => { advance(ms); draw(); };
window.__game = { world, juice, advance, primaryAction };
window.__shotReady = false;

const shot = params.get('shot');
if (shot) {
  stageShot(shot, world, advance);
  draw();
  draw(); // paint twice so the capture never catches a half-drawn frame
  window.__shotReady = true;
} else {
  let last = performance.now();
  let accumulator = 0;
  const frame = (now) => {
    accumulator += Math.min(250, now - last);
    last = now;
    while (accumulator >= STEP_MS) {
      stepSim();
      accumulator -= STEP_MS;
    }
    draw();
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
