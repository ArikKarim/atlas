import { readFileSync } from "node:fs";

// Keep source-grounded findings separate from discovery's keyword heuristics.
export const materialReview = JSON.parse(readFileSync(new URL('../data/material-impact-review.json', import.meta.url), 'utf8'));
export function currentMaterialReview(candidate) {
  const review = materialReview.records[candidate.id];
  if (!review || review.title !== candidate.title) return null;
  if ((candidate.latestAction?.date || '') !== (review.latestActionAtReview?.date || '') ||
      (candidate.latestAction?.text || '') !== (review.latestActionAtReview?.text || '') ||
      (candidate.summaryDate || '') !== review.summaryDateAtReview) return null;
  return review;
}

// Category leads use the existing taxonomy; they are not final focus assignments.
export const focusDefinitions = JSON.parse(readFileSync(new URL("../public/research.json", import.meta.url), "utf8")).definitions;
export const categoryRules = [
  ["AI Economy, Competition & Innovation", /\b(?:antitrust|competition|monopol(?:y|ies|ization)|market power|mergers?|collusion|price[- ]fixing|AI innovation|AI investment)\b/i],
  ["AI Regulation & Governance", /\b(?:artificial intelligence|AI|machine learning|neural networks?|AI governance|AI liability|AI preemption|regulatory sandbox)\b/i],
  ["Children & Youth", /\b(?:online child(?:ren)?|children.{0,25}online|youth.{0,25}online|parental controls?|age assurance|age verification|chatbots?.{0,30}(?:children|minors))\b/i],
  ["Cybersecurity", /\b(?:cybersecurity|cyber[- ]?security|cyberattacks?|cyber defen[cs]e|ransomware|computer security|information security|security breaches?|vulnerability disclosure)\b/i],
  ["Data Centers, Energy & Infrastructure", /\b(?:data cent(?:er|re)s?|cloud computing|computational (?:resources|infrastructure)|compute infrastructure|high[- ]performance comput(?:ing|ers)|electric(?:ity|al)? grid|power grid|transmission (?:lines?|capacity|infrastructure)|large[- ]load customers?|energy infrastructure)\b/i],
  ["Digital Assets & Financial Regulation", /\b(?:digital assets?|digital commodit(?:y|ies)|cryptocurrenc(?:y|ies)|stablecoins?|central bank digital currenc(?:y|ies))\b/i],
  ["Education, Workforce & Literacy", /\b(?:AI literacy|AI workforce|AI training|AI education|artificial intelligence.{0,35}(?:education|training|workforce)|(?:education|training|workforce).{0,35}artificial intelligence|algorithmic management)\b/i],
  ["Fraud & Scams", /\b(?:online fraud|digital fraud|cybercrime|cyber fraud|AI fraud|AI scams?|deepfake fraud|impersonation scams?)\b/i],
  ["Frontier AI Safety & Security", /\b(?:frontier AI|advanced AI|AI safety|model evaluations?|systemic AI risk|AI security|AI emergency)\b/i],
  ["Government & Public-Sector AI", /\b(?:government AI|agency AI|federal AI|AI procurement|AI adoption|DeepSeek|adversarial AI)\b/i],
  ["Intellectual Property", /\b(?:copyright|patents?|intellectual property|training[- ]data rights|digital replicas?)\b/i],
  ["National Security & Defense", /\b(?:military AI|defense AI|AI defense|autonomous weapons?|artificial intelligence.{0,40}(?:defense|national security)|(?:defense|national security).{0,40}artificial intelligence|emerging technolog(?:y|ies))\b/i],
  ["Online Speech & Platform Governance", /\b(?:algorithms?|algorithmic|recommender systems?|recommendation systems?|social media|online safety|digital safety|online platforms?|section 230|internet safety|online speech|platform governance|AI censorship)\b/i],
  ["Privacy & Data Governance", /\b(?:privacy|personal data|data protection|data brokers?|biometric|facial recognition|data stewardship|data interoperability)\b/i],
  ["Quantum Technology", /\bquantum\b/i],
  ["Sector-Specific AI", /\b(?:chatbots?|AI systems?|AI applications?|health AI|medical AI|AI health|AI agriculture|AI weather|AI courts?)\b/i],
  ["Semiconductors & Advanced Tech", /\b(?:semiconductors?|microelectronics|chips?|integrated circuits?|GPUs?|graphics processing units?|advanced computing)\b/i],
  ["Standards, Testing & Research", /\b(?:AI research|AI standards|AI testing|AI testbeds?|AI benchmark|AI risk management|artificial intelligence.{0,30}(?:research|standards|testing))\b/i],
  ["Synthetic Media & Content", /\b(?:deep ?fakes?|generative|digital replicas?|synthetic media|AI-generated|content provenance|intimate visual depictions?)\b/i],
  ["Telecommunications & Connectivity", /\b(?:telecommunications?|broadband|wireless|spectrum|Wi-Fi|communications technolog(?:y|ies))\b/i],
  ["Trade & Export Controls", /\b(?:export controls?|export restrictions?|export licensing|Export Control Reform|technology transfer)\b/i],
  ["Transparency & Accountability", /\b(?:AI transparency|AI accountability|AI disclosure|AI audits?|AI impact assessments?|AI whistleblowers?|automated decision(?:making|[- ]making)?)\b/i],
];
export const reviewGroups = ["AI policy / impact evidence", "AI impact needs verification", "Incidental or unsupported match", "Unrelated acronym"];
export const scopeVersion = "material-ai-impact-v1";
export function canonicalEvidence(evidence) {
  const names = {
    "AI & automation": "AI Regulation & Governance",
    "Algorithms & platforms": "Online Speech & Platform Governance",
    "Data centers & compute": "Data Centers, Energy & Infrastructure",
    "Energy & grid": "Data Centers, Energy & Infrastructure",
    "Quantum technology": "Quantum Technology",
    "Privacy & data governance": "Privacy & Data Governance",
    "Digital competition & antitrust": "AI Economy, Competition & Innovation",
  };
  return evidence.map(item => ({ ...item, area: item.area === "Semiconductors & export controls"
    ? (/export/i.test(item.term) ? "Trade & Export Controls" : "Semiconductors & Advanced Tech")
    : names[item.area] || item.area }));
}
const ai = /\b(?:artificial intelligence|AI|machine learning|deep\s?fakes?|chatbots?|automated decision(?:making|[- ]making)?|digital replicas?|neural networks?|DeepSeek)\b/i;
const mechanism = /\b(?:require[sd]?|prohibit[sd]?|restrict[sd]?|regulat(?:es?|ion)|establish(?:es)?|fund[sd]?|appropriat(?:es?|ion)|authoriz(?:es?|ation)|direct[sd]?|protect[sd]?|ban[sd]?|disclos(?:es?|ure)|liability|safeguards?|rights|standards?|govern(?:s|ance)?|develop(?:s|ment)?|deploy(?:s|ment)?)\b/i;
const incidental = /\b(?:findings?|mentions?|for example|such as|including|may (?:use|include)|could (?:use|include))\b/i;
const clean = value => String(value || "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();

export function assessCandidate(candidate) {
  const title = clean(candidate.title), summary = clean(candidate.summary);
  const acronym = /\bAI\s*\/\s*AN\b|\bAccelerating Innovation\s*\(AI\)/i.test(title);
  const subjectTitle = title.replace(/\bAI\s*\/\s*AN\b/gi, "").replace(/\bAccelerating Innovation\s*\(AI\)/gi, "Accelerating Innovation");
  const purpose = summary.match(/\bThis (?:bill|act)\b[^.!?]{0,800}/i)?.[0] || "";
  const focusAreas = categoryRules.filter(([, pattern]) => pattern.test(subjectTitle + " " + purpose)).map(([area]) => area);
  const result = (reviewGroup, rationale, basis, excerpt) => ({ scopeVersion, reviewGroup, focusAreas, rationale, basis, excerpt });
  if (/\b(?:appropriations|reconciliation|National Defense Authorization Act)\b/i.test(title) || /\bTITLE [IVX]+--/.test(summary))
    return result(reviewGroups[1], "Omnibus measure: cite a specific current section and explain its material AI impact. A keyword or related-bill link is insufficient.", "title / summary", title);
  if (ai.test(subjectTitle)) return result(reviewGroups[0], "The title identifies AI as a policy subject. Verify the operative provisions and document material AI impact before inclusion.", "title", title);
  const impactSentence = summary.match(/[^.!?]+[.!?]?/g)?.find(sentence => ai.test(sentence) && mechanism.test(sentence) && !incidental.test(sentence));
  if (impactSentence) return result(reviewGroups[0], "The latest available summary describes an AI-related policy mechanism. Verify the cited current provision and material AI impact; this is not an inclusion decision.", "latest summary", impactSentence.trim());
  if (acronym) return result(reviewGroups[3], "AI in the title has an unrelated expansion, and the available summary does not establish a material AI impact.", "title", title);
  if (focusAreas.length) return result(reviewGroups[1], "Potential relevance to existing Atlas categories, but material AI impact is not established. Supply a concrete provision-to-AI impact rationale and official citation; category membership alone does not qualify.", "title / latest summary purpose", purpose || title);
  return result(reviewGroups[2], "The available title and latest summary do not establish a substantive AI impact. Incidental mentions, routine technology use, historical matches, and related-bill links do not qualify by themselves.", "title / latest summary purpose", purpose || title);
}

export function screenReport(report, now = new Date().toISOString()) {
  for (const candidate of report.candidates) {
    candidate.evidence = canonicalEvidence(candidate.evidence || []);
    candidate.automaticScopeReview = assessCandidate(candidate);
    const review = currentMaterialReview(candidate);
    candidate.materialImpactReview = review;
    candidate.scopeReview = review ? {
      scopeVersion: 'material-ai-impact-reviewed-v1',
      reviewGroup: review.decision === 'include' ? reviewGroups[0] : review.decision === 'defer' ? reviewGroups[1] : candidate.automaticScopeReview.reviewGroup === reviewGroups[3] ? reviewGroups[3] : reviewGroups[2],
      focusAreas: review.focusAreas.length ? review.focusAreas : candidate.automaticScopeReview.focusAreas,
      rationale: review.rationale,
      basis: 'Official-source review · ' + review.decision + ' · ' + (review.source.version || 'text unavailable'),
      excerpt: review.sections.map(s => s.heading + ': ' + s.excerpt).join('\n\n'),
    } : candidate.automaticScopeReview;
    candidate.reviewGroup = candidate.scopeReview.reviewGroup;
    candidate.areas = candidate.scopeReview.focusAreas;
  }
  report.candidates.sort((a, b) => reviewGroups.indexOf(a.reviewGroup) - reviewGroups.indexOf(b.reviewGroup) || a.id.localeCompare(b.id, "en", { numeric: true }));
  report.scopeVersion = scopeVersion;
  report.scopeScreenedAt = now;
  report.focusDefinitions = focusDefinitions;
  report.materialImpactReview = {
    reviewedAt: materialReview.reviewedAt,
    counts: report.candidates.filter(b => b.materialImpactReview).reduce((counts, b) => {
      const decision = b.materialImpactReview.decision;
      counts[decision] = (counts[decision] || 0) + 1;
      return counts;
    }, {}),
    backgroundSources: materialReview.backgroundSources,
  };
  return report;
}
