// Rendering: lit saturated mid-tone gardens, chunky bevelled block walls,
// big readable actors, bold route thread, large minimap. Canvas 1280x720.
import { W, H, TOP, MAZE_X, MAZE_Y, MAZE_W, MAZE_H, RAIL_X, RAIL_W, fmt, fmtTime, CHAIN_WINDOW } from './config.js';
import { idx, DIRS } from './maze.js';
import { hash2 } from './random.js';
import { fx } from './particles.js';

export const hitButtons = [];
export function layout(world) {
  const { cols, rows } = world.lvl;
  const cell = Math.min(MAZE_W / cols, MAZE_H / rows);
  return { cell, ox: MAZE_X + (MAZE_W - cell * cols) / 2, oy: MAZE_Y + (MAZE_H - cell * rows) / 2 };
}
const cc = (L, x, y) => ({ x: L.ox + (x + 0.5) * L.cell, y: L.oy + (y + 0.5) * L.cell });
function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function pill(ctx, cx, cy, text, bg, fg, size = 15, bold = true) {
  ctx.font = `${bold ? '800' : '600'} ${size}px system-ui, sans-serif`;
  const w = ctx.measureText(text).width + size * 1.1, h = size * 1.55;
  ctx.fillStyle = bg; rr(ctx, cx - w / 2, cy - h / 2, w, h, h / 2); ctx.fill();
  ctx.fillStyle = fg; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(text, cx, cy + 1);
  return w;
}
function pillW(ctx, text, size) {
  ctx.font = `800 ${size}px system-ui, sans-serif`;
  return ctx.measureText(text).width + size * 1.1;
}
// Clamp a pill centre so the whole pill stays inside the maze bounds.
function clampPillX(ctx, cx, text, size) {
  const half = pillW(ctx, text, size) / 2;
  return Math.min(Math.max(cx, MAZE_X + half + 4), MAZE_X + MAZE_W - half - 4);
}
const rectOf = (cx, cy, w, h) => ({ x0: cx - w / 2, x1: cx + w / 2, y0: cy - h / 2, y1: cy + h / 2 });
const rectsOverlap = (a, b, pad = 6) =>
  Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) > pad &&
  Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0) > pad;
const pointInRect = (x, y, r) => x > r.x0 && x < r.x1 && y > r.y0 && y < r.y1;
// Live popup rectangles, mirroring drawPopups' placement exactly.
function popupRects(ctx, world, L) {
  const out = [];
  for (const p of world.popups) {
    const age = world.time - p.born, k = age / p.ttl;
    if (k < 0 || k > 1) continue;
    const pos = cc(L, p.x, p.y), size = p.big ? 27 : 18;
    const pop = age < 0.16 ? 0.7 + (age / 0.16) * 0.45 : 1.15 - Math.min(0.15, (age - 0.16) * 0.4);
    const py = Math.max(MAZE_Y + 34, pos.y - (p.big ? 52 : 34) - age * 30);
    const cx = pos.x + (Math.min(Math.max(pos.x, MAZE_X + 110), MAZE_X + MAZE_W - 175) - pos.x) * pop;
    out.push(rectOf(cx, py, pillW(ctx, p.text, size) * pop, size * 1.55 * pop));
  }
  return out;
}
function bannerRect(ctx, world) {
  if (!world.banner || world.time >= world.banner.until || world.mode !== 'play') return null;
  return rectOf(MAZE_X + MAZE_W / 2, MAZE_Y + 30, pillW(ctx, world.banner.text, 25), 25 * 1.55);
}
// The top banner never overlaps a live popup or the gate's EXIT label:
// it yields while either is in its band and returns once they clear
// (banner TTLs outlast popup TTLs), so no two banners ever collide and
// a top-row gate is never hidden behind the banner.
function bannerVisible(ctx, world, L) {
  const b = bannerRect(ctx, world);
  if (!b) return false;
  if (popupRects(ctx, world, L).some((r) => rectsOverlap(b, r))) return false;
  const cell = L.cell, e = world.lvl.exit, pc = cc(L, e.x, e.y);
  const gx = Math.min(Math.max(pc.x, MAZE_X + 48), MAZE_X + MAZE_W - 48);
  const gh = cell * 2.24, baseY = Math.max(pc.y + cell * 0.52, MAZE_Y + gh + 34);
  const label = world.allDoorsOpen() ? `★ EXIT · ${world.exitSteps()} STEPS` : '★ EXIT · LOCKED';
  const gate = rectOf(Math.min(Math.max(gx, MAZE_X + 92), MAZE_X + MAZE_W - 92),
    Math.max(MAZE_Y + 18, baseY - gh - 22), pillW(ctx, label, 18), 18 * 1.55);
  return !rectsOverlap(b, gate);
}

export function draw(ctx, world, view) {
  const L = layout(world), pal = world.g.pal, t = view.time;
  hitButtons.length = 0;
  // backdrop
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, pal.bg); bg.addColorStop(1, '#10182e');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
  const shake = fx.shakeOffset(t);
  ctx.save();
  if (fx.zoomPunch > 0) { const z = 1 + fx.zoomPunch; ctx.translate(W / 2, H / 2); ctx.scale(z, z); ctx.translate(-W / 2, -H / 2); }
  ctx.translate(shake.x, shake.y);
  drawMaze(ctx, world, L, t, view);
  ctx.restore();
  fx.draw(ctx);
  drawTopBar(ctx, world);
  drawRail(ctx, world, t);
  if (bannerVisible(ctx, world, L)) {
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,.45)'; ctx.shadowBlur = 14; ctx.shadowOffsetY = 4;
    pill(ctx, MAZE_X + MAZE_W / 2, MAZE_Y + 30, world.banner.text, '#c92a3d', '#ffffff', 25);
    ctx.restore();
  }
  drawPopups(ctx, world, L);
  if (world.mode === 'title') drawTitle(ctx, world, t);
  if (world.mode === 'pause') drawCard(ctx, 'PAUSED', ['P or Space to resume', 'R restarts the run'], world);
  if (world.mode === 'clear') drawClear(ctx, world);
  if (world.mode === 'win') drawWin(ctx, world, t);
  if (world.mode === 'over') drawCard(ctx, 'THE LIGHT GOES OUT',
    [`Score ${fmt(world.score)} · reached Garden ${world.gardenIdx + 1}/9`, 'Space or R to try again'], world);
  if (fx.flash > 0) { ctx.fillStyle = `rgba(${fx.flashColor},${fx.flash * 0.55})`; ctx.fillRect(0, 0, W, H); }
}

