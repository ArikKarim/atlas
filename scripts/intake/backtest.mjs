import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {cp,mkdtemp,readFile,rm,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {tmpdir} from "node:os";
import {pathToFileURL} from "node:url";
import {actionable,discover,rows,save} from "./screen.mjs";

const [input,output]=process.argv.slice(2);
if(!input||!output)throw Error("Pass the complete sources.py JSONL snapshot and an output report path");
const reportPath=resolve(output),dir=await mkdtemp(join(tmpdir(),"atlas-replay-"));
const project=process.cwd();
const read=async path=>JSON.parse(await readFile(path));
try {
  // All simulated writes, including the public tracker, happen in this disposable clone.
  for(const p of ["data","public","scripts","test","test.mjs","package.json","server","server.mjs","secure-server.mjs","README.md",".github"])
    await cp(join(project,p),join(dir,p),{recursive:true});
  const source=new Map();
  for await(const r of rows(input))if(r.key)source.set(r.key,r);
  const raw=await read("public/bills.json"),known=new Set(raw.map(b=>b.id.trim())),decisions=(await read("data/candidate-decisions.json")).records;
  const heldOut=await discover(input,{},new Set(),{});
  const state=await discover(input,{},known,decisions);
  const candidates=Object.values(state.results),selected=candidates.filter(actionable);
  const positives=candidates.filter(c=>known.has(c.id));
  const expectedControls=new Set(raw.filter(b=>b.introduced>=state.since&&b.introduced<=state.through).map(b=>b.id.trim()));
  assert.deepEqual(new Set(positives.map(c=>c.id)),expectedControls,"Every tracked introduction in the window must appear in the independent inventory");
  for(const c of positives)assert.equal(heldOut.results[c.key].disposition,c.disposition);
  const delta=join(dir,"delta.jsonl");
  const {congress,since,through,inventory}=state;
  await writeFile(delta,JSON.stringify({congress,since,through,inventory})+"\n");
  assert.deepEqual(await discover(delta,state,known,decisions),state);
  process.chdir(dir);
  await save("data/intake/119.json",state);
  const {publish}=await import(pathToFileURL(join(dir,"scripts/intake/publish.mjs")));
  const {block,approvedCandidates,titlePrefix}=await import(pathToFileURL(join(dir,"scripts/intake/review.mjs")));
  const body=selected.map(block).join("\n\n");
  const event={action:"edited",issue:{title:titlePrefix+"replay",user:{login:"github-actions[bot]"},body:body.replaceAll("- [ ] Publish","- [x] Publish")},changes:{body:{from:body}}};
  const accepted=approvedCandidates(event,state);
  assert.equal(accepted.length,selected.length);
  const load=c=>source.get(c.key);
  assert.equal(await publish(accepted,load,"offline backtest"),selected.length);
  assert.equal(await publish(accepted,load,"offline backtest"),0);
  const ids=(await read("public/bills.json")).map(b=>b.id.trim());
  assert.equal(new Set(ids).size,known.size+selected.length);
  for(const c of selected)assert.equal(ids.filter(id=>id===c.id).length,1);
  execFileSync("npm",["test"],{stdio:["ignore","pipe","inherit"]});
  execFileSync("npm",["run","build"],{stdio:["ignore","pipe","inherit"]});
  const by=(rows,key)=>Object.fromEntries(Object.entries(Object.groupBy(rows,key)).map(([k,v])=>[k,v.length]));
  const result={congress,since,through,source:"GovInfo BILLSTATUS archives and available official bill text",screened:candidates.length,
    chambers:by(candidates,c=>c.key.split("-")[1]),withText:candidates.filter(c=>c.textAvailable).length,
    withCrsSummary:candidates.filter(c=>c.hasCrsSummary).length,dispositions:by(candidates,c=>c.disposition),
    sourceErrors:state.retry,trackedControls:positives.map(c=>({id:c.id,disposition:c.disposition})),
    reviewDrafts:selected.map(c=>c.id),materializedInIsolation:accepted.length,addedOnRepeat:0,
    checks:["Known tracker IDs hidden during scoring","Identical checkpoint on empty incremental scan","Rendered checkbox approval","Verified metadata, action history and unique public entries","Repeated approval","Full test suite and production build on expanded dataset"],
    interpretation:"Retrospective cohort using source versions available at replay. Tracked bills are known positives. Untracked bills have no comprehensive relevance labels."};
  await save(reportPath,result);
  console.log(JSON.stringify(result,null,2));
}finally{process.chdir(project);await rm(dir,{recursive:true,force:true});}
