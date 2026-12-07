# syntax=docker/dockerfile:1
#
# verity-lume in a container: the web app built, the service compiled by
# Lume, and the two put in a small image with nothing else — no Rust, no
# Node, no Lume. Lume comes from its release on GitHub, the one lume.toml
# and lume.lock name; its repository is public, so the build needs nothing
# to fetch it.
#
#   docker build -t verity-lume .
#
# compose.yaml says the same; docs/DEPLOY.md says how it runs, here and on Fly.

# ---- the web app -----------------------------------------------------------
FROM node:22-bookworm-slim AS app
WORKDIR /src/verity-lume/frontend
COPY frontend/package.json frontend/package-lock.json ./
# the lockfile was made on a Mac, and names only the Mac's builds of rollup
# and esbuild (npm/cli#4828): this machine's are added, at the same versions
RUN npm ci --no-audit --no-fund \
 && arch=$(node -p "process.arch") \
 && npm install --no-save --no-audit --no-fund \
      "@rollup/rollup-linux-$arch-gnu@$(node -p "require('rollup/package.json').version")" \
      "@esbuild/linux-$arch@$(node -p "require('esbuild/package.json').version")"
COPY frontend/ ./
RUN npm run build

# ---- the service, compiled -------------------------------------------------
FROM rust:1-bookworm AS service
# the postgres package speaks TLS through OpenSSL
RUN apt-get update \
 && apt-get install -y --no-install-recommends libssl-dev pkg-config \
 && rm -rf /var/lib/apt/lists/*
# Lume's compiler, from the release lume.toml names
ARG LUME_TAG=v1.11.4
RUN git clone --depth 1 --branch "$LUME_TAG" https://github.com/Luxubu/lume /src/lume \
 && /src/lume/install.sh /usr/local/bin
WORKDIR /src/verity-lume
COPY lume.toml lume.lock *.lume ./
# its packages, fetched at the commit lume.lock keeps
RUN lume build -o /out/verity-lume main.lume

# ---- what runs ---------------------------------------------------------------
FROM debian:bookworm-slim
RUN apt-get update \
 && apt-get install -y --no-install-recommends libssl3 ca-certificates \
 && rm -rf /var/lib/apt/lists/* \
 && useradd --system --home-dir /app --shell /usr/sbin/nologin verity
WORKDIR /app
COPY --from=service /out/verity-lume /usr/local/bin/verity-lume
COPY --from=app /src/verity-lume/frontend/dist frontend/dist
COPY migrations migrations
# the 2,000 made-up records, to load into a new deployment to try it
COPY data/people.csv data/people.csv
# uploads wait here until their batch reads them
RUN mkdir uploads && chown verity uploads
USER verity
ENV LUME_LOG_FORMAT=json
EXPOSE 8080
# SIGTERM — `docker stop`, a deploy — closes the server; what it is
# answering is finished, and it exits
CMD ["verity-lume", "serve", "0.0.0.0:8080"]
