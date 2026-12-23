# Atlas data and development guide

I built Atlas to make the AI legislation I tracked during my Fall 2026 fellowship at the Software & Information Industry Association (SIIA) easier to explore. It brings my 119th Congress bill tracker into a searchable website, with charts showing patterns across the House and Senate. Atlas also includes a separate 2026 state technology legislation explorer and trends dashboard.

## What's in it

The **Tracker** lists distinct bills, sorted by bill number by default. You can search by bill number, title, sponsor, or text; filter by chamber, focus area, and SIIA engagement; and open summaries and Congress.gov records. Green labels mark bills SIIA endorsed, and yellow labels mark bills SIIA engaged on without endorsing. Where public materials are available, the labels link to them.

The **Trends** tab looks at introductions over time, policy focus areas, lead sponsors, cosponsors, sponsor party, and SIIA engagement. You can switch between chambers and expand exact counts. Two companion charts show coverage across the House and Senate and the time between the first introduction in each chamber. Bill details link to tracked companions. The SIIA engagement card also has an expandable list of endorsed and engaged bills, with links to bill details and public SIIA materials. Each chart has a Share button for PNG, SVG, CSV, or a link to that chart.

Light mode uses a warm cream palette, with a dark-mode toggle. Image exports follow the selected appearance. I can filter by legislative stage or recent activity, sort by last action, and share an exact Tracker view, including its filters and page. Chart bars open the corresponding bill results and provide a return to the chart.

The Companion families view compares every tracked version side by side, keeping each bill’s status, dates, sponsors, and engagement separate. CSV exports from that view include all tracked versions of the matching families.

The **Docs** tab explains inclusion criteria, candidate review, focus areas, SIIA engagement, and counting rules. The footer links to **Changelog**, a dated record of site and research updates.

## State legislation

The **State Explorer** maps introduced bills and enacted laws across all 50 states. Select a policy topic and measure, then choose a state on the map or in the jurisdiction menu to see its counts, enactment rate, AI share, and workbook-listed legislators and committees. The state dataset is separate from the federal bill tracker.

**State Trends** includes top-state rankings, enactment rates, policy-topic counts, topic reach across states, policy subcategories, and blue/red legislative-trifecta comparisons. The **AI share of introduced bills by state** card replaces the former Legislators and committees directory-count ranking. It ranks the ten highest shares of tracked technology introductions classified as AI and provides an expandable table for all states. Its denominator is all tracked technology bills introduced in each state, not all legislation; states with zero introductions have no rate. Topics can overlap.

State figures come from the workbook worksheets recorded in `public/state-counts.js` and `public/state-policy-data.js`. Worksheet-specific counts and reported rates remain distinct. State charts support PNG, SVG, CSV, and chart-link sharing; AI share exports use percentage units. Directory information remains available in individual state profiles.

## Access

The live GitHub Pages site currently has a browser-based password screen. The repository and data files remain public. I've also prepared a server implementation that checks access before serving the app or data, using signed session cookies. It is not deployed yet. Keeping the same URL requires routing `/atlas/` through that server and closing the other public data copies. Setup and the remaining steps are in [Protected hosting](PROTECTED-HOSTING.md).

## Run it locally

You'll need Node.js 24 or newer. There are no packages to install. Local preview serves the source directly; deployment uses `npm run build` to generate versioned assets.

```sh
git clone https://github.com/ArikKarim/atlas.git
cd atlas
npm start
```

