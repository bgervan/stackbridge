# Work log

Record the decisions that shaped your solution, and why you made them. Pick real choices you had to weigh, not every small step. Judges and reviewers read this alongside your code, demo and agent files.

Keep it short: a few lines per field is enough. Don't put your name or other personal details in this file.

Each decision has an ID (`D1`, `D2`, …). Commits that carry it out end with a `Decision: Dn` trailer, so `git log --grep="Decision: D4"` lists them.

## About your build

| | |
|---|---|
| Stack you built in | TypeScript (Node.js) |
| Interface (API, CLI, UI, other) | Web UI (Nuxt 4) on top of a JSON HTTP API |
| Coding agent(s) and model(s) | Claude Code, Claude Opus 5.5 |
| LLM used in the agent feature | Claude (Anthropic API), `claude-opus-5-5` by default |
| Extensions built, if any | Quiz verification (D12), CV import (D13), goal comparison, time planning with .ics export, Markdown export (D14), MCP server (D16), path map (D17), Docker Compose (D18), LLM eval (D19) |

## Decisions

### D1. Build in TypeScript (Node.js) rather than PHP

- **When:** day 1 · **Area:** architecture
- **Context:** my distance tier is Close, so I could pick TypeScript (Node.js) or PHP. Judges score how idiomatic the code is and how the agent feature behaves when the LLM fails.
- **Options considered:** PHP with Laravel; TypeScript on Node.js.
- **Choice:** TypeScript (Node.js), strict mode.
- **Why:** the Anthropic TypeScript SDK ships Zod helpers for structured outputs and typed tools, so one Zod schema validates HTTP input, LLM output and tool input. Static types also make the failure paths (refusal, timeout, bad JSON) explicit. Trade-off: Laravel gives more structure out of the box; here I have to choose the structure myself.
- **Agent's role:** the agent compared both stacks against the scoring rules and recommended TypeScript; I confirmed it fits me better.
- **Commits:** _see `git log --grep="Decision: D1"`_

### D2. One Nuxt 4 full-stack app with a framework-free domain core

- **When:** day 1 · **Area:** architecture, interface
- **Context:** the five capabilities have to be shown on screen in a 3-minute video, and the code should read as idiomatic TypeScript.
- **Options considered:** CLI only; Fastify API with a separate Vite SPA; Nuxt 4 (Nitro server routes and Vue pages in one app).
- **Choice:** Nuxt 4 with Nuxt UI. Business rules live in `server/domain/` as plain TypeScript functions with no Nuxt imports, so they can be unit-tested with Vitest and reused by the API routes and the agent tools. The services in `server/utils/` are tested against a real SQLite file with the real migrations, the AI off or a fake client, and the MCP server through a real MCP client (`tests/services/`); `pnpm test:coverage` holds server code at 90% of lines.
- **Why:** one process and one `pnpm dev` for judges, and a UI that is quick to build and readable on video. Trade-off: Nitro's auto-imports hide some wiring, which is why the domain core stays explicit with plain imports.
- **Agent's role:** the agent scaffolded the app. I steered it away from the TypeScript 7 beta, which typescript-eslint does not support yet, and pinned TypeScript 6.
- **Commits:** _see `git log --grep="Decision: D2"`_

### D3. Encode project rules for the coding agent in CLAUDE.md plus a lint hook

- **When:** day 1 · **Area:** agent setup, tooling
- **Context:** most code is written by Claude Code; I want its output to follow the same architecture and style without repeating myself in every prompt.
- **Options considered:** rely on prompts per task; a CLAUDE.md only; CLAUDE.md plus hooks that enforce rules mechanically.
- **Choice:** `CLAUDE.md` with architecture rules (pure domain core, LLM fallback contract, no secrets), a PostToolUse hook that runs `eslint --fix` on every edited file and feeds remaining errors back to the agent, a `/decision` command for this log, and deny rules for `.env` reads and history rewrites.
- **Why:** rules in a file are reviewable and versioned. After a lint error slipped into a commit on day 1, I added a PreToolUse hook that blocks `git commit` until lint, typecheck and tests pass. The edit hook catches style drift at the moment it happens instead of in a big cleanup commit. Trade-off: a little latency on every edit. The hooks need only bash, Node.js and pnpm, and skip with a note when one is missing or `pnpm install` has not run, so they never block someone just reviewing the repo.
- **Agent's role:** the agent drafted the files; I chose which rules are hard (hook/deny) and which are guidance.
- **Commits:** _see `git log --grep="Decision: D3"`_

