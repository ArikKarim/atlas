import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { Script, runInNewContext } from "node:vm";
import { assessCandidate, screenReport, categoryRules, focusDefinitions, reviewGroups, materialReview } from "../scripts/candidate-scope.mjs";
import { findCandidates, scopeRules } from "../scripts/discover-congress.mjs";
import { reviewHtml } from "../scripts/review-page.mjs";
import { validateDecisions } from "../scripts/review-candidates.mjs";

test("all existing categories use the same material-AI-impact threshold", () => {
  assert.deepEqual(categoryRules.map(([name]) => name).sort(), Object.keys(focusDefinitions).sort());
  assert.equal(scopeRules, categoryRules);
  for (const title of ["Cybersecurity Workforce Act", "Consumer Privacy Act", "Digital Market Antitrust Act", "Quantum Research Act", "Data Center Energy Act", "Wireless Spectrum Act", "Digital Assets Market Act", "Patent Reform Act"]) {
    assert.equal(assessCandidate({ title }).reviewGroup, reviewGroups[1], title);
    assert.equal(assessCandidate({ title, summary: "This bill requires safeguards for artificial intelligence systems." }).reviewGroup, reviewGroups[0], title);
  }
});

test("mentions, old summaries, unrelated acronyms and broad omnibus titles do not establish AI impact", () => {
  assert.equal(assessCandidate({ title: "Agricultural Grants Act", summary: "This bill funds farm grants. Its findings mention artificial intelligence." }).reviewGroup, reviewGroups[2]);
  assert.equal(assessCandidate({ title: "AI/AN CAPTA" }).reviewGroup, reviewGroups[3]);
  assert.equal(assessCandidate({ title: "Accelerating Innovation (AI) for Kids with Cancer Act" }).reviewGroup, reviewGroups[3]);
  assert.equal(assessCandidate({ title: "National Defense Authorization Act", summary: "This bill requires AI safety evaluations." }).reviewGroup, reviewGroups[1]);
  const rows = findCandidates([{ congress: 119, type: "HR", number: 123, title: "Farm Act" }], [
    { bill: { congress: 119, type: "HR", number: 123 }, text: "This bill requires artificial intelligence safeguards.", updateDate: "2026-01-01" },
    { bill: { congress: 119, type: "HR", number: 123 }, text: "This bill funds farm grants.", updateDate: "2026-02-01" },
  ], [], []);
  assert.equal(rows.length, 1); // Keep the historical lead available for audit.
  assert.equal(rows[0].reviewGroup, reviewGroups[2]);
  assert.equal(assessCandidate({ title: "Ordinary Act", relatedTo: [{ id: "S.1" }], subjects: ["Artificial intelligence"] }).reviewGroup, reviewGroups[2]);
});

test("screening retains decisions and source dates and identifies real-record cases consistently", async () => {
  const report = JSON.parse(await readFile(new URL("../data/congress-candidates.json", import.meta.url), "utf8"));
  const approved = JSON.parse(await readFile(new URL("../data/candidate-additions.json", import.meta.url), "utf8")).additions;
  const originalDate = report.generatedAt, ids = report.candidates.map(b => b.id).sort();
  report.candidates[0].decision = "defer";
  report.candidates[0].note = "Keep this review note.";
  const savedId = report.candidates[0].id;
  screenReport(report, "2026-12-05T12:00:00Z");
  assert.equal(report.generatedAt, originalDate);
  assert.deepEqual(report.candidates.map(b => b.id).sort(), ids);
  assert.equal(report.candidates.find(b => b.id === savedId).note, "Keep this review note.");
  assert.equal(report.candidates.find(b => b.id === savedId).decision, "defer");
  for (const [id, group] of [["H.R.8048", 3], ["H.R.1", 1], ["H.R.1709", 1], ["H.R.3218", 1], ["H.R.6356", 0], ["H.R.9899", 2]])
    assert.equal(assessCandidate(report.candidates.find(b => b.id === id) || approved.find(b => b.id === id) || materialReview.records[id]).reviewGroup, reviewGroups[group], id);
  for (const b of report.candidates) {
    for (const area of b.areas) assert.ok(focusDefinitions[area]);
    for (const evidence of b.evidence) assert.ok(focusDefinitions[evidence.area], evidence.area);
  }
});

