import {execFileSync} from "node:child_process";
import {appendFile,readFile} from "node:fs/promises";
import {fileURLToPath} from "node:url";
import {toggles,titlePrefix} from "./review.mjs";

const site = "https://arikkarim.com/atlas/";
export function statusRows(selections, phase, staleKey, liveIds = new Set()) {
  return selections.map(({key}) => {
    const [, chamber, number] = key.split("-");
    const id = (chamber === "s" ? "S." : "H.R.") + number;
    const link = site + "federal/?bill=" + encodeURIComponent(id) + "&congress=119";
    if (phase === "publishing") return `- **${id}** · Publishing`;
    if (phase === "success" && liveIds.has(id)) return `- **${id}** · Live · [View bill](${link})`;
    if (key === staleKey) {
      const text = `https://www.congress.gov/bill/119th-congress/${chamber === "s" ? "senate" : "house"}-bill/${number}/text`;
      return `- **${id}** · Source changed · [Review updated text](${text}). A replacement checklist will be linked here when available.`;
    }
    if (staleKey) return `- **${id}** · Batch held for re-review`;
    return `- **${id}** · Publication unconfirmed`;
  });
}
function api(path, method, body) {
  return JSON.parse(execFileSync("gh",["api",path,"--method",method,"--input","-"],{input:JSON.stringify({body}),encoding:"utf8"}));
}

async function main() {
  const event=JSON.parse(await readFile(process.env.GITHUB_EVENT_PATH));
  const repo=process.env.GITHUB_REPOSITORY;
  if(event.repository?.full_name!==repo || event.issue.user.login!=="github-actions[bot]" || !event.issue.title.startsWith(titlePrefix)) return;
  const selected=toggles(event.changes?.body?.from||"",event.issue.body||"");
  if(!selected.length) return;
  const issuePath=`repos/${repo}/issues`;
  const run=`https://github.com/${repo}/actions/runs/${process.env.GITHUB_RUN_ID}`;
  const phase=process.argv[2], stale=process.env.STALE_KEY||"";
  let liveIds=new Set(), verificationFailed=false;
  if(phase==="publishing"){
    const permission=execFileSync("gh",["api",`repos/${repo}/collaborators/${encodeURIComponent(event.sender.login)}/permission`,"--jq",".permission"],{encoding:"utf8"}).trim();
    if(!["admin","maintain","write"].includes(permission))throw Error("Repository write permission required");
  } else if(phase==="success"){
    const expected=selected.map(({key})=>key.replace(/^119-hr-/,"H.R.").replace(/^119-s-/,"S."));
    for(let i=0;i<8;i++){
      try {
        const response=await fetch(site+"bills.json?publication="+Date.now(),{signal:AbortSignal.timeout(10000)});
        if(response.ok)liveIds=new Set((await response.json()).map(b=>b.id.trim()));
      } catch { /* Retry transient Pages and CDN errors. */ }
      if(expected.every(id=>liveIds.has(id)))break;
      if(i<7)await new Promise(r=>setTimeout(r,5000));
    }
    verificationFailed=expected.some(id=>!liveIds.has(id));
  }
  const message=["**Publication status**","",...statusRows(selected,phase,stale,liveIds),"",`[Workflow run](${run})`].join("\n");
  if(phase==="publishing"){
    const comment=api(issuePath+"/"+event.issue.number+"/comments","POST",message);
    await appendFile(process.env.GITHUB_OUTPUT,"comment="+comment.id+"\n");
  }else{
    const id=process.env.COMMENT_ID;
    if(!/^\d+$/.test(id))throw Error("Missing publication status comment");
    api(issuePath+"/comments/"+id,"PATCH",message);
    if(verificationFailed)throw Error("Published data could not be verified on Atlas");
  }
}
if(process.argv[1]===fileURLToPath(import.meta.url))await main();
