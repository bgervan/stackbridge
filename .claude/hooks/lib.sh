# Shared by the hooks. A hook must never block Claude because this machine lacks a tool:
# it says why the check was skipped and exits 0. Only a failing check blocks (exit 2).

skip() {
  echo "StackBridge hook skipped: $1" >&2
  exit 0
}

# Same range as "engines" in package.json (set by Nuxt).
require_toolchain() {
  command -v node >/dev/null 2>&1 || skip "Node.js not found (needs 22.22+, 24.15+ or 26+)."
  node -e '
    const [major, minor] = process.versions.node.split(".").map(Number)
    process.exit(major >= 26 || (major === 24 && minor >= 15) || (major === 22 && minor >= 22) ? 0 : 1)
  ' || skip "Node.js $(node -v) is too old (needs 22.22+, 24.15+ or 26+)."
  command -v pnpm >/dev/null 2>&1 || skip "pnpm not found (run: corepack enable)."
  [ -d "$CLAUDE_PROJECT_DIR/node_modules" ] || skip "dependencies not installed (run: pnpm install)."
}

# Prints one string field of tool_input from the hook's JSON on stdin. Uses Node, so no jq needed.
tool_input() {
  node -e '
    let raw = ""
    process.stdin.on("data", chunk => { raw += chunk }).on("end", () => {
      try {
        const value = JSON.parse(raw).tool_input?.[process.argv[1]]
        if (typeof value === "string") process.stdout.write(value)
      }
      catch {}
    })
  ' "$1"
}
