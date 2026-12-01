---
name: drive-shorts-naming
description: "Dan's file-name format for Shorts on Google Drive (\"1 Title.mp4\", numbered in delivery order, no S-prefix, no dash)"
metadata:
  node_type: memory
  type: feedback
  modified: 2026-11-22T11:21:06.230Z
---

Dan names finished Shorts on Drive as `<n> <Title>.mp4` — a running number in delivery order, a space, the title, no "S" prefix,
no " - ", and no trailing double dot (e.g. `3 They Didn't Change. Your Attention Did.mp4`). He renamed the book-doc ep 1 Shorts this
way on 2026-11-21 and on 2026-11-22 asked for files to match his Drive format.

**Why:** uploading under build names (`S5 - ...`) created duplicates next to his renamed files.
**How to apply:** before any Drive upload, `rclone lsl` the folder; upload onto his existing names (`rclone copyto`) instead of new
names, and name local finals in `out/<date>/pending/` the same way. Book-doc ep 1 mapping: 1=S1, 2=S2, 3=S5, 4=S6, 5=S8, 6=S10
(project `~/Downloads/danmejia-engine/edits/book-doc/shorts`). Related: [[book-doc-shorts-outros]]
