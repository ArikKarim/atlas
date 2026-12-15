import { proposals } from "../public/proposals.js";

const key = value => String(value || "").toLowerCase()
  .replace(/\b(the|of|20\d\d)\b/g, " ").replace(/[^a-z0-9]+/g, " ").trim();

export function reviewProposals(bills) {
  const matches = [];
  for (const proposal of proposals) {
    const keys = [proposal.title, proposal.aliases].filter(Boolean).map(key);
    for (const bill of bills) {
      const title = key(bill.title);
      if (!bill.id || !keys.some(k => (" " + title + " ").includes(" " + k + " "))) continue;
      matches.push({proposal: proposal.title, id: bill.id, title: bill.title});
    }
  }
  return matches;
}
