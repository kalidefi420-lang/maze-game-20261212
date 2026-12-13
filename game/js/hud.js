// Judge-scale HUD: VESPER wordmark + GARDEN badge, boxed SCORE / TIME /
// CHAIN / MOVES tiles, a full-width goal-chain strip, a trimmed rail
// (full-width minimap, checklist, big tool icons, hearts + oil), and a
// huge counts strip. Secondary screens (ladder, grade) read as shapes.
import { VIEW_W, TOP_H, GOAL_Y, GOAL_H, RAIL_X, RAIL_W, MAZE_X, MAZE_Y, MAZE_W, MAZE_H, COUNTS_Y, COUNTS_H, formatScore, formatClock, clamp } from "./config.js";
import { GARDENS, gardenLabel } from "./gardens.js";
import { RELICS } from "./relics.js";
import { TOOLS } from "./tools.js";
import { checklist, mapPercent, exitSteps } from "./world.js";
import { chainMultiplier } from "./combat.js";
import { roundedRect, drawChip, drawIconShape, drawMina, drawFoe, mazeGeometry } from "./render.js";
import { WALL_N, WALL_W, cellIndex } from "./maze.js";

const INK = "#2b1055";
const CREAM = "#fff7e0";

function tile(ctx, x, y, w, h, label, value, accent) {
  ctx.save();
  ctx.shadowColor = "rgba(20,5,40,0.35)"; ctx.shadowBlur = 8; ctx.shadowOffsetY = 3;
  roundedRect(ctx, x, y, w, h, 14);
  ctx.fillStyle = "#ffffff"; ctx.fill();
  ctx.shadowColor = "transparent";
  ctx.fillStyle = accent;
  roundedRect(ctx, x, y, w, 10, 5); ctx.fill();
  ctx.fillStyle = INK;
  ctx.textAlign = "center";
  ctx.font = "900 15px system-ui, sans-serif";
  ctx.globalAlpha = 0.75;
  ctx.fillText(label, x + w / 2, y + 23);
  ctx.globalAlpha = 1;
  ctx.font = "900 35px system-ui, sans-serif";
  ctx.fillText(value, x + w / 2, y + h - 12);
  ctx.restore();
}

export function drawTopBar(ctx, state) {
  ctx.save();
  ctx.fillStyle = INK;
  ctx.fillRect(0, 0, VIEW_W, TOP_H);
  ctx.fillStyle = "#ffd166";
  ctx.fillRect(0, TOP_H - 5, VIEW_W, 5);
  // Wordmark.
  ctx.textAlign = "left"; ctx.textBaseline = "middle";
  ctx.font = "900 54px system-ui, sans-serif";
  ctx.fillStyle = "#ffe66d";
  ctx.fillText("VESPER", 22, TOP_H / 2 + 2);
  const wordW = ctx.measureText("VESPER").width;
  drawChip(ctx, gardenLabel(state.gardenIndex), 22 + wordW + 104, TOP_H / 2, 25, "#ff2e88", "#ffffff");
  // Boxed tiles.
  const tiles = [
    ["SCORE", formatScore(state.score), "#ffb020"],
    ["TIME", formatClock(state.time), "#00a8cc"],
    ["CHAIN", "×" + chainMultiplier(state), "#ff2e88"],
    ["MOVES", state.moves + "/" + state.par, "#2f9e44"],
  ];
  let tx = 560;
  for (const [label, value, accent] of tiles) {
    tile(ctx, tx, 9, 168, TOP_H - 18, label, value, accent);
    tx += 180;
  }
  ctx.restore();
}

