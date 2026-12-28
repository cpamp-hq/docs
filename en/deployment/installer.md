# Script Deployment and Upgrade

::: warning `bin/install-cpamp.sh` is for 1.x Stable only
The legacy `bin/install-cpamp.sh` one-click installer targets **1.x Stable** (`:18317/management.html`) only. It does **not** install v2 Beta and cannot migrate 1.x data to v2. If you are maintaining a 1.x production deployment, jump to [1.x (Before Upgrading)](#_1-x-before-upgrading) below.
:::

You do not need a full `git clone` to deploy or upgrade CPAMP v2 Beta manually. Each workflow below uses tag-pinned standalone files or official release archives. If you want an AI agent (Claude Code, Codex, OpenClaw, or Cursor) to run these steps for you safely, see the [AI Agent Deployment and Upgrade Playbook](./agent-playbook.md).

## v2 Scripts and Entry Points at a Glance

| Scenario | Script / File | Full Repo Needed? | Notes & Full Guide |
| --- | --- | --- | --- |
| Fresh single container (`full`, recommended) | `docker-compose.v2-embedded.yml` | No (release asset) | Current `v2` (`v2.0.0-beta.3+`) supports `linux/amd64` and `linux/arm64` with pinned CPA `v8.1.29` (`v2.0.0-beta.1` / `beta.2` were `linux/amd64` + `v8.0.55`; `v2.0.0-beta.3`–`v2.0.0-beta.7` were `v8.1.12`); see [Docker Deployment](./docker.md) |
| Host single-directory bind storage (Linux) | `bin/cpamp-docker-storage.sh` + `docker-compose.bind.yml` | No (2 standalone files) | Supports `prepare` validation and lossless `migrate`; see [Host Bind Storage](./host-bind-storage.md) |
| Controlled 1.x Docker → v2 upgrade & rollback | `bin/upgrade-cpamp-v2.sh` | No (single self-contained script) | Discovers 1.x, backs up, reconciles, and optionally runs `--handoff-compose`; see [Upgrade CPAMP](../operations/update.md) |
| Native package install (Linux / macOS / Windows) | Linux: `cpampctl` + `cpamp.service`; macOS: `cpampctl`; Windows: `cpampctl.ps1` | No (release archive) | 6-platform archives (`linux_amd64`/`linux_arm64` `.tar.gz`, `darwin_amd64`/`darwin_arm64` `.tar.gz`, `windows_amd64`/`windows_arm64` `.zip`; macOS/Windows from `v2.0.0-beta.6+`, all with `checksums.txt`); see [Native Packages](./native.md) |

::: tip Production & Review Practice
All links below are pinned to an explicit release tag (examples below use the published `v2.0.0-beta.1` tag; note that `v2.0.0-beta.1` / `beta.2` shipped `linux/amd64` only with bundled CPA `v8.0.55`, `linux/arm64` support and bundled CPA `v8.1.29` arrive from `v2.0.0-beta.3+` (`v2.0.0-beta.3`–`v2.0.0-beta.7` bundled `v8.1.12`), and macOS and Windows native packages arrive from `v2.0.0-beta.6+`—substitute the actual target release tag when deploying newer releases). Always download and review scripts locally before running `bash ...`; never pipe remote scripts straight into `curl | bash`.
:::

## Option 1: Single-Container Quick Deploy (`docker-compose.v2-embedded.yml`)

Best for fresh deployments that want bundled pinned CPA out of the box (current `v2` / `v2.0.0-beta.3+` ships multi-arch images with bundled `v8.1.29`; the published `v2.0.0-beta.1` example below is `linux/amd64` with bundled `v8.0.55`; set `CPAMP_PUBLIC_ORIGIN` to the URL your browser uses to reach CPAMP, omitting it only for local loopback testing):

```bash
curl -fsSLO https://github.com/cpamp-hq/cpamp/releases/download/v2.0.0-beta.1/docker-compose.v2-embedded.yml

CPAMP_PUBLIC_ORIGIN="https://cpamp.example.com" \
  docker compose -f docker-compose.v2-embedded.yml up -d

# Generate a one-time browser setup link
docker compose -f docker-compose.v2-embedded.yml exec -u 10002:10002 cpamp cpamp initialize
```

> `docker-compose.v2-embedded.yml` pins the `full` image digest directly and ignores `CPAMP_IMAGE`. To run the `slim` image (`seakee/cpamp:2.0.0-beta.1`) against an external CPA v8 (`>= v8.0.55`), use [Docker Deployment](./docker.md) or Option 2 below.

## Option 2: Host Single-Directory Bind Storage Script (`cpamp-docker-storage.sh`)

Best when you want databases, keys, configs, and logs consolidated inside a single local Linux host directory (`ext4`, `xfs`, `btrfs`, or `zfs`). Download the two tag-pinned files, review them, and run:

```bash
# 1. Download the helper script and bind Compose file (review before running)
curl -fsSLO https://raw.githubusercontent.com/cpamp-hq/cpamp/v2.0.0-beta.1/bin/cpamp-docker-storage.sh
curl -fsSLO https://raw.githubusercontent.com/cpamp-hq/cpamp/v2.0.0-beta.1/docker-compose.bind.yml

# 2. Create and validate the host directory and write .env.bind (explicit Beta image required)
bash cpamp-docker-storage.sh prepare \
  --image seakee/cpamp:2.0.0-beta.1-full \
  --pull \
  --data-dir /srv/cpamp/data \
  --create \
  --env-file .env.bind

# 3. Start and initialize
CPAMP_PUBLIC_ORIGIN="https://cpamp.example.com" \
  docker compose -f docker-compose.bind.yml --env-file .env.bind up -d
docker compose -f docker-compose.bind.yml --env-file .env.bind exec -u 10002:10002 cpamp cpamp initialize
```

To migrate an existing v2 Docker named volume into a host directory without modifying the original volume, use the same script's `migrate` subcommand (see [Host Bind Storage](./host-bind-storage.md)).

## Option 3: Controlled 1.x Docker → v2 Upgrade Script (`upgrade-cpamp-v2.sh`)

`bin/upgrade-cpamp-v2.sh` is a single self-contained script (it embeds the canonical `docker-compose.bind.yml` template internally). Before upgrading, verify that your 1.x deployment is on a supported `v1.14.x` release, CPA is already v8 (`>= v8.0.55`), and you have an offline backup of `data.key`, SQLite (`-wal` / `-shm`), and `usage-archives/` per [Backup and Restore](../operations/backup.md). Always download the script from the same release tag as your target image: newer flags such as `--plan-only`, `--status`, `--history-mode deferred`, and `--detach-backfill-source` exist only in releases that include them and are not available in earlier `v2.0.0-beta.1` downloads.

```bash
# 1. Download and review the tag-pinned self-contained upgrade script (replace placeholders with the target release tag and image)
TARGET_TAG='REPLACE_WITH_RELEASE_TAG'
TARGET_IMAGE='REPLACE_WITH_PINNED_V2_IMAGE'
curl -fsSLO "https://raw.githubusercontent.com/cpamp-hq/cpamp/${TARGET_TAG}/bin/upgrade-cpamp-v2.sh"

# 2. Run without --confirm first to inspect the stop/backup plan (omit mkdir and --target-data-dir for named volumes)
mkdir -p /var/lib/cpamp-v2-data
bash upgrade-cpamp-v2.sh \
  --image "$TARGET_IMAGE" \
  --public-origin https://cpamp.example.com \
  --state-dir /var/lib/cpamp-v2-upgrade \
  --target-data-dir /var/lib/cpamp-v2-data
```

Once state is created, you can run `--status` anytime for strictly read-only inspection of progress and storage locations. Open the printed Upgrade UI address (`/.well-known/cpamp-bootstrap/ui`) and sign in with your original 1.x Manager Admin Key to complete reconciliation, CPA import, and activation; afterward, if you used `--target-data-dir` and want Docker Compose to own the container long-term, run `--handoff-compose` as a **separate** command:

```bash
# 3. Strictly read-only status, storage locations, and applicable commands (zero writes, zero container changes)
bash upgrade-cpamp-v2.sh \
  --state-dir /var/lib/cpamp-v2-upgrade \
  --status

# 4. Optional: hand off to Docker Compose after browser activation completes (--target-data-dir only)
bash upgrade-cpamp-v2.sh \
  --state-dir /var/lib/cpamp-v2-upgrade \
  --handoff-compose

# Roll back explicitly to the original 1.x containers anytime (new v2 writes are not copied back)
bash upgrade-cpamp-v2.sh \
  --state-dir /var/lib/cpamp-v2-upgrade \
  --rollback
```

See [Upgrade CPAMP](../operations/update.md) for all flags, guardrails, and recovery details.

## Option 4: Native Packages (Linux / macOS / Windows)

From `v2.0.0-beta.6+`, native releases ship 6 platform archives (all bundling pinned official CPA `v8.1.29` with `checksums.txt`): `linux_amd64` / `linux_arm64` (`.tar.gz`, with `linux_arm64` from `v2.0.0-beta.3+`), `darwin_amd64` / `darwin_arm64` (`.tar.gz`), and `windows_amd64` / `windows_arm64` (`.zip`). Historical `v2.0.0-beta.1` / `beta.2` shipped `linux_amd64` only (bundled CPA `v8.0.55`); `v2.0.0-beta.3`–`v2.0.0-beta.7` bundled `v8.1.12`.

- **Linux (`linux_amd64` / `linux_arm64`)**: uses `cpampctl` + `cpamp.service` (`systemd`); the command example below uses the published `v2.0.0-beta.1` `linux_amd64` archive (on `linux/arm64`, use `cpamp-native-v2_<tag>_linux_arm64.tar.gz` from `v2.0.0-beta.3+`).
- **macOS (`darwin_amd64` / `darwin_arm64`, `v2.0.0-beta.6+`)**: single-user non-root runtime using `./cpampctl` (`start`/`stop`/`restart`/`status`/`logs`) or optional LaunchAgent via `./cpampctl install`; if Gatekeeper blocks extracted binaries, clear quarantine first with `xattr -dr com.apple.quarantine <extracted-dir>`.
- **Windows (`windows_amd64` / `windows_arm64`, `v2.0.0-beta.6+`)**: single-user runtime using PowerShell `.\cpampctl.ps1` (`start`/`stop`/`restart`/`status`/`logs`, with no built-in Windows service registration); if SmartScreen / Mark-of-the-Web blocks the archive or scripts, run `Unblock-File <archive.zip>` (or recursively on the extracted directory) first.

```bash
# 1. Download the Native archive and checksums, then verify SHA-256
curl -fsSLO https://github.com/cpamp-hq/cpamp/releases/download/v2.0.0-beta.1/cpamp-native-v2_v2.0.0-beta.1_linux_amd64.tar.gz
curl -fsSLO https://github.com/cpamp-hq/cpamp/releases/download/v2.0.0-beta.1/checksums.txt
sha256sum -c checksums.txt --ignore-missing

# 2. Extract and install the systemd service via cpampctl
sudo mkdir -p /opt/cpamp
sudo tar -xzf cpamp-native-v2_v2.0.0-beta.1_linux_amd64.tar.gz --strip-components=1 -C /opt/cpamp
sudo /opt/cpamp/cpampctl install --home /opt/cpamp
sudo systemctl start cpamp.service

# 3. Generate a one-time setup link (for remote access, set CPAMP_PUBLIC_ORIGIN in /opt/cpamp/cpamp.env and restart first)
sudo env USAGE_DATA_DIR=/opt/cpamp/data /opt/cpamp/bin/cpamp initialize
```

See [Native Packages](./native.md) for full Linux options as well as complete macOS / Windows non-Linux installation, 1.x migration, and upgrade instructions.

## 1.x (Before Upgrading)

If you are maintaining a **1.x Stable** deployment or updating an older 1.x instance to a supported `v1.14.x` baseline before upgrading to v2, `bin/install-cpamp.sh` continues to apply to 1.x Stable. See the 1.x Stable documentation: [One-Click Installer (1.x Stable)](https://cpamp-docs.seakee.dev/en/deployment/installer.html).
