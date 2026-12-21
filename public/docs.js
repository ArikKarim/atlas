import { pageUrl } from "./routes.js";
import { escapeHtml as esc, reviewedDate } from "./format.js";
import { scopeMarkup, candidateReviewSteps } from "./scope.js";
import { referenceSection } from "./reference.js";

export const docsSections = [
  ["overview", "What is Atlas?"],
  ["updates", "How does Atlas stay up to date?"],
  ["scope", "Which federal bills are included?"],
  ["focus", "What are focus areas?"],
  ["engagement", "What do SIIA engagement labels mean?"],
  ["data", "How are federal bills counted?"],
  ["states", "How does state tracking work?"],
];

export function docsPage({ research = {}, sourceDates = {} } = {}) {
  const bodies = [
    `<p>Atlas tracks AI policy in the 119th Congress and technology legislation across all 50 states.</p><div class="docs-features"><div><h3>Federal</h3><p>Search individual bills in the <a href="${pageUrl("federal")}">Federal Tracker</a>. Use <a href="${pageUrl("trends")}">Federal Trends</a> to explore sponsorship, introductions and SIIA engagement, or export a chart.</p><h3>Discussion drafts and announcements</h3><p><a href="${pageUrl("federal", {view:"proposals"})}">Drafts and proposals</a> lists public legislative text and separately labeled announcements from congressional offices. Policy frameworks and outlines alone are excluded. Drafts with published text appear first, newest to oldest, followed by announcements. Filter by status or release date, and use Permalink to share one entry. Drafts and announcements are excluded from bill counts, companion families and trends.</p><p>During discovery, Atlas compares titles and aliases with numbered bills. Editors review possible matches in the candidate report, verify the sponsors and text, then move confirmed introductions to the bill tracker. A title match alone does not change a record.</p></div><div><h3>State</h3><p>Select a state in the <a href="${pageUrl("state")}">State Tracker</a> to see its legislative profile. Use <a href="${pageUrl("state-trends")}">State Trends</a> to rank states by topic and compare introduced bills with enacted laws.</p></div></div>`,
    `<div class="reference-table-wrap" role="region" aria-label="Update process" tabindex="0"><table class="reference-table"><thead><tr><th scope="col">Source or process</th><th scope="col">Updates</th></tr></thead><tbody><tr><th scope="row">Congress.gov</th><td>Bill records and action histories refresh daily. Atlas checks the Congress, bill type, number, and title.</td></tr><tr><th scope="row">Bill records checked</th><td>${reviewedDate(sourceDates.records)}</td></tr><tr><th scope="row">Action histories checked</th><td>${reviewedDate(sourceDates.actions)}</td></tr><tr><th scope="row">State workbook imported</th><td>Dec 8, 2026</td></tr><tr><th scope="row">Research review</th><td>GovInfo discovery checks new introductions every six hours. Editors approve entries from the <a href="https://github.com/ArikKarim/atlas/blob/main/data/intake/REVIEW.md">federal review queue</a> after checking the cited provision, summary, and focus areas. SIIA engagement is reviewed separately.</td></tr><tr><th scope="row">Validation</th><td>Codex assists with source checks and classification. Tests compare chart and export counts with the tracker.</td></tr></tbody></table></div><p class="docs-note">See bill details for individual review dates and the <a href="${pageUrl("changelog")}">Changelog</a> for site updates.</p>`,
    `<p>The Federal Tracker covers introduced House and Senate bills in the 119th Congress (2025–2026), including direct AI policy and selected adjacent technology policy. SIIA engagement is not required for inclusion.</p>${scopeMarkup()}<details class="docs-subsection docs-disclosure"><summary><h3>3.1. How are candidates reviewed?</h3><svg class="docs-definition-chevron" viewBox="0 0 20 20" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="m6 8 4 4 4-4"/></svg></summary><ol>${candidateReviewSteps.map((step) => `<li>${esc(step)}</li>`).join("")}</ol><p>Discovery groups and keyword matches are leads, not inclusion decisions. Each related or companion bill is reviewed independently.</p></details>`,
    `<p>Focus areas are topic labels that make bills easier to filter and compare. They describe the main policy questions a bill addresses and are separate from Congress.gov’s subject tags.</p><div class="reference-table-wrap" role="region" aria-label="Focus-area labels" tabindex="0"><table class="reference-table"><thead><tr><th scope="col">Label</th><th scope="col">Meaning</th></tr></thead><tbody><tr><th scope="row">Primary focus</th><td>The bill’s main policy subject and operative mechanism. Each bill has one primary focus area.</td></tr><tr><th scope="row">Secondary focus</th><td>One distinct, substantial additional subject. This label is optional.</td></tr></tbody></table></div><div class="docs-example"><h3>Example: semiconductor export restrictions</h3><p><strong>Primary:</strong> Trade &amp; Export Controls<br><strong>Secondary:</strong> Semiconductors &amp; Advanced Tech</p></div><details class="docs-subsection docs-disclosure"><summary><h3>4.1. How are labels assigned?</h3><svg class="docs-definition-chevron" viewBox="0 0 20 20" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="m6 8 4 4 4-4"/></svg></summary><ul><li>Review official bill text and available Congressional Research Service (CRS) summaries, rather than relying on a nickname or committee referral.</li><li>Choose the strongest policy subject; add a secondary label only for a material additional subject.</li><li>Keep companion labels consistent when provisions match. Record sources and reasons for changes, and revisit labels after material amendments.</li></ul></details><details class="docs-subsection docs-disclosure docs-definitions"><summary><h3>4.2. What does each focus area cover?</h3><svg class="docs-definition-chevron" viewBox="0 0 20 20" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="m6 8 4 4 4-4"/></svg></summary><div class="reference-table-wrap" role="region" aria-label="Focus-area definitions" tabindex="0"><table class="reference-table"><thead><tr><th scope="col">Focus area</th><th scope="col">Definition</th></tr></thead><tbody>${Object.entries(
      research.definitions || {},
    )
      .map(
        ([title, text]) =>
          `<tr><th scope="row">${esc(title)}</th><td>${esc(text)}</td></tr>`,
      )
      .join("")}</tbody></table></div></details>`,
    `<p>Engagement labels describe documented SIIA activity on a particular bill. They are separate from the bill’s scope, focus areas, and legislative status.</p><div class="reference-table-wrap" role="region" aria-label="SIIA engagement labels" tabindex="0"><table class="reference-table"><thead><tr><th scope="col">Label</th><th scope="col">Meaning</th></tr></thead><tbody><tr><th scope="row"><span class="tag green">Endorsed</span></th><td>SIIA has expressly supported the bill, its passage, or its enactment in a letter, statement, or other documented policy material.</td></tr><tr><th scope="row"><span class="tag amber">Engaged, not endorsed</span></th><td>SIIA has engaged on the bill without established support for it as a whole. Activity can include disclosed lobbying, analysis, recommendations, proposed changes, criticism, or opposition. This label does not imply support.</td></tr></tbody></table></div><p><strong>No engagement recorded</strong> means no verified engagement record is available in Atlas’s sources. Labels link to public SIIA material when available and are checked separately for each bill version. A lobbying disclosure establishes activity, not endorsement. Older-Congress positions and support for a provision embedded in another bill are not automatically transferred to that bill.</p>`,
    `<div class="reference-table-wrap" role="region" aria-label="Sources and counting" tabindex="0"><table class="reference-table"><thead><tr><th scope="col">Topic</th><th scope="col">Source or rule</th></tr></thead><tbody><tr><th scope="row">Official sources</th><td>Congress.gov supplies legislative facts and action histories. GovInfo provides official bill text. SIIA materials support engagement labels.</td></tr><tr><th scope="row">Bill counts</th><td>Each House or Senate bill counts once. Companion-only entries link to Congress.gov. They count toward family gaps and establish coverage for the tracked bill, while bill and sponsor totals count only independently tracked records. Companion charts group related versions; each version retains its own sponsor, status, and engagement record.</td></tr><tr><th scope="row">Focus-area counts</th><td>The Trends focus-area chart uses primary labels. Tracker filters can match either primary or secondary labels. A primary–secondary pair counts once per bill.</td></tr><tr><th scope="row">Charts and exports</th><td>Trends uses the published dataset or selected chamber. Shared charts and exported files use the same underlying counts.</td></tr><tr><th scope="row">Discovery coverage</th><td>Candidate discovery searches titles, available CRS summaries, and related-bill links. It does not search every bill’s full text, so the review queue is not a definitive count of all AI legislation.</td></tr></tbody></table></div><p class="docs-sources"><a href="https://www.congress.gov/" target="_blank" rel="noopener noreferrer">Congress.gov</a><a href="https://www.govinfo.gov/" target="_blank" rel="noopener noreferrer">GovInfo</a><a href="https://www.siia.net/" target="_blank" rel="noopener noreferrer">SIIA</a></p>`,
    `<p>The <a href="${pageUrl("state")}">State Tracker</a> maps counts from the 2026 workbook’s “State by State” worksheet. Choose a policy topic and measure, then select a state on the map or in the jurisdiction menu. Its profile shows totals, topic counts and any officials listed in the workbook.</p><p>The enactment rate divides enacted laws by introduced bills. The AI share divides introduced AI bills by all introduced bills. A dash marks a rate with no denominator.</p><p><a href="${pageUrl("state-trends")}">State Trends</a> ranks the top ten states for your filters. Expand the comparison table for all 50 states. Choose Share on any chart to copy its link and selected filters or download a PNG, SVG, or CSV. State by State supplies AI and chatbot totals, rates and state coverage for the map and charts. Raw Data supplies other topics, including the narrower Social Media/Covered platform category. Original worksheet tables show why AI totals differ (682 versus 696 introductions) and chatbot totals differ (201 versus 212). Analysis Dashboard supplies subcategories and trifectas. For Provenance, Raw Data and Analysis agree on four enactments out of 17, while the dashboard lists two. Maryland-style data minimization has 64 introductions and zero enactments in the dashboard. Dashes identify unavailable values, including broken California/NY Model formulas. The import date identifies the workbook edition, not the last legislative action. A bill may cover several topics, so adding topic counts can count a bill more than once.</p>`,
  ];
  return `<section class="page-heading docs-heading"><h1>Documentation</h1></section><div class="docs-layout"><nav class="docs-nav" aria-label="Documentation sections"><span class="docs-nav-label">Sections</span><div class="docs-nav-list">${docsSections.map(([id, title], index) => `<a href="${pageUrl("docs", {section:id})}" data-doc-link="${id}"><span class="docs-question-number">${index + 1}.</span><span>${esc(title)}</span></a>`).join("")}</div></nav><article class="docs-content" aria-label="Atlas documentation">${docsSections.map(([id, title], index) => referenceSection({ id: "docs-" + id, title: index + 1 + ". " + title, body: bodies[index], attributes: 'data-doc-section="' + id + '"', className: "docs-question" })).join("")}</article></div>`;
}

