#!/usr/bin/env bash
# Viewport-accurate screenshot of the demonstration site at an exact CSS size.
#
# Same two traps tools/shotframe.sh documents for the Project 1 rig: --window-size
# is not a viewport (Chrome clamps it to 500px minimum and shaves 16px), and a
# zero-exit capture can still be taken mid-paint. So the page renders inside an
# iframe whose width/height attributes ARE honoured, two frames must agree, and
# the crop comes from the agreed raw pair.
#
# usage: bash tools/capture.sh <width> <height> <out.png> [state:name|click-selector]
#
#   state:error   types nothing and presses the real submit button
#   state:success fills the form and presses it
#   #submit-btn   frame-click.html clicks that selector once
#   (omitted)     the page as loaded
set -euo pipefail

HERE="$(cd "$(dirname "$0")/.." && pwd)"
cd "$HERE"

WIDTH="${1:?css width}"
HEIGHT="${2:?css height}"
OUT="${3:?output png}"
ACTION="${4:-}"
PAD=10
ATTEMPTS="${ATTEMPTS:-3}"

case "$ACTION" in
  state:*)
    FRAME="tools/frame-state.html"
    STATE="${ACTION#state:}"
    Q="?target=../index.html&w=$WIDTH&h=$HEIGHT&state=$STATE"
    TAG="$STATE"
    ;;
  "")
    FRAME="tools/frame.html"
    Q="?target=../index.html&w=$WIDTH&h=$HEIGHT"
    TAG="asis"
    ;;
  *)
    FRAME="tools/frame-click.html"
    Q="?target=../index.html&w=$WIDTH&h=$HEIGHT&click=$ACTION"
    TAG="clicked"
    ;;
esac

TMPDIR="shots/_capture"
mkdir -p "$TMPDIR"
A="$TMPDIR/cap-${WIDTH}x${HEIGHT}-${TAG}-a.png"
B="$TMPDIR/cap-${WIDTH}x${HEIGHT}-${TAG}-b.png"
rm -f "$OUT"

for n in $(seq 1 "$ATTEMPTS"); do
  bash tools/shoot.sh "$FRAME" "$((WIDTH + 2 * PAD + 220))" "$((HEIGHT + 2 * PAD))" "$A" "$Q" >/dev/null
  bash tools/shoot.sh "$FRAME" "$((WIDTH + 2 * PAD + 220))" "$((HEIGHT + 2 * PAD))" "$B" "$Q" >/dev/null
  HA="$(sha256sum "$A" | cut -c1-16)"
  HB="$(sha256sum "$B" | cut -c1-16)"
  if [ "$HA" = "$HB" ]; then
    break
  fi
  echo "attempt $n: two captures at ${WIDTH}x${HEIGHT} differ ($HA vs $HB) - retrying" >&2
  if [ "$n" = "$ATTEMPTS" ]; then
    echo "REFUSED: ${WIDTH}x${HEIGHT} is not reproducible. Both frames kept:" >&2
    echo "  $A  $B" >&2
    exit 5
  fi
  cp "$B" "$A"
done

python - "$A" "$OUT" "$WIDTH" "$HEIGHT" "$PAD" <<'PY'
import sys
from PIL import Image
src, out, w, h, pad = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4]), int(sys.argv[5])
im = Image.open(src).convert("RGB")
box = (pad, pad, pad + w, pad + h)
if im.width < box[2] or im.height < box[3]:
    raise SystemExit("raw capture %dx%d is smaller than the frame box %s" % (im.width, im.height, box))
crop = im.crop(box)
if crop.size != (w, h):
    raise SystemExit("crop is %s, expected (%d, %d)" % (crop.size, w, h))
crop.save(out, "PNG")
print("wrote %s %dx%d (two identical raw frames, %dx%d, cropped at +%d,+%d)"
      % (out, w, h, im.width, im.height, pad, pad))
PY

rm -f "$A" "$B"