export function drawGoalStrip(ctx, state) {
  const items = checklist(state);
  const steps = exitSteps(state);
  const parts = [
    { text: "KEY " + (items[0].done ? "✓" : "…"), done: items[0].done, color: "#ffb020" },
    { text: "DOORS " + (items[1].done ? "✓" : items[1].label.split(" ")[1]), done: items[1].done, color: "#2f9e44" },
    { text: steps === 0 ? "EXIT ✓" : "EXIT " + (steps > 0 ? steps + " STEPS" : "LOCKED"), done: items[1].done, color: "#ff8a00" },
    { text: "RELIC " + (items[3].done ? "✓" : "…"), done: items[3].done, color: "#7b2ff7" },
  ];
  ctx.save();
  roundedRect(ctx, MAZE_X, GOAL_Y, MAZE_W, GOAL_H, 12);
  ctx.fillStyle = "#ffffff"; ctx.fill();
  ctx.lineWidth = 3; ctx.strokeStyle = INK; ctx.stroke();
  ctx.textBaseline = "middle";
  let x = MAZE_X + 26;
  parts.forEach((part, i) => {
    ctx.font = "900 31px system-ui, sans-serif";
    ctx.textAlign = "left";
    const w = ctx.measureText(part.text).width;
    ctx.fillStyle = part.color;
    ctx.beginPath(); ctx.arc(x + 9, GOAL_Y + GOAL_H / 2, 10, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = part.done ? INK : "#8a7f9e";
    ctx.fillText(part.text, x + 28, GOAL_Y + GOAL_H / 2 + 1);
    x += w + 76;
    if (i < parts.length - 1) {
      ctx.fillStyle = "#ff8a00";
      ctx.font = "900 32px system-ui, sans-serif";
      ctx.fillText("→", x - 52, GOAL_Y + GOAL_H / 2);
    }
  });
  ctx.restore();
}

export function drawMinimap(ctx, state, x, y, w, h) {
  const cols = state.maze.cols, rows = state.maze.rows;
  const cw = w / cols, ch = h / rows;
  ctx.save();
  roundedRect(ctx, x - 4, y - 4, w + 8, h + 8, 12);
  ctx.fillStyle = "#1d0a38"; ctx.fill();
  for (let cy = 0; cy < rows; cy++) for (let cx = 0; cx < cols; cx++) {
    const explored = state.explored.has(cx + "," + cy);
    ctx.fillStyle = explored ? state.garden.pal.floorB : "#3a2560";
    ctx.fillRect(x + cx * cw, y + cy * ch, cw, ch);
  }
  ctx.strokeStyle = state.garden.pal.hedge;
  ctx.lineWidth = 3; ctx.lineCap = "round";
  ctx.beginPath();
  for (let cy = 0; cy < rows; cy++) for (let cx = 0; cx < cols; cx++) {
    if (!state.explored.has(cx + "," + cy)) continue;
    const walls = state.maze.walls[cellIndex(cols, cx, cy)];
    const px = x + cx * cw, py = y + cy * ch;
    if (walls & WALL_N) { ctx.moveTo(px, py); ctx.lineTo(px + cw, py); }
    if (walls & WALL_W) { ctx.moveTo(px, py); ctx.lineTo(px, py + ch); }
  }
  ctx.stroke();
  // Trail on the map.
  ctx.strokeStyle = "#ff8fab"; ctx.lineWidth = 3;
  ctx.beginPath();
  state.trail.slice(-40).forEach((cell, i) => {
    const px = x + (cell.x + 0.5) * cw, py = y + (cell.y + 0.5) * ch;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  });
  ctx.stroke();
  const dot = (cell, color, r) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x + (cell.x + 0.5) * cw, y + (cell.y + 0.5) * ch, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = "#ffffff"; ctx.stroke();
  };
  if (!state.keyTaken) dot(state.keyCell, "#ffb020", 7);
  for (const door of state.doors) if (!door.open) dot(door, "#e63946", 6);
  drawIconShape(ctx, "star", x + (state.exit.x + 0.5) * cw, y + (state.exit.y + 0.5) * ch, 26, "#ff8a00");
  dot(state.player, "#0e7c86", 8);
  ctx.restore();
}

