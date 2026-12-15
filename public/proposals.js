const frontier = "Frontier AI Safety & Security";
const governance = "AI Regulation & Governance";

export const proposals = [
  {
    id: "DD-119-005",
    title: "Frontier Model Visibility Act",
    stage: "Announced",
    released: "2026-12-14",
    chamber: "Senate",
    sponsor: "Jim Banks; Andy Kim",
    primary: frontier,
    secondary: "National Security & Defense",
    summary: "Banks and Kim announced plans to require developers to share information with the federal government about frontier models’ emerging national security capabilities, including cybersecurity.",
    source: "https://www.banks.senate.gov/news/press-releases/sen-banks-kim-introduce-bill-to-improve-visibility-into-frontier-models/",
  },
  {
    id: "DD-119-004",
    title: "SAFE AI Act",
    stage: "Discussion draft",
    released: "2026-12-02",
    chamber: "House",
    sponsor: "Sara Jacobs; Celeste Maloy; Don Beyer",
    primary: frontier,
    secondary: "Standards, Testing & Research",
    summary: "Would set federal safety requirements for frontier AI developers, require safeguards to keep systems under human control and allow federal examiners to verify compliance.",
    source: "https://sarajacobs.house.gov/imo/media/doc/safe_ai_act.pdf",
  },
  {
    id: "DD-119-003",
    title: "PATIENT AI Act",
    stage: "Discussion draft",
    released: "2026-10-29",
    chamber: "Senate",
    sponsor: "Bill Cassidy",
    primary: "Sector-Specific AI",
    secondary: "Privacy & Data Governance",
    summary: "Would expand access to AI in health care and direct HHS to issue guidance on protecting patient privacy and security when deploying AI.",
    source: "https://www.help.senate.gov/imo/media/doc/PATIENT%20AI%20Act%20Discussion%20Draft.pdf",
  },
  {
    id: "DD-119-001",
    title: "Great American Artificial Intelligence Act of 2026",
    aliases: "Great American AI Act",
    stage: "Discussion draft",
    released: "2026-06-04",
    chamber: "House",
    sponsor: "Jay Obernolte; Lori Trahan",
    primary: governance,
    secondary: "Standards, Testing & Research",
    summary: "Proposes a federal framework for AI governance, including a role for the Center for AI Standards and Innovation (CAISI) in developing standards and evaluating AI systems.",
    source: "https://trahan.house.gov/uploadedfiles/the_great_american_ai_act_discussion_draft.pdf",
  },
].map(record => ({
  ...record,
  originalTitle: [record.aliases, record.stage].filter(Boolean).join(" "),
  lastActionDate: record.released,
  congressData: { sponsorNames: record.sponsor.split("; ") },
}));

export const proposalStages = [...new Set(proposals.map(p => p.stage))];
