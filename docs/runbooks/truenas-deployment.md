# TrueNAS deployment

**Host:** TrueNAS SCALE 25.10. `ssh truenas` connects as `alan` over the direct link `172.16.1.1`; the home-network address is **`192.168.178.146`**. **Folders:** [server-folders.md](server-folders.md). **Stack:** [infra/nas/docker-compose.yml](../../infra/nas/docker-compose.yml), compose project **`shootspot`**.

**Status:** Phase A deployed 2026-10-16 (images `1c69406`). Updated the same day to `9e2b35d` (Phases 4 and 5: map, tags, backup service). Migrations 0003 and 0004 applied, the first `pg_dump` heartbeat was recorded, and `/v1/map` answers. The backup service also dumps once at startup. Updated 2026-10-17 to `5718c20`:

- migration 0005 (gallery import)
- security fix F9: client IP from the TCP peer only
- admin redesign with metrics and the Locations page
- the portfolio-link fix

Updated 2026-10-19 to `dd4e00f`: migration 0008 (direction optional, Sports tag) and the notes-edit route (D-38).

The API takes about 30 s to report healthy after `up -d`, so run checks after that.

## Rules (other apps run on this NAS)

- Read-only check first, then guarded change blocks. Touch only the `shootspot` compose project, the `Gaia/04_DEV/shootspot-*` datasets and `/mnt/Gaia/04_DEV/_personal/shootspot`.
- Never restart Docker, never touch other apps, shares or datasets. Every command uses `-p shootspot`.
- Every container has a `mem_limit` (about 1.9 GB of caps).
- No router port forwards. Ports bind to `192.168.178.146` only. Public access later goes through the **existing** `cloudflared`, by adding a hostname in the Cloudflare dashboard; that container is never touched.
- Secrets are generated on the NAS in `runtime/compose/.env` (root, 600). Never in git, chat or the handoff file.
- `runtime/` is root-only, so **never `cd` into it**. Address the file instead: `F=/mnt/Gaia/04_DEV/_personal/shootspot/runtime/compose/docker-compose.yml` and `sudo docker compose -p shootspot -f $F …`.
- Take a ZFS snapshot before each deploy.

## Endpoints (home network)

| What                                                        | URL                                                 |
| ----------------------------------------------------------- | --------------------------------------------------- |
| API (phones)                                                | `http://192.168.178.146:4400`                       |
| Admin web                                                   | `http://192.168.178.146:4401`                       |
| S3 (presigned URLs only)                                    | `http://192.168.178.146:4402`                       |
| Mailpit: **stopped** since 2026-10-17; real email via Brevo | (`:4403`, only if started with `--profile devmail`) |

## Quick deploy (script)

For updates of existing services. Run on the Mac, or in Git Bash on Windows, from a clean, committed tree:

```sh
tools/nas-deploy.sh web            # or: api worker admin web backup, several at once, or all
tools/nas-deploy.sh --build-only web   # build and copy only; prints the NAS command to run by hand
```

What it does:

1. **On the Mac:** builds `linux/amd64` images tagged `latest` and the commit SHA. It refuses to build if server code has uncommitted changes. It saves one tar plus a `.sha256` file, `deploy-remote.sh` and `docker-compose.yml` to `shared/builds`, and keeps only the newest three tars.
2. **On the NAS:** `ssh -t $NAS_HOST` (default `truenas`) copies the script and the stack file to a new root-only folder, compares them with hashes made on the computer that built them, and only then runs that copy with sudo. You type the NAS password once. Never run `deploy-remote.sh` straight from the share (it refuses): anyone who can write there could change what runs as root. The image file gets the same check before it is loaded. The script then:
   1. Runs read-only checks: the hash, the stack status and the free disk space.
   2. If the stack file changed, shows the diff and asks before installing it. A `.bak-<stamp>` copy is kept.
   3. Takes a ZFS snapshot `shootspot-runtime@pre-deploy-<stamp>` and tags each current image `shootspot-<svc>:rollback`.
   4. Loads the images and runs `migrate` (from the new API image) if `api` is included.
   5. Runs `up -d --no-deps <services>`, so nothing else restarts.
   6. Checks `/ready` (api), `/` (admin) and `/sign-in` (web), and shows memory use.
   7. Removes old SHA tags (by tag, never prune) and prints the rollback commands.

Rollback for one service: `sudo docker tag shootspot-<svc>:rollback shootspot-<svc>:latest && sudo docker compose -p shootspot -f $F up -d --no-deps <svc>`.

The manual steps below are still the way to do a first deploy, `.env` changes and anything unusual.

## Deploy or update (manual)

