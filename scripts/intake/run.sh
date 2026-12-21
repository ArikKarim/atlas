#!/usr/bin/env bash
# This transaction runs in a fresh Actions checkout. A competing push restarts
# verification from the newer main, so stale snapshots cannot replace new bills.
set -euo pipefail
: "${GITHUB_ACTIONS:?Use this transaction only in GitHub Actions}"
mode=$1
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
congress=${ATLAS_INTAKE_CONGRESS:-119}
[[ $congress =~ ^[1-9][0-9]{0,2}$ ]]
state=data/intake/$congress.json
git config user.name 'github-actions[bot]'
git config user.email '41898282+github-actions[bot]@users.noreply.github.com'
for attempt in 1 2 3 4; do
  git fetch --quiet origin main
  git reset --hard origin/main
  if [[ $mode == discover ]]; then
    args=()
    if [[ -f $state ]]; then
      args=(--state "$state")
      if ! node --input-type=module -e "import { screeningVersion } from './scripts/intake/screen.mjs'; import fs from 'node:fs'; const s=JSON.parse(fs.readFileSync(process.argv[1])); process.exit(s.screeningVersion === screeningVersion ? 0 : 1)" "$state"; then
        since=$(node -p "require('./$state').since")
        args=(--from-date "$since")
        rm "$state"
      fi
    fi
    python3 scripts/intake/sources.py --congress "$congress" --cache "$work" "${args[@]}" > "$work/changes.jsonl"
    node scripts/intake/screen.mjs "$work/changes.jsonl" "$state"
  elif [[ $mode == publish ]]; then
    node scripts/intake/publish.mjs
  else
    exit 2
  fi
  node scripts/intake/dashboard.mjs "$state"
  git add data/intake
  if [[ $mode == publish ]]; then
    git add public/bills.json public/congress-data.json public/lifecycle.json public/research.json data/{focus-area-review,candidate-decisions,congress-candidates,trends-audit}.json data/candidate-review.html data/CANDIDATE-REVIEW.md
  fi
  if git diff --cached --quiet; then break; fi
  if [[ $mode == publish ]]; then npm test && npm run build; fi
  git commit -qm "Federal intake: $mode"
  if git push origin HEAD:main; then break; fi
  if [[ $attempt == 4 ]]; then exit 1; fi
done
if [[ $mode == discover && $congress == 119 ]]; then node scripts/intake/review.mjs "$state"; fi
