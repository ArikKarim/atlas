import {baseline} from "./intake-baseline.mjs";
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {selectAdditions} from '../scripts/add-candidates.mjs';
import {normalize,filterBills} from '../public/model.js';
import {buildBills} from '../public/data.js';
const read=async p=>JSON.parse(await readFile(new URL('../'+p,import.meta.url),'utf8'));
const plan=await read('data/material-impact-additions.json'),review=await read('data/material-impact-review.json'),raw=await read('public/bills.json'),snapshot=await read('public/congress-data.json'),lifecycle=await read('public/lifecycle.json'),bills=buildBills(raw,snapshot,lifecycle);
const engagementReview=await read('data/siia-engagement-review.json');

test('exactly the 111 approved findings are published once with source-grounded summaries',()=>{
 const approved=Object.entries(review.records).filter(([,r])=>r.decision==='include').map(([id])=>id).sort();
 assert.equal(plan.additions.length,111);
 assert.equal(new Set(plan.additions.map(b=>b.id)).size,111);
 assert.deepEqual(plan.additions.map(b=>b.id).sort(),approved);
 assert.equal(selectAdditions(plan,[]).length,111);
 assert.deepEqual(selectAdditions(plan,raw),[]);
 assert.equal(baseline(normalize(raw)).length,480);
 assert.equal(baseline(bills).filter(b=>b.chamber==='House').length,294);
 assert.equal(baseline(bills).filter(b=>b.chamber==='Senate').length,186);
 for(const b of plan.additions){
  const row=bills.find(x=>x.id===b.id);
  assert.equal(raw.filter(x=>x.id.trim()===b.id).length,1,b.id);
  assert.equal(row.summary,b.summary);
  assert.equal(row.primary,b.primary);assert.equal(row.secondary,b.secondary);
  assert.equal(row.engagement,engagementReview.records[b.id].engagement);
  assert.ok(b.summary.split(/\s+/).length<=70&&b.summary.length>25,b.id);
  assert.ok(!/This bill|for other purposes|Referred to|Introduced on|…|<[^>]+>/.test(b.summary),b.id);
  assert.ok(b.sources.includes(review.records[b.id].source.textUrl));
  assert.equal(b.sourceTextSha256,review.records[b.id].source.sha256);
  assert.ok(b.sections.length);assert.ok(!b.summarySourceNote);
 }
 const subsequentlyAdded=baseline(bills).filter(b=>review.records[b.id]&&review.records[b.id].decision!=='include');
 assert.deepEqual(subsequentlyAdded.map(b=>b.id),['H.R.2657']);
});

test('all 111 have identity-matched official facts, complete histories and searchable sponsor aliases',()=>{
 for(const b of plan.additions){
  const official=snapshot.records[b.id],history=lifecycle.records[b.id];
  assert.equal(official.status,'verified');assert.equal(official.id,b.id);
  assert.equal(official.sourceTitle,b.title);assert.ok(official.sponsor&&official.introduced);
  assert.ok(Number.isInteger(official.cosponsorCount));
  const statusUrl=review.records[b.id].source.statusUrl;
  assert.ok(b.sources.includes(statusUrl),b.id);
  assert.ok(statusUrl.startsWith('https://www.govinfo.gov/bulkdata/BILLSTATUS/119/'),b.id);
  if(official.verificationUrl!==undefined)assert.equal(official.verificationUrl,statusUrl,b.id);
  assert.ok(history.actions.length,b.id);
  assert.equal(history.latestActionDate,history.actions.at(-1).date);
  assert.ok(official.sponsorNames.length,b.id);
  const name=official.sponsorNames.find(n=>!n.includes('['));
  assert.ok(name,b.id);
  assert.ok(filterBills(bills,{q:name.toUpperCase()}).some(x=>x.id===b.id),b.id);
 }
 assert.equal(snapshot.verifiedCount,bills.length);assert.equal(lifecycle.trackedCount,bills.length);
});
