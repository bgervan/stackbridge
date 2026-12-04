#!/usr/bin/env bash
# PreToolUse hook: blocks `git commit` (exit 2) until lint, typecheck and tests pass.
# Skips with a note (exit 0) when Node.js, pnpm or the dependencies are missing.
set -uo pipefail
source "$(dirname "$0")/lib.sh"
input=$(cat)
[[ "$input" == *"git commit"* ]] || exit 0 # cheap filter, needs no tools
require_toolchain
command=$(printf '%s' "$input" | tool_input command)
[[ "$command" == *"git commit"* ]] || exit 0
cd "$CLAUDE_PROJECT_DIR" || exit 0
for check in lint typecheck test; do
  if ! out=$(pnpm -s "$check" 2>&1); then
    echo "Commit blocked: pnpm $check failed." >&2
    echo "$out" | tail -25 >&2
    exit 2
  fi
done
