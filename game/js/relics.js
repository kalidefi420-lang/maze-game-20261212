// Fifteen named relics, each a real modifier that persists across gardens.
// One or two hide in every garden's dead ends; the ladder screen shows the
// full collection as fifteen bold shapes.
export const RELICS = [
  { id: "ember-heart", name: "Ember Heart", shape: "heart", color: "#ff4757", mod: { hearts: 1 }, blurb: "+1 heart" },
  { id: "gilded-compass", name: "Gilded Compass", shape: "star", color: "#ffb020", mod: { scorePct: 10 }, blurb: "+10% score" },
  { id: "deep-oil-flask", name: "Deep Oil Flask", shape: "flask", color: "#ff8a3d", mod: { oilBonus: 60 }, blurb: "+60s oil" },
  { id: "swift-slippers", name: "Swift Slippers", shape: "boot", color: "#2ed573", mod: { dashCharges: 2 }, blurb: "+2 dash" },
  { id: "chain-ribbon", name: "Chain Ribbon", shape: "ribbon", color: "#ff2e88", mod: { chainWindow: 8 }, blurb: "chain lasts longer" },
  { id: "cartographer-lens", name: "Cartographer Lens", shape: "lens", color: "#00a8cc", mod: { mapRadius: 1 }, blurb: "map reveals wider" },
  { id: "flare-powder", name: "Flare Powder", shape: "burst", color: "#ffa502", mod: { flareRadius: 1 }, blurb: "flare stuns wider" },
  { id: "chalk-satchel", name: "Chalk Satchel", shape: "chalk", color: "#f1f2f6", mod: { chalkCharges: 3 }, blurb: "+3 chalk" },
  { id: "thorn-shears", name: "Thorn Shears", shape: "shears", color: "#7bed9f", mod: { shearsCharges: 2 }, blurb: "+2 shears" },
  { id: "moon-pearl", name: "Moon Pearl", shape: "pearl", color: "#dfe6ff", mod: { scorePct: 15 }, blurb: "+15% score" },
  { id: "sentinel-bell", name: "Sentinel Bell", shape: "bell", color: "#eccc68", mod: { stunTurns: 2 }, blurb: "stuns last longer" },
  { id: "dawn-seed", name: "Dawn Seed", shape: "seed", color: "#a3e635", mod: { oilBonus: 45 }, blurb: "+45s oil" },
  { id: "wisp-lantern", name: "Wisp Lantern", shape: "lantern", color: "#c56cf0", mod: { mapRadius: 1 }, blurb: "map reveals wider" },
  { id: "golden-thread", name: "Golden Thread", shape: "thread", color: "#ffd166", mod: { compassCharges: 3 }, blurb: "+3 compass" },
  { id: "vesper-crown", name: "Vesper Crown", shape: "crown", color: "#ff6b81", mod: { scorePct: 25, hearts: 1 }, blurb: "+25% score, +1 heart" },
];
export const RELIC_COUNT = RELICS.length;
export function relicById(id) { return RELICS.find((r) => r.id === id) || null; }

export function aggregateRelicMods(collectedIds) {
  const mods = {
    hearts: 0, scorePct: 0, oilBonus: 0, dashCharges: 0, chainWindow: 0,
    mapRadius: 0, flareRadius: 0, chalkCharges: 0, shearsCharges: 0,
    stunTurns: 0, compassCharges: 0,
  };
  for (const id of collectedIds) {
    const relic = relicById(id);
    if (!relic) continue;
    for (const key of Object.keys(relic.mod)) mods[key] += relic.mod[key];
  }
  return mods;
}
export function relicForGarden(gardenIndex, slot) {
  return RELICS[(gardenIndex + slot * 5) % RELICS.length];
}
