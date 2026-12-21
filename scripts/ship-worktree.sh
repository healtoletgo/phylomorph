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
    bad=$(git diff --name-only --diff-filter=U | grep -v '^docs/' | grep -v '^docs/phylomorph/matter.html$' || true)
    if [[ -n "$bad" ]] || git diff --name-only --diff-filter=U | grep -qE '^docs/phylomorph/(design|kernel)\.html$'; then
      echo "CONFLICT in: $bad (or a hand-written page); work kept in git stash"; exit 1
    fi
    git diff --name-only --diff-filter=U | xargs git checkout -q origin/main -- || { echo "could not take main's copy of the generated files; work kept in git stash"; exit 1; }
    git reset -q
    git stash drop -q
  fi
elif [[ -n "$(git log --oneline origin/main..HEAD)" ]]; then
  echo "no changes, but $(git rev-list --count origin/main..HEAD) commit(s) not on main: replaying them"
  replay=1
else
  echo "nothing to ship"; exit 1
fi
# a failing step shows the tail of its own output and stops
step() { local out; out=$("$@" 2>&1) || { echo "FAILED: $*"; echo "$out" | tail -25; exit 1; }; }
step npm run build
step npm run format
# prototype ships on the quick check (built, typed, linted: seconds); CHECK=check ships on the full one (Chrome look checks, ~25 s)
npm run "${CHECK:-quick}" > ../check.log 2>&1 || npm run "${CHECK:-quick}" > ../check.log 2>&1 || { grep -E "FAIL|not ok|×|error" ../check.log | head -5; git diff -- src tests scripts package.json > "../$(basename "$wt")-unshipped.patch"; echo "CHECK FAILED; work kept uncommitted and saved to ../$(basename "$wt")-unshipped.patch"; exit 1; }
if [[ -z "${replay:-}" ]]; then
  git add -A src docs tests scripts package.json CLAUDE.md
  git commit -q -F "$msg"
fi
left=$(git status --porcelain | grep -v '^??.*node_modules' | grep -v '^?? node_modules' || true)
[ -z "$left" ] || { echo "UNCOMMITTED CHANGES LEFT OUTSIDE THE COMMIT:"; echo "$left"; exit 1; }
# a push main has moved past: replay this worktree's commits onto the new main (generated pages from main, then rebuilt),
# up to three times; a conflict in source stops with the commits kept in this worktree
for try in 1 2 3; do
  pushed=$(git push -q origin HEAD:main 2>&1) && break
  # only a push that main has moved past is replayed; any other refusal (the pre-push gate, auth) is shown and stops
  if ! echo "$pushed" | grep -qE 'non-fast-forward|fetch first|\(.*rejected.*\)|stale info'; then
    echo "PUSH FAILED (not because main moved):"; echo "$pushed" | tail -25; exit 1
  fi
  [[ $try == 3 ]] && { echo "PUSH REJECTED three times because main moved; commits kept here"; exit 1; }
  echo "main moved; replaying onto it"
  git fetch -q
  mine=($(git rev-list --reverse origin/main..HEAD)); was=$(git rev-parse HEAD)
  git reset -q --hard origin/main
  for c in $mine; do
    if ! git cherry-pick --no-commit $c >/dev/null 2>&1; then
      bad=$(git diff --name-only --diff-filter=U | grep -v '^docs/' || true)
      [[ -z "$bad" ]] || { echo "CONFLICT replaying $c in: $bad; worktree put back at $was"; git reset -q --hard $was; exit 1; }
      git diff --name-only --diff-filter=U | xargs git checkout -q origin/main -- \
        || { echo "could not take main's copy of the generated files; worktree put back at $was"; git reset -q --hard $was; exit 1; }
    fi
    step npm run build
    git add -A src docs tests scripts package.json CLAUDE.md meta
    git commit -q -C $c
  done
done
git log --oneline -1
cd ~/projects/phylomorph && git pull -q --ff-only
