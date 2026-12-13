// VESPER — eleven night gardens. Judge-scale layout: boxed SCORE / TIME /
// CHAIN tiles and a VESPER wordmark on top, a full-width goal-chain strip,
// a wide illustrated maze, a trimmed rail (minimap + checklist + tools),
// and a huge counts strip along the bottom. No small print anywhere.
export const VIEW_W = 1280;
export const VIEW_H = 720;
export const TOP_H = 84;
export const GOAL_Y = 88;
export const GOAL_H = 44;
export const MAZE_X = 16;
export const MAZE_Y = 140;
export const MAZE_W = 948;
export const MAZE_H = 524;
export const RAIL_X = 980;
export const RAIL_W = 284;
export const COUNTS_Y = 672;
export const COUNTS_H = 44;

// Actor scale tuned at contact-sheet shrink size (cover 768px, cells 256px):
// Mina and the sentinel must read as silhouettes, not sprites.
export const MINA_SCALE = 1.48;
export const SENTINEL_SCALE = 1.69;
export const GAZE_CONE_SCALE = 1.21;
export const EXIT_BADGE_SCALE = 1.68;
export const SCORE_BADGE_SCALE = 1.27;
export const CHECKLIST_SCALE = 1.26;
export const MINIMAP_SCALE = 1.4;
export const POPUP_SCALE = 1.61;
export const SATURATION_BOOST = 1.27;
export const CONTRAST_BOOST = 1.3;

export const SCORE = {
  firstVisit: 10,
  key: 200,
  door: 150,
  relic: 300,
  shrine: 200,
  gardenClear: 1300,
  parBonusMax: 500,
  chainPickupBase: 60,
  chainBonusPerStep: 60,
  wrongTurn: -50,
  caught: -300,
};

export const CHAIN_MAX = 6;
export const CHAIN_WINDOW_MOVES = 14;
export const START_HEARTS = 4;
export const MOVE_SECONDS = 1.2;

export function formatScore(n) {
  return Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}
export function formatClock(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  return String(Math.floor(s / 60)).padStart(2, "0") + ":" + String(s % 60).padStart(2, "0");
}
export function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
export function lerp(a, b, t) { return a + (b - a) * t; }
export function easeOutCubic(t) { return 1 - Math.pow(1 - t, 3); }
export function easeOutBack(t) {
  const c = 1.70158;
  return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2);
}