### D4. Treat the skill tree as prerequisites, and add curated edges and goal templates on top

- **When:** day 1 · **Area:** data
- **Context:** `skills.json` is a tree of `{id, name, parent_id}` only. It has no notion of roles or prerequisites, and some real prerequisites are missing (Docker is not under Kubernetes, React is not under Next.js).
- **Options considered:** use the tree as-is; let the LLM invent requirements and prerequisites every time; a small curated layer (role/stack templates and extra "learn before" edges) validated against the graph, with the LLM adding more at runtime.
- **Choice:** parent = prerequisite; `data/prerequisites.json` adds about 30 edges; `data/goal-templates.json` has 8 roles and 7 target stacks. Everything is validated at load (unknown ids or cycles throw). Implied prerequisites are capped at level 3, and only added for requirements not met yet (day 2 fix: a met REST API no longer pulled in JSON and JavaScript). Manual add/remove overrides apply before and after the expansion, so removing a skill also removes what only it pulled in. Free-text project goals fall back to a whole-word keyword match on skill names.
- **Why:** the gap analysis stays explainable (every item has a source and reason) and works with no LLM. Trade-off: the curated data reflects my judgment and is small.
- **Agent's role:** the agent proposed the edge list; I removed ambiguous keyword aliases ("go", "rest") after spotting false positives in tests.
- **Commits:** _see `git log --grep="Decision: D4"`_

### D5. Deterministic topological path, finished steps kept on re-plan

- **When:** day 1 · **Area:** architecture
- **Context:** the learning path must respect prerequisites, be stable between runs (so diffs mean something), and survive goal changes without losing progress.
- **Options considered:** let the LLM order the steps; sort by tree depth only; Kahn topological sort with a fixed tie-break.
- **Choice:** Kahn's algorithm over the transitive prerequisites inside the gap, tie-broken by tree depth, then gap size, then name. A step counts as blocked while any of its dependencies is still open. Re-planning keeps done steps at the top and returns a diff (added, removed, reordered, hours before/after).
- **Why:** same input gives the same path, every ordering rule is unit-tested, and the AI can only add validated edges, never reorder freely. Trade-off: the order is "correct" but not personalised; the AI explains and enriches it instead.
- **Agent's role:** the agent wrote the algorithm and tests; I asked for the "direct dependencies only" display rule so a step does not list its whole ancestry.
- **Commits:** _see `git log --grep="Decision: D5"`_
- **Looking back:** screenshots showed Redis and Docker before Node.js and "DevOps" as a 43 h step; refined in D11.

### D6. SQLite through Drizzle and libsql, with immutable path versions

- **When:** day 1 · **Area:** data
- **Context:** judges must run the app locally with no setup, and the progress check has to show what changed when the path changes.
- **Options considered:** in-memory store; Postgres in Docker; SQLite with `better-sqlite3`; SQLite with `@libsql/client`; Node's built-in `node:sqlite` (no Drizzle driver yet).
- **Choice:** Drizzle ORM on libsql, file in `.data/`. Migrations are generated by drizzle-kit and applied with seeding at server start. Every re-plan inserts a new `learning_paths` version with its diff; steps of old versions are never edited.
- **Why:** `pnpm dev` is the whole setup; libsql ships prebuilt binaries, so there is no native build on new Node versions. Versioned paths give history and diffs for free. Trade-off: one more table and copying steps on each re-plan.
- **Agent's role:** the agent checked which Drizzle drivers the installed version ships before choosing; I asked for versions instead of mutating one path in place.
- **Commits:** _see `git log --grep="Decision: D6"`_

### D7. AI calls never throw: one runner, typed failure reasons, deterministic fallback

