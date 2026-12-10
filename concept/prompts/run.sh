#!/bin/zsh
# usage: concept/prompts/run.sh <name>  (from the game folder) -> concept/gen/<name>.png
cd "$(dirname $0)/../.."
n=$1
P="$(cat concept/prompts/_common.txt)

$(cat concept/prompts/$n.txt)

Save the image as concept/gen/$n.png (PNG). Do not write any other file. If saving fails, just say so."
codex exec -s workspace-write "$P" -i concept/ref/stile.png -i concept/out/02-asset.png < /dev/null > concept/gen/log-$n.txt 2>&1
echo "done $n $(ls -la concept/gen/$n.png 2>&1)"
