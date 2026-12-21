import {execFileSync} from "node:child_process";
import {appendFile,mkdtemp,readFile,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {fileURLToPath} from "node:url";
import {officialRecord,identityMatches} from "../sync-congress.mjs";
import {addCandidates} from "../add-candidates.mjs";
import {auditTrends} from "../audit-trends.mjs";
import {actionable,revision,rows,save,screen} from "./screen.mjs";
import {approvedCandidates} from "./review.mjs";

export function verify(c,row,now) {
  const fresh=screen(row);
  if(row.problem)throw Error("Official text could not be retrieved for "+c.id);
  if(!fresh.draft || revision(fresh)!==c.revision || c.key!==row.key)
    throw Object.assign(Error("The source changed. Review the next intake version of "+c.id),{staleKey:c.key});
  if(!c.key.startsWith("119-") || !identityMatches(c,row.bill,row.titles))throw Error("Unsupported or mismatched identity "+c.key);
  const r=officialRecord(c,row.bill,row.cosponsors,row.summaries,now);
  r.verificationUrl=`https://www.govinfo.gov/bulkdata/BILLSTATUS/119/${row.bill.type.toLowerCase()}/BILLSTATUS-119${row.bill.type.toLowerCase()}${row.bill.number}.xml`;
  if(!row.actions.length || !row.actions.some(a=>a.actionDate===r.latestActionDate))throw Error("Incomplete history for "+c.id);
  return r;
}
const read=async path=>JSON.parse(await readFile(path));
export async function publish(candidates,loadOfficial,eventUrl,stateFile="data/intake/119.json"){
  const state=await read(stateFile), ledger=await read("data/intake/publications.json");
  const tracked=new Set((await read("public/bills.json")).map(b=>b.id.trim()));
  const decisions=(await read("data/candidate-decisions.json")).records;
  const now=new Date().toISOString(), additions=[], records={}, histories={};
  for(const c of candidates) {
    if(tracked.has(c.id))continue;
    if(!actionable(c)||["defer","exclude"].includes(decisions[c.id]?.decision))throw Error("Candidate requires editorial review: "+c.id);
    const row=await loadOfficial(c);
    records[c.id]=verify(c,row,now);
    histories[c.id]=row.actions;
    additions.push(c.draft);
    ledger.records[c.key]={id:c.id,revision:c.revision,approvedAt:now,review:eventUrl,sources:c.draft.sources,textVersion:c.version,textSha256:c.textHash};
    state.results[c.key].tracked=true;
    tracked.add(c.id);
  }
  if(!additions.length)return 0;
  await addCandidates(null,{plan:{schemaVersion:1,congress:119,additions},auditFile:null,
    verifiedSnapshot:{verifiedCount:additions.length,reviewCount:0,records},actionHistories:histories});
  await save("data/intake/publications.json",ledger);
  await save(stateFile,state);
  await save("data/trends-audit.json",await auditTrends());
  return additions.length;
}
async function main(){
  const state=await read("data/intake/119.json"), event=await read(process.env.GITHUB_EVENT_PATH);
  const selected=approvedCandidates(event,state);
  if(selected.length){
    const repo=process.env.GITHUB_REPOSITORY;
    if(event.repository?.full_name!==repo)throw Error("Repository mismatch");
    const permission=execFileSync("gh",["api",`repos/${repo}/collaborators/${encodeURIComponent(event.sender.login)}/permission`,"--jq",".permission"],{encoding:"utf8"}).trim();
    if(!["write","admin","maintain"].includes(permission))throw Error("Publication requires repository write access");
    const cache=await mkdtemp(join(tmpdir(),"atlas-publish-"));
    async function current(c){
      const file=join(cache,c.key+".jsonl");
      const slug=c.key.split("-").slice(1).join("");
      const out=execFileSync("python3",["scripts/intake/sources.py","--cache",cache,"--bill",slug],{maxBuffer:128*1024*1024});
      await writeFile(file,out);
      let record;for await(const r of rows(file))if(r.key)record=r;
      return record;
    }
    console.log("Published bills:",await publish(selected,current,event.issue.html_url));
    if (process.env.GITHUB_OUTPUT) await appendFile(process.env.GITHUB_OUTPUT,"approved=true\n");
  }
}

if(process.argv[1]===fileURLToPath(import.meta.url)){
  try { await main(); } catch(error) {
    if(error.staleKey && process.env.GITHUB_OUTPUT) await appendFile(process.env.GITHUB_OUTPUT,"stale="+error.staleKey+"\n");
    throw error;
  }
}
