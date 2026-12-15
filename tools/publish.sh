#!/bin/sh
# Publishes the app: tools/publish.sh "what changed"
# Bumps both version numbers, tests every song, pushes, and waits until the live site has it.
set -eu
cd "$(dirname "$0")/.."
[ -n "${1:-}" ] || { echo 'Say what changed: tools/publish.sh "Add a song"'; exit 1; }
[ "$(git branch --show-current)" = main ] || { echo "Not on main."; exit 1; }
git fetch -q origin main
[ "$(git rev-list --count HEAD..origin/main)" = 0 ] || { echo "GitHub has newer work (from the other computer). Commit or stash, run git pull --rebase, then publish again."; exit 1; }
day=$(date +%Y%m%d)
build=$(node - "$day" <<'JS'
const fs=require('fs'),day=process.argv[2];
let h=fs.readFileSync('index.html','utf8'),w=fs.readFileSync('sw.js','utf8');
const live=require('child_process').execSync('git show origin/main:index.html',{maxBuffer:1e8}).toString().match(/var BUILD='([\d]+)-(\d+)'/);
const lv=+require('child_process').execSync('git show origin/main:sw.js').toString().match(/guitar-v(\d+)/)[1];
const b=`${day}-${live[1]===day?+live[2]+1:1}`;
h=h.replace(/var BUILD='\d+-\d+'/,`var BUILD='${b}'`);w=w.replace(/guitar-v\d+/,`guitar-v${lv+1}`);
fs.writeFileSync('index.html',h);fs.writeFileSync('sw.js',w);console.log(b);
JS
)
node tools/web.mjs check
git status --short
git add -A
git commit -q -m "$1"
git push -q origin main
git log --oneline -1
i=0
while [ $i -lt 24 ]; do
  curl -s "https://awsome229.github.io/guitar-practice/?check=$(date +%s)" | grep -q "var BUILD='$build'" && { echo "Live: $build"; exit 0; }
  i=$((i+1)); sleep 10
done
echo "Pushed, but the live site hasn't updated after 4 minutes."; exit 1
