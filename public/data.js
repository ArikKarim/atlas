import { withReviewedCompanions } from "./companions.js";
import { normalize } from "./model.js";
import { applyCongressData } from "./congress.js";
import { decorateBills } from "./explore.js";

export function buildBills(rows, official, lifecycle) {
  return withReviewedCompanions(decorateBills(applyCongressData(normalize(rows), official), lifecycle));
}
