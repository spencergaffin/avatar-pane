#!/usr/bin/env bash
# Turns a 3D model (.blend, .glb, .fbx, .obj, ...) into an ASCII-animation avatar skin.
#
#   tools/make-skin.sh <model-file> <skin-name>
#
# Copies the model into ascii/, writes ascii/<skin>.json from the monkey's
# settings if there is none yet, and bakes it with Charlight's renderer.
# Edit ascii/<skin>.json (motions, frame rate, sizes, characters, colors) and
# re-run:  node tools/bake-ascii.mjs ascii/<skin>.json
set -euo pipefail
model="$(realpath "$1")"; name="$2"
mod="$(cd "$(dirname "$0")/.." && pwd)"
ext="${model##*.}"
cp "$model" "$mod/ascii/$name.$ext"
if [ ! -f "$mod/ascii/$name.json" ]; then
  sed "s/\"monkey.blend\"/\"$name.$ext\"/" "$mod/ascii/monkey.json" > "$mod/ascii/$name.json"
fi
node "$mod/tools/bake-ascii.mjs" "$mod/ascii/$name.json"
