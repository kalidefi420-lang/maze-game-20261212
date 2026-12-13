// VESPER boot: canvas loop, deterministic ?seed= runs, ?shot= staging,
// render_game_to_text / advanceTime test hooks, and event-to-juice wiring
// (every action answers in motion, colour, particles, popups and sound).
import { VIEW_W, VIEW_H } from "./config.js";
import { createRun, movePlayer, waitTurn, useTool, advanceGarden, restartGarden, mapPercent, exitSteps, checklist } from "./world.js";
import { drawScene, mazeGeometry, cellCenter } from "./render.js";
import { drawHud, drawLadderScreen, drawOverlays } from "./hud.js";
import { bindInput } from "./input.js";
import { stageShot } from "./shots.js";
import { burstParticles, spawnPopup, addShake, updateParticles, shakeOffset, clearJuice } from "./particles.js";
import { playSound, setMuted, isMuted, unlockAudio } from "./audio.js";

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
canvas.width = VIEW_W;
canvas.height = VIEW_H;

const params = new URLSearchParams(window.location.search);
const seed = params.get("seed") || "vesper-75";
const shot = parseInt(params.get("shot") || "0", 10);

let state = createRun(seed);
if (shot >= 1 && shot <= 4) {
  state.mode = "play";
  stageShot(state, shot);
  positionStagedPopup();
} else if (params.get("play") === "1") {
  state.mode = "play";
}

function positionStagedPopup() {
  if (!state.stagedPopupText) return;
  const geo = mazeGeometry(state);
  const mina = cellCenter(geo, state.player.x, state.player.y);
  const gate = cellCenter(geo, state.exit.x, state.exit.y);
  // Pick the quadrant clear of Mina, the Dawn Gate, the banner and the
  // sentinel: above-left by default, elsewhere when the moment demands.
  const candidates = [
    { x: mina.x - geo.cell * 2.3, y: mina.y - geo.cell * 2.1 },
    { x: mina.x - geo.cell * 2.3, y: mina.y + geo.cell * 1.9 },
    { x: mina.x + geo.cell * 2.3, y: mina.y - geo.cell * 2.1 },
    { x: mina.x + geo.cell * 2.3, y: mina.y + geo.cell * 1.9 },
  ];
  let best = candidates[0], bestScore = -Infinity;
  for (const cand of candidates) {
    const x = Math.min(geo.ox + geo.w - 225, Math.max(geo.ox + 225, cand.x));
    const y = Math.min(geo.oy + geo.h - 44, Math.max(geo.oy + 92, cand.y));
    let score = Math.abs(x - gate.x) + Math.abs(y - gate.y)
      + Math.abs(x - mina.x) * 0.4 + Math.abs(y - mina.y) * 0.4;
    const minaDist = Math.abs(x - mina.x) + Math.abs(y - (mina.y - geo.cell));
    if (minaDist < 230) score -= (230 - minaDist) * 1.6;
    if (y < geo.oy + 135) score -= 160; // banner / callout zone
    for (const foe of state.foes) {
      const fc = cellCenter(geo, foe.x, foe.y);
      const foeDist = Math.abs(x - fc.x) + Math.abs(y - (fc.y - geo.cell));
      score += Math.min(220, foeDist) * 0.35;
      if (foeDist < 200) score -= (200 - foeDist) * 1.2;
    }
    if (score > bestScore) { bestScore = score; best = { x, y }; }
  }
  state.stagedPopup = { text: state.stagedPopupText, x: best.x, y: best.y };
}

function drainEvents() {
  const geo = mazeGeometry(state);
  for (const event of state.events) {
    if (event.type === "popup") {
      const c = cellCenter(geo, event.x, event.y);
      spawnPopup(event.text, c.x, c.y - geo.cell * 0.9, { big: event.big, bad: event.bad });
    } else if (event.type === "burst") {
      const c = cellCenter(geo, event.x, event.y);
      burstParticles(c.x, c.y, event.color, 18, "petal");
      burstParticles(c.x, c.y, "#ffd166", 8, "star");
    } else if (event.type === "shake") {
      addShake(event.amount);
    } else if (event.type === "sound") {
      playSound(event.name);
    } else if (event.type === "bump") {
      const c = cellCenter(geo, event.x, event.y);
      burstParticles(c.x + event.dx * geo.cell * 0.4, c.y + event.dy * geo.cell * 0.4, "#ffffff", 5, "dot");
    }
  }
  state.events.length = 0;
}

let simTime = shot ? 2.35 : 0;
let lastStamp = null;

