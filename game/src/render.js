// All drawing: the garden, Wren and the warden, the proof-heavy side panel,
// and the panels that bookend a run. The whole hedge topology is always
// readable — unvisited ground is pale, never a black void — so the cover
// shot shows a complete maze, a campaign in progress, and an event frozen
// mid-beat, at full size and shrunk alike.
import { GARDENS, TOTAL_FIREFLIES, CHAIN_WINDOW } from './config.js';
import { edgeKey, cellKey } from './maze.js';
import { hash01 } from './random.js';
import { mapPct, checklist, exitSteps, objective } from './world.js';

export const VW = 1280;
export const VH = 720;
const MAZE_BOX = { x: 12, y: 12, w: 922, h: 696 };
const HUD = { x: 946, y: 12, w: 322, h: 696 };
const SERIF = 'Georgia, "Times New Roman", serif';
const SANS = '"Segoe UI", system-ui, -apple-system, sans-serif';

export function fmtTime(sec) {
  const s = Math.max(0, Math.floor(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function mazeGeom(state) {
  const m = state.maze;
  const availW = MAZE_BOX.w - 20;
  const availH = MAZE_BOX.h - 76;
  const cell = Math.min(availW / m.w, availH / m.h);
  return {
    cell,
    ox: MAZE_BOX.x + (MAZE_BOX.w - cell * m.w) / 2,
    oy: MAZE_BOX.y + 42 + (availH - cell * m.h) / 2,
  };
}

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}
function fillRR(ctx, x, y, w, h, r, color) { rr(ctx, x, y, w, h, r); ctx.fillStyle = color; ctx.fill(); }
function strokeRR(ctx, x, y, w, h, r, color, lw = 1.5) {
  rr(ctx, x, y, w, h, r); ctx.strokeStyle = color; ctx.lineWidth = lw; ctx.stroke();
}
function text(ctx, str, x, y, font, color, align = 'left') {
  ctx.font = font; ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}
function pill(ctx, cx, cy, label, bg, fg, fontPx = 12) {
  ctx.font = `700 ${fontPx}px ${SANS}`;
  const w = ctx.measureText(label).width + 14;
  fillRR(ctx, cx - w / 2, cy - fontPx * 0.78, w, fontPx * 1.56, fontPx * 0.78, bg);
  text(ctx, label, cx, cy + 0.5, `700 ${fontPx}px ${SANS}`, fg, 'center');
  return w;
}

export function draw(state, ctx) {
  const pal = state.cfg.palette;
  state.buttons = [];
  ctx.fillStyle = pal.bg;
  ctx.fillRect(0, 0, VW, VH);
  drawGarden(state, ctx);
  drawHud(state, ctx);
  if (state.mode === 'title') drawTitle(state, ctx);
  else if (state.mode === 'clear') drawClear(state, ctx);
  else if (state.mode === 'win') drawWin(state, ctx);
  else if (state.mode === 'over') drawOver(state, ctx);
  else if (state.mode === 'pause') drawPause(state, ctx);
  if (state.fx.flash > 0.01) {
    ctx.globalAlpha = Math.min(0.6, state.fx.flash);
    ctx.fillStyle = state.fx.flashColor;
    ctx.fillRect(0, 0, VW, VH);
    ctx.globalAlpha = 1;
  }
}

function drawGarden(state, ctx) {
  const pal = state.cfg.palette;
  const m = state.maze;
  const g = mazeGeom(state);
  const { cell, ox, oy } = g;
  const cx = (x) => ox + (x + 0.5) * cell;
  const cy = (y) => oy + (y + 0.5) * cell;

  fillRR(ctx, MAZE_BOX.x, MAZE_BOX.y, MAZE_BOX.w, MAZE_BOX.h, 14, pal.panel);
  strokeRR(ctx, MAZE_BOX.x, MAZE_BOX.y, MAZE_BOX.w, MAZE_BOX.h, 14, pal.frame, 2);

  ctx.save();
  const trauma = state.fx.trauma;
  if (trauma > 0.01) {
    const s = trauma * trauma * 9;
    ctx.translate(Math.sin(state.time * 71) * s, Math.cos(state.time * 83) * s * 0.7);
  }

  // Floor: bright warm amber where Wren has walked, muted sage-tan where
  // she has only seen, cooler darker sage-grey where she has not — the
  // charted route reads at a glance, yet the topology never hides.
  for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) {
    const ck = cellKey(x, y);
    const checker = (x + y) % 2 === 0;
    let color;
    if (state.visited.has(ck)) color = checker ? pal.floorA : pal.floorB;
    else if (state.seen.has(ck)) color = checker ? pal.seenA : pal.seenB;
    else color = checker ? pal.paleA : pal.paleB;
    ctx.fillStyle = color;
    ctx.fillRect(ox + x * cell, oy + y * cell, cell + 0.5, cell + 0.5);
    // Speckle, tufts and the odd flower, stable per cell.
    const lit = state.visited.has(ck);
    for (let i = 0; i < 3; i++) {
      const hx = ox + (x + 0.15 + hash01(x, y, i * 3 + 1) * 0.7) * cell;
      const hy = oy + (y + 0.15 + hash01(x, y, i * 3 + 2) * 0.7) * cell;
      ctx.fillStyle = lit ? 'rgba(150,96,32,0.26)' : 'rgba(44,62,52,0.30)';
      ctx.beginPath(); ctx.arc(hx, hy, Math.max(1, cell * 0.028), 0, 7); ctx.fill();
    }
    if (hash01(x, y, 31) > 0.82) {
      const fx = ox + (x + 0.25 + hash01(x, y, 32) * 0.5) * cell;
      const fy = oy + (y + 0.25 + hash01(x, y, 33) * 0.5) * cell;
      ctx.strokeStyle = 'rgba(60,110,60,0.55)';
      ctx.lineWidth = Math.max(1, cell * 0.03);
      for (let b = -1; b <= 1; b++) {
        ctx.beginPath();
        ctx.moveTo(fx, fy + cell * 0.1);
        ctx.quadraticCurveTo(fx + b * cell * 0.05, fy, fx + b * cell * 0.09, fy - cell * 0.11);
        ctx.stroke();
      }
      if (hash01(x, y, 34) > 0.55) {
        ctx.fillStyle = lit ? '#e87a9c' : '#c9a0ae';
        ctx.beginPath(); ctx.arc(fx, fy - cell * 0.13, Math.max(1.6, cell * 0.05), 0, 7); ctx.fill();
        ctx.fillStyle = '#ffd75e';
        ctx.beginPath(); ctx.arc(fx, fy - cell * 0.13, Math.max(0.8, cell * 0.022), 0, 7); ctx.fill();
      }
    }
  }

  // Chalk marks under everything else that lives on the floor.
  for (const ck of state.chalk) {
    const [x, y] = ck.split(',').map(Number);
    ctx.strokeStyle = 'rgba(255,255,255,0.95)';
    ctx.lineWidth = Math.max(2.4, cell * 0.09);
    ctx.lineCap = 'round';
    const r = cell * 0.26;
    ctx.beginPath();
    ctx.moveTo(cx(x) - r, cy(y) - r); ctx.lineTo(cx(x) + r, cy(y) + r);
    ctx.moveTo(cx(x) + r, cy(y) - r); ctx.lineTo(cx(x) - r, cy(y) + r);
    ctx.stroke();
  }

  if (m.shrine) drawShrine(state, ctx, cx(m.shrine.x), cy(m.shrine.y), cell, m.shrine.used);
  for (const f of m.fireflies) if (!f.taken) drawFirefly(state, ctx, cx(f.x), cy(f.y), cell, f.x, f.y);
  for (const ck of m.thorns) {
    const [x, y] = ck.split(',').map(Number);
    drawThorn(ctx, cx(x), cy(y), cell);
  }
  for (const k of m.keys) if (!k.taken) drawKey(state, ctx, cx(k.x), cy(k.y), cell);

  drawHedges(state, ctx, g);
  drawDoors(state, ctx, g);
  // Gate last of the floor furniture: the arch stands over the hedge line
  // so the EXIT cell itself reads, not only its pill.
  drawGate(state, ctx, cx(m.exit.x), cy(m.exit.y), cell);

  // Compass route thread: dotted gold from Wren to the objective.
  if (state.compass.path && state.compass.t > 0) {
    const path = state.compass.path;
    ctx.save();
    ctx.lineCap = 'round';
    for (const [color, width] of [['rgba(255,255,255,0.85)', Math.max(5, cell * 0.17)], ['#ff9d00', Math.max(3.4, cell * 0.12)]]) {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.setLineDash([0.1, cell * 0.3]);
      ctx.beginPath();
      path.forEach((c, i) => { if (i === 0) ctx.moveTo(cx(c.x), cy(c.y)); else ctx.lineTo(cx(c.x), cy(c.y)); });
      ctx.stroke();
    }
    ctx.restore();
    const end = path[path.length - 1];
    pill(ctx, cx(end.x), cy(end.y) - cell * 0.95, `${state.compass.label} · ${state.compass.steps} STEPS`, '#3a2b13', '#ffd75e', 13);
  }
  if (state.hoverPath && state.hoverPath.length > 1 && state.mode === 'play') {
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = Math.max(2, cell * 0.06);
    ctx.setLineDash([2, 6]);
    ctx.beginPath();
    state.hoverPath.forEach((c, i) => { if (i === 0) ctx.moveTo(cx(c.x), cy(c.y)); else ctx.lineTo(cx(c.x), cy(c.y)); });
    ctx.stroke();
    ctx.restore();
  }

  // Rings and particles in cell space.
  for (const r of state.fx.rings) {
    const t = r.life / r.maxLife;
    ctx.globalAlpha = (1 - t) * 0.85;
    ctx.strokeStyle = r.color;
    ctx.lineWidth = 3.5 * (1 - t) + 1;
    ctx.beginPath();
    ctx.arc(cx(r.x), cy(r.y), t * r.maxR * cell, 0, 7);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  for (const p of state.fx.particles) {
    const t = 1 - p.life / p.maxLife;
    ctx.globalAlpha = Math.min(1, t * 1.6);
    ctx.fillStyle = p.color;
    const px = ox + (p.x + 0.5) * cell;
    const py = oy + (p.y + 0.5) * cell;
    if (p.shape === 'rect') {
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(p.life * (p.spin || 6));
      ctx.fillRect(-p.size * cell / 2, -p.size * cell / 4, p.size * cell, p.size * cell / 2);
      ctx.restore();
    } else {
      ctx.beginPath(); ctx.arc(px, py, Math.max(1.2, p.size * cell), 0, 7); ctx.fill();
    }
  }
  ctx.globalAlpha = 1;

  if (state.warden) drawWarden(state, ctx, cx(state.warden.px), cy(state.warden.py), cell);
  drawWren(state, ctx, cx(state.player.px), cy(state.player.py), cell);
  // Popups are smaller than they were and placed by collision avoidance:
  // try offsets around the event point and take the first that clears every
  // in-maze label (WREN/WARDEN/EXIT/DOOR/KEY/SHRINE) and earlier popups.
  const labelRects = [];
  const addLabel = (x, y, label, dy) => {
    const w = label.length * 7.6 + 16;
    let py = cy(y) + dy * cell;
    if (py < MAZE_BOX.y + 52) py = cy(y) + Math.abs(dy) * cell + 6;
    labelRects.push({ x: cx(x) - w / 2, y: py - 11, w, h: 22 });
  };
  addLabel(m.exit.x, m.exit.y, `★ EXIT · ${exitSteps(state)} STEPS`, -1.02);
  for (const k of m.keys) if (!k.taken) addLabel(k.x, k.y, 'KEY', -0.8);
  for (const d of m.doors) if (!d.open) addLabel((d.a.x + d.b.x) / 2, (d.a.y + d.b.y) / 2, 'DOOR', -0.78);
  if (m.shrine && !m.shrine.used) addLabel(m.shrine.x, m.shrine.y, 'SHRINE', -0.85);
  if (state.warden) addLabel(state.warden.px, state.warden.py, 'WARDEN', -1.0);
  addLabel(state.player.px, state.player.py, 'WREN', -1.0);
  const placed = [];
  const hits = (r) => [...labelRects, ...placed].some((o) =>
    r.x < o.x + o.w && r.x + r.w > o.x && r.y < o.y + o.h && r.y + r.h > o.y);
  for (const p of state.fx.popups) {
    const t = p.life / p.maxLife;
    const scale = p.life < 0.16 ? 0.6 + (p.life / 0.16) * 0.45 : 1.05 - Math.min(0.1, (p.life - 0.16) * 0.2);
    ctx.globalAlpha = t > 0.75 ? 1 - (t - 0.75) / 0.25 : 1;
    ctx.font = `800 ${Math.round((p.big ? 20 : 16) * scale)}px ${SANS}`;
    const w = ctx.measureText(p.text).width + 18;
    const h = p.big ? 29 : 25;
    const dir = cx(p.x) > MAZE_BOX.x + MAZE_BOX.w / 2 ? -1 : 1;
    const offsets = [
      [dir * 1.25, -1.05], [dir * 2.4, -1.05], [-dir * 1.25, -1.05],
      [-dir * 2.4, -1.05], [dir * 1.25, 0.6], [-dir * 1.25, 0.6],
      [dir * 1.25, -1.85], [0, 1.2], [0, -1.9],
      [dir * 2.1, -0.2], [-dir * 2.1, -0.2],
    ];
    let px = cx(p.x) + dir * cell * 1.25;
    let py = cy(p.y) - cell * 1.05;
    for (const [dx, dy] of offsets) {
      const qx = Math.max(MAZE_BOX.x + w / 2 + 6,
        Math.min(MAZE_BOX.x + MAZE_BOX.w - w / 2 - 6, cx(p.x) + dx * cell));
      const qy = Math.max(MAZE_BOX.y + 56,
        Math.min(MAZE_BOX.y + MAZE_BOX.h - 48, cy(p.y) + dy * cell));
      px = qx; py = qy;
      if (!hits({ x: qx - w / 2, y: qy - h / 2, w, h })) break;
    }
    placed.push({ x: px - w / 2, y: py - h / 2, w, h });
    fillRR(ctx, px - w / 2, py - h / 2, w, h, h / 2, 'rgba(26,18,8,0.88)');
    strokeRR(ctx, px - w / 2, py - h / 2, w, h, h / 2, p.color, 2);
    text(ctx, p.text, px, py + 1, ctx.font, p.color, 'center');
    ctx.globalAlpha = 1;
  }
  drawLabels(state, ctx, g);
  ctx.restore();

  // Banner strip over the maze top, message strip along the bottom.
  const danger = state.bannerKind === 'danger';
  const pulse = danger ? 0.5 + Math.sin(state.time * 7) * 0.5 : 0;
  fillRR(ctx, MAZE_BOX.x + 10, MAZE_BOX.y + 8, MAZE_BOX.w - 20, 30, 9,
    danger ? `rgb(${120 + pulse * 70},32,32)` : state.bannerKind === 'good' ? '#1f5a44' : pal.banner);
  text(ctx, `GARDEN ${state.garden + 1}/6`, MAZE_BOX.x + 22, MAZE_BOX.y + 24, `700 13px ${SANS}`, pal.accent);
  text(ctx, state.banner, MAZE_BOX.x + MAZE_BOX.w / 2 + 30, MAZE_BOX.y + 24, `700 16.5px ${SANS}`, '#fff6e0', 'center');

  const hint = state.messageT > 0 ? state.message
    : 'WASD / arrows move · click a lit cell to walk · C compass · X chalk · F shears · Q flare';
  fillRR(ctx, MAZE_BOX.x + 10, MAZE_BOX.y + MAZE_BOX.h - 36, MAZE_BOX.w - 20, 27, 8, 'rgba(0,0,0,0.28)');
  text(ctx, hint, MAZE_BOX.x + MAZE_BOX.w / 2, MAZE_BOX.y + MAZE_BOX.h - 22,
    `${state.messageT > 0 ? '700' : '500'} 14px ${SANS}`, state.messageT > 0 ? '#ffe9a8' : 'rgba(255,246,224,0.75)', 'center');
}

function drawHedges(state, ctx, g) {
  const pal = state.cfg.palette;
  const m = state.maze;
  const { cell, ox, oy } = g;
  const segments = [];
  // Outer hedge ring.
  for (let x = 0; x < m.w; x++) {
    segments.push([ox + x * cell, oy, ox + (x + 1) * cell, oy]);
    segments.push([ox + x * cell, oy + m.h * cell, ox + (x + 1) * cell, oy + m.h * cell]);
  }
  for (let y = 0; y < m.h; y++) {
    segments.push([ox, oy + y * cell, ox, oy + (y + 1) * cell]);
    segments.push([ox + m.w * cell, oy + y * cell, ox + m.w * cell, oy + (y + 1) * cell]);
  }
  const shearedSegs = [];
  for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) {
    if (x + 1 < m.w) {
      const ek = edgeKey(x, y, x + 1, y);
      if (m.walls.has(ek)) {
        const seg = [ox + (x + 1) * cell, oy + y * cell, ox + (x + 1) * cell, oy + (y + 1) * cell, x, y, 1];
        if (state.sheared.has(ek)) shearedSegs.push(seg); else segments.push(seg);
      }
    }
    if (y + 1 < m.h) {
      const ek = edgeKey(x, y, x, y + 1);
      if (m.walls.has(ek)) {
        const seg = [ox + x * cell, oy + (y + 1) * cell, ox + (x + 1) * cell, oy + (y + 1) * cell, x, y, 2];
        if (state.sheared.has(ek)) shearedSegs.push(seg); else segments.push(seg);
      }
    }
  }
  ctx.lineCap = 'round';
  const pass = (width, color) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    for (const s of segments) { ctx.moveTo(s[0], s[1]); ctx.lineTo(s[2], s[3]); }
    ctx.stroke();
  };
  // Soft shadow, dark outline, leafy body, light core.
  ctx.save();
  ctx.translate(2.5, 3.5);
  ctx.globalAlpha = 0.28;
  pass(cell * 0.4, '#000000');
  ctx.restore();
  pass(cell * 0.42, pal.hedgeDark);
  pass(cell * 0.34, pal.hedge);
  pass(cell * 0.16, pal.hedgeLight);
  // Leaf speckle and berries along the hedge tops.
  for (const s of segments) {
    if (s.length < 7) continue;
    for (let i = 0; i < 3; i++) {
      const t = 0.18 + hash01(s[4], s[5], s[6] * 10 + i) * 0.64;
      const off = (hash01(s[4], s[5], s[6] * 10 + i + 40) - 0.5) * cell * 0.2;
      const px = s[0] + (s[2] - s[0]) * t + (s[2] === s[0] ? off : 0);
      const py = s[1] + (s[3] - s[1]) * t + (s[3] === s[1] ? off : 0);
      ctx.fillStyle = hash01(s[4], s[5], s[6] * 10 + i + 80) > 0.86 ? pal.berry : 'rgba(255,255,255,0.20)';
      ctx.beginPath();
      ctx.arc(px, py, Math.max(1.1, cell * 0.038), 0, 7);
      ctx.fill();
    }
  }
  // Sheared gaps: stubble and fallen cut leaves where the hedge was cut.
  for (const s of shearedSegs) {
    const mx = (s[0] + s[2]) / 2, my = (s[1] + s[3]) / 2;
    ctx.strokeStyle = pal.hedgeDark;
    ctx.lineWidth = Math.max(2, cell * 0.07);
    ctx.beginPath();
    ctx.moveTo(s[0] + (s[2] - s[0]) * 0.06, s[1] + (s[3] - s[1]) * 0.06);
    ctx.lineTo(s[0] + (s[2] - s[0]) * 0.2, s[1] + (s[3] - s[1]) * 0.2);
    ctx.moveTo(s[0] + (s[2] - s[0]) * 0.8, s[1] + (s[3] - s[1]) * 0.8);
    ctx.lineTo(s[0] + (s[2] - s[0]) * 0.94, s[1] + (s[3] - s[1]) * 0.94);
    ctx.stroke();
    for (let i = 0; i < 7; i++) {
      const a = hash01(s[4], s[5], 90 + i) * Math.PI * 2;
      const r = cell * (0.08 + hash01(s[4], s[5], 99 + i) * 0.22);
      ctx.fillStyle = i % 2 ? pal.hedgeLight : '#cde6a8';
      ctx.beginPath();
      ctx.ellipse(mx + Math.cos(a) * r, my + Math.sin(a) * r * 0.7, cell * 0.07, cell * 0.035, a, 0, 7);
      ctx.fill();
    }
  }
}

