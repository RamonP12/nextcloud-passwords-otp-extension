# Linux/amd64 manifests of the official Node and Python images.
FROM docker.io/library/node:24.24.0-bookworm@sha256:2d5b39aa633d9bf2eab1c6fcff0d76f19f9780a26a51b2619f7c7c65abbacb3d AS node
FROM docker.io/library/python:3.12.16-bookworm@sha256:1e779b7cd34cfa31225685e16e8a09af62eebdc4901ad95e9858c4764338b596

COPY --from=node /usr/local/bin/node /usr/local/bin/node
COPY --from=node /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/npm
RUN ln -s ../lib/node_modules/npm/bin/npm-cli.js /usr/local/bin/npm \
    && test "$(node --version)" = v24.24.0 \
    && test "$(npm --version)" = 11.21.3

# Match the classic zlib compression format across hosts. Verify the upstream
# source before compilation and avoid an unpinned apt upgrade.
RUN set -eu; \
    cd /tmp; \
    curl -fsSLo zlib.tar.gz https://zlib.net/fossils/zlib-1.4.tar.gz; \
    echo '02dd159783677a749c04adbdd02b55b8a2bcc7e054f51b76b549199a916ad584  zlib.tar.gz' | sha256sum -c -; \
    tar -xzf zlib.tar.gz; \
    cd zlib-1.4; \
    ./configure --prefix=/opt/otp-zlib --shared; \
    make -j2; \
    make install; \
    cd /tmp; \
    rm -rf zlib.tar.gz zlib-1.4

ENV LD_LIBRARY_PATH=/opt/otp-zlib/lib \
    TZ=UTC \
    LC_ALL=C.UTF-8
RUN python3 -c 'import sys, zlib; assert sys.version_info[:3] == (3, 12, 16); assert zlib.ZLIB_RUNTIME_VERSION == "1.4"'
