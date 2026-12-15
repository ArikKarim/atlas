import { pageUrl } from "./routes.js";
import { engagementKind } from "./model.js";
import { renderState } from "./state-view.js";
import { renderTracker } from "./tracker-view.js";
import { stateChartHash, routeState, trackerHash } from "./explore.js";
import { changelogPage } from "./changelog.js";
import { docsPage, mountDocs } from "./docs.js";
let disposeDocs = () => {};
import { companionStats } from "./companions.js";
import { patternsHash } from "./chart-export.js";
import { engagementUrl, engagementDescription } from "./engagement.js";
import { escapeHtml as esc } from "./format.js";
import { initializeTheme } from "./theme.js";
import { billDetails } from "./bill-detail.js";
import { renderTrends } from "./trends-view.js";
import { buildBills } from "./data.js";
const $ = (s) => document.querySelector(s);
let freshness = "";
let bills = [],
  page = 1,
  filters = { q: "", chamber: "", topic: "", engagement: "" };
const main = $("main"),
  dialog = $("#detail");
let chartsChamber = "",
  requestedChart = "",
  snapshot = {},
  research = {},
  officialChanges = {},
  releases = [],
  familyData = [];
const badge = (b) => {
  if (!b.engagement) return '<span class="sub">No engagement recorded</span>';
  const label = esc(b.engagement.replace(/\.$/, "")),
    style = engagementKind(b.engagement) === "endorsed" ? "green" : "amber",
    url = engagementUrl(b);
  return url
    ? '<a class="tag ' +
        style +
        '" href="' +
        esc(url) +
        '" target="_blank" rel="noopener noreferrer" aria-label="' +
        label +
        ": public SIIA material for " +
        esc(b.id) +
        ' (opens in a new tab)" title="' +
        esc(engagementDescription(b)) +
        '">' +
        label +
        "</a>"
    : '<span class="tag ' +
        style +
        '" title="Public SIIA material has not been linked for this bill">' +
        label +
        "</span>";
};
function show(html) {
  $("#dialog-body").innerHTML = html;
  dialog.showModal();
}
$(".close").onclick = () => dialog.close();
dialog.addEventListener("click", (e) => {
  if (e.target === dialog) dialog.close();
});

initializeTheme();
$(".brand").href = new URL("./", import.meta.url).href;
$("#changelog-link").href = pageUrl("changelog");

function tracker() {
  renderTracker({
    freshness,
    main,
    bills,
    families: familyData,
    filters,
    page,
    badge,
    onState: (next, p) => {
      filters = { ...next };
      page = p;
    },
    onChart: (chamber, chart) => navigateChart(chamber, chart),
  });
}
function navigateChart(chamber, chart) {
  chartsChamber = chamber;
  requestedChart = chart;
  showView("charts", { chamber, chart }, true);
}

