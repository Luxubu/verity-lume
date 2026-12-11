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
| `VERITY_CLIENT_HEADER` | behind a proxy, the header it says a client's address in: `Fly-Client-IP` on Fly.io (`fly.toml` sets it), `X-Forwarded-For` behind one proxy that adds to it. Sign-in tries are counted by that address, and the audit keeps it. Unset, the connection's own address is taken. Set it only where the service is reached through that proxy alone: any client can send the header |
| `VERITY_OIDC_ISSUER`, `VERITY_OIDC_CLIENT_ID`, `VERITY_OIDC_CLIENT_SECRET`, `VERITY_OIDC_REDIRECT_URL` | for single sign-on, if it is wanted: the identity provider's issuer, the client it gave the service and that client's secret, and where people are sent back — `https://<host>/api/sso/callback`, registered at the provider too. All four or none. `VERITY_OIDC_LABEL` names the button, and `VERITY_OIDC_CLIENT_AUTH=post` sends the secret in the form, for a provider that wants it so. `VERITY_OIDC_EMAIL_DOMAINS` (`example.com,example.org`) and, for Google, `VERITY_OIDC_HOSTED_DOMAIN` (the Workspace's) keep out every account not of the organisation's domains. The README's *Single sign-on* says what is checked, and who may sign in |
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

The image builds Lume's compiler from its release, `v1.12.0`, and fetches
Lume's packages at the commit `lume.lock` keeps. Lume's repository is
public, so the build needs no token:

```sh
docker build -t verity-lume .
```

The first build takes some minutes — Rust's crates and the compiler are
built — and later ones only what changed.

A newer Lume is a new tag in `lume.toml` (and `LUME_TAG` in the
Dockerfile and in `.github/workflows/test.yml`), then `lume update` to move
`lume.lock` on.

## The tests on GitHub

`.github/workflows/test.yml` runs `scripts/test.sh` on every push to `main`
and every pull request, against a PostgreSQL of its own. It clones Lume as
anyone can, and needs no secret. (Before Lume was public it read a
`LUME_REPO_TOKEN` secret; that secret, and the token it held, can be
deleted.)

The first run builds Lume's compiler and Rust's crates, some ten minutes;
later ones keep them, and take a few.

## On this machine: Docker Compose

`compose.yaml` runs the service beside a PostgreSQL of its own, kept in a
volume:

```sh
export MDM_SSN_SALT=$(openssl rand -hex 16)   # keep it: it is the data's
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
fly postgres create --name <name>-db --region iad --initial-cluster-size 1 \
  --vm-size shared-cpu-1x --vm-memory 512 --volume-size 1
fly postgres attach <name>-db -a <name>      # prints the database's URL
fly secrets set -a <name> LUME_PG_URL='<that URL>' MDM_SSN_SALT=$(openssl rand -hex 16)
```

**The database wants 512 MB.** With 256, the smallest, it ran out once
the service was using it: Fly's check of it said it had "hit resource
limits", and the service, waiting on it, answered nothing. A database made
smaller is given more with `fly machine update <its machine> --vm-memory
512 -a <name>-db`, which restarts it (`fly machine list -a <name>-db` names
the machine); restart the service's machine after it, too.

**Keep the URL whole**, `?sslmode=disable` and all, as attach prints it.
The service asks for TLS where the database offers it, and through Fly's
private address, `<name>-db.flycast`, the handshake fails: without it the
service will not start, `error performing TLS handshake: unexpected EOF`.
A `.flycast` address is on the Fly organisation's private network, not the
internet.

The image is built here and pushed:

```sh
docker build --platform linux/amd64 -t registry.fly.io/<name>:v1 .
fly auth docker
docker push registry.fly.io/<name>:v1
fly deploy -a <name> --image registry.fly.io/<name>:v1
```

and the first user, from a console on the machine:

```sh
fly ssh console -a <name> -C "env VERITY_PASSWORD='…' verity-lume user add admin admin"
```

A console wants the machine started, and it stops when no one uses it:
`fly ssh console` then says the app "has no started VMs". Open
`https://<name>.fly.dev` first, and it starts.

For single sign-on, register `https://<name>.fly.dev/api/sso/callback` with
the identity provider as where it sends people back, then give the service
its settings — the client's secret only ever as a Fly secret — with the
organisation's email domains; with Google, its client made in the
organisation's Workspace, *Internal*, and `VERITY_OIDC_HOSTED_DOMAIN` set
to the Workspace's domain as well:

```sh
fly secrets set -a <name> VERITY_OIDC_ISSUER=https://… VERITY_OIDC_CLIENT_ID=… \
  VERITY_OIDC_CLIENT_SECRET='…' VERITY_OIDC_REDIRECT_URL=https://<name>.fly.dev/api/sso/callback \
  VERITY_OIDC_EMAIL_DOMAINS=example.com
```

and add the people who sign in that way, each with their work email, on the
app's *Users* page or from a console:

```sh
fly ssh console -a <name> -C "verity-lume user add jsmith@example.com viewer --sso"
```

Someone added before with a password is never linked by their email; once
you know that email at the provider is theirs, allow it (*Edit*, *Allow
single sign-on*, or `verity-lume user sso jsmith@example.com`).

Each deploy after is the build, the push and `fly deploy`, with a new tag.

## How it was tried

Milestone 165 built the image and ran it with `compose.yaml` on a Mac (an
arm64 image): a new database made ready, a user added, the records loaded,
the pages used in a browser through it, a file loaded, and `docker compose
stop` with a request being answered — finished, then stopped, exit 0.

On 11 December 2026 it was deployed to Fly.io, as `verity-lume.fly.dev`,
from a cloud session with no Docker, with flyctl 0.5.31. The steps were the
ones above, but for these:

- the image was not the Dockerfile's: the same program, compiled with
  Lume 1.12.0, was put in an image with Ubuntu's libraries, and pushed
  with crane;
- the database's user was made with psql on its machine, owning its
  database and no superuser, in place of `fly postgres attach`, and
  `LUME_PG_URL` was set by hand;
- `fly deploy` was given `--ha=false`, for one machine;
- the first user was added with `fly machine exec`, its password a secret
  for that while, unset after;
- single sign-on was left off.

Two things went wrong, and are in the steps now: the first deploy would
not start until the URL had `?sslmode=disable`, and the database, made
with 256 MB, ran out until it had 512. Then the service made the new
database ready, and through Fly's HTTPS the health check answered, a user
signed in, and Chromium showed the dashboard, empty.

Milestone 166 sent the service SIGTERM, outside a container, with the
dashboard's event stream open: the stream ended, and the service with it,
in a second, with 0.
