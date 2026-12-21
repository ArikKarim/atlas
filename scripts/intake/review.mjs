import {execFileSync} from "node:child_process";
import {readFile} from "node:fs/promises";
import {fileURLToPath} from "node:url";
import {actionable} from "./screen.mjs";

export const titlePrefix = "Federal intake review · ";
const escape = value => String(value).replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replace(/[\\*_`\[\]#!|]/g,"\\$&").replace(/@/g,"@\u200b").replace(/\s+/g," ").trim();
export function block(c) {
  const d=c.draft;
  const drafts=c.proposalMatches.length ? "\n\nPossible discussion draft: "+c.proposalMatches.map(escape).join(" · "):"";
  return `### ${escape(c.id)} · ${escape(c.title)}

${escape(d.summary)}

**Focus:** ${[d.primary,d.secondary].filter(Boolean).map(escape).join(" · ")}

**Evidence:** ${escape(d.sections[0])}. ${escape(c.evidence.passage)}

[Congress.gov](${c.url}) · [${escape(c.version || "CRS summary")}](${d.sources[1]})${drafts}

- [ ] Publish ${c.id} <!-- atlas:${c.key}:${c.revision} -->`;
}
const pattern = /^- \[([ xX])\] Publish (?:S\.|H\.R\.)\d+ <!-- atlas:(\d+-(?:hr|s)-\d+):([a-f0-9]{64}) -->$/gm;
export function toggles(before,after) {
  const normalized=body=>body.replaceAll("\r\n","\n");
  before=normalized(before);after=normalized(after);
  const uncheck=body=>body.replace(pattern, line=>line.replace(/\[[xX]\]/,"[ ]"));
  if(uncheck(before)!==uncheck(after))return [];
  const old=new Set([...before.matchAll(pattern)].filter(m=>m[1]!==" ").map(m=>m[2]+m[3]));
  return [...after.matchAll(pattern)].filter(m=>m[1]!==" "&&!old.has(m[2]+m[3])).map(m=>({key:m[2],revision:m[3]}));
}
export function approvedCandidates(event,state) {
  if(event.action!=="edited" || event.issue?.user?.login!=="github-actions[bot]" || !event.issue.title.startsWith(titlePrefix))return [];
  const body=(event.issue.body||"").replaceAll("\r\n","\n");
  const unchecked=body.replace(pattern,line=>line.replace(/\[[xX]\]/,"[ ]"));
  return toggles(event.changes?.body?.from||"",body).map(({key,revision})=>{
    const c=state.results[key];
    if(!c || c.revision!==revision || !unchecked.includes(block(c))) throw Error("Review has changed. Use the current source-linked entry for "+key);
    return c;
  });
}
function gh(args,input) {
  return execFileSync("gh",args,{input,encoding:"utf8",maxBuffer:32*1024*1024}).trim();
}
export function announce(state,repo) {
  const endpoint="repos/"+repo+"/issues";
  const pages=JSON.parse(gh(["api","--paginate","--slurp",endpoint+"?state=all&creator=github-actions%5Bbot%5D&per_page=100"]));
  const announced=new Set();
  for(const i of pages.flat()) if(i.user?.login==="github-actions[bot]"&&i.title.startsWith(titlePrefix))
    for(const m of (i.body||"").replaceAll("\r\n","\n").matchAll(pattern)) announced.add(m[2]+m[3]);
  const candidates=Object.values(state.results).filter(c=>actionable(c)&&!announced.has(c.key+c.revision)).sort((a,b)=>a.key.localeCompare(b.key,"en",{numeric:true}));
  for(let at=0;at<candidates.length;at+=8) {
    const group=candidates.slice(at,at+8);
    const body="Check **Publish** on a bill to approve its summary, focus areas, and cited provision for the public federal tracker. A repository writer must make the selection. Leave uncertain matches unchecked.\n\n"+group.map(block).join("\n\n---\n\n");
    const response=JSON.parse(gh(["api",endpoint,"--method","POST","--input","-"],JSON.stringify({title:titlePrefix+group[0].id+" through "+group.at(-1).id,body})));
    console.log(response.html_url);
  }
}
if(process.argv[1]===fileURLToPath(import.meta.url)) {
  const state=JSON.parse(await readFile(process.argv[2]));
  if(state.congress!==119)throw Error("Enable the target Congress in the public tracker before requesting publication");
  announce(state,process.env.GITHUB_REPOSITORY);
}
