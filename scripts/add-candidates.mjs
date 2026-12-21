import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { normalize } from "../public/model.js";
import { buildSnapshot, billIdentity, congressClient, normalizedTitle } from "./sync-congress.mjs";
import { legislativeStage } from "../public/explore.js";
import { screenReport, focusDefinitions } from "./candidate-scope.mjs";
import { reviewHtml } from "./review-page.mjs";
import { markdownReport } from "./discover-congress.mjs";

const root = new URL("../", import.meta.url);
const read = async file => JSON.parse(await readFile(new URL(file, root), "utf8"));
const save = async (file, value) => writeFile(new URL(file, root), JSON.stringify(value, null, 2) + "\n");

export function selectAdditions(plan, existing) {
  if (plan.schemaVersion !== 1 || plan.congress !== 119) throw Error("Expected approved 119th Congress additions");
  const seen = new Set(), known = new Set(normalize(existing).map(b => b.id));
  for (const b of plan.additions) {
    billIdentity(b.id);
    if (seen.has(b.id)) throw Error("Duplicate approved bill identity: " + b.id);
    seen.add(b.id);
    if (!b.title || !b.summary?.trim() || !focusDefinitions[b.primary] || (b.secondary && !focusDefinitions[b.secondary]) || b.primary === b.secondary || !b.sources?.length)
      throw Error("Incomplete reviewed addition: " + b.id);
    if (b.engagement) throw Error("Candidate additions require a separate engagement review: " + b.id);
  }
  return plan.additions.filter(b => !known.has(b.id));
}

export function verifiedRows(additions, snapshot) {
  return additions.map(b => {
    const r = snapshot.records[b.id];
    if (r?.status !== "verified" || r.id !== b.id || r.sourceTitle !== b.title || !r.officialTitle || !r.sponsor || !r.introduced || !Number.isInteger(r.cosponsorCount))
      throw Error("Official identity or facts incomplete: " + b.id);
    return {
      id: b.id, title: b.title, chamber: b.id.startsWith("H.R.") ? "House" : "Senate",
      primary: b.primary, secondary: b.secondary || "", sponsor: r.sponsor,
      cosponsors: r.cosponsors, cosponsorCount: String(r.cosponsorCount), introduced: r.introduced,
      action: r.action, summary: b.summary, engagement: "", url: b.sources[0], companions: [],
      summarySources: b.sources, ...(b.summarySourceNote ? { summarySourceNote: b.summarySourceNote } : {}),
    };
  });
}

