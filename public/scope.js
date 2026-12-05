import { escapeHtml as esc } from "./format.js";

// Shared by Docs and the standalone candidate-review page.
export const scopeCriteria = [
  {
    title: "Direct AI policy",
    text: "Bills that materially govern, fund, develop, or deploy AI, automated decision systems, or AI-generated content. Examples include model safety, AI adoption, workforce programs, and rights affected by AI.",
  },
  {
    title: "Material AI impact is required",
    text: "Every included bill must materially affect AI development, deployment, use, access, risks, rights, or the infrastructure and inputs supporting AI. An explicit AI mention is neither necessary nor sufficient: document a concrete causal connection supported by the operative provisions or an official summary.",
  },
  {
    title: "Apply the existing focus areas consistently",
    text: "Use all existing Atlas focus-area categories on equal terms to describe a bill's substantive AI impact. Membership in a category alone does not establish inclusion. For adjacent policy, explain how the actual rights, duties, funding, or institutional changes materially affect AI. Do not prioritize a category just because it appears in a discovery keyword search.",
  },
  {
    title: "Outside the scope",
    text: "Incidental AI mentions, unrelated acronym matches, routine use of technology, and general category relevance without a supported material AI impact do not qualify. A related-bill link or subject tag alone is insufficient. Omnibus bills require a specific AI-impacting provision and citation. Drafts, other Congresses, and non-bill measures are outside this dataset. Unresolved AI-impact claims stay deferred.",
  },
];

export const candidateReviewSteps = [
  "Confirm the Congress, chamber, bill number, and official title. Check whether that bill is already tracked.",
  "Read the relevant operative provisions and latest available CRS summary. Identify what the bill actually changes and how that change materially affects AI; a keyword match is only a discovery lead.",
  "Record the applicable Atlas focus area, an official provision or summary citation, and a concrete AI-impact rationale. Apply the same standard to every category, chamber, and companion. For omnibus bills, cite the AI-impacting section rather than treating the entire bill as AI policy.",
  "Choose Include, Exclude, or Defer. Before publication, complete the official facts, research summary, focus areas, and a separate SIIA engagement check.",
];

export function scopeMarkup() {
  return `<dl class="scope-rules">${scopeCriteria.map((rule) => `<div><dt>${esc(rule.title)}</dt><dd>${esc(rule.text)}</dd></div>`).join("")}</dl>`;
}
