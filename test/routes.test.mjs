import test from "node:test";
import assert from "node:assert/strict";
import { build } from "../scripts/build.mjs";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { pagePaths, pageUrl, parsePage } from "../public/routes.js";
import { proposals } from "../public/proposals.js";
import { routeState, trackerHash, stateChartHash, patternsHash } from "../public/explore.js";

test("clean routes retain legacy views, chart selections and tracker filters", () => {
  for (const page of pagePaths) {
    const [view, params] = parsePage("/atlas/" + page);
    assert.equal(pageUrl(view, params), "/atlas/" + page);
    assert.deepEqual(routeState("/atlas/" + page), routeState("#" + view + "?" + params));
  }
  for (const p of proposals) {
    const filters = { view:"proposals", proposal:p.id };
    const link = trackerHash(filters);
    assert.match(link, /^\/atlas\/federal\/drafts\/[a-z0-9-]+\/$/);
    assert.deepEqual(routeState(link).filters, filters);
  }
  assert.equal(trackerHash({view:"families"}),"/atlas/federal/companions/");
  assert.equal(patternsHash("House","house-sponsors"),"/atlas/federal/trends/house-sponsors/?chamber=House");
  assert.equal(stateChartHash({chart:"state-ai-share"}),"/atlas/states/trends/ai-share/");
  const filters = {q:"AI & data",chamber:"House",view:"proposals"};
  assert.deepEqual(routeState(trackerHash(filters,2)),{view:"tracker",filters,page:2});
});

test("every direct Pages URL has the gated entry point and resolves assets at the project root", async () => {
  const target = await mkdtemp(path.join(tmpdir(),"atlas-routes-"));
  try {
    const {version} = await build({target});
    for (const page of pagePaths) {
      const html = await readFile(path.join(target,page,"index.html"),"utf8");
      assert.ok(html.includes('id="password-gate"'));
      assert.ok(html.includes("access.js?v="+version));
      const credit = '<a class="atlas-credit" href="https://arikkarim.com/">© 2026 Arik Karim</a>';
      assert.equal(html.split(credit).length - 1, 2);
      for (const [,ref] of html.replaceAll(credit, "").matchAll(/(?:href|src)="([^"]+)"/g)) {
        const url = new URL(ref, "https://example.org/atlas/"+page);
        assert.ok(url.pathname.startsWith("/atlas/"));
        assert.equal(url.hash,"");
        if (url.pathname.endsWith("/")) await readFile(path.join(target,url.pathname.slice(7),"index.html"));
        else if (!url.pathname.endsWith(".ico")) await readFile(path.join(target,url.pathname.slice(7)));
      }
    }
  } finally { await rm(target,{recursive:true,force:true}); }
});
