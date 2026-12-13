// Input: keyboard (WASD/arrows + tools), mouse (click adjacent, click visited
// cell to auto-walk, click adjacent wall to shear), on-canvas buttons.
import { bfs, pathTo, idx, DIRS } from './maze.js';
import { layout, hitButtons } from './render.js';

const KEY_DIRS = { KeyW: 0, ArrowUp: 0, KeyD: 1, ArrowRight: 1, KeyS: 2, ArrowDown: 2, KeyA: 3, ArrowLeft: 3 };
export function attachInput(world, canvas, hooks) {
  const held = [];
  let lastTap = { d: -1, t: 0 };
  const pressDir = (d) => {
    const now = performance.now();
    if (lastTap.d === d && now - lastTap.t < 280 && world.mode === 'play') world.useDash(d);
    lastTap = { d, t: now };
    world.queueDir(d);
  };
  window.addEventListener('keydown', (e) => {
    if (e.repeat) { if (KEY_DIRS[e.code] !== undefined) e.preventDefault(); return; }
    const d = KEY_DIRS[e.code];
    if (d !== undefined) {
      e.preventDefault();
      if (!held.includes(d)) held.push(d);
      if (world.mode === 'play') pressDir(d);
      return;
    }
    switch (e.code) {
      case 'Space': e.preventDefault(); hooks.primary(); break;
      case 'KeyC': world.useCompass(); break;
      case 'KeyX': world.useChalk(); break;
      case 'KeyF': world.useShears(); break;
      case 'KeyQ': world.useFlare(); break;
      case 'ShiftLeft': case 'ShiftRight': world.useDash(); break;
      case 'KeyP': hooks.pause(); break;
      case 'KeyM': hooks.mute(); break;
      case 'KeyR': hooks.restart(); break;
    }
  });
  window.addEventListener('keyup', (e) => {
    const d = KEY_DIRS[e.code];
    if (d !== undefined) { const i = held.indexOf(d); if (i >= 0) held.splice(i, 1); }
  });
  const toCanvas = (e) => {
    const r = canvas.getBoundingClientRect();
    return { x: (e.clientX - r.left) * 1280 / r.width, y: (e.clientY - r.top) * 720 / r.height };
  };
  const cellAt = (pt) => {
    const L = layout(world);
    const x = Math.floor((pt.x - L.ox) / L.cell), y = Math.floor((pt.y - L.oy) / L.cell);
    return x >= 0 && y >= 0 && x < world.lvl.cols && y < world.lvl.rows ? { x, y } : null;
  };
  canvas.addEventListener('mousemove', (e) => {
    hooks.view.hoverPath = null;
    if (world.mode !== 'play') return;
    const c = cellAt(toCanvas(e));
    if (!c || !world.visited.has(idx(world.lvl, c.x, c.y))) return;
    const r = bfs(world.lvl, world.player.x, world.player.y);
    hooks.view.hoverPath = pathTo(world.lvl, r, c.x, c.y);
  });
  canvas.addEventListener('click', (e) => {
    const pt = toCanvas(e);
    for (const b of hitButtons) {
      if (pt.x >= b.x && pt.x <= b.x + b.w && pt.y >= b.y && pt.y <= b.y + b.h) { hooks.button(b.id); return; }
    }
    if (world.mode === 'title') { hooks.primary(); return; }
    if (world.mode !== 'play') return;
    const c = cellAt(pt);
    if (!c) return;
    const p = world.player;
    const d = DIRS.findIndex((dd) => p.x + dd.dx === c.x && p.y + dd.dy === c.y);
    if (d >= 0) {
      if (world.lvl.walls[idx(world.lvl, p.x, p.y)] & DIRS[d].bit) world.useShears(d);
      else pressDir(d);
      return;
    }
    if (world.visited.has(idx(world.lvl, c.x, c.y))) {
      const r = bfs(world.lvl, p.x, p.y);
      const path = pathTo(world.lvl, r, c.x, c.y);
      if (path) world.setPath(path);
    }
  });
  return {
    // Held-key continuous movement, fed once per frame by the main loop.
    feedHeld() {
      if (world.mode !== 'play' || !held.length) return;
      if (!world.player.moving && !world.player.path.length && !world.player.queue.length)
        world.queueDir(held[held.length - 1]);
    },
  };
}