function drawMaze(ctx, world, L, t, view) {
  const lvl = world.lvl, pal = world.g.pal, cell = L.cell;
  // panel + floor
  ctx.fillStyle = 'rgba(8,12,26,.55)';
  rr(ctx, L.ox - 12, L.oy - 12, cell * lvl.cols + 24, cell * lvl.rows + 24, 16); ctx.fill();
  for (let y = 0; y < lvl.rows; y++) for (let x = 0; x < lvl.cols; x++) {
    const px = L.ox + x * cell, py = L.oy + y * cell;
    ctx.fillStyle = (x + y) % 2 ? pal.floor : pal.floor2;
    ctx.fillRect(px, py, cell + 0.5, cell + 0.5);
    drawFloorMat(ctx, world.g.floorMat, px, py, cell, x, y, pal);
    const i = idx(lvl, x, y);
    if (world.visited.has(i)) { ctx.fillStyle = 'rgba(255,170,40,.40)'; ctx.fillRect(px, py, cell, cell); }
    else if (!world.seen.has(i)) { ctx.fillStyle = 'rgba(22,26,64,.27)'; ctx.fillRect(px, py, cell, cell); }
  }
  // travelled route ribbon
  if (world.trail.length > 1) {
    ctx.strokeStyle = 'rgba(255,150,20,.55)'; ctx.lineWidth = cell * 0.19;
    ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.beginPath();
    world.trail.slice(-260).forEach((c, i) => { const p = cc(L, c.x, c.y); i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y); });
    ctx.stroke();
  }
  // hover autowalk preview
  if (view.hoverPath && view.hoverPath.length > 1) {
    ctx.strokeStyle = 'rgba(255,255,255,.65)'; ctx.lineWidth = 3; ctx.setLineDash([2, 7]);
    ctx.beginPath();
    view.hoverPath.forEach((c, i) => { const p = cc(L, c.x, c.y); i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y); });
    ctx.stroke(); ctx.setLineDash([]);
  }
  ctx.strokeStyle = 'rgba(255,255,255,.92)'; ctx.lineWidth = 4; ctx.lineCap = 'round';
  for (const i of world.chalk) {
    const p = cc(L, i % lvl.cols, (i / lvl.cols) | 0), s = cell * 0.22;
    ctx.beginPath();
    ctx.moveTo(p.x - s, p.y - s); ctx.lineTo(p.x + s, p.y + s);
    ctx.moveTo(p.x + s, p.y - s); ctx.lineTo(p.x - s, p.y + s); ctx.stroke();
  }
  drawWalls(ctx, world, L);
  // items above walls so their labels always read
  for (const m of lvl.motes) if (!m.taken) drawMote(ctx, cc(L, m.x, m.y), cell, t + m.x);
  for (const th of lvl.thorns) drawThorn(ctx, cc(L, th.x, th.y), cell);
  if (lvl.shrine) drawShrine(ctx, cc(L, lvl.shrine.x, lvl.shrine.y), cell, world.shrineUsed, t);
  if (lvl.relic && !lvl.relic.taken) drawRelic(ctx, cc(L, lvl.relic.x, lvl.relic.y), cell, t);
  for (const k of lvl.keys) if (!k.taken) drawKey(ctx, cc(L, k.x, k.y), cell, t);
  for (const d of lvl.doors) drawDoor(ctx, world, L, d, t);
  drawGate(ctx, world, L, t);
  // chalk marks
  ctx.strokeStyle = 'rgba(255,255,255,.92)'; ctx.lineWidth = 4; ctx.lineCap = 'round';
  for (const i of world.chalk) {
    const p = cc(L, i % lvl.cols, (i / lvl.cols) | 0), s = cell * 0.22;
    ctx.beginPath();
    ctx.moveTo(p.x - s, p.y - s); ctx.lineTo(p.x + s, p.y + s);
    ctx.moveTo(p.x + s, p.y - s); ctx.lineTo(p.x - s, p.y + s); ctx.stroke();
  }
  // sentinel gaze cone (under actors, over floor/walls edge)
  if (world.sentinel && world.time >= world.sentinel.stunUntil) drawGaze(ctx, world, L, t);
  if (world.sentinel) drawSentinel(ctx, world, L, t);
  drawMina(ctx, world, L, t);
  // compass route thread — bold gold, the cover's spine
  const cf = world.compassFx;
  if (cf && world.time < cf.until && cf.path.length > 1) {
    ctx.save();
    ctx.shadowColor = 'rgba(255,190,40,.9)'; ctx.shadowBlur = 12;
    ctx.strokeStyle = '#ffcf3f'; ctx.lineWidth = 7.5; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.setLineDash([16, 10]); ctx.lineDashOffset = -t * 46;
    ctx.beginPath();
    cf.path.forEach((c, i) => { const p = cc(L, c.x, c.y); i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y); });
    ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = '#fff3b0';
    for (let i = 2; i < cf.path.length; i += 3) { const p = cc(L, cf.path[i].x, cf.path[i].y); ctx.beginPath(); ctx.arc(p.x, p.y, 4.4, 0, 7); ctx.fill(); }
    ctx.restore();
  }
  // chalk marks

  // lantern light pool
  const mp = cc(L, world.player.px, world.player.py);
  const glowR = cell * (1.5 + 1.9 * (world.oil / 100));
  const glow = ctx.createRadialGradient(mp.x, mp.y, 4, mp.x, mp.y, glowR);
  glow.addColorStop(0, 'rgba(255,214,110,.34)'); glow.addColorStop(1, 'rgba(255,214,110,0)');
  ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(mp.x, mp.y, glowR, 0, 7); ctx.fill();
  // compass pulse ring
  if (cf && world.time < cf.until) {
    const age = 3.5 - (cf.until - world.time);
    ctx.strokeStyle = `rgba(255,207,63,${Math.max(0, 0.8 - age * 0.5)})`; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(mp.x, mp.y, cell * (0.5 + age * 1.6), 0, 7); ctx.stroke();
  }
  // Actor labels last, over compass thread/glow, clamped inside the maze.
  drawActorLabels(ctx, world, L, t);
}

function drawFloorMat(ctx, mat, px, py, cell, x, y, pal) {
  const h = hash2(x, y, 7), h2 = hash2(x, y, 21);
  ctx.save();
  if (mat === 'tiles') {
    ctx.strokeStyle = 'rgba(255,255,255,.20)'; ctx.lineWidth = 2;
    ctx.strokeRect(px + 4, py + 4, cell - 8, cell - 8);
    ctx.fillStyle = 'rgba(0,0,0,.10)';
    ctx.beginPath(); ctx.arc(px + cell / 2, py + cell / 2, 2.6, 0, 7); ctx.fill();
  } else if (mat === 'moss') {
    ctx.fillStyle = 'rgba(20,90,60,.20)';
    ctx.beginPath(); ctx.arc(px + cell * (0.25 + h * 0.5), py + cell * (0.3 + h2 * 0.4), cell * 0.17, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.arc(px + cell * (0.6 + h2 * 0.3), py + cell * (0.65 + h * 0.25), cell * 0.12, 0, 7); ctx.fill();
  } else if (mat === 'sand') {
    ctx.fillStyle = 'rgba(120,70,20,.22)';
    for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(px + cell * hash2(x, y, i + 3), py + cell * hash2(y, x, i + 9), 2, 0, 7); ctx.fill(); }
    ctx.strokeStyle = 'rgba(255,255,255,.16)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(px + cell * 0.5, py + cell * 1.05, cell * 0.42, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke();
  } else { // stone
    ctx.strokeStyle = 'rgba(0,0,0,.14)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(px + cell * h, py); ctx.lineTo(px + cell * h2, py + cell); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,.13)';
    ctx.beginPath(); ctx.arc(px + cell * (0.3 + h * 0.4), py + cell * (0.35 + h2 * 0.3), 2.4, 0, 7); ctx.fill();
  }
  ctx.restore();
}

