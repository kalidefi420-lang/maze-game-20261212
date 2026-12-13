// Six tools that change the route, not just the score: compass thread shows
// the way, chalk charts the map, shears cut a new corridor, flare stuns the
// hunt, dash crosses danger, lantern oil buys time. Keys 1-6 or click.
export const TOOLS = [
  { id: "compass", name: "COMPASS", key: "1", shape: "compass", color: "#ffb020", start: 3 },
  { id: "chalk", name: "CHALK", key: "2", shape: "chalk", color: "#f1f2f6", start: 3 },
  { id: "shears", name: "SHEARS", key: "3", shape: "shears", color: "#2ed573", start: 2 },
  { id: "flare", name: "FLARE", key: "4", shape: "flare", color: "#ff6b35", start: 5 },
  { id: "dash", name: "DASH", key: "5", shape: "dash", color: "#00c2ff", start: 3 },
  { id: "oil", name: "OIL", key: "6", shape: "oil", color: "#ffd166", start: 2 },
];
export const TOOL_COUNT = TOOLS.length;
export function toolById(id) { return TOOLS.find((t) => t.id === id) || null; }
export function freshToolBelt(mods) {
  const belt = {};
  for (const tool of TOOLS) belt[tool.id] = tool.start;
  if (mods) {
    belt.dash += mods.dashCharges || 0;
    belt.chalk += mods.chalkCharges || 0;
    belt.shears += mods.shearsCharges || 0;
    belt.compass += mods.compassCharges || 0;
  }
  return belt;
}
export function toolChargesLeft(state, toolId) { return state.tools[toolId] || 0; }
export function spendToolCharge(state, toolId) {
  if (!state.tools[toolId]) return false;
  state.tools[toolId] -= 1;
  return true;
}
export function refillToolsForGarden(state, mods) {
  const fresh = freshToolBelt(mods);
  for (const tool of TOOLS) {
    state.tools[tool.id] = Math.max(state.tools[tool.id] || 0, fresh[tool.id]);
  }
}
