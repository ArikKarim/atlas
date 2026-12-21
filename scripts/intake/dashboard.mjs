import {readFile,writeFile} from "node:fs/promises";
import {actionable} from "./screen.mjs";
const input=process.argv[2];
const state=JSON.parse(await readFile(input));
const all=Object.values(state.results).sort((a,b)=>b.introduced.localeCompare(a.introduced)||a.key.localeCompare(b.key,"en",{numeric:true}));
const output=["# Federal intake review","",`Congress ${state.congress} · Introductions from ${state.since} through ${state.through} · ${all.length} screened.`,"",
  'Open the [GitHub review checklists](https://github.com/ArikKarim/atlas/issues?q=is%3Aissue+is%3Aopen+in%3Atitle+%22Federal+intake+review%22). Check **Publish** beside a bill to approve the displayed entry.',""];
for(const [heading,candidates] of [
  ["Prepared for approval",all.filter(actionable)],
  ["Needs editorial review",all.filter(c=>!c.tracked&&!actionable(c)&&(c.disposition!=="no signal"||c.trackedRelations.length))],
]){
  output.push("## "+heading+" ("+candidates.length+")","","| Bill | Introduced | Title | Evidence |","|---|---|---|---|");
  const clean=s=>String(s).replace(/[|\n\r]/g," ").replace(/[<>]/g,"");
  for(const c of candidates)output.push(`| [${c.id}](${c.url}) | ${c.introduced} | ${clean(c.title)} | ${clean(c.problem || (c.evidence ? c.evidence.section+" · "+(c.evidence.heading||c.evidence.basis) : "Check official text and material AI effect"))} |`);
  output.push("");
}
await writeFile(input.replace(/[^/]+$/,state.congress === 119 ? "REVIEW.md" : "REVIEW-"+state.congress+".md"),output.join("\n"));
