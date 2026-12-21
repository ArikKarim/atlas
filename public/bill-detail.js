import {
  escapeHtml as esc,
  formatDate as date,
  reviewedDate,
} from "./format.js";
import { billUrl } from "./routes.js";
import { engagementContext } from "./engagement.js";
export function sourceLabel(value) {
  let url;
  try { url = new URL(value); } catch { return "Source"; }
  const host = url.hostname.replace(/^www\./, "");
  const path = url.pathname;
  if (host === "govinfo.gov") {
    if (path.includes("/BILLSTATUS/")) return "Bill status · GovInfo";
    if (/\/BILLS-/i.test(path)) return "Bill text · GovInfo";
    return "Supporting document · GovInfo";
  }
  if (host === "congress.gov") {
    if (path.startsWith("/crs-product/")) return "CRS report · Congress.gov";
    if (/\/text(?:\/|$)/.test(path)) return "Bill text · Congress.gov";
    if (/\/summar(?:y|ies)(?:\/|$)/.test(path)) return "CRS summary · Congress.gov";
    return path.startsWith("/bill/") ? "Bill record · Congress.gov" : "Congress.gov";
  }
  if (host === "uscode.house.gov") return "U.S. Code";
  const publisher = {"nist.gov":"NIST", "bis.gov":"BIS", "energy.gov":"Department of Energy"}[host] || host;
  return "Background · " + publisher;
}

export function billDetails(b, research, badge) {
  const focusChange = research.events
    ?.filter((e) => e.kind === "Classification")
    .flatMap((e) => e.changes || [])
    .findLast((c) => c.id === b.id);
  return `<span class="eyebrow">119th Congress · ${b.chamber}</span>
    <h2>${esc(b.title)}</h2>
    <p><span class="bill-id">${esc(b.id)}</span> <button type="button" class="text-button" id="copy-bill">Copy bill link</button> <span role="status" id="bill-link-status"></span> &nbsp; ${badge(b)}</p>${engagementContext(b) ? `<p class="small-note">${esc(engagementContext(b))}</p>` : ""}
    <p class="bill-stage"><span class="stage-label">${esc(b.stage)}</span></p>
    <h3>Summary</h3><p>${esc(b.summary) || "Not recorded"}</p>${b.summarySourceNote ? `<p class="small-note">${esc(b.summarySourceNote)}</p>` : ""}
    <h3>Latest recorded action</h3><p><time>${date(b.lastActionDate)}</time> · ${esc((b.action || "Not recorded").replace(/\s*\(\d{4}-\d{2}-\d{2}\)\s*$/,""))}</p>
    <dl>
      <dt>Lead sponsors</dt><dd>${esc(b.sponsor)}</dd>
      <dt>Introduced</dt><dd>${date(b.introduced)}</dd>
      <dt>Primary focus</dt><dd>${esc(b.primary)}</dd>
      <dt>Secondary focus</dt><dd>${esc(b.secondary) || "Not recorded"}</dd>
    </dl>
    <details class="bill-cosponsors"><summary>Cosponsors (${esc(b.cosponsorCount)})</summary><p>${esc(b.cosponsors) || (Number(b.cosponsorCount) === 0 ? "None" : "Not recorded")}</p></details>
    ${b.companions?.length ? `<h3>Companion bills</h3><p>${b.companions.map((c) => c.reference ? `<a href="${esc(c.reference.url)}" target="_blank" rel="noopener">${esc(c.id)} · Congress.gov ↗</a> (<a href="${esc(c.reference.source)}" target="_blank" rel="noopener">Source</a>)` : `<a class="bill-number" href="${esc(billUrl(c.id))}" data-bill="${esc(c.id)}">${esc(c.id)}</a>`).join(" · ")}</p>` : ""}${b.id === "S.1071" ? '<p>The FY2026 defense agreement combined H.R.3838 and S.2296 through an amendment to S.1071. <a href="https://www.govinfo.gov/content/pkg/CPRT-119HPRT62660/html/CPRT-119HPRT62660.htm">Joint explanatory statement</a></p>' : ""}
    <details class="bill-research"><summary>Sources and review dates</summary><dl>${b.congressData?.verifiedAt ? `<dt>Congress.gov checked</dt><dd>${reviewedDate(b.congressData.verifiedAt)}</dd>` : ""}<dt>Focus areas reviewed</dt><dd>${reviewedDate(research.focusReviewedAt)}</dd>${research.summaryReviewedAt?.[b.id] ? `<dt>Summary reviewed</dt><dd>${reviewedDate(research.summaryReviewedAt[b.id])}</dd>` : ""}${b.summarySources?.length ? `<dt>Summary sources</dt><dd>${b.summarySources.map((url) => `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(sourceLabel(url))}</a>`).join(" · ")}</dd>` : ""}${research.engagementReviewedAt?.[b.id] ? `<dt>SIIA engagement reviewed</dt><dd>${reviewedDate(research.engagementReviewedAt[b.id])}</dd>` : ""}<dt>Classification</dt><dd>Editorial research</dd><dt>Official facts</dt><dd>Congress.gov</dd></dl><p>${esc(research.definitions?.[b.primary] || "")}</p>${focusChange ? `<p>${esc(focusChange.reason)}</p>` : ""}<button class="text-button" data-view-link="changelog">View changelog</button></details>${
    b.actionHistory?.length
      ? `<details><summary>Official action history (${b.actionHistory.length})</summary><ol class="action-history">${[
          ...b.actionHistory,
        ]
          .reverse()
          .map(
            (a) => `<li><time>${date(a.date)}</time><p>${esc(a.text)}</p></li>`,
          )
          .join("")}</ol></details>`
      : ""
  }<p><a class="textlink" href="${esc(b.url)}" target="_blank" rel="noopener noreferrer">View on Congress.gov</a></p>`;
}
