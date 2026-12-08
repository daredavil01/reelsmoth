#!/usr/bin/env bash
# Build the claude.ai skill bundle: dist/reelsmith-planner.zip.
# Copies the spec and library into the skill's data/ folder so the Python
# planner reads exactly what the renderer reads, checks it, then zips it.
# Upload the zip in claude.ai: Settings > Capabilities > Skills.
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SRC="$ROOT/claude-ai/reelsmith-planner"
OUT="$ROOT/dist"
STAGE="$OUT/reelsmith-planner"

rm -rf "$STAGE" "$OUT/reelsmith-planner.zip"
mkdir -p "$STAGE/data/formats" "$STAGE/scripts"
cp "$SRC/SKILL.md" "$STAGE/"
cp "$SRC/scripts/reel.py" "$STAGE/scripts/"
cp "$ROOT/src/reel/blocks.json" "$STAGE/data/"
cp "$ROOT/library/formats.json" "$ROOT/library/hooks.json" "$ROOT/library/niches.json" "$STAGE/data/"
cp "$ROOT/library/formats/"*.json "$STAGE/data/formats/"

# The description limit on claude.ai is 1,024 characters.
desc_len=$(awk '/^description:/{sub(/^description: */,""); print length; exit}' "$STAGE/SKILL.md")
(( desc_len <= 1024 )) || { echo "error: SKILL.md description is $desc_len chars (> 1024)" >&2; exit 1; }

# Smoke test: every example validates and the library generates ideas.
for f in "$STAGE/data/formats/"*.json; do
  python3 -I "$STAGE/scripts/reel.py" check "$f" >/dev/null || { echo "error: $f fails the planner check" >&2; python3 -I "$STAGE/scripts/reel.py" check "$f" >&2; exit 1; }
done
python3 -I "$STAGE/scripts/reel.py" ideas --limit 1 | tail -1

(cd "$OUT" && zip -qr reelsmith-planner.zip reelsmith-planner)
echo "built ${OUT#"$ROOT"/}/reelsmith-planner.zip ($(du -k "$OUT/reelsmith-planner.zip" | cut -f1) KB, description $desc_len chars)"
