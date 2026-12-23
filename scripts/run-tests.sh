#!/usr/bin/env bash
# Runs the end-to-end test scripts against a running backend (localhost:4000).
# Fails if any script crashes or prints a ❌.
# Usage: bash scripts/run-tests.sh            (all scripts)
#        bash scripts/run-tests.sh try-phase4 (only some)
set -u
cd "$(dirname "$0")/../server"

if ! health=$(curl -sf http://localhost:4000/health); then
  echo "❌ Backend is not running on localhost:4000. Start it first: cd server && BATTLE_KINDS=code npm run dev"
  exit 1
fi
# The tests send known answers to coding problems, so the backend must only pick those
if ! grep -q '"battleKinds":\["code"\]' <<< "$health"; then
  echo "❌ Start the backend with BATTLE_KINDS=code for the tests: cd server && BATTLE_KINDS=code npm run dev"
  exit 1
fi

SCRIPTS="${*:-try-sandbox try-queue try-modes try-battle-checks try-marathon try-auth-flows try-phase1 try-phase2 try-phase3 try-phase4 try-v21-phase1 try-v21-phase2 try-v21-phase3 try-v21-phase4 try-v21-phase5 try-v22-question-bank}"
problems=0

for t in $SCRIPTS; do
  out=$(npx tsx "src/scripts/$t.ts" 2>&1)
  code=$?
  pass=$(grep -c "✅" <<< "$out" || true)
  fail=$(grep -c "❌" <<< "$out" || true)
  if [ "$code" -ne 0 ] || [ "$fail" -gt 0 ]; then
    echo "❌ $t: $pass passed, $fail failed (exit $code)"
    grep -E "❌|Error" <<< "$out" | head -10
    problems=$((problems + 1))
  else
    echo "✅ $t: $pass passed"
  fi
done

echo "Done: $problems script(s) with problems"
[ "$problems" -eq 0 ]
