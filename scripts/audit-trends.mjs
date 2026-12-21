import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import { buildBills } from "../public/data.js";
import { summarize } from "../public/charts.js";
import { chartSpecs, chartCsv, chartSvg } from "../public/chart-export.js";
import { companionStats } from "../public/companions.js";
import { matchingBills, familyMatches, sortedBills } from "../public/explore.js";

const hash = value => createHash('sha256').update(value).digest('hex');

// Reconcile every card row with the bills returned by its Tracker selection.
export function verifyTrendCard(spec, bills, chamber) {
  const count = filters => matchingBills(bills, {chamber, ...filters}).length;
  const families = companionStats(bills).families;
  if (spec.id === 'most-cosponsors') {
    const ranked = sortedBills(matchingBills(bills, {chamber}), 'cosponsors').slice(0, 10);
    assert.deepEqual(spec.rows, ranked.map(b => ({label:b.id+' · '+b.title,values:[Number(b.cosponsorCount)]})), spec.id);
  } else for (const [index, row] of spec.rows.entries()) {
    let values;
    if (spec.id === 'engagement-by-area') {
      const selection = {topic:row.label,primaryOnly:'1'};
      values = ['endorsed','engaged'].map(engagement => count({...selection,engagement}));
      assert.equal(row.denominator,count(selection),spec.id+' denominator: '+row.label);
    } else if (spec.id === 'siia-engagement') {
      values = [count({engagement:['endorsed','engaged','unrecorded'][index]})];
    } else if (spec.id === 'companion-gaps') {
      const ids = new Set(bills.map(b => b.id));
      values = [families.filter(f => familyMatches(f,ids,row.label)).length];
    } else if (spec.id.endsWith('-sponsors')) {
      values = [count({chamber:spec.scope,sponsor:row.label})];
    } else {
      let selection;
      if (spec.id === 'monthly-introductions') selection = {month:row.label};
      else if (spec.id === 'focus-areas') selection = {topic:row.label,primaryOnly:'1'};
      else if (spec.id === 'policy-overlap') selection = {pair:JSON.stringify(row.label.split(' + '))};
      else if (spec.id === 'cosponsor-distribution') selection = {band:row.label.replace(' cosponsors','')};
      else if (spec.id === 'companion-coverage') selection = {companion:index===0?'yes':'no'};
      else if (spec.id === 'sponsor-party') selection = {party:({'Democratic':'D','Republican':'R','Independent':'I'})[row.label]||'other'};
      else throw Error('Unverified Trends card: '+spec.id);
      values = spec.series.map(s => chamber && chamber!==s.label ? 0 : count({...selection,chamber:s.label}));
    }
    assert.deepEqual(row.values,values,spec.id+': '+row.label);
  }
  return {
    verifiedAgainstTracker: true,
    rowsVerified: spec.rows.length,
    dataSha256: hash(JSON.stringify(spec)),
    csvSha256: hash(chartCsv(spec)),
    lightSvgSha256: hash(chartSvg(spec,'light')),
    darkSvgSha256: hash(chartSvg(spec,'dark')),
  };
}

export async function auditTrends() {
  const json = async (name) =>
    JSON.parse(await readFile(new URL("../" + name, import.meta.url), "utf8"));
  const raw = await json("public/bills.json"),
    snapshot = await json("public/congress-data.json"),
    lifecycle = await json("public/lifecycle.json"),
    plan = await json("data/companion-additions.json"),
    candidatePlan = await json("data/candidate-additions.json"),
    materialPlan = await json("data/material-impact-additions.json"),
    filingReview = await json("data/filing-review-2026-q3.json"),
    focusReview = await json("data/focus-area-review.json");
  const bills = buildBills(raw, snapshot, lifecycle),
    added = new Set(plan.additions.map((b) => b.id)),
    approvedCandidates = new Set([...candidatePlan.additions, ...materialPlan.additions, ...filingReview.records.filter(b => b.decision === "added"), ...focusReview.records.filter(b => b.decision === "added")].map(b => b.id)),
    importedCandidates = bills.filter(b => approvedCandidates.has(b.id)),
    original = bills.filter((b) => !added.has(b.id) && !approvedCandidates.has(b.id)),
    companions = companionStats(bills);
  const scopes = Object.fromEntries(
    ["", "House", "Senate"].map((chamber) => {
      const summary = summarize(bills, chamber),
        previous = new Map(chartSpecs(original, chamber).map((s) => [s.id, s]));
      return [
        chamber || "All chambers",
        {
          billCount: summary.rows.length,
          monthlyTotal: summary.months.reduce((n, m) => n + m.total, 0),
          focusAreaTotal: summary.topics.reduce((n, t) => n + t.total, 0),
          engagement: summary.engagement,
          cosponsorBandTotal: summary.cosponsorBands.reduce(
            (n, b) => n + b.total,
            0,
          ),
          charts: chartSpecs(bills, chamber).map((spec) => ({
            ...verifyTrendCard(spec,bills,chamber),
            id: spec.id,
            title: spec.title,
            updatedByCompanions:
              JSON.stringify(spec.rows) !==
              JSON.stringify(previous.get(spec.id)?.rows),
            rows: spec.rows,
          })),
        },
      ];
    }),
  );
  return {
    checkedAt: new Date().toISOString(),
    officialSnapshotCheckedAt: snapshot.checkedAt,
    sourceSha256: hash(JSON.stringify({raw,snapshot,lifecycle})),
    verifiedCardCount: Object.values(scopes).reduce((n,s)=>n+s.charts.length,0),
    billCount: bills.length,
    originalBillCount: original.length,
    addedCompanions: plan.additions.length,
    addedCandidates: importedCandidates.length,
    missingCandidateAdditions: importedCandidates.length ? [...approvedCandidates].filter(id => !bills.some(b => b.id === id)) : [],
    missingAdditions: [...added].filter(
      (id) => !bills.some((b) => b.id === id),
    ),
    coverage: companions.coverage,
    companionFamilies: companions.families.length,
    introductionGaps: companions.bands.map(({ label, count }) => ({
      label,
      count,
    })),
    scopes,
  };
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const report = await auditTrends();
  if (process.argv.includes("--write"))
    await writeFile(
      new URL("../data/trends-audit.json", import.meta.url),
      JSON.stringify(report, null, 2) + "\n",
    );
  console.log(
    JSON.stringify(
      {
        bills: report.billCount,
        companionsAdded: report.addedCompanions,
        candidatesAdded: report.addedCandidates,
        missing: report.missingAdditions,
        coverage: report.coverage,
        families: report.companionFamilies,
        scopes: Object.fromEntries(
          Object.entries(report.scopes).map(([key, s]) => [
            key,
            {
              bills: s.billCount,
              monthly: s.monthlyTotal,
              focusAreas: s.focusAreaTotal,
              engagement: s.engagement,
              charts: s.charts.map((c) => ({
                id: c.id,
                changed: c.updatedByCompanions,
              })),
            },
          ]),
        ),
      },
      null,
      2,
    ),
  );
}
