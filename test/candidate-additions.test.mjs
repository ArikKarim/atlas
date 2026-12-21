import {baseline} from "./intake-baseline.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { selectAdditions, verifiedRows } from "../scripts/add-candidates.mjs";
import { normalize } from "../public/model.js";
import { billDetails } from "../public/bill-detail.js";
const read = async file => JSON.parse(await readFile(new URL("../" + file, import.meta.url), "utf8"));
const plan = await read("data/candidate-additions.json");

test("158 approved entries have concise source-grounded summaries and complete category decisions", () => {
  assert.equal(plan.additions.length,158);
  assert.equal(new Set(plan.additions.map(b=>b.id)).size,158);
  assert.equal(selectAdditions(plan,[]).length,158);
  for (const b of plan.additions) {
    assert.ok(b.summary.length>25 && b.summary.split(/\s+/).length<=70,b.id);
    assert.ok(!/This bill|for other purposes|Referred to|Introduced on|…|<[^>]+>/.test(b.summary),b.id);
    assert.equal(b.engagement,"");
    assert.ok(b.sources[0].startsWith("https://www.congress.gov/bill/119th-congress/"));
  }
  assert.deepEqual(plan.additions.filter(b=>b.summarySourceNote).map(b=>b.id).sort(),["H.R.10768","H.R.11046","H.R.11216","S.5856"]);
});

test("identity-based import is idempotent and retains separate introductions with matching titles", () => {
  const entry=plan.additions[0],other={...entry,id:"S.9999"};
  assert.deepEqual(selectAdditions({...plan,additions:[entry,other]},[{id:entry.id,title:"An alternate title"}]),[other]);
  assert.equal(selectAdditions({...plan,additions:[entry,other]},[]).length,2);
  assert.equal(selectAdditions(plan,plan.additions).length,0);
  assert.throws(()=>selectAdditions({...plan,additions:[entry,{...entry,title:"Renamed"}]},[]),/Duplicate approved bill identity/);
});

test("unverified or mismatched official facts cannot become tracker rows", () => {
  const b=plan.additions[0];
  assert.throws(()=>verifiedRows([b],{records:{}}),/incomplete/);
  const r={id:b.id,status:"verified",sourceTitle:b.title,officialTitle:b.title,sponsor:"Example (D-CA)",introduced:"2026-01-01",cosponsors:"",cosponsorCount:0,action:"Referred to committee."};
  const [row]=verifiedRows([b],{records:{[b.id]:r}});
  assert.equal(row.summary,b.summary);assert.equal(row.engagement,"");assert.equal(row.cosponsorCount,"0");
  assert.throws(()=>verifiedRows([b],{records:{[b.id]:{...r,sourceTitle:"Different bill"}}}),/incomplete/);
});

test("published expansion is all-or-nothing and preserves each separately introduced bill", async () => {
  const bills=normalize(await read("public/bills.json")),ids=new Set(bills.map(b=>b.id)),imported=plan.additions.filter(b=>ids.has(b.id));
  assert.ok(imported.length===0||imported.length===158);
  if(!imported.length)return;
  assert.equal(baseline(bills).length,480);
  const snapshot=await read("public/congress-data.json"),lifecycle=await read("public/lifecycle.json");
  for(const b of imported){const row=bills.find(v=>v.id===b.id);assert.equal(row.summary,b.summary);assert.equal(row.primary,b.primary);assert.equal(row.engagement,b.id==="H.R.10025"?"Engaged, not endorsed.":"");assert.equal(snapshot.records[b.id].status,"verified");assert.ok(lifecycle.records[b.id].actions.length);}
  assert.ok(ids.has("H.R.8479")&&ids.has("H.R.8893"),'same title, separate House introductions');
});

test("title-only source limitations appear separately from the policy summary", () => {
  const b=plan.additions.find(b=>b.summarySourceNote);
  const html=billDetails({...b,chamber:"House",cosponsorCount:"0"},{events:[],definitions:{}},()=>"");
  assert.ok(html.includes(b.summarySourceNote));
  assert.ok(!b.summary.includes("unavailable"));
});