function render() {
  ctx.save();
  const shake = shakeOffset(simTime * 1000);
  ctx.translate(shake.x, shake.y);
  drawScene(ctx, state, simTime);
  ctx.restore();
  if (state.mode === "ladder") drawLadderScreen(ctx, state, simTime);
  drawHud(ctx, state, simTime);
  if (state.mode !== "ladder") drawOverlays(ctx, state, simTime);
}

function frame(stamp) {
  if (lastStamp == null) lastStamp = stamp;
  const dt = Math.min(0.05, (stamp - lastStamp) / 1000);
  lastStamp = stamp;
  if (!shot) {
    simTime += dt;
    if (state.mode === "play" && !state.paused) {
      state.time += dt * 0.25;
      state.oil -= dt * 0.25;
      if (state.oil <= 0) {
        state.mode = "lost";
        state.loseReason = "The lantern oil ran dry.";
      }
      if (state.player.stepAnim > 0) state.player.stepAnim = Math.max(0, state.player.stepAnim - dt * 5);
    }
    updateParticles(dt);
    drainEvents();
  }
  render();
  if (!shot) requestAnimationFrame(frame);
}

const hooks = {
  getState: () => state,
  unlockAudio,
  move(dx, dy) {
    unlockAudio();
    if (state.mode === "ladder") state.mode = "play";
    const moved = movePlayer(state, dx, dy);
    if (moved) playSound("step");
    drainEvents();
    render();
  },
  wait() { waitTurn(state); drainEvents(); render(); },
  useTool(toolId) {
    unlockAudio();
    if (state.mode === "title") { hooks.confirm(); return; }
    useTool(state, toolId);
    drainEvents();
    render();
  },
  confirm() {
    unlockAudio();
    if (state.mode === "title") state.mode = "play";
    else if (state.mode === "cleared") advanceGarden(state);
    else if (state.mode === "ladder") state.mode = "play";
    drainEvents();
    render();
  },
  togglePause() {
    if (state.mode === "play") state.paused = !state.paused;
    render();
  },
  toggleMute() { setMuted(!isMuted()); render(); },
  toggleLadder() {
    if (state.mode === "play") state.mode = "ladder";
    else if (state.mode === "ladder") state.mode = "play";
    render();
  },
  restart() {
    if (state.mode === "won") {
      state = createRun(seed);
      state.mode = "play";
    } else {
      restartGarden(state);
    }
    clearJuice();
    drainEvents();
    render();
  },
  pixelToCell(px, py) {
    const geo = mazeGeometry(state);
    const x = Math.floor((px - geo.ox) / geo.cell);
    const y = Math.floor((py - geo.oy) / geo.cell);
    if (x < 0 || y < 0 || x >= state.maze.cols || y >= state.maze.rows) return null;
    return { x, y };
  },
};

bindInput(canvas, hooks);

// Deterministic test hooks: state as text, fixed-step time.
window.render_game_to_text = function renderGameToText() {
  return JSON.stringify({
    mode: state.mode,
    garden: state.gardenIndex + 1,
    gardenName: state.garden.name,
    score: state.score,
    chain: state.chain,
    hearts: state.hearts,
    moves: state.moves,
    par: state.par,
    time: Math.round(state.time),
    oil: Math.round(state.oil),
    mapPercent: mapPercent(state),
    exitSteps: exitSteps(state),
    player: { x: state.player.x, y: state.player.y },
    exit: state.exit,
    hasKey: state.hasKey,
    doorsOpen: state.doors.filter((d) => d.open).length,
    doorsTotal: state.doors.length,
    relics: state.relicsCollected.length,
    grades: state.grades,
    checklist: checklist(state).map((c) => c.label + ":" + c.done),
    foes: state.foes.map((f) => f.kind + "@" + f.x + "," + f.y + (f.stunned > 0 ? ":stunned" : "")),
    tools: state.tools,
    banner: state.banner,
    paused: state.paused,
  });
};
window.advanceTime = function advanceTime(ms) {
  const steps = Math.max(1, Math.round(ms / 16.7));
  for (let i = 0; i < steps; i++) {
    simTime += 1 / 60;
    updateParticles(1 / 60);
    if (state.player.stepAnim > 0) state.player.stepAnim = Math.max(0, state.player.stepAnim - 1 / 12);
  }
  drainEvents();
  render();
  return window.render_game_to_text();
};
window.vesperHooks = hooks;
window.vesperState = () => state;

render();
if (!shot) requestAnimationFrame(frame);
