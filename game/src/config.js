// Ember Lantern Maze — every tuning number and colour in one place.
// The LOOK block holds the winning evolution parameters (g4-v28, chosen from
// 250 variants): dense hedge texture, brighter minimap, bigger Wren and
// thorns, warmer golds, cooler backdrop. Render/minimap read only these.
// Fix round: hedge hue/saturation/edge toned from bright teal-neon back to
// the winner images' calmer green (sampled median hue ~147, softer edge),
// keeping texture, minimap brightness and Wren/thorn scale untouched.
// Final round (field evidence): visited floor becomes light warm parchment
// so corridors read at a glance against a thicker, brighter hedge; the
// unvisited floor stays dark dusk-green, so the lantern's memory — and the
// filling map — is visible in the maze itself, not only in the minimap.

export const VIEW = { w: 1280, h: 720 };
export const MAZE_BOX = { x: 16, y: 16, w: 890, h: 688 };
export const HUD_BOX = { x: 922, y: 16, w: 342, h: 688 };

export const LOOK = {
  hedgeTexture: 0.81,    // speckle density on hedge walls
  leafClusters: 0.60,    // chance a wall segment grows leaf ellipses
  edgeHighlight: 1.12,   // wall top highlight width/brightness factor
  wallThickness: 1.28,   // hedge tube thickness factor (reads at 768px)
  hedgeHue: -7,          // degrees the greens lean (negative = true green)
  hedgeSat: 0.94,        // hedge/floor saturation factor
  floorTexture: 0.52,    // speckle density on floor cells
  floorWarmth: 0.52,     // how warm visited floor glows
  visitedContrast: 0.77, // visited floor depth (parchment, see COLORS)
  gateGlow: 1.45,        // Golden Gate glow radius factor
  gateWarmth: 0.93,      // gate golds lean orange
  wrenScale: 1.28,       // Wren drawn bigger, with outline + name tag
  lanternGlow: 1.48,     // lantern light radius factor
  fireflyGlow: 1.07,     // firefly halo factor
  thornScale: 1.15,      // thorn tufts bigger
  minimapContrast: 1.49, // minimap lit/seen brightness, exit star size
  hudScale: 1.025,       // HUD text 2.5% bigger (checked: nothing overflows)
  panelAlpha: 0.78,      // title/win panel background alpha
  trailAlpha: 0.77,      // visited-cell outline alpha factor
  paletteWarmth: -1.0,   // backdrop/panel hues run cooler
};

const sat = (base) => Math.round(base * LOOK.hedgeSat);
export const COLORS = {
  backdrop: `hsl(${150 + LOOK.paletteWarmth * 6}, 30%, 5%)`,
  panel: `hsla(${152 + LOOK.paletteWarmth * 6}, 28%, 7%, ${LOOK.panelAlpha})`,
  hudPanel: `hsl(${150 + LOOK.paletteWarmth * 6}, 30%, 7%)`,
  hedgeDark: `hsl(${158 + LOOK.hedgeHue}, ${sat(44)}%, 15%)`,
  hedgeMid: `hsl(${156 + LOOK.hedgeHue}, ${sat(42)}%, 26%)`,
  hedgeLight: `hsl(${154 + LOOK.hedgeHue}, ${sat(46)}%, 38%)`,
  hedgeEdge: `hsl(${150 + LOOK.hedgeHue}, ${sat(50)}%, ${Math.round(30 + 9 * LOOK.edgeHighlight)}%)`,
  leaf: `hsl(${146 + LOOK.hedgeHue}, ${sat(48)}%, 44%)`,
  floorDark: `hsl(${140 + LOOK.hedgeHue}, ${sat(30)}%, 11%)`,
  floorSeen: `hsl(${132 + LOOK.hedgeHue}, ${sat(28)}%, 17%)`,
  // Visited = warm parchment in two checker tones; unvisited stays dark.
  floorVisited: `hsl(${40 + LOOK.floorWarmth * 6}, 58%, 64%)`,
  floorVisitedAlt: `hsl(${36 + LOOK.floorWarmth * 6}, 52%, 57%)`,
  floorVisitedEdge: `hsla(34, 62%, 34%, ${0.55 * LOOK.trailAlpha})`,
  gold: `hsl(${44 - LOOK.gateWarmth * 6}, 96%, 58%)`,
  goldBright: `hsl(${48 - LOOK.gateWarmth * 6}, 100%, 68%)`,
  goldDeep: `hsl(${36 - LOOK.gateWarmth * 5}, 88%, 42%)`,
  amberDoor: `hsl(${34 - LOOK.gateWarmth * 4}, 82%, 40%)`,
  cream: '#f7ecd2',
  creamDim: '#cdbfa4',
  heart: '#f2607e',
  heartEmpty: '#4a2b33',
  thorn: '#c22e46',
  thornDark: '#6e1224',
  cloak: '#7b4fd0',
  cloakDark: '#55339c',
  mapLit: '#f6dc9a', // parchment, matching the visited floor
  mapSeen: `hsl(${150 + LOOK.hedgeHue}, ${sat(40)}%, ${Math.round(16 * LOOK.minimapContrast)}%)`,
  mapDark: '#0a1a12',
};

// par = cumulative move budget through that level (exploration included),
// shown beside MOVES so a run always has a target to beat. Display only.
export const LEVELS = [
  { name: 'Dusk Hedge', w: 15, h: 11, doors: 0, thorns: 2, fireflies: 2, loops: 0, par: 150 },
  { name: 'Thorn Gallery', w: 21, h: 15, doors: 1, thorns: 6, fireflies: 4, loops: 5, par: 450 },
  { name: 'Ember Deep', w: 25, h: 19, doors: 2, thorns: 9, fireflies: 5, loops: 8, par: 780 },
];
export const TOTAL_FIREFLIES = LEVELS.reduce((sum, l) => sum + l.fireflies, 0);

export const RULES = {
  heartsPerRun: 3,
  compassPerLevel: 3,
  compassMs: 3000,
  thornPenaltyMs: 5000,
  stepMs: 120,
  hitPauseMs: 90,
};

// Clickable HUD/panel regions, shared by render (drawing) and input (hits).
export const BUTTONS = {
  compass: { x: HUD_BOX.x, y: 294, w: HUD_BOX.w, h: 42 },
  pause: { x: HUD_BOX.x, y: 612, w: 106, h: 38 },
  restart: { x: HUD_BOX.x + 118, y: 612, w: 106, h: 38 },
  mute: { x: HUD_BOX.x + 236, y: 612, w: 106, h: 38 },
  panel: { x: 300, y: 520, w: 320, h: 58 },
};

export function cellSize(level) {
  return Math.floor(Math.min(MAZE_BOX.w / level.w, MAZE_BOX.h / level.h));
}
export function mazeOrigin(level) {
  const cell = cellSize(level);
  return {
    cell,
    x: MAZE_BOX.x + Math.round((MAZE_BOX.w - cell * level.w) / 2),
    y: MAZE_BOX.y + Math.round((MAZE_BOX.h - cell * level.h) / 2),
  };
}
export function formatTime(ms) {
  const total = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}
