#!/usr/bin/env bash
# Regenerates the captures gallery (static page + WebP images): _galerie/generer.sh <out dir>.
# Needs gh (logged in), python3 and Pillow. Run from a checkout of the captures branch.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
root=$(cd "$here/.." && pwd)
out=${1:?usage: generer.sh <out dir>}
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
gh pr list --repo adrien-chinour/starfall --state all --limit 200 \
  --json number,title,headRefName,state,createdAt > "$tmp/prs.json"
git -C "$root" log --diff-filter=A --format="@%h" --name-only --reverse \
  | awk '/^@/{n++; next} NF{print n "\t" $0}' > "$tmp/added.tsv"
git -C "$root" log --diff-filter=A --format="@%cs" --name-only --reverse \
  | awk '/^@/{d=substr($0,2); next} NF{print d "\t" $0}' > "$tmp/dates.tsv"
python3 "$here/galerie.py" "$root" "$tmp/prs.json" "$tmp/added.tsv" "$tmp/dates.tsv" "$out"