export async function addCandidates(apiKey, { verifiedSnapshot, actionHistories, plan: suppliedPlan, planFile = "data/candidate-additions.json", auditFile = "data/candidate-additions-audit.json" } = {}) {
  const plan = suppliedPlan ?? await read(planFile), raw = await read("public/bills.json");
  const additions = selectAdditions(plan, raw);
  if (!additions.length) { console.log("Approved candidates already tracked; no duplicate identities added."); return; }
  const now = new Date().toISOString(), previous = await read("public/congress-data.json");
  const result = verifiedSnapshot ? { snapshot: verifiedSnapshot } : await buildSnapshot(additions.map(({ id, title }) => ({ id, title })), { apiKey });
  if (result.snapshot.reviewCount || result.snapshot.verifiedCount !== additions.length) throw Error("Not all approved candidates verified; no additions saved");
  const rows = verifiedRows(additions, result.snapshot), lifecycle = await read("public/lifecycle.json"), client = actionHistories ? null : congressClient(apiKey);
  const histories = {};
  let next = 0;
  await Promise.all(Array.from({ length: 3 }, async () => {
    while (next < additions.length) {
      const b = additions[next++], id = billIdentity(b.id);
      const actions = actionHistories ? actionHistories[b.id] : await client.collection(`bill/119/${id.type}/${id.number}/actions`, "actions");
      if (!actions.length) throw Error("Missing official action history: " + b.id);
      const clean = actions.map(a => ({ date: a.actionDate, text: a.text, type: a.type || "", code: a.actionCode || "", source: a.sourceSystem?.name || "" })).sort((a, b) => a.date.localeCompare(b.date));
      histories[b.id] = { id: b.id, stage: legislativeStage(clean), checkedAt: now, latestActionDate: clean.at(-1).date, actions: clean };
    }
  }));
  // All external verification finishes before any public data is written.
  const all = [...raw, ...rows], unique = normalize(all), focus = await read("data/focus-area-review.json"), research = await read("public/research.json");
  const records = { ...previous.records, ...result.snapshot.records };
  await save("public/bills.json", all);
  await save("public/congress-data.json", { ...previous, checkedAt: now, trackedCount: unique.length, verifiedCount: Object.keys(records).length, refreshedCount: additions.length, reviewCount: previous.reviewCount, records });
  await save("public/lifecycle.json", { ...lifecycle, checkedAt: now, trackedCount: unique.length, records: { ...lifecycle.records, ...histories } });
  focus.records.push(...additions.map(b => ({ id: b.id, title: b.title, primary: b.primary, secondary: b.secondary || "", decision: "added", basis: b.summaryBasis, sources: b.sources, sections: b.sections, reason: b.aiImpactRationale })));
  focus.billCount = unique.length;
  focus.reviewedAt = now;
  focus.officialTextsChecked += additions.filter(b => !b.summarySourceNote && b.summaryBasis !== "Official CRS summary").length;
  if (!suppliedPlan) focus.method = "Preserves the original classification review and adds source-grounded summaries and focus areas for user-approved AI-impact candidates. Four earlier additions use only the official long title because introduced text and CRS summaries were unavailable; those limitations appear in bill details.";
  await save("data/focus-area-review.json", focus);
  research.focusReviewedAt = now;
  research.summaryReviewedAt ||= {};
  for (const b of additions) research.summaryReviewedAt[b.id] = now;
  research.events.unshift({ date: now, kind: "Coverage expansion", title: `${additions.length} approved AI-impact bills added`, description: `Expanded Atlas to ${unique.length} distinct bills with concise policy summaries, official facts, action histories, and existing focus-area labels. Separately introduced bills remain distinct; no SIIA engagement is inferred.`, changes: additions.map(b => ({ id: b.id, reason: b.aiImpactRationale, sources: b.sources })) });
  await save("public/research.json", research);
  const decisions = await read("data/candidate-decisions.json");
  for (const b of additions) decisions.records[b.id] = { title: b.title, decision: "include", note: `User-approved addition. AI impact: ${b.aiImpactRationale} Sections: ${b.sections.join('; ')}. Sources: ${b.sources.join("; ")}`, reviewedAt: now };
  await save("data/candidate-decisions.json", decisions);
  const report = await read("data/congress-candidates.json");
  const ids = new Set(unique.map(b => b.id));
  report.candidates = report.candidates.filter(b => !ids.has(b.id));
  report.candidateCount = report.candidates.length;
  report.coverage.trackedBills = unique.length;
  screenReport(report, now);
  await save("data/congress-candidates.json", report);
  await writeFile(new URL("data/candidate-review.html", root), reviewHtml(report));
  await writeFile(new URL("data/CANDIDATE-REVIEW.md", root), markdownReport(report));
  const titles = new Map();
  for (const b of unique) { const title = normalizedTitle(b.title); if (!titles.has(title)) titles.set(title, []); titles.get(title).push(b.id); }
  if (auditFile) await save(auditFile, { checkedAt: now, planFile, added: additions.map(b => b.id), totalDistinctBills: unique.length, baselineBillCount: plan.baselineBillCount, expectedAdditions: plan.expectedAdditions, identityRule: "Congress + chamber + bill number; titles and publication years do not define identity", repeatedTitlesRetainedAsSeparateIntroductions: [...titles.values()].filter(ids => ids.length > 1), titleOnlySummaries: additions.filter(b => b.summarySourceNote).map(b => b.id), inferredEngagement: false });
  console.log(JSON.stringify({ added: additions.length, distinctBills: unique.length, histories: Object.keys(histories).length }));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try { await addCandidates(process.env.CONGRESS_GOV_API_KEY); }
  catch (error) { console.error(error.message); process.exitCode = 1; }
}