test("generated sheet filters review groups, guards Include, and exports review evidence", async () => {
  const base = { evidence: [], subjects: [], relatedTo: [], latestAction: {}, decision: "pending", note: "" };
  const report = screenReport({ candidateCount: 3, generatedAt: "2026-12-04", coverage: { billCount: 10, trackedBills: 202 }, candidates: [
    { ...base, id: "S.1", title: "AI Safety Act" },
    { ...base, id: "S.2", title: "Cybersecurity Workforce Act" },
    { ...base, id: "S.3", title: "Farm Act", summary: "Findings mention AI." },
  ] });
  const html = reviewHtml(report), nodes = new Map(), saved = new Map();
  function node(id) {
    if (!nodes.has(id)) nodes.set(id, { value: id === "group" ? "priority" : "", textContent: "", innerHTML: "", handlers: {}, addEventListener(type, handler) { this.handlers[type] = handler; } });
    return nodes.get(id);
  }
  node("data").textContent = html.match(/<script type="application\/json" id="data">([\s\S]*?)<\/script>/)[1];
  let exported;
  runInNewContext(html.match(/<script>([\s\S]*?)<\/script>/)[1], {
    document: { getElementById: node, createElement: () => ({ click() {} }) },
    localStorage: { getItem: key => saved.get(key), setItem: (key, value) => saved.set(key, value) },
    Blob,
    URL: { createObjectURL: blob => { exported = blob; return "blob:test"; }, revokeObjectURL() {} },
    setTimeout() {},
  });
  assert.match(node("count").textContent, /^1 shown/);
  node("group").value = "";
  node("group").handlers.input();
  assert.match(node("count").textContent, /^3 shown/);
  node("area").value = "Cybersecurity";
  node("area").handlers.input();
  assert.match(node("count").textContent, /^1 shown/);
  let focused = false;
  const card = { dataset: { id: "S.1" }, querySelector: () => ({ focus() { focused = true; } }) };
  const button = { dataset: { decision: "include" }, closest: () => card };
  node("cards").handlers.click({ target: { closest: () => button } });
  assert.equal(focused, true);
  assert.match(node("storage-note").textContent, /materially affects AI/);
  assert.equal(saved.size, 0);
  node("cards").handlers.input({ target: { dataset: { note: "S.1" }, value: "Requires AI model safety tests; official bill section 2." } });
  node("cards").handlers.click({ target: { closest: () => button } });
  assert.equal(JSON.parse(saved.get("atlas-candidate-decisions-119"))["S.1"].decision, "include");
  node("csv").onclick();
  const csv = await exported.text();
  assert.equal(csv.split("\r\n").length, 2); // Header plus the filtered cybersecurity row.
  assert.ok(csv.includes('"Scope rationale","Scope evidence"'));
  assert.ok(csv.includes('"AI impact needs verification"'));
});

test("review output and decision import require an AI-impact rationale without publishing", () => {
  const candidate = { id: "S.99", title: "AI Safety Act", summary: "", evidence: [], subjects: [], relatedTo: [], latestAction: {}, decision: "pending", note: "" };
  const report = screenReport({ candidates: [candidate], candidateCount: 1, generatedAt: "2026-12-04", coverage: { billCount: 10, trackedBills: 202 } });
  const html = reviewHtml(report);
  assert.doesNotThrow(() => new Script(html.match(/<script>([\s\S]*?)<\/script>/)[1]));
  assert.ok(html.includes('value="priority">AI-impact shortlist'));
  assert.ok(html.includes("Material AI-impact rationale"));
  assert.ok(html.includes("Before Include, record how the bill materially affects AI"));
  for (const [name] of categoryRules) assert.ok(html.includes(name.replaceAll("&", "&amp;")), name);
  assert.throws(() => validateDecisions({ schemaVersion: 1, congress: 119, records: { "S.99": { title: candidate.title, decision: "include", note: "  " } } }, report), /AI-impact rationale/);
});
