# Handover: James Epale (EPALE) in Creator OS

For the agent taking this over. Goal: James's videos are edited on the Creator OS server **exactly** the way his own
engine (`AlexKalama/james-engine`, private) edits them, rendered on RunPod, reviewed in the swipe app, posted via
Postiz. Written 2026-12-02. Nothing here contains a secret; where a key is needed, it says where it lives.

## 1. Where things are

| What | Where |
|---|---|
| Creator OS repo | `imodoiepale/creator-os`, branch `feat/multi-brand-vps` (PRs #1/#2 merged to `main`; #3-#8 open) |
| James's own engine (source of truth for his look) | `AlexKalama/james-engine` (`CLAUDE.md`, `.claude/skills/james-shorts/SKILL.md` "Server mode", `References/02-EDIT-BIBLE.md`, `References/03-LOCKED-LAYOUT.md`) |
| VPS | `ssh hermes` (root). Stack: `/opt/creator-os/deploy/vps`, compose project `dan-autopilot` |
| Server engine checkout (what the planner reads) | `/opt/creator-os/engine` (git; `git -c safe.directory=/opt/creator-os/engine -C /opt/creator-os/engine pull`) |
| All credentials | `/opt/creator-os/deploy/.env` on the VPS (chmod 600). Never print, paste or commit values. Add keys only with `bash /opt/creator-os/deploy/vps/fill-env.sh <NAME>` (hidden input) |
| GPU | RunPod endpoint `r34c5wd7aqbm31` (EUR-IS-1), template `66y1xst3l2`, image `ghcr.io/imodoiepale/creator-os-worker:<sha>` built by `.github/workflows/worker-image.yml`, network volume `08x2ind38y` merged into `/assets` |
| App | https://engine.depthme.app (logins `danmejia`, `jamesepale`). Postiz: https://post.engine.depthme.app |
| James's Drive inbox | folder `1Toj4-am16ExaKCteuXNM7m62yllIw2jd` (`DRIVE_INBOX_FOLDER_ID_JAMES`, brand `james`, no screen track) |
| James's channels in Postiz (James workspace) | Instagram "Jimmy the dev" (@epale_dev, via Facebook Page Radiancore), TikTok "Epalle" (sandbox, private posts until TikTok review), YouTube "nsait/James" connected by the user |

## 2. Status

Done and live:
- Plumbing for brand `james`: watcher inbox, camera+screen pairing hooks in `orchestrator.py`, brand in `deploy/brands.json`.
- The whole Dan pipeline is proven end to end (Drive -> transcribe -> Opus plan -> RunPod render -> QA -> app -> Postiz -> Instagram).
- Render safety: one-render canary until a render succeeds in 24 h, circuit breaker (`autopilot_state.gpu_paused`), recipe
  failures go back to Opus (refix) with the GPU log, plan jobs carry the source geometry (`source_probe`).

Done by the session "Bring James's engine into Creator OS" but **staged, NOT committed** (in the creator-os working tree):
- Vendored from james-engine: `.claude/skills/{james-intake,james-shorts,epale-motion-graphics,epale-video-pipeline}`, `james/Assets/**`.
- Routing: `dan-autopilot` SKILL.md + `autopilot.py` + `claude_runner.py` send brand `james` to `james-shorts` server mode.
- `deploy/vps/stage_james_kit.sh` builds James's kit and uploads it to R2 as `kit/james-kit-1.tar.gz`.
- The skills are already on the server engine; a **stand-in** kit is in R2 (plain plaster wall, no end card, rebuilt music): not his look.

**First action for you:** review that staged diff (`git diff --cached`), commit it on `feat/multi-brand-vps`, push, and
`git pull` it on the server engine.

## 3. What blocks James's real look

1. **Three kit files + one approved export from Alex's Mac** ("James Workspace" folder). They are not in git:
   - `mesh_v.mp4` (grey mesh wall), `end.mp4` (2.6 s EPALE end card), `Assets/music/epale-cobalt-arp.wav`
   - one approved final from `Exported Media/` (the look to compare against)
   - Copy them to the VPS folder `/opt/creator-os/james-kit/` (it exists, empty), e.g. from the Mac:
     `scp mesh_v.mp4 end.mp4 epale-cobalt-arp.wav "<approved>.mp4" hermes:/opt/creator-os/james-kit/`
   - Then rebuild the real kit (overwrites the stand-in at the same R2 key):
     `ssh hermes 'MESH=/opt/creator-os/james-kit/mesh_v.mp4 END_CARD=/opt/creator-os/james-kit/end.mp4 MUSIC=/opt/creator-os/james-kit/epale-cobalt-arp.wav bash /opt/creator-os/deploy/vps/stage_james_kit.sh'`
     (check the script's header for its exact variables first).
2. **A James video** in his Drive inbox. The watcher picks it up within a minute; with no screen recording it takes
   the camera-only route.
3. **Builder guard:** `autopilot.py submit-bundle` refuses Dan bundles that don't use the skill's builder. Make sure the
   same guard exists for `james-shorts` (bundle must run `render_short.py`); add it if the staged diff doesn't.

## 4. Storyblocks (B-roll and carousel images, both brands)

- The server's Claude has the Storyblocks MCP configured (`/engine/.mcp.json` -> `https://mcp.storyblocks.com/mcp`,
  `mcp__storyblocks` allowed in `claude_runner.py`) but it is **not logged in** (`claude mcp list` says "Needs authentication").
  The OAuth callback goes to `localhost:<port>` inside the orchestrator container, so a browser on another machine can't
  reach it. Two ways:
  - Log in on a machine with a browser (Claude Code `/mcp` -> storyblocks -> Authenticate), then copy only the
    Storyblocks entry of that machine's Claude credentials into the agent's `/home/agent/.claude/.credentials.json` in the
    orchestrator container (over SSH, never printed). `~/.claude.json` is symlinked into the persisted volume.
  - Or run the interactive login inside the container (`docker compose exec -it -u agent -w /engine orchestrator
    /usr/local/bin/claude-agent`, `/mcp`) and deliver the browser's `http://localhost:<port>/callback?...` URL to that
    port from inside the container within a minute (each code works once).
- Fallback that needs no OAuth: the keyless broker in the orchestrator (`deploy/vps/orchestrator/storyblocks_broker.py`,
  planner commands `autopilot.py sb-search` / `sb-fetch`). It needs `STORYBLOCKS_PUBLIC_KEY`, `STORYBLOCKS_PRIVATE_KEY`,
  `STORYBLOCKS_USER_ID`, `STORYBLOCKS_PROJECT_ID` in `.env` (currently empty): `bash /opt/creator-os/deploy/vps/fill-env.sh STORYBLOCKS`.
  The swipe app's carousels use the same four keys for slide backgrounds.

## 5. How to test James end to end

1. Kit staged (section 3.1), skills committed and on the server engine.
2. Drop one James video in his inbox; watch `docker compose logs -f watcher orchestrator` in `/opt/creator-os/deploy/vps`.
3. The plan job runs Opus 5.5 at high effort with the source geometry; check its summary in `jobs.result->>'text'`.
4. The canary renders one piece first; if it fails, the breaker pauses GPU work (clear with
   `DELETE FROM autopilot_state WHERE key='gpu_paused'` after fixing).
5. Compare a 12-frame still sheet of the result with the approved export (James's skill describes the sheet); report
   what differs before rendering a batch.
6. Approve one piece in the app as `jamesepale` to Instagram only, and confirm the Reel URL in `pieces.postiz_post_ids`.

## 6. Rules that must hold

- Keep Dan's and James's data apart: James's pieces only in brand `james`, his Postiz workspace (`POSTIZ_API_KEY_JAMES`), his kit.
- Nothing posts without a swipe-approve. Trending sounds are never baked in; James's renders also output a no-music version.
- Secrets: hidden prompts on the server only; never in chat, logs or git. Claude (the planner) never gets keys (agent env allowlist).
- Don't touch the other stacks on the VPS (accounting-audit factory `aaf-*`, hermes-agent-7erj, n8n, evolution, citywalk).

## 7. Other open items (not James-specific)

- `FISH_API_KEY` not set (narration): `ssh -t hermes bash /opt/creator-os/deploy/vps/set-fish.sh`.
- GPU asset mirror on the VPS is empty until `ssh -t hermes bash /opt/creator-os/deploy/vps/sync-assets.sh` runs (RunPod S3 key).
- Cloudflare R2 token was pasted in chat once: rotate it.
- Accounting-audit factory: ports 3011 (DB admin) and 3005 are open to the internet; see its own repo's PR #2 and handover.
