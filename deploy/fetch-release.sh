#!/bin/bash
# Runs as gp-deploy (gameplay-planner-update.service). Downloads the latest GitHub release of the site if it isn't
# live yet, checks its checksum and unpacks it into releases/<tag>. activate-release.sh (root) then switches to it.
set -euo pipefail

REPO=DenysAshikhin/gameplay-planner
BASE=/srv/gameplay-planner
REL=$BASE/releases
TAG_RE='^build-[0-9]{8}-[0-9]{6}-[0-9a-f]{8}$'

# /releases/latest redirects to /releases/tag/<tag>; this avoids the API's rate limit.
latest=$(curl -fsS --max-time 30 -o /dev/null -w '%{redirect_url}' "https://github.com/$REPO/releases/latest")
tag=${latest##*/}
[[ $tag =~ $TAG_RE ]] || { echo "No usable release (got '$latest')"; exit 0; }

current=$(readlink "$BASE/current" 2>/dev/null || true)
[[ ${current##*/} == "$tag" ]] && exit 0
# A build that failed its health check stays skipped until a newer one is released.
[[ -e $REL/$tag.failed ]] && exit 0

if [[ ! -d $REL/$tag ]]; then
    echo "Fetching $tag"
    tmp=$(mktemp -d "$REL/.incoming.XXXXXX")
    trap 'rm -rf "$tmp"' EXIT
    url="https://github.com/$REPO/releases/download/$tag"
    curl -fsSL --max-time 600 -o "$tmp/site.tar.gz" "$url/gameplay-planner.tar.gz"
    curl -fsSL --max-time 30 -o "$tmp/site.sha256" "$url/gameplay-planner.tar.gz.sha256"
    expected=$(awk '{print $1; exit}' "$tmp/site.sha256")
    actual=$(sha256sum "$tmp/site.tar.gz" | awk '{print $1}')
    [[ -n $expected && $expected == "$actual" ]] || { echo "Checksum mismatch for $tag"; exit 1; }

    mkdir "$tmp/site"
    tar -xzf "$tmp/site.tar.gz" -C "$tmp/site" --no-same-owner --no-same-permissions
    [[ -f $tmp/site/server.js && -d $tmp/site/.next/static ]] || { echo "$tag is not a site build"; exit 1; }
    # Optimized images are kept across deploys in the service's cache directory.
    rm -rf "$tmp/site/.next/cache"
    ln -s /var/cache/gameplay-planner "$tmp/site/.next/cache"
    chmod -R go-w,a+rX "$tmp/site"
    mv -T "$tmp/site" "$REL/$tag"
fi

echo "$tag" > "$REL/.pending"
