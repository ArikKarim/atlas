// All nonpartisan State Trends bars share one color; only trifectas use party colors.
export const stateChartColors = {
  // Match the neutral slate used by Federal Trends, leaving saturated blue for Democrats.
  activity: { light: "#64748b", dark: "#9baabd" },
  democratic: { light: "#2563b8", dark: "#86baff" },
  republican: { light: "#b34145", dark: "#f08a8c" },
};

const zero = { light: "#eeeae1", dark: "#282c31" };
const bands = (thresholds, light, dark) => thresholds.map((min, i) => ({
  min, ...(i === 0 ? zero : { light: light[i - 1], dark: dark[i - 1] }),
}));

// Fixed bins within each measure preserve comparisons when the topic changes.
// Both ramps reserve neutral gray for zero and increase in contrast with activity.
export const stateMapScales = {
  introduced: bands([0, 1, 5, 10, 25, 50, 100],
    ["#d9e7f5", "#b5cce5", "#8cafd3", "#658db9", "#416b9b", "#294d77"],
    ["#34465c", "#435f7c", "#527da5", "#719dc7", "#91bce9", "#c0dcf7"]),
  enacted: bands([0, 1, 3, 6, 10],
    ["#cce8de", "#8dcaba", "#4ba58f", "#19745f"],
    ["#35574d", "#438475", "#65cbb0", "#a8e4d2"]),
};

export function stateMapBand(scale, value) {
  return scale.findLastIndex(({min}) => value >= min);
}

export function stateMapLabel(scale, i) {
  const min = scale[i].min, next = scale[i + 1]?.min;
  return next === undefined ? min + "+" : next === min + 1 ? String(min) : min + "–" + (next - 1);
}
