#!/usr/bin/env bash
# Installs the security-audit scanners from their official releases, pinned by version AND sha256.
# Usage: install_tools.sh [TOOLS_DIR]   (default $SEC_TOOLS or ~/.cache/dan-security-tools)
# Re-running is cheap: a tool whose pinned version is already there is skipped.
# macOS arm64 (the Mac) and Linux x86_64 (the VPS / CI) are supported.
# To bump a tool: change its version AND its sha256 below (from the project's official checksums file).
set -euo pipefail

DIR="${1:-${SEC_TOOLS:-$HOME/.cache/dan-security-tools}}"
mkdir -p "$DIR/bin" "$DIR/dl"
cd "$DIR"
# one installer at a time per tools folder (two audits started together would race on dl/)
exec 9>"$DIR/.install.lock"
if command -v flock >/dev/null; then flock 9; else while ! mkdir "$DIR/.install.d" 2>/dev/null; do sleep 2; done; trap 'rmdir "$DIR/.install.d"' EXIT; fi

OS=$(uname -s); ARCH=$(uname -m)
case "$OS/$ARCH" in
  Darwin/arm64) P=mac ;;
  Linux/x86_64) P=linux ;;
  *) echo "unsupported platform $OS/$ARCH" >&2; exit 2 ;;
esac

sha() { if command -v sha256sum >/dev/null; then sha256sum "$1" | cut -d' ' -f1; else shasum -a 256 "$1" | cut -d' ' -f1; fi; }
fetch() {  # url sha256 out
  local url=$1 want=$2 out=$3
  if [ -f "$out" ] && [ "$(sha "$out")" = "$want" ]; then return 0; fi
  curl -fsSL --retry 3 -o "$out.part" "$url"
  local got; got=$(sha "$out.part")
  if [ "$got" != "$want" ]; then rm -f "$out.part"; echo "CHECKSUM MISMATCH for $url: got $got want $want" >&2; exit 3; fi
  mv "$out.part" "$out"
}
have() { [ -f "$DIR/.v_$1" ] && [ "$(cat "$DIR/.v_$1")" = "$2" ]; }
mark() { echo "$2" > "$DIR/.v_$1"; echo "installed $1 $2"; }

# ---------------------------------------------------------------- single binaries
GITLEAKS=8.30.1
if ! have gitleaks $GITLEAKS; then
  if [ $P = mac ]; then f=gitleaks_${GITLEAKS}_darwin_arm64.tar.gz; s=b40ab0ae55c505963e365f271a8d3846efbc170aa17f2607f13df610a9aeb6a5
  else f=gitleaks_${GITLEAKS}_linux_x64.tar.gz; s=551f6fc83ea457d62a0d98237cbad105af8d557003051f41f3e7ca7b3f2470eb; fi
  fetch "https://github.com/gitleaks/gitleaks/releases/download/v$GITLEAKS/$f" $s dl/$f
  tar -xzf dl/$f -C bin gitleaks; mark gitleaks $GITLEAKS
fi

OSV=2.7.1
if ! have osv-scanner $OSV; then
  if [ $P = mac ]; then f=osv-scanner_darwin_arm64; s=b22c02877a811c8f78956e8643efa554932b7378f590d13f8e97d4e9448a29f3
  else f=osv-scanner_linux_amd64; s=fb7dab19a8bd9bbe5c3189f09d4b7ee1820c9553a23bac202648a56efd2f6ee8; fi
  fetch "https://github.com/google/osv-scanner/releases/download/v$OSV/$f" $s dl/$f
  cp dl/$f bin/osv-scanner; chmod +x bin/osv-scanner; mark osv-scanner $OSV
fi

HADOLINT=2.15.1
if ! have hadolint $HADOLINT; then
  if [ $P = mac ]; then f=hadolint-macos-arm64; s=5c09f3213f8e40406abe048233d985eebef336d4a6a20021be47fadb6cf480a2
  else f=hadolint-linux-x86_64; s=c7187db94eeeeca956519a6af171adc31453941a1e777961f6e680f697c8c507; fi
  fetch "https://github.com/hadolint/hadolint/releases/download/v$HADOLINT/$f" $s dl/$f
  cp dl/$f bin/hadolint; chmod +x bin/hadolint; mark hadolint $HADOLINT
fi

TRIVY=0.76.2
if ! have trivy $TRIVY; then
  if [ $P = mac ]; then f=trivy_${TRIVY}_macOS-ARM64.tar.gz; s=ae7ea358326960406b703c77b2ac490190797d80b306b5b50c2a27221da0a5b8
  else f=trivy_${TRIVY}_Linux-64bit.tar.gz; s=bc0fc726e017b8927a62b2d3531d7a84ee01769daf5c99ed866dced54089fdbf; fi
  fetch "https://github.com/aquasecurity/trivy/releases/download/v$TRIVY/$f" $s dl/$f
  tar -xzf dl/$f -C bin trivy; mark trivy $TRIVY
fi

NUCLEI=3.11.1
if ! have nuclei $NUCLEI; then
  if [ $P = mac ]; then f=nuclei_${NUCLEI}_macOS_arm64.zip; s=7d7e291addd1fc29a9bf8d089afe878a9799b20229cbea2fb1693fc40fd4c5f0
  else f=nuclei_${NUCLEI}_linux_amd64.zip; s=ea63d4ae232808cd7c6bc00d0142428e231fab59dae01042246097d195835ab6; fi
  fetch "https://github.com/projectdiscovery/nuclei/releases/download/v$NUCLEI/$f" $s dl/$f
  unzip -o -q dl/$f nuclei -d bin; mark nuclei $NUCLEI
