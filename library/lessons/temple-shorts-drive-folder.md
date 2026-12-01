---
name: temple-shorts-drive-folder
description: "Temple of Truth Shorts go to Drive \"DAN MEJIA/SHORT CONTENT/THE SANCTUARY OF TRUTH WITH ASH SHORTS\" via rclone remote gdrive:, upload each when final"
metadata:
  node_type: memory
  type: project
  modified: 2026-11-27T14:09:02.182Z
---

Dan (2026-11-27) asked me to upload every finished Temple of Truth Short to `gdrive:DAN MEJIA/SHORT CONTENT/THE SANCTUARY OF TRUTH WITH ASH SHORTS` as "<n> <Title>.mp4" (same names as `out/2026-11-27/pending/TEMPLE-OF-TRUTH-SHORTS/`). He uploaded 1, 4 and 5 himself, and I uploaded 3 and 7. Uploads are slow (about 10 min per 110 MB), so run `rclone copyto` in the background and verify sizes with `rclone lsl`.

**Why:** standing permission for this set; he posts from that folder.
**How to apply:** after each Short passes QA, copy it to pending and upload it there. If a file Dan already uploaded is rebuilt, ask or follow [[drive-revisions-v2-subfolder]] rather than silently overwriting it. Related: [[drive-shorts-naming]], [[vertical-360-pair-shorts]].
