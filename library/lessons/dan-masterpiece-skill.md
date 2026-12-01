---
name: dan-masterpiece-skill
description: Raw folder (.insv) to finished long-form is the dan-masterpiece-edit skill + library/WORKFLOW_360_VLOG.md; keep them updated with every new rule
metadata:
  type: project
---

On 2026-11-17 Dan asked to save "everything we have been building" so it can be reused anywhere: the whole path from a folder of raw .insv videos to the finished film (editing steps, dynamic text, motion graphics, intro style, sound).

- Process doc: `library/WORKFLOW_360_VLOG.md` (a copy lives in the skill as `references/workflow-360.md`; keep both the same).
- Master skill: `.claude/skills/dan-masterpiece-edit/`. It holds:
  - `SKILL.md`: routing, phases, non-negotiables;
  - `references/style-system.md`: the house style across all formats;
  - `references/assets.md`;
  - `scripts/`: the Shanghai toolkit as a template, with `project.json` paths, `new_project.sh` and `doctor.py`.
- Worked example: `edits/shanghai-wisdom/work/`.

**Why:** he wants every future video built the same way without re-explaining the style.

**How to apply:**
- Start any new raw-folder long-form from this skill.
- When Dan gives a correction that applies to future videos, add it to `references/style-system.md` and the workflow doc the same day, as well as to memory.

Related: [[360-vlog-framing]], [[vlog-graphics-black-yellow]], [[final-qa-before-delivery]].
