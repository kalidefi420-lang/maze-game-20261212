// Ember Lantern Maze — every tuning number, colour and the level table in one place.

export const VIEW = { width: 1280, height: 720 };
export const MAZE_BOX = { x: 24, y: 24, w: 872, h: 672 };   // left ~920px holds the maze
export const PANEL = { x: 920, w: 360 };                     // right HUD + minimap panel
export const COMPASS_BUTTON = { x: 944, y: 300, w: 312, h: 44 };
export const ACTION_BUTTON = { x: 300, y: 520, w: 320, h: 56 }; // title / clear / win / over

export const STEP_SECONDS = 0.12;      // one cell slide
export const THORN_TIME_PENALTY = 5;   // seconds added per thorn step
export const START_HEARTS = 3;
export const COMPASS_USES = 3;         // per level
export const COMPASS_SECONDS = 3;      // arrow stays this long

// Harder for a reason: bigger mazes, locked amber doors with brass keys, denser thorns.
export const LEVELS = [
  { name: 'Dusk Hedge',    cols: 15, rows: 11, doors: 0, thorns: 2, fireflies: 2, loops: 0 },
  { name: 'Thorn Gallery', cols: 21, rows: 15, doors: 1, thorns: 5, fireflies: 4, loops: 9 },
  { name: 'Ember Deep',    cols: 25, rows: 19, doors: 2, thorns: 8, fireflies: 5, loops: 14 },
];
export const TOTAL_FIREFLIES = LEVELS.reduce((sum, l) => sum + l.fireflies, 0); // 11

export const COLOURS = {
  backdrop: '#0a1210',
  panel: '#101d19',
  panelEdge: '#2c4a3e',
  floorUnseen: '#1d332a',
  floorSeen: '#2e4d39',
  floorVisited: '#5c4a28',
  floorVisitedEdge: '#6b5730',
  hedge: '#1e4d38',
  hedgeTop: '#3f8a5f',
  hedgeDark: '#123325',
  gold: '#ffc94d',
  goldBright: '#ffe9a8',
  amberDoor: '#b97e2c',
  thorn: '#8e2432',
  thornTip: '#d64555',
  text: '#f3ead2',
  textDim: '#b9c4ae',
  heart: '#ff5d6c',
  heartLost: '#4a3438',
  cloak: '#7a4fd0',
  cloakDark: '#54349c',
  skin: '#ffd9b3',
};

export const DIRS = {
  north: { dx: 0, dy: -1, wall: 'n', opposite: 'south' },
  east:  { dx: 1, dy: 0,  wall: 'e', opposite: 'west' },
  south: { dx: 0, dy: 1,  wall: 's', opposite: 'north' },
  west:  { dx: -1, dy: 0, wall: 'w', opposite: 'east' },
};
export const DIR_NAMES = Object.keys(DIRS);

export function formatTime(seconds) {
  const whole = Math.max(0, Math.floor(seconds));
  const m = Math.floor(whole / 60);
  const s = whole % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}