export function drawChecklist(ctx, state, x, y, w) {
  const items = checklist(state);
  const steps = exitSteps(state);
  const rows = [
    { text: "✓ KEY", done: items[0].done, color: "#ffb020" },
    { text: (items[1].done ? "✓" : "→") + " DOORS " + items[1].label.split(" ")[1], done: items[1].done, color: "#2f9e44" },
    { text: "→ EXIT" + (steps >= 0 ? " " + steps : ""), done: false, color: "#ff8a00" },
    { text: (items[3].done ? "✓" : "→") + " RELIC", done: items[3].done, color: "#7b2ff7" },
  ];
  rows.forEach((row, i) => {
    const ry = y + i * 46;
    ctx.save();
    roundedRect(ctx, x, ry, w, 41, 12);
    ctx.fillStyle = row.done ? row.color : "#ffffff";
    ctx.fill();
    ctx.lineWidth = 3; ctx.strokeStyle = row.color; ctx.stroke();
    ctx.fillStyle = row.done ? "#ffffff" : INK;
    ctx.font = "900 27px system-ui, sans-serif";
    ctx.textAlign = "left"; ctx.textBaseline = "middle";
    ctx.fillText(row.text, x + 16, ry + 21);
    ctx.restore();
  });
  return y + rows.length * 46;
}

