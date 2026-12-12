// All drawing: the textured Ember Hedge, Wren and her lantern, the Golden
// Gate's beacon, thorn tufts, amber doors, the HUD column and the title /
// clear / win / over panels. Colours and the winning look parameters come
// from config.js; speckle and leaves are hashed from coordinates so the
// hedge texture is dense yet perfectly still between frames.

import { VIEW, MAZE_BOX, HUD_BOX, BUTTONS, COLORS, LOOK, LEVELS, TOTAL_FIREFLIES, mazeOrigin, formatTime } from './config.js';
import { DIRS, keyOf } from './maze.js';
import { mapLitPercent, scoreOf, objectiveOf } from './world.js';
import { isMuted } from './audio.js';
import { drawMinimap } from './minimap.js';
import { hash2 } from './random.js';
import { shakeOffset } from './particles.js';

const fs = (n) => Math.round(n * LOOK.hudScale);
const font = (weight, n) => `${weight} ${fs(n)}px system-ui, sans-serif`;

function roundRect(ctx, x, y, w, h, r, fill, stroke) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 2; ctx.stroke(); }
}

function glow(ctx, x, y, radius, inner, outer = 'rgba(255,190,70,0)') {
  const g = ctx.createRadialGradient(x, y, 0, x, y, radius);
  g.addColorStop(0, inner);
  g.addColorStop(1, outer);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
}

