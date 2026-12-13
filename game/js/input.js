// Keyboard + mouse: arrows/WASD move, click pathfinds a step, 1-6 use
// tools, Space dashes, Tab opens the ladder, P pause, M mute, R restart.
import { TOOLS } from "./tools.js";
import { bfsPath } from "./maze.js";
import { isDoorClosed } from "./world.js";

export function bindInput(canvas, hooks) {
  const keyMoves = {
    ArrowUp: [0, -1], KeyW: [0, -1],
    ArrowDown: [0, 1], KeyS: [0, 1],
    ArrowLeft: [-1, 0], KeyA: [-1, 0],
    ArrowRight: [1, 0], KeyD: [1, 0],
  };
  window.addEventListener("keydown", (event) => {
    const state = hooks.getState();
    if (event.code === "Tab") { event.preventDefault(); hooks.toggleLadder(); return; }
    if (event.code === "Enter") { hooks.confirm(); return; }
    if (event.code === "KeyP" || event.code === "Escape") { hooks.togglePause(); return; }
    if (event.code === "KeyM") { hooks.toggleMute(); return; }
    if (event.code === "KeyR") { hooks.restart(); return; }
    if (event.code === "Space") { event.preventDefault(); hooks.useTool("dash"); return; }
    const tool = TOOLS.find((t) => "Digit" + t.key === event.code);
    if (tool) { hooks.useTool(tool.id); return; }
    const move = keyMoves[event.code];
    if (move) {
      event.preventDefault();
      if (state.mode === "title") hooks.confirm();
      else hooks.move(move[0], move[1]);
    }
  });
  canvas.addEventListener("pointerdown", (event) => {
    const state = hooks.getState();
    hooks.unlockAudio();
    if (state.mode !== "play") { hooks.confirm(); return; }
    const rect = canvas.getBoundingClientRect();
    const px = (event.clientX - rect.left) * canvas.width / rect.width;
    const py = (event.clientY - rect.top) * canvas.height / rect.height;
    const cell = hooks.pixelToCell(px, py);
    if (!cell) return;
    if (cell.x === state.player.x && cell.y === state.player.y) { hooks.wait(); return; }
    const path = bfsPath(state.maze, state.player.x, state.player.y, cell.x, cell.y,
      (x, y) => isDoorClosed(state, x, y));
    if (path && path.length > 1) {
      hooks.move(path[1].x - state.player.x, path[1].y - state.player.y);
    }
  });
}
