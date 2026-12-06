import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {normalize,filterBills} from '../public/model.js';
import {engagementUrl,engagementContext,engagementDescription} from '../public/engagement.js';
import {billDetails} from '../public/bill-detail.js';
import {summarize} from '../public/charts.js';
const read=async p=>JSON.parse(await readFile(new URL('../'+p,import.meta.url),'utf8'));
const audit=await read('data/siia-engagement-review.json'),plan=await read('data/material-impact-additions.json'),bills=normalize(await read('public/bills.json')),research=await read('public/research.json');

test('all 111 new bills have a separate evidence-bound SIIA engagement decision',()=>{
 assert.equal(audit.billCount,111);
 assert.deepEqual(Object.keys(audit.records).sort(),plan.additions.map(b=>b.id).sort());
 assert.deepEqual(audit.counts,{engaged:7,not_found:101,endorsed:3});
 assert.equal(audit.coverage.billSpecificWebQueries,111);
 assert.equal(audit.coverage.inHouseQuarterlyReports,7);
 assert.equal(audit.coverage.lobbyingReports,28);
 for(const [id,r] of Object.entries(audit.records)){
  const b=bills.find(b=>b.id===id);
  assert.equal(r.congress,119);assert.equal(r.title,b.title,id);assert.equal(b.engagement,r.engagement,id);
  assert.ok(r.search.query.includes(id));assert.ok(r.search.billNumberPattern);
  assert.equal(research.engagementReviewedAt[id],r.reviewedAt);
  if(r.finding==='not_found'){assert.equal(b.engagement,'');assert.equal(engagementUrl(b),null);assert.equal(r.sourceIds.length,0);continue;}
  assert.ok(r.sourceIds.length);assert.ok(r.locator);
  assert.equal(b.engagementNote,r.note);assert.equal(engagementContext(b),r.note);assert.equal(engagementDescription(b),r.note);
  const primary=audit.sources[r.sourceIds[0]];
  assert.equal(engagementUrl(b),primary.url,id);
  for(const s of r.sourceIds){assert.ok(audit.sources[s]);assert.match(audit.sources[s].sha256,/^[a-f0-9]{64}$/);assert.ok(['www.siia.net','lda.gov'].includes(new URL(audit.sources[s].url).hostname));}
  if(r.finding==='endorsed')assert.ok(r.sourceIds.some(s=>audit.sources[s].type!=='Federal lobbying disclosure'));
 }
 assert.deepEqual(plan.additions.filter(b=>bills.find(r=>r.id===b.id).engagement==='Endorsed.').map(b=>b.id).sort(),['H.R.4123','H.R.6290','H.R.8036']);
});

test('opposition and provision-specific support remain distinct from endorsement',()=>{
 const opposed=bills.find(b=>b.id==='H.R.6253');
 assert.equal(opposed.engagement,'Engaged, not endorsed.');assert.match(engagementContext(opposed),/opposed/);
 const html=billDetails(opposed,research,()=> '');assert.ok(html.includes(opposed.engagementNote));
 for(const id of ['H.R.3838','H.R.6291','S.836','H.R.8800','S.4784','H.R.1'])assert.equal(bills.find(b=>b.id===id).engagement,'Engaged, not endorsed.');
 const escaped=billDetails({...opposed,engagementNote:'<script>test</script>'},research,()=> '');
 assert.ok(escaped.includes('&lt;script&gt;test&lt;/script&gt;'));assert.ok(!escaped.includes('<script>test</script>'));
 assert.deepEqual(summarize(bills).engagement,{endorsed:28,engaged:26,unrecorded:417});
 assert.equal(filterBills(bills,{engagement:'recorded'}).length,54);
});

test('historical positions, embedded bills and passing citations do not acquire engagement labels',()=>{
 for(const id of ['H.R.1768','H.R.3921','S.1829','S.1071','H.R.9482','S.4946','H.R.10563','S.5544','S.5594','H.R.1328']){
  assert.equal(audit.records[id].finding,'not_found',id);
  assert.ok(audit.records[id].rejectedLeads.length,id);
  assert.equal(bills.find(b=>b.id===id).engagement,'',id);
 }
 assert.ok(audit.records['S.1829'].rejectedLeads.some(r=>r.sourceId==='stopCsamCitation'));
 assert.ok(audit.records['H.R.1768'].rejectedLeads.some(r=>r.sourceId==='takeItDown'));
});
