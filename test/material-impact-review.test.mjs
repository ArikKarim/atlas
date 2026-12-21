import {baseline} from "./intake-baseline.mjs";
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
import {materialReview, currentMaterialReview, screenReport, focusDefinitions, assessCandidate} from '../scripts/candidate-scope.mjs';
import {reviewHtml} from '../scripts/review-page.mjs';
import {normalize} from '../public/model.js';

const queue = JSON.parse(await readFile(new URL('../data/congress-candidates.json',import.meta.url),'utf8'));
// Preserve the original reviewed population after approved bills leave the queue.
const report = screenReport({...queue,candidates:Object.entries(materialReview.records).map(([id,r])=>({
 id,title:r.title,decision:r.decision,note:r.source.textUrl||r.source.statusUrl,reviewedAt:r.reviewedAt,
 latestAction:r.latestActionAtReview,summaryDate:r.summaryDateAtReview,evidence:[],subjects:[],relatedTo:[],
}))});
const published=JSON.parse(await readFile(new URL('../public/bills.json',import.meta.url),'utf8'));
test('all 239 source reviews remain auditable after explicit approval of 111 additions', () => {
 assert.equal(report.candidates.length,239);
 assert.deepEqual(Object.keys(materialReview.records).sort(),report.candidates.map(b=>b.id).sort());
 assert.deepEqual(materialReview.counts,{include:111,exclude:101,defer:27});
 let texts=0;
 for(const b of report.candidates){
  const r=materialReview.records[b.id];
  assert.equal(r.title,b.title,b.id);
  assert.equal(b.decision,r.decision,b.id);
  assert.ok(r.rationale.length>80,b.id);
  assert.equal(new URL(r.source.statusUrl).hostname,'www.govinfo.gov');
  assert.ok(b.note.includes(r.source.textUrl||r.source.statusUrl),b.id);
  assert.ok(currentMaterialReview(b),b.id);
  for(const area of r.focusAreas)assert.ok(focusDefinitions[area],area);
  for(const key of r.backgroundSources)assert.ok(materialReview.backgroundSources[key],key);
  if(r.source.textAvailable){texts++;assert.match(r.source.sha256,/^[a-f0-9]{64}$/);assert.equal(new URL(r.source.textUrl).hostname,'www.govinfo.gov');assert.ok(r.sections.length,b.id);}
  if(r.decision==='include'){assert.ok(r.focusAreas.length);assert.ok(r.sections.every(s=>s.excerpt.length>20));}
 }
 assert.equal(texts,238);
 assert.equal(materialReview.records['S.5835'].decision,'defer');
 const approved=Object.entries(materialReview.records).filter(([,r])=>r.decision==='include').map(([id])=>id);
 const ids=new Set(normalize(published).map(b=>b.id));
 assert.equal(baseline(normalize(published)).length,480);
 assert.equal(approved.filter(id=>ids.has(id)).length,111);
 const historicalIds=new Set(baseline(normalize(published)).map(b=>b.id));
 const unpublished=report.candidates.filter(b=>!historicalIds.has(b.id));
 assert.equal(unpublished.length,127);
 assert.ok(unpublished.every(b=>b.decision==='exclude'||b.decision==='defer'));
 assert.ok(queue.candidates.every(b=>!ids.has(b.id)&&b.decision!=='include'));
});

test('source reviews override heuristic misses and preserve distinct introductions',()=>{
 const r=screenReport(structuredClone(report));
 const byId=id=>r.candidates.find(b=>b.id===id);
 assert.equal(byId('H.R.9632').decision,'include'); // Acronym title, substantive clinical AI provision.
 assert.equal(byId('H.R.8048').decision,'exclude'); // Unrelated AI/AN acronym.
 assert.equal(byId('S.4179').decision,'exclude');
 assert.equal(byId('H.R.1').materialImpactReview.source.version,'Enrolled Bill');
 assert.match(byId('H.R.1').scopeReview.rationale,/not the AI-regulation moratorium/);
 for(const id of ['H.R.6266','S.3193'])assert.equal(byId(id).reviewGroup,'AI policy / impact evidence');
 assert.equal(byId('H.R.9585').decision,'exclude'); // Only adds quantum to an AI-covered program.
 assert.equal(byId('S.5254').decision,'include'); // Changes financing terms applying to AI category.
});

test('changed titles, actions or summary dates invalidate the version-bound source finding',()=>{
 const b=report.candidates.find(b=>b.id==='H.R.1');
 for(const change of [{title:'Changed title'},{summaryDate:'2099-01-01'},{latestAction:{date:'2099-01-01',text:'Amended'}}]){
  const updated={...b,...change};
  assert.equal(currentMaterialReview(updated),null);
  screenReport({candidates:[updated]});
  assert.equal(updated.materialImpactReview,null);
  assert.deepEqual(updated.scopeReview,assessCandidate(updated));
 }
});

test('older browser decisions cannot hide newly sourced findings; later user decisions survive',()=>{
 const source=report.candidates.find(b=>b.id==='H.R.193');
 for(const newer of [false,true]){
  const html=reviewHtml({...report,candidates:[source],candidateCount:1}),nodes=new Map();
  function node(id){if(!nodes.has(id))nodes.set(id,{value:id==='group'?'priority':'',innerHTML:'',textContent:'',addEventListener(){}});return nodes.get(id);}
  node('data').textContent=html.match(/<script type="application\/json" id="data">([\s\S]*?)<\/script>/)[1];
  runInNewContext(html.match(/<script>([\s\S]*?)<\/script>/)[1],{
   document:{getElementById:node},localStorage:{getItem:()=>JSON.stringify({[source.id]:{title:source.title,decision:'defer',note:'Local override',reviewedAt:newer?'2099-01-01T00:00:00Z':'2025-01-01T00:00:00Z'}})},
  });
  assert.match(node('count').textContent,newer?/1 defer/:/1 include/);
  assert.ok(node('cards').innerHTML.includes(source.materialImpactReview.source.textUrl));
 }
});
