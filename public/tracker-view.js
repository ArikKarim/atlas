import { copyLink } from "./copy-link.js";
import { billUrl } from "./routes.js";
import { proposals, proposalStages, draftOrder } from "./proposals.js";
import {
  matchingBills,
  sortedBills,
  trackerHash,
  familyMatches,
  stages,
  sortOptions,
  billColumns,
} from "./explore.js";
import { escapeHtml as esc, formatDate as day } from "./format.js";
import { csv } from "./model.js";
import { saveFile } from "./download.js";
const options = (items, value) =>
  items
    .map(
      ([v, label]) =>
        `<option value="${esc(v)}"${String(value || "") === String(v) ? " selected" : ""}>${esc(label)}</option>`,
    )
    .join("");
const chevron = (id, label, paths, disabled) =>
  `<button type="button" class="plain page-arrow" id="${id}" aria-label="${label}" title="${label}"${disabled ? " disabled" : ""}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths}"/></svg></button>`;
export function renderTracker({
  main,
  bills,
  families,
  filters: initial = {},
  page: initialPage = 1,
  badge,
  onState,
  onChart,
  preserveInitialUrl = false,
}) {
  let filters = { ...initial },
    page = initialPage;
  const drafts = filters.view === "proposals";
  const records = drafts ? proposals : bills;
  const changeView = (view, selection = {}) => {
    const next = { size: filters.size, ...selection, view };
    history.pushState(null, "", trackerHash(next));
    renderTracker({ main, bills, families, filters: next, badge, onState, onChart });
  };
  const topics = [
    ...new Set(records.flatMap((b) => [b.primary, b.secondary]).filter(Boolean)),
  ].sort();
  const filterLabel = (id, label, choices) =>
    `<label>${label}<select id="${id}" aria-label="${label}">${options(choices, filters[id])}</select></label>`;
  main.innerHTML = `<section class="page-heading"><div><h1>${drafts ? "Discussion drafts & proposals" : "119th Congress AI bills"}</h1><p>${drafts ? `2025–2026 · ${proposals.length} proposals` : `2025–2026 · ${bills.length} bills · ${bills.filter((b) => b.chamber === "House").length} House · ${bills.filter((b) => b.chamber === "Senate").length} Senate`}</p></div></section><div id="chart-return"></div><form class="toolbar expanded-toolbar" id="filters"><label class="search-field">Search<input aria-label="Search bills, proposals and sponsors" id="search" type="search" placeholder="Bill, proposal, sponsor or text" value="${esc(filters.q)}"></label><button type="button" id="filter-toggle" class="plain" aria-expanded="false" aria-controls="filter-fields tracker-views">Filters (0)</button><div id="filter-fields">${filterLabel(
    "chamber",
    "Chamber",
    [
      ["", "All chambers"],
      ["House", "House"],
      ["Senate", "Senate"],
    ],
  )}${filterLabel("topic", "Focus area", [["", "All focus areas"], ...topics.map((t) => [t, t])])}${filterLabel("sort", "Sort by", drafts ? [["", "Drafts first · newest first"], ["activity", "Newest release"], ["title", "Title A-Z"]] : sortOptions)}<div class="extra-filters">${filterLabel(
    "engagement",
    "SIIA engagement",
    [
      ["", "All records"],
      ["recorded", "Engagement recorded"],
      ["endorsed", "Endorsed"],
      ["engaged", "Engaged, not endorsed"],
      ["unrecorded", "No engagement recorded"],
    ],
  )}${filterLabel("status", "Status", [["", "All stages"], ...(drafts ? proposalStages : stages).map((t) => [t, t])])}${filterLabel(
    "recent",
    drafts ? "Release date" : "Last action",
    [
      ["", "Any date"],
      ["7", "Past 7 days"],
      ["30", "Past 30 days"],
      ["90", "Past 90 days"],
    ],
  )}${drafts ? "" : filterLabel("introducedWithin", "Introduced", [["", "Any date"], ["7", "Past 7 days"], ["30", "Past 30 days"]])}</div></div></form><div class="tracker-tools" id="tracker-views"><div class="saved-views" role="group" aria-label="Quick views"><button class="plain" data-preset="all">All bills</button><button class="plain" id="drafts" aria-pressed="${drafts}">Drafts & proposals (${proposals.length})</button><button class="plain" data-preset="engaged">SIIA engagement</button><button class="plain" data-preset="introduced">Recently introduced</button><button class="plain" data-preset="recent">Recently active</button></div><label>View<select id="record-view" aria-label="Tracker view">${options(
    [
      ["bills", "Bills"],
      ["proposals", "Drafts & proposals"],
      ["families", "Companion families"],
    ],
    filters.view || "bills",
  )}</select></label></div><div id="active-selection"></div><div id="results"></div>`;
  if (drafts) {
    main.querySelector("#engagement").parentElement.hidden = true;
    main.querySelector("#engagement").parentElement.style.display = "none";
  }
  main.querySelector("#drafts").onclick = () => changeView("proposals");
  const toggle = main.querySelector("#filter-toggle");
  toggle.onclick = () => {
    const open = toggle.getAttribute("aria-expanded") !== "true";
    toggle.setAttribute("aria-expanded", String(open));
    main.querySelector("#filters").classList.toggle("filters-open",open);
  };
  const sync = () => {
    const count = Object.entries(filters).filter(([k,v])=>v && !["q","view","size","sort","returnChart","returnChamber"].includes(k)).length;
    toggle.textContent = count ? "Filters (" + count + ")" : "Filters";
    const standard = !drafts && filters.view !== "families" && !filters.q;
    const activePreset = standard && (
      count === 0 ? "all" :
      count !== 1 ? null :
      filters.engagement === "recorded" ? "engaged" :
      filters.introducedWithin === "30" && filters.sort === "newest" ? "introduced" :
      filters.recent === "30" && filters.sort === "activity" ? "recent" : null
    );
    for (const button of main.querySelectorAll("[data-preset]"))
      button.setAttribute("aria-pressed", String(button.dataset.preset === activePreset));
    onState(filters, page);
    if (!preserveInitialUrl) history.replaceState(null, "", trackerHash(filters, page));
    preserveInitialUrl = false;
  };
  const exportCsv = (rows) =>
    saveFile(
      "atlas-119th-congress.csv",
      csv(drafts ? rows : rows.map(b => ({ ...b,
        companionIds: (b.companions || []).map(c => c.id).join("; "),
      })), drafts ? ["title", "stage", "released", "chamber", "sponsor", "primary", "secondary", "summary", "source", "announcement"] : [
        "id",
        "title",
        "chamber",
        "stage",
        "lastActionDate",
        "primary",
        "secondary",
        "sponsor",
        "cosponsors",
        "cosponsorCount",
        "introduced",
        "action",
        "summary",
        "engagement",
        "companionIds",
      ]),
      "text/csv;charset=utf-8",
    );
  function renderResults() {
    const matchesView = matchingBills(records, filters),
      rows = drafts && !filters.sort ? matchesView.sort(draftOrder) : sortedBills(matchesView, filters.sort, filters.q),
      ids = new Set(rows.map((b) => b.id)),
      grouped = families.filter((f) => familyMatches(f, ids, filters.gap)),
      familyView = filters.view === "families",
      items = familyView ? grouped : rows;
    const size =
        filters.size === "all"
          ? Math.max(1, items.length)
          : Number(filters.size || 25),
      pages = Math.max(1, Math.ceil(items.length / size));
    page = Math.min(page, pages);
    const start = (page - 1) * size,
      selected = items.slice(start, start + size),
      active = Object.entries(filters).some(
        ([k, v]) =>
          v &&
          !["sort", "size", "view", "returnChart", "returnChamber"].includes(k),
      );
    sync();
    main.querySelector("#chart-return").innerHTML = filters.returnChart
      ? '<button class="text-button return-chart">Back to chart</button>'
      : "";
    const back = main.querySelector(".return-chart");
    if (back)
      back.onclick = () =>
        onChart(filters.returnChamber || "", filters.returnChart);
    const special = [
      filters.proposal && "Individual proposal · Clear filters to see all",
      filters.month && "Introduced " + filters.month,
      filters.sponsor && "Sponsor: " + filters.sponsor,
      filters.party && "Sponsor party: " + filters.party,
      filters.band && filters.band + " cosponsors",
      filters.companion &&
        (filters.companion === "yes"
          ? "Has a companion"
          : "No tracked companion"),
      filters.pair && "Selected focus-area pair",
      filters.gap && "Introduction gap: " + filters.gap,
      filters.primaryOnly && "Primary focus only",
    ].filter(Boolean);
    main.querySelector("#active-selection").innerHTML = special.length
      ? `<div class="selection-chips" aria-label="Chart selection">${special.map((t) => `<span>${esc(t)}</span>`).join("")}</div>`
      : "";
    const selection = { q: filters.q, chamber: filters.chamber, topic: filters.topic };
    const matches = !drafts && !familyView && filters.q?.trim()
      ? matchingBills(proposals, selection).length : 0;
    if (matches) {
      const link = document.createElement("button");
      link.className = "text-button";
      link.textContent = "View matching drafts & proposals (" + matches + ")";
      link.onclick = () => changeView("proposals", selection);
      main.querySelector("#active-selection").append(link);
    }
    const proposalCard = p => `<article class="family-card">
      <div class="family-heading"><h2>${esc(p.title)}</h2><span><span class="stage-label">${esc(p.stage)}</span> · ${day(p.released)}</span></div>
      <div class="proposal-body">
        <p>${p.chamber} · ${esc(p.sponsor)}</p>
        <div>${esc(p.primary)}${p.secondary ? `<div class="sub">${esc(p.secondary)}</div>` : ""}</div>
        <p>${esc(p.summary)}</p>
        <div class="saved-views">
          ${p.textUrl ? `<a class="text-button" href="${esc(p.textUrl)}" target="_blank" rel="noopener noreferrer">Draft text (PDF) ↗</a>` : ""}
          ${p.announcement ? `<a class="text-button" href="${esc(p.announcement)}" target="_blank" rel="noopener noreferrer">Press release ↗</a>` : ""}
          <a class="text-button" href="${esc(trackerHash({view:"proposals", proposal:p.id}))}">Permalink</a>
        </div>
      </div>
    </article>`;
    const currentSort = filters.sort || "bill-number";
    const header = ({ key, label }) => {
      const ascending = currentSort === key;
      const descending = currentSort === key + "-desc";
      const order = ascending ? "ascending" : descending ? "descending" : "";
      const hint = ascending ? "Sort descending" : "Sort ascending";
      return `<th scope="col"${order ? ` aria-sort="${order}"` : ""}><button type="button" class="column-sort" id="sort-${key}" title="${hint}">${label} <span aria-hidden="true">${ascending ? "↑" : descending ? "↓" : "↕"}</span></button></th>`;
    };
    const cell = (b) =>
      `<tr><td class="id-cell"><a class="bill-number" href="${esc(billUrl(b.id))}" data-bill="${esc(b.id)}">${esc(b.id)}</a><span class="sub">${b.chamber}</span></td><td class="title-cell"><a class="bill-title" href="${esc(billUrl(b.id))}" data-bill="${esc(b.id)}">${esc(b.title)}</a><span class="sub">Introduced ${day(b.introduced)} · ${esc(b.cosponsorCount)} ${Number(b.cosponsorCount) === 1 ? "cosponsor" : "cosponsors"}</span></td><td class="topic-cell">${esc(b.primary)}${b.secondary ? `<div class="sub">${esc(b.secondary)}</div>` : ""}</td><td>${esc(b.sponsor)}</td><td class="action-cell"><span class="stage-label">${esc(b.stage)}</span><div class="sub"><span class="mobile-label">Last action </span>${day(b.lastActionDate)}</div><button class="detail-link" data-bill="${esc(b.id)}" aria-label="Details for ${esc(b.id)}">Details</button></td><td class="engagement-cell">${badge(b)}</td></tr>`;
    const familyCard = (f) => {
      const versions = f.ids
        .map((id) => bills.find((b) => b.id === id) || f.references?.find(r => r.id === id))
        .filter(Boolean);
      return `<section class="family-card"><div class="family-heading"><h2>${esc(f.house.title)}</h2><span>${versions.length} versions · ${f.gap === 0 ? "Same-day introductions" : f.gap + " days between introductions"}</span></div><div class="family-versions">${versions.map((b) => b.tracked ? `<article class="family-version">
          <div class="family-version-top"><span class="chamber-label ${b.chamber.toLowerCase()}">${b.chamber}</span>
          <a class="bill-number" href="${esc(b.url)}" target="_blank" rel="noopener">${esc(b.id)} ↗</a></div>
          <h3>${esc(b.title)}</h3>
          <dl><dt>Introduced</dt><dd>${day(b.introduced)}</dd><dt>Lead sponsor</dt><dd>${esc(b.sponsor)}</dd></dl>
          <p>Companion only · <a href="${esc(b.source)}" target="_blank" rel="noopener">Official source ↗</a></p>
          </article>` : `<article class="family-version"><div class="family-version-top"><span class="chamber-label ${b.chamber.toLowerCase()}">${b.chamber}</span><a class="bill-number" href="${esc(billUrl(b.id))}" data-bill="${esc(b.id)}">${esc(b.id)}</a>${ids.has(b.id) ? '<span class="matches-selection">Matches filters</span>' : ""}</div><h3><a class="bill-title" href="${esc(billUrl(b.id))}" data-bill="${esc(b.id)}">${esc(b.title)}</a></h3><dl><dt>Status</dt><dd>${esc(b.stage)}</dd><dt>Introduced</dt><dd>${day(b.introduced)}</dd><dt>Last action</dt><dd>${day(b.lastActionDate)}</dd><dt>Lead sponsor</dt><dd>${esc(b.sponsor)}</dd><dt>Cosponsors</dt><dd>${esc(b.cosponsorCount)}</dd></dl><p>${badge(b)}</p></article>`).join("")}</div></section>`;
    };
    main.querySelector("#results").innerHTML =
      `<div class="result-line"><span role="status" aria-live="polite"><strong>${items.length}</strong> ${drafts ? (items.length === 1 ? "proposal" : "proposals") : familyView ? "companion " + (items.length === 1 ? "family" : "families") : items.length === 1 ? "bill" : "bills"}${pages > 1 ? " · Showing " + (start + 1) + "–" + Math.min(start + size, items.length) : ""}${familyView ? " · " + grouped.reduce((n, f) => n + f.ids.length, 0) + " versions" : ""}</span><div><button class="plain" id="copy-view">Copy view link</button><button class="plain" id="reset"${!active ? " disabled" : ""}>Clear filters</button><button class="plain" id="export"${!items.length ? " disabled" : ""}>Export CSV</button></div></div><div id="view-link-status" role="status"></div>${familyView || drafts ? '<div class="family-list">' + selected.map(drafts ? proposalCard : familyCard).join("") + "</div>" : `<div class="table-wrap" tabindex="0" role="region" aria-label="Bill results, scroll horizontally for more columns"><table><thead><tr>${billColumns.map(header).join("")}</tr></thead><tbody>${selected.length ? selected.map(cell).join("") : '<tr><td colspan="6" class="empty">No matches. Adjust or clear filters.</td></tr>'}</tbody></table></div>`}${(familyView || drafts) && !items.length ? '<div class="empty">No matches. Adjust or clear filters.</div>' : ""}<div class="pager"><label>Rows per page <select id="page-size" aria-label="Rows per page">${options(
        [
          ["25", "25"],
          ["50", "50"],
          ["all", "All"],
        ],
        filters.size || "25",
      )}</select></label><div role="group" aria-label="Pagination">${chevron("first", "First page", "m11 17-5-5 5-5m7 10-5-5 5-5", page === 1)}${chevron("prev", "Previous page", "m15 18-6-6 6-6", page === 1)}<span class="page-position" tabindex="-1" aria-live="polite">Page ${page} of ${pages}</span>${chevron("next", "Next page", "m9 18 6-6-6-6", page === pages)}${chevron("last", "Last page", "m6 17 5-5-5-5m7 10 5-5-5-5", page === pages)}</div></div>`;
    if (!familyView && !drafts) {
      for (const { key } of billColumns) {
        const selector = "#sort-" + key;
        main.querySelector(selector).onclick = () => {
          const left = main.querySelector(".table-wrap").scrollLeft;
          filters.sort = currentSort === key ? key + "-desc" : key;
          main.querySelector("#sort").value = filters.sort;
          page = 1;
          renderResults();
          main.querySelector(".table-wrap").scrollLeft = left;
          main.querySelector(selector).focus({ preventScroll: true });
        };
      }
    }
    const navigate = (next, id) => {
      page = Math.max(1, Math.min(pages, next));
      renderResults();
      main.querySelector(".table-wrap,.family-list")?.scrollTo({ top: 0 });
      const control = main.querySelector("#" + id);
      (control?.disabled
        ? main.querySelector(".page-position")
        : control
      )?.focus({ preventScroll: true });
    };
    for (const [id, next] of [
      ["first", 1],
      ["prev", page - 1],
      ["next", page + 1],
      ["last", pages],
    ])
      main.querySelector("#" + id).onclick = () => navigate(next, id);
    main.querySelector("#page-size").onchange = (e) => {
      filters.size = e.target.value;
      page = 1;
      renderResults();
    };
    main.querySelector("#reset").onclick = () => {
      filters = { sort: filters.sort, size: filters.size, view: filters.view };
      page = 1;
      onState(filters, page);
      renderTracker({
        main,
        bills,
        families,
        filters,
        page,
        badge,
        onState,
        onChart,
      });
    };
    main.querySelector("#export").onclick = () =>
      exportCsv(
        familyView
          ? bills.filter((b) =>
              new Set(grouped.flatMap((f) => f.ids)).has(b.id),
            )
          : rows,
      );
    main.querySelector("#copy-view").onclick = () =>
      copyLink(trackerHash(filters, page), main.querySelector("#view-link-status"), "View link");
  }
  main.querySelector("#filters").onsubmit = (e) => e.preventDefault();
  main.querySelector("#search").oninput = (e) => {
    delete filters.proposal;
    filters.q = e.target.value;
    page = 1;
    renderResults();
  };
  for (const id of [
    "chamber",
    "topic",
    "engagement",
    "status",
    "recent",
    ...(drafts ? [] : ["introducedWithin"]),
    "sort",
  ])
    main.querySelector("#" + id).onchange = (e) => {
      filters[id] = e.target.value;
      page = 1;
      if (id === "topic") {
        delete filters.primaryOnly;
        delete filters.pair;
      }
      renderResults();
    };
  main.querySelector("#record-view").onchange = (e) => {
    if (drafts || e.target.value === "proposals")
      return changeView(e.target.value, { q: filters.q, chamber: filters.chamber });
    filters.view = e.target.value;
    history.pushState(null, "", trackerHash(filters));
    page = 1;
    renderResults();
  };
  for (const button of main.querySelectorAll("[data-preset]"))
    button.onclick = () => {
      const type = button.dataset.preset;
      if (drafts || filters.view === "families") history.pushState(null, "", trackerHash());
      filters = {
        size: filters.size,
        ...(type === "engaged"
          ? { engagement: "recorded" }
          : type === "introduced"
            ? { introducedWithin: "30", sort: "newest" }
          : type === "recent"
            ? { recent: "30", sort: "activity" }
            : {}),
      };
      page = 1;
      onState(filters, page);
      renderTracker({
        main,
        bills,
        families,
        filters,
        page,
        badge,
        onState,
        onChart,
      });
    };
  renderResults();
}

