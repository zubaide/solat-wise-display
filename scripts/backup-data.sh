#!/bin/bash
set -e
src="${DATA_DIR:-/var/lib/solat-wise-display}"
dest="$HOME/solat-wise-data"
cmp -s "$src/backup/mosque.db" "$dest/mosque.db" || cp "$src/backup/mosque.db" "$dest/mosque.db"
mkdir -p "$dest/uploads"
cp -r "$src/uploads/." "$dest/uploads/"
cd "$dest"
git add -A
if git diff --cached --quiet; then
  echo "No changes to back up"
  exit 0
fi
git commit -q -m "Backup $(date '+%Y-%m-%d %H:%M')"
git push -q -u origin main
echo "Backup pushed"
