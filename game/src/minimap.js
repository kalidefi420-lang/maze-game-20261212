// The filling map: only cells Wren's lantern has reached light up. Visited
// cells burn amber, the seen ring glows dim teal, the rest stays dark.

import { COLOURS } from './config.js';
import { cellKey } from './maze.js';

export function mapFillFraction(world) {
  return world.seen.size / (world.maze.cols * world.maze.rows);
}

function star(ctx, cx, cy, radius, colour) {
  ctx.save();
  ctx.fillStyle = colour;
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? radius : radius * 0.45;
    const angle = -Math.PI / 2 + (i * Math.PI) / 5;
    const x = cx + Math.cos(angle) * r;
    const y = cy + Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export function drawMinimap(ctx, world, box) {
  const { maze } = world;
  const cell = Math.min(box.w / maze.cols, box.h / maze.rows);
  const originX = box.x + (box.w - cell * maze.cols) / 2;
  const originY = box.y + (box.h - cell * maze.rows) / 2;

  ctx.save();
  ctx.fillStyle = '#0b1512';
  ctx.strokeStyle = COLOURS.panelEdge;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(box.x - 6, box.y - 6, box.w + 12, box.h + 12, 12);
  ctx.fill();
  ctx.stroke();

  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      const key = cellKey(x, y);
      if (world.visited.has(key)) ctx.fillStyle = '#d99a35';
      else if (world.seen.has(key)) ctx.fillStyle = '#2e5c46';
      else ctx.fillStyle = '#14211c';
      ctx.fillRect(originX + x * cell + 0.5, originY + y * cell + 0.5, cell - 1, cell - 1);
    }
  }

  // The Golden Gate is always marked; keys and doors appear once seen.
  const exitCx = originX + (maze.exit.x + 0.5) * cell;
  const exitCy = originY + (maze.exit.y + 0.5) * cell;
  star(ctx, exitCx, exitCy, Math.max(7, cell * 0.62), COLOURS.gold);

  for (const keyItem of maze.keys) {
    if (keyItem.taken || !world.seenItems.has(`key${keyItem.id}`)) continue;
    ctx.fillStyle = COLOURS.goldBright;
    ctx.beginPath();
    ctx.arc(originX + (keyItem.x + 0.5) * cell, originY + (keyItem.y + 0.5) * cell,
      Math.max(3.5, cell * 0.3), 0, Math.PI * 2);
    ctx.fill();
  }
  for (const door of maze.doors) {
    if (door.open || !world.seenItems.has(`door${door.id}`)) continue;
    ctx.fillStyle = COLOURS.amberDoor;
    const cx = originX + ((door.ax + door.bx) / 2 + 0.5) * cell;
    const cy = originY + ((door.ay + door.by) / 2 + 0.5) * cell;
    const s = Math.max(7, cell * 0.72);
    ctx.fillRect(cx - s / 2, cy - s / 2, s, s);
  }

  const playerCx = originX + (world.renderPos.x + 0.5) * cell;
  const playerCy = originY + (world.renderPos.y + 0.5) * cell;
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#0a1210';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(playerCx, playerCy, Math.max(4.5, cell * 0.36), 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}
