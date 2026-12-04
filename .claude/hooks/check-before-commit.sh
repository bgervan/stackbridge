#!/usr/bin/env bash
# PreToolUse hook: blocks `git commit` (exit 2) until lint, typecheck and tests pass.
set -uo pipefail
command=$(jq -r '.tool_input.command // empty')
[[ "$command" == *"git commit"* ]] || exit 0
cd "$CLAUDE_PROJECT_DIR"
for check in lint typecheck test; do
  if ! out=$(pnpm -s "$check" 2>&1); then
    echo "Commit blocked: pnpm $check failed." >&2
    echo "$out" | tail -25 >&2
    exit 2
  fi
done
