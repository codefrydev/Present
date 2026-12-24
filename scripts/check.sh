#!/bin/sh
# Type-check, lint and unit tests side by side. Fails if any of them does.
# A fresh clone has no generated route types yet, and tsc needs them.
npx next typegen > /dev/null || exit 1
npx tsc --noEmit & a=$!
npx eslint . & b=$!
npx vitest run & c=$!
fail=0
wait $a || fail=1
wait $b || fail=1
wait $c || fail=1
exit $fail
