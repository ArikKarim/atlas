import { addChartActions } from "./chart-actions.js";
import {pageUrl} from "./routes.js";
import {copyLink} from "./copy-link.js";
import { stateChartHash } from "./explore.js";
import { states, topics } from "./state-counts.js";
import { boundaries } from "./state-boundaries.js";
import { officials, policyCounts, policyRates, dashboardTopics, trifectas } from "./state-policy-data.js";
import { escapeHtml as esc } from "./format.js";
import { stateChartColors, stateMapScales, stateMeasureColor, stateMapBand, stateMapLabel } from "./state-colors.js";

const number = (value) => value.toLocaleString("en-US");
const percent = (value) => typeof value === "number"
  ? value.toLocaleString("en-US", { style: "percent", maximumFractionDigits: 1 }) : "—";
// Normalize worksheet labels only. Preserve acronyms, place names and source keys.
export function policyLabel(value) {
  const label = value.replace(/[A-Za-z]+/g, word =>
    /^(?:[A-Z]+|Maryland|California)$/.test(word) ? word : word.toLowerCase());
  return label.replace(/[a-zA-Z]/, first => first.toUpperCase());
}

const metrics = ["Introduced bills", "Enacted laws"];
const totals = topics.map((_, index) => states.reduce(
  ([introduced, enacted], row) => [introduced + row[index + 1][0], enacted + row[index + 1][1]], [0, 0]));

// For topics shared with the map, use one denominator across all charts.
export const topicSummary = policyCounts.filter(([topic, provision]) => topic && !provision)
  .map(([name,, bills,, laws,,,,, reach, enactedReach]) => {
    const index = topics.findIndex(t => t.toLowerCase() === name.toLowerCase());
    if (index >= 0) {
      [bills, laws] = totals[index];
      reach = states.filter(row => row[index + 1][0] > 0).length;
      enactedReach = states.filter(row => row[index + 1][1] > 0).length;
    }
    return [name, bills, laws, bills ? laws / bills : null, reach, enactedReach];
  });
