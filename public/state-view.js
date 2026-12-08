import { states, topics } from "./state-counts.js";

const number = (value) => value.toLocaleString("en-US");
const metrics = ["Introduced bills", "Enacted laws"];
const options = (labels) => labels.map((label, index) =>
  `<option value="${index}">${label}</option>`).join("");

function chart(rows, metric, limit) {
  const ranked = [...rows].sort((a, b) => b[metric + 1] - a[metric + 1] || a[0].localeCompare(b[0]));
  const maximum = ranked[0][metric + 1];
  const bars = ranked.slice(0, limit).map((row) => {
    const value = row[metric + 1];
    return `<div class="state-bar"><span>${row[0]}</span><div aria-hidden="true"><i style="width:${maximum ? 100 * value / maximum : 0}%"></i></div><strong>${number(value)}</strong></div>`;
  }).join("");
  const table = ranked.map(([name, introduced, enacted]) =>
    `<tr><th scope="row">${name}</th><td>${number(introduced)}</td><td>${number(enacted)}</td></tr>`).join("");
  return `<p class="chart-note">${metrics[metric]}</p>${bars}<details class="chart-values"><summary>View all ${rows.length} ${limit === 10 ? "states" : "topics"}</summary><table class="chart-table"><thead><tr><th>${limit === 10 ? "State" : "Topic"}</th><th>Introduced</th><th>Enacted</th></tr></thead><tbody>${table}</tbody></table></details>`;
}

export function renderState(main) {
  const totals = topics.map((_, topic) => states.reduce(
    ([bills, laws], row) => [bills + row[topic + 1][0], laws + row[topic + 1][1]], [0, 0]));
  main.innerHTML = `<section class="page-heading charts-heading"><div><h1>State technology legislation</h1><p>2026 · ${states.length} states · ${number(totals[0][0])} introduced bills · ${number(totals[0][1])} enacted laws</p></div>
    <label>Measure<select id="state-measure">${options(metrics)}</select></label></section>
    <div class="overview-grid state-grid"><section class="chart-panel"><div class="chart-heading"><h2>Top 10 states</h2></div>
    <label>Policy topic<select id="state-topic">${options(topics)}</select></label><div id="state-rank"></div></section>
    <section class="chart-panel"><div class="chart-heading"><h2>Legislation by topic</h2></div>
    <label>State<select id="state-place">${options(["All states", ...states.map(([name]) => name)])}</select></label><div id="state-breakdown"></div>
    </section></div><p class="chart-note">Source: 2026 State legislation data, “State by State” worksheet. A bill may cover multiple topics.</p>`;
  const measure = main.querySelector("#state-measure");
  const topic = main.querySelector("#state-topic");
  const place = main.querySelector("#state-place");
  function update() {
    const metric = Number(measure.value);
    const byState = states.map((row) => [row[0], ...row[Number(topic.value) + 1]]);
    const counts = Number(place.value) ? states[Number(place.value) - 1].slice(1) : totals;
    const byTopic = topics.slice(1).map((name, i) => [name, ...counts[i + 1]]);
    main.querySelector("#state-rank").innerHTML = chart(byState, metric, 10);
    main.querySelector("#state-breakdown").innerHTML = chart(byTopic, metric, byTopic.length);
  }
  for (const select of [measure, topic, place]) select.onchange = update;
  update();
}