export function activeSectionId(positions, offset = 96, atBottom = false) {
  if (!positions.length) return "";
  if (atBottom) return positions.at(-1).id;
  return (
    positions.filter((section) => section.top <= offset).at(-1)?.id ||
    positions[0].id
  );
}

export function mountDocs(root, initialSection) {
  const nav = root.querySelector(".docs-nav"),
    list = nav.querySelector(".docs-nav-list");
  const sections = [...root.querySelectorAll("[data-doc-section]")];
  const links = [...nav.querySelectorAll("[data-doc-link]")];
  let frame = null,
    current = "";
  const activate = (id) => {
    if (id === current) return;
    current = id;
    for (const link of links) {
      if (link.dataset.docLink === id)
        link.setAttribute("aria-current", "location");
      else link.removeAttribute("aria-current");
    }
    if (window.innerWidth <= 760) {
      const link = links.find((link) => link.dataset.docLink === id);
      if (link)
        list.scrollTo({
          left: Math.max(
            0,
            link.offsetLeft - list.clientWidth / 2 + link.offsetWidth / 2,
          ),
          behavior: "smooth",
        });
    }
  };
  const update = () => {
    frame = null;
    // Track the reading area, rather than waiting for a heading to reach the top edge.
    const readingLine = Math.max(
      Math.min(220, window.innerHeight * 0.28),
      window.innerWidth <= 760 ? nav.getBoundingClientRect().bottom + 24 : 96,
    );
    activate(
      activeSectionId(
        sections.map((section) => ({
          id: section.dataset.docSection,
          top: section.getBoundingClientRect().top,
        })),
        readingLine,
        window.scrollY + window.innerHeight >=
          document.documentElement.scrollHeight - 4,
      ),
    );
  };
  const schedule = () => {
    if (frame === null) frame = requestAnimationFrame(update);
  };
  const click = (event) => {
    const link = event.target.closest("[data-doc-link]");
    if (
      !link ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey ||
      event.altKey
    )
      return;
    event.preventDefault();
    const id = link.dataset.docLink;
    history.pushState(null, "", pageUrl("docs", {section:id}));
    activate(id);
    const target = root.querySelector("#docs-" + id);
    target.scrollIntoView({
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "auto"
        : "smooth",
      block: "start",
    });
  };
  nav.addEventListener("click", click);
  window.addEventListener("scroll", schedule, { passive: true });
  window.addEventListener("resize", schedule);
  const observer = new ResizeObserver(schedule);
  for (const section of sections) observer.observe(section);
  // Toggle does not bubble; capture it so every disclosure triggers a fresh measurement.
  root.addEventListener("toggle", schedule, true);
  if (initialSection) {
    const target = root.querySelector("#docs-" + initialSection);
    if (target) {
      target.scrollIntoView({ block: "start" });
    }
  }
  update();
  return () => {
    nav.removeEventListener("click", click);
    window.removeEventListener("scroll", schedule);
    window.removeEventListener("resize", schedule);
    root.removeEventListener("toggle", schedule, true);
    observer.disconnect();
    if (frame !== null) cancelAnimationFrame(frame);
  };
}
