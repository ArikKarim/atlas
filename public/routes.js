// The module lives at the deployment root, even on nested GitHub Pages URLs.
const root = import.meta.url.startsWith("file:") ? "/atlas/" : new URL("./", import.meta.url).pathname;
const routes = new Map();
function add(path, view, params = {}) {
  routes.set(path + "/", { view, params });
}
add("federal", "federal");
add("federal/companions", "federal", { view: "families" });
add("federal/drafts", "federal", { view: "proposals" });
const drafts = {
  "DD-119-001": "great-american-ai-act",
  "DD-119-003": "patient-ai-act",
  "DD-119-004": "safe-ai-act",
  "DD-119-005": "frontier-model-visibility-act",
  "DD-119-006": "claim-act",
  "DD-119-007": "real-time-regulatory-study-act",
};
for (const [proposal, slug] of Object.entries(drafts))
  add("federal/drafts/" + slug, "federal", { view: "proposals", proposal });
add("federal/trends", "trends");
for (const chart of ["companion-coverage", "companion-gaps", "monthly-introductions",
  "focus-areas", "policy-overlap", "house-sponsors", "senate-sponsors", "engagement-by-area",
  "cosponsor-distribution", "most-cosponsors", "sponsor-party", "siia-engagement"])
  add("federal/trends/" + chart, "trends", { chart });
add("states", "state");
add("states/trends", "state-trends");
for (const slug of ["rankings", "topics", "topic-rates", "enactment", "subcategories",
  "topic-reach", "trifectas", "ai-share"])
  add("states/trends/" + slug, "state-trends", { chart: "state-" + slug });
add("docs", "docs");
for (const section of ["overview", "states", "updates", "scope", "focus", "engagement", "data"])
  add("docs/" + section, "docs", { section });
add("changelog", "changelog");

export const pagePaths = [...routes.keys()];

export function pageUrl(view, values = {}) {
  const query = new URLSearchParams(values);
  let best = "federal/", score = -1;
  for (const [path, route] of routes) {
    if (view !== route.view) continue;
    const entries = Object.entries(route.params);
    if (entries.length > score && entries.every(([key, value]) => query.get(key) === value)) {
      best = path;
      score = entries.length;
    }
  }
  for (const key of Object.keys(routes.get(best).params)) query.delete(key);
  return root + best + (query.size ? "?" + query : "");
}

export function billUrl(id) {
  return pageUrl("federal", {bill:id, congress:"119"});
}

export function parsePage(input) {
  const url = new URL(input || root, "https://atlas.invalid" + root);
  if (url.hash) {
    const [view, query] = url.hash.slice(1).split("?");
    return [view, new URLSearchParams(query)];
  }
  const path = url.pathname.startsWith(root) ? url.pathname.slice(root.length) : "";
  const route = routes.get(path.replace(/(?:\/index\.html|\/)?$/, "/"));
  const params = url.searchParams;
  for (const [key, value] of Object.entries(route?.params || {})) params.set(key, value);
  return [route?.view || "federal", params];
}

export function nestedPage(html, path) {
  return html.replaceAll('"./', '"' + "../".repeat(path.split("/").filter(Boolean).length));
}
