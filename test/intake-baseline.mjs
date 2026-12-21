import {readFileSync} from "node:fs";
// Historical cohort assertions below still apply to the original 480 records.
const publications=JSON.parse(readFileSync(new URL("../data/intake/publications.json",import.meta.url)));
export const intakeIds=new Set(Object.values(publications.records).map(r=>r.id));
export const baseline=rows=>rows.filter(b=>!intakeIds.has(b.id));
