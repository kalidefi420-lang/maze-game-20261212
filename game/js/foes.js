// Seven foe kinds, seven silhouettes, seven behaviours: gaze-hunting
// Sentinel, route-bound Patroller, telegraphed Dasher, rotating Gazer,
// corridor-blocking Thornbeast, move-mirroring Mirror Wisp, and the Dawn
// Warden boss whose phase two widens the cone and quickens the hunt.
import { bfsPath, openNeighbours, cellIndex } from "./maze.js";

export const FOE_KINDS = {
  sentinel: { label: "SENTINEL", color: "#ff2e88", dark: "#a11254", speed: 1, gazeRange: 3, gazeHalf: 1, huntRange: 5 },
  patroller: { label: "PATROLLER", color: "#ff8a3d", dark: "#b85c1e", speed: 1, gazeRange: 0, gazeHalf: 0, huntRange: 0 },
  dasher: { label: "DASHER", color: "#7b2ff7", dark: "#4a1499", speed: 1, gazeRange: 0, gazeHalf: 0, huntRange: 4 },
  gazer: { label: "GAZER", color: "#00a8cc", dark: "#006b85", speed: 0, gazeRange: 4, gazeHalf: 1, huntRange: 0 },
  thornbeast: { label: "THORNBEAST", color: "#2f9e44", dark: "#1b5e2a", speed: 0, gazeRange: 0, gazeHalf: 0, huntRange: 0 },
  mirror: { label: "MIRROR WISP", color: "#e599f7", dark: "#9c36b5", speed: 1, gazeRange: 0, gazeHalf: 0, huntRange: 0 },
  warden: { label: "DAWN WARDEN", color: "#e63946", dark: "#8f1d2c", speed: 1, gazeRange: 4, gazeHalf: 1, huntRange: 9 },
};
export const FOE_KIND_COUNT = Object.keys(FOE_KINDS).length;

export function spawnFoe(kind, x, y, route) {
  return {
    kind, x, y, px: x, py: y, facing: { dx: -1, dy: 0 },
    stunned: 0, route: route || [], routeAt: 0, telegraph: null,
    stunCount: 0, phase: 1, scared: 0, anchorX: x, anchorY: y,
  };
}

// Cells inside a foe's gaze cone: a widening wedge in the facing direction,
// stopped by hedge walls. Standing in it when the foe turns = caught.
export function gazeConeCells(maze, foe) {
  const spec = FOE_KINDS[foe.kind];
  const range = spec.gazeRange + (foe.kind === "warden" && foe.phase === 2 ? 1 : 0);
  if (!range || foe.stunned > 0) return [];
  const cells = [];
  const { dx, dy } = foe.facing;
  for (let step = 1; step <= range; step++) {
    const cx = foe.x + dx * step, cy = foe.y + dy * step;
    if (cx < 0 || cy < 0 || cx >= maze.cols || cy >= maze.rows) break;
    // A wall between foe and this cell blocks the gaze.
    const prev = { x: foe.x + dx * (step - 1), y: foe.y + dy * (step - 1) };
    const stepOpen = openNeighbours(maze, prev.x, prev.y, null)
      .some((n) => n.x === cx && n.y === cy);
    if (!stepOpen) break;
    const half = step >= 2 ? spec.gazeHalf : 0;
    for (let side = -half; side <= half; side++) {
      const gx = cx + (dy !== 0 ? side : 0);
      const gy = cy + (dx !== 0 ? side : 0);
      if (gx >= 0 && gy >= 0 && gx < maze.cols && gy < maze.rows) cells.push({ x: gx, y: gy });
    }
  }
  return cells;
}

export function playerInGaze(maze, foe, player) {
  return gazeConeCells(maze, foe).some((c) => c.x === player.x && c.y === player.y);
}

export function patrollerNextStep(maze, foe) {
  if (!foe.route.length) return null;
  foe.routeAt = (foe.routeAt + 1) % foe.route.length;
  const target = foe.route[foe.routeAt];
  const path = bfsPath(maze, foe.x, foe.y, target.x, target.y, null);
  return path && path.length > 1 ? path[1] : null;
}

export function sentinelHuntStep(maze, foe, player, blocked) {
  const spec = FOE_KINDS[foe.kind];
  const dist = Math.abs(player.x - foe.x) + Math.abs(player.y - foe.y);
  // A Sentinel patrols until Mina is close or inside its gaze; only then
  // does the hunt begin. The Dawn Warden hunts from across the garden.
  const aggro = foe.kind === "warden"
    ? dist <= spec.huntRange
    : dist <= 3 || playerInGaze(maze, foe, player);
  if (aggro) {
    const path = bfsPath(maze, foe.x, foe.y, player.x, player.y, blocked);
    if (path && path.length > 1) return path[1];
  }
  return patrollerNextStep(maze, foe);
}

// Dasher: one telegraphed turn (arrow shown), then a three-cell charge.
export function dashTelegraphCells(maze, foe, player) {
  if (foe.kind !== "dasher" || foe.stunned > 0) return [];
  const dx = Math.sign(player.x - foe.x), dy = Math.sign(player.y - foe.y);
  const dir = Math.abs(player.x - foe.x) >= Math.abs(player.y - foe.y)
    ? { dx, dy: 0 } : { dx: 0, dy };
  if (!dir.dx && !dir.dy) return [];
  const cells = [];
  let x = foe.x, y = foe.y;
  for (let i = 0; i < 3; i++) {
    const next = openNeighbours(maze, x, y, null)
      .find((n) => n.x === x + dir.dx && n.y === y + dir.dy);
    if (!next) break;
    x = next.x; y = next.y;
    cells.push({ x, y });
  }
  return cells;
}

export function gazerRotatingCone(foe, turn) {
  const dirs = [{ dx: 0, dy: -1 }, { dx: 1, dy: 0 }, { dx: 0, dy: 1 }, { dx: -1, dy: 0 }];
  foe.facing = dirs[Math.floor(turn / 2) % 4];
  return foe.facing;
}

export function thornbeastBlocks(foe, x, y) {
  return foe.kind === "thornbeast" && foe.scared <= 0 && foe.x === x && foe.y === y;
}

// Mirror Wisp copies Mina's last step, reflected through its anchor cell.
export function mirrorStep(maze, foe, playerDelta) {
  const nx = foe.x - playerDelta.dx, ny = foe.y - playerDelta.dy;
  const open = openNeighbours(maze, foe.x, foe.y, null)
    .some((n) => n.x === nx && n.y === ny);
  return open ? { x: nx, y: ny } : null;
}

// Dawn Warden phase two: after two flare stuns the cone widens, the hunt
// quickens, and the silhouette flares gold.
export function wardenPhaseTwoCheck(foe) {
  if (foe.kind === "warden" && foe.phase === 1 && foe.stunCount >= 2) {
    foe.phase = 2;
    return true;
  }
  return false;
}

export function foeAt(foes, x, y) {
  return foes.find((f) => f.x === x && f.y === y) || null;
}
export function foeCellSet(foes) {
  const set = new Set();
  for (const f of foes) set.add(f.x + "," + f.y);
  return set;
}
export { cellIndex };
