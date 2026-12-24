import test from "node:test";
import assert from "node:assert/strict";
import { policyLabel } from "../public/state-view.js";
import { dashboardTopics, policyCounts, policyRates, trifectas } from "../public/state-policy-data.js";

test("State Trends labels use sentence case without changing acronyms or place names", () => {
  for (const [raw, expected] of [
    ["Artificial Intelligence", "Artificial intelligence"],
    ["AI/Digital Literacy", "AI/digital literacy"],
    ["third party audits/Independent audits", "Third party audits/independent audits"],
    ["(product) liability", "(Product) liability"],
    ["California/NY Model", "California/NY model"],
    ["Maryland-style data minimization", "Maryland-style data minimization"],
    ["Require LEA policy", "Require LEA policy"],
    ["PRA (even limited)", "PRA (even limited)"],
    ["AI Bills Introduced", "AI bills introduced"],
  ]) assert.equal(policyLabel(raw), expected);

  for (const [topic, field] of [...dashboardTopics, ...policyCounts, ...policyRates, ...trifectas]) {
    for (const label of [topic, field]) {
      if (typeof label !== "string") continue;
      const display = policyLabel(label);
      assert.equal(display.toLowerCase(), label.toLowerCase());
      assert.equal(policyLabel(display), display);
    }
  }
});
