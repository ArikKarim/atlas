import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { renderTracker } from "../public/tracker-view.js";
import { buildBills } from "../public/data.js";
import { companionStats } from "../public/companions.js";
import { matchingBills, trackerHash, routeState, sortedBills } from "../public/explore.js";

const read = async (file) => JSON.parse(await readFile(new URL("../public/" + file, import.meta.url), "utf8"));
const bills = buildBills(await read("bills.json"), await read("congress-data.json"), await read("lifecycle.json"));
const families = companionStats(bills).families;

// Minimal view host: replaces child controls on each full render, as the DOM does.
function trackerHost() {
  let nodes = new Map();
  const presets = ["all", "engaged", "recent", "introduced"].map((type) => ({
    dataset: { preset: type },
    setAttribute(key, value) { this[key] = value; },
  }));
  return {
    set innerHTML(html) { this.html = html; nodes = new Map(); },
    querySelector(selector) {
      if (selector === ".return-chart" && !this.querySelector("#chart-return").innerHTML) return null;
      if (!nodes.has(selector)) nodes.set(selector, { innerHTML: "" });
      return nodes.get(selector);
    },
    querySelectorAll() { return presets; },
    presets,
  };
}

test("Clear filters rebuilds chart selections, removes hidden constraints and restores all bills", (t) => {
  const previous = globalThis.history;
  let hash;
  globalThis.history = { replaceState: (_, __, value) => { hash = value; } };
  t.after(() => { if (previous === undefined) delete globalThis.history; else globalThis.history = previous; });
  const sponsor = bills.find(b => b.id === "S.1699").sponsor;
  const selections = [
    { sponsor, chamber: "Senate" },
    { topic: bills[0].primary, primaryOnly: "1", chamber: "House" },
    { month: "2025-05" },
    { party: "R", band: "50+" },
    { pair: JSON.stringify([bills[0].primary, bills[0].secondary]) },
    { view: "families", gap: "Same day", companion: "yes" },
    { q: "zznonexistent", status: "Enacted", recent: "7", engagement: "endorsed" },
  ];
  for (const selection of selections) {
    const main = trackerHost();
    let state, page, returned;
    renderTracker({ main, bills, families, filters: { ...selection, sort: "title", size: "50", returnChart: "house-sponsors", returnChamber: "House" }, page: 3, badge: () => "", onState: (value, number) => { state = { ...value }; page = number; }, onChart: (...args) => { returned = args; } });
    main.querySelector(".return-chart").onclick();
    assert.deepEqual(returned, ["House", "house-sponsors"]);
    main.querySelector("#reset").onclick();
    assert.deepEqual(state, { sort: "title", size: "50", view: selection.view });
    assert.equal(page, 1);
    assert.equal(hash, trackerHash(state));
    assert.equal(main.querySelector("#active-selection").innerHTML, "");
    assert.equal(main.querySelector("#chart-return").innerHTML, "");
    assert.match(main.querySelector("#results").innerHTML, new RegExp(`<strong>${selection.view === "families" ? families.length : bills.length}</strong>`));
    assert.match(main.querySelector("#results").innerHTML, /id="reset" disabled/);
    // Controls on the rebuilt tracker remain connected after clearing.
    main.querySelector("#search").oninput({ target: { value: "Todd Young" } });
    assert.equal(state.q, "Todd Young");
    assert.equal(page, 1);
    assert.ok(matchingBills(bills, state).some(b => b.id === "S.1699"));
  }
});

test("quick views rebuild the tracker after a Trends selection", (t) => {
  const previous = globalThis.history;
  globalThis.history = { replaceState() {} };
  t.after(() => { if (previous === undefined) delete globalThis.history; else globalThis.history = previous; });
  for (const [index, expected] of [[0, { size: "50" }], [1, { size: "50", engagement: "recorded" }], [2, { size: "50", recent: "30", sort: "activity" }], [3, { size: "50", introducedWithin: "30", sort: "newest" }]]) {
    const main = trackerHost();
    let state, page;
    renderTracker({ main, bills, families, filters: { sponsor: "Young (R-IN)", chamber: "Senate", returnChart: "senate-sponsors", size: "50" }, badge: () => "", onState: (value, number) => { state = { ...value }; page = number; }, onChart() {} });
    assert.ok(main.presets.every(button => button["aria-pressed"] === "false"));
    main.presets[index].onclick();
    main.presets.forEach((button, i) => assert.equal(button["aria-pressed"], String(i === index)));
    assert.deepEqual(state, expected);
    assert.equal(page, 1);
    assert.equal(main.querySelector("#chart-return").innerHTML, "");
    assert.equal(main.querySelector("#active-selection").innerHTML, "");
    assert.equal(typeof main.querySelector("#search").oninput, "function");
  }
});

test("each bill header toggles the full filtered list and syncs the menu and link", t => {
  const previous = globalThis.history;
  let url, page;
  globalThis.history = { replaceState: (_, __, value) => { url = value; } };
  t.after(() => { if (previous === undefined) delete globalThis.history; else globalThis.history = previous; });
  const main = trackerHost();
  const filters = { chamber: "House", size: "50", sort: "activity" };
  renderTracker({ main, bills, families, filters, page: 2, badge: () => "",
    onState: (_, number) => { page = number; } });
  const results = main.querySelector("#results");
  const wrap = main.querySelector(".table-wrap");
  wrap.scrollLeft = 185;
  for (const key of ["bill-number", "title", "focus", "sponsor", "stage", "engagement"]) {
    const button = main.querySelector("#sort-" + key);
    let focused = false;
    button.focus = () => { focused = true; };
    for (const suffix of ["", "-desc"]) {
      button.onclick();
      const sort = key + suffix;
      assert.equal(page, 1);
      assert.equal(main.querySelector("#sort").value, sort);
      assert.equal(wrap.scrollLeft, 185);
      assert.ok(focused);
      assert.equal(results.innerHTML.match(/aria-sort=/g).length, 1);
      assert.ok(results.innerHTML.includes('aria-sort="' + (suffix ? "descending" : "ascending") + '"'));
      const restored = routeState(url).filters;
      assert.equal(restored.sort || "bill-number", sort);
      assert.equal(restored.chamber, "House");
      assert.equal(restored.size, "50");
      const first = sortedBills(matchingBills(bills, filters), sort)[0];
      assert.equal(results.innerHTML.match(/data-bill="([^"]+)"/)[1], first.id);
    }
  }
});

test("bill columns use natural numbers, text order and the displayed engagement fallback", () => {
  const rows = [
    { id: "S.10", title: "alpha", primary: "B", sponsor: "Zed", stage: "Enacted", engagement: "" },
    { id: "S.2", title: "Beta", primary: "A", sponsor: "Ann", stage: "Introduced", engagement: "Endorsed" },
  ];
  for (const [key, first] of Object.entries({ "bill-number": 1, title: 0, focus: 1, sponsor: 1, stage: 0, engagement: 1 })) {
    assert.equal(sortedBills(rows, key)[0], rows[first]);
    assert.equal(sortedBills(rows, key + "-desc")[0], rows[1 - first]);
  }
});