function billDetail(id) {
  const bill = bills.find((b) => b.id === id);
  if (bill) show(billDetails(bill, research, badge));
}
function charts() {
  renderTrends({
    main,
    bills,
    chamber: chartsChamber,
    onChamber: (chamber) => {
      chartsChamber = chamber;
      history.replaceState(null, "", patternsHash(chamber));
      charts();
    },
  });
}
function showView(view, state, push = false) {
  disposeDocs();
  disposeDocs = () => {};
  if (state) {
    if (view === "tracker") {
      filters = { ...(state.filters || {}) };
      page = state.page || 1;
    } else if (view === "charts") {
      chartsChamber = state.chamber || "";
      requestedChart = state.chart || "";
    }
  }

  const federal = view === "tracker" || view === "charts";
  const stateView = view === "state" || view === "state-trends";
  $("#state-panel").hidden = !stateView;
  $("#federal-panel").hidden = !federal;
  document.querySelectorAll("[data-view]").forEach((button) => {
    const selected = button.dataset.view === view || (federal && button.dataset.view === "federal") || (stateView && button.dataset.view === "states");
    button.setAttribute("aria-selected", String(selected));
    button.tabIndex =
      selected || (view === "changelog" && button.dataset.view === "federal")
        ? 0
        : -1;
  });
  const changelogLink = document.getElementById("changelog-link");
  if (view === "changelog") changelogLink.setAttribute("aria-current", "page");
  else changelogLink.removeAttribute("aria-current");
  main.setAttribute("role", view === "changelog" ? "region" : "tabpanel");
  main.setAttribute(
    "aria-labelledby",
    view === "changelog" ? "changelog-title" : view === "state" ? "state-tracker-tab" : view + "-tab",
  );
  const path =
    view === "charts"
      ? patternsHash(chartsChamber, requestedChart)
      : view === "tracker"
        ? trackerHash(filters, page)
        : view === "state-trends" ? stateChartHash(state || {})
        : pageUrl(view, state?.section ? { section: state.section } : {});
  if (location.pathname + location.search !== path || location.hash)
    history[push ? "pushState" : "replaceState"](null, "", path);
  if (view === "charts") {
    charts();
    if (requestedChart) {
      const target = document.getElementById(requestedChart);
      if (target)
        requestAnimationFrame(() => target.scrollIntoView({ block: "start" }));
      requestedChart = "";
    }
  } else if (stateView) {
    renderState(main, view === "state-trends", state);
    if (state?.chart) requestAnimationFrame(() => document.getElementById(state.chart)?.scrollIntoView({ block: "start" }));
  } else if (view === "docs") {
    main.innerHTML = docsPage({ research });
    if (!state?.section) window.scrollTo({ top: 0 });
    disposeDocs = mountDocs(main, state?.section);
  } else if (view === "changelog")
    main.innerHTML = changelogPage({
      research,
      snapshot,
      officialChanges,
      releases,
    });
  else tracker();
  if (
    view !== "docs" &&
    !state?.section &&
    !state?.chart
  )
    window.scrollTo({ top: 0 });
}
for (const button of document.querySelectorAll("[data-view]")) {
  button.onclick = () => showView(button.dataset.view === "federal" ? "tracker" : button.dataset.view === "states" ? "state" : button.dataset.view, null, true);
  button.onkeydown = (e) => {
    if (["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) {
      e.preventDefault();
      const tabs = [...button.parentElement.querySelectorAll("[data-view]")],
        i = tabs.indexOf(button),
        next =
          e.key === "Home"
            ? tabs[0]
            : e.key === "End"
              ? tabs.at(-1)
              : tabs[
                  (i + (e.key === "ArrowRight" ? 1 : -1) + tabs.length) %
                    tabs.length
                ];
      next.click();
      next.focus();
    }
  };
}
const restore = () => {
  if (dialog.open) dialog.close();
  const state = routeState(location.href);
  showView(state.view, state);
};
window.addEventListener("popstate", restore);
window.addEventListener("hashchange", () => { if (location.hash) restore(); });

function openTrackerSelection(selection, chart) {
  filters = { ...selection, returnChart: chart, returnChamber: chartsChamber };
  page = 1;
  showView("tracker", null, true);
  main.setAttribute("tabindex", "-1");
  main.focus({ preventScroll: true });
}
document.addEventListener("click", (e) => {
  const bill = e.target.closest("[data-bill]");
  if (bill) {
    billDetail(bill.dataset.bill);
    return;
  }
  const nav = e.target.closest("[data-view-link]");
  if (nav) {
    if (nav.tagName === "A" && (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey)) return;
    e.preventDefault();
    if (dialog.open) dialog.close();
    showView(nav.dataset.viewLink, null, true);
    main.setAttribute("tabindex", "-1");
    main.focus({ preventScroll: true });
    return;
  }
  const plot = e.target.closest("[data-explore]");
  if (plot) {
    let selection;
    try {
      selection = JSON.parse(plot.dataset.explore);
    } catch {
      return;
    }
    openTrackerSelection(selection, plot.closest(".chart-panel").id);
  }
});
document.addEventListener("keydown", (e) => {
  if (
    (e.key === "Enter" || e.key === " ") &&
    e.target.matches("[data-explore]")
  ) {
    e.preventDefault();
    e.target.click();
  }
});
try {
  const load = async (name) => {
    const r = await fetch(new URL("./" + name, import.meta.url), {
      cache: "no-cache",
    });
    if (!r.ok) throw Error(name);
    return r.json();
  };
  const missing = [];
  const optional = async (file, fallback, valid) => {
    try {
      const data = await load(file);
      if (valid(data)) return data;
    } catch { /* Show incomplete data explicitly below. */ }
    missing.push(file.replace(".json", "").replaceAll("-", " "));
    return fallback;
  };
  const [source, official, review, activity, lifecycle, updates] =
    await Promise.all([
      load("bills.json"),
      optional("congress-data.json", {}, v => typeof v?.checkedAt === "string" && v.records && Object.keys(v.records).length),
      optional("research.json", {}, v => v && Object.keys(v).length),
      optional("official-changes.json", {}, v => Array.isArray(v?.events)),
      optional("lifecycle.json", {}, v => typeof v?.checkedAt === "string" && v.records && Object.keys(v.records).length),
      optional("changelog.json", [], Array.isArray),
    ]);

  const checked = data => data.checkedAt?.slice(0,10) || "unavailable";
  freshness = "Federal records checked " + checked(official) + " · Action history checked " + checked(lifecycle);
  if (missing.length) {
    const notice = document.createElement("p");
    notice.className = "notice";
    notice.setAttribute("role", "alert");
    notice.textContent = "Partial data. Unavailable: " + missing.join(", ") + ". Some results may be incomplete. Refresh to retry.";
    main.before(notice);
  }
  snapshot = official;
  research = review;
  officialChanges = activity;
  releases = updates;
  bills = buildBills(source, snapshot, lifecycle);
  familyData = companionStats(bills).families;
  restore();
} catch (error) {
  console.error("Atlas initialization failed", error);
  main.innerHTML =
    '<div class="notice">The tracker data could not be loaded. Refresh this page to try again.</div>';
}
