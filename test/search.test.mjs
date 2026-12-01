import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { buildBills } from "../public/data.js";
import { filterBills } from "../public/model.js";
import { matchingBills, routeState, trackerHash } from "../public/explore.js";
import { officialRecord } from "../scripts/sync-congress.mjs";

const read = async (name) => JSON.parse(await readFile(new URL("../public/" + name, import.meta.url), "utf8"));
const bills = buildBills(await read("bills.json"), await read("congress-data.json"), await read("lifecycle.json"));

test("real lead sponsors match first, last, full, partial and formatted names", () => {
  for (const [id, queries] of [
    ["S.1699", ["Todd", "Young", "Todd Young", "tOdD yOu", "Sen. Todd Young", "Senator Young", "Young, Todd", "Sen. Young, Todd [R-IN]", "  Todd   Young  "]],
    ["H.R.1000", ["Mark Green", "Mark E. Green", "Rep. Mark Green", "GREEN (R-TN)"]],
    ["H.R.7985", ["Kevin", "Mullin", "Kevin Mullin", "Representative Kevin Mullin"]],
  ]) {
    for (const q of queries) {
      const bill = bills.find(b => b.id === id);
      assert.equal(filterBills([bill], { q }).length, 1, `${id}: ${q}`);
      assert.ok(matchingBills(bills, { q }).some(b => b.id === id), q);
    }
  }
  for (const bill of bills) {
    assert.ok(bill.congressData.sponsorNames.length, bill.id);
    for (const q of bill.congressData.sponsorNames)
      assert.equal(filterBills([bill], { q }).length, 1, `${bill.id}: ${q}`);
  }
});

test("sponsor search preserves combined filters and shareable tracker queries", () => {
  const bill = bills.find(b => b.id === "S.1699");
  const filters = { q: "Sen. Todd Young", chamber: bill.chamber, topic: bill.primary, status: bill.stage, sponsor: bill.sponsor, party: "R", engagement: bill.engagement ? "recorded" : "unrecorded" };
  const state = routeState(trackerHash(filters));
  assert.deepEqual(state.filters, filters);
  assert.ok(matchingBills(bills, state.filters).some(b => b.id === bill.id));
  assert.equal(matchingBills([bill], { ...filters, chamber: "House" }).length, 0);
  assert.equal(matchingBills([bill], { ...filters, topic: "Nonexistent topic" }).length, 0);
  assert.equal(matchingBills([bill], { ...filters, sponsor: "Young (D-IN)" }).length, 0);
});

test("existing searchable fields and legacy records still work", () => {
  const fields = ["id", "title", "originalTitle", "sponsor", "summary", "primary", "secondary", "cosponsors"];
  for (const field of fields) {
    const row = { [field]: "Unique searchable phrase" };
    assert.equal(filterBills([row], { q: "SEARCHABLE" }).length, 1, field);
  }
  assert.equal(filterBills(bills, { q: "zznonexistent" }).length, 0);
  assert.equal(filterBills(bills, { q: "Sen. zznonexistent" }).length, 0);
  assert.equal(filterBills(bills, { q: "" }).length, bills.length);
  assert.equal(filterBills([{ sponsor: "O’Neill (D-NY)" }], { q: "Rep. O'Neill" }).length, 1);
  assert.equal(filterBills([{ sponsor: "Hernández (D-PR)" }], { q: "hernandez" }).length, 1);
});

test("future Congress syncs preserve full names without changing display names", () => {
  const row = { id: "S.1699", title: "Example" };
  const record = officialRecord(row, { title: "Example", introducedDate: "2025-05-08", sponsors: [{ firstName: "Todd", middleName: "C.", lastName: "Young", fullName: "Sen. Young, Todd [R-IN]", party: "R", state: "IN" }], cosponsors: { count: 0 } }, [], [], "2026-12-01");
  assert.equal(record.sponsor, "Young (R-IN)");
  assert.deepEqual(record.sponsorNames, ["Sen. Young, Todd [R-IN]", "Todd Young", "Todd C. Young"]);
  for (const q of ["Todd Young", "Senator Todd Young", "Young, Todd"])
    assert.equal(filterBills([{ sponsor: record.sponsor, congressData: record }], { q }).length, 1);
});
