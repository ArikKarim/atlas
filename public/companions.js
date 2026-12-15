// Official counterparts outside the independently reviewed bill dataset.
// Keep these links through daily rebuilds, which regenerate bills.json.
const reviewed = [
  {
    tracked: "H.R.3838", id: "S.2296", chamber: "Senate",
    title: "National Defense Authorization Act for Fiscal Year 2026",
    introduced: "2025-07-15", sponsor: "Wicker (R-MS)",
    url: "https://www.congress.gov/bill/119th-congress/senate-bill/2296",
    source: "https://www.govinfo.gov/content/pkg/CPRT-119HPRT62660/html/CPRT-119HPRT62660.htm",
  },
  {
    tracked: "S.4429", id: "H.R.8730", chamber: "House",
    title: "Connected Vehicle Security Act of 2026",
    introduced: "2026-05-11", sponsor: "Moolenaar (R-MI)",
    url: "https://www.congress.gov/bill/119th-congress/house-bill/8730",
    source: "https://www.govinfo.gov/content/pkg/CRPT-119srpt146/html/CRPT-119srpt146.htm",
  },
];

export function withReviewedCompanions(bills) {
  const byId = new Map(bills.map(b => [b.id, b]));
  for (const reference of reviewed) {
    const {tracked, id} = reference;
    if (!byId.has(tracked)) continue;
    const external = !byId.has(id);
    for (const [from, to] of [[tracked, id], [id, tracked]]) {
      const bill = byId.get(from);
      if (!bill) continue;
      const companions = (bill.companions || []).filter(c => c.id !== to);
      companions.push({id: to, relationship: "Reviewed companion",
        ...(external ? {reference} : {})});
      byId.set(from, {...bill, companions});
    }
  }
  return [...byId.values()];
}

export function companionStats(bills, chamber = "") {
  bills = withReviewedCompanions(bills);
  const byId = new Map(bills.map((b) => [b.id, b])),
    neighbors = new Map(bills.map((b) => [b.id, new Set()]));
  for (const b of bills)
    for (const link of b.companions || []) {
      if (link.reference && !byId.has(link.id)) {
        byId.set(link.id, link.reference);
        neighbors.set(link.id, new Set());
      }
      const other = byId.get(link.id);
      if (!other || other.chamber === b.chamber) continue;
      neighbors.get(b.id).add(other.id);
      neighbors.get(other.id).add(b.id);
    }
  const coverage = [
    { label: "With a companion", House: 0, Senate: 0 },
    { label: "No recorded companion", House: 0, Senate: 0 },
  ];
  for (const b of bills)
    if (!chamber || b.chamber === chamber)
      coverage[neighbors.get(b.id).size ? 0 : 1][b.chamber]++;
  const seen = new Set(),
    families = [];
  for (const b of bills) {
    if (seen.has(b.id) || !neighbors.get(b.id).size) continue;
    const queue = [b.id],
      ids = [];
    while (queue.length) {
      const id = queue.pop();
      if (seen.has(id)) continue;
      seen.add(id);
      ids.push(id);
      for (const next of neighbors.get(id)) queue.push(next);
    }
    const rows = ids.map((id) => byId.get(id)),
      first = (c) =>
        rows
          .filter((b) => b.chamber === c)
          .sort(
            (a, b) =>
              a.introduced.localeCompare(b.introduced) ||
              a.id.localeCompare(b.id, "en", { numeric: true }),
          )[0],
      house = first("House"),
      senate = first("Senate");
    const gap = Math.round(
      Math.abs(
        Date.parse(house.introduced + "T00:00:00Z") -
          Date.parse(senate.introduced + "T00:00:00Z"),
      ) / 86400000,
    );
    families.push({
      references: rows.filter(row => row.tracked),
      ids: ids.sort((a, b) => a.localeCompare(b, "en", { numeric: true })),
      house,
      senate,
      gap,
    });
  }
  const bands = [
    { label: "Same day", min: 0, max: 0 },
    { label: "1–7 days", min: 1, max: 7 },
    { label: "8–30 days", min: 8, max: 30 },
    { label: "31–90 days", min: 31, max: 90 },
    { label: "91–180 days", min: 91, max: 180 },
    { label: "181+ days", min: 181, max: Infinity },
  ].map((b) => ({
    ...b,
    count: families.filter((f) => f.gap >= b.min && f.gap <= b.max).length,
  }));
  return {
    coverage: coverage.map((r) => ({ ...r, total: r.House + r.Senate })),
    families: families.sort(
      (a, b) =>
        a.gap - b.gap ||
        a.ids[0].localeCompare(b.ids[0], "en", { numeric: true }),
    ),
    bands,
  };
}
