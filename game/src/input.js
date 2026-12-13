// Keyboard and pointer. Every input funnels into the same world actions
// the autopilot uses, so a click, a key and a staged shot are one game.
import { DIRS, bfsPath, edgeKey } from './maze.js';
import {
  step, queueStep, useTool, shearWall, walkTo, togglePause, toggleSound,
  continueGarden, restartRun, playerPassable,
} from './world.js';
import { mazeGeom, VW, VH } from './render.js';

const KEY_DIRS = {
  ArrowRight: DIRS[0], KeyD: DIRS[0],
  ArrowLeft: DIRS[1], KeyA: DIRS[1],
  ArrowDown: DIRS[2], KeyS: DIRS[2],
  ArrowUp: DIRS[3], KeyW: DIRS[3],
};

export function attachInput(canvas, state, toLogical) {
  window.addEventListener('keydown', (ev) => {
    const dir = KEY_DIRS[ev.code];
    if (dir) {
      ev.preventDefault();
      if (state.mode === 'play') queueStep(state, dir);
      return;
    }
    switch (ev.code) {
      case 'Space':
        ev.preventDefault();
        if (state.mode === 'play') useTool(state, 'shears');
        else if (state.mode === 'pause') togglePause(state);
        else continueGarden(state);
        break;
      case 'Enter':
        if (state.mode !== 'play') continueGarden(state);
        break;
      case 'KeyC': useTool(state, 'compass'); break;
      case 'KeyX': useTool(state, 'chalk'); break;
      case 'KeyF': useTool(state, 'shears'); break;
      case 'KeyQ': useTool(state, 'flare'); break;
      case 'KeyP': togglePause(state); break;
      case 'KeyM': toggleSound(state); break;
      case 'KeyR': if (state.mode !== 'title') restartRun(state); break;
      default: break;
    }
  });

  const cellAt = (ev) => {
    const pt = toLogical(ev);
    if (!pt) return null;
    const g = mazeGeom(state);
    const x = Math.floor((pt.x - g.ox) / g.cell);
    const y = Math.floor((pt.y - g.oy) / g.cell);
    if (x < 0 || y < 0 || x >= state.maze.w || y >= state.maze.h) return null;
    return { x, y, pt };
  };

  canvas.addEventListener('pointermove', (ev) => {
    if (state.mode !== 'play') { state.hoverPath = null; return; }
    const hit = cellAt(ev);
    if (!hit) { state.hoverPath = null; return; }
    state.hoverPath = bfsPath(state.maze, state.player, hit, playerPassable(state));
  });

  canvas.addEventListener('pointerdown', (ev) => {
    const pt = toLogical(ev);
    if (!pt) return;
    for (const b of state.buttons) {
      if (pt.x >= b.x && pt.x <= b.x + b.w && pt.y >= b.y && pt.y <= b.y + b.h) {
        pressButton(state, b.id);
        return;
      }
    }
    if (state.mode === 'title') { continueGarden(state); return; }
    if (state.mode !== 'play') return;
    const hit = cellAt(ev);
    if (!hit) return;
    const p = state.player;
    const dx = hit.x - p.x, dy = hit.y - p.y;
    if (Math.abs(dx) + Math.abs(dy) === 1) {
      const dir = { x: dx, y: dy };
      const ek = edgeKey(p.x, p.y, hit.x, hit.y);
      // Clicking the hedge itself is the shears gesture.
      if (state.maze.walls.has(ek) && !state.sheared.has(ek) && state.tools.shears > 0) {
        p.facing = dir;
        shearWall(state, dir);
      } else {
        state.autoPath = [];
        step(state, dir);
      }
      return;
    }
    walkTo(state, hit);
  });
}

export function pressButton(state, id) {
  if (id.startsWith('tool-')) useTool(state, id.slice(5));
  else if (id === 'pause') togglePause(state);
  else if (id === 'restart') restartRun(state);
  else if (id === 'mute') toggleSound(state);
  else if (id === 'panel-main') {
    if (state.mode === 'pause') togglePause(state);
    else continueGarden(state);
  }
}

export { VW, VH };
