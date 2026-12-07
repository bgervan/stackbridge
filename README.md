# StackBridge

Learning paths into an unfamiliar stack. Record what you know, pick a goal (a role, a new stack or your own project), see the gap, follow a learning path that adapts when things change, and talk to an AI coach that can update the plan for you. Everything still works when the AI is off or failing.

**Stack:** TypeScript (Node.js): Nuxt 4 (Nitro + Vue), Nuxt UI, Zod, Drizzle ORM on SQLite (libsql), Vitest, Anthropic TypeScript SDK.

## Run locally

Requirements: Node.js 22.22+, 24.15+ or 26+ (`.nvmrc` pins 24; the range comes from Nuxt) and pnpm 10 (`corepack enable` picks the pinned version).

```bash
pnpm install
pnpm dev          # http://localhost:3000. Creates and seeds .data/stackbridge.db on first start.
```

Or with Docker (pass `ANTHROPIC_API_KEY` for the AI features; data lives in a named volume):

```bash
docker compose up --build    # http://localhost:3000
```

A production build without Docker: `pnpm build && node .output/server/index.mjs` (run from the repo root, which holds the migrations).

Three fictional demo profiles are seeded. `pnpm db:reset` deletes the database; it is recreated on the next start.

### AI features (optional)

The app reads Anthropic credentials the standard way. Either sign in once with the Anthropic CLI:

```bash
ant auth login    # or: export ANTHROPIC_API_KEY=...
```

Without credentials every AI feature falls back and says so in the UI.

| Variable | Default | Meaning |
|---|---|---|
| `NUXT_LLM_MODE` | `live` | `live`, `off` (never call the model) or `chaos` (randomly inject timeouts, rate limits, refusals and bad output to show the fallbacks) |
| `NUXT_ANTHROPIC_MODEL` | `claude-opus-5-5` | Model for all AI features |
| `NUXT_LLM_TIMEOUT_MS` | `45000` | Per-request timeout |
| `NUXT_DB_URL` | `file:.data/stackbridge.db` | libsql URL |

The **AI: live / off / chaos** switch in the header overrides the mode for your browser only (cookie), so the fallback path can be shown without restarting.

### Drive a learning plan from Claude Code (MCP)

Each profile has an MCP endpoint with the same nine tools as the in-app coach (status, skill search, goal, skill level, gap add/remove, complete step, hours per week). With the app running:

```bash
claude mcp add --transport http stackbridge http://localhost:3000/mcp/1   # 1 = the user id
```

Then ask Claude Code things like "what's my next step?" or "I finished Linux, mark it done". The tools go through the same validated services as the UI, so a blocked step is refused with the reason. Local use only: the endpoint has no authentication.

## The five capabilities

| Capability | Where | How |
|---|---|---|
| Skill profile | Profile tab, `GET/PUT /api/users/:userId[/skills]` | Skills with level (1–5) and years, experience, learning hours per week, active goal |
| Gap analysis | Goal & gap tab, `GET /api/users/:userId/gap` | Goal requirements + transitive prerequisites from the skill graph and curated edges; each item says why it is there. Add/remove skills manually. |
| Learning path | Learning path tab, `GET /api/users/:userId/path` | Deterministic topological order, hour estimates, ETA from hours per week, AI notes per step |
| Progress check | Learning path tab, `POST …/path/steps/:skillId/complete` or `…/check` | Done steps raise the skill level; blocked steps say what to finish first; "Check me" proves a step with an AI quiz (self-check list without AI); each re-plan keeps done steps and shows a diff and a version history |
| Agent feature | Project goals, AI notes, quiz, CV import, AI coach tab, MCP | Free-text project → skills and extra prerequisites (validated against the graph); per-step coaching notes; a tool-using coach that edits the plan. Every AI result carries `ai.status` and falls back to the deterministic result. |

## Extensions

| Extension | Where |
|---|---|
| CV / LinkedIn import with a review step | Profile tab → "Import from CV" (a fictional sample CV is built in) |
| Quiz verification of a step | Learning path → "Check me" |
| Goal comparison ("which role am I closest to?") | Goal & gap tab: coverage and hours on every role and stack card |
| Time planning with calendar dates, `.ics` export | Learning path: dates per step, "done by", Calendar button |
| Markdown export of the path | Learning path → Markdown button |
| Path map (prerequisite graph) | Learning path → Map |
| MCP server for Claude Code and other agents | `/mcp/:userId`, see above |
| LLM eval with the fallback as baseline | `pnpm eval` (`EVAL_AI=1` to score the AI too) |
| One-command run with Docker Compose | `docker compose up --build` |

## Project layout

```
server/domain/   pure TypeScript rules (skill graph, prerequisites, gap, path, progress), unit-tested
server/agent/    everything LLM: runner + failure classification, structured outputs, coach tools
server/utils/    services used by API routes and coach tools; plan-changes.ts validates and re-plans
server/api/      thin route handlers with Zod validation
server/db/       Drizzle schema, migrations, demo seed
app/             Nuxt UI pages and components
data/            skills.json (challenge graph), goal templates, curated prerequisite edges
tests/           Vitest: domain rules, AI failure handling, services on a real SQLite file (no network)
evals/           labelled project descriptions for `pnpm eval`
scripts/         smoke-test.ts (built app end to end), export-agent-logs.ts (scrubbed session logs)
```

## Checks

```bash
pnpm lint && pnpm typecheck && pnpm test   # before every commit (the Claude Code hook runs these)
pnpm test:coverage                         # fails below 90% of server lines (93.7% today)
pnpm build && pnpm smoke                   # the built app on a fresh database: HTTP API, exports, MCP
```

GitHub Actions runs all of them on every push and pull request (`.github/workflows/ci.yml`).

## How this was built

Built with Claude Code. Agent configuration lives in `CLAUDE.md` and `.claude/` (hooks that lint every edit and block commits until lint, typecheck and tests pass; they are bash scripts that need Node.js and pnpm, and skip with a note instead of blocking when either is missing or `pnpm install` has not run). Decisions are logged in `.worklog/README.md` and linked to commits with `Decision: Dn` trailers.
