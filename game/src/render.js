// All drawing: the hedge maze, Wren, the Golden Gate, HUD panels and the
// title / clear / win / run-over screens. Canvas code only, no image files.

import {
  ACTION_BUTTON, COLOURS, COMPASS_BUTTON, LEVELS, MAZE_BOX, PANEL,
  TOTAL_FIREFLIES, VIEW, formatTime,
} from './config.js';
import { cellKey } from './maze.js';
import { drawMinimap, mapFillFraction } from './minimap.js';
import { cellHash } from './random.js';

export function mazeGeometry(maze) {
  const cell = Math.min(MAZE_BOX.w / maze.cols, MAZE_BOX.h / maze.rows);
  return {
    cell,
    originX: MAZE_BOX.x + (MAZE_BOX.w - cell * maze.cols) / 2,
    originY: MAZE_BOX.y + (MAZE_BOX.h - cell * maze.rows) / 2,
    width: cell * maze.cols,
    height: cell * maze.rows,
  };
}

export function cellCenter(geo, x, y) {
  return { x: geo.originX + (x + 0.5) * geo.cell, y: geo.originY + (y + 0.5) * geo.cell, cell: geo.cell };
}

export function cellAtPixel(geo, maze, px, py) {
  const x = Math.floor((px - geo.originX) / geo.cell);
  const y = Math.floor((py - geo.originY) / geo.cell);
  if (x < 0 || y < 0 || x >= maze.cols || y >= maze.rows) return null;
  return { x, y };
}

function text(ctx, value, x, y, { size = 20, colour = COLOURS.text, weight = 600, align = 'left' } = {}) {
  ctx.save();
  ctx.font = `${weight} ${size}px system-ui, sans-serif`;
  ctx.fillStyle = colour;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(value, x, y);
  ctx.restore();
}

function wrapText(ctx, value, x, y, maxWidth, lineHeight, options) {
  const words = value.split(' ');
  let line = '';
  let cursorY = y;
  for (const word of words) {
    const trial = line ? `${line} ${word}` : word;
    ctx.save();
    ctx.font = `${options.weight || 600} ${options.size || 20}px system-ui, sans-serif`;
    const tooWide = ctx.measureText(trial).width > maxWidth;
    ctx.restore();
    if (tooWide && line) {
      text(ctx, line, x, cursorY, options);
      line = word;
      cursorY += lineHeight;
    } else {
      line = trial;
    }
  }
  if (line) text(ctx, line, x, cursorY, options);
  return cursorY;
}

function drawFloors(ctx, world, geo) {
  const { maze } = world;
  const deadEnd = world.screen === 'play' ? world.facingDeadEnd() : null;
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      const key = cellKey(x, y);
      let colour = COLOURS.floorUnseen;
      if (world.visited.has(key)) colour = cellHash(x, y) > 0.5 ? COLOURS.floorVisited : '#43371f';
      else if (world.seen.has(key)) colour = COLOURS.floorSeen;
      ctx.fillStyle = colour;
      ctx.fillRect(geo.originX + x * geo.cell, geo.originY + y * geo.cell, geo.cell + 1, geo.cell + 1);
      if (world.visited.has(key)) {
        ctx.strokeStyle = 'rgba(255,201,77,0.16)';
        ctx.lineWidth = 1;
        ctx.strokeRect(geo.originX + x * geo.cell + 2, geo.originY + y * geo.cell + 2, geo.cell - 4, geo.cell - 4);
      }
    }
  }
  if (deadEnd) {
    const pulse = 0.16 + 0.1 * Math.sin(world.simTime * 5);
    ctx.fillStyle = `rgba(6,10,14,${pulse + 0.18})`;
    ctx.fillRect(geo.originX + deadEnd.x * geo.cell, geo.originY + deadEnd.y * geo.cell, geo.cell, geo.cell);
    const centre = cellCenter(geo, deadEnd.x, deadEnd.y);
    text(ctx, 'dead end', centre.x, centre.y, {
      size: Math.max(11, geo.cell * 0.3), colour: 'rgba(243,234,210,0.55)', align: 'center', weight: 700,
    });
  }
}

