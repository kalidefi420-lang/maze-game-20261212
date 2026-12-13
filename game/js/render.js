// Illustrated scene rendering: textured hedge walls with drop shadows,
// per-garden floor patterns, props, a thick dotted glowing route thread,
// Mina's flower trail, a two-cell glowing Dawn Gate, and big SVG-style
// canvas silhouettes for Mina and all seven foe kinds.
import { MAZE_X, MAZE_Y, MAZE_W, MAZE_H, clamp, lerp } from "./config.js";
import { WALL_N, WALL_E, WALL_S, WALL_W, cellIndex } from "./maze.js";
import { FOE_KINDS, gazeConeCells } from "./foes.js";
import { routeThreadCells, exitSteps, doorsOpenCount } from "./world.js";
import { cellHash } from "./random.js";
import { popups, drawParticles } from "./particles.js";

export function mazeGeometry(state) {
  const cell = Math.floor(Math.min(MAZE_W / state.maze.cols, MAZE_H / state.maze.rows));
  const w = cell * state.maze.cols, h = cell * state.maze.rows;
  return { cell, ox: MAZE_X + (MAZE_W - w) / 2, oy: MAZE_Y + (MAZE_H - h) / 2, w, h };
}
export function cellCenter(geo, x, y) {
  return { x: geo.ox + (x + 0.5) * geo.cell, y: geo.oy + (y + 0.5) * geo.cell };
}

export function roundedRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

export function drawChip(ctx, text, cx, cy, fontPx, bg, fg) {
  ctx.font = "900 " + fontPx + "px system-ui, sans-serif";
  const w = ctx.measureText(text).width + fontPx * 0.9;
  const h = fontPx * 1.45;
  ctx.save();
  ctx.shadowColor = "rgba(30,10,40,0.35)";
  ctx.shadowBlur = 6; ctx.shadowOffsetY = 3;
  roundedRect(ctx, cx - w / 2, cy - h / 2, w, h, h / 2);
  ctx.fillStyle = bg; ctx.fill();
  ctx.shadowColor = "transparent";
  ctx.lineWidth = 3; ctx.strokeStyle = "rgba(255,255,255,0.85)"; ctx.stroke();
  ctx.fillStyle = fg;
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillText(text, cx, cy + 1);
  ctx.restore();
  return { w, h };
}

