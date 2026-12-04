# StackBridge — agent guide

Hackathon project ("Go beyond your stack"): build learning paths into an unfamiliar stack.
Stack: **TypeScript (Node.js)**, Nuxt 4 + Nuxt UI, Zod, Drizzle + SQLite (libsql), Vitest, Anthropic TypeScript SDK.

## Commands

- `pnpm dev` — app on http://localhost:3000
- `pnpm test` — Vitest (unit tests, no network)
- `pnpm lint` / `pnpm lint --fix` — ESLint (Nuxt config, stylistic rules)
- `pnpm typecheck` — `nuxt typecheck` (vue-tsc)

Run `pnpm lint && pnpm typecheck && pnpm test` before every commit.

## Architecture rules

- `server/domain/` is **pure TypeScript**: no Nuxt/h3/DB imports, no auto-imports, explicit `import`s, deterministic and unit-tested. Skill graph, gap analysis, path ordering and progress rules live here.
- `server/api/` route handlers stay thin: validate with Zod (`readValidatedBody`, `getValidatedQuery`), call a service in `server/utils/`, return data. Descriptive params (`[userId]`, not `[id]`). Errors via `createError`.
- `server/agent/` holds everything LLM-related. **Every capability must work without the LLM**: the agent enriches results, and on any failure (timeout, rate limit, refusal, invalid output, unknown skill id) we fall back to the deterministic domain result and tell the UI (`ai: { status: 'ok' | 'fallback', reason }`).
- Validate every LLM output and tool input with Zod; drop skill ids that are not in `data/skills.json`.
- One Zod schema per concept, shared by API, agent and UI types (`shared/`).

## Conventions

- Strict TS, no `any`. Prefer `type` aliases and discriminated unions.
- Small commits. A commit that implements a logged decision ends with a trailer line `Decision: Dn`.
- Decisions go in `.worklog/README.md` **in the same commit** as the first code that carries them out. Never squash, rebase or force-push.

## Never

- Commit secrets. `ANTHROPIC_API_KEY` comes from the shell env (or `ant auth login`); `.env*` is git-ignored.
- Put real people's data, client code, absolute home paths or emails in the repo, fixtures or agent logs.
