# Work log

Record the decisions that shaped your solution, and why you made them. Pick real choices you had to weigh, not every small step. Judges and reviewers read this alongside your code, demo and agent files.

Keep it short: a few lines per field is enough. Don't put your name or other personal details in this file.

## Linking decisions to your git history

Every decision must be traceable in your commits. Follow these three rules:

1. **Give each decision an ID**: `D1`, `D2`, `D3`, and so on, in the order you make them.
2. **Log it when you make it.** Add the entry to this file in the same commit as the first code that carries the decision out, or in an earlier commit. Don't write the log at the end.
3. **Tag every commit that carries the decision out** with a trailer on the last line of the commit message:

   ```
   Add retry wrapper for outbound HTTP calls

   Decision: D4
   ```

   A commit that carries out more than one decision gets one trailer line per decision.

Don't squash, rebase or force-push your history, because that removes the link between this log and your code.

Check your links before you submit:

```
git log --grep="Decision: D4" --oneline
git log --oneline -- .worklog/README.md
```

The first command should list the commits for that decision. The second should show this file growing over the five days, not appearing in one commit at the end.

## About your build

| | |
|---|---|
| Stack you built in | TypeScript (Node.js) |
| Interface (API, CLI, UI, other) | Web UI (Nuxt 4) on top of a JSON HTTP API |
| Coding agent(s) and model(s) | Claude Code, Claude Opus 5.5 |
| LLM used in the agent feature | Claude (Anthropic API), `claude-opus-5-5` by default |
| Extensions built, if any | _filled in as they land_ |

## Decisions

### D1. Build in TypeScript (Node.js) rather than PHP

- **When:** day 1
- **Area:** architecture
- **Context:** my distance tier is Close, so I could pick TypeScript (Node.js) or PHP. Judges score how idiomatic the code is and how the agent feature behaves when the LLM fails.
- **Options considered:** PHP with Laravel; TypeScript on Node.js.
- **Choice:** TypeScript (Node.js), strict mode.
- **Why:** the Anthropic TypeScript SDK ships Zod helpers for structured outputs and typed tools, so one Zod schema validates HTTP input, LLM output and tool input. Static types also make the failure paths (refusal, timeout, bad JSON) explicit. Trade-off: Laravel gives more structure out of the box; here I have to choose the structure myself.
- **Agent's role:** the agent compared both stacks against the scoring rules and recommended TypeScript; I confirmed it fits me better.
- **Commits:** _see `git log --grep="Decision: D1"`_
- **Looking back:**

### D2. One Nuxt 4 full-stack app with a framework-free domain core

- **When:** day 1
- **Area:** architecture, interface
- **Context:** the five capabilities have to be shown on screen in a 3-minute video, and the code should read as idiomatic TypeScript.
- **Options considered:** CLI only; Fastify API with a separate Vite SPA; Nuxt 4 (Nitro server routes and Vue pages in one app).
- **Choice:** Nuxt 4 with Nuxt UI. Business rules live in `server/domain/` as plain TypeScript functions with no Nuxt imports, so they can be unit-tested with Vitest and reused by the API routes and the agent tools.
- **Why:** one process and one `pnpm dev` for judges, and a UI that is quick to build and readable on video. Trade-off: Nitro's auto-imports hide some wiring, which is why the domain core stays explicit with plain imports.
- **Agent's role:** the agent scaffolded the app. I steered it away from the TypeScript 7 beta, which typescript-eslint does not support yet, and pinned TypeScript 6.
- **Commits:** _see `git log --grep="Decision: D2"`_
- **Looking back:**

## Anything else

_Known limitations and next steps are added on the last day._
