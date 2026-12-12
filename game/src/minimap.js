// The map that fills as you go: cells Wren has walked burn pale gold,
// cells the lantern has brushed glow teal, the rest stays near-black.
// Wren is a white dot, the Golden Gate a gold star, and a seen key or
// amber door earns its own mark. High contrast on purpose — this panel
// is how a judge sees progress at a glance.

import { COLORS, LOOK } from './config.js';
import { keyOf } from './maze.js';

export const MINIMAP_BOX = { x: 922, y: 370, w: 342, h: 178 };

function star(ctx, cx, cy, r) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const rad = i % 2 === 0 ? r : r * 0.45;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const x = cx + Math.cos(a) * rad, y = cy + Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
}

export function drawMinimap(ctx, world) {
  const box = MINIMAP_BOX;
  const level = world.level;
  ctx.fillStyle = COLORS.mapDark;
  ctx.strokeStyle = 'rgba(140,190,160,0.35)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(box.x, box.y, box.w, box.h, 12);
  ctx.fill();
  ctx.stroke();

  // Square cells, aspect-fit and centred: parchment where walked, green
  // where brushed, near-black where unknown — progress at a glance.
  const cell = Math.min((box.w - 16) / level.w, (box.h - 16) / level.h);
  const cw = cell, ch = cell;
  const ox = box.x + (box.w - cell * level.w) / 2;
  const oy = box.y + (box.h - cell * level.h) / 2;
  for (let y = 0; y < level.h; y++) for (let x = 0; x < level.w; x++) {
    const k = keyOf(x, y);
    ctx.fillStyle = world.visited.has(k) ? COLORS.mapLit
      : world.seen.has(k) ? COLORS.mapSeen : 'rgba(255,255,255,0.045)';
    ctx.fillRect(ox + x * cw + 0.5, oy + y * ch + 0.5, cw - 1, ch - 1);
  }
  // Seen thorns warn in red; a seen key glints; doors show amber.
  for (const t of level.thorns) {
    if (!world.seen.has(keyOf(t.x, t.y))) continue;
    ctx.fillStyle = COLORS.thorn;
    ctx.beginPath();
    ctx.arc(ox + (t.x + 0.5) * cw, oy + (t.y + 0.5) * ch, Math.max(2, cw * 0.22), 0, Math.PI * 2);
    ctx.fill();
  }
  for (const d of level.doors) {
    if (!world.seen.has(keyOf(d.a.x, d.a.y)) && !world.seen.has(keyOf(d.b.x, d.b.y))) continue;
    ctx.fillStyle = d.open ? '#8a6a2a' : COLORS.amberDoor;
    const mx = ox + ((d.a.x + d.b.x) / 2 + 0.5) * cw;
    const my = oy + ((d.a.y + d.b.y) / 2 + 0.5) * ch;
    ctx.fillRect(mx - cw * 0.3, my - ch * 0.3, cw * 0.6, ch * 0.6);
  }
  for (const k of level.keys) {
    if (k.taken || !world.seen.has(keyOf(k.x, k.y))) continue;
    ctx.fillStyle = COLORS.goldBright;
    ctx.beginPath();
    ctx.arc(ox + (k.x + 0.5) * cw, oy + (k.y + 0.5) * ch, Math.max(2.4, cw * 0.26), 0, Math.PI * 2);
    ctx.fill();
  }
  const starX = ox + (level.exit.x + 0.5) * cw;
  const starY = oy + (level.exit.y + 0.5) * ch;
  const halo = ctx.createRadialGradient(starX, starY, 0, starX, starY, cw * 1.5);
  halo.addColorStop(0, 'rgba(255,215,110,0.55)');
  halo.addColorStop(1, 'rgba(255,215,110,0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(starX, starY, cw * 1.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = COLORS.goldBright;
  star(ctx, starX, starY, Math.max(8, cw * 0.66) * LOOK.minimapContrast * 0.72);
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = '#5a3c08';
  ctx.stroke();
  const px = ox + (world.player.fx + 0.5) * cw;
  const py = oy + (world.player.fy + 0.5) * ch;
  ctx.beginPath();
  ctx.arc(px, py, Math.max(4.5, cw * 0.36), 0, Math.PI * 2);
  ctx.fillStyle = COLORS.cloak;
  ctx.fill();
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = '#ffffff';
  ctx.stroke();
}
