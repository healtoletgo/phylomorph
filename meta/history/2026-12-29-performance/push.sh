#!/bin/zsh
# pushes once the Mac is quiet; the gate is the push's own
cd /Users/svincent/projects/phylomorph; P=/private/tmp/claude-501/s/693538364120/scratchpad/push.txt
for t in 1 2 3 4; do
  for i in {1..60}; do l=$(sysctl -n vm.loadavg | awk '{print $2}'); (( l < 5 )) && break; sleep 10; done
  echo "$(date +%H:%M:%S) load $l"
  git push origin main > $P 2>&1; code=$?; echo "push exit $code"; grep -E "quick:|main -> main|KILLED|rejected|FAILED" $P
  (( code == 0 )) && break
  grep -q "OVER THE LIMIT" $P || break
  sleep 20
done
git fetch -q; git status -sb | head -3; exit $code