**1. On Windows:** build the images and put them on the share. Nothing goes through a registry.

```powershell
$sha = (git rev-parse --short HEAD).Trim()
$ts = 'api','worker','admin','web','backup'
foreach ($t in $ts) { docker build -f infra/docker/Dockerfile --target $t -t "shootspot-${t}:latest" -t "shootspot-${t}:$sha" . }
docker save -o "X:\04_DEV\_personal\shootspot\shared\builds\shootspot-images-$sha.tar" ($ts | ForEach-Object { "shootspot-${_}:latest"; "shootspot-${_}:$sha" })
Copy-Item infra/nas/docker-compose.yml X:\04_DEV\_personal\shootspot\shared\builds\docker-compose.yml -Force
Copy-Item infra/nas/.env.example X:\04_DEV\_personal\shootspot\shared\builds\env.example -Force
```

**2. On the NAS:** load the images and install the stack file. `.env` is generated once, on first deploy, and kept afterwards.

```sh
S=/mnt/Gaia/04_DEV/_personal/shootspot; B=$S/shared/builds; R=$S/runtime/compose; F=$R/docker-compose.yml
sha256sum $B/shootspot-images-<sha>.tar        # compare with the Windows hash
sudo docker load -i $B/shootspot-images-<sha>.tar
sudo install -m 600 -o root -g root $B/docker-compose.yml $F
# first deploy only:
if sudo test -e $R/.env; then echo ".env kept"; else
  gen() { openssl rand -base64 48 | tr -d '/+=\n' | cut -c1-40; }
  sed -e "s|^POSTGRES_PASSWORD=.*|POSTGRES_PASSWORD=$(gen)|" -e "s|^S3_SECRET_ACCESS_KEY=.*|S3_SECRET_ACCESS_KEY=$(gen)|" \
      -e "s|^AUTH_SECRET=.*|AUTH_SECRET=$(gen)|" $B/env.example | sudo install -m 600 -o root -g root /dev/stdin $R/.env; fi
```

**3. Snapshot, start and verify:**

```sh
sudo zfs snapshot -r Gaia/04_DEV/shootspot-runtime@pre-deploy-$(date +%Y%m%d-%H%M)
sudo docker compose -p shootspot -f $F up -d    # no --profile devmail: real email via Brevo (SMTP_URL in .env)
sudo docker compose -p shootspot -f $F ps -a
curl -s http://192.168.178.146:4400/ready
sudo docker stats --no-stream --format '{{.Name}} {{.MemUsage}}' | grep shootspot
```

**4. Tidy up:** keep the current and the previous version only (the previous one is the rollback). Remove the version two back **by tag** (Docker refuses images in use). Never `docker image prune`: the untagged images on this NAS belong to other apps.

```sh
sudo docker image rm shootspot-admin:<old> shootspot-worker:<old> shootspot-api:<old>   # plus shootspot-backup:<old> if not shared
sudo docker images --format '{{.Repository}}:{{.Tag}}' | grep shootspot
```

## Owner account

```sh
sudo docker compose -p shootspot -f $F exec api node --import tsx scripts/grant-owner.ts you@example.com
```

Then sign in at `http://192.168.178.146:4401`, read the code in your email (Brevo), and scan the TOTP QR code.

## Rollback

```sh
sudo docker compose -p shootspot -f $F down     # stops only the shootspot project
sudo zfs rollback -r Gaia/04_DEV/shootspot-runtime@pre-deploy-<stamp>
# then start the previous images: set TAG=<old sha> in .env and run `up -d` again
```

## Phase B: public through the existing Cloudflare Tunnel (after HANDWORK 2.3–2.4)

**Done 2026-10-17.** The public hostnames are `shootspot-api.expose-u.com` (→ `:4400`) and `shootspot-media.expose-u.com` (→ `:4402`). Tunnel routes, DNS, the `.env` values and how to change them are in [public-endpoints.md](public-endpoints.md).

1. Add the two routes to the existing `TrueNas` tunnel (API script or dashboard), never touching the other sites' routes.
2. Set `PUBLIC_API_URL`, `S3_PUBLIC_ENDPOINT` and `CLIENT_IP_HEADER=cf-connecting-ip` in `.env`; `TRUSTED_ORIGINS` stays the LAN admin. Then run `up -d api`. Needs compose `30237a7` or later.

## Phase C: backups (before any external tester)

- nightly `pg_dump` to `backups/postgres`
- ZFS snapshot task for `shootspot-runtime`
- restic to off-site storage (HANDWORK 2.5)
- a restore rehearsal ([backup-restore.md](backup-restore.md))