function wallSegment(ctx, x1, y1, x2, y2, thickness) {
  ctx.lineCap = 'round';
  ctx.strokeStyle = COLOURS.hedgeDark;
  ctx.lineWidth = thickness + 4;
  ctx.beginPath(); ctx.moveTo(x1, y1 + 3); ctx.lineTo(x2, y2 + 3); ctx.stroke();
  ctx.strokeStyle = COLOURS.hedge;
  ctx.lineWidth = thickness;
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
  ctx.strokeStyle = COLOURS.hedgeTop;
  ctx.lineWidth = Math.max(2.5, thickness * 0.34);
  ctx.beginPath(); ctx.moveTo(x1, y1 - thickness * 0.24); ctx.lineTo(x2, y2 - thickness * 0.24); ctx.stroke();
}

function drawHedges(ctx, world, geo) {
  const { maze } = world;
  const thickness = Math.max(9, Math.min(17, geo.cell * 0.3));
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      const cell = maze.cells[y][x];
      const left = geo.originX + x * geo.cell;
      const top = geo.originY + y * geo.cell;
      if (cell.walls.n) wallSegment(ctx, left, top, left + geo.cell, top, thickness);
      if (cell.walls.w) wallSegment(ctx, left, top, left, top + geo.cell, thickness);
      if (x === maze.cols - 1 && cell.walls.e) wallSegment(ctx, left + geo.cell, top, left + geo.cell, top + geo.cell, thickness);
      if (y === maze.rows - 1 && cell.walls.s) wallSegment(ctx, left, top + geo.cell, left + geo.cell, top + geo.cell, thickness);
    }
  }
}

