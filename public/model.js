import { csvRows, sortCosponsors } from "./format.js";

function sponsorSearchText(value) {
  let text = String(value || "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(
      /^(?:(?:senator|sen|representative|rep|delegate|del|resident commissioner|honorable|hon|mr|mrs|ms|dr)\.?\s+)+/,
      "",
    )
    .replace(/\s*[[(].*?[\])]/g, "");
  // Congress.gov also supplies names in "Sen. Last, First [party-state]" form.
  const parts = text.split(",");
  if (parts.length === 2) text = parts[1] + " " + parts[0];
  return text.replace(/['’]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
}

function matchesSponsor(bill, query) {
  const needle = sponsorSearchText(query);
  return (
    !!needle &&
    [bill.sponsor, ...(bill.congressData?.sponsorNames || [])].some((name) =>
      sponsorSearchText(name).includes(needle),
    )
  );
}
export function normalize(rows) {
  const map = new Map();
  for (const source of rows) {
    const b = Object.fromEntries(
      Object.entries(source).map(([k, v]) => [
        k,
        typeof v === "string" ? v.trim() : v,
      ]),
    );
    if (typeof b.cosponsors === "string") b.cosponsors = sortCosponsors(b.cosponsors);
    if (!map.has(b.id)) map.set(b.id, { ...b, variants: [] });
    map.get(b.id).variants.push(source);
  }
  return [...map.values()];
}
export function canonicalBillId(value = "") {
  const match = /^\s*(h\.?\s*r|s)\.?\s*([1-9]\d*)\s*$/i.exec(value);
  return match ? (/^h/i.test(match[1]) ? "H.R." : "S.") + match[2] : "";
}

export function filterBills(
  bills,
  { q = "", chamber = "", topic = "", engagement = "" } = {},
) {
  const billId = canonicalBillId(q);
  const needle = (billId || q).toLowerCase();
  return bills.filter(
    (b) =>
      (q.match(/\(([DRI]-[A-Z]{2})\)/i)
        ? String(b.sponsor || "").split(/;|\n/).some((label, i) => {
            const tag = q.match(/\(([DRI]-[A-Z]{2})\)/i)[0].toUpperCase();
            if (!label.toUpperCase().includes(tag)) return false;
            const needle = sponsorSearchText(q);
            return !needle || [label, b.congressData?.sponsorNames?.[i]].some(name =>
              name && sponsorSearchText(name).includes(needle));
          })
        : !q ||
        [
          b.id,
          b.title,
          b.originalTitle,
          ...(b.companions || []).flatMap(c => c.reference ? [c.id, c.reference.title] : []),
          b.sponsor,
          b.summary,
          b.primary,
          b.secondary,
          b.cosponsors,
        ]
          .join(" ")
          .toLowerCase()
          .includes(needle) ||
        (!billId && matchesSponsor(b, q))) &&
      (!chamber || b.chamber === chamber) &&
      (!topic || b.primary === topic || b.secondary === topic) &&
      (!engagement ||
        (engagement === "recorded"
          ? !!b.engagement
          : engagement === "unrecorded"
            ? !b.engagement
            : engagement === "endorsed"
              ? engagementKind(b.engagement) === "endorsed"
              : engagementKind(b.engagement) === "engaged")),
  );
}
export function topicCounts(bills) {
  return Object.entries(
    bills.reduce((a, b) => ((a[b.primary] = (a[b.primary] || 0) + 1), a), {}),
  ).sort((a, b) => b[1] - a[1]);
}
export function csv(
  rows,
  keys = [
    "id",
    "title",
    "chamber",
    "primary",
    "secondary",
    "sponsor",
    "cosponsors",
    "cosponsorCount",
    "introduced",
    "action",
    "summary",
    "engagement",
  ],
) {
  return csvRows([keys, ...rows.map((b) => keys.map((k) => b[k]))]);
}

export function engagementKind(value = "") {
  const text = String(value).toLowerCase();
  return text === "endorsed."
    ? "endorsed"
    : text.startsWith("engaged,")
      ? "engaged"
      : "unrecorded";
}
