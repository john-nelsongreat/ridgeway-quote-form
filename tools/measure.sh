#!/usr/bin/env bash
# Print the layout numbers a screenshot crop has to be sized from.
#
#   bash tools/measure.sh
#
# Each probe loads the real page inside an iframe of the given viewport, drives it
# to the given state, and reports the document height plus where the summary, the
# confirmation and the status region actually land. capture.sh then crops exactly
# the box these numbers say contains the panel; without this, a "successful
# submission" screenshot can quietly be a screenshot of the empty top of the page.
set -u

HERE="$(cd "$(dirname "$0")/.." && pwd)"
cd "$HERE"
CHROME="/c/Program Files/Google/Chrome/Application/chrome.exe"
[ -x "$CHROME" ] || CHROME="/c/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"
WINPATH="$(printf '%s' "$HERE" | sed 's#^/\([a-z]\)/#\U\1:/#')"
PROF="$(mktemp -d)"
trap 'rm -rf "$PROF"' EXIT

probe() {
  local w="$1" h="$2" st="$3" raw
  echo "##### measure ${w}x${h} state=${st}"
  raw="$(timeout 150 "$CHROME" \
    --headless=new --disable-gpu --no-sandbox --hide-scrollbars \
    --disable-extensions --force-device-scale-factor=1 \
    --allow-file-access-from-files \
    --user-data-dir="$PROF" \
    --virtual-time-budget=9000 \
    --window-size=$((w + 260)),$((h + 120)) \
    --dump-dom "file:///${WINPATH}/tools/measure.html?target=../index.html&w=${w}&h=${h}&state=${st}" \
    2>/dev/null | tr '\n' '~')"
  # A reader that silently returns nothing is worse than one that errors: an empty
  # measure log would have looked like "the page has no numbers". The first version
  # of this pipeline required a newline straight after <pre id="out">, which the
  # probe never emits, so every field came back blank.
  local body
  body="$(printf '%s' "$raw" | sed -n 's/.*<pre id="out">//p' | sed 's#</pre>.*##' | tr '~' '\n')"
  if [ -z "$body" ]; then
    echo "PROBE_EMPTY: no <pre id=\"out\"> content found - the probe did not report"
    printf '%s' "$raw" | sed -n 's/.*<title>\([^<]*\)<\/title>.*/title=\1/p' | cut -c1-300
    return
  fi
  printf '%s\n' "$body"
}

for st in default error success; do
  probe 1280 900 "$st"
done
probe 390 844 default
probe 390 844 error
probe 390 844 success
echo "MEASURE_DONE"
