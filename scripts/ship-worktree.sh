#!/bin/zsh
# ship-worktree.sh <worktree> <message-file>: carry a worktree's uncommitted work onto origin/main, rebuild, check, commit, push.
# Stops at the first failure; the check is rerun once (its browser test can hang when other Chromes run).
set -euo pipefail
wt=$1; msg=$2
cd "$wt"
git fetch -q
if [[ -n "$(git status --porcelain -- src tests docs scripts package.json | grep -v '^??' || true)$(git status --porcelain -- src tests scripts package.json | grep '^??' || true)" ]]; then
  git stash -q -u
  git reset -q --hard origin/main
  if ! git stash pop -q; then
    # generated pages are rebuilt below, so main's copy will do; any conflict in source stops, keeping the stash
    bad=$(git diff --name-only --diff-filter=U | grep -v '^docs/' | grep -v '^docs/phylomorph/design.html$' || true)
    if [[ -n "$bad" ]] || git diff --name-only --diff-filter=U | grep -qE '^docs/phylomorph/(design|kernel)\.html$'; then
      echo "CONFLICT in: $bad (or a hand-written page); work kept in git stash"; exit 1
    fi
    git diff --name-only --diff-filter=U | xargs git checkout -q origin/main -- && git reset -q
    git stash drop -q
  fi
else
  echo "nothing to ship"; exit 1
fi
npm run build >/dev/null 2>&1
npm run format >/dev/null 2>&1 || true
# prototype ships on the quick check (built, typed, linted: seconds); CHECK=check ships on the full one (Chrome look checks, ~25 s)
npm run "${CHECK:-quick}" > ../check.log 2>&1 || npm run "${CHECK:-quick}" > ../check.log 2>&1 || { grep -E "FAIL|not ok|×|error" ../check.log | head -5; git diff -- src tests scripts package.json > "../$(basename "$wt")-unshipped.patch"; echo "CHECK FAILED; work kept uncommitted and saved to ../$(basename "$wt")-unshipped.patch"; exit 1; }
git add -A src docs tests scripts package.json CLAUDE.md
git commit -q -F "$msg"
left=$(git status --porcelain | grep -v '^??.*node_modules' | grep -v '^?? node_modules' || true)
[ -z "$left" ] || { echo "UNCOMMITTED CHANGES LEFT OUTSIDE THE COMMIT:"; echo "$left"; exit 1; }
git push -q origin HEAD:main
git log --oneline -1
cd ~/projects/phylomorph && git pull -q --ff-only
