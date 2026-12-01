#!/bin/bash
# Push a slim copy of the Dan engine (the "brain" Claude plans with) from this Mac to the VPS.
#
#   VPS=root@203.0.113.7 deploy/vps/sync_engine.sh          # sync
#   VPS=root@203.0.113.7 deploy/vps/sync_engine.sh --dry-run
#
# Goes over: skills, tools, mind, library docs + fonts/sfx/music/graphics/text styles, the vendor
# plugins (code only), CLAUDE.md, START_HERE.md, config.json, engine code, the shared contracts.
# Never goes over: raw media, renders, edits/, out/, creator-teardown frames/videos, caches,
# any .env or key file. The VPS never renders, so B-roll and reference libraries stay home.
#
# Also copies Claude's memory files for this folder into the path Claude Code uses inside the
# orchestrator container (working folder /engine -> ~/.claude/projects/-engine/memory/).
set -euo pipefail

VPS="${VPS:?set VPS=user@host (the Hostinger server)}"
REMOTE_ENGINE="${REMOTE_ENGINE:-/opt/dan/engine}"
REMOTE_MEMORY="${REMOTE_MEMORY:-/opt/dan/claude-memory}"
SSH_OPTS="${SSH_OPTS:-}"
ENGINE="$(cd "$(dirname "$0")/../.." && pwd)"
# Claude Code keeps a folder's memory in ~/.claude/projects/<path with every / and . as ->/memory
MEMORY_SRC="${MEMORY_SRC:-$HOME/.claude/projects/$(printf '%s' "$ENGINE" | sed 's#[^A-Za-z0-9]#-#g')/memory}"
DRY=""
[ "${1:-}" = "--dry-run" ] && DRY="--dry-run"

FILTER="$(mktemp)"
trap 'rm -f "$FILTER"' EXIT
cat > "$FILTER" <<'RULES'
# ---- James' engine is synced into the same tree below: keep it on the server across engine syncs
P /.claude/skills/james-intake/
P /.claude/skills/james-shorts/
P /james/
# ---- never, anywhere
- .env
- .env.*
- *.pem
- *.key
- drive-sa*.json
- secrets/
- .DS_Store
- __pycache__/
- *.pyc
- node_modules/
- .venv/
- venv/
- .cache/
- .pytest_cache/
- .git/
# ---- top-level files
+ /CLAUDE.md
+ /START_HERE.md
+ /config.json
+ /engine.py
+ /skills-lock.json
+ /engine/***
+ /mind/***
+ /tools/***
# ---- Claude Code project config and skills
+ /.claude/
+ /.claude/settings.json
+ /.claude/skills/***
- /.claude/*
# ---- the ai-editor plugins (code and skills; caches excluded above)
+ /vendor/***
# ---- library: docs and light assets only (no B-roll, no reference video libraries)
+ /library/
+ /library/*.md
+ /library/fonts/***
+ /library/sfx_dan/***
+ /library/sound/***
+ /library/graphics/***
+ /library/dan-text/***
+ /library/styles/***
+ /library/thumbnails/***
- /library/*
# ---- teardown notes without their frames and videos
+ /creator-teardowns/
- /creator-teardowns/**.jpg
- /creator-teardowns/**.jpeg
- /creator-teardowns/**.png
- /creator-teardowns/**.mp4
- /creator-teardowns/**.mov
- /creator-teardowns/**.webm
- /creator-teardowns/**.mp3
- /creator-teardowns/**.wav
- /creator-teardowns/**.m4a
+ /creator-teardowns/***
# ---- shared contracts (read-only reference for the skills)
+ /deploy/
+ /deploy/CONTRACTS.md
+ /deploy/schema.sql
- /deploy/*
# ---- everything else stays on the Mac: raw/, inbox*/, sources/, clips/, work*/, out/, edits/,
#      higgsfield/, data/, STATUS.md, library B-roll/reference/storyblocks/vfx/models
- /*
RULES

echo "engine  $ENGINE -> $VPS:$REMOTE_ENGINE"
# shellcheck disable=SC2086
ssh $SSH_OPTS "$VPS" "mkdir -p '$REMOTE_ENGINE' '$REMOTE_MEMORY'"
# shellcheck disable=SC2086
rsync -az --delete --delete-excluded --prune-empty-dirs $DRY --stats \
      -e "ssh $SSH_OPTS" --filter="merge $FILTER" "$ENGINE/" "$VPS:$REMOTE_ENGINE/"

# ---- James Epale (brand james): his skills, scripts and style references, from his own repo
JAMES_DIR="${JAMES_DIR:-$HOME/Documents/James Workspace}"
if [ -d "$JAMES_DIR/.claude/skills/james-shorts" ]; then
  echo "james   $JAMES_DIR -> $VPS:$REMOTE_ENGINE (.claude/skills/james-*, james/Pipeline, james/References)"
  for sk in james-intake james-shorts; do
    # shellcheck disable=SC2086
    rsync -az --delete $DRY -e "ssh $SSH_OPTS" --exclude '__pycache__/' --exclude '*.pyc' \
          "$JAMES_DIR/.claude/skills/$sk/" "$VPS:$REMOTE_ENGINE/.claude/skills/$sk/"
  done
  # Pipeline/ code only: no models (1.5 GB), no venv, no media
  # shellcheck disable=SC2086
  rsync -az --delete --prune-empty-dirs $DRY -e "ssh $SSH_OPTS" \
        --exclude 'models/' --exclude '.venv/' --exclude 'venv/' --exclude '__pycache__/' --exclude 'node_modules/' \
        --exclude '*.mp4' --exclude '*.mov' --exclude '*.wav' --exclude '*.mp3' --exclude '*.png' --exclude '*.jpg' \
        "$JAMES_DIR/Pipeline/" "$VPS:$REMOTE_ENGINE/james/Pipeline/"
  # shellcheck disable=SC2086
  rsync -az $DRY -e "ssh $SSH_OPTS" --include '*.md' --exclude '*' \
        "$JAMES_DIR/References/" "$VPS:$REMOTE_ENGINE/james/References/"
else
  echo "WARNING: James' engine not found at $JAMES_DIR (set JAMES_DIR=...): brand james cannot be planned" >&2
fi

if [ -d "$MEMORY_SRC" ]; then
  echo "memory  $MEMORY_SRC -> $VPS:$REMOTE_MEMORY"
  # no --delete: memories the server writes itself survive the next sync
  # shellcheck disable=SC2086
  rsync -az $DRY --include='*.md' --exclude='*' -e "ssh $SSH_OPTS" "$MEMORY_SRC/" "$VPS:$REMOTE_MEMORY/"
else
  echo "WARNING: no memory folder at $MEMORY_SRC (set MEMORY_SRC=...)" >&2
fi

if [ -z "$DRY" ]; then
  # the orchestrator runs as uid 1000 ("dan") and must be able to read/write both
  # shellcheck disable=SC2086
  ssh $SSH_OPTS "$VPS" "chown -R 1000:1000 '$REMOTE_ENGINE' '$REMOTE_MEMORY'"
  echo "done. Claude on the server sees the new skills on its next plan job (no restart needed)."
fi
