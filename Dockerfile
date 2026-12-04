# syntax=docker/dockerfile:1
#
# verity-lume in a container: the web app built, the service compiled by
# Lume, and the two put in a small image with nothing else — no Rust, no
# Node, no Lume. Lume comes from its release on GitHub, the one lume.toml
# and lume.lock name. Its repository is private, so the build is given a
# GitHub token that can read it, as a secret: used by git while the service
# is compiled, and in no layer of any image.
#
#   GITHUB_TOKEN=$(gh auth token) docker build --secret id=github_token,env=GITHUB_TOKEN -t verity-lume .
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
# git reads GitHub with the token, where one is given, for this command
# alone: it is set in the environment of one RUN, never in a file
COPY <<'SH' /usr/local/bin/with-github
#!/bin/sh
if [ -s /run/secrets/github_token ]; then
  export GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0="url.https://x-access-token:$(cat /run/secrets/github_token)@github.com/.insteadOf" GIT_CONFIG_VALUE_0="https://github.com/"
fi
exec "$@"
SH
RUN chmod +x /usr/local/bin/with-github
# Lume's compiler, from the release lume.toml names
ARG LUME_TAG=v1.11.0
RUN --mount=type=secret,id=github_token,required=false \
    with-github git clone --depth 1 --branch "$LUME_TAG" https://github.com/Luxubu/lume /src/lume \
 && /src/lume/install.sh /usr/local/bin
WORKDIR /src/verity-lume
COPY lume.toml lume.lock *.lume ./
# its packages, fetched at the commit lume.lock keeps
RUN --mount=type=secret,id=github_token,required=false \
    with-github lume build -o /out/verity-lume main.lume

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
