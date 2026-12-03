#!/usr/bin/env bash
# Drive the behaviour harness at one viewport and print only the verdict lines.
#
#   bash tools/verify.sh 1280 1900
#   bash tools/verify.sh 390 844 ./_c1/index.html
#
# Third argument is the target under test, relative to tests/check.html. Default
# is the real page; ./_c1/index.html and friends are the deliberately-broken
# control copies used to prove each assertion can actually go red.
#
# --hide-scrollbars is load-bearing, not cosmetic: a classic scrollbar takes 15px
# out of the layout, so measuring with one and screenshotting without one makes
# the verdict and the picture describe two different viewports.
set -u

HERE="$(cd "$(dirname "$0")/.." && pwd)"
CHROME="/c/Program Files/Google/Chrome/Application/chrome.exe"
[ -x "$CHROME" ] || CHROME="/c/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"

WIDTH="${1:-1280}"
HEIGHT="${2:-1900}"
TARGET="${3:-../index.html}"

WINPATH="$(printf '%s' "$HERE" | sed 's#^/\([a-z]\)/#\U\1:/#')"
URL="file:///${WINPATH}/tests/check.html"

PROF="$(mktemp -d)"
trap 'rm -rf "$PROF"' EXIT

echo "=== ridgeway quote form @ ${WIDTH}x${HEIGHT} ==="
# Pin the bytes actually graded - every file the graded page loads, not just the
# entry point - so a green score can never be quoted against a tree that has
# since changed. TARGET is written relative to tests/check.html, so it is resolved
# from there: ../index.html is the project root, ./_c1/index.html is a control.
#
# The sibling files are pinned from the SAME directory as the target. The first
# version of this block always read styles.css/app.js/validate.js from the project
# root, so a control run printed the untouched root app.js next to a score produced
# by the patched copy in tests/_c1/ - the pin claimed the wrong bytes were graded.
TARGET_REL="$(realpath -m --relative-to="$HERE" "$HERE/tests/${TARGET}")"
TDIR="$(dirname "$TARGET_REL")"
for f in tests/check.html "$TARGET_REL" "$TDIR/styles.css" "$TDIR/app.js" "$TDIR/validate.js"; do
  if [ -f "$HERE/$f" ]; then
    echo "pin $f $(sha256sum "$HERE/$f" | cut -c1-16)"
  else
    echo "pin $f MISSING"
  fi
done

# Four page loads with a 600 ms simulated send in three of them, so the virtual
# clock needs room. A truncated run prints FINISHED 0 and no SCORE of 20, which
# is why both lines are grepped rather than trusting the count of PASS lines.
timeout 180 "$CHROME" \
  --headless=new --disable-gpu --no-sandbox --disable-extensions \
  --hide-scrollbars \
  --allow-file-access-from-files \
  --user-data-dir="$PROF" \
  --virtual-time-budget=45000 \
  --window-size=$((WIDTH + 120)),$((HEIGHT + 160)) \
  --dump-dom "$URL?target=$TARGET&w=$WIDTH&h=$HEIGHT" 2>/dev/null \
  | grep -oE '(SCORE [0-9]+/[0-9]+|FINISHED [0-9]+|B[0-9]{2} (PASS|FAIL)[^<]*)' \
  | sort -u -t' ' -k1,1
