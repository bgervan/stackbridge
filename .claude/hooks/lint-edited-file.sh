#!/usr/bin/env bash
# PostToolUse hook: auto-fix lint issues in the file Claude just edited.
# Reports remaining problems back to Claude (exit 2) so it fixes them right away.
set -euo pipefail
file=$(jq -r '.tool_input.file_path // empty')
case "$file" in
  *.ts|*.vue|*.mjs) ;;
  *) exit 0 ;;
esac
[ -f "$file" ] || exit 0
cd "$CLAUDE_PROJECT_DIR"
if ! out=$(pnpm exec eslint --fix "$file" 2>&1); then
  echo "$out" >&2
  exit 2
fi
