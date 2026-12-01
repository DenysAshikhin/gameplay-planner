#!/bin/bash
# Runs as root after fetch-release.sh (the '+' line in gameplay-planner-update.service). Points current/ at the
# fetched release, restarts the site, checks it answers, and goes back to the previous release if it doesn't.
# Keeps the 3 newest releases. Roll back by hand: see deploy/README.md.
set -euo pipefail

BASE=/srv/gameplay-planner
REL=$BASE/releases
TAG_RE='^build-[0-9]{8}-[0-9]{6}-[0-9a-f]{8}$'
KEEP=3

[[ -f $REL/.pending ]] || exit 0
tag=$(<"$REL/.pending")
rm -f "$REL/.pending"
[[ $tag =~ $TAG_RE && -d $REL/$tag && ! -L $REL/$tag ]] || { echo "Ignoring bad pending release '$tag'"; exit 1; }

switch_to() {
    ln -sfn "releases/$1" "$BASE/current.new"
    mv -T "$BASE/current.new" "$BASE/current"
    systemctl restart gameplay-planner.service
}

healthy() {
    for _ in $(seq 1 30); do
        sleep 2
        code=$(curl -s -o /dev/null -w '%{http_code}' --max-time 10 -H 'Host: www.gameplayplanner.com' http://127.0.0.1:3000/ || true)
        [[ $code == 200 ]] && return 0
    done
    return 1
}

previous=$(readlink "$BASE/current" 2>/dev/null || true)
previous=${previous##*/}

echo "Activating $tag (was ${previous:-none})"
switch_to "$tag"
if ! healthy; then
    echo "$tag failed its health check"
    touch "$REL/$tag.failed"
    if [[ -n $previous && -d $REL/$previous ]]; then
        switch_to "$previous"
        healthy && echo "Back on $previous" || echo "$previous is not answering either"
    fi
    exit 1
fi
echo "$tag is live"

# Prune: keep the newest $KEEP release folders (current is always among them) and the last 10 failure markers.
shopt -s nullglob
releases=("$REL"/build-*/)
failed=("$REL"/build-*.failed)
if (( ${#releases[@]} > KEEP )); then
    ls -1dt "${releases[@]}" | tail -n +$((KEEP + 1)) | while read -r old; do
        [[ ${old%/} == "$REL/$tag" ]] || rm -rf --one-file-system "${old%/}"
    done
fi
if (( ${#failed[@]} > 10 )); then
    ls -1t "${failed[@]}" | tail -n +11 | xargs -r rm -f
fi
