// VESPER — nine night gardens. Garden table, palettes, scoring constants.
// Palettes are lit saturated mid-tones (field research: strongest covers sit
// near luminance 0.44, fully revealed) — rich colour, never near-black.
export const W = 1280, H = 720, TOP = 56;
export const MAZE_X = 10, MAZE_Y = 66, MAZE_W = 922, MAZE_H = 644;
export const RAIL_X = 944, RAIL_W = 326;

export const GARDENS = [
  { name: 'First Dusk',    cols: 15, rows: 10, keys: 1, thorns: 2, motes: 3, sentinel: 0, floorMat: 'stone',
    pal: { floor: '#7d9cc4', floor2: '#7292bc', wall: '#33507e', wallTop: '#5b7fb2', wallDark: '#22365a', bg: '#1d2c4e', accent: '#ffd76a' } },
  { name: 'Chalk Hollow',  cols: 17, rows: 11, keys: 1, thorns: 3, motes: 4, sentinel: 0, floorMat: 'moss',
    pal: { floor: '#6fbfa5', floor2: '#62b298', wall: '#1f6f5c', wallTop: '#3aa88a', wallDark: '#14493c', bg: '#123c33', accent: '#ffe27a' } },
  { name: 'Sentinel Rows', cols: 17, rows: 11, keys: 1, thorns: 4, motes: 5, sentinel: 1, floorMat: 'tiles',
    pal: { floor: '#b5cc8e', floor2: '#a7c07e', wall: '#41763c', wallTop: '#6cab5f', wallDark: '#2b5228', bg: '#24401f', accent: '#ffb84d' } },
  { name: 'Rose Vault',    cols: 17, rows: 11, keys: 2, thorns: 5, motes: 5, sentinel: 1, floorMat: 'tiles',
    pal: { floor: '#c48bb0', floor2: '#b87ea2', wall: '#6e3460', wallTop: '#9c5686', wallDark: '#4c2342', bg: '#3c1c34', accent: '#ffd76a' } },
  { name: 'Amber Deep',    cols: 19, rows: 12, keys: 2, thorns: 6, motes: 6, sentinel: 2, floorMat: 'sand',
    pal: { floor: '#e0b26a', floor2: '#d6a65c', wall: '#8a5a28', wallTop: '#bc843f', wallDark: '#5f3d1a', bg: '#45300f', accent: '#fff0b0' } },
  { name: 'Violet Stair',  cols: 19, rows: 12, keys: 2, thorns: 6, motes: 6, sentinel: 2, floorMat: 'stone',
    pal: { floor: '#9a8fd0', floor2: '#8d81c4', wall: '#4c3f8a', wallTop: '#7463ba', wallDark: '#332a5f', bg: '#2a2350', accent: '#ffd76a' } },
  { name: 'Thorn Court',   cols: 19, rows: 12, keys: 2, thorns: 7, motes: 7, sentinel: 3, floorMat: 'sand',
    pal: { floor: '#e3b08d', floor2: '#d9a37e', wall: '#7e2f3a', wallTop: '#ad4c58', wallDark: '#571f28', bg: '#421a20', accent: '#ffd76a' } },
  { name: 'Gloam Reach',   cols: 21, rows: 13, keys: 2, thorns: 8, motes: 7, sentinel: 3, floorMat: 'moss',
    pal: { floor: '#5fa8b5', floor2: '#5399a6', wall: '#175263', wallTop: '#2f8296', wallDark: '#0f3844', bg: '#0e303c', accent: '#ffd76a' } },
  { name: 'Dawn Gate',     cols: 23, rows: 14, keys: 2, thorns: 8, motes: 8, sentinel: 4, floorMat: 'tiles',
    pal: { floor: '#eed9a0', floor2: '#e4cb8c', wall: '#9a7430', wallTop: '#c9a24f', wallDark: '#6b501f', bg: '#4d3a12', accent: '#ff9d5c' } },
];
// sentinel speed tier -> player steps per sentinel step (hunting / patrol)
export const SENTINEL_STEP = [0, 4, 3, 2, 2];
export const SCORE = { mote: 100, key: 200, door: 150, shrine: 400, relic: 750, clear: 800 };
export const CHAIN_WINDOW = 18;          // moves to keep a mote chain alive
export const TOOLS = { compass: 3, chalk: 6, shears: 2, flare: 2 };
export const fmt = (n) => Math.round(n).toLocaleString('en-US');
export const fmtTime = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