- **When:** day 1 · **Area:** agent feature, error handling
- **Context:** judges score how the agent feature behaves when an LLM call fails, and the demo must show it.
- **Options considered:** try/catch around each call site; retries until success; a single runner that turns every failure into a typed status, with a deterministic result behind every AI feature.
- **Choice:** `createAiRunner().run()` returns `{ ok, value | status }`. SDK errors are classified most-specific-first (timeout, connection, auth, rate limit, API error); refusals, truncation and schema mismatches become `AiOutputError`. Each response carries `ai: { status, reason, detail }` for the UI. `LLM_MODE=off|chaos` (or an `llm_mode` cookie from the UI) disables AI or injects random failures. The cookie can only lower the mode, never turn back on AI the server has off (`resolveAiMode`).
- **Why:** callers stay simple and cannot forget a failure path; chaos mode makes the fallback testable and demoable on demand. Trade-off: a fallback answer is plainer (keyword match instead of AI interpretation).
- **Agent's role:** the agent proposed per-feature fallbacks; I asked for the single runner and the per-browser cookie so the video can flip modes without restarting.
- **Commits:** _see `git log --grep="Decision: D7"`_

### D8. Claude Opus 5.5 with structured outputs, validated again against the graph

- **When:** day 1 · **Area:** agent feature
- **Context:** the model must map free text onto 100 known skill ids and write per-step notes; hallucinated ids or cycles would corrupt the path.
- **Options considered:** free-text answers parsed by hand; JSON mode with a prompt; structured outputs from Zod schemas, then domain validation.
- **Choice:** `client.beta.messages.parse` with `betaZodOutputFormat`, server-side refusal fallbacks, `effort` per task (medium for interpretation, low for notes). The skill catalog goes in a cached system prompt. Output is re-validated item by item: unknown ids dropped, new prerequisite edges accepted only if acyclic, and every drop is reported as a note.
- **Why:** one schema gives types, API constraints and validation. The AI may add requirements and edges but never reorders the path itself. Trade-off: Opus is slower than smaller models; path notes are therefore fetched after the path renders.
- **Agent's role:** the agent checked the installed SDK's types for `parse`, `fallbacks` and the error classes before writing code; I chose to keep notes asynchronous.
- **Commits:** _see `git log --grep="Decision: D8"`_

### D9. One dashboard per user, a tab per capability, AI never blocks rendering

- **When:** day 1 · **Area:** interface
- **Context:** the video must show five capabilities in under three minutes, including the AI failing.
- **Options considered:** separate pages per capability; a single scrolling page; one dashboard with tabs (Profile, Goal & gap, Learning path) sharing one data refresh.
- **Choice:** tabs on `/users/[userId]`; any change refreshes profile, gap and path together, and the path shows a diff banner after each re-plan. AI notes load after the path renders, with skeletons and a retry button. A header switch sets AI to live/off/chaos for this browser. Prop types come from Nitro's `InternalApi`, so UI and API cannot drift.
- **Why:** every capability is one click away for the demo, and a slow or failing model is visible but harmless. Trade-off: refetching all three resources on each change is simple but not minimal.
- **Agent's role:** the agent built the panels with Nuxt UI; the Chrome extension was not connected, so it checked server-rendered HTML; I reviewed the screens by hand.
- **Commits:** _see `git log --grep="Decision: D9"`_

### D10. The coach is a tool-using agent over the same services as the UI

- **When:** day 1 · **Area:** agent feature, architecture
- **Context:** "show how the LLM changes the experience": a chat that only gives advice does not change anything; one with free database access is risky.
- **Options considered:** advice-only chat with the plan pasted into the prompt; Managed Agents with a hosted sandbox; the SDK tool runner (beta) with a small set of tools that call the existing services.
- **Choice:** `client.beta.messages.toolRunner` with nine Zod tools (status, search, goal, skill level, gap add/remove, complete step, hours). Every tool goes through the same validated service as the HTTP API, so the coach is bound by the same rules (a blocked step stays blocked). Tool errors go back to the model as text; actions are listed under each reply. The client keeps the chat history. Without the AI, the coach answers with the deterministic status. Every plan change (skill, gap, goal) goes through `server/utils/plan-changes.ts`, which checks the skill id and re-plans for routes and tools alike; before, a tool call could store an unknown skill id.
- **Why:** the agent changes the plan in plain language ("drop microservices, I only have 4 h/week") while the domain keeps it consistent. Managed Agents would add hosting and session cost for nine local function calls. Trade-off: no streaming yet, so a long turn shows a spinner.
- **Agent's role:** the agent tested the tool wiring with a scripted fake runner; I limited the loop to 8 iterations and asked for visible action badges.
- **Commits:** _see `git log --grep="Decision: D10"`_