function drawFloor(ctx, world, o) {
  const level = world.level;
  const dots = Math.max(2, Math.round(9 * LOOK.floorTexture));
  for (let y = 0; y < level.h; y++) for (let x = 0; x < level.w; x++) {
    const k = keyOf(x, y);
    const px = o.x + x * o.cell, py = o.y + y * o.cell;
    const lit = world.visited.has(k);
    ctx.fillStyle = lit
      ? ((x + y) % 2 ? COLORS.floorVisited : COLORS.floorVisitedAlt)
      : world.seen.has(k) ? COLORS.floorSeen : COLORS.floorDark;
    ctx.fillRect(px, py, o.cell, o.cell);
    for (let i = 0; i < dots; i++) {
      const hx = hash2(x * 31 + i, y * 17, 5), hy = hash2(x * 13, y * 29 + i, 9);
      ctx.fillStyle = lit
        ? (i % 2 ? 'rgba(122,84,32,0.20)' : 'rgba(255,248,220,0.28)')
        : (i % 2 ? 'rgba(190,230,200,0.08)' : 'rgba(0,0,0,0.22)');
      ctx.beginPath();
      ctx.arc(px + hx * o.cell, py + hy * o.cell, 1.4, 0, Math.PI * 2);
      ctx.fill();
    }
    if (lit) {
      // Grass tufts and the odd stone, hashed still — parchment with life.
      if (hash2(x * 7, y * 11, 91) < 0.34) {
        const gx = px + (0.2 + hash2(x, y, 92) * 0.6) * o.cell;
        const gy = py + (0.6 + hash2(y, x, 93) * 0.3) * o.cell;
        const sway = (hash2(x * 3, y * 5, 97) - 0.5) * 0.16;
        ctx.strokeStyle = 'rgba(74,116,52,0.38)';
        ctx.lineWidth = 1.5;
        ctx.lineCap = 'round';
        for (const lean of [-0.10 + sway, sway, 0.10 + sway]) {
          ctx.beginPath();
          ctx.moveTo(gx + lean * o.cell * 0.4, gy);
          ctx.quadraticCurveTo(gx + lean * o.cell, gy - o.cell * 0.11,
            gx + lean * o.cell * 1.5, gy - o.cell * 0.19);
          ctx.stroke();
        }
      }
      if (hash2(x * 13, y * 7, 94) < 0.20) {
        ctx.fillStyle = 'rgba(140,118,92,0.55)';
        ctx.beginPath();
        ctx.ellipse(px + (0.25 + hash2(x, y, 95) * 0.5) * o.cell,
          py + (0.3 + hash2(y, x, 96) * 0.4) * o.cell,
          o.cell * 0.09, o.cell * 0.06, 0.4, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.strokeStyle = COLORS.floorVisitedEdge;
      ctx.lineWidth = 1.2;
      ctx.strokeRect(px + 1.5, py + 1.5, o.cell - 3, o.cell - 3);
    }
  }
}

function wallSegments(level) {
  const segs = [];
  for (let y = 0; y < level.h; y++) for (let x = 0; x < level.w; x++) {
    const w = level.walls[y * level.w + x];
    if (w & 1) segs.push([x, y, x + 1, y]);
    if (w & 8) segs.push([x, y, x, y + 1]);
    if (x === level.w - 1 && (w & 2)) segs.push([x + 1, y, x + 1, y + 1]);
    if (y === level.h - 1 && (w & 4)) segs.push([x, y + 1, x + 1, y + 1]);
  }
  return segs;
}

function drawHedge(ctx, world, o) {
  const level = world.level;
  const t = o.cell * 0.30 * LOOK.wallThickness;
  const segs = wallSegments(level);
  ctx.lineCap = 'round';
  const line = (s, width, color, dx = 0, dy = 0) => {
    ctx.beginPath();
    ctx.moveTo(o.x + s[0] * o.cell + dx, o.y + s[1] * o.cell + dy);
    ctx.lineTo(o.x + s[2] * o.cell + dx, o.y + s[3] * o.cell + dy);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  };
  for (const s of segs) line(s, t * 1.10, 'rgba(20,26,10,0.38)', 0, 4); // soft shadow
  for (const s of segs) line(s, t, COLORS.hedgeDark); // dark outline
  for (const s of segs) line(s, t * 0.78, COLORS.hedgeMid, 0, -t * 0.08);
  for (const s of segs) line(s, t * 0.36, COLORS.hedgeLight, 0, -t * 0.16);
  // Dense deterministic speckle: light and dark dots along every segment.
  const dots = Math.max(4, Math.round((o.cell / 4) * LOOK.hedgeTexture));
  for (const s of segs) {
    const horiz = s[1] === s[3];
    for (let i = 0; i < dots; i++) {
      const along = hash2(s[0] * 7 + i, s[1] * 11 + s[2], 21);
      const across = (hash2(s[0] * 13, s[1] * 7 + i, 33) - 0.5) * t * 0.72;
      const cx = o.x + (s[0] + (s[2] - s[0]) * along) * o.cell + (horiz ? 0 : across);
      const cy = o.y + (s[1] + (s[3] - s[1]) * along) * o.cell + (horiz ? across : 0);
      ctx.fillStyle = i % 2 ? 'rgba(195,255,210,0.36)' : 'rgba(2,20,12,0.42)';
      ctx.beginPath();
      ctx.arc(cx, cy, 1.3 + hash2(i, s[0] + s[1], 44) * 2.0, 0, Math.PI * 2);
      ctx.fill();
    }
    // Leaf clusters: small rotated ellipses where the hash says grow.
    if (hash2(s[0] * 3, s[1] * 5 + s[2] + s[3], 55) < LOOK.leafClusters) {
      for (let i = 0; i < 3; i++) {
        const along = 0.18 + hash2(s[0] + i * 9, s[1] * 3, 66) * 0.64;
        const cx = o.x + (s[0] + (s[2] - s[0]) * along) * o.cell;
        const cy = o.y + (s[1] + (s[3] - s[1]) * along) * o.cell - t * 0.16;
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(hash2(i, s[0] * 7 + s[1], 77) * Math.PI);
        ctx.fillStyle = COLORS.leaf;
        ctx.globalAlpha = 0.85;
        ctx.beginPath();
        ctx.ellipse(0, 0, o.cell * 0.13, o.cell * 0.06, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        ctx.globalAlpha = 1;
      }
    }
  }
  // Bright top edge so every wall reads instantly, even shrunk.
  for (const s of segs) {
    const horiz = s[1] === s[3];
    line(s, Math.max(2, t * 0.15 * LOOK.edgeHighlight), COLORS.hedgeEdge,
      horiz ? 0 : -t * 0.30, horiz ? -t * 0.30 : 0);
  }
}

// Small dark pill label so key objects name themselves at a glance.
function pillLabel(ctx, cx, cy, text, size = 12, fg = '#ffe9a8') {
  ctx.font = `800 ${size}px system-ui, sans-serif`;
  const w = ctx.measureText(text).width + 14;
  roundRect(ctx, cx - w / 2, cy - size * 0.78, w, size * 1.56, size * 0.78,
    'rgba(16,24,14,0.88)', 'rgba(255,215,110,0.75)');
  ctx.fillStyle = fg;
  ctx.textAlign = 'center';
  ctx.fillText(text, cx, cy + size * 0.36);
}

function drawGate(ctx, world, o, nowMs) {
  const { exit } = world.level;
  const cx = o.x + (exit.x + 0.5) * o.cell;
  const cy = o.y + (exit.y + 0.5) * o.cell;
  const pulse = 0.75 + Math.sin(nowMs / 420) * 0.25;
  glow(ctx, cx, cy, o.cell * 1.45 * LOOK.gateGlow * pulse, 'rgba(255,205,80,0.46)');
  const beam = ctx.createLinearGradient(0, o.y, 0, cy);
  beam.addColorStop(0, 'rgba(255,215,110,0)');
  beam.addColorStop(1, `rgba(255,215,110,${0.30 * pulse})`);
  ctx.fillStyle = beam;
  ctx.fillRect(cx - o.cell * 0.24, o.y, o.cell * 0.48, cy - o.y);
  const w = o.cell * 0.86, h = o.cell * 1.0;
  ctx.fillStyle = '#241a05';
  ctx.beginPath();
  ctx.moveTo(cx - w / 2, cy + h / 2);
  ctx.lineTo(cx - w / 2, cy - h * 0.12);
  ctx.arc(cx, cy - h * 0.12, w / 2, Math.PI, 0);
  ctx.lineTo(cx + w / 2, cy + h / 2);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = COLORS.gold;
  ctx.lineWidth = Math.max(3, o.cell * 0.09);
  ctx.stroke();
  ctx.strokeStyle = COLORS.goldDeep;
  ctx.lineWidth = Math.max(2, o.cell * 0.05);
  for (const f of [-0.22, 0, 0.22]) {
    ctx.beginPath();
    ctx.moveTo(cx + f * o.cell, cy - h * 0.34);
    ctx.lineTo(cx + f * o.cell, cy + h / 2);
    ctx.stroke();
  }
}

// Labels draw after the hedge so nothing covers them.
function drawLabels(ctx, world, o) {
  const level = world.level;
  const ex = o.x + (level.exit.x + 0.5) * o.cell;
  const ey = o.y + (level.exit.y + 0.5) * o.cell;
  pillLabel(ctx, ex, ey + o.cell * 0.72, '★ GATE',
    Math.max(12, Math.round(o.cell * 0.26)));
  for (const k of level.keys) {
    if (k.taken) continue;
    pillLabel(ctx, o.x + (k.x + 0.5) * o.cell, o.y + (k.y + 0.5) * o.cell + o.cell * 0.42,
      'KEY', Math.max(10, Math.round(o.cell * 0.22)));
  }
  for (const d of level.doors) {
    const mx = o.x + ((d.a.x + d.b.x) / 2 + 0.5) * o.cell;
    const my = o.y + ((d.a.y + d.b.y) / 2 + 0.5) * o.cell;
    pillLabel(ctx, mx, my - o.cell * 0.62, d.open ? 'OPEN' : 'DOOR',
      Math.max(10, Math.round(o.cell * 0.22)), d.open ? '#b8f0c8' : '#ffd76a');
  }
}

function drawKeyIcon(ctx, cx, cy, size, color = COLORS.goldBright) {
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(2.4, size * 0.16);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(cx - size * 0.34, cy, size * 0.30, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx - size * 0.08, cy);
  ctx.lineTo(cx + size * 0.55, cy);
  ctx.moveTo(cx + size * 0.34, cy);
  ctx.lineTo(cx + size * 0.34, cy + size * 0.30);
  ctx.moveTo(cx + size * 0.55, cy);
  ctx.lineTo(cx + size * 0.55, cy + size * 0.38);
  ctx.stroke();
}

function drawItems(ctx, world, o, nowMs, juice) {
  const level = world.level;
  for (const t of level.thorns) {
    const cx = o.x + (t.x + 0.5) * o.cell, cy = o.y + (t.y + 0.5) * o.cell;
    const r = o.cell * 0.36 * LOOK.thornScale;
    ctx.fillStyle = COLORS.thornDark;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.42, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = COLORS.thorn;
    ctx.lineWidth = Math.max(2.4, o.cell * 0.06);
    ctx.lineCap = 'round';
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + hash2(t.x, t.y, 3) * 0.5;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
      ctx.stroke();
    }
    ctx.fillStyle = '#ff8fa3';
    ctx.beginPath();
    ctx.arc(cx, cy, Math.max(2, o.cell * 0.05), 0, Math.PI * 2);
    ctx.fill();
  }
  for (const f of level.fireflies) {
    if (f.taken) continue;
    const drift = Math.sin(nowMs / 560 + f.x * 1.7 + f.y) * o.cell * 0.07;
    const cx = o.x + (f.x + 0.5) * o.cell + drift;
    const cy = o.y + (f.y + 0.5) * o.cell + Math.cos(nowMs / 700 + f.x) * o.cell * 0.05;
    glow(ctx, cx, cy, o.cell * 0.46 * LOOK.fireflyGlow, 'rgba(255,220,120,0.55)');
    ctx.fillStyle = 'rgba(255,246,200,0.85)';
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(cx + s * o.cell * 0.10, cy - o.cell * 0.07, o.cell * 0.10, o.cell * 0.05, s * 0.6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = COLORS.goldBright;
    ctx.beginPath();
    ctx.arc(cx, cy, Math.max(3, o.cell * 0.09), 0, Math.PI * 2);
    ctx.fill();
  }
  for (const k of level.keys) {
    if (k.taken) continue;
    const cx = o.x + (k.x + 0.5) * o.cell;
    const cy = o.y + (k.y + 0.5) * o.cell + Math.sin(nowMs / 480 + k.x) * 2.5;
    glow(ctx, cx, cy, o.cell * 0.55, 'rgba(255,205,80,0.40)');
    drawKeyIcon(ctx, cx, cy, o.cell * 0.62);
  }
  for (const d of level.doors) {
    const mx = o.x + ((d.a.x + d.b.x) / 2 + 0.5) * o.cell;
    const my = o.y + ((d.a.y + d.b.y) / 2 + 0.5) * o.cell;
    const vertical = d.a.x !== d.b.x;
    const rattle = juice.doorRattle && juice.doorRattle.door === d && juice.nowMs < juice.doorRattle.until
      ? Math.sin(juice.nowMs / 18) * 2 : 0;
    ctx.save();
    ctx.translate(mx + (vertical ? rattle : 0), my + (vertical ? 0 : rattle));
    if (!vertical) ctx.rotate(Math.PI / 2);
    ctx.globalAlpha = d.open ? 0.38 : 1;
    const w = o.cell * 0.40, h = o.cell * 0.96;
    roundRect(ctx, -w / 2, -h / 2, w, h, 5, '#3a2708', COLORS.amberDoor);
    ctx.strokeStyle = COLORS.gold;
    ctx.lineWidth = Math.max(2.2, o.cell * 0.055);
    for (const f of [-0.3, 0, 0.3]) {
      ctx.beginPath();
      ctx.moveTo(-w / 2 + 3, f * h);
      ctx.lineTo(w / 2 - 3, f * h);
      ctx.stroke();
    }
    ctx.fillStyle = COLORS.goldBright;
    ctx.beginPath();
    ctx.arc(0, -o.cell * 0.06, Math.max(3.4, o.cell * 0.09), 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(-2, -o.cell * 0.02, 4, o.cell * 0.16);
    ctx.restore();
    ctx.globalAlpha = 1;
  }
}

function drawWren(ctx, world, o, nowMs, juice) {
  const cx = o.x + (world.player.fx + 0.5) * o.cell;
  const cy = o.y + (world.player.fy + 0.5) * o.cell;
  glow(ctx, cx, cy, o.cell * 1.55 * LOOK.lanternGlow, 'rgba(255,190,90,0.20)');
  const u = o.cell * 0.60 * LOOK.wrenScale;
  const squash = juice.nowMs < juice.squashUntil;
  const bob = world.slide ? Math.abs(Math.sin(nowMs / 60)) * u * 0.05 : Math.sin(nowMs / 520) * u * 0.02;
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.beginPath();
  ctx.ellipse(cx, cy + u * 0.52, u * 0.42, u * 0.13, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.save();
  ctx.translate(cx, cy - bob);
  ctx.scale(squash ? 1.15 : 1, squash ? 0.85 : 1);
  ctx.fillStyle = COLORS.cloak;
  ctx.beginPath();
  ctx.moveTo(-u * 0.40, u * 0.52);
  ctx.quadraticCurveTo(-u * 0.46, -u * 0.30, 0, -u * 0.52);
  ctx.quadraticCurveTo(u * 0.46, -u * 0.30, u * 0.40, u * 0.52);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#2a1650';
  ctx.lineWidth = Math.max(2, u * 0.06);
  ctx.stroke();
  ctx.fillStyle = COLORS.cloakDark;
  ctx.beginPath();
  ctx.arc(0, -u * 0.30, u * 0.30, Math.PI, 0);
  ctx.fill();
  ctx.fillStyle = '#f2c99a';
  ctx.beginPath();
  ctx.arc(0, -u * 0.24, u * 0.21, 0, Math.PI * 2);
  ctx.fill();
  const look = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[world.player.facing];
  ctx.fillStyle = '#241a12';
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(s * u * 0.08 + look[0] * u * 0.04, -u * 0.25 + look[1] * u * 0.04, u * 0.032, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = COLORS.gold;
  ctx.fillRect(-u * 0.20, -u * 0.04, u * 0.40, u * 0.10);
  // The lantern, held out toward the facing side.
  const lx = u * 0.52, ly = u * 0.16;
  glow(ctx, lx, ly, u * 0.85 * LOOK.lanternGlow * 0.62, 'rgba(255,205,100,0.55)');
  roundRect(ctx, lx - u * 0.13, ly - u * 0.17, u * 0.26, u * 0.34, 4, '#4a3208', COLORS.goldDeep);
  ctx.fillStyle = '#ffe9a8';
  ctx.beginPath();
  ctx.arc(lx, ly, u * 0.085, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  pillLabel(ctx, cx, cy - u * 0.86, 'WREN', 11, '#e8dcff');
  return { cx, cy };
}

function drawCompassArrow(ctx, world, o, nowMs) {
  if (nowMs >= world.compassUntil) return;
  const cx = o.x + (world.player.fx + 0.5) * o.cell;
  const cy = o.y + (world.player.fy + 0.5) * o.cell;
  const ex = o.x + (world.level.exit.x + 0.5) * o.cell;
  const ey = o.y + (world.level.exit.y + 0.5) * o.cell;
  const a = Math.atan2(ey - cy, ex - cx);
  const len = o.cell * 1.7;
  ctx.strokeStyle = COLORS.goldBright;
  ctx.fillStyle = COLORS.goldBright;
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx + Math.cos(a) * o.cell * 0.4, cy + Math.sin(a) * o.cell * 0.4);
  ctx.lineTo(cx + Math.cos(a) * len, cy + Math.sin(a) * len);
  ctx.stroke();
  const tipX = cx + Math.cos(a) * (len + 18), tipY = cy + Math.sin(a) * (len + 18);
  const baseX = cx + Math.cos(a) * (len - 6), baseY = cy + Math.sin(a) * (len - 6);
  const perpX = -Math.sin(a) * 10, perpY = Math.cos(a) * 10;
  ctx.beginPath();
  ctx.moveTo(tipX, tipY);
  ctx.lineTo(baseX + perpX, baseY + perpY);
  ctx.lineTo(baseX - perpX, baseY - perpY);
  ctx.closePath();
  ctx.fill();
}

function drawDeadEndTelegraph(ctx, world, o, nowMs) {
  if (world.screen !== 'play') return;
  const dir = DIRS.find((d) => d.name === world.player.facing);
  const { x, y } = world.player;
  if (world.level.walls[y * world.level.w + x] & dir.wall) return;
  const nx = x + dir.dx, ny = y + dir.dy;
  const degree = DIRS.filter((d) => !(world.level.walls[ny * world.level.w + nx] & d.wall)).length;
  if (degree !== 1 || (nx === world.level.exit.x && ny === world.level.exit.y)) return;
  const px = o.x + nx * o.cell, py = o.y + ny * o.cell;
  ctx.fillStyle = `rgba(4,10,8,${0.22 + Math.sin(nowMs / 300) * 0.06})`;
  ctx.fillRect(px, py, o.cell, o.cell);
}

function heart(ctx, cx, cy, size, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(cx, cy + size * 0.42);
  ctx.bezierCurveTo(cx - size * 0.85, cy - size * 0.05, cx - size * 0.42, cy - size * 0.72, cx, cy - size * 0.28);
  ctx.bezierCurveTo(cx + size * 0.42, cy - size * 0.72, cx + size * 0.85, cy - size * 0.05, cx, cy + size * 0.42);
  ctx.fill();
}

function wrapText(ctx, text, x, y, maxWidth, lineHeight, maxLines = 2) {
  const words = text.split(' ');
  let line = '', lines = 0;
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      ctx.fillText(line, x, y + lines * lineHeight);
      lines++;
      line = word;
      if (lines >= maxLines) return;
    } else line = test;
  }
  if (line && lines < maxLines) ctx.fillText(line, x, y + lines * lineHeight);
}

function drawHud(ctx, world, juice) {
  const x = HUD_BOX.x;
  ctx.fillStyle = COLORS.hudPanel;
  ctx.fillRect(906, 0, VIEW.w - 906, VIEW.h);
  ctx.strokeStyle = 'rgba(140,190,160,0.25)';
  ctx.beginPath();
  ctx.moveTo(906, 0);
  ctx.lineTo(906, VIEW.h);
  ctx.stroke();
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffe14d';
  ctx.font = font(800, 24);
  ctx.fillText('EMBER LANTERN MAZE', x, 34);
  ctx.fillStyle = COLORS.creamDim;
  ctx.font = font(600, 18);
  ctx.fillText(`Level ${world.levelIndex + 1}/3 · ${LEVELS[world.levelIndex].name}`, x, 58);
  // Four stat boxes: the run is timed, counted, scored, and has a par.
  const stat = (bx, by, label, value, color) => {
    roundRect(ctx, bx, by, 166, 50, 10, 'rgba(255,255,255,0.05)', 'rgba(140,190,160,0.30)');
    ctx.fillStyle = COLORS.creamDim;
    ctx.font = font(700, 13);
    ctx.fillText(label, bx + 12, by + 18);
    ctx.fillStyle = color;
    ctx.font = font(800, 27);
    ctx.fillText(value, bx + 12, by + 44);
  };
  stat(x, 66, 'TIME', formatTime(world.timeMs), COLORS.cream);
  stat(x + 176, 66, 'MOVES', String(world.moves), COLORS.cream);
  stat(x, 122, 'SCORE', String(scoreOf(world)), '#ffd76a');
  stat(x + 176, 122, 'PAR MOVES', String(LEVELS[world.levelIndex].par), '#9fe8b4');
  const pop = juice.nowMs < juice.heartPopUntil ? 1.35 : 1;
  for (let i = 0; i < 3; i++) {
    heart(ctx, x + 16 + i * 40, 194, 16 * (i === world.hearts ? pop : 1),
      i < world.hearts ? COLORS.heart : COLORS.heartEmpty);
  }
  ctx.fillStyle = '#ffd76a';
  ctx.font = font(700, 17);
  ctx.textAlign = 'right';
  const total = world.bankedFireflies + world.levelFireflies;
  ctx.fillText(`Fireflies ${world.levelFireflies}/${LEVELS[world.levelIndex].fireflies} · ${total}/${TOTAL_FIREFLIES}`, x + HUD_BOX.w, 201);
  ctx.textAlign = 'left';
  // Key slot + map progress.
  roundRect(ctx, x, 210, 166, 38, 10, 'rgba(255,255,255,0.04)',
    world.keysHeld ? COLORS.gold : 'rgba(160,190,170,0.35)');
  if (world.keysHeld) {
    drawKeyIcon(ctx, x + 30, 229, 26);
    ctx.fillStyle = '#ffe14d';
    ctx.font = font(800, 16);
    ctx.fillText(world.keysHeld > 1 ? `KEYS ×${world.keysHeld}` : 'BRASS KEY', x + 56, 235);
  } else {
    ctx.fillStyle = COLORS.creamDim;
    ctx.font = font(700, 14);
    ctx.textAlign = 'center';
    ctx.fillText('KEY SLOT', x + 83, 234);
    ctx.textAlign = 'left';
  }
  ctx.fillStyle = COLORS.cream;
  ctx.font = font(700, 17);
  ctx.fillText(`Map ${mapLitPercent(world)}% lit`, x + 180, 235);
  // Objective banner: the next thing worth doing, always visible.
  roundRect(ctx, x, 254, HUD_BOX.w, 34, 10, 'rgba(201,138,30,0.22)', COLORS.goldDeep);
  ctx.fillStyle = '#ffe9a8';
  ctx.font = font(800, 18);
  ctx.textAlign = 'center';
  ctx.fillText(`★ ${objectiveOf(world)}`, x + HUD_BOX.w / 2, 277);
  ctx.textAlign = 'left';
  // Compass button with its three pips.
  const b = BUTTONS.compass;
  const active = world.nowMs < world.compassUntil;
  roundRect(ctx, b.x, b.y, b.w, b.h, 12, active ? '#2c4a34' : '#1d3828',
    active ? COLORS.goldBright : 'rgba(140,190,160,0.4)');
  ctx.strokeStyle = COLORS.goldBright;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(b.x + 30, b.y + b.h / 2, 13, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = COLORS.goldBright;
  ctx.beginPath();
  ctx.moveTo(b.x + 30, b.y + b.h / 2 - 8);
  ctx.lineTo(b.x + 36, b.y + b.h / 2 + 6);
  ctx.lineTo(b.x + 24, b.y + b.h / 2 + 6);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = COLORS.cream;
  ctx.font = font(800, 19);
  ctx.fillText('COMPASS  (C)', b.x + 54, b.y + 28);
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.arc(b.x + b.w - 80 + i * 32, b.y + b.h / 2, 9.5, 0, Math.PI * 2);
    ctx.fillStyle = i < world.compassUses ? '#ffe14d' : 'rgba(255,255,255,0.16)';
    ctx.fill();
  }
  ctx.fillStyle = COLORS.creamDim;
  ctx.font = font(700, 14);
  ctx.fillText('MAP — FILLS AS YOU GO', x, 362);
  drawMinimap(ctx, world);
  ctx.fillStyle = 'rgba(205,191,164,0.85)';
  ctx.font = font(600, 13.5);
  ctx.fillText('★ Golden Gate   ● Wren   ● thorn   ◆ key', x, 568);
  ctx.fillStyle = COLORS.cream;
  ctx.font = font(600, 16.5);
  const hint = world.hint === 'Reach the Golden Gate'
    ? 'Fireflies +150 · thorns −1 heart, +5s' : world.hint;
  wrapText(ctx, hint, x, 594, HUD_BOX.w, 21, 1);
  // Pause / Restart / Mute button row.
  const smallBtn = (rect, label) => {
    roundRect(ctx, rect.x, rect.y, rect.w, rect.h, 10, '#1d3828', 'rgba(140,190,160,0.45)');
    ctx.fillStyle = COLORS.cream;
    ctx.font = font(800, 14);
    ctx.textAlign = 'center';
    ctx.fillText(label, rect.x + rect.w / 2, rect.y + 25);
    ctx.textAlign = 'left';
  };
  smallBtn(BUTTONS.pause, world.screen === 'paused' ? 'RESUME (P)' : 'PAUSE (P)');
  smallBtn(BUTTONS.restart, 'RESTART (R)');
  smallBtn(BUTTONS.mute, isMuted() ? 'UNMUTE (M)' : 'MUTE (M)');
  ctx.fillStyle = 'rgba(205,191,164,0.75)';
  ctx.font = font(600, 14);
  ctx.fillText('WASD move · Click to walk · C compass', x, 676);
  ctx.fillText('P pause · R restart · M mute', x, 698);
}

function drawPanel(ctx, world) {
  const cx = 460;
  roundRect(ctx, 140, 122, 640, 472, 22, COLORS.panel, COLORS.gold);
  ctx.textAlign = 'center';
  const button = (label) => {
    const b = BUTTONS.panel;
    roundRect(ctx, b.x, b.y, b.w, b.h, 14, '#c98a1e', COLORS.goldBright);
    ctx.fillStyle = '#2a1c04';
    ctx.font = font(800, 24);
    ctx.fillText(label, cx, b.y + 39);
  };
  if (world.screen === 'title') {
    ctx.fillStyle = '#ffe14d';
    ctx.font = font(900, 62);
    ctx.fillText('EMBER LANTERN', cx, 218);
    ctx.fillStyle = COLORS.cream;
    ctx.fillText('MAZE', cx, 282);
    ctx.font = font(600, 21);
    ctx.fillText('Guide Wren through the Ember Hedge to the Golden Gate.', cx, 330);
    ctx.fillStyle = COLORS.creamDim;
    ctx.font = font(600, 18);
    ctx.fillText('3 mazes · brass keys · thorn traps · a map that fills as you go', cx, 362);
    ctx.fillStyle = COLORS.cream;
    ctx.font = font(700, 20);
    ctx.fillText('WASD / arrows move · Click to walk', cx, 412);
    ctx.fillText('C compass · P pause · R restart · M mute', cx, 444);
    button('▶  START THE RUN');
    ctx.fillStyle = COLORS.creamDim;
    ctx.font = font(600, 17);
    ctx.fillText('Press Space or click to start', cx, 622);
  } else if (world.screen === 'paused') {
    ctx.fillStyle = COLORS.cream;
    ctx.font = font(900, 54);
    ctx.fillText('PAUSED', cx, 300);
    ctx.font = font(600, 20);
    ctx.fillText('The lantern waits. Press P or Space to keep walking.', cx, 352);
    button('▶  RESUME');
  } else if (world.screen === 'clear') {
    ctx.fillStyle = '#ffe14d';
    ctx.font = font(900, 52);
    ctx.fillText('GATE REACHED', cx, 232);
    ctx.fillStyle = COLORS.cream;
    ctx.font = font(600, 21);
    ctx.fillText(`Level ${world.levelIndex + 1} cleared — ${LEVELS[world.levelIndex + 1].name} waits ahead.`, cx, 282);
    statRows(ctx, world, cx);
    button(`▶  LEVEL ${world.levelIndex + 2}`);
    ctx.fillStyle = COLORS.creamDim;
    ctx.font = font(600, 17);
    ctx.fillText('Press Space to continue', cx, 622);
  } else if (world.screen === 'win') {
    ctx.fillStyle = '#ffe14d';
    ctx.font = font(900, 58);
    ctx.fillText('THE GATE OPENS', cx, 222);
    ctx.fillStyle = COLORS.cream;
    ctx.font = font(600, 21);
    ctx.fillText('Wren crosses the Ember Hedge. Run complete!', cx, 266);
    statRows(ctx, world, cx, true);
    if (world.best) {
      ctx.fillStyle = COLORS.creamDim;
      ctx.font = font(600, 17);
      ctx.fillText(`Best run this session: ${formatTime(world.best.timeMs)} · ${world.best.moves} moves · ${world.best.fireflies} fireflies`, cx, 498);
    }
    button('NEW MAZE');
    ctx.fillStyle = COLORS.creamDim;
    ctx.font = font(600, 17);
    ctx.fillText('Press Space for a new maze', cx, 622);
  } else if (world.screen === 'over') {
    ctx.fillStyle = '#ff8fa3';
    ctx.font = font(900, 54);
    ctx.fillText('THE THORNS WIN', cx, 252);
    ctx.fillStyle = COLORS.cream;
    ctx.font = font(600, 21);
    ctx.fillText('Wren retreats to the hedge edge, hearts refilled.', cx, 304);
    ctx.fillText('The clock keeps running — try the level again.', cx, 338);
    statRows(ctx, world, cx, false, 392);
    button('▶  TRY AGAIN');
    ctx.fillStyle = COLORS.creamDim;
    ctx.font = font(600, 17);
    ctx.fillText('Press Space to retry the level', cx, 622);
  }
}

function statRows(ctx, world, cx, final = false, startY = 330) {
  const rows = [
    [final ? 'Total time' : 'Time so far', formatTime(world.timeMs)],
    [final ? 'Total moves' : 'Moves so far', String(world.moves)],
    ['Fireflies', `${world.bankedFireflies + world.levelFireflies} / ${TOTAL_FIREFLIES}`],
    ['Hearts left', '♥'.repeat(Math.max(0, world.hearts)) || '—'],
  ];
  ctx.font = font(600, 21);
  rows.forEach(([label, value], i) => {
    const y = startY + i * 40;
    ctx.textAlign = 'left';
    ctx.fillStyle = COLORS.creamDim;
    ctx.fillText(label, cx - 190, y);
    ctx.textAlign = 'right';
    ctx.fillStyle = COLORS.cream;
    ctx.font = font(800, 23);
    ctx.fillText(value, cx + 190, y);
    ctx.font = font(600, 21);
  });
  ctx.textAlign = 'center';
}

export function cellCenterPx(world, cell) {
  const o = mazeOrigin(LEVELS[world.levelIndex]);
  return { x: o.x + (cell.x + 0.5) * o.cell, y: o.y + (cell.y + 0.5) * o.cell, cell: o.cell };
}

export function drawGame(ctx, world, juice, hoverPath = []) {
  ctx.fillStyle = COLORS.backdrop;
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  const o = mazeOrigin(LEVELS[world.levelIndex]);
  const shake = shakeOffset(juice);
  ctx.save();
  ctx.translate(MAZE_BOX.x + MAZE_BOX.w / 2 + shake.x, MAZE_BOX.y + MAZE_BOX.h / 2 + shake.y);
  ctx.scale(juice.zoom, juice.zoom);
  ctx.translate(-(MAZE_BOX.x + MAZE_BOX.w / 2), -(MAZE_BOX.y + MAZE_BOX.h / 2));
  roundRect(ctx, MAZE_BOX.x - 6, MAZE_BOX.y - 6, MAZE_BOX.w + 12, MAZE_BOX.h + 12, 16, '#0a1a12', 'rgba(120,190,150,0.35)');
  drawFloor(ctx, world, o);
  drawDeadEndTelegraph(ctx, world, o, world.nowMs);
  if (hoverPath.length) {
    ctx.fillStyle = 'rgba(255,225,120,0.75)';
    for (const c of hoverPath) {
      ctx.beginPath();
      ctx.arc(o.x + (c.x + 0.5) * o.cell, o.y + (c.y + 0.5) * o.cell, Math.max(3, o.cell * 0.09), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  drawHedge(ctx, world, o);
  drawGate(ctx, world, o, world.nowMs); // after hedge: arch never buried
  drawItems(ctx, world, o, world.nowMs, juice);
  drawLabels(ctx, world, o);
  drawWren(ctx, world, o, world.nowMs, juice);
  drawCompassArrow(ctx, world, o, world.nowMs);
  // Dusk vignette: edges fall away, the lantern-lit centre holds.
  const vg = ctx.createRadialGradient(460, 360, 300, 460, 360, 760);
  vg.addColorStop(0, 'rgba(6,18,12,0)');
  vg.addColorStop(1, 'rgba(6,18,12,0.34)');
  ctx.fillStyle = vg;
  ctx.fillRect(MAZE_BOX.x - 6, MAZE_BOX.y - 6, MAZE_BOX.w + 12, MAZE_BOX.h + 12);
  ctx.restore();
  if (juice.flashGold > 0) {
    ctx.fillStyle = `rgba(255,205,90,${juice.flashGold * 0.16})`;
    ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  }
  if (juice.flashRed > 0 || world.screen === 'over') {
    const a = Math.max(juice.flashRed * 0.22, world.screen === 'over' ? 0.16 : 0);
    const g = ctx.createRadialGradient(460, 360, 240, 460, 360, 720);
    g.addColorStop(0, 'rgba(160,20,40,0)');
    g.addColorStop(1, `rgba(160,20,40,${a})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  }
  drawHud(ctx, world, juice);
  if (world.screen !== 'play') drawPanel(ctx, world);
}