function drawDoors(state, ctx, g) {
  const m = state.maze;
  const { cell, ox, oy } = g;
  for (const d of m.doors) {
    const vertical = d.a.x !== d.b.x; // door slab runs vertically
    const mx = ox + ((d.a.x + d.b.x) / 2 + 0.5) * cell;
    const my = oy + ((d.a.y + d.b.y) / 2 + 0.5) * cell;
    const len = cell * 0.96;
    const thick = cell * 0.3;
    ctx.save();
    ctx.translate(mx, my);
    if (!vertical) ctx.rotate(Math.PI / 2);
    if (d.open) {
      // Open: two posts and a worn threshold, the way is clear.
      fillRR(ctx, -thick / 2, -len / 2, thick, len * 0.16, 3, '#8a5a24');
      fillRR(ctx, -thick / 2, len / 2 - len * 0.16, thick, len * 0.16, 3, '#8a5a24');
      ctx.fillStyle = 'rgba(255,215,94,0.35)';
      ctx.fillRect(-thick / 2, -len * 0.34, thick, len * 0.68);
    } else {
      ctx.shadowColor = 'rgba(255,176,58,0.65)';
      ctx.shadowBlur = 10;
      fillRR(ctx, -thick / 2, -len / 2, thick, len, 4, '#b97a26');
      ctx.shadowBlur = 0;
      fillRR(ctx, -thick / 2 + 2, -len / 2 + 2, thick - 4, len - 4, 3, '#d99a36');
      ctx.strokeStyle = '#8a5a24';
      ctx.lineWidth = Math.max(1.4, cell * 0.035);
      for (let i = 1; i < 4; i++) {
        ctx.beginPath();
        ctx.moveTo(-thick / 2 + 2, -len / 2 + (len / 4) * i);
        ctx.lineTo(thick / 2 - 2, -len / 2 + (len / 4) * i);
        ctx.stroke();
      }
      // Keyhole.
      ctx.fillStyle = '#3a2408';
      ctx.beginPath(); ctx.arc(0, -cell * 0.05, Math.max(2.4, cell * 0.075), 0, 7); ctx.fill();
      ctx.fillRect(-cell * 0.035, -cell * 0.05, cell * 0.07, cell * 0.16);
      ctx.strokeStyle = '#ffd75e';
      ctx.lineWidth = Math.max(1.6, cell * 0.04);
      ctx.beginPath(); ctx.arc(0, -cell * 0.05, Math.max(3.4, cell * 0.11), 0, 7); ctx.stroke();
    }
    ctx.restore();
  }
}

