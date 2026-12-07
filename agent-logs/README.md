# Agent session logs

Scrubbed Claude Code transcripts of the sessions that built this project.

- `<session>.jsonl`: conversation entries only (user, assistant, system), with tool calls and results.
- `<session>.md`: the same session as readable text: prompts, agent replies and tool calls.

Exported with `pnpm logs:export` (`scripts/export-agent-logs.ts`). The script drops account ids and request
metadata, replaces home and temp paths, emails, user and author names, key-like strings and private links,
removes images, and fails if any of those patterns is still present.

Tool calls that worked outside the project folder (other projects on the same machine, private notes), and the
review of this export itself, keep only their one-line description; their input and output read
`[omitted: this tool call worked outside the project folder]`. The session also produced the demo video in a
separate, private workspace, so those steps appear only as descriptions.
