import test from "node:test";
import assert from "node:assert/strict";
import {filterBills} from "../public/model.js";
import {decorateBills, matchingBills, routeState, sortedBills, trackerHash} from "../public/explore.js";
import {proposals} from "../public/proposals.js";
import {reviewProposals} from "../scripts/proposal-review.mjs";
import {topicSummary} from "../public/state-view.js";
import {policyRates, dashboardTopics} from "../public/state-policy-data.js";

test("an explicit party and state disambiguate surnames", () => {
  const rows = [{sponsor:"Kim (R-CA)"}, {sponsor:"Kim (D-NJ)"}];
  assert.deepEqual(filterBills(rows,{q:"Kim (D-NJ)"}),[rows[1]]);
  assert.equal(filterBills(rows,{q:"Kim"}).length,2);
  assert.equal(filterBills(proposals,{q:"Andy Kim (D-NJ)"}).length,1);
});
test("action date and text use the same newer history", () => {
  const [bill] = decorateBills([{id:"S.1",action:"Older",introduced:"2025-01-01",congressData:{latestActionDate:"2025-01-02"}}],
    {records:{"S.1":{latestActionDate:"2025-02-01",actions:[{date:"2025-02-01",text:"Passed Senate"}]}}});
  assert.equal(bill.action,"Passed Senate (2025-02-01)");
  assert.equal(bill.lastActionDate,"2025-02-01");
});
test("permalinks round-trip and discard incompatible chart filters", () => {
  for(const p of proposals) {
    const link=trackerHash({view:"proposals",proposal:p.id});
    const {filters}=routeState(link+"&sort=newest&month=2025-01");
    assert.deepEqual(filters,{proposal:p.id,view:"proposals"});
    assert.deepEqual(sortedBills(matchingBills(proposals,filters),filters.sort),[p]);
    assert.ok(p.textUrl || p.announcement);
  }
});
test("numbered title matches enter review without changing the tracker",()=>{
  const rows=reviewProposals([{id:"H.R.1",title:"SAFE AI Act of 2026"},{id:"S.2",title:"Other Act"}]);
  assert.deepEqual(rows.map(x=>x.id),["H.R.1"]);
});
test("state charts reconcile to the map and exclude formula errors",()=>{
  for(const [name,bills,laws] of [["Artificial Intelligence",696,73],["Chatbots",212,27]]) {
    assert.deepEqual(topicSummary.find(r=>r[0]===name).slice(1,4),[bills,laws,laws/bills]);
  }
  assert.ok(!JSON.stringify(policyRates).includes("#REF!"));
  assert.equal(dashboardTopics.find(r=>r[1]==="Provenance")[3],4);
});
