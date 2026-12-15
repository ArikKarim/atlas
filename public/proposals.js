const frontier = "Frontier AI Safety & Security";
const governance = "AI Regulation & Governance";

export const proposals = [
  {
    id: "DD-119-005",
    title: "Frontier Model Visibility Act",
    stage: "Announced",
    released: "2026-12-14",
    chamber: "Senate",
    sponsors: [["Jim Banks", "R-IN"], ["Andy Kim", "D-NJ"]],
    primary: frontier,
    secondary: "National Security & Defense",
    summary: "Banks and Kim announced plans to require developers to share information with the federal government about frontier models’ emerging national security capabilities, including cybersecurity.",
    source: "https://www.banks.senate.gov/news/press-releases/sen-banks-kim-introduce-bill-to-improve-visibility-into-frontier-models/",
  },
  {
    id: "DD-119-004",
    title: "SAFE AI Act",
    aliases: "Safe and Accountable Federal Evaluations of Artificial Intelligence Act",
    stage: "Discussion draft",
    released: "2026-12-02",
    chamber: "House",
    sponsors: [["Sara Jacobs", "D-CA"], ["Celeste Maloy", "R-UT"], ["Don Beyer", "D-VA"]],
    primary: frontier,
    secondary: "Standards, Testing & Research",
    summary: "Would set federal safety requirements for frontier AI developers, require safeguards to keep systems under human control and allow federal examiners to verify compliance.",
    announcement: "https://sarajacobs.house.gov/news/press-releases/reps-sara-jacobs-celeste-maloy-don-beyer-release-discussion-draft-text-of-bold-bipartisan-ai-safety-legislation",
    source: "https://sarajacobs.house.gov/imo/media/doc/safe_ai_act.pdf",
  },
  {
    id: "DD-119-007",
    title: "Real-Time Regulatory Study Act of 2026",
    aliases: "Real Time Regulatory Study Act",
    stage: "Discussion draft",
    released: "2026-11-05",
    chamber: "House",
    sponsors: [["Bill Foster", "D-IL"]],
    primary: "Sector-Specific AI",
    secondary: "Standards, Testing & Research",
    summary: "Would direct the Federal Reserve to develop and publish open-source software to test whether real-time reporting can reduce compliance costs and help regulators monitor financial institutions.",
    textUrl: "https://foster.house.gov/sites/evo-subsites/foster-evo.house.gov/files/evo-media-document/foster_111_xml.pdf",
    source: "https://foster.house.gov/media/press-releases/rep-foster-unveils-discussion-draft-legislation-modernize-financial-regulatory",
  },
  {
    id: "DD-119-003",
    title: "PATIENT AI Act",
    stage: "Discussion draft",
    released: "2026-10-29",
    chamber: "Senate",
    sponsors: [["Bill Cassidy", "R-LA"]],
    primary: "Sector-Specific AI",
    secondary: "Privacy & Data Governance",
    summary: "Would expand access to AI in health care and direct HHS to issue guidance on protecting patient privacy and security when deploying AI.",
    announcement: "https://www.help.senate.gov/rep/newsroom/press/chairman-cassidy-unveils-discussion-draft-to-expand-access-to-ai-in-health-care-improve-care-for-patients",
    source: "https://www.help.senate.gov/imo/media/doc/PATIENT%20AI%20Act%20Discussion%20Draft.pdf",
  },
  {
    id: "DD-119-006",
    title: "Clear Liability for Artificial Intelligence Misconduct (CLAIM) Act",
    aliases: "CLAIM Act",
    stage: "Discussion draft",
    released: "2026-10-07",
    chamber: "House",
    sponsors: [["Lori Trahan", "D-MA"]],
    primary: governance,
    secondary: "Transparency & Accountability",
    summary: "Would let people harmed by AI agents sue developers for conduct that would be unlawful if a person carried it out.",
    announcement: "https://trahan.house.gov/news/documentsingle.aspx?documentid=3861",
    source: "https://trahan.house.gov/uploadedfiles/claim_act_final.pdf",
  },
  {
    id: "DD-119-001",
    title: "Great American Artificial Intelligence Act of 2026",
    aliases: "Great American AI Act",
    stage: "Discussion draft",
    released: "2026-06-04",
    chamber: "House",
    sponsors: [["Jay Obernolte", "R-CA"], ["Lori Trahan", "D-MA"]],
    primary: governance,
    secondary: "Standards, Testing & Research",
    summary: "Proposes a federal framework for AI governance, including a role for the Center for AI Standards and Innovation (CAISI) in developing standards and evaluating AI systems.",
    source: "https://trahan.house.gov/uploadedfiles/the_great_american_ai_act_discussion_draft.pdf",
  },
].map(({ sponsors, ...record }) => ({
  ...record,
  textUrl: record.textUrl || (record.source.endsWith(".pdf") ? record.source : ""),
  announcement: record.announcement || (record.source.endsWith(".pdf") ? "" : record.source),
  source: record.textUrl || record.source,
  originalTitle: [record.aliases, record.stage].filter(Boolean).join(" "),
  lastActionDate: record.released,
  sponsor: sponsors.map(([name, partyState]) =>
    `${name.split(" ").at(-1)} (${partyState})`
  ).join("; "),
  congressData: { sponsorNames: sponsors.map(([name]) => name) },
}));

export const proposalStages = ["Discussion draft", "Announced"];

export function draftOrder(a, b) {
  return Number(Boolean(b.textUrl)) - Number(Boolean(a.textUrl))
    || b.released.localeCompare(a.released)
    || a.title.localeCompare(b.title);
}
