#!/bin/sh
# Everything: checks and a sub-path build side by side, then browser tests on that build.
log=$(mktemp)
NEXT_PUBLIC_BASE_PATH=/present NEXT_PUBLIC_GA_ID=G-TEST00000 npm run -s build > "$log" 2>&1 & b=$!
sh scripts/check.sh & c=$!
fail=0
wait $b || { cat "$log"; fail=1; }
wait $c || fail=1
[ $fail = 0 ] && npx playwright test "$@"