function drawGate(state, ctx, x, y, cell) {
  const s = cell * 1.72;
  const glow = ctx.createRadialGradient(x, y, 2, x, y, s * 1.35);
  glow.addColorStop(0, 'rgba(255,205,64,0.80)');
  glow.addColorStop(0.45, 'rgba(255,190,58,0.38)');
  glow.addColorStop(1, 'rgba(255,215,94,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(x - s * 1.35, y - s * 1.35, s * 2.7, s * 2.7);
  // Pool of light on the ground under the arch.
  ctx.fillStyle = 'rgba(255,224,130,0.55)';
  ctx.beginPath(); ctx.ellipse(x, y + s * 0.44, s * 0.52, s * 0.16, 0, 0, 7); ctx.fill();
  // Arch: two gold posts, a curved lintel, rays behind the opening.
  ctx.fillStyle = 'rgba(255,246,205,0.96)';
  ctx.beginPath();
  ctx.moveTo(x - s * 0.3, y + s * 0.46);
  ctx.lineTo(x - s * 0.3, y - s * 0.08);
  ctx.quadraticCurveTo(x, y - s * 0.62, x + s * 0.3, y - s * 0.08);
  ctx.lineTo(x + s * 0.3, y + s * 0.46);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#b97f14';
  ctx.shadowColor = 'rgba(255,176,58,0.9)';
  ctx.shadowBlur = cell * 0.32;
  ctx.lineWidth = Math.max(4.5, cell * 0.16);
  ctx.beginPath();
  ctx.moveTo(x - s * 0.38, y + s * 0.48);
  ctx.lineTo(x - s * 0.38, y - s * 0.1);
  ctx.quadraticCurveTo(x, y - s * 0.72, x + s * 0.38, y - s * 0.1);
  ctx.lineTo(x + s * 0.38, y + s * 0.48);
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = 'rgba(185,127,20,0.75)';
  ctx.lineWidth = Math.max(1.6, cell * 0.045);
  for (let i = -1; i <= 1; i++) {
    ctx.beginPath();
    ctx.moveTo(x + i * s * 0.17, y + s * 0.46);
    ctx.lineTo(x + i * s * 0.17, y - s * 0.3 + Math.abs(i) * s * 0.1);
    ctx.stroke();
  }
  drawStar(ctx, x, y - s * 0.52, Math.max(8, cell * 0.27), '#ffcf3d');
}

function drawStar(ctx, x, y, r, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const rad = i % 2 === 0 ? r : r * 0.45;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const px = x + Math.cos(a) * rad, py = y + Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
}

function drawShrine(state, ctx, x, y, cell, used) {
  const s = cell;
  if (!used) {
    const glow = ctx.createRadialGradient(x, y, 2, x, y, s * 0.95);
    glow.addColorStop(0, 'rgba(94,224,192,0.5)');
    glow.addColorStop(1, 'rgba(94,224,192,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(x - s, y - s, s * 2, s * 2);
  }
  ctx.fillStyle = used ? '#8b93a0' : '#aeb8c4';
  fillRR(ctx, x - s * 0.34, y - s * 0.3, s * 0.14, s * 0.72, 3, ctx.fillStyle);
  fillRR(ctx, x + s * 0.2, y - s * 0.3, s * 0.14, s * 0.72, 3, ctx.fillStyle);
  fillRR(ctx, x - s * 0.42, y - s * 0.46, s * 0.84, s * 0.18, 4, used ? '#79828f' : '#c3ccd8');
  fillRR(ctx, x - s * 0.44, y + s * 0.38, s * 0.88, s * 0.13, 3, used ? '#79828f' : '#c3ccd8');
  // Teal gem, breathing gently until claimed.
  const pulse = used ? 0.5 : 0.85 + Math.sin(state.time * 3.2) * 0.15;
  ctx.save();
  ctx.translate(x, y - s * 0.02);
  ctx.rotate(Math.PI / 4);
  ctx.fillStyle = used ? '#5a7a72' : '#2fd8b0';
  ctx.globalAlpha = pulse;
  const gr = s * 0.17;
  ctx.fillRect(-gr / 1.4, -gr / 1.4, gr * 1.42, gr * 1.42);
  ctx.restore();
  ctx.globalAlpha = 1;
}

function drawFirefly(state, ctx, x, y, cell, gx, gy) {
  const bob = Math.sin(state.time * 2.6 + gx * 1.7 + gy) * cell * 0.07;
  const yy = y + bob;
  const glow = ctx.createRadialGradient(x, yy, 1, x, yy, cell * 0.52);
  glow.addColorStop(0, 'rgba(255,233,122,0.85)');
  glow.addColorStop(1, 'rgba(255,233,122,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(x - cell * 0.52, yy - cell * 0.52, cell * 1.04, cell * 1.04);
  // Wings flutter, body glows gold.
  const flap = Math.sin(state.time * 26 + gx) * 0.5;
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.translate(x, yy - cell * 0.06);
    ctx.rotate(side * (0.7 + flap * 0.35));
    ctx.beginPath();
    ctx.ellipse(side * cell * 0.16, 0, cell * 0.17, cell * 0.07, 0, 0, 7);
    ctx.fill();
    ctx.restore();
  }
  ctx.fillStyle = '#ffdf4d';
  ctx.beginPath(); ctx.arc(x, yy, Math.max(3, cell * 0.13), 0, 7); ctx.fill();
  ctx.fillStyle = '#8a5a24';
  ctx.beginPath(); ctx.arc(x, yy - cell * 0.1, Math.max(1.8, cell * 0.07), 0, 7); ctx.fill();
}

function drawThorn(ctx, x, y, cell) {
  ctx.fillStyle = 'rgba(90,20,40,0.35)';
  ctx.beginPath(); ctx.ellipse(x, y + cell * 0.16, cell * 0.3, cell * 0.12, 0, 0, 7); ctx.fill();
  for (let i = 0; i < 7; i++) {
    const a = -Math.PI / 2 + (i - 3) * 0.42;
    const len = cell * (0.34 - Math.abs(i - 3) * 0.045);
    ctx.strokeStyle = i % 2 ? '#d92b5c' : '#f04a78';
    ctx.lineWidth = Math.max(2.2, cell * 0.075);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x, y + cell * 0.18);
    ctx.quadraticCurveTo(x + Math.cos(a) * len * 0.5, y + cell * 0.18 + Math.sin(a) * len * 0.6,
      x + Math.cos(a) * len, y + cell * 0.18 + Math.sin(a) * len);
    ctx.stroke();
  }
  ctx.fillStyle = '#7a1f3d';
  ctx.beginPath(); ctx.arc(x, y + cell * 0.16, Math.max(2.6, cell * 0.09), 0, 7); ctx.fill();
}

function drawKey(state, ctx, x, y, cell) {
  const bob = Math.sin(state.time * 3) * cell * 0.05;
  const yy = y + bob;
  const glow = ctx.createRadialGradient(x, yy, 1, x, yy, cell * 0.55);
  glow.addColorStop(0, 'rgba(255,215,94,0.7)');
  glow.addColorStop(1, 'rgba(255,215,94,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(x - cell * 0.55, yy - cell * 0.55, cell * 1.1, cell * 1.1);
  ctx.save();
  ctx.translate(x, yy);
  ctx.rotate(-0.6);
  ctx.strokeStyle = '#c99327';
  ctx.lineWidth = Math.max(3, cell * 0.1);
  ctx.beginPath(); ctx.arc(-cell * 0.16, 0, cell * 0.17, 0, 7); ctx.stroke();
  ctx.strokeStyle = '#e8b23e';
  ctx.lineWidth = Math.max(2.4, cell * 0.075);
  ctx.beginPath();
  ctx.moveTo(-cell * 0.02, 0); ctx.lineTo(cell * 0.34, 0);
  ctx.moveTo(cell * 0.22, 0); ctx.lineTo(cell * 0.22, cell * 0.15);
  ctx.moveTo(cell * 0.34, 0); ctx.lineTo(cell * 0.34, cell * 0.19);
  ctx.stroke();
  ctx.restore();
}

function drawWren(state, ctx, x, y, cell) {
  const p = state.player;
  const s = cell * 1.28;
  const blink = state.invuln > 0 && state.mode === 'play' && Math.floor(state.time * 9) % 2 === 0;
  ctx.save();
  if (blink) ctx.globalAlpha = 0.45;
  // Lantern glow first, flickering like a real flame.
  const flicker = 0.9 + Math.sin(state.time * 11) * 0.06 + Math.sin(state.time * 23) * 0.04;
  const glow = ctx.createRadialGradient(x, y, 2, x, y, s * 1.05 * flicker);
  glow.addColorStop(0, 'rgba(255,196,86,0.5)');
  glow.addColorStop(1, 'rgba(255,196,86,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(x - s * 1.1, y - s * 1.1, s * 2.2, s * 2.2);
  // Shadow, then squash-and-stretch around the cloak.
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath(); ctx.ellipse(x, y + s * 0.42, s * 0.3, s * 0.1, 0, 0, 7); ctx.fill();
  const sq = Math.max(-1, Math.min(1, p.squash));
  ctx.translate(x, y + s * 0.42);
  ctx.scale(1 + sq * 0.13, 1 - sq * 0.11);
  ctx.translate(-x, -(y + s * 0.42));
  // Cloak.
  ctx.fillStyle = '#5a3a8a';
  ctx.beginPath();
  ctx.moveTo(x - s * 0.3, y + s * 0.42);
  ctx.quadraticCurveTo(x - s * 0.34, y - s * 0.12, x - s * 0.16, y - s * 0.34);
  ctx.quadraticCurveTo(x, y - s * 0.52, x + s * 0.16, y - s * 0.34);
  ctx.quadraticCurveTo(x + s * 0.34, y - s * 0.12, x + s * 0.3, y + s * 0.42);
  ctx.quadraticCurveTo(x, y + s * 0.32, x - s * 0.3, y + s * 0.42);
  ctx.fill();
  ctx.fillStyle = '#6d4aa3';
  ctx.beginPath();
  ctx.moveTo(x - s * 0.2, y + s * 0.4);
  ctx.quadraticCurveTo(x - s * 0.22, y - s * 0.1, x, y - s * 0.3);
  ctx.quadraticCurveTo(x + s * 0.22, y - s * 0.1, x + s * 0.2, y + s * 0.4);
  ctx.quadraticCurveTo(x, y + s * 0.3, x - s * 0.2, y + s * 0.4);
  ctx.fill();
  // Hood and face.
  ctx.fillStyle = '#4a2f73';
  ctx.beginPath(); ctx.arc(x, y - s * 0.3, s * 0.21, 0, 7); ctx.fill();
  ctx.fillStyle = '#f2c9a0';
  ctx.beginPath(); ctx.arc(x + p.facing.x * s * 0.03, y - s * 0.27 + p.facing.y * s * 0.02, s * 0.135, 0, 7); ctx.fill();
  ctx.fillStyle = '#2b1d3d';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(x + side * s * 0.055 + p.facing.x * s * 0.03, y - s * 0.28 + p.facing.y * s * 0.02, Math.max(1.4, s * 0.022), 0, 7);
    ctx.fill();
  }
  ctx.strokeStyle = '#a86a4a';
  ctx.lineWidth = Math.max(1.2, s * 0.02);
  ctx.beginPath();
  ctx.arc(x + p.facing.x * s * 0.03, y - s * 0.22, s * 0.05, 0.15 * Math.PI, 0.85 * Math.PI);
  ctx.stroke();
  // Scarf.
  ctx.fillStyle = '#e2543e';
  fillRR(ctx, x - s * 0.15, y - s * 0.13, s * 0.3, s * 0.09, s * 0.045, '#e2543e');
  // Lantern in the leading hand.
  const lx = x + (p.facing.x >= 0 ? 1 : -1) * s * 0.36;
  const ly = y + s * 0.12;
  ctx.strokeStyle = '#3a2b13';
  ctx.lineWidth = Math.max(1.6, s * 0.03);
  ctx.beginPath(); ctx.moveTo(x + (p.facing.x >= 0 ? 1 : -1) * s * 0.2, y + s * 0.02); ctx.lineTo(lx, ly - s * 0.14); ctx.stroke();
  fillRR(ctx, lx - s * 0.09, ly - s * 0.13, s * 0.18, s * 0.26, 3, '#3a2b13');
  fillRR(ctx, lx - s * 0.06, ly - s * 0.09, s * 0.12, s * 0.18, 2, '#ffd75e');
  ctx.fillStyle = '#fff3c4';
  ctx.beginPath(); ctx.arc(lx, ly, s * 0.04 * flicker, 0, 7); ctx.fill();
  ctx.restore();
}

function drawWarden(state, ctx, x, y, cell) {
  const w = state.warden;
  const s = cell * 1.34;
  const hunting = w.mode === 'hunt';
  ctx.save();
  if (hunting) {
    const glow = ctx.createRadialGradient(x, y, 2, x, y, s * 0.95);
    glow.addColorStop(0, 'rgba(226,84,62,0.45)');
    glow.addColorStop(1, 'rgba(226,84,62,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(x - s, y - s, s * 2, s * 2);
  }
  ctx.fillStyle = 'rgba(0,0,0,0.38)';
  ctx.beginPath(); ctx.ellipse(x, y + s * 0.44, s * 0.32, s * 0.1, 0, 0, 7); ctx.fill();
  // Tall dark cloak, tattered hem.
  ctx.fillStyle = '#1d1a2e';
  ctx.beginPath();
  ctx.moveTo(x - s * 0.32, y + s * 0.46);
  ctx.lineTo(x - s * 0.2, y + s * 0.34);
  ctx.lineTo(x - s * 0.1, y + s * 0.46);
  ctx.lineTo(x, y + s * 0.34);
  ctx.lineTo(x + s * 0.1, y + s * 0.46);
  ctx.lineTo(x + s * 0.2, y + s * 0.34);
  ctx.lineTo(x + s * 0.32, y + s * 0.46);
  ctx.quadraticCurveTo(x + s * 0.36, y - s * 0.16, x + s * 0.17, y - s * 0.4);
  ctx.quadraticCurveTo(x, y - s * 0.6, x - s * 0.17, y - s * 0.4);
  ctx.quadraticCurveTo(x - s * 0.36, y - s * 0.16, x - s * 0.32, y + s * 0.46);
  ctx.fill();
  ctx.strokeStyle = hunting ? '#e2543e' : '#3d3663';
  ctx.lineWidth = Math.max(1.8, s * 0.035);
  ctx.stroke();
  // Hood void and red eyes.
  ctx.fillStyle = '#0c0a18';
  ctx.beginPath(); ctx.arc(x, y - s * 0.34, s * 0.2, 0, 7); ctx.fill();
  const eyeGlow = hunting ? 1 : 0.75;
  ctx.fillStyle = `rgba(255,64,48,${eyeGlow})`;
  for (const side of [-1, 1]) {
    ctx.beginPath(); ctx.arc(x + side * s * 0.075, y - s * 0.35, Math.max(2, s * 0.038), 0, 7); ctx.fill();
  }
  // Pale lantern.
  const lx = x - s * 0.38, ly = y + s * 0.1;
  fillRR(ctx, lx - s * 0.08, ly - s * 0.12, s * 0.16, s * 0.24, 3, '#141126');
  fillRR(ctx, lx - s * 0.05, ly - s * 0.08, s * 0.1, s * 0.16, 2, w.stunT > 0 ? '#8b93a0' : '#b8e6ff');
  if (w.stunT > 0) {
    for (let i = 0; i < 3; i++) {
      const a = state.time * 4 + (i * Math.PI * 2) / 3;
      drawStar(ctx, x + Math.cos(a) * s * 0.3, y - s * 0.58 + Math.sin(a) * s * 0.07, Math.max(4, s * 0.09), '#ffd75e');
    }
  }
  ctx.restore();
}

function drawLabels(state, ctx, g) {
  const m = state.maze;
  const { cell, ox, oy } = g;
  const cx = (x) => ox + (x + 0.5) * cell;
  const cy = (y) => oy + (y + 0.5) * cell;
  const place = (x, y, label, bg, fg, dy = -0.92) => {
    let py = cy(y) + dy * cell;
    if (py < MAZE_BOX.y + 52) py = cy(y) + Math.abs(dy) * cell + 6;
    const half = label.length * 4.2 + 12;
    const px = Math.max(MAZE_BOX.x + half, Math.min(MAZE_BOX.x + MAZE_BOX.w - half, cx(x)));
    pill(ctx, px, py, label, bg, fg, 12);
  };
  place(m.exit.x, m.exit.y, `★ EXIT · ${exitSteps(state)} STEPS`, '#3a2b13', '#ffd75e', -1.02);
  for (const k of m.keys) if (!k.taken) place(k.x, k.y, 'KEY', '#3a2b13', '#ffd75e', -0.8);
  for (const d of m.doors) {
    if (!d.open) place((d.a.x + d.b.x) / 2, (d.a.y + d.b.y) / 2, 'DOOR', '#5a3a10', '#ffcf7a', -0.78);
  }
  if (m.shrine && !m.shrine.used) place(m.shrine.x, m.shrine.y, 'SHRINE', '#123d33', '#5ee0c0', -0.85);
  if (state.warden) {
    place(state.warden.px, state.warden.py, 'WARDEN', '#3d0f14', '#ff8a7a', -1.0);
  }
  place(state.player.px, state.player.py, 'WREN', '#2b1d4d', '#e6d9ff', -1.0);
}

// ---------- Side panel: the structured proof ----------
function drawHud(state, ctx) {
  const pal = state.cfg.palette;
  const m = state.maze;
  const x = HUD.x, w = HUD.w;
  fillRR(ctx, x, HUD.y, w, HUD.h, 14, pal.panel);
  strokeRR(ctx, x, HUD.y, w, HUD.h, 14, pal.frame, 2);
  const ix = x + 16, iw = w - 32;

  text(ctx, 'EMBER LANTERN MAZE', ix, 36, `700 24px ${SERIF}`, pal.accent);
  text(ctx, `Garden ${state.garden + 1}/6 · ${state.cfg.name}`, ix, 60, `600 16px ${SANS}`, '#fff6e0');

  // Campaign ladder.
  for (let i = 0; i < GARDENS.length; i++) {
    const lx = ix + 17 + i * 48;
    const done = i < state.garden || state.mode === 'win';
    const current = i === state.garden && state.mode !== 'win';
    ctx.beginPath(); ctx.arc(lx, 86, 15, 0, 7);
    ctx.fillStyle = done ? '#2e7a4a' : current ? pal.accent : 'rgba(255,255,255,0.10)';
    ctx.fill();
    if (current) { ctx.strokeStyle = '#fff6e0'; ctx.lineWidth = 2.4; ctx.stroke(); }
    text(ctx, done ? '✓' : String(i + 1), lx, 87, `800 15px ${SANS}`, done || current ? '#1c1408' : 'rgba(255,246,224,0.6)', 'center');
  }

  // Stat boxes.
  const stats = [
    ['TIME', fmtTime(state.gardenTime)], ['MOVES', String(state.gardenMoves)],
    ['SCORE', state.score.toLocaleString('en-US')], ['PAR', `${m.parMoves} · ${fmtTime(m.parTime)}`],
  ];
  stats.forEach(([label, value], i) => {
    const bx = ix + (i % 2) * (iw / 2 + 4);
    const by = 108 + Math.floor(i / 2) * 52;
    fillRR(ctx, bx, by, iw / 2 - 4, 46, 9, 'rgba(0,0,0,0.30)');
    strokeRR(ctx, bx, by, iw / 2 - 4, 46, 9, 'rgba(255,255,255,0.14)');
    text(ctx, label, bx + 10, by + 13, `700 11px ${SANS}`, 'rgba(255,246,224,0.6)');
    text(ctx, value, bx + 10, by + 32, `800 ${label === 'PAR' ? 17 : 21}px ${SANS}`, label === 'SCORE' ? pal.accent : '#fff6e0');
  });

  // Hearts, fireflies, chain meter.
  for (let i = 0; i < 3; i++) drawHeart(ctx, ix + 13 + i * 27, 228, 11, i < state.hearts ? '#f04a78' : 'rgba(255,255,255,0.16)');
  text(ctx, `Fireflies ${state.firefliesTotal}/${TOTAL_FIREFLIES}`, ix + 96, 228, `700 15px ${SANS}`, '#ffe97a');
  if (state.keysHeld > 0) text(ctx, `Key ×${state.keysHeld}`, ix + iw, 228, `800 15px ${SANS}`, '#ffd75e', 'right');
  const chainLeft = state.chain.n > 0 ? Math.max(0, CHAIN_WINDOW - (state.gardenMoves - state.chain.lastMove)) : 0;
  text(ctx, state.chain.n > 1 ? `CHAIN x${state.chain.n} · ${chainLeft} moves left` : state.chain.n === 1 ? `Chain started · ${chainLeft} moves` : 'Chain fireflies for x5',
    ix, 252, `700 13px ${SANS}`, state.chain.n > 1 ? '#ffd75e' : 'rgba(255,246,224,0.65)');
  for (let i = 0; i < 5; i++) {
    fillRR(ctx, ix + 168 + i * 24, 245, 19, 13, 4, i < state.chain.n ? '#ffb03a' : 'rgba(255,255,255,0.12)');
  }

  // Objective checklist.
  fillRR(ctx, ix, 266, iw, 84, 10, 'rgba(0,0,0,0.26)');
  strokeRR(ctx, ix, 266, iw, 84, 10, 'rgba(255,255,255,0.12)');
  checklist(state).forEach((item, i) => {
    const ly = 284 + i * 25;
    fillRR(ctx, ix + 12, ly - 9, 18, 18, 5, item.done ? '#2e7a4a' : 'rgba(255,255,255,0.10)');
    if (item.done) text(ctx, '✓', ix + 21, ly + 1, `800 14px ${SANS}`, '#ffffff', 'center');
    text(ctx, item.label, ix + 40, ly, `${item.done ? '600' : '700'} 15.5px ${SANS}`,
      item.done ? 'rgba(255,246,224,0.55)' : '#fff6e0');
  });

  // Tools row: four labeled buttons with counts and keys.
  const toolDefs = [
    ['compass', 'COMPASS', 'C', 1], ['chalk', 'CHALK', 'X', 2],
    ['shears', 'SHEARS', 'F', 3], ['flare', 'FLARE', 'Q', 3],
  ];
  toolDefs.forEach(([id, label, key, unlock], i) => {
    const bx = ix + i * (iw / 4 + 2);
    const bw = iw / 4 - 6;
    const locked = state.cfg.tools[id] === 0;
    const count = state.tools[id];
    const active = !locked && count > 0;
    fillRR(ctx, bx, 360, bw, 52, 9, active ? 'rgba(255,215,94,0.16)' : 'rgba(0,0,0,0.30)');
    strokeRR(ctx, bx, 360, bw, 52, 9, active ? pal.accent : 'rgba(255,255,255,0.14)', active ? 2 : 1.2);
    text(ctx, label, bx + bw / 2, 374, `800 11.5px ${SANS}`, active ? '#fff6e0' : 'rgba(255,246,224,0.4)', 'center');
    text(ctx, locked ? `GARDEN ${unlock}` : `${key} · ×${count}`, bx + bw / 2, 394,
      `700 ${locked ? 10 : 14}px ${SANS}`, active ? pal.accent : 'rgba(255,246,224,0.4)', 'center');
    state.buttons.push({ id: `tool-${id}`, x: bx, y: 360, w: bw, h: 52 });
  });

  // Minimap.
  text(ctx, `MAP — ${mapPct(state)}% CHARTED`, ix, 430, `800 13px ${SANS}`, 'rgba(255,246,224,0.8)');
  drawMinimap(state, ctx, ix, 442, iw, 128);
  text(ctx, '★ gate   ◆ brass key   ✦ firefly   ✖ thorn', ix, 586, `600 12.5px ${SANS}`, 'rgba(255,246,224,0.7)');
  text(ctx, '● Wren   ● warden   X chalk   ◆ shrine +300', ix, 604, `600 12.5px ${SANS}`, 'rgba(255,246,224,0.7)');

  // Panel buttons.
  const btns = [
    ['pause', state.mode === 'pause' ? 'RESUME (P)' : 'PAUSE (P)'],
    ['restart', 'RESTART (R)'],
    ['mute', state.audio.muted ? 'SOUND OFF (M)' : 'SOUND ON (M)'],
  ];
  btns.forEach(([id, label], i) => {
    const bx = ix + i * (iw / 3 + 3);
    const bw = iw / 3 - 6;
    fillRR(ctx, bx, 618, bw, 34, 8, 'rgba(0,0,0,0.32)');
    strokeRR(ctx, bx, 618, bw, 34, 8, 'rgba(255,255,255,0.18)');
    text(ctx, label, bx + bw / 2, 636, `700 11.5px ${SANS}`, '#fff6e0', 'center');
    state.buttons.push({ id, x: bx, y: 618, w: bw, h: 34 });
  });
  const obj = objective(state);
  text(ctx, state.warden
    ? (state.warden.mode === 'hunt' ? 'Warden: HUNTING you' : state.warden.mode === 'stunned' ? 'Warden: stunned' : 'Warden patrols the hedge')
    : 'No warden in this garden', ix, 670, `700 13px ${SANS}`,
    state.warden && state.warden.mode === 'hunt' ? '#ff8a7a' : 'rgba(255,246,224,0.75)');
  text(ctx, `seed ${state.seed}`, ix + iw, 670, `600 12px ${SANS}`, 'rgba(255,246,224,0.45)', 'right');
  text(ctx, state.mode === 'win' ? 'Campaign complete — six gardens charted'
    : `Objective: ${obj.kind === 'key' ? 'brass key' : 'Golden Gate'} · EXIT ${exitSteps(state)} steps`,
    ix, 692, `600 12.5px ${SANS}`, 'rgba(255,246,224,0.6)');
}

function drawHeart(ctx, x, y, s, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x, y + s * 0.85);
  ctx.bezierCurveTo(x - s * 1.25, y, x - s * 0.7, y - s * 1.05, x, y - s * 0.35);
  ctx.bezierCurveTo(x + s * 0.7, y - s * 1.05, x + s * 1.25, y, x, y + s * 0.85);
  ctx.fill();
}

function drawMinimap(state, ctx, x, y, w, h) {
  const pal = state.cfg.palette;
  const m = state.maze;
  fillRR(ctx, x, y, w, h, 10, 'rgba(0,0,0,0.42)');
  strokeRR(ctx, x, y, w, h, 10, 'rgba(255,255,255,0.16)');
  const cellX = (w - 16) / m.w;
  const cellY = (h - 16) / m.h;
  const cell = Math.min(cellX, cellY);
  const ox = x + 8;
  const oy = y + 8;
  for (let cy = 0; cy < m.h; cy++) for (let cx = 0; cx < m.w; cx++) {
    const ck = cellKey(cx, cy);
    ctx.fillStyle = state.visited.has(ck) ? '#ffdf8f' : state.seen.has(ck) ? '#687a5e' : '#1e2a22';
    ctx.fillRect(ox + cx * cellX, oy + cy * cellY, cellX - 0.4, cellY - 0.4);
  }
  ctx.strokeStyle = pal.hedgeDark;
  ctx.lineWidth = Math.max(1, cell * 0.22);
  ctx.beginPath();
  for (let cy = 0; cy < m.h; cy++) for (let cx = 0; cx < m.w; cx++) {
    if (cx + 1 < m.w && m.walls.has(edgeKey(cx, cy, cx + 1, cy)) && !state.sheared.has(edgeKey(cx, cy, cx + 1, cy))) {
      ctx.moveTo(ox + (cx + 1) * cellX, oy + cy * cellY);
      ctx.lineTo(ox + (cx + 1) * cellX, oy + (cy + 1) * cellY);
    }
    if (cy + 1 < m.h && m.walls.has(edgeKey(cx, cy, cx, cy + 1)) && !state.sheared.has(edgeKey(cx, cy, cx, cy + 1))) {
      ctx.moveTo(ox + cx * cellX, oy + (cy + 1) * cellY);
      ctx.lineTo(ox + (cx + 1) * cellX, oy + (cy + 1) * cellY);
    }
  }
  ctx.stroke();
  const dot = (cx, cy, color, r = 3) => {
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.arc(ox + (cx + 0.5) * cellX, oy + (cy + 0.5) * cellY, r, 0, 7); ctx.fill();
  };
  for (const ck of state.chalk) { const [cx, cy] = ck.split(',').map(Number); dot(cx, cy, '#ffffff', 2.2); }
  for (const k of m.keys) if (!k.taken) dot(k.x, k.y, '#ffd75e', 3.4);
  if (m.shrine && !m.shrine.used) dot(m.shrine.x, m.shrine.y, '#2fd8b0', 3.2);
  drawStar(ctx, ox + (m.exit.x + 0.5) * cellX, oy + (m.exit.y + 0.5) * cellY, 6, '#ffd75e');
  if (state.warden && state.seen.has(cellKey(state.warden.x, state.warden.y))) {
    dot(state.warden.x, state.warden.y, '#ff4030', 4);
  }
  dot(state.player.x, state.player.y, '#ffffff', 4.4);
  dot(state.player.x, state.player.y, '#5a3a8a', 2.8);
}

// ---------- Panels ----------
function panel(state, ctx, w, h) {
  const pal = state.cfg.palette;
  ctx.fillStyle = 'rgba(8,10,8,0.45)';
  ctx.fillRect(MAZE_BOX.x, MAZE_BOX.y, MAZE_BOX.w, MAZE_BOX.h);
  const x = MAZE_BOX.x + (MAZE_BOX.w - w) / 2;
  const y = MAZE_BOX.y + (MAZE_BOX.h - h) / 2;
  fillRR(ctx, x, y, w, h, 18, pal.panel);
  strokeRR(ctx, x, y, w, h, 18, pal.accent, 2.4);
  return { x, y, w, h, cx: x + w / 2 };
}
function panelButton(state, ctx, cx, y, label, id = 'panel-main') {
  const pal = state.cfg.palette;
  const w = 280, h = 48;
  fillRR(ctx, cx - w / 2, y, w, h, 12, pal.accent);
  text(ctx, label, cx, y + h / 2 + 1, `800 18px ${SANS}`, '#241806', 'center');
  state.buttons.push({ id, x: cx - w / 2, y, w, h });
}

function drawTitle(state, ctx) {
  const pal = state.cfg.palette;
  const p = panel(state, ctx, 620, 520);
  text(ctx, 'EMBER LANTERN MAZE', p.cx, p.y + 58, `700 40px ${SERIF}`, pal.accent, 'center');
  text(ctx, 'Six Gardens to the Golden Gate', p.cx, p.y + 94, `italic 600 19px ${SERIF}`, '#fff6e0', 'center');
  text(ctx, 'Wren carries the last lantern through six hedge gardens.', p.cx, p.y + 130, `500 15.5px ${SANS}`, 'rgba(255,246,224,0.85)', 'center');
  text(ctx, 'Find each brass key, open the amber doors, chain the fireflies —', p.cx, p.y + 154, `500 15.5px ${SANS}`, 'rgba(255,246,224,0.85)', 'center');
  text(ctx, 'and from Garden 3, mind the warden who hunts by lantern-light.', p.cx, p.y + 178, `500 15.5px ${SANS}`, 'rgba(255,246,224,0.85)', 'center');
  const rows = [
    ['Move', 'WASD / arrows, or click a lit cell to walk'],
    ['Compass (C)', 'gold thread to the key or gate · 3 per garden'],
    ['Chalk (X)', 'mark a cell so the map remembers · from Garden 2'],
    ['Shears (F)', 'cut one hedge wall into a gap · from Garden 3'],
    ['Flare (Q)', 'stun the hunting warden for 6s · from Garden 3'],
    ['Fireflies', 'chain within 18 moves: x2 x3 x4 x5'],
  ];
  rows.forEach(([a, b], i) => {
    const ly = p.y + 216 + i * 30;
    text(ctx, a, p.cx - 250, ly, `800 15px ${SANS}`, pal.accent);
    text(ctx, b, p.cx - 96, ly, `500 15px ${SANS}`, '#fff6e0');
  });
  for (let i = 0; i < GARDENS.length; i++) {
    const lx = p.cx - 125 + i * 50;
    ctx.beginPath(); ctx.arc(lx, p.y + 428, 16, 0, 7);
    ctx.fillStyle = i === 0 ? pal.accent : 'rgba(255,255,255,0.12)';
    ctx.fill();
    text(ctx, String(i + 1), lx, p.y + 429, `800 15px ${SANS}`, i === 0 ? '#1c1408' : 'rgba(255,246,224,0.65)', 'center');
  }
  panelButton(state, ctx, p.cx, p.y + 456, 'LIGHT THE LANTERN  (Space)');
}

function drawClear(state, ctx) {
  const pal = state.cfg.palette;
  const info = state.clearInfo;
  const p = panel(state, ctx, 520, 400);
  text(ctx, `${info.name} — CLEAR`, p.cx, p.y + 52, `700 32px ${SERIF}`, pal.accent, 'center');
  for (let i = 0; i < 3; i++) {
    drawStar(ctx, p.cx - 52 + i * 52, p.y + 104, 21, i < info.stars ? '#ffd75e' : 'rgba(255,255,255,0.16)');
  }
  const rows = [
    ['Garden bonus', `+${info.gained.toLocaleString('en-US')}`],
    ['Moves vs par', `${info.moves} / ${info.par}`],
    ['Time', fmtTime(info.time)],
    ['Map charted', `${info.map}%`],
    ['Fireflies', `${info.fireflies}/${info.firefliesMax}`],
    ['Score so far', state.score.toLocaleString('en-US')],
  ];
  rows.forEach(([a, b], i) => {
    const ly = p.y + 150 + i * 30;
    text(ctx, a, p.cx - 180, ly, `600 16px ${SANS}`, 'rgba(255,246,224,0.8)');
    text(ctx, b, p.cx + 180, ly, `800 16px ${SANS}`, '#fff6e0', 'right');
  });
  panelButton(state, ctx, p.cx, p.y + 336, `GARDEN ${state.garden + 2}  (Space)`);
}

function drawWin(state, ctx) {
  const pal = state.cfg.palette;
  const p = panel(state, ctx, 540, 452);
  text(ctx, 'THE GATE OPENS', p.cx, p.y + 50, `700 36px ${SERIF}`, pal.accent, 'center');
  text(ctx, 'Wren crosses into the dawn, lantern still lit.', p.cx, p.y + 84, `italic 600 16px ${SERIF}`, '#fff6e0', 'center');
  // Grade medallion.
  ctx.beginPath(); ctx.arc(p.cx - 150, p.y + 152, 46, 0, 7);
  ctx.fillStyle = '#ffd75e'; ctx.fill();
  ctx.strokeStyle = '#c99327'; ctx.lineWidth = 4; ctx.stroke();
  text(ctx, state.grade, p.cx - 150, p.y + 154, `700 54px ${SERIF}`, '#3a2408', 'center');
  text(ctx, 'GRADE', p.cx - 150, p.y + 216, `800 13px ${SANS}`, 'rgba(255,246,224,0.7)', 'center');
  const rows = [
    ['Final score', state.score.toLocaleString('en-US')],
    ['Total time', fmtTime(state.totalTime)],
    ['Total moves', String(state.totalMoves)],
    ['Fireflies', `${state.firefliesTotal}/${TOTAL_FIREFLIES}`],
    ['Hearts left', `${state.hearts}/3`],
  ];
  rows.forEach(([a, b], i) => {
    const ly = p.y + 116 + i * 32;
    text(ctx, a, p.cx - 60, ly, `600 16px ${SANS}`, 'rgba(255,246,224,0.8)');
    text(ctx, b, p.cx + 210, ly, `800 17px ${SANS}`, '#fff6e0', 'right');
  });
  for (let i = 0; i < GARDENS.length; i++) {
    const lx = p.cx - 125 + i * 50;
    ctx.beginPath(); ctx.arc(lx, p.y + 308, 16, 0, 7);
    ctx.fillStyle = '#2e7a4a'; ctx.fill();
    text(ctx, '✓', lx, p.y + 309, `800 15px ${SANS}`, '#ffffff', 'center');
  }
  text(ctx, 'All six gardens charted', p.cx, p.y + 342, `600 14px ${SANS}`, 'rgba(255,246,224,0.75)', 'center');
  panelButton(state, ctx, p.cx, p.y + 366, 'NEW RUN  (Space)');
}

function drawOver(state, ctx) {
  const pal = state.cfg.palette;
  const p = panel(state, ctx, 520, 340);
  text(ctx, 'THE LANTERN FADES', p.cx, p.y + 58, `700 34px ${SERIF}`, '#ff8a7a', 'center');
  text(ctx, state.overReason || 'Out of hearts', p.cx, p.y + 100, `600 16px ${SANS}`, '#fff6e0', 'center');
  text(ctx, `Reached Garden ${state.garden + 1}/6 · ${state.cfg.name}`, p.cx, p.y + 140, `600 16px ${SANS}`, 'rgba(255,246,224,0.85)', 'center');
  text(ctx, `Score ${state.score.toLocaleString('en-US')} · Fireflies ${state.firefliesTotal}/${TOTAL_FIREFLIES} · Map ${mapPct(state)}%`,
    p.cx, p.y + 172, `700 16px ${SANS}`, pal.accent, 'center');
  text(ctx, 'The gardens regrow. Wren tries again.', p.cx, p.y + 208, `italic 600 15px ${SERIF}`, 'rgba(255,246,224,0.75)', 'center');
  panelButton(state, ctx, p.cx, p.y + 246, 'TRY AGAIN  (Space)');
}

function drawPause(state, ctx) {
  const pal = state.cfg.palette;
  const p = panel(state, ctx, 440, 300);
  text(ctx, 'PAUSED', p.cx, p.y + 56, `700 36px ${SERIF}`, pal.accent, 'center');
  text(ctx, `Garden ${state.garden + 1}/6 · ${state.cfg.name}`, p.cx, p.y + 98, `600 16px ${SANS}`, '#fff6e0', 'center');
  text(ctx, 'WASD move · C compass · X chalk · F shears · Q flare', p.cx, p.y + 132, `500 14.5px ${SANS}`, 'rgba(255,246,224,0.8)', 'center');
  text(ctx, 'P resume · R restart · M sound', p.cx, p.y + 158, `500 14.5px ${SANS}`, 'rgba(255,246,224,0.8)', 'center');
  panelButton(state, ctx, p.cx, p.y + 196, 'RESUME  (P)');
}
