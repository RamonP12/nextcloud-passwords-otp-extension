#!/bin/sh
# Run in an isolated build directory. Both upstream locations must match
# the same release asset digest before tar can see the file.
set -eu
digest=02dd159783677a749c04adbdd02b55b8a2bcc7e054f51b76b549199a916ad584
test ! -e zlib.tar.gz
tmp=$(mktemp ./zlib.XXXXXX)
trap 'rm -f "$tmp"' EXIT
for url in \
    https://github.com/madler/zlib/releases/download/v1.4/zlib-1.4.tar.gz \
    https://zlib.net/fossils/zlib-1.4.tar.gz
do
    echo "Fetching $url" >&2
    if curl --proto '=https' --proto-redir '=https' --retry 2 --max-time 90 -fsSL -o "$tmp" "$url"; then
        if printf '%s  %s\n' "$digest" "$tmp" | sha256sum -c -; then
            mv "$tmp" zlib.tar.gz
            exit 0
        fi
        echo "Rejected $url, expected SHA-256 $digest, received $(sha256sum "$tmp")" >&2
    fi
    : > "$tmp"
done
echo 'No verified zlib 1.4 source available' >&2
exit 1