Open [localhost:4319](http://localhost:4319). On Windows, you can also double-click `Start Atlas.cmd`. To use a different port, set the `PORT` environment variable before starting the server.

Chart links use the address where you're running Atlas, so a localhost link only works on that computer. PNG, SVG, and CSV files can be shared directly.

## About the data

I started with the spreadsheet I maintained during my fellowship. The imported data contains 173 records, representing 170 distinct bills: 94 in the House and 76 in the Senate. The app combines duplicate bill records for the tracker and charts. I subsequently added 32 reviewed House–Senate companion bills, bringing that baseline to 202 bills. A further 158 bills from the user-approved AI-impact shortlist expanded the tracker to 360 distinct bills, with official facts and complete action histories verified against official GovInfo BILLSTATUS records. Bill identity is Congress, chamber, and bill number: separate introductions remain separate, even when titles match. The user then approved 111 additional bills from a full 239-candidate material-impact review, bringing Atlas to 471 distinct bills (289 House and 182 Senate). Their summaries, official facts, action histories, and companion links follow the same source-grounded process. A [review of SIIA’s third-quarter 2026 filing](../data/filing-review-2026-q3.json) added eight bills, including the BLADE Act. New evidence on AI-powered child-safety tools resolved the earlier deferral of Sammy’s Law. The Export Controls Modernization Act of 2026 (S.6088) brings the tracker to 480 bills (294 House and 186 Senate).

I keep the original tracker as my research dataset. Atlas supplements it with official Congress.gov titles, dates, sponsors, cosponsors, and legislative actions. Bill details show my research summary. Public SIIA materials are linked for 68 of the 70 bills with recorded engagement. Companion bills receive their own engagement labels only when there is bill-specific evidence.

## Focus areas

I reviewed the original 202 bills and corrected 11 primary or secondary assignments. I classify bills by what their provisions address, rather than by a title keyword or the agency involved. The taxonomy now distinguishes national security, wireless connectivity, digital-asset regulation, and online speech from the existing AI categories. [Focus-area definitions and review notes](FOCUS-AREAS.md) explain the decisions; the full record-by-record audit is in `data/focus-area-review.json`.

## Working on the code

The interface and data are in `public/`. `model.js` handles filtering and normalization, `charts.js` calculates the chart data, and `chart-export.js` and `chart-actions.js` handle exports and sharing. `tracker-view.js` handles Tracker and family views, `explore.js` handles reproducible filters and legislative stages, and `changelog.js` renders the dated updates. `server.mjs` runs the local server.

Run the checks with:

```sh
npm test
```

They cover the bill data, filters, counts, engagement links, exports, chart links, build, and server.

`npm run start:secure` starts the protected server after `ATLAS_PASSWORD` is set in its environment. `npm start` remains the local static preview. `npm run audit:trends` checks all chart scopes against the current federal dataset, including reviewed companions and approved candidate additions; the last audit is saved in `data/trends-audit.json`.

© 2026 Arik Karim

## GitHub Pages

The deployment workflow runs the checks, builds the versioned site into `dist/`, and publishes that output whenever I push to main. In the repository's Pages settings, the publishing source should be GitHub Actions. The project URL is https://arikkarim.com/atlas/ because my account's Pages site uses that domain. The hosted site runs entirely in the browser; the Node server is only needed for local use.

## Congress.gov updates

I use the Congress.gov API to refresh the tracked bills daily at 11:23 UTC and when I update the sync script or source data. The API key is stored as the GitHub Actions secret `CONGRESS_GOV_API_KEY`; it is never sent to visitors. I can also run **Sync Congress.gov data** manually from the Actions tab. A successful refresh automatically redeploys the site.

Before updating a bill, the sync checks its Congress, bill type, number, and title against the official record and its alternate titles. It ignores differences in punctuation, leading articles, and title years. A mismatch is saved for review instead of replacing the tracked bill with an unrelated record. I also review title differences such as acronym expansions and record approved matches in `data/congress-identities.json`. Approvals are tied to the exact source title, bill identity, and official title. The Tracker displays official titles, while older names stay searchable. Focus areas, SIIA engagement, public-material links, and my summaries remain my research.

The original 202-bill baseline has verified official records; subsequent approved additions follow the official-source review process described above. I corrected the AI public-awareness proposal from S.4596 (its 118th Congress number) to S.1699 in the 119th Congress, including its sponsor, date, cosponsors, action, and summary. The correction is recorded in `data/congress-corrections.json`. Trends and chart exports use the same updated records as the Tracker.

The source dataset is `public/bills.json`, the official snapshot is `public/congress-data.json`, and the review report is `data/congress-sync-report.json`. Bill details show when the official record was checked. If a request fails, Atlas keeps previously verified facts with their original verification date; a completely unsuccessful refresh leaves the last published snapshot intact.

For local refreshes, set `CONGRESS_GOV_API_KEY` in the process environment and run `npm run sync:congress`. No API key is needed to view the site or run the tests.

## Reviewing new federal introductions

Every six hours [independent discovery](../.github/workflows/federal-discovery.yml) checks both GovInfo BILLSTATUS archives for new and changed House and Senate introductions. It compares Congress, chamber, number, and source fingerprints against its last successful checkpoint and reads available official text and CRS summaries. An unchanged archive produces the same review entries. Missing text is reconsidered when GovInfo updates the record. Source retrieval errors stay on the retry list.

Open the [federal review checklists](https://github.com/ArikKarim/atlas/issues?q=is%3Aissue+is%3Aopen+in%3Atitle+%22Federal+intake+review%22). Read the proposed summary, focus areas, and cited provision, then check **Publish** on the bill. A repository writer’s checkbox approval rechecks the current official source, fills in the sponsor, cosponsors and action history, and updates the tracker, review ledger, and trends in one commit. Tests and the production build must pass before the workflow pushes and deploys the entry. The checklist receives a per-bill publication status. After Pages deploys and the live data is verified, **View bill** opens the permanent Atlas record. Stale approvals link to the current official text and discovery posts the replacement entry when available. Repeating an approval is safe. A changed draft needs a new approval. Separate issue batches preserve existing approvals when new bills arrive.

The [editorial queue](../data/intake/REVIEW.md) also lists ambiguous and text-pending leads. An official purpose and specific provision or substantive CRS passage must support a proposed entry. Apply the existing material AI-impact test before approving. Source-linked discussion-draft matches still need an identity check. SIIA engagement requires its own evidence.

The currently published tracker covers the 119th Congress. The discovery repository variable `ATLAS_INTAKE_CONGRESS` selects a separate Congress-qualified checkpoint. A later Congress can be staged independently while the public tracker still uses 119th Congress identifiers.

### Reproducing the monthly backtest

Run these commands from the repository root with Node 24 and Python 3.11 or newer. The backtest creates a disposable copy, simulates checkboxes, reruns publication, tests the expanded dataset and builds the site. The [December 21 results](../data/intake/backtest-2026-12-21.json) cover November 22 through December 21, 2026. Later GovInfo revisions can change a replay.

```sh
python3 scripts/intake/sources.py --cache /tmp/atlas-intake --from-date 2026-11-22 --to-date 2026-12-21 > /tmp/atlas-intake.jsonl
node scripts/intake/backtest.mjs /tmp/atlas-intake.jsonl /tmp/atlas-backtest.json
```

## Finding bills I may have missed

A separate weekly Congress.gov reconciliation builds a candidate review queue. It scans all 119th Congress House and Senate bill titles, available CRS summary versions from the start of the Congress, and related-bill links for bills already in Atlas. Discovery rules cover all 22 existing Atlas focus areas as leads, without prioritizing any category. It retrieves official sponsors, actions, and subjects for discovered candidates. It does not search full bill text or scan every bill's subjects.

I review candidates in `data/candidate-review.html`, a standalone page I can download and open locally. Every included bill must materially affect AI; an explicit AI mention is neither necessary nor sufficient. Existing focus areas describe the kind of impact, but category membership alone does not qualify a bill. The same threshold applies to all categories, both chambers, and companions. Automated screening separates apparent AI policy from cases needing AI-impact verification, incidental matches, and unrelated acronyms. It never makes inclusion decisions. The review page shows category definitions and evidence, requires an AI-impact rationale and official citation before Include, and supports notes, search, filters, and JSON or CSV export. Omnibus bills need a relevant section citation. The source-scan date stays separate from the scope-screening date. This review page is kept outside the public site; [the Markdown list](../data/CANDIDATE-REVIEW.md) preserves the complete audit queue.

To regenerate the queue locally, set `CONGRESS_GOV_API_KEY` and run `npm run discover:congress`. To save exported decisions in the repository, run `npm run review:candidates -- --import path/to/atlas-candidate-decisions.json`. Decisions are tied to bill IDs and official titles; a changed title needs a new review. Included candidates still need a reviewed update with focus areas, a summary, and separately verified SIIA engagement before they enter the Tracker or Trends. Discovery never writes to the published bill dataset.

The [remaining 239-candidate review](../data/MATERIAL-AI-IMPACT-REVIEW.md) records 111 Include recommendations, 101 Exclude findings, and 27 Defer findings. `data/material-impact-review.json` preserves individual rationales, exact official GovInfo text versions, section excerpts, source hashes, and supporting sources for indirect AI effects. Text was available for 238; S.5835 remains deferred without text or a CRS summary. The user approved all 111 Include findings for publication; `data/material-impact-additions.json` preserves that batch and its summaries, and brought the Tracker to 471 bills at the time. The review initially excluded or deferred 128 candidates. The subsequent filing review added H.R.2657 after verifying its effect on AI-powered child-safety tools. The sheet distinguishes these findings from discovery heuristics. Changed titles, latest actions, or summary dates invalidate the displayed source finding until reviewed again; its citation remains an audit of the version actually checked. Older browser decisions cannot override newly saved reviews, while later user edits remain available.

## Companion bills

I use Congress.gov’s related-bill records to identify House–Senate counterparts, checking matching official titles and substantive purpose. A generic related-bill link alone does not make two proposals companions. Reviewed additions are recorded in `data/companion-additions.json`, and `data/companion-audit.json` lists the relationships used by the site. The daily workflow fills these approved additions with official sponsors, cosponsors, introduction dates, and actions, then refreshes the full tracker.

Companion coverage counts each tracked bill once. Introduction-gap charts group connected companions into bill families and compare the earliest House introduction with the earliest Senate introduction, counting each family once. This avoids counting multiple House versions as separate cross-chamber gaps. Exact dates and family members are available below the chart.

## Legislative stages and change history

The action-history workflow retrieves every official action for tracked federal bills. Stages are derived from the actions on that bill: introduction/referral, committee activity, House passage, Senate passage, passage in both chambers, or enactment. A motion to pass a bill is not passage, and an enacted companion does not make another version enacted. The stage shown is the furthest milestone reached; the full latest action remains in Details.

Action histories refresh daily at 11:53 UTC and when the action-sync code changes. The API key stays in the existing repository secret. `public/lifecycle.json` contains the histories. The main Congress.gov sync records substantive changes to official facts in `public/official-changes.json`, excluding refresh timestamps. `public/research.json` records editorial review dates, category definitions, and research events. Twenty summaries were cleaned to keep companion numbers and procedural facts in their structured fields.


## Code organization

The browser entry point coordinates navigation and data loading. Tracker, Trends, bill details, Changelog, and theme behavior live in separate modules. Charts on the page and exported charts share one set of data specifications. Shared formatting, CSV protection, file downloads, sort options, and engagement classification each have one implementation.

Run `npm run build` to prepare `dist/` for GitHub Pages. The build automatically versions the entire JavaScript and CSS dependency graph from its contents; source imports do not need manual cache-version edits. `npm start` continues to serve the source locally, and `npm run start:secure` retains the prepared server-protected deployment.

The scope rules and review checklist in `public/scope.js` also appear in the candidate review page, so inclusion decisions use the same criteria as the published documentation. SIIA engagement does not determine inclusion.

## Lead sponsor search

The tracker searches the displayed `sponsor` field and full-name aliases in each identity-verified Congress snapshot record's `sponsorNames` array. Name matching accepts case-insensitive partial names, common congressional titles, reversed `Last, First` names, accents, and spacing. Existing text search and combined filters remain available; chart sponsor selections continue to use the exact displayed sponsor.

The initial full-name backfill (2026-12-01) covers all 202 records. Names came from the [current](https://unitedstates.github.io/congress-legislators/legislators-current.json) and [historical](https://unitedstates.github.io/congress-legislators/legislators-historical.json) congress-legislators datasets, matched uniquely by surname, party, state, chamber, and term covering the introduction date. The Puerto Rico delegate's official full name supplies his displayed surname Hernández. Future Congress.gov syncs retain sponsor `firstName`, `middleName`, `lastName`, and `fullName` as search aliases while keeping the abbreviated display format.

The [111-bill SIIA engagement audit](../data/SIIA-ENGAGEMENT-REVIEW.md) records 3 endorsements, 7 other confirmed engagements, and 101 bills without qualifying public evidence found. The underlying `data/siia-engagement-review.json` keeps every bill decision, source, search query, and rejected historical or unrelated lead. New bill details and engagement links distinguish opposition, provision-specific support, and lobbying from whole-bill endorsement. Public lobbying disclosures establish activity, not a position.
