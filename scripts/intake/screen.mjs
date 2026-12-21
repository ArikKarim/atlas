import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";
import { categoryRules } from "../candidate-scope.mjs";
import { plain } from "../discover-congress.mjs";
import { reviewProposals } from "../proposal-review.mjs";

export const screeningVersion = 1;
const direct = /\b(?:artificial intelligence|machine learning|AI(?!\s*\/\s*AN)|generative models?|foundation models?|frontier models?|large language models?|deep[ -]?fakes?|algorithmic (?:decision|discrimination)|automated decision(?:making|[- ]making)?|chatbots?|digital replicas?|model weights?|large[- ]scale models?)\b/i;
const compute = /\b(?:data cent(?:er|re)s?|(?:covered |advanced |certain )?integrated circuits?|advanced (?:computing|chips?|semiconductors?)|graphics processing units?|compute clusters?|hyperscalers?)\b/i;
const mechanism = /\b(?:shall|must|may not|require[sd]?|prohibit(?:s|ed|ion)?|ban(?:s|ned)?|establish(?:es|ed)?|restrict(?:s|ed|ion)?|appropriat(?:e|ed|ion)|authoriz(?:e|es|ed|ation)|direct(?:s|ed)?|license|grants?|assess(?:ment)?|disclos(?:e|ure)|deploy(?:ment)?|regulat(?:e|es|ion)|develop(?:ment)?|rights?|standards?)\b/i;
const incidental = /\b(?:findings?|sense of congress|short title|definitions?|table of contents)\b/i;
const omnibus = /appropriations|reconciliation|national defense authorization/i;
const ordinal = n => n % 100 >= 11 && n % 100 <= 13 ? "th" : ({1:"st",2:"nd",3:"rd"})[n % 10] || "th";
const areas = value => categoryRules.filter(([, re]) => re.test(value)).map(([area]) => area);
function clip(value, limit = 460) {
  return value.length <= limit ? value : value.slice(0, limit).replace(/\s+\S*$/, "") + "…";
}
function excerpt(text, match) {
  const at = Math.max(0, match.index - 120);
  return (at ? "…" : "") + clip(text.slice(at).replace(at ? /^\S*\s/ : /^$/, ""), 470);
}
function evidenceFor(number, heading, text, basis) {
  if (incidental.test(heading)) return null;
  const match = direct.exec(text) || compute.exec(text);
  if (!match) return null;
  const passage = excerpt(text, match);
  const definition = /(?:the term .{1,110} (?:means|has the meaning)|as defined in section)/i.test(text);
  const action = !definition && (mechanism.test(passage) || mechanism.test(heading));
  const obligation = /\b(?:shall|may not|must|prohibited|imposed)\b/i.test(passage);
  const topic = direct.test(heading) || compute.test(heading);
  return {section: number ? "§ " + number : "CRS summary", heading, passage, basis,
    score: (action ? 5 : 0) + (obligation ? 3 : 0) + (topic ? 2 : 0) + (direct.test(text) ? 1 : 0) - (definition ? 5 : 0)};
}
export function screen(row) {
  const {bill, key, text} = row, congress = Number(bill.congress), type = bill.type.toLowerCase();
  if (key !== [congress,type,bill.number].join("-")) throw Error("Bill identity mismatch");
  const id = (type === "hr" ? "H.R." : "S.") + bill.number;
  const url = `https://www.congress.gov/bill/${congress}${ordinal(congress)}-congress/${type === "hr" ? "house" : "senate"}-bill/${bill.number}`;
  const summary = plain([...row.summaries].sort((a,b)=>String(b.updateDate).localeCompare(String(a.updateDate)))[0]?.text);
  const longTitle = row.titles.find(t=>t.titleType === "Official Title as Introduced")?.title || bill.title;
  const titleText = bill.title + " " + longTitle;
  const texts = row.paragraphs.map(([n,h,t])=>evidenceFor(n,h,t,"Official bill text")).filter(Boolean);
  const crs = (summary.match(/[^.!?]+[.!?]?/g)||[]).map(s=>evidenceFor("", "", s.trim(), "Official CRS summary")).filter(Boolean);
  const best = [...texts,...crs].sort((a,b)=>b.score-a.score)[0];
  const proposalMatches = reviewProposals([{id,title:bill.title}]).map(p=>p.proposal);
  const tags = areas(titleText + " " + row.subjects.join(" "));
  const related = row.related.filter(r=>Number(r.congress)===congress).map(r=>(r.type==="HR"?"H.R.":r.type==="S"?"S.":"?")+r.number);
  const common = {key,id,title:bill.title,introduced:bill.introducedDate,url,related,proposalMatches,
    textAvailable:!!text?.sha256,hasCrsSummary:!!summary};
  const adjacent = /\b(?:robot(?:s|ics)?|autonomous systems?|automated license plate readers?|algorithmic systems?|computational models?)\b/i.test(titleText);
  if (!row.problem && !adjacent && !best && !tags.length && !proposalMatches.length && !related.length && !direct.test(titleText) && !compute.test(titleText))
    return {...common, disposition:"no signal"};
  let disposition = "needs review", draft = null;
  const substantive = best && best.score >= 5 && !omnibus.test(titleText) && /^(?:a bill |an act )?to /i.test(longTitle) && (direct.test(longTitle) || compute.test(longTitle)) && longTitle.length <= 500;
  if (substantive && !row.problem && bill.sponsors.length && row.actions.length && bill.latestAction?.actionDate) {
    const focus = areas([titleText,best.heading,best.passage].join(" "));
    const priorities = ["Intellectual Property","Trade & Export Controls","Frontier AI Safety & Security","Data Centers, Energy & Infrastructure","Synthetic Media & Content","Semiconductors & Advanced Tech","Education, Workforce & Literacy","Government & Public-Sector AI","Transparency & Accountability"];
    const titleAreas = areas(titleText).filter(area => area !== "Education, Workforce & Literacy" || /workforce|literacy|educat|students?|workers?/i.test(titleText));
    if (/fair use|copyright|title 17, United States Code/i.test(titleText)) titleAreas.unshift("Intellectual Property");
    const primary = priorities.find(x=>titleAreas.includes(x)) || titleAreas[0] || focus[0] || "AI Regulation & Governance";
    const secondary = priorities.find(x=>x!==primary && titleAreas.includes(x)) || titleAreas.find(x=>x!==primary) || "";
    const purpose = longTitle.replace(/^(?:A bill |An Act )?to\s+/i,"").replace(/,? (?:and )?for other purposes\.?$/i,"").replace(/\.$/,"");
    const basis = best.basis, section = [best.section,best.heading].filter(Boolean).join(" · ");
    const source = basis === "Official bill text" ? text.url : url + "/summaries";
    const overview = purpose.length > 20 && purpose.length <= 500 && !omnibus.test(titleText)
      ? "The bill would " + purpose[0].toLowerCase() + purpose.slice(1) + "." : "";
    const quotation = `${best.section} — “${best.passage}”`;
    draft = {id,title:bill.title,primary,secondary,summary:overview,
      summaryBasis:basis,sections:[section],sources:[url,source],aiImpactRationale:quotation};
    disposition = "ready for review";
  }
  if (row.problem) disposition = "source retry";
  return {...common,disposition,evidence:best||null,draft,version:text?.version||"",textHash:text?.sha256||"",problem:row.problem||""};
}
export const revision = candidate => createHash("sha256").update(JSON.stringify([candidate.key,candidate.draft,candidate.textHash,candidate.proposalMatches])).digest("hex");
export async function* rows(path) {
  for await (const line of createInterface({input:createReadStream(path),crlfDelay:Infinity})) if(line) yield JSON.parse(line);
}
export async function discover(input, previous, tracked, decisions) {
  const results = {...previous.results}, retry = new Set(previous.retry||[]);
  let meta;
  for await (const row of rows(input)) {
    if (!meta) { meta=row; continue; }
    const c=screen(row);
    results[c.key]=c;
    if(row.problem) retry.add(c.key); else retry.delete(c.key);
  }
  for (const [key, c] of Object.entries(results)) {
    if (!meta.inventory[key]) throw Error("Missing inventory record " + key);
    c.tracked = meta.congress===119 && tracked.has(c.id);
    c.reviewDecision = meta.congress===119 ? decisions[c.id]?.decision || "" : "";
    c.trackedRelations = meta.congress===119 ? c.related.filter(id=>tracked.has(id)) : [];
    if(c.draft) c.revision=revision(c);
  }
  if (Object.keys(results).length !== Object.keys(meta.inventory).length) throw Error("Incomplete intake checkpoint");
  return {screeningVersion,...meta,retry:[...retry].sort(),results};
}
export const actionable = c => !!c.draft && !c.tracked && !["exclude","defer"].includes(c.reviewDecision) && !c.problem;
export const save = (file,data) => writeFile(file,JSON.stringify(data,null,2)+"\n");
if (process.argv[1]===fileURLToPath(import.meta.url)) {
  const [input,output]=process.argv.slice(2);
  let prior={};try {prior=JSON.parse(await readFile(output));} catch(e){if(e.code!=="ENOENT")throw e;}
  const load=async p=>JSON.parse(await readFile(p));
  const tracked=new Set((await load("public/bills.json")).map(b=>b.id.trim()));
  await save(output,await discover(input,prior,tracked,(await load("data/candidate-decisions.json")).records));
}
