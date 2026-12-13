// VESPER boot: canvas, fixed-step loop, deterministic test/shot hooks.
import { World } from './world.js';
import { draw, layout, setMutedFn } from './render.js';
import { attachInput } from './input.js';
import { stageShot } from './shots.js';
import { audio } from './audio.js';
import { fx } from './particles.js';

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || 7) || 7;
const shot = params.get('shot');
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const world = new World(seed);
const view = { time: 0, hoverPath: null };
setMutedFn(() => audio.muted);

function drainEvents() {
  const L = layout(world);
  for (const e of world.events) {
    audio.play(e.type, e);
    if (e.x !== undefined) fx.onEvent(e.type, L.ox + (e.x + 0.5) * L.cell, L.oy + (e.y + 0.5) * L.cell);
    else fx.onEvent(e.type, 470, 360);
  }
  world.events.length = 0;
}
const hooks = {
  view,
  primary() {
    if (world.mode === 'title' || world.mode === 'over' || world.mode === 'win') world.startRun();
    else if (world.mode === 'clear') world.nextGarden();
    else if (world.mode === 'pause') world.mode = 'play';
  },
  pause() { if (world.mode === 'play') world.mode = 'pause'; else if (world.mode === 'pause') world.mode = 'play'; },
  mute() { audio.toggle(); },
  restart() { world.startRun(); },
  button(id) {
    if (id === 'pause') hooks.pause();
    else if (id === 'restart') hooks.restart();
    else if (id === 'sound') hooks.mute();
    else if (id === 'start' || id === 'next' || id === 'again') hooks.primary();
    else if (id === 'compass') world.useCompass();
    else if (id === 'chalk') world.useChalk();
    else if (id === 'shears') world.useShears();
    else if (id === 'flare') world.useFlare();
    else if (id === 'dash') world.useDash();
  },
};
const input = attachInput(world, canvas, hooks);

let frozen = false;
if (shot) {
  stageShot(world, shot);
  drainEvents();
  // Let juice settle into a lively but stable frame, then freeze the sim.
  for (let i = 0; i < 26; i++) fx.update(1 / 60);
  if (world.sentinel) { world.sentinel.px = world.sentinel.x; world.sentinel.py = world.sentinel.y; }
  view.time = 12.34;
  frozen = true;
}
function frame() { draw(ctx, world, view); }
let last = performance.now(), acc = 0;
function loop(now) {
  requestAnimationFrame(loop);
  if (frozen) { frame(); return; }
  let dt = Math.min(0.1, (now - last) / 1000); last = now;
  view.time += dt;
  input.feedHeld();
  acc += dt;
  const step = 1 / 60;
  while (acc >= step) { world.step(step); acc -= step; }
  world.easeSentinel(dt);
  drainEvents();
  fx.update(dt);
  frame();
}
requestAnimationFrame(loop);
frame();
window.__shotReady = true;
window.__world = world;
window.render_game_to_text = () => world.stateText();
window.advanceTime = (ms) => {
  const n = Math.round(ms / (1000 / 60));
  for (let i = 0; i < n; i++) { world.step(1 / 60); view.time += 1 / 60; fx.update(1 / 60); }
  world.easeSentinel(0.2);
  drainEvents();
  frame();
};
