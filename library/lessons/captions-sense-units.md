---
name: captions-sense-units
description: Dan 2026-11-22: caption phrases must read as sense units (a quote like "I need more" on one line, no dangling word), not word-count splits
metadata:
  type: feedback
---

Dan on Short 6 (book-doc S10): "make the line 'I need more' be just one line... make the words also make sense when someone is
reading on screen", not one word arriving ahead of the rest of its sentence (`your mind says: "I` | `need more..."`).

**Why:** dyncaps' automatic grouping splits by word count, pauses and width, so quotes and clauses broke mid-thought.
**How to apply:** for Dan Shorts write the caption phrases by meaning (slate entry `phrases`: " / " = second line that appears on its
own first word, `*...*` = yellow key phrase; dyncaps `plan=`). Each line must fit 690 px (YU 88: about 3 words), so split long
clauses into two-line units at natural breaks, keep quotes whole, never end a line on a dangling connector. Measure widths before
building. Worked example: `edits/book-doc/shorts/slate.py` S10. Related: [[shorts-captions-centered-synced]]