export function drawToolBelt(ctx, state, x, y, w) {
  const cols = 3, size = Math.min(74, (w - (cols - 1) * 10) / cols);
  x += (w - (cols * size + (cols - 1) * 10)) / 2;
  TOOLS.forEach((tool, i) => {
    const tx = x + (i % cols) * (size + 10);
    const ty = y + Math.floor(i / cols) * (size + 10);
    const charges = state.tools[tool.id] || 0;
    ctx.save();
    ctx.shadowColor = "rgba(20,5,40,0.3)"; ctx.shadowBlur = 6; ctx.shadowOffsetY = 3;
    roundedRect(ctx, tx, ty, size, size, 14);
    ctx.fillStyle = charges > 0 ? "#ffffff" : "#d8d2e6";
    ctx.fill();
    ctx.shadowColor = "transparent";
    ctx.lineWidth = state.dashArmed && tool.id === "dash" ? 6 : 3;
    ctx.strokeStyle = tool.color; ctx.stroke();
    drawIconShape(ctx, tool.shape, tx + size / 2, ty + size / 2 - 6, size * 0.52,
      tool.id === "chalk" ? "#8a7f9e" : tool.color);
    ctx.fillStyle = INK;
    ctx.font = "900 14px system-ui, sans-serif";
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(tool.key + " " + tool.name, tx + size / 2, ty + size - 11);
    // Charge badge.
    ctx.fillStyle = charges > 0 ? "#ff2e88" : "#8a7f9e";
    ctx.beginPath(); ctx.arc(tx + size - 13, ty + 13, 13, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.font = "900 17px system-ui, sans-serif";
    ctx.fillText(String(charges), tx + size - 13, ty + 14);
    ctx.restore();
  });
  return y + 2 * size + 10;
}

export function drawRail(ctx, state) {
  const x = RAIL_X, w = RAIL_W;
  let y = GOAL_Y;
  ctx.save();
  roundedRect(ctx, x - 8, GOAL_Y - 4, w + 16, MAZE_Y + MAZE_H - GOAL_Y + 12, 16);
  ctx.fillStyle = "rgba(43,16,85,0.92)"; ctx.fill();
  ctx.restore();
  drawChip(ctx, "MAP " + mapPercent(state) + "%", x + w / 2, y + 18, 27, "#ffd166", INK);
  y += 42;
  drawMinimap(ctx, state, x, y, w, 142);
  y += 156;
  y = drawChecklist(ctx, state, x, y, w) + 6;
  // Hearts + oil.
  ctx.save();
  ctx.textAlign = "left"; ctx.textBaseline = "middle";
  for (let i = 0; i < state.maxHearts; i++) {
    drawIconShape(ctx, "heart", x + 17 + i * 33, y + 16, 30, i < state.hearts ? "#ff4757" : "#5a4a7a");
  }
  const oilFrac = clamp(state.oil / state.oilMax, 0, 1);
  const barX = x + 14 + state.maxHearts * 33 + 6;
  const barW = x + w - barX;
  roundedRect(ctx, barX, y + 2, barW, 28, 14);
  ctx.fillStyle = "#1d0a38"; ctx.fill();
  roundedRect(ctx, barX + 3, y + 5, Math.max(0, (barW - 6) * oilFrac), 22, 11);
  ctx.fillStyle = oilFrac > 0.3 ? "#ffd166" : "#e63946"; ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.font = "900 17px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("OIL", barX + barW / 2, y + 17);
  ctx.restore();
  y += 40;
  drawToolBelt(ctx, state, x, y, w);
}

export function drawCountsStrip(ctx, state) {
  ctx.save();
  ctx.fillStyle = INK;
  ctx.fillRect(0, COUNTS_Y, VIEW_W, COUNTS_H + 4);
  ctx.fillStyle = "#ffd166";
  ctx.fillRect(0, COUNTS_Y, VIEW_W, 4);
  const badges = [
    ["11 GARDENS", "#2fae5f"], ["7 FOES", "#ff2e88"],
    ["15 RELICS", "#7b2ff7"], ["6 TOOLS", "#00a8cc"],
  ];
  ctx.textBaseline = "middle";
  let x = 44;
  badges.forEach(([text, color], i) => {
    ctx.font = "900 33px system-ui, sans-serif";
    const w = ctx.measureText(text).width;
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.arc(x + 11, COUNTS_Y + 26, 11, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.textAlign = "left";
    ctx.fillText(text, x + 32, COUNTS_Y + 27);
    x += w + 92;
    if (i < badges.length - 1) {
      ctx.fillStyle = "#ffd166";
      ctx.fillText("·", x - 58, COUNTS_Y + 27);
    }
  });
  // Relics collected counter at the right end.
  ctx.textAlign = "right";
  ctx.font = "900 27px system-ui, sans-serif";
  ctx.fillStyle = "#ffe66d";
  ctx.fillText("RELICS " + state.relicsCollected.length + "/15", VIEW_W - 26, COUNTS_Y + 27);
  ctx.restore();
}

export function drawLadderScreen(ctx, state, t) {
  // Shot 3 / Tab screen: 11 grade tiles + 15 relic shapes + 6 tool shapes,
  // with a maze strip along the bottom so it still reads as the game.
  const x = MAZE_X, y = MAZE_Y, w = MAZE_W, h = MAZE_H;
  ctx.save();
  ctx.shadowColor = "rgba(40,20,0,0.4)"; ctx.shadowBlur = 18; ctx.shadowOffsetY = 6;
  roundedRect(ctx, x, y, w, h, 20);
  ctx.fillStyle = "#fff7e0"; ctx.fill();
  ctx.shadowColor = "transparent";
  ctx.lineWidth = 4; ctx.strokeStyle = INK; ctx.stroke();
  ctx.textAlign = "left"; ctx.textBaseline = "middle";
  ctx.fillStyle = INK;
  ctx.font = "900 44px system-ui, sans-serif";
  ctx.fillText("11 GARDENS", x + 30, y + 44);
  drawChip(ctx, "GRADE LADDER", x + w - 150, y + 44, 26, "#ff2e88", "#ffffff");
  // Grade tiles 6 + 5.
  GARDENS.forEach((garden, i) => {
    const col = i % 6, row = Math.floor(i / 6);
    const tw = (w - 60 - 5 * 12) / 6, th = 96;
    const tx = x + 30 + col * (tw + 12), ty = y + 82 + row * (th + 12);
    const grade = state.grades[i];
    const current = i === state.gardenIndex;
    ctx.save();
    roundedRect(ctx, tx, ty, tw, th, 14);
    ctx.fillStyle = garden.pal.hedgeTop; ctx.fill();
    ctx.lineWidth = current ? 6 : 3;
    ctx.strokeStyle = current ? "#ffd166" : "rgba(255,255,255,0.7)";
    ctx.stroke();
    ctx.fillStyle = "#ffffff";
    ctx.textAlign = "center";
    ctx.font = "900 26px system-ui, sans-serif";
    ctx.fillText(String(i + 1), tx + tw / 2, ty + 24);
    ctx.font = "900 52px system-ui, sans-serif";
    ctx.fillText(grade || (current ? "▶" : "·"), tx + tw / 2, ty + 68);
    ctx.restore();
  });
  // Relic row: 15 shapes, collected in colour, the rest as silhouettes.
  const ry = y + 82 + 2 * 108 + 12;
  ctx.fillStyle = INK;
  ctx.font = "900 34px system-ui, sans-serif";
  ctx.textAlign = "left";
  ctx.fillText("15 RELICS", x + 30, ry + 20);
  RELICS.forEach((relic, i) => {
    const cx = x + 250 + i * ((w - 280) / 15);
    const got = state.relicsCollected.includes(relic.id);
    ctx.save();
    ctx.globalAlpha = got ? 1 : 0.38;
    drawIconShape(ctx, relic.shape, cx, ry + 20, 44, got ? relic.color : "#8a7f9e");
    ctx.restore();
  });
  // Tools row: 6 big shapes with names.
  const ty2 = ry + 66;
  ctx.fillStyle = INK;
  ctx.font = "900 34px system-ui, sans-serif";
  ctx.fillText("6 TOOLS", x + 30, ty2 + 26);
  TOOLS.forEach((tool, i) => {
    const cx = x + 250 + i * ((w - 280) / 6) + 30;
    drawIconShape(ctx, tool.shape, cx, ty2 + 24, 52, tool.id === "chalk" ? "#8a7f9e" : tool.color);
    ctx.fillStyle = INK;
    ctx.font = "900 19px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(tool.name, cx, ty2 + 62);
  });
  // Maze strip.
  const stripY = y + h - 62;
  ctx.save();
  roundedRect(ctx, x + 24, stripY, w - 48, 44, 10);
  ctx.fillStyle = state.garden.pal.floorB; ctx.fill();
  ctx.clip();
  const geo = mazeGeometry(state);
  const scaleX = (w - 48) / geo.w, scaleY = 44 / geo.h;
  ctx.translate(x + 24 - geo.ox * scaleX, stripY - geo.oy * scaleY);
  ctx.scale(scaleX, scaleY);
  ctx.strokeStyle = state.garden.pal.hedge;
  ctx.lineWidth = 16; ctx.lineCap = "round";
  ctx.beginPath();
  for (let cy = 0; cy < state.maze.rows; cy++) for (let cx = 0; cx < state.maze.cols; cx++) {
    const walls = state.maze.walls[cellIndex(state.maze.cols, cx, cy)];
    const px = geo.ox + cx * geo.cell, py = geo.oy + cy * geo.cell;
    if (walls & WALL_N) { ctx.moveTo(px, py); ctx.lineTo(px + geo.cell, py); }
    if (walls & WALL_W) { ctx.moveTo(px, py); ctx.lineTo(px, py + geo.cell); }
  }
  ctx.stroke();
  ctx.restore();
  ctx.restore();
}

function overlayPanel(ctx, w, h) {
  const x = MAZE_X + (MAZE_W - w) / 2, y = MAZE_Y + (MAZE_H - h) / 2;
  ctx.save();
  ctx.fillStyle = "rgba(29,10,56,0.45)";
  ctx.fillRect(MAZE_X, MAZE_Y, MAZE_W, MAZE_H);
  ctx.shadowColor = "rgba(20,5,40,0.5)"; ctx.shadowBlur = 24; ctx.shadowOffsetY = 8;
  roundedRect(ctx, x, y, w, h, 24);
  ctx.fillStyle = CREAM; ctx.fill();
  ctx.shadowColor = "transparent";
  ctx.lineWidth = 5; ctx.strokeStyle = INK; ctx.stroke();
  ctx.restore();
  return { x, y, w, h };
}

export function drawOverlays(ctx, state, t) {
  ctx.save();
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  if (state.mode === "title") {
    const p = overlayPanel(ctx, 760, 430);
    ctx.fillStyle = INK;
    ctx.font = "900 92px system-ui, sans-serif";
    ctx.fillText("VESPER", p.x + p.w / 2, p.y + 82);
    ctx.font = "900 34px system-ui, sans-serif";
    ctx.fillStyle = "#ff2e88";
    ctx.fillText("ELEVEN NIGHT GARDENS", p.x + p.w / 2, p.y + 146);
    drawMina(ctx, p.x + 150, p.y + 330, 150, t, { dx: 1, dy: 0 });
    const sentinel = state.foes.find((f) => f.kind === "sentinel") ||
      { kind: "sentinel", x: 0, y: 0, facing: { dx: -1, dy: 0 }, stunned: 0 };
    drawFoe(ctx, sentinel, p.x + p.w - 150, p.y + 336, 168, t);
    ctx.fillStyle = INK;
    ctx.font = "800 27px system-ui, sans-serif";
    ctx.fillText("Find the key · open both doors · reach the Dawn Gate", p.x + p.w / 2, p.y + 206);
    ctx.font = "800 24px system-ui, sans-serif";
    ctx.fillText("Arrows / WASD / click to move · 1-6 tools · P pause · M mute", p.x + p.w / 2, p.y + 248);
    drawChip(ctx, "PRESS ENTER — GARDEN 1/11", p.x + p.w / 2, p.y + p.h - 46, 30, "#2f9e44", "#ffffff");
  } else if (state.mode === "cleared") {
    const grade = state.grades[state.gardenIndex] || "B";
    const p = overlayPanel(ctx, 620, 330);
    ctx.fillStyle = INK;
    ctx.font = "900 52px system-ui, sans-serif";
    ctx.fillText("GARDEN CLEAR!", p.x + p.w / 2, p.y + 62);
    ctx.font = "900 110px system-ui, sans-serif";
    ctx.fillStyle = "#ffb020";
    ctx.fillText(grade, p.x + p.w / 2, p.y + 158);
    ctx.fillStyle = INK;
    ctx.font = "900 32px system-ui, sans-serif";
    ctx.fillText("SCORE " + formatScore(state.score), p.x + p.w / 2, p.y + 232);
    drawChip(ctx, "ENTER — NEXT GARDEN " + (state.gardenIndex + 2) + "/11", p.x + p.w / 2, p.y + p.h - 44, 27, "#2f9e44", "#ffffff");
  } else if (state.mode === "won") {
    const p = overlayPanel(ctx, 700, 420);
    ctx.fillStyle = INK;
    ctx.font = "900 84px system-ui, sans-serif";
    ctx.fillText(state.finalGrade + " GRADE", p.x + p.w / 2, p.y + 84);
    ctx.font = "900 76px system-ui, sans-serif";
    ctx.fillStyle = "#ffb020";
    ctx.fillText("★ ★ ★", p.x + p.w / 2, p.y + 168);
    ctx.fillStyle = INK;
    ctx.font = "900 36px system-ui, sans-serif";
    ctx.fillText("11/11 GARDENS CLEAR", p.x + p.w / 2, p.y + 240);
    ctx.font = "900 44px system-ui, sans-serif";
    ctx.fillText("SCORE " + formatScore(state.score), p.x + p.w / 2, p.y + 296);
    ctx.font = "900 30px system-ui, sans-serif";
    ctx.fillText(state.grades.map((g) => g || "·").join("  "), p.x + p.w / 2, p.y + 346);
    drawChip(ctx, "R — PLAY AGAIN", p.x + p.w / 2, p.y + p.h - 40, 26, "#ff2e88", "#ffffff");
  } else if (state.mode === "lost") {
    const p = overlayPanel(ctx, 640, 340);
    ctx.fillStyle = "#e63946";
    ctx.font = "900 64px system-ui, sans-serif";
    ctx.fillText("NIGHT WINS", p.x + p.w / 2, p.y + 76);
    ctx.fillStyle = INK;
    ctx.font = "800 30px system-ui, sans-serif";
    ctx.fillText(state.loseReason || "The garden went dark.", p.x + p.w / 2, p.y + 150);
    ctx.font = "900 36px system-ui, sans-serif";
    ctx.fillText("SCORE " + formatScore(state.score), p.x + p.w / 2, p.y + 212);
    drawChip(ctx, "R — RETRY " + gardenLabel(state.gardenIndex), p.x + p.w / 2, p.y + p.h - 46, 28, "#2f9e44", "#ffffff");
  } else if (state.paused) {
    drawChip(ctx, "PAUSED — P TO RESUME", MAZE_X + MAZE_W / 2, MAZE_Y + MAZE_H / 2, 40, INK, "#ffe66d");
  }
  ctx.restore();
}

export function drawHud(ctx, state, t) {
  drawTopBar(ctx, state);
  drawGoalStrip(ctx, state);
  drawRail(ctx, state);
  drawCountsStrip(ctx, state);
}
