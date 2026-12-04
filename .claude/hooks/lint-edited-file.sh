#!/usr/bin/env bash
# PostToolUse hook: auto-fix lint issues in the file Claude just edited.
# Reports remaining problems back to Claude (exit 2) so it fixes them right away.
# Skips with a note (exit 0) when Node.js, pnpm or the dependencies are missing.
set -uo pipefail
source "$(dirname "$0")/lib.sh"
input=$(cat)
[[ "$input" =~ \.(ts|vue|mjs)\" ]] || exit 0 # cheap filter, needs no tools
require_toolchain
file=$(printf '%s' "$input" | tool_input file_path)
case "$file" in
  *.ts|*.vue|*.mjs) ;;
  *) exit 0 ;;
esac
[ -f "$file" ] || exit 0
cd "$CLAUDE_PROJECT_DIR" || exit 0
if ! out=$(pnpm exec eslint --fix "$file" 2>&1); then
  echo "$out" >&2
  exit 2
fi
