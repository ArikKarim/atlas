import test from "node:test";
import assert from "node:assert/strict";
import { states } from "../public/state-counts.js";
import { stateChartColors, stateMapScales, stateMapBand, stateMapLabel } from "../public/state-colors.js";
import { chartSvg } from "../public/chart-export.js";

test("Map scales have stable thresholds, a neutral zero, and ordered contrast in both themes", () => {
  const rgb = hex => hex.match(/[0-9a-f]{2}/gi).map(channel => Number.parseInt(channel, 16) / 255);
  const lightness = hex => rgb(hex).map(c => c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4)
    .reduce((sum, c, i) => sum + c * [.2126, .7152, .0722][i], 0);
  assert.deepEqual(stateMapScales.introduced[0], stateMapScales.enacted[0]);
  for (const [metric, key] of ["introduced", "enacted"].entries()) {
    const scale = stateMapScales[key];
    assert.equal(stateMapBand(scale, 0), 0);
    assert.equal(stateMapLabel(scale, 0), "0");
    for (let i = 1; i < scale.length; i++) {
      assert.equal(stateMapBand(scale, scale[i].min), i);
      assert.equal(stateMapBand(scale, scale[i].min - 1), i - 1);
      assert.ok(lightness(scale[i].light) < lightness(scale[i-1].light));
      assert.ok(lightness(scale[i].dark) > lightness(scale[i-1].dark));
    }
    for (const [, ...counts] of states) for (const pair of counts) {
      const band = stateMapBand(scale, pair[metric]);
      assert.ok(band >= 0 && band < scale.length);
    }
  }
  assert.equal(stateMapLabel(stateMapScales.introduced, 1), "1–4");
  assert.equal(stateMapLabel(stateMapScales.introduced, 6), "100+");
  assert.equal(stateMapLabel(stateMapScales.enacted, 4), "10+");
});

test("The one activity color and two party colors are preserved in both export themes", () => {
  assert.deepEqual(Object.keys(stateChartColors), ["activity", "democratic", "republican"]);
  const rows = Object.entries(stateChartColors).map(([label, {light}]) => ({ label, values: [1], color: light }));
  const spec = { title: "State trends", scope: "All states", series: [{ label: "Bills", color: stateChartColors.activity.light }], rows };
  assert.equal(new Set(rows.map(row => row.color)).size, rows.length);
  for (const theme of ["light", "dark"]) {
    const svg = chartSvg(spec, theme);
    for (const color of Object.values(stateChartColors)) assert.ok(svg.includes('fill="' + color[theme] + '"'));
  }
});

test("State Tracker and Trends apply the palette to actual map, legend and bar markup", async t => {
  const { renderState } = await import("../public/state-view.js");
  const originalLocation = globalThis.location;
  const originalHistory = globalThis.history;
  globalThis.location = {pathname: "/atlas/states/", search: ""};
  globalThis.history = {replaceState() {}, pushState() {}};
  t.after(() => {
    if (originalLocation === undefined) delete globalThis.location; else globalThis.location = originalLocation;
    if (originalHistory === undefined) delete globalThis.history; else globalThis.history = originalHistory;
  });
  function host(trends) {
    const nodes = new Map();
    const paths = states.map((_, i) => {
      const title = {};
      return {dataset: {index: String(i)}, style: {}, setAttribute(key, value) {this[key] = value;}, querySelector: () => title};
    });
    return {
      paths,
      set innerHTML(html) { this.html = html; },
      querySelector(selector) {
        if (trends && selector === "#state-place") return null;
        if (!nodes.has(selector)) nodes.set(selector, {
          value: "0", innerHTML: "", querySelector: () => ({}), classList: {add() {}},
          querySelectorAll: () => [], replaceChildren() {},
        });
        return nodes.get(selector);
      },
      querySelectorAll(selector) { return selector === ".state-map > path" && !trends ? paths : []; },
    };
  }
  const tracker = host(false);
  renderState(tracker, false, {profile: {}});
  const measure = tracker.querySelector("#state-measure");
  const topic = tracker.querySelector("#state-topic");
  for (const [metric, key] of ["introduced", "enacted"].entries()) {
    const scale = stateMapScales[key];
    measure.value = String(metric);
    for (let column = 1; column <= 6; column++) {
      topic.value = String(column - 1);
      measure.onchange();
      for (const [i, path] of tracker.paths.entries()) {
        const expected = stateMapBand(scale, states[i][column][metric]);
        assert.equal(path.dataset.band, expected);
        assert.equal(path.style.cssText, `--band-light:${scale[expected].light};--band-dark:${scale[expected].dark}`);
        assert.match(path["aria-label"], new RegExp(metric ? "enacted laws$" : "introduced bills$"));
        assert.ok(tracker.querySelector(".state-legend").innerHTML.includes(path.style.cssText));
      }
    }
  }
  const trends = host(true);
  renderState(trends, true);
  const barColors = markup => [...markup.matchAll(/data-color="([^"]+)"/g)].map(match => match[1]);
  const assertActivity = markup => {
    const colors = barColors(markup);
    assert.ok(colors.length > 0);
    assert.deepEqual([...new Set(colors)], ["activity"]);
  };
  for (const id of ["state-enactment", "state-ai-share", "state-topics", "state-topic-reach", "state-topic-rates"]) {
    const panel = trends.html.split(`id="${id}"`)[1].split("</section>")[0];
    assertActivity(panel);
  }
  const trifectas = trends.html.split('id="state-trifectas"')[1].split("</section>")[0];
  assert.deepEqual(barColors(trifectas).sort(), ["democratic", "republican"]);
  for (const metric of [0, 1, 2]) {
    const control = trends.querySelector("#subcategory-measure");
    control.value = String(metric);
    control.onchange();
    assertActivity(trends.querySelector(".subcategory-plot").innerHTML);
  }
  for (const metric of [0, 1]) {
    const control = trends.querySelector("#state-measure");
    control.value = String(metric);
    control.onchange();
    assertActivity(trends.querySelector(".state-ranking").innerHTML);
  }
});
