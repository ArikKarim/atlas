import test from "node:test";
import assert from "node:assert/strict";
import {filterBills} from "../public/model.js";
import {matchingBills,routeState,sortedBills,trackerHash} from "../public/explore.js";
import {billUrl,pageUrl} from "../public/routes.js";
import {sourceLabel} from "../public/bill-detail.js";
import {statusRows} from "../scripts/intake/publication-status.mjs";

test("common bill citations rank the exact record before longer numbers or references",()=>{
  const rows=[{id:"S.60880",title:"A"},{id:"S.6088",title:"Z"},{id:"H.R.3209",title:"Companion to S.6088"}];
  for(const q of ["s6088","S. 6088","S 6088","S.6088"]){
    const hits=sortedBills(filterBills(rows,{q}),"title",q);
    assert.equal(hits[0].id,"S.6088");assert.equal(hits.length,3);
  }
  for(const q of ["H.R. 3209","HR 3209","h r 3209"])assert.equal(filterBills(rows,{q})[0].id,"H.R.3209");
});

test("source types follow their URL even when the list order changes",()=>{
  for(const [url,label] of [
    ["https://www.nist.gov/chips","Background · NIST"],
    ["https://www.govinfo.gov/content/pkg/BILLS-119s6088es/xml/BILLS-119s6088es.xml","Bill text · GovInfo"],
    ["https://www.govinfo.gov/bulkdata/BILLSTATUS/119/s/BILLSTATUS-119s6088.xml","Bill status · GovInfo"],
    ["https://www.congress.gov/bill/119th-congress/senate-bill/6088/summaries","CRS summary · Congress.gov"],
    ["https://www.congress.gov/crs-product/IF12462","CRS report · Congress.gov"],
    ["https://uscode.house.gov/us/usc/119-142/t12/s635/","U.S. Code"]
  ])assert.equal(sourceLabel(url),label);
});
test("introduction windows use calendar dates independently of latest activity",()=>{
  const rows=["2026-12-22","2026-12-21","2026-12-15","2026-12-14","2026-11-22","2026-11-21"].map((introduced,i)=>({id:"S."+i,introduced,lastActionDate:"2026-12-20"}));
  const now=new Date("2026-12-22T02:00:00Z");
  for(const [window,expected] of [["7",2],["30",4]]){
    const filters={introducedWithin:window};
    assert.equal(matchingBills(rows,routeState(trackerHash(filters)).filters,now).length,expected);
  }
  assert.equal(matchingBills(rows,{recent:"7"},now).length,6);
  assert.equal(routeState(trackerHash({introducedWithin:"-1"})).filters.introducedWithin,undefined);
});
test("bill and state record URLs preserve identities and shareable selections",()=>{
  assert.equal(routeState(billUrl("S.6088")).bill,"S.6088");
  assert.equal(routeState("/atlas/federal/?bill=S.6088&congress=118").bill,undefined);
  const profile={state:"virginia",topic:"artificial-intelligence",measure:"enacted"};
  assert.deepEqual(routeState(pageUrl("state",profile)),{view:"state",profile});
});
test("publication feedback reports only verified live IDs and identifies the stale bill",()=>{
  const list=[{key:"119-s-6088"},{key:"119-hr-3209"}];
  assert.match(statusRows(list,"publishing")[0],/Publishing/);
  const [live,missing]=statusRows(list,"success","",new Set(["S.6088"]));
  assert.ok(live.includes(billUrl("S.6088")));assert.match(missing,/unconfirmed/);
  const [held,stale]=statusRows(list,"failure","119-hr-3209");
  assert.match(held,/held/);assert.match(stale,/Review updated text.*house-bill\/3209\/text/);
});