function drawThorns(ctx, world, geo) {
  for (const key of world.maze.thorns) {
    const [x, y] = key.split(',').map(Number);
    const centre = cellCenter(geo, x, y);
    const r = geo.cell * 0.34;
    ctx.save();
    ctx.fillStyle = 'rgba(90,18,28,0.85)';
    ctx.beginPath(); ctx.arc(centre.x, centre.y, r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = COLOURS.thornTip;
    ctx.lineWidth = Math.max(2, geo.cell * 0.055);
    ctx.lineCap = 'round';
    for (let i = 0; i < 8; i++) {
      const angle = (i / 8) * Math.PI * 2 + cellHash(x, y, 3) * 0.6;
      ctx.beginPath();
      ctx.moveTo(centre.x + Math.cos(angle) * r * 0.25, centre.y + Math.sin(angle) * r * 0.25);
      ctx.lineTo(centre.x + Math.cos(angle) * r * 1.12, centre.y + Math.sin(angle) * r * 1.12);
      ctx.stroke();
    }
    ctx.fillStyle = COLOURS.thorn;
    ctx.beginPath(); ctx.arc(centre.x, centre.y, r * 0.34, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
}

function drawKeyIcon(ctx, cx, cy, scale, colour = COLOURS.gold) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-0.6);
  ctx.strokeStyle = colour;
  ctx.lineWidth = Math.max(2.5, scale * 0.16);
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(-scale * 0.42, 0, scale * 0.34, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-scale * 0.1, 0);
  ctx.lineTo(scale * 0.72, 0);
  ctx.moveTo(scale * 0.42, 0); ctx.lineTo(scale * 0.42, scale * 0.34);
  ctx.moveTo(scale * 0.72, 0); ctx.lineTo(scale * 0.72, scale * 0.44);
  ctx.stroke();
  ctx.restore();
}

function drawKeysAndFireflies(ctx, world, geo) {
  for (const keyItem of world.maze.keys) {
    if (keyItem.taken) continue;
    const centre = cellCenter(geo, keyItem.x, keyItem.y);
    const bob = Math.sin(world.simTime * 3 + keyItem.id) * geo.cell * 0.05;
    const glow = ctx.createRadialGradient(centre.x, centre.y, 2, centre.x, centre.y, geo.cell * 0.62);
    glow.addColorStop(0, 'rgba(255,201,77,0.5)');
    glow.addColorStop(1, 'rgba(255,201,77,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(centre.x, centre.y, geo.cell * 0.62, 0, Math.PI * 2); ctx.fill();
    drawKeyIcon(ctx, centre.x, centre.y + bob, geo.cell * 0.52);
  }
  for (const fly of world.maze.fireflies) {
    if (fly.taken) continue;
    const centre = cellCenter(geo, fly.x, fly.y);
    const phase = cellHash(fly.x, fly.y, 7) * Math.PI * 2;
    const dx = Math.sin(world.simTime * 1.7 + phase) * geo.cell * 0.18;
    const dy = Math.cos(world.simTime * 2.3 + phase) * geo.cell * 0.14;
    const glow = ctx.createRadialGradient(centre.x + dx, centre.y + dy, 1, centre.x + dx, centre.y + dy, geo.cell * 0.42);
    glow.addColorStop(0, 'rgba(255,233,168,0.95)');
    glow.addColorStop(0.35, 'rgba(255,201,77,0.45)');
    glow.addColorStop(1, 'rgba(255,201,77,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(centre.x + dx, centre.y + dy, geo.cell * 0.42, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = COLOURS.goldBright;
    ctx.beginPath(); ctx.arc(centre.x + dx, centre.y + dy, Math.max(2.6, geo.cell * 0.09), 0, Math.PI * 2); ctx.fill();
  }
}

function drawGoldenGate(ctx, world, geo) {
  const centre = cellCenter(geo, world.maze.exit.x, world.maze.exit.y);
  const pulse = 0.72 + 0.28 * Math.sin(world.simTime * 3.2);
  const flare = world.compassActive ? 1.7 : 1;
  // Beacon column of light so the way out is findable from anywhere.
  const beam = ctx.createLinearGradient(0, geo.originY, 0, centre.y);
  beam.addColorStop(0, 'rgba(255,201,77,0)');
  beam.addColorStop(1, `rgba(255,201,77,${0.34 * pulse * flare})`);
  ctx.fillStyle = beam;
  const beamWidth = geo.cell * 0.72 * flare;
  ctx.fillRect(centre.x - beamWidth / 2, geo.originY, beamWidth, centre.y - geo.originY);

  const glow = ctx.createRadialGradient(centre.x, centre.y, 2, centre.x, centre.y, geo.cell * 1.25);
  glow.addColorStop(0, `rgba(255,233,168,${0.75 * pulse})`);
  glow.addColorStop(1, 'rgba(255,201,77,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(centre.x, centre.y, geo.cell * 1.25, 0, Math.PI * 2); ctx.fill();

  const w = geo.cell * 0.78;
  const h = geo.cell * 0.94;
  ctx.save();
  ctx.strokeStyle = COLOURS.gold;
  ctx.lineWidth = Math.max(4, geo.cell * 0.13);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(centre.x - w / 2, centre.y + h / 2);
  ctx.lineTo(centre.x - w / 2, centre.y - h * 0.12);
  ctx.arc(centre.x, centre.y - h * 0.12, w / 2, Math.PI, 0);
  ctx.lineTo(centre.x + w / 2, centre.y + h / 2);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,233,168,0.9)';
  ctx.lineWidth = Math.max(2, geo.cell * 0.05);
  for (const offset of [-0.22, 0, 0.22]) {
    ctx.beginPath();
    ctx.moveTo(centre.x + w * offset, centre.y - h * 0.42);
    ctx.lineTo(centre.x + w * offset, centre.y + h / 2);
    ctx.stroke();
  }
  ctx.fillStyle = COLOURS.goldBright;
  ctx.beginPath(); ctx.arc(centre.x, centre.y - h * 0.52, Math.max(3.5, geo.cell * 0.11), 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  text(ctx, 'GATE', Math.min(centre.x, geo.originX + geo.width - geo.cell * 0.55),
    centre.y + h / 2 + Math.max(9, geo.cell * 0.24), {
    size: Math.max(11, geo.cell * 0.3), colour: COLOURS.gold, align: 'center', weight: 800,
  });
}

function drawDoors(ctx, world, geo) {
  for (const door of world.maze.doors) {
    const a = cellCenter(geo, door.ax, door.ay);
    const b = cellCenter(geo, door.bx, door.by);
    const vertical = door.ax !== door.bx;
    const rattle = door.rattle > 0 ? Math.sin(world.simTime * 70) * 2.2 * door.rattle : 0;
    const cx = (a.x + b.x) / 2 + (vertical ? rattle : 0);
    const cy = (a.y + b.y) / 2 + (vertical ? 0 : rattle);
    const span = geo.cell * 1.0;
    const depth = geo.cell * 0.46;
    ctx.save();
    ctx.translate(cx, cy);
    if (!vertical) ctx.rotate(Math.PI / 2);
    if (door.open) {
      // Two amber panels swung wide, gold frame still standing in the gap.
      ctx.fillStyle = COLOURS.amberDoor;
      ctx.strokeStyle = COLOURS.goldBright;
      ctx.lineWidth = Math.max(2, geo.cell * 0.05);
      for (const side of [-1, 1]) {
        ctx.save();
        ctx.translate(0, side * span / 2);
        ctx.rotate(side * 0.85);
        ctx.beginPath(); ctx.roundRect(-depth / 2, side < 0 ? 0 : -span / 2, depth, span / 2, 4);
        ctx.fill(); ctx.stroke();
        ctx.restore();
      }
      ctx.strokeStyle = COLOURS.gold;
      ctx.lineWidth = Math.max(3, geo.cell * 0.08);
      ctx.strokeRect(-depth / 2, -span / 2, depth, span);
      text(ctx, 'OPEN', 0, 0, { size: Math.max(11, geo.cell * 0.3), colour: COLOURS.goldBright, align: 'center', weight: 800 });
    } else {
      ctx.fillStyle = '#6e4a16';
      ctx.beginPath(); ctx.roundRect(-depth / 2, -span / 2, depth, span, 5); ctx.fill();
      ctx.strokeStyle = COLOURS.gold;
      ctx.lineWidth = Math.max(2.5, geo.cell * 0.07);
      for (const offset of [-0.32, -0.11, 0.11, 0.32]) {
        ctx.beginPath();
        ctx.moveTo(offset * span * 0.42, -span / 2 + 3);
        ctx.lineTo(offset * span * 0.42, span / 2 - 3);
        ctx.stroke();
      }
      ctx.strokeStyle = '#3d2a0c';
      ctx.lineWidth = Math.max(3, geo.cell * 0.09);
      ctx.beginPath(); ctx.moveTo(-depth / 2, -span * 0.28); ctx.lineTo(depth / 2, -span * 0.28); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-depth / 2, span * 0.28); ctx.lineTo(depth / 2, span * 0.28); ctx.stroke();
      // Keyhole plate in the middle.
      ctx.fillStyle = COLOURS.goldBright;
      ctx.beginPath(); ctx.arc(0, -geo.cell * 0.06, Math.max(3.4, geo.cell * 0.1), 0, Math.PI * 2); ctx.fill();
      ctx.fillRect(-Math.max(1.6, geo.cell * 0.04), -geo.cell * 0.06, Math.max(3.2, geo.cell * 0.08), geo.cell * 0.2);
    }
    ctx.restore();
  }
}

function drawWren(ctx, world, geo, juice) {
  const centre = cellCenter(geo, world.renderPos.x, world.renderPos.y);
  const cell = geo.cell;
  // Lantern light spilling over the hedge.
  const glow = ctx.createRadialGradient(centre.x, centre.y, 4, centre.x, centre.y, cell * 2.15);
  glow.addColorStop(0, 'rgba(255,190,90,0.34)');
  glow.addColorStop(0.55, 'rgba(255,170,70,0.13)');
  glow.addColorStop(1, 'rgba(255,170,70,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(centre.x, centre.y, cell * 2.15, 0, Math.PI * 2); ctx.fill();

  const bob = world.slide ? Math.abs(Math.sin(world.slide.t * Math.PI)) * cell * 0.07 : Math.sin(world.simTime * 2.4) * cell * 0.02;
  const squashX = 1 + juice.squash * 0.16;
  const squashY = 1 - juice.squash * 0.16;
  ctx.save();
  ctx.translate(centre.x, centre.y + cell * 0.34);
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath(); ctx.ellipse(0, 0, cell * 0.3, cell * 0.1, 0, 0, Math.PI * 2); ctx.fill();
  ctx.scale(squashX, squashY);
  ctx.translate(0, -bob);
  // Cloak.
  ctx.fillStyle = COLOURS.cloak;
  ctx.beginPath();
  ctx.moveTo(-cell * 0.3, 0);
  ctx.quadraticCurveTo(-cell * 0.34, -cell * 0.52, 0, -cell * 0.62);
  ctx.quadraticCurveTo(cell * 0.34, -cell * 0.52, cell * 0.3, 0);
  ctx.quadraticCurveTo(0, cell * 0.1, -cell * 0.3, 0);
  ctx.fill();
  ctx.fillStyle = COLOURS.cloakDark;
  ctx.beginPath();
  ctx.moveTo(-cell * 0.3, 0);
  ctx.quadraticCurveTo(0, -cell * 0.18, cell * 0.3, 0);
  ctx.quadraticCurveTo(0, cell * 0.1, -cell * 0.3, 0);
  ctx.fill();
  // Hood and face, eyes toward the facing direction.
  ctx.fillStyle = COLOURS.cloakDark;
  ctx.beginPath(); ctx.arc(0, -cell * 0.56, cell * 0.27, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = COLOURS.skin;
  ctx.beginPath(); ctx.arc(0, -cell * 0.52, cell * 0.19, 0, Math.PI * 2); ctx.fill();
  const look = { north: [0, -1], south: [0, 1], east: [1, 0], west: [-1, 0] }[world.facing];
  ctx.fillStyle = '#2b2118';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(side * cell * 0.07 + look[0] * cell * 0.045, -cell * 0.54 + look[1] * cell * 0.04,
      Math.max(1.8, cell * 0.035), 0, Math.PI * 2);
    ctx.fill();
  }
  // The lantern, held out to one side with a living flame.
  const lx = cell * 0.38;
  const ly = -cell * 0.3 + Math.sin(world.simTime * 3.1) * cell * 0.02;
  ctx.strokeStyle = '#3d2a0c';
  ctx.lineWidth = Math.max(2, cell * 0.045);
  ctx.beginPath(); ctx.moveTo(cell * 0.2, -cell * 0.42); ctx.lineTo(lx, ly - cell * 0.16); ctx.stroke();
  ctx.fillStyle = '#54380f';
  ctx.beginPath(); ctx.roundRect(lx - cell * 0.11, ly - cell * 0.16, cell * 0.22, cell * 0.3, 3); ctx.fill();
  const flame = 0.8 + 0.2 * Math.sin(world.simTime * 9);
  ctx.fillStyle = COLOURS.goldBright;
  ctx.beginPath(); ctx.ellipse(lx, ly, cell * 0.055 * flame, cell * 0.09 * flame, 0, 0, Math.PI * 2); ctx.fill();
  ctx.restore();

  if (world.compassActive) drawCompassArrow(ctx, world, geo, centre);
}

function drawCompassArrow(ctx, world, geo, centre) {
  const exit = cellCenter(geo, world.maze.exit.x, world.maze.exit.y);
  const angle = Math.atan2(exit.y - centre.y, exit.x - centre.x);
  const length = geo.cell * 1.7 * (1 + 0.08 * Math.sin(world.simTime * 6));
  const tipX = centre.x + Math.cos(angle) * length;
  const tipY = centre.y + Math.sin(angle) * length;
  ctx.save();
  ctx.strokeStyle = COLOURS.gold;
  ctx.fillStyle = COLOURS.gold;
  ctx.lineWidth = Math.max(4, geo.cell * 0.11);
  ctx.lineCap = 'round';
  ctx.shadowColor = 'rgba(255,201,77,0.9)';
  ctx.shadowBlur = 14;
  ctx.beginPath();
  ctx.moveTo(centre.x + Math.cos(angle) * geo.cell * 0.55, centre.y + Math.sin(angle) * geo.cell * 0.55);
  ctx.lineTo(tipX, tipY);
  ctx.stroke();
  ctx.translate(tipX, tipY);
  ctx.rotate(angle);
  ctx.beginPath();
  ctx.moveTo(geo.cell * 0.34, 0);
  ctx.lineTo(-geo.cell * 0.12, -geo.cell * 0.2);
  ctx.lineTo(-geo.cell * 0.12, geo.cell * 0.2);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawHeart(ctx, cx, cy, size, filled, pop = 0) {
  const s = size * (1 + pop * 0.35);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(s / 20, s / 20);
  ctx.fillStyle = filled ? COLOURS.heart : COLOURS.heartLost;
  ctx.beginPath();
  ctx.moveTo(0, 7);
  ctx.bezierCurveTo(-13, -3, -8, -13, 0, -6);
  ctx.bezierCurveTo(8, -13, 13, -3, 0, 7);
  ctx.fill();
  ctx.restore();
}

function drawHud(ctx, world, juice, ui) {
  ctx.fillStyle = COLOURS.panel;
  ctx.fillRect(PANEL.x, 0, PANEL.w, VIEW.height);
  ctx.fillStyle = COLOURS.panelEdge;
  ctx.fillRect(PANEL.x, 0, 3, VIEW.height);
  const left = PANEL.x + 24;

  text(ctx, 'EMBER LANTERN MAZE', left, 42, { size: 25, colour: COLOURS.gold, weight: 800 });
  text(ctx, `Level ${world.levelIndex + 1}/3 · ${world.level.name}`, left, 74, { size: 20, colour: COLOURS.textDim });

  text(ctx, 'TIME', left, 112, { size: 15, colour: COLOURS.textDim, weight: 800 });
  text(ctx, formatTime(world.timer), left, 148, { size: 42, weight: 800 });
  text(ctx, 'MOVES', left + 160, 112, { size: 15, colour: COLOURS.textDim, weight: 800 });
  text(ctx, String(world.moves), left + 160, 148, { size: 42, weight: 800 });

  for (let i = 0; i < 3; i++) {
    drawHeart(ctx, left + 18 + i * 42, 196, 30, i < world.hearts, i === world.hearts ? juice.heartPop : 0);
  }
  text(ctx, `Fireflies ${world.levelFireflies}/${world.level.fireflies} · ${world.firefliesTotal}/${TOTAL_FIREFLIES}`,
    left + 140, 196, { size: 19, colour: COLOURS.goldBright });

  // Key slot.
  ctx.save();
  ctx.strokeStyle = COLOURS.panelEdge;
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.roundRect(left, 224, 168, 52, 10); ctx.stroke();
  ctx.restore();
  if (world.keysHeld.size > 0) {
    drawKeyIcon(ctx, left + 40, 250, 30);
    text(ctx, 'BRASS KEY', left + 74, 250, { size: 17, colour: COLOURS.gold, weight: 800 });
  } else {
    text(ctx, 'KEY SLOT', left + 84, 250, { size: 16, colour: COLOURS.textDim, align: 'center', weight: 700 });
  }
  text(ctx, `Map ${Math.round(mapFillFraction(world) * 100)}% lit`, left + 184, 250,
    { size: 19, colour: COLOURS.textDim });

  // Compass button with its three pips.
  const btn = COMPASS_BUTTON;
  ctx.save();
  ctx.fillStyle = world.compassUses > 0 ? '#274436' : '#1a2620';
  ctx.strokeStyle = world.compassActive ? COLOURS.gold : COLOURS.panelEdge;
  ctx.lineWidth = world.compassActive ? 3 : 2;
  ctx.beginPath(); ctx.roundRect(btn.x, btn.y, btn.w, btn.h, 12); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = COLOURS.gold;
  ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.arc(btn.x + 34, btn.y + btn.h / 2, 14, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = COLOURS.gold;
  ctx.beginPath();
  ctx.moveTo(btn.x + 34, btn.y + btn.h / 2 - 11);
  ctx.lineTo(btn.x + 40, btn.y + btn.h / 2 + 6);
  ctx.lineTo(btn.x + 28, btn.y + btn.h / 2 + 6);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  text(ctx, 'COMPASS  (C)', btn.x + 62, btn.y + btn.h / 2, { size: 21, weight: 800 });
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = i < world.compassUses ? COLOURS.gold : '#3a4a40';
    ctx.beginPath();
    ctx.arc(btn.x + btn.w - 78 + i * 30, btn.y + btn.h / 2, 9, 0, Math.PI * 2);
    ctx.fill();
  }

  text(ctx, 'MAP — FILLS AS YOU GO', left, 372, { size: 16, colour: COLOURS.textDim, weight: 800 });
  drawMinimap(ctx, world, { x: left + 6, y: 392, w: 300, h: 178 });

  text(ctx, 'Reach the Golden Gate', left, 604, { size: 22, colour: COLOURS.goldBright, weight: 800 });
  wrapText(ctx, world.hint, left, 636, 312, 25, { size: 19, colour: COLOURS.text });
  text(ctx, ui.muted ? 'WASD move · Click walk · P pause · M unmute' : 'WASD move · Click walk · P pause · M mute',
    left, 692, { size: 15, colour: COLOURS.textDim });
}

function panelBox(ctx, width = 640, height = 440) {
  const x = 460 - width / 2;
  const y = 360 - height / 2;
  ctx.save();
  ctx.fillStyle = 'rgba(9,18,15,0.88)';
  ctx.strokeStyle = COLOURS.gold;
  ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.roundRect(x, y, width, height, 22); ctx.fill(); ctx.stroke();
  ctx.restore();
  return { x, y, width, height };
}

function actionButton(ctx, label) {
  const btn = ACTION_BUTTON;
  ctx.save();
  ctx.fillStyle = '#b97e2c';
  ctx.strokeStyle = COLOURS.goldBright;
  ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.roundRect(btn.x, btn.y, btn.w, btn.h, 14); ctx.fill(); ctx.stroke();
  ctx.restore();
  text(ctx, label, btn.x + btn.w / 2, btn.y + btn.h / 2 + 1,
    { size: 24, colour: '#1c1406', align: 'center', weight: 800 });
}

function statLine(ctx, y, label, value) {
  text(ctx, label, 460 - 190, y, { size: 22, colour: COLOURS.textDim });
  text(ctx, value, 460 + 190, y, { size: 26, align: 'right', weight: 800 });
}

function drawScreens(ctx, world) {
  if (world.screen === 'title') {
    panelBox(ctx, 660, 452);
    text(ctx, 'EMBER LANTERN', 460, 196, { size: 62, colour: COLOURS.gold, align: 'center', weight: 800 });
    text(ctx, 'MAZE', 460, 258, { size: 62, colour: COLOURS.text, align: 'center', weight: 800 });
    text(ctx, 'Guide Wren through the Ember Hedge to the Golden Gate.', 460, 316,
      { size: 22, align: 'center' });
    text(ctx, '3 mazes · brass keys · thorn traps · a map that fills as you go', 460, 352,
      { size: 19, colour: COLOURS.textDim, align: 'center' });
    text(ctx, 'WASD / arrows move · Click to walk', 460, 404, { size: 22, align: 'center', weight: 700 });
    text(ctx, 'C compass · P pause · M mute', 460, 438, { size: 22, align: 'center', weight: 700 });
    actionButton(ctx, '▶  START THE RUN');
    text(ctx, 'Press Space or click to start', 460, 606, { size: 18, colour: COLOURS.textDim, align: 'center' });
  } else if (world.screen === 'paused') {
    panelBox(ctx, 520, 330);
    text(ctx, 'PAUSED', 460, 262, { size: 54, colour: COLOURS.gold, align: 'center', weight: 800 });
    text(ctx, 'The lantern waits. The timer is stopped.', 460, 330, { size: 21, align: 'center' });
    actionButton(ctx, 'RESUME');
    text(ctx, 'Press P, Esc or Space', 460, 606, { size: 18, colour: COLOURS.textDim, align: 'center' });
  } else if (world.screen === 'clear') {
    panelBox(ctx, 600, 452);
    text(ctx, 'GATE REACHED', 460, 204, { size: 52, colour: COLOURS.gold, align: 'center', weight: 800 });
    text(ctx, `Level ${world.levelIndex + 1} clear — next: ${LEVELS[world.levelIndex + 1].name}`, 460, 262,
      { size: 22, align: 'center' });
    statLine(ctx, 326, 'Time so far', formatTime(world.timer));
    statLine(ctx, 374, 'Moves', String(world.moves));
    statLine(ctx, 422, 'Fireflies', `${world.firefliesTotal} / ${TOTAL_FIREFLIES}`);
    actionButton(ctx, 'CONTINUE  →');
    text(ctx, 'Press Space to continue', 460, 606, { size: 18, colour: COLOURS.textDim, align: 'center' });
  } else if (world.screen === 'win') {
    panelBox(ctx, 640, 452);
    text(ctx, 'THE GATE OPENS', 460, 204, { size: 56, colour: COLOURS.gold, align: 'center', weight: 800 });
    text(ctx, 'Wren crosses the Ember Hedge. Run complete!', 460, 262, { size: 22, align: 'center' });
    statLine(ctx, 318, 'Total time', formatTime(world.timer));
    statLine(ctx, 362, 'Total moves', String(world.moves));
    statLine(ctx, 406, 'Fireflies', `${world.firefliesTotal} / ${TOTAL_FIREFLIES}`);
    statLine(ctx, 450, 'Hearts left', '♥'.repeat(Math.max(0, world.hearts)) || '—');
    if (world.best) {
      text(ctx, `Best run this session: ${formatTime(world.best.time)} · ${world.best.moves} moves · ${world.best.fireflies} fireflies`,
        460, 492, { size: 18, colour: COLOURS.textDim, align: 'center' });
    }
    actionButton(ctx, 'NEW MAZE');
    text(ctx, 'Press Space for a new maze', 460, 606, { size: 18, colour: COLOURS.textDim, align: 'center' });
  } else if (world.screen === 'over') {
    panelBox(ctx, 600, 420);
    text(ctx, 'THE THORNS WIN', 460, 226, { size: 52, colour: COLOURS.heart, align: 'center', weight: 800 });
    text(ctx, 'The hedge closes over the lantern light…', 460, 292, { size: 22, align: 'center' });
    statLine(ctx, 356, 'Time', formatTime(world.timer));
    statLine(ctx, 404, 'Moves', String(world.moves));
    actionButton(ctx, 'RETRY LEVEL');
    text(ctx, 'Hearts refilled — the timer keeps running', 460, 606,
      { size: 18, colour: COLOURS.textDim, align: 'center' });
  }
}

export function drawGame(ctx, world, juice, ui = {}) {
  const geo = mazeGeometry(world.maze);
  const backdrop = ctx.createLinearGradient(0, 0, 0, VIEW.height);
  backdrop.addColorStop(0, '#0d1a16');
  backdrop.addColorStop(1, COLOURS.backdrop);
  ctx.fillStyle = backdrop;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);

  const shake = juice.shakeOffset();
  const zoom = 1 + juice.zoomPunch * 0.03;
  ctx.save();
  ctx.translate(460 + shake.x, 360 + shake.y);
  ctx.scale(zoom, zoom);
  ctx.translate(-460, -360);

  // Maze ground and frame.
  ctx.fillStyle = '#0e1a15';
  ctx.beginPath();
  ctx.roundRect(geo.originX - 14, geo.originY - 14, geo.width + 28, geo.height + 28, 18);
  ctx.fill();
  drawFloors(ctx, world, geo);
  drawThorns(ctx, world, geo);
  drawKeysAndFireflies(ctx, world, geo);
  drawGoldenGate(ctx, world, geo);
  drawHedges(ctx, world, geo);
  drawDoors(ctx, world, geo);

  if (ui.hoverPath && ui.hoverPath.length) {
    ctx.fillStyle = 'rgba(255,201,77,0.85)';
    for (const cell of ui.hoverPath) {
      const centre = cellCenter(geo, cell.x, cell.y);
      ctx.beginPath(); ctx.arc(centre.x, centre.y, Math.max(3, geo.cell * 0.11), 0, Math.PI * 2); ctx.fill();
    }
  }
  drawWren(ctx, world, geo, juice);

  // Dusk vignette: edges fall dark, the lantern keeps the middle readable.
  const centre = cellCenter(geo, world.renderPos.x, world.renderPos.y);
  const dusk = ctx.createRadialGradient(centre.x, centre.y, geo.cell * 2.4, centre.x, centre.y, 640);
  dusk.addColorStop(0, 'rgba(4,8,10,0)');
  dusk.addColorStop(1, 'rgba(4,8,10,0.42)');
  ctx.fillStyle = dusk;
  ctx.fillRect(MAZE_BOX.x - 10, MAZE_BOX.y - 10, MAZE_BOX.w + 20, MAZE_BOX.h + 20);
  ctx.restore();

  drawHud(ctx, world, juice, ui);
  juice.draw(ctx);
  drawScreens(ctx, world);

  if (juice.redFlash > 0 || world.screen === 'over') {
    const alpha = Math.max(juice.redFlash * 0.4, world.screen === 'over' ? 0.3 : 0);
    const vignette = ctx.createRadialGradient(640, 360, 300, 640, 360, 780);
    vignette.addColorStop(0, 'rgba(120,10,20,0)');
    vignette.addColorStop(1, `rgba(120,10,20,${alpha})`);
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  }
  if (juice.goldFlash > 0) {
    ctx.fillStyle = `rgba(255,201,77,${juice.goldFlash * 0.13})`;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  }
}
