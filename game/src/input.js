// Keyboard and pointer, translated into plain intents for main.js. Held
// directions are reported every frame (main queues them), so a step is
// buffered rather than lost; clicks arrive in logical 1280x720 coords.

import { VIEW } from './config.js';

const KEY_DIRS = {
  ArrowUp: 'up', KeyW: 'up',
  ArrowRight: 'right', KeyD: 'right',
  ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left',
};

export function attachInput(canvas, handlers) {
  const held = [];
  window.addEventListener('keydown', (e) => {
    if (KEY_DIRS[e.code] || e.code === 'Space') e.preventDefault();
    if (e.repeat) return;
    const dir = KEY_DIRS[e.code];
    if (dir && !held.includes(dir)) held.push(dir);
    handlers.key(e.code, dir);
  });
  window.addEventListener('keyup', (e) => {
    const dir = KEY_DIRS[e.code];
    const i = held.indexOf(dir);
    if (i >= 0) held.splice(i, 1);
  });
  const toLogical = (e) => {
    const r = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - r.left) / r.width) * VIEW.w,
      y: ((e.clientY - r.top) / r.height) * VIEW.h,
    };
  };
  canvas.addEventListener('pointerdown', (e) => handlers.click(toLogical(e)));
  canvas.addEventListener('pointermove', (e) => handlers.hover(toLogical(e)));
  return { heldDirection: () => held[held.length - 1] ?? null };
}
