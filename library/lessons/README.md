# Lessons: the editing formula, learned from Dan's corrections

One file per rule. Every edit skill and the autopilot planner reads all of them before planning, so a mistake
Dan corrected once is never repeated. Golden reference videos per format: `library/REFERENCES.md`.

## File format

```markdown
---
name: <short-kebab-name>
description: <one line: the rule>
metadata:
  type: feedback
  formats: [shorts, longform, meditation, book-doc, vlog360, carousel, thumbnail, depthme, james]
  added: YYYY-MM-DD
  source: <who asked: Dan, WhatsApp, swipe-up fix, review>
---

<the rule>

**Why:** <what went wrong or what Dan said>
**How to apply:** <the exact check or setting>
```

## How a new lesson gets in (never without approval)

1. Someone sends on WhatsApp/Telegram: `hermes lesson: <rule>` (or the same fix note repeats on swipe-ups).
2. Hermes saves it as a *proposed* lesson and replies with its number.
3. Approve with `approve <n>` in the group, or in the app's Rules tab.
4. The orchestrator writes `library/lessons/<name>.md`, links it from the affected skill, commits and pushes
   with the reason and date. Rejected proposals are kept in the database, not in git.

Lessons are brand-aware: Dan and DepthMe share the house style unless a lesson says `depthme` only;
James' lessons live in his own repo.
