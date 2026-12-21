import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {screen,revision,actionable} from "../scripts/intake/screen.mjs";
import {approvedCandidates,block,titlePrefix} from "../scripts/intake/review.mjs";
import {verify} from "../scripts/intake/publish.mjs";

const raw={key:"119-s-37",bill:{congress:119,type:"S",number:"37",title:"Compute Act",introducedDate:"2026-12-01",
  sponsors:[{lastName:"Kim",party:"D",state:"NJ"}],latestAction:{actionDate:"2026-12-01",text:"Introduced in Senate"}},
  cosponsors:[],actions:[{actionDate:"2026-12-01",text:"Introduced in Senate"}],titles:[{titleType:"Official Title as Introduced",title:"A bill to require licenses for advanced computing chips."}],
  summaries:[],subjects:[],related:[],paragraphs:[["2","Chip licensing","The Secretary shall require a license for advanced computing chips."]],
  text:{url:"https://www.govinfo.gov/content/pkg/BILLS-119s37is/xml/BILLS-119s37is.xml",sha256:"abc",version:"Introduced in Senate"}};
const candidate=screen(raw);
candidate.revision=revision(candidate);
const body=block(candidate);
const event={action:"edited",changes:{body:{from:body}},issue:{user:{login:"github-actions[bot]"},title:titlePrefix+"one",body:body.replace("- [ ]","- [x]")}};
const state={results:{[candidate.key]:candidate}};
test("one checkbox approves only its displayed, versioned draft",()=>{
  assert.deepEqual(approvedCandidates(event,state),[candidate]);
  assert.deepEqual(approvedCandidates({...event,issue:{...event.issue,user:{login:"someone"}}},state),[]);
  assert.deepEqual(approvedCandidates({...event,changes:{body:{from:event.issue.body}}},state),[]);
  assert.deepEqual(approvedCandidates({...event,issue:{...event.issue,body:event.issue.body+" changed"}},state),[]);
  assert.throws(()=>approvedCandidates(event,{results:{}}),/changed/);
  assert.throws(()=>approvedCandidates(event,{results:{[candidate.key]:{...candidate,title:"Altered text"}}}),/changed/);
});
test("promotion verifies identity, current source, and complete action history",()=>{
  assert.equal(verify(candidate,raw,"2026-12-03").cosponsorCount,0);
  assert.throws(()=>verify(candidate,{...raw,text:{...raw.text,sha256:"new"}},"2026-12-03"),/source changed/);
  assert.throws(()=>verify(candidate,{...raw,actions:[{actionDate:"2025-01-01"}]},"2026-12-03"),/history/);
  assert.equal(actionable({...candidate,tracked:true}),false);
  assert.equal(actionable({...candidate,reviewDecision:"defer"}),false);
});
test("late text promotes a lead; incidental and definition-only passages cannot authorize publication",()=>{
  assert.equal(screen({...raw,paragraphs:[],text:null}).draft,null);
  assert.ok(actionable(candidate));
  assert.equal(screen({...raw,paragraphs:[["1","Definitions","The term artificial intelligence means a system."]]}).draft,null);
  assert.equal(screen({...raw,titles:[],bill:{...raw.bill,title:"A bill to designate a post office."}}).draft,null);
});
test("every intake ledger entry joins to exactly one verified public bill, history and focus decision",async()=>{
  const read=async p=>JSON.parse(await readFile(new URL("../"+p,import.meta.url)));
  const ledger=await read("data/intake/publications.json"),raw=await read("public/bills.json"),snap=await read("public/congress-data.json"),life=await read("public/lifecycle.json"),focus=await read("data/focus-area-review.json");
  for(const b of Object.values(ledger.records)) {
    assert.equal(raw.filter(r=>r.id.trim()===b.id).length,1);assert.equal(snap.records[b.id].status,"verified");
    assert.ok(life.records[b.id].actions.length);assert.equal(focus.records.filter(r=>r.id===b.id).length,1);
    assert.ok(b.review&&b.sources.length&&b.revision);
  }
});
