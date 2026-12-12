// Boot, the one fixed-step loop, screen wiring and the deterministic test
// hooks (render_game_to_text / advanceTime / __shotReady / __game).

import { SoundBank } from './audio.js';
import { VIEW } from './config.js';
import { Input } from './input.js';
import { Juice } from './particles.js';
import { drawGame, mazeGeometry, cellCenter } from './render.js';
import { autopilotTo, stageShot } from './shots.js';
import { World } from './world.js';

const params = new URLSearchParams(window.location.search);
const seed = Number.parseInt(params.get('seed') || '7', 10) || 7;
const shotName = params.get('shot');

const canvas = document.getElementById('game');
canvas.width = VIEW.width;
canvas.height = VIEW.height;
const ctx = canvas.getContext('2d');

const world = new World(seed);
const juice = new Juice(seed);
const sound = new SoundBank();
const ui = { hoverCell: null, hoverPath: null, muted: false };

function drainEvents() {
  const geo = mazeGeometry(world.maze);
  for (const event of world.events.splice(0)) {
    juice.react(event, (x, y) => cellCenter(geo, x, y), VIEW.width);
    sound.play(event.type);
  }
}

const input = new Input(canvas, world, {
  geometry: () => mazeGeometry(world.maze),
  onAnyInteraction: () => sound.wake(),
  onPrimary: () => {
    world.primaryAction();
    drainEvents();
  },
  onPause: () => {
    world.togglePause();
    drainEvents();
  },
  onCompass: () => {
    world.useCompass();
    drainEvents();
  },
  onMute: () => {
    ui.muted = sound.toggleMute();
  },
  onHover: (cell) => {
    ui.hoverCell = cell;
  },
});

// One fixed 1/60 step. Juice may freeze or slow the world (hit-pause,
// slow-mo) but never changes its rules, scores or randomness.
function stepSimulation(dt) {
  juice.update(dt);
  const scale = juice.timeScale();
  if (scale > 0) world.update(dt * scale, input.heldDirection());
  drainEvents();
}

function advanceSeconds(seconds) {
  const steps = Math.max(0, Math.round(seconds * 60));
  for (let i = 0; i < steps; i++) stepSimulation(1 / 60);
}

function draw() {
  ui.hoverPath = ui.hoverCell ? world.pathPreviewTo(ui.hoverCell.x, ui.hoverCell.y) : null;
  drawGame(ctx, world, juice, ui);
}

window.render_game_to_text = () => world.stateText();
window.advanceTime = (ms) => {
  advanceSeconds(ms / 1000);
  draw();
};
window.__game = {
  world,
  juice,
  input,
  draw,
  advanceSeconds,
  autopilotTo: (x, y, opts) => autopilotTo(world, advanceSeconds, { x, y }, opts),
};
window.__shotReady = false;

if (shotName) {
  // Screenshot staging: play the real rules to the scene, paint twice, flag.
  window.__shotInfo = stageShot(shotName, world, advanceSeconds);
  draw();
  draw();
  window.__shotReady = true;
} else {
  draw();
  let last = performance.now();
  let accumulator = 0;
  const frame = (now) => {
    accumulator += Math.min(0.1, (now - last) / 1000);
    last = now;
    while (accumulator >= 1 / 60) {
      stepSimulation(1 / 60);
      accumulator -= 1 / 60;
    }
    draw();
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && world.screen === 'play') world.togglePause();
  });
}