function drawWalls(ctx, world, L) {
  const lvl = world.lvl, pal = world.g.pal, cell = L.cell, th = cell * 0.37;
  const segs = [];
  for (let y = 0; y < lvl.rows; y++) for (let x = 0; x < lvl.cols; x++) {
    const w = lvl.walls[idx(lvl, x, y)];
    if (w & 1) segs.push({ x: L.ox + x * cell, y: L.oy + y * cell, horiz: true, gx: x, gy: y });
    if (w & 8) segs.push({ x: L.ox + x * cell, y: L.oy + y * cell, horiz: false, gx: x, gy: y });
    if (y === lvl.rows - 1 && (w & 4)) segs.push({ x: L.ox + x * cell, y: L.oy + (y + 1) * cell, horiz: true, gx: x, gy: y + 1 });
    if (x === lvl.cols - 1 && (w & 2)) segs.push({ x: L.ox + (x + 1) * cell, y: L.oy + y * cell, horiz: false, gx: x + 1, gy: y });
  }
  // drop shadow
  ctx.fillStyle = 'rgba(10,10,30,.34)';
  for (const s of segs) {
    if (s.horiz) { rr(ctx, s.x - th / 2 + 3, s.y - th / 2 + 5, cell + th, th, th * 0.32); }
    else { rr(ctx, s.x - th / 2 + 3, s.y - th / 2 + 5, th, cell + th, th * 0.32); }
    ctx.fill();
  }
  // block body + bevel top + speckle
  for (const s of segs) {
    const bx = s.horiz ? s.x - th / 2 : s.x - th / 2, by = s.y - th / 2;
    const bw = s.horiz ? cell + th : th, bh = s.horiz ? th : cell + th;
    ctx.fillStyle = pal.wall; rr(ctx, bx, by, bw, bh, th * 0.32); ctx.fill();
    ctx.fillStyle = pal.wallTop;
    if (s.horiz) { rr(ctx, bx + 2, by + 2, bw - 4, th * 0.42, th * 0.2); ctx.fill(); }
    else { rr(ctx, bx + 2, by + 2, th * 0.42, bh - 4, th * 0.2); ctx.fill(); }
    ctx.fillStyle = pal.wallDark;
    if (s.horiz) ctx.fillRect(bx + 3, by + bh - 4, bw - 6, 3);
    else ctx.fillRect(bx + bw - 4, by + 3, 3, bh - 6);
    const h = hash2(s.gx, s.gy, s.horiz ? 31 : 47);
    ctx.fillStyle = 'rgba(255,215,106,.5)';
    ctx.beginPath();
    ctx.arc(bx + bw * (0.25 + h * 0.5), by + bh * (0.3 + h * 0.4), 2, 0, 7); ctx.fill();
  }
  // sheared gaps: pale cut marks
  ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 3; ctx.setLineDash([4, 4]);
  for (const k of world.lvl.sheared) {
    const [a, b] = k.split('|').map((p) => p.split(',').map(Number));
    const mx = L.ox + ((a[0] + b[0]) / 2 + 0.5) * cell, my = L.oy + ((a[1] + b[1]) / 2 + 0.5) * cell;
    ctx.beginPath(); ctx.arc(mx, my, cell * 0.2, 0, 7); ctx.stroke();
  }
  ctx.setLineDash([]);
}

function drawDoor(ctx, world, L, d, t) {
  const cell = L.cell, dir = DIRS[d.d];
  const mx = L.ox + (d.x + 0.5 + dir.dx * 0.5) * cell, my = L.oy + (d.y + 0.5 + dir.dy * 0.5) * cell;
  const horiz = dir.dy !== 0, w = horiz ? cell * 0.94 : cell * 0.4, h = horiz ? cell * 0.4 : cell * 0.94;
  ctx.save();
  if (d.open) {
    ctx.fillStyle = 'rgba(255,200,80,.30)';
    rr(ctx, mx - cell * 0.5, my - cell * 0.5, cell, cell, 8); ctx.fill();
    ctx.fillStyle = '#c98a2e';
    rr(ctx, mx - w / 2 + (horiz ? -cell * 0.34 : 0), my - h / 2 + (horiz ? 0 : -cell * 0.34), w * (horiz ? 0.32 : 1), h * (horiz ? 1 : 0.32), 5); ctx.fill();
    pill(ctx, mx, my - cell * 0.62, 'OPEN', 'rgba(20,28,51,.88)', '#ffd76a', 14);
  } else {
    ctx.shadowColor = 'rgba(255,170,40,.65)'; ctx.shadowBlur = 12;
    const grad = ctx.createLinearGradient(mx - w / 2, my - h / 2, mx + w / 2, my + h / 2);
    grad.addColorStop(0, '#e8a83e'); grad.addColorStop(1, '#a86a1c');
    ctx.fillStyle = grad; rr(ctx, mx - w / 2, my - h / 2, w, h, 6); ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = '#6b4410'; ctx.lineWidth = 3; rr(ctx, mx - w / 2, my - h / 2, w, h, 6); ctx.stroke();
    ctx.fillStyle = '#3a2408';
    ctx.beginPath(); ctx.arc(mx, my - 3, 5, 0, 7); ctx.fill();
    ctx.fillRect(mx - 2.4, my - 2, 4.8, 10);
    pill(ctx, mx, my - cell * 0.66, 'DOOR', 'rgba(20,28,51,.88)', '#ffd76a', 14);
  }
  ctx.restore();
}

