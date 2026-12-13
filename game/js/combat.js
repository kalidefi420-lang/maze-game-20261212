// Chain scoring and danger: pickups in quick succession multiply to x6,
// a wrong turn breaks the chain, a flare buys breathing room, and being
// caught costs a heart, the chain, and score.
import { SCORE, CHAIN_MAX, CHAIN_WINDOW_MOVES } from "./config.js";
import { playerInGaze, foeAt, wardenPhaseTwoCheck } from "./foes.js";

export function chainMultiplier(state) { return Math.max(1, Math.min(CHAIN_MAX, state.chain)); }

export function bumpChain(state) {
  state.chain = Math.min(CHAIN_MAX, state.chain + 1);
  state.chainMovesLeft = CHAIN_WINDOW_MOVES + (state.mods ? state.mods.chainWindow : 0);
  return state.chain;
}
export function breakChain(state) { state.chain = 1; state.chainMovesLeft = 0; }

export function addScore(state, base, label, cell, useChain) {
  // Chain adds a loud flat bonus per step instead of multiplying the base:
  // the popup still shouts ×5 CHAIN, the total stays honest (~32k at cover).
  const mult = useChain ? chainMultiplier(state) : 1;
  const pct = 1 + (state.mods ? state.mods.scorePct : 0) / 100;
  const gained = Math.round((base + (mult - 1) * 60) * pct);
  state.score += gained;
  if (label && cell) {
    state.events.push({
      type: "popup", text: (gained >= 0 ? "+" : "") + gained + (useChain && mult > 1 ? "  ×" + mult + " CHAIN" : ""),
      label, x: cell.x, y: cell.y, big: useChain && mult >= 3,
    });
  }
  return gained;
}

export function wrongTurnCost(state, cell) {
  if (state.chain > 1) {
    state.events.push({ type: "popup", text: "WRONG TURN " + SCORE.wrongTurn, x: cell.x, y: cell.y, bad: true });
    state.score += SCORE.wrongTurn;
    breakChain(state);
    state.events.push({ type: "sound", name: "wrong" });
    return true;
  }
  return false;
}

export function flareStun(state, radius) {
  let stunned = 0;
  for (const foe of state.foes) {
    const dist = Math.abs(foe.x - state.player.x) + Math.abs(foe.y - state.player.y);
    if (dist <= radius) {
      foe.stunned = Math.max(foe.stunned, 6 + (state.mods ? state.mods.stunTurns : 0));
      foe.stunCount += 1;
      if (foe.kind === "thornbeast") foe.scared = 6;
      if (wardenPhaseTwoCheck(foe)) {
        state.banner = "DAWN WARDEN — PHASE TWO!";
        state.events.push({ type: "sound", name: "boss" });
      }
      stunned += 1;
    }
  }
  return stunned;
}

export function catchCheck(state, gazeToo) {
  if (state.graceTurns > 0) return null;
  const p = state.player;
  const touching = foeAt(state.foes, p.x, p.y);
  if (touching && touching.stunned <= 0 && touching.scared <= 0) return touching;
  if (!gazeToo) return null;
  for (const foe of state.foes) {
    if (foe.stunned > 0) continue;
    // Only the hunting kinds catch by gaze; a Gazer spots you (chain break
    // + oil loss, handled in foeTurn) instead of ending the run.
    if (foe.kind !== "sentinel" && foe.kind !== "warden") continue;
    const dist = Math.abs(foe.x - p.x) + Math.abs(foe.y - p.y);
    if (dist <= 2 && playerInGaze(state.maze, foe, p)) return foe;
  }
  return null;
}

export function gazerSpottedCheck(state) {
  if (state.graceTurns > 0) return null;
  for (const foe of state.foes) {
    if (foe.kind === "gazer" && foe.stunned <= 0 && playerInGaze(state.maze, foe, state.player)) {
      return foe;
    }
  }
  return null;
}

export function applyCaught(state, foe) {
  state.hearts -= 1;
  state.score += SCORE.caught;
  breakChain(state);
  state.events.push({ type: "popup", text: "CAUGHT " + SCORE.caught, x: state.player.x, y: state.player.y, bad: true, big: true });
  state.events.push({ type: "sound", name: "caught" });
  state.events.push({ type: "shake", amount: 0.7 });
  state.banner = foe.kind === "warden" ? "THE WARDEN CAUGHT MINA!" : "CAUGHT BY THE " + foe.kind.toUpperCase() + "!";
  if (state.hearts <= 0) {
    state.mode = "lost";
    state.loseReason = "The hunt closed in.";
    return;
  }
  // Back to the shrine (or the garden gate), hunt stunned for an escape window.
  const respawn = state.shrine && state.shrine.lit ? state.shrine : state.start;
  state.player.x = respawn.x; state.player.y = respawn.y;
  state.player.px = respawn.x; state.player.py = respawn.y;
  state.graceTurns = 8;
  for (const f of state.foes) {
    // The hunt resets to its home cells — no camping the respawn point.
    f.x = f.anchorX; f.y = f.anchorY; f.px = f.anchorX; f.py = f.anchorY;
    f.telegraph = null;
    f.stunned = Math.max(f.stunned, 3);
  }
}