function worksheet(id) {
  if (id === "state-subcategories") return "Analysis Dashboard and Raw Data";
  if (id === "state-trifectas") return "Analysis Dashboard";
  if (["state-topics","state-topic-reach","state-topic-rates"].includes(id))
    return "State by State and Raw Data";
  return "State by State";
}
function select(id, label, choices) {
  return `<label>${label}<select id="${id}">${choices.map((name, index) =>
    `<option value="${index}">${esc(name)}</option>`).join("")}</select></label>`;
}
function table(headers, rows) {
  return `<div class="state-scroll" tabindex="0"><table class="chart-table"><thead><tr>${headers.map(h => `<th scope="col">${esc(h)}</th>`).join("")}</tr></thead><tbody>${rows.map(row =>
    `<tr><th scope="row">${esc(row[0])}</th>${row.slice(1).map(v => `<td>${esc(v ?? "—")}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
}
function policyRows(data, rates = false) {
  let group = "";
  return data.filter(([topic, subtopic]) => topic || subtopic).map(([topic, subtopic, ...values]) => {
    if (topic && !subtopic) group = topic;
    const label = (subtopic ? [group, topic, subtopic] : [topic]).filter(Boolean).map(policyLabel).join(" / ");
    return [label, ...values.map(v => rates ? percent(v) : v)];
  });
}
function disclosure(label, headers, rows, note = "") {
  return `<details class="state-reference"><summary>${esc(label)}</summary>${note ? `<p class="chart-note">${esc(note)}</p>` : ""}${table(headers, rows)}</details>`;
}

function barStyle({light, dark}) {
  return `--bar-light:${light};--bar-dark:${dark}`;
}

function bars(rows, rate = false, limit = rows.length, color = "introduced") {
  const ranked = rows.filter(([, value]) => Number.isFinite(value))
    .sort(([a, x], [b, y]) => y - x || a.localeCompare(b));
  const maximum = rate ? 1 : ranked[0]?.[1] || 1;
  return ranked.slice(0, limit).map(([name, value, rowColor]) => {
    const key = rowColor || color;
    return `<div class="state-bar" data-value="${value}" data-color="${key}" style="${barStyle(stateChartColors[key])}"><span>${esc(name)}</span><div aria-hidden="true"><i style="width:${100 * value / maximum}%"></i></div><strong>${rate ? percent(value) : number(value)}</strong></div>`;
  }).join("");
}

function panel(id, title, plot, details) {
  return `<section id="${id}" class="trends-card state-plot-card"><div class="state-chart-body"><h2>${title}</h2>${plot}</div><div class="state-chart-footer">${details}</div></section>`;
}

const categories = [...new Set(dashboardTopics.map(row => row[0]))];
function trendPanels() {
  const summary = topicSummary.map(([name, ...values]) => [policyLabel(name), ...values]);
  const stateHeaders = topics.flatMap(name => [name + " introduced", name + " enacted"]);
  const stateRows = states.map(([name, ...counts]) => {
    const [introduced, enacted] = counts[0];
    return [name, ...counts.flat(), percent(introduced ? enacted / introduced : null),
      percent(introduced ? counts[2][0] / introduced : null)];
  });
  const comparison = disclosure("Compare topic totals", ["Topic", "Introduced", "Enacted", "Enactment rate", "States introducing", "States enacting"],
    summary.map(([name, bills, laws, rate, ...reach]) => [name, bills, laws, percent(rate), ...reach]),
    "AI and chatbot totals use State by State. Other topics use Raw Data. Topics overlap.");
  const countHeaders = ["Topic or provision", "Introduced", "Moved", "Enacted", "Majority introduced", "Majority enacted", "Democratic bills", "Republican bills", "States introduced", "States enacted"];
  const rateHeaders = ["Topic or provision", "Moved", "Enacted", "Majority introduced", "States with bills", "States with laws"];
  const enactedByTrifecta = trifectas.find(([measure]) => measure === "Overall Laws Enacted");
  const subcategoryControls = `<div class="state-controls">${select("subcategory-topic", "Policy topic", categories.map(policyLabel))}${select("subcategory-measure", "Measure", [...metrics, "Enactment rate"])}</div>`;
  return [
    panel("state-subcategories", "Policy subcategories",
      subcategoryControls + '<div class="subcategory-plot"></div>',
      '<div class="subcategory-detail"></div>'),
    panel("state-enactment", "Enactment rate by state",
      bars(states.map(([name, [bills, laws]]) => [name, bills ? laws / bills : null]), true, 10, "enacted"),
      disclosure("View state-by-state figures", ["State", ...stateHeaders, "Enactment rate", "AI share"], stateRows, "Top 10 by share of introduced bills enacted. A dash means no introductions.")),
    panel("state-ai-share", "AI share of introduced bills by state",
      bars(states.map(([name, [introduced], , [ai]]) => [name, introduced ? ai / introduced : null]), true, 10, "aiShare"),
      disclosure("View AI shares for all states", ["State", "AI bills introduced", "All bills introduced", "AI share"],
        states.map(([name, [introduced], , [ai]]) => [name, ai, introduced, percent(introduced ? ai / introduced : null)]),
        "Top 10 by AI bills as a share of all tracked technology bills introduced in each state. A dash means no introductions.")),
    panel("state-topics", "Bills by policy topic",
      bars(summary.map(([name, introduced]) => [name, introduced])),
      comparison + disclosure("View original worksheet counts", countHeaders, policyRows(policyCounts), "Raw Data uses different AI and chatbot totals from the map. Maryland-style enactments come from Analysis Dashboard. A dash means unavailable.")),
    panel("state-topic-reach", "States introducing bills by topic",
      bars(summary.map(row => [row[0], row[4]])),
      disclosure("View state counts by topic", ["Policy topic", "States introducing bills", "States enacting laws"], summary.map(row => [row[0], row[4], row[5]]), "Each state counts once per topic. AI and chatbots use State by State. Other topics use Raw Data.")),
    panel("state-topic-rates", "Enactment rate by policy topic",
      bars(summary.map(([name,,, enacted]) => [name, enacted]), true, summary.length, "enacted"),
      comparison + disclosure("View original worksheet rates", rateHeaders, policyRows(policyRates, true), "Analysis uses its own topic totals. A dash marks missing data or a broken California/NY model formula.")),
    panel("state-trifectas", "Legislative trifectas",
      bars([["Blue trifectas", enactedByTrifecta[1], "democratic"], ["Red trifectas", enactedByTrifecta[2], "republican"]]),
      disclosure("View trifecta comparisons", ["Measure", "Blue states", "Red states", "Difference (blue − red)"], trifectas.map(([name, ...values]) => [policyLabel(name), ...values]), "Blue and red indicate Democratic and Republican trifectas.")),
  ].join("");
}

function mountSubcategories(main) {
  const category = main.querySelector("#subcategory-topic");
  const measure = main.querySelector("#subcategory-measure");
  function update() {
    const rows = dashboardTopics.filter(row => row[0] === categories[Number(category.value)]);
    const metric = Number(measure.value);
    main.querySelector(".subcategory-plot").innerHTML = bars(rows.map(row => [policyLabel(row[1]), row[2 + metric]]), metric === 2, rows.length, stateMeasureColor(metric));
    const detail = main.querySelector(".subcategory-detail");
    const open = detail.querySelector("details")?.open;
    detail.innerHTML = disclosure("View subcategory counts and rates", ["Subcategory", "Introduced", "Enacted", "Enactment rate"],
      rows.map(([,name,bills,laws,rate]) => [policyLabel(name), bills, laws, percent(rate)]), "Provenance figures use Raw Data and Analysis (4 of 17 enacted).");
    detail.querySelector("details").open = Boolean(open);
  }
  category.onchange = measure.onchange = update;
  update();
}

const selection = {topic:"0", measure:"0", place:"0"};
const profileSlug = value => value.toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/-$/,"");

function mountSharing(main, route) {
  for (const card of main.querySelectorAll(".trends-card[id]")) {
    const id = card.id;
    const heading = card.querySelector("h2");
    const title = heading.textContent;
    const [topic, measure] = card.querySelectorAll("select");
    if (route?.chart === id && topic) {
      for (const [control, label] of [[topic, route.topic], [measure, route.measure]]) {
        const option = [...control.options].find(option => option.textContent.toLowerCase() === label?.toLowerCase());
        if (option) control.value = option.value;
      }
      measure.dispatchEvent(new Event("change"));
    }
    function currentSpec() {
      const topicName = topic?.selectedOptions[0].textContent;
      const metric = measure?.selectedOptions[0].textContent ||
        ({ "state-topics": metrics[0], "state-topic-reach": "States introducing bills",
          "state-trifectas": metrics[1], "state-ai-share": "AI share" }[id] || "Enactment rate");
      const isRate = metric === "Enactment rate" || metric === "AI share";
      const rows = [...card.querySelectorAll(".state-bar")].map(bar => {
        const raw = Number(bar.dataset.value);
        return {label: bar.querySelector("span").textContent,
          values: [isRate ? Number((raw * 100).toFixed(8)) : raw],
          denominator: isRate ? 100 : undefined, display: bar.querySelector("strong").textContent,
          color: stateChartColors[bar.dataset.color].light};
      });
      const unit = isRate ? metric + " (%)" : metric;
      return {id, title, scope: topicName || (id === "state-trifectas" ? "Trifecta states" : "All states"), note: metric + " · " + worksheet(id),
        edition: "STATE LEGISLATION · 2026", unit, percentage: isRate, rows,
        series: [{label: unit, color: rows[0]?.color || stateChartColors.introduced.light}], csvHeaders: ["Category", unit],
        filename: [id, topicName, metric].filter(Boolean).join("-").toLowerCase().replace(/[^a-z0-9]+/g, "-"),
        shareHash: stateChartHash({chart: id, topic: topicName, measure: measure ? metric : null})};
    }
    const header = document.createElement("div");
    header.className = "chart-heading state-share-heading";
    heading.before(header);
    header.append(heading);
    addChartActions(card, {id, title}, null, currentSpec);
    header.append(card.querySelector(".chart-actions"));
  }
}

export function renderState(main, trends = false, route = null) {
  const controls = `<div class="state-controls">${select("state-topic","Policy topic",topics)}${select("state-measure","Measure",metrics)}</div>`;
  const content = trends
    ? `<div class="state-trends-layout"><section id="state-rankings" class="trends-card"><div class="state-chart-body"><h2>Top 10 states</h2>${controls}<div class="state-ranking"></div></div>
    <div class="state-chart-footer"><details class="state-reference"><summary>Compare all 50 states</summary><div class="state-rank-table"></div></details></div></section>
    ${trendPanels()}</div>`
    : `<div class="state-explorer"><section class="state-map-panel"><h2>Legislative activity by state</h2>
    ${controls}
    <svg class="state-map" viewBox="-65 0 1040 625" role="group" aria-label="Map of state legislative activity">${states.map(([name], index) => `<path role="button" tabindex="0" data-index="${index}" d="${boundaries[name]}"><title></title></path>`).join("")}
      <g class="map-outlines" aria-hidden="true">
        ${["selected", "hover", "focus"].map(kind => `<g class="map-${kind}"><path class="map-halo"></path><path class="map-line"></path></g>`).join("")}
      </g></svg>
    <div class="state-legend"></div></section>
    <aside class="state-profile">
      <h2>State profile</h2>
      ${select("state-place","Jurisdiction",["All states", ...states.map(([name]) => name)])}
      <div id="state-profile-data">
        <div class="state-profile-heading">
          <h3 id="state-profile-name" aria-live="polite"></h3>
          <button class="plain" type="button" id="copy-profile">Copy profile link</button>
        </div>
        <div id="profile-link-status" role="status"></div>
        <div id="state-profile-facts" aria-live="polite"></div>
      </div>
    </aside></div>`;
  main.innerHTML = `<div class="state-page"><section class="page-heading"><h1>${trends ? "State legislative trends" : "State technology legislation"}</h1><p>2026 · 50 states · ${number(totals[0][0])} introduced bills · ${number(totals[0][1])} enacted laws</p></section>${content}</div>`;
  if (trends) mountSubcategories(main);
  const find = selector => main.querySelector(selector);
  const measure = find("#state-measure"), topic = find("#state-topic"), place = find("#state-place");
  if (place && route) {
    const index = (labels, slug) => String(Math.max(0, labels.indexOf(slug)));
    selection.topic = index(topics.map(profileSlug),route?.profile?.topic);
    selection.measure = index(["introduced","enacted"],route?.profile?.measure);
    selection.place = index(["all",...states.map(([name])=>profileSlug(name))],route?.profile?.state);
  }
  function profileUrl() {
    const params = {};
    if (Number(place.value)) params.state = profileSlug(states[Number(place.value)-1][0]);
    if (Number(topic.value)) params.topic = profileSlug(topics[Number(topic.value)]);
    if (Number(measure.value)) params.measure = "enacted";
    return pageUrl("state",params);
  }
  function syncProfile(push) {
    const path=profileUrl();
    if (location.pathname+location.search !== path) {
      find("#profile-link-status").replaceChildren();
      history[push ? "pushState" : "replaceState"](null,"",path);
    }
  }
  const paths = [...main.querySelectorAll(".state-map > path")];
  function outline(kind, path) {
    for (const stroke of main.querySelectorAll(`.map-${kind} path`)) {
      if (path) stroke.setAttribute("d", path.getAttribute("d"));
      else stroke.removeAttribute("d");
    }
  }
  function profile() {
    selection.place = place.value;
    const selected = states[Number(place.value) - 1];
    const counts = selected ? selected.slice(1) : totals;
    const [introduced, enacted] = counts[0];
    const people = selected && officials[selected[0]];
    find("#state-profile-name").textContent = selected?.[0] || "All states";
    find("#state-profile-facts").innerHTML = `
      <div class="state-stats"><div><strong>${number(introduced)}</strong>Introduced bills</div><div><strong>${number(enacted)}</strong>Enacted laws</div></div>
      <p class="state-rates">Enactment rate <b>${percent(introduced ? enacted / introduced : null)}</b><br>AI share of introduced bills <b>${percent(introduced ? counts[2][0] / introduced : null)}</b></p>
      ${table(["Topic","Introduced","Enacted"], topics.slice(1).map((name, i) => [name,...counts[i+1]]))}
      ${selected ? `<h4>Legislators and committees</h4>${people ? `<ul>${people.map(person => `<li>${esc(person)}</li>`).join("")}</ul>` : "<p>None listed.</p>"}` : ""}`;
    outline("selected", paths[Number(place.value) - 1]);
    for (const path of paths) path.setAttribute("aria-pressed", String(path.dataset.index === String(Number(place.value) - 1)));
  }
  function updateMap(metric, column) {
    const scale = stateMapScales[stateMeasureColor(metric)];
    const bandStyle = ({light, dark}) => `--band-light:${light};--band-dark:${dark}`;
    for (const [index, path] of paths.entries()) {
      const [name] = states[index], value = states[index][column][metric];
      const band = stateMapBand(scale, value);
      path.dataset.band = band;
      path.style.cssText = bandStyle(scale[band]);
      const label = `${name}: ${value} ${metrics[metric].toLowerCase()}`;
      path.setAttribute("aria-label", label);
      path.querySelector("title").textContent = label;
    }
    find(".state-legend").innerHTML = scale.map((band, i) =>
      `<span><i data-band="${i}" style="${bandStyle(band)}" aria-hidden="true"></i>${stateMapLabel(scale, i)}</span>`).join("");
  }
  function updateRankings(metric, column) {
    const ranked = states.map(row => [row[0], ...row[column]]).sort((a,b) =>
      b[metric+1]-a[metric+1] || a[0].localeCompare(b[0]));
    find(".state-ranking").innerHTML = bars(ranked.map(([name, ...counts]) =>
      [name, counts[metric]]), false, 10, stateMeasureColor(metric));
    find(".state-rank-table").innerHTML = table(["State","Introduced","Enacted"], ranked);
  }
  for (const path of paths) {
    path.onpointerenter = event => {
      if (event.pointerType !== "touch") outline("hover", path);
    };
    path.onpointerleave = () => outline("hover", null);
    path.onfocus = () => outline("focus", path);
    path.onblur = () => outline("focus", null);
    path.onclick = () => { place.value = Number(path.dataset.index) + 1; profile(); syncProfile(true); };
    path.onkeydown = event => {
      if (event.key === "Enter" || event.key === " ") { event.preventDefault(); path.onclick(); }
    };
  }
  measure.value = selection.measure;
  topic.value = selection.topic;
  function update() {
    selection.measure = measure.value;
    selection.topic = topic.value;
    const render = trends ? updateRankings : updateMap;
    render(Number(measure.value), Number(topic.value) + 1);
  }
  measure.onchange = topic.onchange = () => {update(); if(place) syncProfile(true);};
  if (place) {
    place.value = selection.place;
    place.onchange = () => {profile(); syncProfile(true);};
    find("#copy-profile").onclick = () => copyLink(profileUrl(),find("#profile-link-status"),"Profile link");
    profile();
  }
  update();
  if (place) syncProfile(false);
  if (trends) {
    const grid = main.querySelector(".state-trends-layout");
    grid.classList.add("overview-grid");
    for (const card of grid.querySelectorAll(".trends-card")) {
      card.classList.add("chart-panel");
      card.querySelector(".state-chart-body").classList.add("overview-plot");
      card.querySelector(".state-chart-footer").classList.add("chart-footer");
      card.querySelectorAll(".state-reference").forEach(details => details.classList.add("chart-values"));
    }
    mountSharing(main, route);
    // Keep headings and Share outside the scrolling plot, as in Federal Trends.
    for (const card of grid.querySelectorAll(".trends-card")) {
      card.prepend(card.querySelector(".chart-heading"));
    }
  }
}
