import {reviewProposals} from './proposal-review.mjs';
import {readFile,writeFile,mkdir,rename} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {normalize} from '../public/model.js';
import {congressClient,billIdentity} from './sync-congress.mjs';
import {reviewHtml} from './review-page.mjs';
import {assessCandidate,screenReport,reviewGroups,categoryRules} from './candidate-scope.mjs';
const project=new URL('../',import.meta.url);
export const scopeRules=categoryRules;
export function plain(value){return String(value||'').replace(/<[^>]*>/g,' ').replace(/&(?:amp|lt|gt|quot|apos|nbsp);/g,v=>({'&amp;':'&','&lt;':'<','&gt;':'>','&quot;':'"','&apos;':"'",'&nbsp;':' '}[v])).replace(/\s+/g,' ').trim();}
export function idFor(bill){const type=String(bill?.type).toLowerCase();return Number(bill?.congress)===119&&['hr','s'].includes(type)&&/^[1-9]\d*$/.test(String(bill.number))?(type==='hr'?'H.R.':'S.')+bill.number:null;}
export function matches(text,field){return scopeRules.flatMap(([area,re])=>{const value=plain(text),match=re.exec(value);if(match&&/^chips?$/i.test(match[0])&&!/\b(?:semiconductor|microelectronic|integrated circuit|computing|chipmaking|chip manufacturing)\b/i.test(value)&&/\b(?:medicaid|medicare|children.?s health insurance|CHIP IN|health care|healthcare|health insurance|medical|dental|maternal)\b/i.test(value))return [];return match?[{area,field,term:match[0],excerpt:plain(text).slice(Math.max(0,match.index-90),match.index+180)}]:[];});}
export function findCandidates(list,summaries,relations,tracked,decisions={}){
 const known=new Set(normalize(tracked).map(b=>b.id)),byId=new Map();
 for(const bill of list){const id=idFor(bill);if(id&&!known.has(id))byId.set(id,{id,title:plain(bill.title),chamber:String(bill.type).toLowerCase()==='hr'?'House':'Senate',evidence:matches(bill.title,'title'),relatedTo:[],summary:'',summaryDate:null});}
 // Keep every available summary version as match evidence, but display the latest one.
 for(const summary of summaries){const row=byId.get(idFor(summary.bill));if(!row)continue;row.evidence.push(...matches(summary.text,'summary').map(e=>({...e,versionDate:summary.updateDate||summary.actionDate||''})));const date=summary.updateDate||summary.actionDate||'';if(!row.summary||date>=(row.summaryDate||'')){row.summary=plain(summary.text);row.summaryDate=date;}}
 for(const relation of relations){const row=byId.get(idFor(relation.bill));if(row)row.relatedTo.push({id:relation.sourceId,relationship:relation.relationship||'Related bill'});}
 return [...byId.values()].filter(b=>b.evidence.length||b.relatedTo.length).map(b=>{
  b.evidence=[...new Map(b.evidence.map(e=>[e.area+'|'+e.field+'|'+e.term.toLowerCase(),e])).values()];
  b.relatedTo=[...new Map(b.relatedTo.map(r=>[r.id+'|'+r.relationship,r])).values()];
  b.areas=[...new Set(b.evidence.map(e=>e.area))];b.scopeReview=assessCandidate(b);b.reviewGroup=b.scopeReview.reviewGroup;
  const decision=decisions[b.id]?.title===b.title?decisions[b.id]:null;b.decision=decision?.decision||'pending';b.note=decision?.note||'';b.reviewedAt=decision?.reviewedAt||'';return b;
 }).sort((a,b)=>reviewGroups.indexOf(a.reviewGroup)-reviewGroups.indexOf(b.reviewGroup)||a.id.localeCompare(b.id,'en',{numeric:true}));
}
async function parallel(items,fn,concurrency=3){let index=0;await Promise.all(Array.from({length:concurrency},async()=>{while(index<items.length){const i=index++;await fn(items[i],i);}}));}
export async function discover({apiKey,fetchImpl=fetch,now=new Date().toISOString(),onProgress=console.log}={}){
 const client=congressClient(apiKey,{fetchImpl}),tracked=normalize(JSON.parse(await readFile(new URL('public/bills.json',project),'utf8')));
 let decisions={};try{decisions=JSON.parse(await readFile(new URL('data/candidate-decisions.json',project),'utf8')).records||{};}catch(e){if(e.code!=='ENOENT')throw e;}
 const list=[],summaries=[],relations=[],warnings=[];
 for(const type of ['hr','s']){
  onProgress('Scanning '+type.toUpperCase()+' titles');list.push(...await client.collection('bill/119/'+type,'bills'));
  onProgress('Scanning '+type.toUpperCase()+' summaries');summaries.push(...await client.collection('summaries/119/'+type+'?fromDateTime=2025-01-03T00:00:00Z&sort=updateDate+desc','summaries'));
 }
 let checked=0;
 await parallel(tracked,async source=>{const id=billIdentity(source.id);const related=await client.collection(`bill/119/${id.type}/${id.number}/relatedbills`,'relatedBills',{allowCountMismatch:true,onCountMismatch:counts=>warnings.push({id:source.id,field:'relatedBills',...counts,message:'API supplied fewer related bills than its count, without another page.'})});for(const bill of related)relations.push({sourceId:source.id,bill,relationship:(bill.relationshipDetails||[]).map(r=>r.type).filter(Boolean).join('; ')});if(++checked%40===0)onProgress(`Checked related bills for ${checked}/${tracked.length}`);});
 const candidates=findCandidates(list,summaries,relations,tracked,decisions);checked=0;
 await parallel(candidates,async row=>{
  const id=billIdentity(row.id),path=`bill/119/${id.type}/${id.number}`,data=await client.request(path);if(idFor(data?.bill)!==row.id)throw Error('Candidate identity mismatch: '+row.id);
  const bill=data.bill;row.title=plain(bill.title);row.introduced=bill.introducedDate;row.sponsor=(bill.sponsors||[]).map(p=>p.lastName&&p.party&&p.state?`${p.lastName} (${p.party}-${p.state})`:p.fullName).join('; ');
  row.latestAction={date:bill.latestAction?.actionDate||'',text:plain(bill.latestAction?.text)};row.url=`https://www.congress.gov/bill/119th-congress/${id.type==='hr'?'house':'senate'}-bill/${id.number}`;
  const subjects=await client.request(path+'/subjects');row.subjects=(subjects?.subjects?.legislativeSubjects||[]).map(s=>s.name);row.policyArea=subjects?.subjects?.policyArea?.name||bill.policyArea?.name||'';
  row.evidence.push(...matches(row.subjects.join('; '),'subject'));row.areas=[...new Set(row.evidence.map(e=>e.area))];
  if(++checked%50===0)onProgress(`Verified ${checked}/${candidates.length} candidates`);
 });
 for(const b of candidates){if(b.summary.length>2200)b.summary=b.summary.slice(0,2200).replace(/\s+\S*$/,'')+'…';}
 const report=screenReport({schemaVersion:1,generatedAt:now,congress:119,coverage:{warnings,billCount:list.length,summaryVersions:summaries.length,trackedBills:tracked.length,relatedBillChecks:tracked.length,fields:['display title','available CRS summary versions','related-bill links'],limitations:'Does not search full bill text or scan subjects on every bill. Subjects are retrieved for discovered candidates. Keyword matches are discovery leads only. Screening uses the title and latest available summary; it does not establish material AI impact or verified SIIA engagement. All existing focus areas use the same AI-impact threshold.'},rules:scopeRules.map(([area,re])=>({area,pattern:re.source})),candidateCount:candidates.length,candidates},now);
 report.proposalMatches=reviewProposals(list.map(b=>({id:idFor(b),title:plain(b.title)})));
 for(const match of report.proposalMatches) console.warn('Review possible proposal introduction:',match.proposal,match.id);
 await mkdir(new URL('data/',project),{recursive:true});
 for(const [name,content] of [['congress-candidates.json',JSON.stringify(report,null,2)+'\n'],['candidate-review.html',reviewHtml(report)],['CANDIDATE-REVIEW.md',markdownReport(report)]]){const dest=new URL('data/'+name,project),tmp=new URL(dest.href+'.tmp');await writeFile(tmp,content);await rename(tmp,dest);}
 return report;
}
export function markdownReport(report){const clean=v=>String(v||'').replace(/[|\r\n]/g,' ');const alerts=(report.proposalMatches||[]).map(m=>'- '+clean(m.proposal)+' → '+m.id+' · '+clean(m.title)).join('\n');
 return '# Atlas candidate review\n\n'+(alerts?'## Possible proposal introductions\n\nVerify the text and sponsors before replacing a draft.\n\n'+alerts+'\n\n':'')+'Generated '+report.generatedAt+'. '+report.candidateCount+' candidates; '+report.coverage.trackedBills+' tracked bills remain unchanged.\n\nOpen `candidate-review.html` for filters, evidence, and Include / Exclude / Defer decisions. Export your decisions and import them with `npm run review:candidates -- --import path/to/decisions.json`. Included candidates still require an explicit reviewed change to the Tracker.\n\nScope: every included bill must materially affect AI. Apply all existing Atlas focus-area categories on equal terms; category membership, an AI mention, a subject tag, or a related-bill link alone does not qualify a bill. Automated screening is provisional; separately labeled official-source reviews provide section-cited findings. Record a concrete AI-impact rationale and official provision or summary citation before inclusion. The HTML review separates evidence of AI impact from cases needing verification, incidental matches, and unrelated acronyms.\n\nCoverage: titles, available summary versions, and related bills. Discovery does not search full bill text. The separate [239-candidate material-impact review](MATERIAL-AI-IMPACT-REVIEW.md) checks available official texts, records versions and section citations, and distinguishes recommendations from publication. SIIA engagement is not inferred.\n\n| Bill | Official title | Review group | Match areas | Sponsor | Related tracked bills | Scope rationale | Decision |\n|---|---|---|---|---|---|---|---|\n'+report.candidates.map(b=>`| [${b.id}](${b.url}) | ${clean(b.title)} | ${b.reviewGroup} | ${b.areas.join('; ')} | ${clean(b.sponsor)} | ${b.relatedTo.map(r=>r.id).join(', ')} | ${clean(b.scopeReview?.rationale)} | ${b.decision} |`).join('\n')+'\n';}
if(process.argv[1]===fileURLToPath(import.meta.url)){try{const r=await discover({apiKey:process.env.CONGRESS_GOV_API_KEY});console.log(JSON.stringify({candidates:r.candidateCount,coverage:r.coverage}));}catch(e){console.error(e.message);process.exitCode=1;}}
