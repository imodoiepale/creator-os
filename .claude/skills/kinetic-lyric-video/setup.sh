#!/usr/bin/env bash
# One-time install of the Kinetic Lyric Video engine into ~/.lyricstudio/venv (macOS or Linux VPS).
#   LVS_TORCH=cpu  ./setup.sh   # CPU-only torch wheels (~700 MB instead of ~3 GB) for a GPU-less VPS
set -e
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
HOME_DIR="$HOME/.lyricstudio"
mkdir -p "$HOME_DIR/cache"
EXTRA=()
[ "${LVS_TORCH:-}" = cpu ] && EXTRA=(--extra-index-url https://download.pytorch.org/whl/cpu)
if command -v uv >/dev/null; then
  uv venv --python 3.12 "$HOME_DIR/venv"
  uv pip install --python "$HOME_DIR/venv/bin/python" "${EXTRA[@]}" -r "$HERE/requirements.txt"
else
  python3.12 -m venv "$HOME_DIR/venv" 2>/dev/null || python3 -m venv "$HOME_DIR/venv"
  "$HOME_DIR/venv/bin/pip" install -U pip
  "$HOME_DIR/venv/bin/pip" install "${EXTRA[@]}" -r "$HERE/requirements.txt"
fi
# launchers so the engine runs from anywhere
cat > "$HOME_DIR/lvs" <<EOS
#!/usr/bin/env bash
PYTHONPATH="$HERE/engine" exec "$HOME_DIR/venv/bin/python" -m lvs "\$@"
EOS
cat > "$HOME_DIR/autopilot" <<EOS
#!/usr/bin/env bash
PYTHONPATH="$HERE/engine" exec "$HOME_DIR/venv/bin/python" "$HERE/scripts/autopilot.py" "\$@"
EOS
chmod +x "$HOME_DIR/lvs" "$HOME_DIR/autopilot"
command -v ffmpeg >/dev/null || echo "note: no system ffmpeg; the bundled imageio-ffmpeg binary is used"
echo "ready: $HOME_DIR/lvs  $HOME_DIR/autopilot"