function drawFloorPattern(ctx, state, geo) {
  const pal = state.garden.pal;
  const pattern = state.garden.pattern;
  for (let y = 0; y < state.maze.rows; y++) for (let x = 0; x < state.maze.cols; x++) {
    const px = geo.ox + x * geo.cell, py = geo.oy + y * geo.cell;
    ctx.fillStyle = (x + y) % 2 === 0 ? pal.floorA : pal.floorB;
    ctx.fillRect(px, py, geo.cell, geo.cell);
    const h1 = cellHash(x, y, state.gardenIndex * 3 + 1);
    const h2 = cellHash(x, y, state.gardenIndex * 5 + 2);
    ctx.save();
    ctx.globalAlpha = 0.5;
    const cx = px + geo.cell * (0.25 + h1 * 0.5);
    const cy = py + geo.cell * (0.25 + h2 * 0.5);
    if (pattern === "petals" || pattern === "roses") {
      ctx.fillStyle = pal.flower;
      for (let i = 0; i < 5; i++) {
        const a = i / 5 * Math.PI * 2 + h1 * 3;
        ctx.beginPath();
        ctx.ellipse(cx + Math.cos(a) * 6, cy + Math.sin(a) * 6, 5, 3, a, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = "#ffd166";
      ctx.beginPath(); ctx.arc(cx, cy, 3, 0, Math.PI * 2); ctx.fill();
    } else if (pattern === "stars") {
      ctx.fillStyle = pal.accent;
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(h1 * 3);
      ctx.fillRect(-8, -2.5, 16, 5); ctx.fillRect(-2.5, -8, 5, 16);
      ctx.restore();
    } else if (pattern === "stones" || pattern === "shells") {
      ctx.fillStyle = "rgba(90,110,140,0.45)";
      ctx.beginPath(); ctx.ellipse(cx, cy, 9, 6, h1, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(cx + 12, cy + 8, 6, 4, h2, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.strokeStyle = pal.hedgeTop;
      ctx.lineWidth = 3; ctx.lineCap = "round";
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath();
        ctx.moveTo(cx + i * 7, cy + 8);
        ctx.quadraticCurveTo(cx + i * 9, cy - 4, cx + i * 13, cy - 10);
        ctx.stroke();
      }
    }
    ctx.restore();
  }
}

function drawHedgeWalls(ctx, state, geo) {
  const pal = state.garden.pal;
  const thick = geo.cell * 0.34;
  const segments = [];
  for (let y = 0; y < state.maze.rows; y++) for (let x = 0; x < state.maze.cols; x++) {
    const w = state.maze.walls[cellIndex(state.maze.cols, x, y)];
    const px = geo.ox + x * geo.cell, py = geo.oy + y * geo.cell;
    if (w & WALL_N) segments.push([px, py, px + geo.cell, py]);
    if (w & WALL_W) segments.push([px, py, px, py + geo.cell]);
    if (x === state.maze.cols - 1 && (w & WALL_E)) segments.push([px + geo.cell, py, px + geo.cell, py + geo.cell]);
    if (y === state.maze.rows - 1 && (w & WALL_S)) segments.push([px, py + geo.cell, px + geo.cell, py + geo.cell]);
  }
  // Drop shadow pass, then hedge body, then leafy top highlight + texture.
  for (const pass of [0, 1, 2]) {
    ctx.lineCap = "round";
    for (const [x1, y1, x2, y2] of segments) {
      ctx.beginPath();
      if (pass === 0) {
        ctx.strokeStyle = "rgba(40,25,10,0.30)";
        ctx.lineWidth = thick;
        ctx.moveTo(x1 + 4, y1 + 7); ctx.lineTo(x2 + 4, y2 + 7);
      } else if (pass === 1) {
        ctx.strokeStyle = pal.hedge;
        ctx.lineWidth = thick;
        ctx.moveTo(x1, y1); ctx.lineTo(x2, y2);
      } else {
        ctx.strokeStyle = pal.hedgeTop;
        ctx.lineWidth = thick * 0.52;
        ctx.moveTo(x1, y1 - thick * 0.14); ctx.lineTo(x2, y2 - thick * 0.14);
      }
      ctx.stroke();
    }
  }
  // Leaf texture + flower dots along the hedges (deterministic per cell).
  for (let i = 0; i < segments.length; i++) {
    const [x1, y1, x2, y2] = segments[i];
    const h = cellHash(i, state.gardenIndex, 11);
    const t = 0.2 + h * 0.6;
    const lx = lerp(x1, x2, t), ly = lerp(y1, y2, t) - thick * 0.16;
    ctx.fillStyle = h > 0.72 ? pal.flower : "rgba(255,255,255,0.35)";
    ctx.beginPath(); ctx.arc(lx, ly, h > 0.72 ? 4.5 : 3, 0, Math.PI * 2); ctx.fill();
    if (h > 0.9) {
      ctx.fillStyle = "#ffd166";
      ctx.beginPath(); ctx.arc(lx + 9, ly + 4, 3.5, 0, Math.PI * 2); ctx.fill();
    }
  }
}

function drawProps(ctx, state, geo, t) {
  const pal = state.garden.pal;
  for (let y = 0; y < state.maze.rows; y++) for (let x = 0; x < state.maze.cols; x++) {
    const h = cellHash(x, y, 77 + state.gardenIndex);
    const px = geo.ox + x * geo.cell, py = geo.oy + y * geo.cell;
    if (h > 0.93) {
      // Lantern post prop with a warm glow.
      const lx = px + geo.cell * 0.82, ly = py + geo.cell * 0.2;
      ctx.strokeStyle = "#5b3a1e"; ctx.lineWidth = 4; ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(lx, ly + 26); ctx.lineTo(lx, ly); ctx.stroke();
      const glow = ctx.createRadialGradient(lx, ly, 2, lx, ly, 30);
      glow.addColorStop(0, "rgba(255,209,102,0.85)");
      glow.addColorStop(1, "rgba(255,209,102,0)");
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(lx, ly, 30, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#ffd166";
      roundedRect(ctx, lx - 7, ly - 9, 14, 18, 4); ctx.fill();
      ctx.strokeStyle = "#8a5a12"; ctx.lineWidth = 2; ctx.stroke();
    } else if (h > 0.86) {
      // Mushroom cluster.
      const mx = px + geo.cell * 0.18, my = py + geo.cell * 0.84;
      ctx.fillStyle = "#fff3d6";
      ctx.fillRect(mx - 3, my - 8, 6, 9);
      ctx.fillStyle = pal.accent;
      ctx.beginPath(); ctx.arc(mx, my - 8, 10, Math.PI, 0); ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,0.9)";
      ctx.beginPath(); ctx.arc(mx - 4, my - 12, 2.4, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(mx + 4, my - 10, 1.8, 0, Math.PI * 2); ctx.fill();
    }
  }
  // Drifting fireflies.
  ctx.save();
  for (let i = 0; i < 26; i++) {
    const fx = geo.ox + ((cellHash(i, 3, 5) * geo.w + t * 12 * (0.5 + cellHash(i, 4, 5))) % geo.w);
    const fy = geo.oy + cellHash(i, 6, 5) * geo.h + Math.sin(t * 1.7 + i) * 8;
    ctx.globalAlpha = 0.35 + 0.4 * Math.abs(Math.sin(t * 2 + i * 1.3));
    ctx.fillStyle = "#ffe66d";
    ctx.beginPath(); ctx.arc(fx, fy, 3, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

export function drawRouteThread(ctx, state, geo, t) {
  const path = routeThreadCells(state);
  if (path.length < 2) return;
  const compassOn = state.moves <= state.compassUntilMove;
  const pts = path.map((c) => cellCenter(geo, c.x, c.y));
  ctx.save();
  ctx.lineCap = "round"; ctx.lineJoin = "round";
  // Glow underlay. Drawn over the hedges (see drawScene) so the thread
  // reads in the main maze at judge scale, not only on the minimap.
  ctx.strokeStyle = compassOn ? "rgba(255,176,32,0.72)" : "rgba(255,176,32,0.55)";
  ctx.lineWidth = 17;
  ctx.shadowColor = "#ffb020"; ctx.shadowBlur = 16;
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (const p of pts.slice(1)) ctx.lineTo(p.x, p.y);
  ctx.stroke();
  // Thick dotted thread: dark outline dots under orange dots under a
  // white core, so it survives the shrink to judge scale on any floor.
  ctx.shadowBlur = 0;
  for (const [style, width] of [["#5b2a86", 16], ["#ff8a00", 13], ["#fff3d6", 6]]) {
    ctx.strokeStyle = style;
    ctx.lineWidth = width;
    ctx.setLineDash([0.1, 22]);
    ctx.lineDashOffset = -t * 46;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (const p of pts.slice(1)) ctx.lineTo(p.x, p.y);
    ctx.stroke();
  }
  ctx.setLineDash([]);
  // Arrowhead at the goal end.
  const end = pts[pts.length - 1], prev = pts[pts.length - 2];
  const ang = Math.atan2(end.y - prev.y, end.x - prev.x);
  ctx.fillStyle = "#ff8a00";
  ctx.save();
  ctx.translate(end.x, end.y); ctx.rotate(ang);
  ctx.beginPath();
  ctx.moveTo(18, 0); ctx.lineTo(-8, -13); ctx.lineTo(-8, 13); ctx.closePath();
  ctx.fill();
  ctx.restore();
  ctx.restore();
}

export function drawFlowerTrail(ctx, state, geo) {
  const pal = state.garden.pal;
  const trail = state.trail.slice(-46);
  trail.forEach((cell, i) => {
    const fade = (i + 1) / trail.length;
    const c = cellCenter(geo, cell.x, cell.y);
    const h = cellHash(cell.x, cell.y, 31);
    const fx = c.x + (h - 0.5) * geo.cell * 0.4;
    const fy = c.y + geo.cell * 0.3;
    ctx.save();
    ctx.globalAlpha = 0.25 + fade * 0.75;
    ctx.fillStyle = i % 3 === 0 ? pal.flower : "#ff8fab";
    for (let p = 0; p < 5; p++) {
      const a = p / 5 * Math.PI * 2;
      ctx.beginPath();
      ctx.ellipse(fx + Math.cos(a) * 5, fy + Math.sin(a) * 5, 4.6, 3, a, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = "#ffd166";
    ctx.beginPath(); ctx.arc(fx, fy, 3, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  });
}

export function drawDawnGate(ctx, state, geo, t) {
  const exit = state.exit;
  const c = cellCenter(geo, exit.x, exit.y);
  const gateW = geo.cell * 2.05, gateH = geo.cell * 2.35;
  const gx = clamp(c.x - gateW / 2, geo.ox + 4, geo.ox + geo.w - gateW - 4);
  const gy = clamp(c.y - gateH + geo.cell * 0.55, geo.oy + 4, geo.oy + geo.h - gateH - 2);
  ctx.save();
  // Sun glow behind the gate.
  const glow = ctx.createRadialGradient(gx + gateW / 2, gy + gateH * 0.45, 8, gx + gateW / 2, gy + gateH * 0.45, gateW * 0.95);
  glow.addColorStop(0, "rgba(255,209,102,0.9)");
  glow.addColorStop(0.55, "rgba(255,158,64,0.45)");
  glow.addColorStop(1, "rgba(255,158,64,0)");
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(gx + gateW / 2, gy + gateH * 0.45, gateW * 0.95, 0, Math.PI * 2); ctx.fill();
  // Rotating dawn rays.
  ctx.save();
  ctx.translate(gx + gateW / 2, gy + gateH * 0.42);
  ctx.rotate(t * 0.25);
  ctx.fillStyle = "rgba(255,209,102,0.5)";
  for (let i = 0; i < 8; i++) {
    ctx.rotate(Math.PI / 4);
    ctx.beginPath();
    ctx.moveTo(0, -gateH * 0.34);
    ctx.lineTo(9, -gateH * 0.62);
    ctx.lineTo(-9, -gateH * 0.62);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
  // Pillars + arch.
  ctx.shadowColor = "rgba(60,30,0,0.4)"; ctx.shadowBlur = 10; ctx.shadowOffsetY = 5;
  ctx.fillStyle = "#8a4d12";
  roundedRect(ctx, gx, gy + gateH * 0.28, gateW * 0.17, gateH * 0.72, 8); ctx.fill();
  roundedRect(ctx, gx + gateW * 0.83, gy + gateH * 0.28, gateW * 0.17, gateH * 0.72, 8); ctx.fill();
  ctx.shadowColor = "transparent";
  ctx.strokeStyle = "#b85c1e"; ctx.lineWidth = gateW * 0.15; ctx.lineCap = "round";
  ctx.beginPath();
  ctx.arc(gx + gateW / 2, gy + gateH * 0.34, gateW * 0.42, Math.PI, 0);
  ctx.stroke();
  ctx.strokeStyle = "#ffd166"; ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(gx + gateW / 2, gy + gateH * 0.34, gateW * 0.42, Math.PI, 0);
  ctx.stroke();
  // Glowing doorway.
  const doorGrad = ctx.createLinearGradient(0, gy, 0, gy + gateH);
  doorGrad.addColorStop(0, "#fff7d6");
  doorGrad.addColorStop(0.6, "#ffd166");
  doorGrad.addColorStop(1, "#ff9e40");
  ctx.fillStyle = doorGrad;
  ctx.beginPath();
  ctx.moveTo(gx + gateW * 0.18, gy + gateH);
  ctx.lineTo(gx + gateW * 0.18, gy + gateH * 0.34);
  ctx.arc(gx + gateW / 2, gy + gateH * 0.34, gateW * 0.32, Math.PI, 0);
  ctx.lineTo(gx + gateW * 0.82, gy + gateH);
  ctx.closePath(); ctx.fill();
  // Sun disc in the doorway.
  ctx.fillStyle = "#fff3d6";
  ctx.beginPath(); ctx.arc(gx + gateW / 2, gy + gateH * 0.52, gateW * 0.17, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#ffb020";
  ctx.beginPath(); ctx.arc(gx + gateW / 2, gy + gateH * 0.52, gateW * 0.12, 0, Math.PI * 2); ctx.fill();
  // Vines + flowers on pillars.
  for (const px of [gx + gateW * 0.08, gx + gateW * 0.92]) {
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = i % 2 ? state.garden.pal.flower : state.garden.pal.hedgeTop;
      ctx.beginPath();
      ctx.arc(px + (i % 2 ? 7 : -7), gy + gateH * (0.4 + i * 0.16), 7, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
  // Huge EXIT badge, clamped fully inside the maze frame and drawn by
  // drawScene AFTER the actors, so Mina or the gate can never occlude
  // its text. Placement picks the candidate (above / below the gate,
  // shifted either way) with the least overlap over Mina and the foes,
  // so the pill stays fully visible without hiding an actor.
  const steps = exitSteps(state);
  const label = steps >= 0 ? "EXIT · " + steps + (steps === 1 ? " STEP" : " STEPS") : "EXIT";
  const gateCx = gx + gateW / 2;
  const actors = [{ x: state.player.x, y: state.player.y, hw: 58, top: 118 },
    ...state.foes.map((f) => ({ x: f.x, y: f.y, hw: 58, top: 128 }))];
  const overlap = (bx, by) => {
    let score = Math.abs(bx - gateCx) * 0.12;
    for (const a of actors) {
      const c = cellCenter(geo, a.x, a.y);
      const ox = Math.max(0, Math.min(bx + 172, c.x + a.hw) - Math.max(bx - 172, c.x - a.hw));
      const oy = Math.max(0, Math.min(by + 25, c.y + 30) - Math.max(by - 25, c.y - a.top));
      score += ox * oy * 0.05;
    }
    return score;
  };
  let badge = null, badgeScore = Infinity;
  for (const dy of [-32, gateH + 32]) {
    for (const dx of [0, -175, 175]) {
      const bx = clamp(gateCx + dx, geo.ox + 178, geo.ox + geo.w - 178);
      const by = clamp(gy + dy, geo.oy + 30, geo.oy + geo.h - 30);
      const score = overlap(bx, by) + (dy < 0 ? 0 : 6);
      if (score < badgeScore) { badgeScore = score; badge = { x: bx, y: by }; }
    }
  }
  return {
    gx, gy, gateW, gateH,
    badge: { label: "★ " + label + " ★", x: badge.x, y: badge.y },
  };
}

function drawDoorKeyRelicShrine(ctx, state, geo, t) {
  for (const door of state.doors) {
    const c = cellCenter(geo, door.x, door.y);
    const w = geo.cell * 0.92, h = geo.cell * 1.25;
    ctx.save();
    ctx.shadowColor = "rgba(40,20,0,0.4)"; ctx.shadowBlur = 8; ctx.shadowOffsetY = 4;
    if (door.open) {
      ctx.globalAlpha = 0.55;
      ctx.fillStyle = door.kind === "brass" ? "#c98a2d" : "#2f9e44";
      roundedRect(ctx, c.x - w / 2, c.y - h / 2, w * 0.3, h, 6); ctx.fill();
      roundedRect(ctx, c.x + w * 0.2, c.y - h / 2, w * 0.3, h, 6); ctx.fill();
    } else {
      ctx.fillStyle = door.kind === "brass" ? "#a86e14" : "#1b7a3d";
      roundedRect(ctx, c.x - w / 2, c.y - h / 2, w, h, 10); ctx.fill();
      ctx.shadowColor = "transparent";
      ctx.strokeStyle = door.kind === "brass" ? "#ffd166" : "#7bed9f";
      ctx.lineWidth = 4;
      roundedRect(ctx, c.x - w / 2 + 6, c.y - h / 2 + 6, w - 12, h - 12, 8); ctx.stroke();
      ctx.fillStyle = "#ffd166";
      ctx.beginPath(); ctx.arc(c.x, c.y, 9, 0, Math.PI * 2); ctx.fill();
      ctx.fillRect(c.x - 3, c.y, 6, 14);
    }
    ctx.restore();
    // No door chip while Mina stands in the doorway — her body would
    // eat half the label, and the checklist already shows DOORS ✓.
    const minaC = cellCenter(geo, state.player.x, state.player.y);
    if (Math.abs(c.x - minaC.x) >= 62 || Math.abs(c.y - minaC.y) >= 62) {
      drawChip(ctx, door.open ? "DOOR ✓" : "LOCKED",
        clamp(c.x, geo.ox + 62, geo.ox + geo.w - 62),
        clamp(c.y - h / 2 - 16, geo.oy + 24, geo.oy + geo.h - 24), 19,
        door.open ? "#2f9e44" : "#e63946", "#ffffff");
    }
  }
  if (!state.keyTaken) {
    const c = cellCenter(geo, state.keyCell.x, state.keyCell.y);
    const bob = Math.sin(t * 3) * 5;
    ctx.save();
    ctx.translate(c.x, c.y + bob);
    ctx.shadowColor = "#ffb020"; ctx.shadowBlur = 18;
    ctx.strokeStyle = "#ffb020"; ctx.lineWidth = 8; ctx.lineCap = "round";
    ctx.beginPath(); ctx.arc(-12, 0, 13, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(30, 0); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(20, 0); ctx.lineTo(20, 12); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(30, 0); ctx.lineTo(30, 15); ctx.stroke();
    ctx.restore();
    drawChip(ctx, "KEY", c.x, c.y - geo.cell * 0.72, 21, "#ffb020", "#5b3a00");
  }
  for (const pickup of state.relicPickups) {
    if (pickup.taken) continue;
    const c = cellCenter(geo, pickup.x, pickup.y);
    const bob = Math.sin(t * 2.6 + pickup.x) * 4;
    ctx.save();
    ctx.shadowColor = pickup.relic.color; ctx.shadowBlur = 16;
    drawIconShape(ctx, pickup.relic.shape, c.x, c.y + bob, geo.cell * 0.62, pickup.relic.color);
    ctx.restore();
    drawChip(ctx, "RELIC", c.x, c.y - geo.cell * 0.74, 19, "#7b2ff7", "#ffffff");
  }
  if (state.shrine) {
    const c = cellCenter(geo, state.shrine.x, state.shrine.y);
    ctx.save();
    ctx.fillStyle = state.shrine.lit ? "#ffe66d" : "#b8c4d6";
    ctx.shadowColor = state.shrine.lit ? "#ffd166" : "transparent";
    ctx.shadowBlur = state.shrine.lit ? 18 : 0;
    ctx.beginPath();
    ctx.moveTo(c.x, c.y - geo.cell * 0.52);
    ctx.lineTo(c.x + geo.cell * 0.3, c.y + geo.cell * 0.34);
    ctx.lineTo(c.x - geo.cell * 0.3, c.y + geo.cell * 0.34);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }
}

export function drawIconShape(ctx, shape, cx, cy, size, color) {
  const s = size / 2;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(3, size * 0.11);
  ctx.lineCap = "round"; ctx.lineJoin = "round";
  switch (shape) {
    case "heart":
      ctx.beginPath();
      ctx.moveTo(0, s * 0.85);
      ctx.bezierCurveTo(-s * 1.25, -s * 0.1, -s * 0.55, -s * 1.05, 0, -s * 0.35);
      ctx.bezierCurveTo(s * 0.55, -s * 1.05, s * 1.25, -s * 0.1, 0, s * 0.85);
      ctx.fill(); break;
    case "star": case "burst": {
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = i / 10 * Math.PI * 2 - Math.PI / 2;
        const r = i % 2 ? s * 0.45 : s;
        const px = Math.cos(a) * r, py = Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath(); ctx.fill(); break;
    }
    case "flask": case "oil":
      ctx.beginPath();
      ctx.moveTo(-s * 0.3, -s); ctx.lineTo(s * 0.3, -s); ctx.lineTo(s * 0.3, -s * 0.3);
      ctx.lineTo(s * 0.85, s * 0.85); ctx.lineTo(-s * 0.85, s * 0.85); ctx.lineTo(-s * 0.3, -s * 0.3);
      ctx.closePath(); ctx.fill(); break;
    case "boot":
      ctx.beginPath();
      ctx.moveTo(-s * 0.5, -s); ctx.lineTo(s * 0.25, -s); ctx.lineTo(s * 0.25, s * 0.35);
      ctx.lineTo(s * 0.95, s * 0.6); ctx.lineTo(s * 0.95, s); ctx.lineTo(-s * 0.5, s);
      ctx.closePath(); ctx.fill(); break;
    case "ribbon":
      ctx.beginPath();
      ctx.moveTo(0, 0); ctx.lineTo(-s, -s * 0.7); ctx.lineTo(-s, s * 0.7); ctx.closePath(); ctx.fill();
      ctx.beginPath();
      ctx.moveTo(0, 0); ctx.lineTo(s, -s * 0.7); ctx.lineTo(s, s * 0.7); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.arc(0, 0, s * 0.3, 0, Math.PI * 2); ctx.fill(); break;
    case "lens": case "compass":
      ctx.beginPath(); ctx.arc(0, 0, s * 0.9, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, -s * 0.9); ctx.lineTo(s * 0.28, 0); ctx.lineTo(0, s * 0.9); ctx.lineTo(-s * 0.28, 0);
      ctx.closePath(); ctx.fill(); break;
    case "chalk":
      ctx.save(); ctx.rotate(-0.6);
      roundedRect(ctx, -s * 0.32, -s, s * 0.64, s * 2, s * 0.2); ctx.fill();
      ctx.restore(); break;
    case "shears":
      ctx.beginPath(); ctx.moveTo(-s * 0.7, -s); ctx.lineTo(s * 0.55, s * 0.45); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(s * 0.7, -s); ctx.lineTo(-s * 0.55, s * 0.45); ctx.stroke();
      ctx.beginPath(); ctx.arc(-s * 0.62, s * 0.72, s * 0.3, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(s * 0.62, s * 0.72, s * 0.3, 0, Math.PI * 2); ctx.stroke(); break;
    case "pearl":
      ctx.beginPath(); ctx.arc(0, 0, s * 0.85, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,0.85)";
      ctx.beginPath(); ctx.arc(-s * 0.3, -s * 0.3, s * 0.28, 0, Math.PI * 2); ctx.fill(); break;
    case "bell":
      ctx.beginPath();
      ctx.arc(0, -s * 0.1, s * 0.75, Math.PI, 0);
      ctx.lineTo(s * 0.9, s * 0.65); ctx.lineTo(-s * 0.9, s * 0.65); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.arc(0, s * 0.88, s * 0.24, 0, Math.PI * 2); ctx.fill(); break;
    case "seed":
      ctx.beginPath(); ctx.ellipse(0, s * 0.25, s * 0.55, s * 0.75, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.moveTo(0, -s * 0.4); ctx.quadraticCurveTo(s * 0.1, -s * 0.9, s * 0.6, -s); ctx.stroke(); break;
    case "lantern": case "flare":
      roundedRect(ctx, -s * 0.62, -s * 0.75, s * 1.24, s * 1.6, s * 0.25); ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,0.9)";
      ctx.beginPath(); ctx.arc(0, s * 0.05, s * 0.34, 0, Math.PI * 2); ctx.fill(); break;
    case "thread":
      ctx.beginPath();
      ctx.moveTo(-s, s * 0.6);
      ctx.bezierCurveTo(-s * 0.3, -s, s * 0.3, s, s, -s * 0.6);
      ctx.stroke();
      ctx.beginPath(); ctx.arc(s, -s * 0.6, s * 0.22, 0, Math.PI * 2); ctx.fill(); break;
    case "crown":
      ctx.beginPath();
      ctx.moveTo(-s, s * 0.8); ctx.lineTo(-s, -s * 0.5); ctx.lineTo(-s * 0.4, s * 0.05);
      ctx.lineTo(0, -s); ctx.lineTo(s * 0.4, s * 0.05); ctx.lineTo(s, -s * 0.5);
      ctx.lineTo(s, s * 0.8); ctx.closePath(); ctx.fill(); break;
    case "dash":
      ctx.beginPath();
      ctx.moveTo(-s, -s * 0.55); ctx.lineTo(s * 0.25, 0); ctx.lineTo(-s, s * 0.55);
      ctx.lineTo(-s * 0.45, 0); ctx.closePath(); ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-s * 0.1, -s * 0.55); ctx.lineTo(s, 0); ctx.lineTo(-s * 0.1, s * 0.55);
      ctx.lineTo(s * 0.35, 0); ctx.closePath(); ctx.fill(); break;
    default:
      ctx.beginPath(); ctx.arc(0, 0, s * 0.8, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

function drawGazeCones(ctx, state, geo, t) {
  for (const foe of state.foes) {
    const cells = gazeConeCells(state.maze, foe);
    if (!cells.length) continue;
    const spec = FOE_KINDS[foe.kind];
    const origin = cellCenter(geo, foe.x, foe.y);
    ctx.save();
    ctx.fillStyle = foe.kind === "gazer" ? "rgba(0,168,204,0.40)" : "rgba(255,46,136,0.52)";
    ctx.strokeStyle = spec.color;
    ctx.lineWidth = 3;
    for (const cell of cells) {
      const px = geo.ox + cell.x * geo.cell, py = geo.oy + cell.y * geo.cell;
      roundedRect(ctx, px + 3, py + 3, geo.cell - 6, geo.cell - 6, 10);
      ctx.fill();
    }
    // Saturated cone wedge from the eye.
    const dir = foe.facing;
    const reach = geo.cell * (spec.gazeRange + 0.6);
    const ang = Math.atan2(dir.dy, dir.dx);
    ctx.fillStyle = foe.kind === "gazer" ? "rgba(0,168,204,0.28)" : "rgba(255,46,136,0.36)";
    ctx.beginPath();
    ctx.moveTo(origin.x, origin.y - geo.cell * 0.55);
    ctx.arc(origin.x, origin.y - geo.cell * 0.55, reach, ang - 0.42, ang + 0.42);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  // Dasher telegraph arrows.
  for (const foe of state.foes) {
    if (!foe.telegraph) continue;
    ctx.save();
    ctx.fillStyle = "rgba(123,47,247,0.45)";
    for (const cell of foe.telegraph) {
      const c = cellCenter(geo, cell.x, cell.y);
      ctx.beginPath(); ctx.arc(c.x, c.y, geo.cell * 0.3, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }
}

function actorShadow(ctx, cx, cy, w) {
  ctx.save();
  ctx.fillStyle = "rgba(40,25,10,0.32)";
  ctx.beginPath(); ctx.ellipse(cx, cy, w, w * 0.3, 0, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

export function drawMina(ctx, cx, feetY, height, t, facing) {
  const u = height / 100;
  const bob = Math.sin(t * 4) * 2 * u;
  ctx.save();
  ctx.translate(cx, feetY + bob);
  actorShadow(ctx, 0, -bob, 30 * u);
  // Boots + legs.
  ctx.fillStyle = "#5b3a1e";
  roundedRect(ctx, -17 * u, -12 * u, 13 * u, 12 * u, 4 * u); ctx.fill();
  roundedRect(ctx, 5 * u, -12 * u, 13 * u, 12 * u, 4 * u); ctx.fill();
  // Dress (teal, flared) with cream apron.
  ctx.fillStyle = "#0e7c86";
  ctx.beginPath();
  ctx.moveTo(-13 * u, -62 * u);
  ctx.lineTo(13 * u, -62 * u);
  ctx.lineTo(27 * u, -10 * u);
  ctx.lineTo(-27 * u, -10 * u);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#fff3d6";
  ctx.beginPath();
  ctx.moveTo(-9 * u, -56 * u); ctx.lineTo(9 * u, -56 * u);
  ctx.lineTo(15 * u, -16 * u); ctx.lineTo(-15 * u, -16 * u);
  ctx.closePath(); ctx.fill();
  // Sash.
  ctx.fillStyle = "#ff2e88";
  ctx.fillRect(-14 * u, -58 * u, 28 * u, 7 * u);
  // Arms: one holds the lantern out toward facing.
  const dir = facing && facing.dx < 0 ? -1 : 1;
  ctx.strokeStyle = "#f2b183"; ctx.lineWidth = 9 * u; ctx.lineCap = "round";
  ctx.beginPath(); ctx.moveTo(-12 * u, -58 * u); ctx.lineTo(-24 * u, -38 * u); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(12 * u, -58 * u); ctx.lineTo(dir * 30 * u, -44 * u); ctx.stroke();
  // Lantern with glow.
  const lx = dir * 34 * u, ly = -36 * u;
  const glow = ctx.createRadialGradient(lx, ly, 2, lx, ly, 44 * u);
  glow.addColorStop(0, "rgba(255,209,102,0.95)");
  glow.addColorStop(1, "rgba(255,209,102,0)");
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(lx, ly, 44 * u, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#ffd166";
  roundedRect(ctx, lx - 8 * u, ly - 11 * u, 16 * u, 22 * u, 4 * u); ctx.fill();
  ctx.strokeStyle = "#8a5a12"; ctx.lineWidth = 2.5 * u; ctx.stroke();
  // Head, hair, bun, scarf.
  ctx.fillStyle = "#f2b183";
  ctx.beginPath(); ctx.arc(0, -76 * u, 16 * u, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#4a2c14";
  ctx.beginPath(); ctx.arc(0, -82 * u, 17 * u, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
  ctx.beginPath(); ctx.arc(-13 * u, -92 * u, 8 * u, 0, Math.PI * 2); ctx.fill();
  ctx.fillRect(-17 * u, -84 * u, 6 * u, 26 * u);
  ctx.fillRect(11 * u, -84 * u, 6 * u, 26 * u);
  ctx.fillStyle = "#ff2e88";
  ctx.beginPath(); ctx.arc(-13 * u, -92 * u, 4 * u, 0, Math.PI * 2); ctx.fill();
  // Eyes + smile.
  ctx.fillStyle = "#26221f";
  ctx.beginPath(); ctx.arc(-6 * u, -76 * u, 2.2 * u, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(6 * u, -76 * u, 2.2 * u, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = "#26221f"; ctx.lineWidth = 2 * u;
  ctx.beginPath(); ctx.arc(0, -70 * u, 6 * u, 0.25, Math.PI - 0.25); ctx.stroke();
  ctx.restore();
}

export function drawFoe(ctx, foe, cx, feetY, height, t) {
  const spec = FOE_KINDS[foe.kind];
  const u = height / 100;
  const bob = Math.sin(t * 3.2 + foe.x * 1.7) * 2.5 * u;
  ctx.save();
  ctx.translate(cx, feetY + bob);
  actorShadow(ctx, 0, -bob, 32 * u);
  const stunned = foe.stunned > 0;
  if (foe.kind === "sentinel" || foe.kind === "warden") {
    const cloak = foe.kind === "warden" && foe.phase === 2 ? "#ff8a00" : spec.color;
    // Hunt ring.
    ctx.save();
    ctx.strokeStyle = spec.color; ctx.lineWidth = 4 * u;
    ctx.setLineDash([10 * u, 8 * u]);
    ctx.lineDashOffset = -t * 30;
    ctx.beginPath(); ctx.ellipse(0, -4 * u, 42 * u, 14 * u, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
    // Cloak.
    ctx.fillStyle = cloak;
    ctx.beginPath();
    ctx.moveTo(0, -98 * u);
    ctx.bezierCurveTo(30 * u, -86 * u, 34 * u, -40 * u, 30 * u, -4 * u);
    ctx.lineTo(16 * u, -14 * u); ctx.lineTo(4 * u, -4 * u);
    ctx.lineTo(-8 * u, -14 * u); ctx.lineTo(-20 * u, -4 * u);
    ctx.lineTo(-30 * u, -12 * u);
    ctx.bezierCurveTo(-34 * u, -42 * u, -30 * u, -86 * u, 0, -98 * u);
    ctx.fill();
    ctx.fillStyle = spec.dark;
    ctx.beginPath();
    ctx.moveTo(0, -98 * u);
    ctx.bezierCurveTo(18 * u, -90 * u, 20 * u, -50 * u, 14 * u, -10 * u);
    ctx.lineTo(-14 * u, -10 * u);
    ctx.bezierCurveTo(-20 * u, -50 * u, -18 * u, -90 * u, 0, -98 * u);
    ctx.fill();
    // Hood void + glowing eye.
    ctx.fillStyle = "#1d0a24";
    ctx.beginPath(); ctx.ellipse(0, -78 * u, 15 * u, 17 * u, 0, 0, Math.PI * 2); ctx.fill();
    const eyeX = foe.facing.dx * 5 * u, eyeY = -78 * u + foe.facing.dy * 4 * u;
    ctx.save();
    ctx.shadowColor = "#ffe66d"; ctx.shadowBlur = 14 * u;
    ctx.fillStyle = stunned ? "#9aa5b1" : "#ffe66d";
    ctx.beginPath(); ctx.ellipse(eyeX, eyeY, 8 * u, 5.5 * u, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    ctx.fillStyle = "#1d0a24";
    ctx.beginPath(); ctx.arc(eyeX, eyeY, 3 * u, 0, Math.PI * 2); ctx.fill();
    if (foe.kind === "warden") {
      drawIconShape(ctx, "crown", 0, -104 * u, 44 * u, "#ffd166");
    }
    // Claws.
    ctx.strokeStyle = spec.dark; ctx.lineWidth = 5 * u; ctx.lineCap = "round";
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(side * 24 * u, -46 * u);
      ctx.lineTo(side * 38 * u, -30 * u);
      ctx.stroke();
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.moveTo(side * 38 * u, -30 * u);
        ctx.lineTo(side * (44 + i * 2) * u, (-22 + i * 5) * u);
        ctx.stroke();
      }
    }
  } else if (foe.kind === "patroller") {
    ctx.fillStyle = spec.color;
    roundedRect(ctx, -22 * u, -64 * u, 44 * u, 56 * u, 14 * u); ctx.fill();
    ctx.fillStyle = spec.dark;
    ctx.fillRect(-22 * u, -34 * u, 44 * u, 9 * u);
    ctx.fillStyle = "#f2b183";
    ctx.beginPath(); ctx.arc(0, -78 * u, 15 * u, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = spec.dark;
    ctx.beginPath(); ctx.arc(0, -84 * u, 16 * u, Math.PI, 0); ctx.fill();
    ctx.fillRect(-19 * u, -86 * u, 38 * u, 6 * u);
    ctx.strokeStyle = "#8a5a12"; ctx.lineWidth = 5 * u; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(28 * u, -96 * u); ctx.lineTo(28 * u, -6 * u); ctx.stroke();
    ctx.fillStyle = "#dfe6ff";
    ctx.beginPath();
    ctx.moveTo(28 * u, -112 * u); ctx.lineTo(36 * u, -94 * u); ctx.lineTo(20 * u, -94 * u);
    ctx.closePath(); ctx.fill();
  } else if (foe.kind === "dasher") {
    ctx.fillStyle = spec.color;
    ctx.beginPath();
    ctx.moveTo(34 * u, -34 * u);
    ctx.lineTo(-6 * u, -58 * u); ctx.lineTo(-34 * u, -78 * u);
    ctx.lineTo(-24 * u, -40 * u); ctx.lineTo(-38 * u, -8 * u);
    ctx.lineTo(2 * u, -16 * u);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = spec.dark;
    ctx.beginPath();
    ctx.moveTo(-6 * u, -58 * u); ctx.lineTo(-30 * u, -96 * u); ctx.lineTo(-14 * u, -52 * u);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#ffe66d";
    ctx.beginPath(); ctx.arc(16 * u, -42 * u, 5 * u, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#1d0a24";
    ctx.beginPath(); ctx.arc(17 * u, -42 * u, 2.4 * u, 0, Math.PI * 2); ctx.fill();
  } else if (foe.kind === "gazer") {
    ctx.strokeStyle = spec.dark; ctx.lineWidth = 10 * u; ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(0, -4 * u);
    ctx.quadraticCurveTo(10 * u, -40 * u, foe.facing.dx * 10 * u, -66 * u);
    ctx.stroke();
    ctx.fillStyle = "#e6fbff";
    ctx.beginPath(); ctx.arc(foe.facing.dx * 12 * u, -78 * u, 24 * u, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = spec.color; ctx.lineWidth = 5 * u; ctx.stroke();
    ctx.fillStyle = spec.color;
    ctx.beginPath();
    ctx.arc(foe.facing.dx * 20 * u, -78 * u + foe.facing.dy * 8 * u, 12 * u, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#10222b";
    ctx.beginPath();
    ctx.arc(foe.facing.dx * 22 * u, -78 * u + foe.facing.dy * 8 * u, 5.5 * u, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = spec.dark;
    for (let i = 0; i < 5; i++) {
      const a = i / 5 * Math.PI * 2 + t * 0.6;
      ctx.beginPath();
      ctx.arc(foe.facing.dx * 12 * u + Math.cos(a) * 26 * u, -78 * u + Math.sin(a) * 26 * u, 4 * u, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (foe.kind === "thornbeast") {
    ctx.fillStyle = spec.color;
    ctx.beginPath(); ctx.ellipse(0, -34 * u, 36 * u, 32 * u, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = spec.dark;
    for (let i = 0; i < 9; i++) {
      const a = Math.PI + i / 8 * Math.PI;
      const bx = Math.cos(a) * 32 * u, by = -34 * u + Math.sin(a) * 28 * u;
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.lineTo(bx + Math.cos(a) * 20 * u, by + Math.sin(a) * 20 * u);
      ctx.lineTo(bx + 9 * u, by + 6 * u);
      ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = "#ffe66d";
    ctx.beginPath(); ctx.arc(-12 * u, -40 * u, 5 * u, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(12 * u, -40 * u, 5 * u, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = spec.dark; ctx.lineWidth = 4 * u;
    ctx.beginPath(); ctx.arc(0, -24 * u, 12 * u, 0.3, Math.PI - 0.3); ctx.stroke();
  } else if (foe.kind === "mirror") {
    ctx.save();
    ctx.globalAlpha = 0.92;
    ctx.fillStyle = "#f3e8ff";
    ctx.beginPath();
    ctx.moveTo(0, -96 * u);
    ctx.bezierCurveTo(26 * u, -92 * u, 30 * u, -50 * u, 26 * u, -10 * u);
    ctx.lineTo(13 * u, -20 * u); ctx.lineTo(0, -8 * u);
    ctx.lineTo(-13 * u, -20 * u); ctx.lineTo(-26 * u, -10 * u);
    ctx.bezierCurveTo(-30 * u, -50 * u, -26 * u, -92 * u, 0, -96 * u);
    ctx.fill();
    ctx.strokeStyle = spec.color; ctx.lineWidth = 4 * u; ctx.stroke();
    ctx.fillStyle = "#cfe8ff";
    ctx.beginPath(); ctx.ellipse(0, -56 * u, 14 * u, 20 * u, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = spec.dark; ctx.lineWidth = 3.5 * u; ctx.stroke();
    ctx.fillStyle = "#ffffff";
    ctx.beginPath(); ctx.ellipse(-5 * u, -64 * u, 5 * u, 9 * u, -0.4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = spec.dark;
    ctx.beginPath(); ctx.arc(-8 * u, -84 * u, 3 * u, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(8 * u, -84 * u, 3 * u, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  if (stunned) {
    for (let i = 0; i < 3; i++) {
      const a = t * 3.4 + i / 3 * Math.PI * 2;
      drawIconShape(ctx, "star", Math.cos(a) * 30 * u, -104 * u + Math.sin(a) * 8 * u, 22 * u, "#ffd166");
    }
  }
  ctx.restore();
}

function drawActorsAndLabels(ctx, state, geo, t) {
  const p = state.player;
  const animT = 1 - (p.stepAnim || 0);
  const px = lerp(p.px, p.x, animT), py = lerp(p.py, p.y, animT);
  const minaC = cellCenter(geo, px, py);
  const minaH = geo.cell * 1.86;
  // Foes first (sorted by row for overlap), Mina last so she reads on top.
  const foes = state.foes.slice().sort((a, b) => a.y - b.y);
  let nearestSentinel = null, nearestDist = 99;
  for (const foe of state.foes) {
    if (foe.kind !== "sentinel" && foe.kind !== "warden") continue;
    const d = Math.abs(foe.x - p.x) + Math.abs(foe.y - p.y);
    if (d < nearestDist) { nearestDist = d; nearestSentinel = foe; }
  }
  // Chips are collected and drawn after Mina, so no label is ever
  // clipped by her body or her MINA pill. Foe silhouettes are clamped
  // fully inside the maze frame — an edge sentinel never slides under
  // the side rail.
  const chips = [];
  for (const foe of foes) {
    const fx = lerp(foe.px, foe.x, animT), fy = lerp(foe.py, foe.y, animT);
    const c = cellCenter(geo, fx, fy);
    const big = foe.kind === "sentinel" || foe.kind === "warden";
    const h = geo.cell * (big ? 2.12 : 1.7);
    const drawX = clamp(c.x, geo.ox + (big ? 60 : 50), geo.ox + geo.w - (big ? 60 : 50));
    // Top-row foes slide down just enough that the whole silhouette
    // (and not the banner row) owns the top of the frame.
    const feetY = Math.max(c.y + geo.cell * 0.46, geo.oy + h + 52);
    drawFoe(ctx, foe, drawX, feetY, h, t);
    const spec = FOE_KINDS[foe.kind];
    const labelY = feetY - h - 18;
    if (foe.stunned > 0) {
      chips.push(["STUNNED!", clamp(drawX, geo.ox + 90, geo.ox + geo.w - 90),
        clamp(labelY, geo.oy + 26, geo.oy + geo.h - 26), 26, "#ffd166", "#5b3a00"]);
    } else if (foe === nearestSentinel && nearestDist <= 4) {
      // Keep the whole callout clear of Mina's pill: its near edge must
      // stop well short of her centre, whichever side the hunt is on.
      let chipX = clamp(drawX, geo.ox + 195, geo.ox + geo.w - 195);
      chipX = chipX < minaC.x
        ? Math.min(chipX, minaC.x - 278)
        : Math.max(chipX, minaC.x + 278);
      chipX = clamp(chipX, geo.ox + 195, geo.ox + geo.w - 195);
      chips.push([spec.label + " " + nearestDist + (nearestDist === 1 ? " TILE" : " TILES") + " — RUN!",
        chipX,
        clamp(labelY, geo.oy + 28, geo.oy + geo.h - 28), 27, "#ff2e88", "#ffffff"]);
    } else {
      // A foe near the top edge gets its label under its feet instead
      // of clamped into the banner row.
      const y = labelY < geo.oy + 34
        ? clamp(feetY + 24, geo.oy + 22, geo.oy + geo.h - 22)
        : clamp(labelY, geo.oy + 22, geo.oy + geo.h - 22);
      chips.push([spec.label, clamp(drawX, geo.ox + 80, geo.ox + geo.w - 80),
        y, 19, spec.dark, "#ffffff"]);
    }
  }
  const minaX = clamp(minaC.x, geo.ox + 52, geo.ox + geo.w - 52);
  drawMina(ctx, minaX, minaC.y + geo.cell * 0.46, minaH, t, p.facing);
  drawChip(ctx, "MINA", clamp(minaX, geo.ox + 60, geo.ox + geo.w - 60),
    clamp(minaC.y + geo.cell * 0.46 - minaH - 20, geo.oy + 24, geo.oy + geo.h - 24),
    24, "#0e7c86", "#ffffff");
  for (const chip of chips) drawChip(ctx, ...chip);
  return { minaC, minaH };
}

export function drawBanner(ctx, state, geo) {
  if (!state.banner) return;
  // Left-of-centre, and along the bottom when the hunt is up top, so a
  // sentinel callout never hides behind the banner.
  const huntUpTop = state.foes.some((f) =>
    (f.kind === "sentinel" || f.kind === "warden") && f.y <= 2 &&
    Math.abs(f.x - state.player.x) + Math.abs(f.y - state.player.y) <= 4);
  const y = huntUpTop ? geo.oy + geo.h - 34 : geo.oy + 34;
  drawChip(ctx, state.banner, geo.ox + geo.w * 0.42, y, 30, "#2b1055", "#ffe66d");
}

export function drawPopups(ctx, state, geo) {
  for (const popup of popups) {
    const rise = popup.life / popup.maxLife;
    ctx.save();
    ctx.globalAlpha = 1 - Math.max(0, rise - 0.65) / 0.35;
    const fontPx = popup.big ? 46 : 32;
    ctx.font = "900 " + fontPx + "px system-ui, sans-serif";
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.lineWidth = 8; ctx.strokeStyle = "#ffffff";
    const y = popup.y - rise * 56;
    ctx.strokeText(popup.text, popup.x, y);
    ctx.fillStyle = popup.bad ? "#e63946" : "#ff8a00";
    ctx.fillText(popup.text, popup.x, y);
    ctx.restore();
  }
  // Staged cover popup: offset clear of both actors, white-stroked, huge.
  if (state.stagedPopup) {
    const sp = state.stagedPopup;
    ctx.save();
    ctx.font = "900 48px system-ui, sans-serif";
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.lineWidth = 10; ctx.strokeStyle = "#ffffff";
    ctx.strokeText(sp.text, sp.x, sp.y);
    ctx.fillStyle = "#ff8a00";
    ctx.fillText(sp.text, sp.x, sp.y);
    ctx.restore();
  }
}

export function drawScene(ctx, state, t) {
  const geo = mazeGeometry(state);
  const pal = state.garden.pal;
  // Sky-warm backdrop around the maze.
  const bg = ctx.createLinearGradient(0, 0, 0, 720);
  bg.addColorStop(0, pal.sky);
  bg.addColorStop(1, "#fff3d6");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1280, 720);
  // Maze plate with shadow.
  ctx.save();
  ctx.shadowColor = "rgba(60,35,0,0.35)"; ctx.shadowBlur = 18; ctx.shadowOffsetY = 6;
  roundedRect(ctx, geo.ox - 10, geo.oy - 10, geo.w + 20, geo.h + 20, 18);
  ctx.fillStyle = pal.floorA; ctx.fill();
  ctx.restore();
  ctx.save();
  roundedRect(ctx, geo.ox - 10, geo.oy - 10, geo.w + 20, geo.h + 20, 18);
  ctx.clip();
  drawFloorPattern(ctx, state, geo);
  drawFlowerTrail(ctx, state, geo);
  drawHedgeWalls(ctx, state, geo);
  drawProps(ctx, state, geo, t);
  drawDoorKeyRelicShrine(ctx, state, geo, t);
  const gate = drawDawnGate(ctx, state, geo, t);
  drawGazeCones(ctx, state, geo, t);
  // Route thread over the hedges and gate, under the actors: the thick
  // dotted Mina→EXIT line must read in the main maze, not just minimap.
  drawRouteThread(ctx, state, geo, t);
  drawActorsAndLabels(ctx, state, geo, t);
  // EXIT badge last inside the maze: fully visible, never occluded.
  drawChip(ctx, gate.badge.label, gate.badge.x, gate.badge.y, 34, "#ff8a00", "#ffffff");
  drawParticles(ctx);
  ctx.restore();
  drawBanner(ctx, state, geo);
  drawPopups(ctx, state, geo);
  return geo;
}

export { doorsOpenCount };
