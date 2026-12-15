import test from "node:test";
import assert from "node:assert/strict";
import { proposals, proposalStages } from "../public/proposals.js";
import { matchingBills, routeState, trackerHash } from "../public/explore.js";

test("proposal names, aliases and sponsors are searchable", () => {
  for (const q of ["CLAIM Act", "Real-Time Regulatory Study Act", "Bill Foster", "SAFE AI", "Frontier Model Visibility", "PATIENT AI", "Great American AI Act", "Andy Kim"])
    assert.ok(matchingBills(proposals, { q }).length, q);
});

test("proposal views preserve status and search in shared links", () => {
  for (const status of proposalStages) {
    const filters = { view: "proposals", status, q: "AI" };
    assert.deepEqual(routeState(trackerHash(filters)).filters, filters);
    assert.deepEqual(matchingBills(proposals, { status }), proposals.filter(p => p.stage === status));
  }
});

test("draft sponsor labels match bill formatting and preserve full-name searches", () => {
  for (const proposal of proposals) {
    const labels = proposal.sponsor.split("; ");
    assert.equal(labels.length, proposal.congressData.sponsorNames.length);
    proposal.congressData.sponsorNames.forEach((name, index) => {
      assert.match(labels[index], /^.+ \([DRI]-[A-Z]{2}\)$/);
      assert.ok(matchingBills(proposals, { q: name }).includes(proposal));
      assert.ok(matchingBills(proposals, { q: labels[index] }).includes(proposal));
    });
  }
});

test("published drafts come first, newest release first within each group",async()=>{
  const {draftOrder}=await import("../public/proposals.js");
  const ordered=[...proposals].reverse().sort(draftOrder);
  const dates=ordered.filter(p=>p.textUrl).map(p=>p.released);
  assert.deepEqual(dates,[...dates].sort().reverse());
  assert.ok(ordered.slice(dates.length).every(p=>!p.textUrl));
});
