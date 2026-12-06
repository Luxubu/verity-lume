# Deploying verity-lume

The service is one program, compiled by Lume, beside the web app's built
files and the SQL of its migrations. `Dockerfile` makes an image of the
three: the web app is built with Node, the service compiled with Lume and
Rust, and what runs holds neither — a Debian with OpenSSL, the program,
`frontend/dist`, `migrations/`, and `data/people.csv`, the made-up records
to try it on. It runs as a user of its own, not root.

What it needs, wherever it runs:

| | |
|---|---|
| `LUME_PG_URL` | the PostgreSQL database: `postgresql://user:password@host:5432/name` |
| `MDM_SSN_SALT` | a salt for hashing SSNs, the deployment's own, kept secret. Served beyond its own machine, the service will not start without it: SSNs hashed with a salt everyone can read are found again by hashing every SSN there is. Change it, and the SSNs already kept no longer match new ones |
| `LUME_LOG_FORMAT=json` | set in the image: a JSON line for each request and batch |
| `LUME_LOG` | `info` unless it says otherwise; `debug` adds the web app's files |

It listens on `0.0.0.0:8080`. `GET /api/health` answers `ok`, with no user,
for a health check.

**A new database** is made ready when the service starts: its own tables
by the migrations, each applied once, and the records' tables, `mdm`,
empty. Two starting at once take turns.

**Stopping**: SIGTERM — `docker stop`, a deploy, a machine stopped —
closes the server; what it is answering is finished, an event stream ends,
and it exits with 0. A second SIGTERM ends it at once.

**More than one instance** share the database, and each hears of every
change, whichever made it: it listens with a connection of its own, beside
its pool of eight, so each takes nine of the database's connections. A
proxy in front must pass an event stream through as it comes, not hold it
until it ends; Fly's does.

**Uploads** wait in `uploads/` inside the container until their batch reads
them, a moment later; a file uploaded and never read is gone when the
container is.

## Building the image

The image builds Lume's compiler from its release, `v1.11.2`, and fetches
Lume's packages at the commit `lume.lock` keeps. Lume's repository is
private, so the build needs a GitHub token that can read it, given as a
secret: git uses it while the image is built, and it is in no layer of the
image, nor in its history.

```sh
export GITHUB_TOKEN=$(gh auth token)    # or a fine-grained token: Contents, read-only, on Luxubu/lume
docker build --secret id=github_token,env=GITHUB_TOKEN -t verity-lume .
```

Without one, the build stops where it clones Lume: `could not read
Username for 'https://github.com'`. The first build takes some minutes —
Rust's crates and the compiler are built — and later ones only what changed.

A newer Lume is a new tag in `lume.toml` (and `LUME_TAG` in the
Dockerfile and in `.github/workflows/test.yml`), then `lume update` to move
`lume.lock` on.

## The tests on GitHub

`.github/workflows/test.yml` runs `scripts/test.sh` on every push to `main`
and every pull request, against a PostgreSQL of its own. It too clones
Lume, so the repository needs a secret that can read Luxubu/lume:

1. On GitHub, Settings → Developer settings → Fine-grained tokens → Generate
   new token. Resource owner: Luxubu; repository access: only
   Luxubu/lume; permissions: Contents, read-only. Give it an expiry, and
   note it, for it must be renewed then.
2. In Luxubu/verity-lume, Settings → Secrets and variables → Actions → New
   repository secret, named `LUME_REPO_TOKEN`, the token its value.

Without it the run stops at its first step and says so. A pull request
from a fork is given no secrets, and stops there too.

The first run builds Lume's compiler and Rust's crates, some ten minutes;
later ones keep them, and take a few.

## On this machine: Docker Compose

`compose.yaml` runs the service beside a PostgreSQL of its own, kept in a
volume:

```sh
export MDM_SSN_SALT=$(openssl rand -hex 16)   # keep it: it is the data's
export GITHUB_TOKEN=$(gh auth token)          # for the build, as above
docker compose up --build -d
```

Then a user to sign in with, and the made-up records to try it on:

```sh
docker compose exec -e VERITY_PASSWORD='…' app verity-lume user add admin admin
docker compose exec app verity-lume load data/people.csv
```

and <http://localhost:8080>. `docker compose logs -f app` shows its log;
`docker compose stop` stops it cleanly; `docker compose down -v` forgets
the database too.

## On Fly.io

`fly.toml` describes the service: port 8080 behind Fly's HTTPS, the health
check, SIGTERM and 30 seconds to finish, and a machine stopped when no one
uses it. Name the app your own in it, then, once:

```sh
fly apps create <name>
fly postgres create --name <name>-db
fly postgres attach <name>-db -a <name>      # prints the database's URL
fly secrets set -a <name> LUME_PG_URL='<that URL>' MDM_SSN_SALT=$(openssl rand -hex 16)
```

The image is built here, with the token, and pushed, so Fly's builders
never need it:

```sh
GITHUB_TOKEN=$(gh auth token) docker build --platform linux/amd64 --secret id=github_token,env=GITHUB_TOKEN -t registry.fly.io/<name>:v1 .
fly auth docker
docker push registry.fly.io/<name>:v1
fly deploy -a <name> --image registry.fly.io/<name>:v1
```

and the first user, from a console on the machine:

```sh
fly ssh console -a <name> -C "env VERITY_PASSWORD='…' verity-lume user add admin admin"
```

Each deploy after is the build, the push and `fly deploy`, with a new tag.

## How it was tried

Milestone 165 built the image and ran it with `compose.yaml` on a Mac (an
arm64 image): a new database made ready, a user added, the records loaded,
the pages used in a browser through it, a file loaded, and `docker compose
stop` with a request being answered — finished, then stopped, exit 0. The
Fly steps are as Fly documents them; they were not run, as they make an
app on an account.

Milestone 166 sent the service SIGTERM, outside a container, with the
dashboard's event stream open: the stream ended, and the service with it,
in a second, with 0.
