// Boot, letterboxed canvas, the frame loop, and the deterministic test
// hooks: render_game_to_text, advanceTime(ms), __shotReady. With ?shot=
// the autopilot stages a real moment and the clock freezes on it.
import { createGame, tick, mapPct, startRun, step, useTool, continueGarden, loadGarden } from './world.js';
import { draw, VW, VH, mazeGeom } from './render.js';
import { attachInput } from './input.js';
import { stageShot } from './shots.js';
import { generateGarden, validateGarden } from './maze.js';
import { GARDENS } from './config.js';

const params = new URLSearchParams(location.search);
const seed = Number.parseInt(params.get('seed') || '7', 10) || 7;
const shot = params.get('shot');
const state = createGame(seed);
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');

function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(window.innerWidth * dpr);
  canvas.height = Math.round(window.innerHeight * dpr);
}
window.addEventListener('resize', resize);
resize();

function viewTransform() {
  const scale = Math.min(canvas.width / VW, canvas.height / VH);
  return { scale, ox: (canvas.width - VW * scale) / 2, oy: (canvas.height - VH * scale) / 2 };
}
function toLogical(ev) {
  const rect = canvas.getBoundingClientRect();
  const px = (ev.clientX - rect.left) * (canvas.width / rect.width);
  const py = (ev.clientY - rect.top) * (canvas.height / rect.height);
  const v = viewTransform();
  return { x: (px - v.ox) / v.scale, y: (py - v.oy) / v.scale };
}

function render() {
  const v = viewTransform();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = state.cfg.palette.bg;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(v.scale, 0, 0, v.scale, v.ox, v.oy);
  draw(state, ctx);
  status.textContent = state.banner;
}

attachInput(canvas, state, toLogical);

window.render_game_to_text = () => JSON.stringify({
  mode: state.mode, seed: state.seed, garden: state.garden + 1, gardenName: state.cfg.name,
  player: { x: state.player.x, y: state.player.y },
  warden: state.warden ? { x: state.warden.x, y: state.warden.y, mode: state.warden.mode, dist: state.warden.dist } : null,
  hearts: state.hearts, score: state.score, fireflies: state.firefliesTotal,
  chain: state.chain.n, keysHeld: state.keysHeld, tools: state.tools,
  moves: state.gardenMoves, par: state.maze.parMoves, time: Math.round(state.gardenTime),
  totalMoves: state.totalMoves, totalTime: Math.round(state.totalTime),
  map: mapPct(state), banner: state.banner, lastEvent: state.lastEvent, grade: state.grade,
});

// Deterministic stepping for tests: fixed 60Hz slices, no wall clock.
window.advanceTime = (ms) => {
  const steps = Math.max(1, Math.round(ms / (1000 / 60)));
  for (let i = 0; i < steps; i++) tick(state, 1 / 60);
  render();
};

// Handles for the headless playtest; the game itself never reads these.
window.__ember = {
  state, startRun: () => startRun(state), step: (d) => step(state, d),
  useTool: (t) => useTool(state, t), continueGarden: () => continueGarden(state),
  loadGarden: (i) => { loadGarden(state, i); state.mode = 'play'; },
  generateGarden, validateGarden, GARDENS, stageShot: (name) => stageShot(state, name), mazeGeom: () => mazeGeom(state),
  render,
};

if (shot) {
  state.shotMode = true;
  window.__shotInfo = stageShot(state, shot);
  render();
  window.__shotReady = true;
} else {
  window.__shotReady = false;
  render();
  let last = performance.now();
  const frame = (now) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    tick(state, dt);
    render();
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
