---
description: Log a new decision in .worklog/README.md using the challenge template
argument-hint: <short title of the decision>
---

Add a new decision entry to `.worklog/README.md` for: $ARGUMENTS

1. Find the highest existing `### Dn.` heading and use the next number.
2. Insert the block before `## Anything else`, filling When (day number since 4 Dec = day 1), Area, Context, Options considered (at least two), Choice, Why, Agent's role (be honest about where the human steered or overruled), Commits (`_see git log --grep="Decision: Dn"_`), Looking back (leave empty).
3. Keep it to a few lines per field and the whole file under 200 lines. No names, paths or emails.
4. Tell me the ID so the implementing commit can carry the `Decision: Dn` trailer.