function drawGate(ctx, world, L, t) {
  const cell = L.cell, e = world.lvl.exit, pc = cc(L, e.x, e.y);
  const p = { x: Math.min(Math.max(pc.x, MAZE_X + 48), MAZE_X + MAZE_W - 48), y: pc.y };
  const open = world.allDoorsOpen();
  const gw = cell * 1.88, gh = cell * 2.24;
  const baseY = Math.max(p.y + cell * 0.52, MAZE_Y + gh + 34);
  ctx.save();
  const glow = ctx.createRadialGradient(p.x, p.y, 4, p.x, p.y, cell * 2.1);
  glow.addColorStop(0, open ? 'rgba(255,220,120,.55)' : 'rgba(255,190,90,.26)');
  glow.addColorStop(1, 'rgba(255,220,120,0)');
  ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(p.x, p.y, cell * 2.1, 0, 7); ctx.fill();
  if (open) { // light column
    const col = ctx.createLinearGradient(0, baseY - gh * 1.7, 0, baseY);
    col.addColorStop(0, 'rgba(255,240,190,0)'); col.addColorStop(1, 'rgba(255,240,190,.34)');
    ctx.fillStyle = col; ctx.fillRect(p.x - gw * 0.3, baseY - gh * 1.7, gw * 0.6, gh * 1.7);
  }
  const arch = (w, h, fill) => {
    ctx.fillStyle = fill; ctx.beginPath();
    ctx.moveTo(p.x - w / 2, baseY); ctx.lineTo(p.x - w / 2, baseY - h * 0.55);
    ctx.arc(p.x, baseY - h * 0.55, w / 2, Math.PI, 0);
    ctx.lineTo(p.x + w / 2, baseY); ctx.closePath(); ctx.fill();
  };
  arch(gw, gh, '#8a5f14');
  const grad = ctx.createLinearGradient(0, baseY - gh, 0, baseY);
  grad.addColorStop(0, open ? '#ffeeb0' : '#d9b45e'); grad.addColorStop(1, open ? '#ffb84d' : '#a87e2c');
  arch(gw * 0.86, gh * 0.94, grad);
  arch(gw * 0.58, gh * 0.78, open ? '#fff8dc' : '#7a5c22');
  ctx.fillStyle = open ? '#c92a3d' : '#5c4512';
  ctx.font = `900 ${cell * 0.52}px system-ui, sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('★', p.x, baseY - gh * 0.62 + Math.sin(t * 3) * 2);
  const steps = world.exitSteps();
  const label = open ? `★ EXIT · ${steps} STEPS` : `★ EXIT · LOCKED`;
  const py = Math.max(MAZE_Y + 18, baseY - gh - 22);
  const px = Math.min(Math.max(p.x, MAZE_X + 92), MAZE_X + MAZE_W - 92);
  pill(ctx, px, py, label, open ? '#c92a3d' : 'rgba(20,28,51,.92)', '#ffffff', 18);
  ctx.restore();
}

function drawMote(ctx, p, cell, t) {
  const bob = Math.sin(t * 3.4) * cell * 0.06;
  ctx.save();
  ctx.shadowColor = 'rgba(255,226,122,.95)'; ctx.shadowBlur = 14;
  ctx.fillStyle = '#ffe27a';
  ctx.beginPath(); ctx.arc(p.x, p.y + bob, cell * 0.17, 0, 7); ctx.fill();
  ctx.fillStyle = '#fff8dc';
  ctx.beginPath(); ctx.arc(p.x - cell * 0.05, p.y + bob - cell * 0.05, cell * 0.07, 0, 7); ctx.fill();
  ctx.restore();
}
function drawThorn(ctx, p, cell) {
  ctx.save();
  ctx.fillStyle = '#571f3a';
  for (let i = -2; i <= 2; i++) {
    ctx.beginPath();
    ctx.moveTo(p.x + i * cell * 0.16 - cell * 0.09, p.y + cell * 0.3);
    ctx.lineTo(p.x + i * cell * 0.16, p.y - cell * (0.3 - Math.abs(i) * 0.06));
    ctx.lineTo(p.x + i * cell * 0.16 + cell * 0.09, p.y + cell * 0.3);
    ctx.closePath(); ctx.fill();
  }
  ctx.fillStyle = '#ff5e8a';
  ctx.beginPath(); ctx.arc(p.x, p.y - cell * 0.3, cell * 0.1, 0, 7); ctx.fill();
  ctx.fillStyle = '#ffd76a';
  ctx.beginPath(); ctx.arc(p.x, p.y - cell * 0.3, cell * 0.045, 0, 7); ctx.fill();
  ctx.restore();
}
function drawKey(ctx, p, cell, t) {
  const bob = Math.sin(t * 3) * cell * 0.07;
  ctx.save(); ctx.translate(p.x, p.y + bob); ctx.rotate(-0.6);
  ctx.shadowColor = 'rgba(255,215,106,.9)'; ctx.shadowBlur = 13;
  ctx.strokeStyle = '#ffd76a'; ctx.lineWidth = cell * 0.11; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(-cell * 0.2, 0, cell * 0.19, 0, 7); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-cell * 0.02, 0); ctx.lineTo(cell * 0.38, 0); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(cell * 0.26, 0); ctx.lineTo(cell * 0.26, cell * 0.17);
  ctx.moveTo(cell * 0.38, 0); ctx.lineTo(cell * 0.38, cell * 0.2); ctx.stroke();
  ctx.restore();
  pill(ctx, p.x, p.y - cell * 0.58, 'KEY', 'rgba(20,28,51,.88)', '#ffd76a', 14);
}
function drawShrine(ctx, p, cell, used, t) {
  ctx.save();
  ctx.fillStyle = '#4a5a72';
  rr(ctx, p.x - cell * 0.34, p.y - cell * 0.1, cell * 0.68, cell * 0.44, 5); ctx.fill();
  ctx.fillStyle = '#67799a';
  rr(ctx, p.x - cell * 0.4, p.y - cell * 0.24, cell * 0.8, cell * 0.16, 5); ctx.fill();
  if (!used) {
    ctx.shadowColor = 'rgba(120,255,180,.9)'; ctx.shadowBlur = 15;
    ctx.fillStyle = '#7dffb8';
    const fh = cell * (0.34 + Math.sin(t * 6) * 0.05);
    ctx.beginPath();
    ctx.moveTo(p.x - cell * 0.13, p.y - cell * 0.22);
    ctx.quadraticCurveTo(p.x, p.y - cell * 0.22 - fh, p.x + cell * 0.13, p.y - cell * 0.22);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
  pill(ctx, p.x, p.y - cell * 0.72, 'SHRINE', 'rgba(20,28,51,.88)', '#9fe8c0', 13);
}
function drawRelic(ctx, p, cell, t) {
  const bob = Math.sin(t * 2.6) * cell * 0.06;
  ctx.save(); ctx.translate(p.x, p.y + bob);
  ctx.shadowColor = 'rgba(232,176,255,.95)'; ctx.shadowBlur = 16;
  ctx.fillStyle = '#c86bff';
  ctx.beginPath();
  ctx.moveTo(0, -cell * 0.34); ctx.lineTo(cell * 0.24, -cell * 0.05);
  ctx.lineTo(0, cell * 0.36); ctx.lineTo(-cell * 0.24, -cell * 0.05);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.55)';
  ctx.beginPath();
  ctx.moveTo(0, -cell * 0.34); ctx.lineTo(cell * 0.24, -cell * 0.05); ctx.lineTo(0, -cell * 0.05);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  pill(ctx, p.x, p.y - cell * 0.66, 'RELIC', 'rgba(20,28,51,.88)', '#e8b0ff', 13);
}

function drawGaze(ctx, world, L, t) {
  const s = world.sentinel, cell = L.cell, p = cc(L, s.px, s.py);
  const d = DIRS[s.dir], ang = Math.atan2(d.dy, d.dx);
  ctx.save();
  ctx.fillStyle = s.state === 'hunt' ? 'rgba(255,45,70,.30)' : 'rgba(255,120,90,.16)';
  ctx.beginPath(); ctx.moveTo(p.x, p.y);
  ctx.arc(p.x, p.y, cell * 4.2, ang - 0.46, ang + 0.46); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(255,60,80,.65)'; ctx.lineWidth = 3; ctx.stroke();
  ctx.restore();
}
function drawSentinel(ctx, world, L, t) {
  const s = world.sentinel, cell = L.cell, p = cc(L, s.px, s.py);
  const h = cell * 1.52, w = cell * 1.12, baseY = p.y + cell * 0.52;
  const stunned = world.time < s.stunUntil;
  ctx.save();
  if (s.state === 'hunt' && !stunned) {
    ctx.strokeStyle = `rgba(255,62,80,${0.75 + Math.sin(t * 7) * 0.25})`; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.arc(p.x, p.y, cell * (1.02 + Math.sin(t * 7) * 0.06), 0, 7); ctx.stroke();
  }
  if (stunned) {
    ctx.strokeStyle = 'rgba(255,226,122,.9)'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(p.x, p.y, cell * 0.92, t * 2.4, t * 2.4 + 4.4); ctx.stroke();
  }
  ctx.fillStyle = 'rgba(10,10,30,.35)';
  ctx.beginPath(); ctx.ellipse(p.x, baseY + 3, w * 0.52, cell * 0.14, 0, 0, 7); ctx.fill();
  const sway = Math.sin(t * 4.2) * cell * 0.03;
  const cloak = ctx.createLinearGradient(0, baseY - h, 0, baseY);
  cloak.addColorStop(0, '#d63384'); cloak.addColorStop(1, '#7e1450');
  ctx.fillStyle = cloak;
  ctx.beginPath();
  ctx.moveTo(p.x - w / 2 + sway, baseY);
  ctx.quadraticCurveTo(p.x - w * 0.46, baseY - h * 0.62, p.x - w * 0.3, baseY - h * 0.86);
  ctx.quadraticCurveTo(p.x, baseY - h * 1.04, p.x + w * 0.3, baseY - h * 0.86);
  ctx.quadraticCurveTo(p.x + w * 0.46, baseY - h * 0.62, p.x + w / 2 + sway, baseY);
  ctx.quadraticCurveTo(p.x + w * 0.24, baseY - cell * 0.12, p.x, baseY);
  ctx.quadraticCurveTo(p.x - w * 0.24, baseY - cell * 0.12, p.x - w / 2 + sway, baseY);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#ffd9ec'; ctx.lineWidth = 2.6; ctx.stroke();
  // pale mask
  ctx.fillStyle = '#f6ead8';
  ctx.beginPath(); ctx.ellipse(p.x, baseY - h * 0.78, w * 0.21, h * 0.17, 0, 0, 7); ctx.fill();
  ctx.fillStyle = '#c92a3d';
  if (stunned) {
    ctx.strokeStyle = '#7e1450'; ctx.lineWidth = 3; ctx.lineCap = 'round';
    for (const sx of [-1, 1]) {
      const ex = p.x + sx * w * 0.09, ey = baseY - h * 0.8;
      ctx.beginPath();
      ctx.moveTo(ex - 4, ey - 4); ctx.lineTo(ex + 4, ey + 4);
      ctx.moveTo(ex + 4, ey - 4); ctx.lineTo(ex - 4, ey + 4); ctx.stroke();
    }
  } else {
    for (const sx of [-1, 1]) { ctx.beginPath(); ctx.arc(p.x + sx * w * 0.09, baseY - h * 0.8, cell * 0.045, 0, 7); ctx.fill(); }
  }
  ctx.strokeStyle = '#7e1450'; ctx.lineWidth = 2.6;
  ctx.beginPath(); ctx.arc(p.x, baseY - h * 0.66, w * 0.08, 0.25, Math.PI - 0.25); ctx.stroke();
  ctx.restore();
}
function drawMina(ctx, world, L, t) {
  const p0 = world.player, cell = L.cell, p = cc(L, p0.px, p0.py);
  const h = cell * 1.38, w = cell * 1.0, baseY = p.y + cell * 0.52;
  const moving = !!p0.moving;
  const bob = moving ? Math.abs(Math.sin(t * 16)) * cell * 0.05 : Math.sin(t * 2.6) * cell * 0.02;
  const invuln = world.time < world.invulnUntil && world.mode === 'play';
  ctx.save();
  if (invuln) ctx.globalAlpha = 0.55 + Math.sin(t * 18) * 0.3;
  if (p0.dashing) { // afterimage trail
    for (let i = 1; i <= 3; i++) {
      ctx.globalAlpha = 0.22 / i; ctx.fillStyle = '#9fe8ff';
      const d = DIRS[p0.dir];
      ctx.beginPath(); ctx.ellipse(p.x - d.dx * i * cell * 0.4, p.y - d.dy * i * cell * 0.4, w * 0.4, h * 0.42, 0, 0, 7); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  ctx.fillStyle = 'rgba(10,10,30,.35)';
  ctx.beginPath(); ctx.ellipse(p.x, baseY + 3, w * 0.5, cell * 0.13, 0, 0, 7); ctx.fill();
  const squash = moving ? 1 + Math.sin(t * 16) * 0.04 : 1;
  ctx.translate(p.x, baseY - bob); ctx.scale(2 - squash > 1.06 ? 1 : 1 / squash, squash); ctx.translate(-p.x, -(baseY - bob));
  const cloak = ctx.createLinearGradient(0, baseY - h, 0, baseY);
  cloak.addColorStop(0, '#1b93a8'); cloak.addColorStop(1, '#0d5468');
  ctx.fillStyle = cloak;
  ctx.beginPath();
  ctx.moveTo(p.x - w / 2, baseY - bob);
  ctx.quadraticCurveTo(p.x - w * 0.48, baseY - h * 0.6 - bob, p.x - w * 0.3, baseY - h * 0.88 - bob);
  ctx.quadraticCurveTo(p.x, baseY - h * 1.05 - bob, p.x + w * 0.3, baseY - h * 0.88 - bob);
  ctx.quadraticCurveTo(p.x + w * 0.48, baseY - h * 0.6 - bob, p.x + w / 2, baseY - bob);
  ctx.quadraticCurveTo(p.x, baseY - cell * 0.14 - bob, p.x - w / 2, baseY - bob);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#fff3c4'; ctx.lineWidth = 3; ctx.stroke();
  // face + hood trim
  ctx.fillStyle = '#ffe3c2';
  ctx.beginPath(); ctx.arc(p.x, baseY - h * 0.8 - bob, w * 0.21, 0, 7); ctx.fill();
  ctx.strokeStyle = '#ffd76a'; ctx.lineWidth = cell * 0.07;
  ctx.beginPath(); ctx.arc(p.x, baseY - h * 0.8 - bob, w * 0.27, Math.PI * 1.05, Math.PI * 1.95); ctx.stroke();
  ctx.fillStyle = '#22304a';
  for (const sx of [-1, 1]) { ctx.beginPath(); ctx.arc(p.x + sx * w * 0.08, baseY - h * 0.8 - bob, cell * 0.04, 0, 7); ctx.fill(); }
  ctx.strokeStyle = '#b85c38'; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.arc(p.x, baseY - h * 0.72 - bob, w * 0.07, 0.3, Math.PI - 0.3); ctx.stroke();
  // coral scarf
  ctx.fillStyle = '#ff6b5e';
  rr(ctx, p.x - w * 0.24, baseY - h * 0.62 - bob, w * 0.48, cell * 0.13, cell * 0.06); ctx.fill();
  // lantern in hand
  const lx = p.x + w * 0.52, ly = baseY - h * 0.42 - bob + Math.sin(t * 5) * 2;
  ctx.strokeStyle = '#ffe3c2'; ctx.lineWidth = cell * 0.09; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(p.x + w * 0.3, baseY - h * 0.5 - bob); ctx.lineTo(lx, ly - cell * 0.12); ctx.stroke();
  ctx.shadowColor = 'rgba(255,205,80,.95)'; ctx.shadowBlur = 18;
  ctx.fillStyle = '#ffd76a';
  rr(ctx, lx - cell * 0.13, ly - cell * 0.16, cell * 0.26, cell * 0.34, 4); ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = '#8a5f14'; ctx.lineWidth = 2.6;
  rr(ctx, lx - cell * 0.13, ly - cell * 0.16, cell * 0.26, cell * 0.34, 4); ctx.stroke();
  ctx.fillStyle = '#fff8dc';
  ctx.beginPath(); ctx.arc(lx, ly, cell * 0.07, 0, 7); ctx.fill();
  ctx.restore();
}

function drawActorLabels(ctx, world, L, t) {
  const cell = L.cell;
  if (world.sentinel) {
    const s = world.sentinel, p = cc(L, s.px, s.py);
    const h = cell * 1.52, baseY = p.y + cell * 0.52;
    const stunned = world.time < s.stunUntil, dist = world.sentinelDist();
    if (s.state === 'hunt' && !stunned && dist <= 6) {
      const text = `SENTINEL ${dist} TILES — RUN!`;
      const cx = clampPillX(ctx, Math.min(Math.max(p.x, MAZE_X + 132), MAZE_X + MAZE_W - 132), text, 16);
      pill(ctx, cx, baseY + cell * 0.58, text, '#c92a3d', '#ffffff', 16);
    } else {
      const text = stunned ? 'SENTINEL · STUNNED' : 'SENTINEL';
      const cx = clampPillX(ctx, Math.min(Math.max(p.x, MAZE_X + 70), MAZE_X + MAZE_W - 80), text, 14);
      let cy = Math.max(MAZE_Y + 16, baseY - h - cell * 0.3);
      // Never hide under a live popup (e.g. STUNNED!) or the top banner:
      // drop the label below the sentinel instead.
      const blockers = popupRects(ctx, world, L);
      if (bannerVisible(ctx, world, L)) blockers.push(bannerRect(ctx, world));
      if (blockers.some((r) => pointInRect(cx, cy, r))) cy = baseY + cell * 1.08;
      pill(ctx, cx, cy, text, 'rgba(60,10,40,.92)', '#ffd9ec', 14);
    }
  }
  const p0 = world.player, p = cc(L, p0.px, p0.py);
  const h = cell * 1.38, baseY = p.y + cell * 0.52;
  const bob = p0.moving ? Math.abs(Math.sin(t * 16)) * cell * 0.05 : Math.sin(t * 2.6) * cell * 0.02;
  const cx = clampPillX(ctx, Math.min(Math.max(p.x, MAZE_X + 44), MAZE_X + MAZE_W - 44), 'MINA', 15);
  pill(ctx, cx, Math.max(MAZE_Y + 16, baseY - h - cell * 0.34 - bob), 'MINA', 'rgba(10,60,74,.94)', '#c8f4ff', 15);
}

function drawPopups(ctx, world, L) {
  for (const p of world.popups) {
    const age = world.time - p.born, k = age / p.ttl;
    if (k < 0 || k > 1) continue;
    const pos = cc(L, p.x, p.y);
    ctx.save();
    ctx.globalAlpha = k > 0.75 ? (1 - k) * 4 : 1;
    const pop = age < 0.16 ? 0.7 + (age / 0.16) * 0.45 : 1.15 - Math.min(0.15, (age - 0.16) * 0.4);
    const py = Math.max(MAZE_Y + 34, pos.y - (p.big ? 52 : 34) - age * 30);
    ctx.translate(pos.x, py); ctx.scale(pop, pop); ctx.translate(-pos.x, -py);
    pill(ctx, Math.min(Math.max(pos.x, MAZE_X + 110), MAZE_X + MAZE_W - 175), py, p.text, 'rgba(16,22,44,.92)', p.color, p.big ? 27 : 18);
    ctx.restore();
  }
}

function drawTopBar(ctx, world) {
  ctx.fillStyle = '#131c36'; ctx.fillRect(0, 0, W, TOP);
  ctx.fillStyle = '#ffd76a'; ctx.fillRect(0, TOP - 3, W, 3);
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffd76a';
  ctx.font = '900 32px Georgia, serif';
  ctx.fillText('VESPER', 18, TOP / 2 - 4);
  ctx.fillStyle = '#aebadd'; ctx.font = '600 12.5px system-ui, sans-serif';
  ctx.fillText('nine night gardens', 20, TOP - 12);
  // centre: garden + ladder
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff'; ctx.font = '800 19px system-ui, sans-serif';
  ctx.fillText(`Garden ${world.gardenIdx + 1}/9 · ${world.g.name}`, 470, 19);
  for (let i = 0; i < 9; i++) {
    const x = 470 + (i - 4) * 34, y = 42;
    ctx.beginPath(); ctx.arc(x, y, 11, 0, 7);
    ctx.fillStyle = i < world.gardenIdx || world.grades[i] ? '#2ea86e' : i === world.gardenIdx ? '#ffd76a' : '#2c3a5e';
    ctx.fill();
    ctx.fillStyle = i === world.gardenIdx ? '#4d3a12' : '#ffffff';
    ctx.font = '800 12px system-ui, sans-serif';
    ctx.fillText(world.grades[i] ? '✓' : String(i + 1), x, y + 1);
  }
  // right stats
  const stats = [
    ['TIME', fmtTime(world.gardenTime)], ['MOVES', String(world.gardenMoves)],
    ['SCORE', fmt(world.score)], ['PAR', `${world.lvl.parMoves} · ${fmtTime(world.lvl.parTime)}`],
    ['COMBO', world.chain.n > 1 ? `×${world.chain.n}` : '—'],
  ];
  let x = 700;
  for (const [label, val] of stats) {
    ctx.textAlign = 'left';
    ctx.fillStyle = '#8fa3cc'; ctx.font = '700 11.5px system-ui, sans-serif';
    ctx.fillText(label, x, 15);
    ctx.fillStyle = label === 'SCORE' ? '#ffd76a' : label === 'COMBO' && world.chain.n > 1 ? '#ffe27a' : '#ffffff';
    ctx.font = '900 22px system-ui, sans-serif';
    ctx.fillText(val, x, 38);
    x += Math.max(64, ctx.measureText(val).width + 26);
  }
  // hearts
  ctx.font = '26px system-ui, sans-serif'; ctx.textAlign = 'right';
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = i < world.hearts ? '#ff5e7a' : '#33415f';
    ctx.fillText('♥', W - 16 - i * 27, 30);
  }
}

function meter(ctx, x, y, w, label, frac, color, valueText) {
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#aebadd'; ctx.font = '800 13px system-ui, sans-serif';
  ctx.fillText(label, x, y);
  ctx.fillStyle = '#232f52'; rr(ctx, x + 62, y - 7, w - 62 - 52, 14, 7); ctx.fill();
  ctx.fillStyle = color; rr(ctx, x + 62, y - 7, Math.max(0, (w - 62 - 52) * Math.min(1, frac)), 14, 7); ctx.fill();
  ctx.fillStyle = '#ffffff'; ctx.font = '800 14px system-ui, sans-serif'; ctx.textAlign = 'right';
  ctx.fillText(valueText, x + w, y);
}

function drawRail(ctx, world, t) {
  const x = RAIL_X, w = RAIL_W;
  ctx.fillStyle = 'rgba(16,22,44,.92)';
  rr(ctx, x, MAZE_Y - 6, w, MAZE_H + 12, 16); ctx.fill();
  ctx.strokeStyle = 'rgba(255,215,106,.35)'; ctx.lineWidth = 2;
  rr(ctx, x, MAZE_Y - 6, w, MAZE_H + 12, 16); ctx.stroke();
  const ix = x + 16, iw = w - 32;
  let y = MAZE_Y + 16;
  ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
  ctx.fillStyle = '#ffd76a'; ctx.font = '900 21px system-ui, sans-serif';
  ctx.fillText(`MAP — ${world.mapPct}% CHARTED`, ix, y);
  y += 18;
  // big minimap
  const lvl = world.lvl;
  const mw = iw, mh = Math.min(216, mw * lvl.rows / lvl.cols);
  const cw = mw / lvl.cols, ch = mh / lvl.rows;
  ctx.fillStyle = '#0d1428'; rr(ctx, ix - 4, y - 4, mw + 8, mh + 8, 10); ctx.fill();
  for (let cy = 0; cy < lvl.rows; cy++) for (let cx = 0; cx < lvl.cols; cx++) {
    const i = idx(lvl, cx, cy);
    ctx.fillStyle = world.visited.has(i) ? '#ffb84d' : world.seen.has(i) ? '#5a6b8c' : '#232c47';
    ctx.fillRect(ix + cx * cw + 0.6, y + cy * ch + 0.6, cw - 1.2, ch - 1.2);
  }
  // minimap markers
  const mark = (cx, cy, color, r, ring) => {
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.arc(ix + (cx + 0.5) * cw, y + (cy + 0.5) * ch, r, 0, 7); ctx.fill();
    if (ring) { ctx.strokeStyle = ring; ctx.lineWidth = 2.4; ctx.stroke(); }
  };
  for (const i of world.chalk) mark(i % lvl.cols, (i / lvl.cols) | 0, '#ffffff', 3);
  for (const k of lvl.keys) if (!k.taken && world.seen.has(idx(lvl, k.x, k.y))) mark(k.x, k.y, '#ffd76a', 4.4, '#7a5c22');
  ctx.fillStyle = '#ffd76a'; ctx.font = `900 ${Math.max(15, cw * 1.15)}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText('★', ix + (lvl.exit.x + 0.5) * cw, y + (lvl.exit.y + 0.5) * ch + 1);
  if (world.sentinel && (world.seen.has(idx(lvl, world.sentinel.x, world.sentinel.y)) || world.sentinel.state === 'hunt'))
    mark(world.sentinel.x, world.sentinel.y, '#ff3e50', 5.4, '#ffffff');
  mark(world.player.x, world.player.y, '#ffffff', 5.6, '#0d5468');
  y += mh + 26;
  // checklist
  const closed = lvl.doors.filter((d) => !d.open).length;
  const items = [
    { done: world.keysHeld > 0 || closed < lvl.doors.length, text: `Brass keys ${lvl.keys.filter((k) => k.taken).length}/${lvl.keys.length}${world.keysHeld ? ` · holding ×${world.keysHeld}` : ''}` },
    { done: closed === 0, text: closed === 0 ? 'All doors open — EXIT in sight!' : `Open amber doors ${lvl.doors.length - closed}/${lvl.doors.length}` },
    { done: false, text: world.objective.label + (world.allDoorsOpen() ? ` · ${world.exitSteps()} steps` : '') },
  ];
  ctx.textAlign = 'left';
  for (const it of items) {
    ctx.fillStyle = it.done ? '#2ea86e' : '#2c3a5e';
    rr(ctx, ix, y - 11, 22, 22, 6); ctx.fill();
    if (it.done) { ctx.fillStyle = '#ffffff'; ctx.font = '900 15px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillText('✓', ix + 11, y + 1); ctx.textAlign = 'left'; }
    ctx.fillStyle = it.done ? '#9fe8c0' : '#ffffff';
    ctx.font = '700 15.5px system-ui, sans-serif';
    ctx.fillText(it.text, ix + 32, y + 1);
    y += 30;
  }
  y += 4;
  // tool chips
  const tools = [
    ['COMPASS', 'C', world.tools.compass], ['CHALK', 'X', world.tools.chalk],
    ['SHEARS', 'F', world.tools.shears], ['FLARE', 'Q', world.tools.flare],
    ['DASH', '⇧', world.dashStam >= 34 ? '●' : '○'],
  ];
  const chipW = (iw - 16) / 5;
  tools.forEach(([name, key, count], i) => {
    const cx = ix + i * (chipW + 4);
    const ready = count !== 0 && count !== '○';
    ctx.fillStyle = ready ? '#26355e' : '#1a2440';
    rr(ctx, cx, y, chipW, 52, 10); ctx.fill();
    ctx.strokeStyle = ready ? '#ffd76a' : '#33415f'; ctx.lineWidth = 2;
    rr(ctx, cx, y, chipW, 52, 10); ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = ready ? '#ffffff' : '#66779e'; ctx.font = '800 11.5px system-ui, sans-serif';
    ctx.fillText(name, cx + chipW / 2, y + 14);
    ctx.fillStyle = ready ? '#ffd76a' : '#66779e'; ctx.font = '900 18px system-ui, sans-serif';
    ctx.fillText(`${key}·${count}`, cx + chipW / 2, y + 36);
    hitButtons.push({ id: name.toLowerCase(), x: cx, y, w: chipW, h: 52 });
  });
  y += 68;
  meter(ctx, ix, y, iw, 'CHAIN', world.chain.n ? world.chain.movesLeft / CHAIN_WINDOW : 0,
    '#ffe27a', world.chain.n > 1 ? `×${world.chain.n} · ${world.chain.movesLeft}` : '—'); y += 28;
  meter(ctx, ix, y, iw, 'OIL', world.oil / 100, world.oil < 25 ? '#ff6b5e' : '#ffb84d', `${Math.round(world.oil)}%`); y += 28;
  meter(ctx, ix, y, iw, 'DASH', world.dashStam / 100, '#9fe8ff', `${Math.floor(world.dashStam / 34)}/2`); y += 34;
  // relics + motes
  ctx.textAlign = 'left';
  ctx.fillStyle = '#e8b0ff'; ctx.font = '900 16.5px system-ui, sans-serif';
  ctx.fillText(`◆ Relics ${world.relics}/7 · score ×${world.mult.toFixed(1)}`, ix, y);
  ctx.fillStyle = '#ffe27a'; ctx.textAlign = 'right';
  ctx.fillText(`✦ ${world.motesGot}/51`, ix + iw, y);
  y += 30;
  // buttons
  const btns = [['pause', 'PAUSE (P)'], ['restart', 'RESTART (R)'], ['sound', view_muted() ? 'SOUND OFF (M)' : 'SOUND ON (M)']];
  const bw = (iw - 16) / 3;
  btns.forEach(([id, label], i) => {
    const bx = ix + i * (bw + 8);
    ctx.fillStyle = '#26355e'; rr(ctx, bx, y, bw, 40, 10); ctx.fill();
    ctx.strokeStyle = '#4a5f94'; ctx.lineWidth = 2; rr(ctx, bx, y, bw, 40, 10); ctx.stroke();
    ctx.fillStyle = '#ffffff'; ctx.font = '800 12px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(label, bx + bw / 2, y + 21);
    hitButtons.push({ id, x: bx, y, w: bw, h: 40 });
  });
  y += 56;
  ctx.fillStyle = '#8fa3cc'; ctx.font = '600 13px system-ui, sans-serif'; ctx.textAlign = 'left';
  ctx.fillText('WASD / arrows / click to walk · click a lit cell', ix, y);
}
let mutedFn = () => true;
export const setMutedFn = (fn) => { mutedFn = fn; };
const view_muted = () => mutedFn();

function panel(ctx, x, y, w, h) {
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,.55)'; ctx.shadowBlur = 26; ctx.shadowOffsetY = 8;
  ctx.fillStyle = 'rgba(15,21,43,.96)'; rr(ctx, x, y, w, h, 20); ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = '#ffd76a'; ctx.lineWidth = 2.6; rr(ctx, x, y, w, h, 20); ctx.stroke();
  ctx.restore();
}
function drawTitle(ctx, world, t) {
  ctx.fillStyle = 'rgba(10,14,30,.45)'; ctx.fillRect(0, TOP, MAZE_X + MAZE_W, H - TOP);
  const w = 560, h = 470, x = MAZE_X + (MAZE_W - w) / 2, y = 120;
  panel(ctx, x, y, w, h);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffd76a'; ctx.font = '900 64px Georgia, serif';
  ctx.fillText('VESPER', x + w / 2, y + 66);
  ctx.fillStyle = '#ffffff'; ctx.font = '700 19px system-ui, sans-serif';
  ctx.fillText('Nine night gardens between Mina and the dawn.', x + w / 2, y + 112);
  ctx.fillStyle = '#aebadd'; ctx.font = '600 16.5px system-ui, sans-serif';
  const lines = [
    'Find brass keys, open amber doors, reach the ★ gate.',
    'Chain glowing motes within 18 moves for ×2…×6 score.',
    'From Garden 3 a sentinel hunts by gaze — flare it (Q),',
    'dash past it (Shift), or break its line of sight.',
    '',
    'WASD / arrows / click · C compass · X chalk · F shears',
    'Q flare · Shift dash · P pause · M sound · R restart',
  ];
  lines.forEach((l, i) => ctx.fillText(l, x + w / 2, y + 156 + i * 27));
  const pulse = 1 + Math.sin(t * 4) * 0.03;
  ctx.save(); ctx.translate(x + w / 2, y + h - 52); ctx.scale(pulse, pulse);
  pill(ctx, 0, 0, '▶  SPACE OR CLICK TO BEGIN', '#c92a3d', '#ffffff', 21);
  ctx.restore();
  hitButtons.push({ id: 'start', x: x + 90, y: y + h - 84, w: w - 180, h: 64 });
}
function drawCard(ctx, title, lines, world) {
  ctx.fillStyle = 'rgba(10,14,30,.5)'; ctx.fillRect(0, TOP, MAZE_X + MAZE_W, H - TOP);
  const w = 520, h = 240, x = MAZE_X + (MAZE_W - w) / 2, y = 240;
  panel(ctx, x, y, w, h);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffd76a'; ctx.font = '900 40px Georgia, serif';
  ctx.fillText(title, x + w / 2, y + 62);
  ctx.fillStyle = '#ffffff'; ctx.font = '700 19px system-ui, sans-serif';
  lines.forEach((l, i) => ctx.fillText(l, x + w / 2, y + 124 + i * 36));
}
function drawClear(ctx, world) {
  const c = world.lastClear;
  ctx.fillStyle = 'rgba(10,14,30,.42)'; ctx.fillRect(0, TOP, MAZE_X + MAZE_W, H - TOP);
  const w = 520, h = 380, x = MAZE_X + (MAZE_W - w) / 2, y = 170;
  panel(ctx, x, y, w, h);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff'; ctx.font = '900 34px Georgia, serif';
  ctx.fillText(`GARDEN ${world.gardenIdx + 1} CLEAR!`, x + w / 2, y + 48);
  ctx.fillStyle = '#ffd76a'; ctx.font = '900 92px Georgia, serif';
  ctx.fillText(c.grade, x + w / 2 - 110, y + 142);
  ctx.font = '44px system-ui, sans-serif';
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = i < c.stars ? '#ffd76a' : '#33415f';
    ctx.fillText('★', x + w / 2 + 30 + i * 52, y + 142);
  }
  ctx.fillStyle = '#ffffff'; ctx.font = '700 19px system-ui, sans-serif';
  const lines = [
    `Map ${c.mapPct}% charted · ${c.moves} moves · ${fmtTime(c.time)}`,
    `Clear bonus +${fmt(c.bonus)} (par +${fmt(c.underPar)}, map +${fmt(c.mapBonus)})`,
    `Score ${fmt(world.score)} · ♥ ${world.hearts} · relics ${world.relics}`,
  ];
  lines.forEach((l, i) => ctx.fillText(l, x + w / 2, y + 216 + i * 34));
  pill(ctx, x + w / 2, y + h - 44, `SPACE — GARDEN ${world.gardenIdx + 2}: ${'NEXT'}`, '#c92a3d', '#ffffff', 19);
  hitButtons.push({ id: 'next', x: x + 110, y: y + h - 76, w: w - 220, h: 62 });
}
function drawWin(ctx, world, t) {
  // Compact panel on the right of the maze — the dawn garden stays visible.
  const w = 430, h = 520, x = MAZE_X + MAZE_W - w - 26, y = 110;
  panel(ctx, x, y, w, h);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffd76a'; ctx.font = '900 40px Georgia, serif';
  ctx.fillText('DAWN REACHED!', x + w / 2, y + 46);
  ctx.font = '900 104px Georgia, serif';
  ctx.fillText(world.winGrade || 'S', x + w / 2 - 96, y + 140);
  ctx.font = '40px system-ui, sans-serif';
  for (let i = 0; i < 3; i++) { ctx.fillStyle = '#ffd76a'; ctx.fillText('★', x + w / 2 + 6 + i * 50, y + 140); }
  // ladder with grades
  ctx.font = '800 16px system-ui, sans-serif';
  for (let i = 0; i < 9; i++) {
    const lx = x + 44 + (i % 5) * 76, ly = y + 226 + Math.floor(i / 5) * 58;
    ctx.beginPath(); ctx.arc(lx, ly, 24, 0, 7);
    ctx.fillStyle = '#2ea86e'; ctx.fill();
    ctx.fillStyle = '#ffffff'; ctx.font = '900 19px system-ui, sans-serif';
    ctx.fillText(world.grades[i]?.grade || '✓', lx, ly + 1);
    ctx.fillStyle = '#aebadd'; ctx.font = '700 12px system-ui, sans-serif';
    ctx.fillText(`G${i + 1}`, lx, ly + 38);
  }
  ctx.fillStyle = '#ffffff'; ctx.font = '700 19px system-ui, sans-serif';
  const lines = [
    `Final score ${fmt(world.score)}`,
    `${fmt(world.totalMoves)} moves · ${fmtTime(world.totalTime)} · ♥ ${world.hearts}`,
    `Motes ${world.motesGot}/51 · relics ${world.relics}/7 · map ${world.mapPct}%`,
  ];
  lines.forEach((l, i) => ctx.fillText(l, x + w / 2, y + 368 + i * 34));
  pill(ctx, x + w / 2, y + h - 44, 'SPACE — PLAY AGAIN', '#c92a3d', '#ffffff', 19);
  hitButtons.push({ id: 'again', x: x + 90, y: y + h - 76, w: w - 180, h: 62 });
}
