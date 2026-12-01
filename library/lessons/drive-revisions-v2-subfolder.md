---
name: drive-revisions-v2-subfolder
description: Revised Shorts go to Drive in a new subfolder of the set's folder with " V2" appended to each file name; never overwrite Dan's originals
metadata:
  type: feedback
---
When re-delivering fixed/revised Shorts, create a subfolder inside the set's existing Drive folder (e.g. "<SET NAME> V2") and upload each file as "<n> <Title> V2.mp4". Never copyto over Dan's existing files.

**Why:** Dan (2026-11-23) asked for exactly this; overwriting his originals loses the version he already reviewed/posted.
**How to apply:** `rclone mkdir` the subfolder, `copyto` with the V2 names, then `lsl` to verify sizes. Naming otherwise follows [[drive-shorts-naming]].
