// The six gardens of the campaign, and the biome palette each one wears.
// Tools arrive as the gardens deepen: compass first, then chalk, then the
// warden's garden adds shears and the flare that drives him off.
export const GARDENS = [
  {
    name: 'Dusk Hedge', w: 17, h: 11, keys: 1, thorns: 2, fireflies: 3,
    warden: false, huntRadius: 0, wardenEvery: 2, shrine: false, par: 1.3,
    tools: { compass: 3, chalk: 0, shears: 0, flare: 0 },
    palette: {
      bg: '#16241a', panel: '#1d2f21', frame: '#2e4a33',
      floorA: '#f8e0a6', floorB: '#f2cd82', paleA: '#8fa08a', paleB: '#7f927c',
      seenA: '#c2b184', seenB: '#b3a276',
      hedge: '#2f6b3c', hedgeDark: '#1c4526', hedgeLight: '#4c9455', berry: '#d94f6a',
      accent: '#f2c14e', banner: '#24382a',
    },
  },
  {
    name: 'Chalk Rows', w: 19, h: 13, keys: 1, thorns: 3, fireflies: 4,
    warden: false, huntRadius: 0, wardenEvery: 2, shrine: true, par: 1.3,
    tools: { compass: 3, chalk: 6, shears: 0, flare: 0 },
    palette: {
      bg: '#2a1a22', panel: '#38222e', frame: '#553243',
      floorA: '#f8dcb0', floorB: '#f0c48c', paleA: '#9d8f96', paleB: '#8d7f8a',
      seenA: '#c9ab90', seenB: '#b99c82',
      hedge: '#6b3a4a', hedgeDark: '#472331', hedgeLight: '#96566a', berry: '#f2c14e',
      accent: '#ffb3c2', banner: '#402632',
    },
  },
  {
    name: "Warden's Rows", w: 21, h: 14, keys: 1, thorns: 4, fireflies: 5,
    warden: true, huntRadius: 5, wardenEvery: 2, shrine: true, par: 1.32,
    tools: { compass: 3, chalk: 6, shears: 2, flare: 2 },
    palette: {
      bg: '#26190d', panel: '#33220f', frame: '#54401c',
      floorA: '#fae2a8', floorB: '#f4cc7e', paleA: '#93a08b', paleB: '#82947e',
      seenA: '#c9b489', seenB: '#baa67b',
      hedge: '#4a6b2a', hedgeDark: '#2e4718', hedgeLight: '#71963f', berry: '#e2543e',
      accent: '#ffb03a', banner: '#3d2c12',
    },
  },
  {
    name: 'Thorn Gallery', w: 23, h: 15, keys: 2, thorns: 6, fireflies: 5,
    warden: true, huntRadius: 6, wardenEvery: 2, shrine: true, par: 1.32,
    tools: { compass: 3, chalk: 6, shears: 2, flare: 2 },
    palette: {
      bg: '#0f2626', panel: '#163333', frame: '#245050',
      floorA: '#f6e0aa', floorB: '#eecb86', paleA: '#7f9a94', paleB: '#6f8c86',
      seenA: '#b8b18a', seenB: '#a8a17c',
      hedge: '#1f6b5a', hedgeDark: '#12453a', hedgeLight: '#35967d', berry: '#ff7a59',
      accent: '#5ee0c0', banner: '#1b3d3a',
    },
  },
  {
    name: 'Ember Deep', w: 25, h: 16, keys: 2, thorns: 7, fireflies: 6,
    warden: true, huntRadius: 6, wardenEvery: 2, shrine: true, par: 1.34,
    tools: { compass: 3, chalk: 6, shears: 2, flare: 2 },
    palette: {
      bg: '#1e1530', panel: '#291d42', frame: '#423064',
      floorA: '#f8deb0', floorB: '#f0c68c', paleA: '#8d87a3', paleB: '#7d7594',
      seenA: '#c2a98f', seenB: '#b29a81',
      hedge: '#4a3a7a', hedgeDark: '#2e2352', hedgeLight: '#6d57a8', berry: '#ffb03a',
      accent: '#c9a7ff', banner: '#31234e',
    },
  },
  {
    name: 'Dawn Gate', w: 27, h: 17, keys: 2, thorns: 8, fireflies: 6,
    warden: true, huntRadius: 5, wardenEvery: 1, shrine: true, par: 1.34,
    tools: { compass: 3, chalk: 6, shears: 2, flare: 2 },
    palette: {
      bg: '#2b1f0e', panel: '#3a2b13', frame: '#5f471d',
      floorA: '#fce6ae', floorB: '#f6d284', paleA: '#a39a80', paleB: '#948b72',
      seenA: '#d0ba8a', seenB: '#c0aa7c',
      hedge: '#5a7a2e', hedgeDark: '#3a521c', hedgeLight: '#84a844', berry: '#e2543e',
      accent: '#ffd75e', banner: '#463416',
    },
  },
];

export const TOTAL_FIREFLIES = GARDENS.reduce((sum, g) => sum + g.fireflies, 0);
export const CHAIN_WINDOW = 18; // moves to keep a firefly chain alive
export const CHAIN_MAX = 5;