fi

NUCLEI_TEMPLATES=v10.5.3
if ! have nuclei-templates $NUCLEI_TEMPLATES; then
  fetch "https://codeload.github.com/projectdiscovery/nuclei-templates/tar.gz/refs/tags/$NUCLEI_TEMPLATES" \
        6a4b0670b52c5186391ed41bbe26de5f14a682aa7dc37aa9bec6e896accf2be5 dl/nuclei-templates.tar.gz
  rm -rf nuclei-templates && mkdir nuclei-templates && tar -xzf dl/nuclei-templates.tar.gz -C nuclei-templates --strip-components=1
  mark nuclei-templates $NUCLEI_TEMPLATES
fi

# ---------------------------------------------------------------- Python scanners (own venv, exact pins)
PYPINS="semgrep==1.186.0 bandit==1.9.4 pip-audit==2.10.1 pyyaml==6.0.3 psycopg[binary]==3.3.9 requests==2.34.2"
if ! have pytools "$PYPINS"; then
  if command -v uv >/dev/null; then
    UV_CACHE_DIR="$DIR/dl/uvcache" uv venv -q --clear --python 3.12 "$DIR/py"
    UV_CACHE_DIR="$DIR/dl/uvcache" uv pip install -q --python "$DIR/py/bin/python" $PYPINS
    rm -rf "$DIR/dl/uvcache"
  else
    python3 -m venv --clear "$DIR/py"; "$DIR/py/bin/pip" install -q --no-cache-dir $PYPINS
  fi
  for t in semgrep pysemgrep bandit pip-audit; do [ -e "$DIR/py/bin/$t" ] && ln -sf "$DIR/py/bin/$t" "bin/$t"; done
  mark pytools "$PYPINS"
fi

# ---------------------------------------------------------------- promptfoo (LLM red-team), npm exact pin
# promptfoo needs Node >= 22.22: a private Node runtime, so the system Node is never touched.
NODEV=22.23.5
if [ "${SKIP_PROMPTFOO:-0}" != 1 ] && ! have noderuntime $NODEV; then
  if [ $P = mac ]; then f=node-v$NODEV-darwin-arm64.tar.xz; s=d0c68c321161bb2c6483efea9a343010dea8e5e7f60d73c6a7eba140016d662f
  else f=node-v$NODEV-linux-x64.tar.xz; s=cdeb8670a0c81f51b4dc4ac61919f9b1ad917b304bf8221eb939570663d240f8; fi
  fetch "https://nodejs.org/dist/v$NODEV/$f" $s dl/$f
  rm -rf noderuntime && mkdir noderuntime && tar -xJf dl/$f -C noderuntime --strip-components=1; mark noderuntime $NODEV
fi
PROMPTFOO=0.126.0
if [ "${SKIP_PROMPTFOO:-0}" != 1 ] && ! have promptfoo $PROMPTFOO; then
  mkdir -p "$DIR/node"
  (cd "$DIR/node" && PATH="$DIR/noderuntime/bin:$PATH" && npm init -y >/dev/null \
     && npm install --no-audit --no-fund --ignore-scripts --save-exact "promptfoo@$PROMPTFOO" >/dev/null)
  mark promptfoo $PROMPTFOO
fi
if [ -d "$DIR/node/node_modules/promptfoo" ]; then
  printf '#!/bin/sh\nexec "%s/noderuntime/bin/node" "%s/node/node_modules/promptfoo/dist/src/entrypoint.js" "$@"\n' "$DIR" "$DIR" > bin/promptfoo
  chmod +x bin/promptfoo
fi

# ---------------------------------------------------------------- OWASP ZAP + a Java 21 runtime (only for DAST)
ZAP=2.17.1
if [ "${SKIP_ZAP:-0}" != 1 ] && ! have zap $ZAP; then
  if ! command -v java >/dev/null || ! java -version >/dev/null 2>&1; then
    if [ $P = mac ]; then f=OpenJDK21U-jre_aarch64_mac_hotspot_21.0.13.1_2.tar.gz; s=848feb1906c7de79de4f8391636042193fbd46eff86e26299506c4656f62c260
    else f=OpenJDK21U-jre_x64_linux_hotspot_21.0.13.1_2.tar.gz; s=18f44fab9065217f3ba61d0eef8a7b5f3c3713aa7293001b0d4ac10ede3850f0; fi
    fetch "https://github.com/adoptium/temurin21-binaries/releases/download/jdk-21.0.13.1%2B2/$f" $s dl/$f
    rm -rf jre && mkdir jre && tar -xzf dl/$f -C jre --strip-components=1
  fi
  f=ZAP_${ZAP}_Crossplatform.zip
  fetch "https://github.com/zaproxy/zaproxy/releases/download/v$ZAP/$f" 128968bed4afebc7bc4d6170d34d31927f69e2b52913b164450c8567eef7100e dl/$f
  rm -rf zap && unzip -q dl/$f -d . && mv ZAP_${ZAP} zap; mark zap $ZAP
fi

rm -f dl/*.part
echo "tools in $DIR/bin"
