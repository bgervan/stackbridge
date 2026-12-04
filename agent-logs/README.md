# Agent session logs

Scrubbed Claude Code transcripts of the sessions that built this project.

- `<session>.jsonl`: conversation entries only (user, assistant, system), with tool calls and results.
- `<session>.md`: the same session as readable text: prompts, agent replies and tool calls.

Exported with `pnpm logs:export` (`scripts/export-agent-logs.ts`). The script drops account ids and request
metadata, replaces home and temp paths, emails, user and author names, key-like strings and private links,
removes images, and fails if any of those patterns is still present.
