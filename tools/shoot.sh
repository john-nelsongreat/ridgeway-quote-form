#!/usr/bin/env bash
# Capture a viewport-accurate PNG of a page using an already-installed Chrome.
# No Playwright, no Puppeteer, no npm install: a plain headless screenshot is
# enough, and it cannot be talked into passing by a modified assertion.
#
# usage: tools/shoot.sh <target-dir> <width> <height> <out.png> [extra-url-query]
#
# <out.png> may be relative to the project root. It is converted to an absolute
# Windows path before being handed to Chrome, which fails with
# "Access is denied. (0x5)" on a relative --screenshot target.
set -euo pipefail

HERE="$(cd "$(dirname "$0")/.." && pwd)"
TARGET="${1:?target dir (before|after)}"
WIDTH="${2:?width}"
HEIGHT="${3:?height}"
OUT="${4:?output png}"
EXTRA="${5:-}"

CHROME=""
for c in \
  "/c/Program Files/Google/Chrome/Application/chrome.exe" \
  "/c/Program Files (x86)/Google/Chrome/Application/chrome.exe" \
  "$LOCALAPPDATA/Google/Chrome/Application/chrome.exe" \
  "/c/Program Files/Microsoft/Edge/Application/msedge.exe" \
  "/c/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"
do
  if [ -x "$c" ]; then CHROME="$c"; break; fi
done
[ -n "$CHROME" ] || { echo "no Chrome/Edge binary found" >&2; exit 2; }

# Windows path for the file:// URL and for --screenshot: /c/Users/... -> C:/Users/...
to_win() { printf '%s' "$1" | sed 's#^/\([a-zA-Z]\)/#\U\1:/#'; }

# A target ending in .html is used as-is (so the harness page can be
# screenshotted); anything else is treated as a folder holding an index.html.
case "$TARGET" in
  *.html) PAGE="$TARGET" ;;
  *)      PAGE="$TARGET/index.html" ;;
esac
URL="file:///$(to_win "$HERE")/${PAGE}${EXTRA}"

case "$OUT" in
  /*) ABSOUT="$OUT" ;;
  *)  ABSOUT="$HERE/$OUT" ;;
esac
WINOUT="$(to_win "$ABSOUT")"
# to_win turns a Git-Bash drive mount (/c/Users/...) into C:/Users/.... A path
# that is not a mount - /tmp/... for instance - gets mangled into a fake drive
# ("T:/mp/..."), Chrome cannot resolve it, and the only thing it says is
# "Page load failed: net::ERR_FILE_NOT_FOUND", which reads like a missing page
# and is really a missing output path. So check the mount actually exists.
DRV="$(printf '%s' "$ABSOUT" | sed -n 's#^/\([a-zA-Z]\)/.*#\1#p')"
if [ -z "$DRV" ] || [ ! -d "/$DRV" ]; then
  echo "REFUSED: '$OUT' resolves to '$ABSOUT', which is not under a drive mount." >&2
  echo "Use a path under the project, or an absolute /c/...-style path." >&2
  exit 6
fi
mkdir -p "$(dirname "$ABSOUT")"

PROF="$(mktemp -d)"
trap 'rm -rf "$PROF"' EXIT

# Virtual time, not wall clock. A large <img> can still be decoding when the
# budget runs out, which yields a screenshot with a band of bare background
# painted through the picture and no error. tools/checkrender.py detects that;
# BUDGET lets it be raised without editing the flags here.
BUDGET="${BUDGET:-8000}"

timeout 120 "$CHROME" \
  --headless=new --disable-gpu --no-sandbox --hide-scrollbars \
  --disable-extensions --force-device-scale-factor=1 \
  --allow-file-access-from-files \
  --user-data-dir="$PROF" \
  --virtual-time-budget="$BUDGET" \
  --window-size="$WIDTH","$HEIGHT" \
  --screenshot="$WINOUT" \
  "$URL" >/dev/null 2>"$PROF/err.log" || {
    echo "FAILED: chrome exited non-zero for $URL" >&2
    grep -v 'external_registry_loader_win' "$PROF/err.log" | tail -4 >&2
    exit 3
  }

if [ ! -s "$WINOUT" ]; then
  echo "FAILED: no bytes written to $WINOUT" >&2
  grep -v 'external_registry_loader_win' "$PROF/err.log" | tail -4 >&2
  exit 4
fi

echo "wrote $OUT ($(wc -c <"$ABSOUT") bytes)"