### D11. Umbrella categories are not prerequisites; foundations that unlock most come first

- **When:** day 2 · **Area:** data, path ordering
- **Context:** reviewing screenshots, the "Node.js Backend" path started with Redis and Docker (roots sort first by depth) and contained "DevOps" and "API" as full steps, only because Kubernetes and REST API are filed under them.
- **Options considered:** hide category steps in the UI; give them a small fixed estimate; mark umbrella nodes in the data so their child edges are not prerequisites, and re-rank ready steps.
- **Choice:** `umbrellas` in `data/prerequisites.json` (DevOps, API, AI, QA, Mobile, …; validated at load). Ready steps are ranked by how many remaining steps they unlock, then gap size, then name.
- **Why:** the path now opens with JavaScript, Node.js and REST API, and Alex's backend path dropped two artificial steps. Still deterministic and unit-tested. Trade-off: one more curated list to maintain.
- **Agent's role:** the agent spotted both issues in its own screenshot tour; I agreed to fix the data rather than the UI.
- **Commits:** _see `git log --grep="Decision: D11"`_

### D12. Prove a step with an AI quiz; the pass rule and the fallback stay deterministic

- **When:** day 2 · **Area:** agent feature (extension: quiz verification)
- **Context:** "Mark done" is self-reported. A check should mean something, but must still work when the AI is down.
- **Options considered:** model decides pass/fail; client sends questions back for grading; questions stored server-side, the model judges each answer, our code applies the pass rule.
- **Choice:** `skill_checks` table keeps the questions (and hidden "look for" notes). The AI writes 3 questions and grades each answer; at least 2 of 3 passes and completes the step through the same rule as "Mark done". Answers go to the grader in `<answer>` tags with an instruction to judge, not follow them. Without the AI: a self-check list per level gained (plus the step's milestone), all ticked to pass. A grading failure stores nothing, so the user can retry.
- **Why:** answers cannot be graded against forged questions, and a model's "passed: true" cannot override the rule. Trade-off: one more table and route pair.
- **Agent's role:** the agent proposed the self-check fallback; I asked that the pass threshold live in the domain.
- **Commits:** _see `git log --grep="Decision: D12"`_

### D13. CV import is a reviewed preview, never a silent overwrite

- **When:** day 2 · **Area:** agent feature (extension: CV import)
- **Context / options:** let the AI write skills straight into the profile; or return a preview the user edits and applies.
- **Choice:** the AI reads the CV (fenced in `<cv>` tags, conservative levels, evidence per skill, ids validated); without it, whole-word name matching at level 2 and "N years" for experience. Umbrella names such as "Mobile" are never keyword-matched. The preview pre-selects only new skills and raises; one apply, one re-plan.
- **Why:** an import must not lower a level the user set by hand, and a keyword match is not proof of depth. Trade-off: one extra click.
- **Commits:** _see `git log --grep="Decision: D13"`_

### D14. Goal comparison, dates and exports reuse the path rules, computed on the server

- **When:** day 2 · **Area:** extensions (compare goals, time planning + .ics, Markdown export)
- **Choice:** `compareGoals` runs the real gap and path rules for every template (highest coverage first, reached goals marked); `scheduleSteps` lays open steps end to end at the weekly hours with calendar-day arithmetic; `toICalendar` writes RFC 5545 all-day events (escaped, folded). Both are pure and tested. The same schedule feeds the step dates, the "done by" date, the .ics and the Markdown export.
- **Why:** one source of numbers, so the card, the calendar and the export never disagree. Trade-off: a schedule is a plain sequence, with no parallel steps and no holidays.
- **Commits:** _see `git log --grep="Decision: D14"`_

### D15. Agent logs: whitelist the entries, scrub the strings, verify, review before committing

- **When:** day 2 · **Area:** agent practice
- **Choice:** `pnpm logs:export` keeps only user/assistant/system entries and a few fields (no account ids or request metadata), scrubs paths, emails, names, key-like strings and private links, drops images, writes `.jsonl` plus readable `.md`, and exits 1 if a probe still matches. Personal words not derivable from git live in a git-ignored `.scrub-terms`. Exports stay git-ignored until one final, reviewed export. Tool calls that worked outside the project folder keep only their description, so other projects on the machine are not published.
- **Why:** history is never rewritten, so anything committed once is public forever. The verifier already caught account ids that a tool output had printed. Trade-off: the logs land in one commit at the end, not day by day.
- **Commits:** _see `git log --grep="Decision: D15"`_

### D16. One tool list for the in-app coach and an MCP server

- **When:** day 2 · **Area:** agent feature (extension: MCP server)
- **Choice:** the nine coach tools became `learnerTools()`: name, description, Zod schema, read-only flag and a `run` that validates its input itself. The coach maps them to `betaZodTool`; `/mcp/[userId]` (Streamable HTTP, stateless) registers the same list with the MCP SDK. Tool errors come back as tool results (`isError`), so a client agent sees "Finish Docker first".
- **Why:** two agent entry points with one set of rules; a separate stdio process would have duplicated the database wiring. Trade-off: no auth, so local use only.
- **Commits:** _see `git log --grep="Decision: D16"`_

### D17. Path map from the same graph, laid out by prerequisite depth

- **When:** day 2 · **Area:** interface (extension: graph visualization)
- **Choice:** `buildPathMap` (pure) returns steps and met requirements with the nearest prerequisite links (transitive reduction) and a layer per node (longest prerequisite chain). The UI renders columns of HTML cards and draws SVG curves from their measured positions, coloured by edge origin (tree, curated, AI). No graph library.
- **Why:** shows *why* the order is what it is, in a form that films well. Building it exposed a gap bug (prerequisites of met skills were added), fixed under D4. Trade-off: no zoom or drag.
- **Commits:** _see `git log --grep="Decision: D17"`_

### D18. A self-contained production build, and Docker as the one-command run

- **When:** day 2 · **Area:** tooling (extension: Docker Compose)
- **Choice:** a two-stage Dockerfile (pnpm pinned through `packageManager`) and `compose.yaml` with a data volume. Smoke-testing `.output` on its own showed libsql's native binary missing (its package name is computed at runtime), so `nuxt.config.ts` resolves it at build time and adds it to Nitro's trace.
- **Why:** judges without Node get the app in one command, and `node .output/server/index.mjs` now really works. Verified: image builds, serves pages, API and MCP, and keeps data across restarts. Trade-off: `ant auth login` does not reach the container, so AI there needs `ANTHROPIC_API_KEY`.
- **Commits:** _see `git log --grep="Decision: D18"`_

### D19. Measure the project-goal agent against a labelled set, with the fallback as baseline

- **When:** day 2 · **Area:** agent quality (extension: eval)
- **Choice:** `evals/project-goals.json` (8 fictional projects, explicit and implicit) and `pnpm eval`: micro precision/recall per group. The keyword fallback runs offline; the AI runs with `EVAL_AI=1` and credentials.
- **Result so far:** fallback 94% precision / 84% recall on explicit descriptions, 0% on implicit ones. That defines the AI's job and exposed an empty-goal bug (fixed under D7). AI (Opus 5.5, 7 Dec): recall 95% (implicit 92%) at 58% precision; it adds plausible extras (Git, REST API), so precision is the next thing to tune.
- **Commits:** _see `git log --grep="Decision: D19"`_

## Anything else

- **Limitations:** no sign-in: users are picked from a list, and the API and MCP endpoint trust the user id, so this is a local, single-user demo. SQLite in one process. The coach answers in one block (no streaming). The project-goal AI over-suggests (58% precision, D19). The Vue UI has no component tests; the demo recording and the smoke test drive it.
- **Next steps:** authentication before any deployment; streaming coach replies; tune the project prompt against the eval set; Playwright tests for the five capabilities.
- **Demo video:** 2:47, no voice-over, recorded from the real app with live Claude and edited with HyperFrames. Music: LukHash - Proxima.
