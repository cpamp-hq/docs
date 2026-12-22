---
title: AI Agent Deployment & Upgrade Playbook (v2 Beta)
description: Operational playbook and hard-stop guardrails for delegating CPAMP v2 Beta fresh deployment or controlled 1.x-to-v2 upgrades to AI agents such as Claude Code, Codex, OpenClaw, or Cursor.
---

# AI Agent Deployment & Upgrade Playbook (v2 Beta)

This page is for operators delegating **CPAMP v2 Beta** fresh deployment or controlled 1.x-to-v2 upgrades to an AI coding or operations agent (such as Claude Code, Codex, OpenClaw, or Cursor). Docker images and Linux `systemd` native packages support `linux/amd64` and `linux/arm64` from `v2.0.0-beta.3+` with bundled CPA `v8.1.29` (historical `v2.0.0-beta.1` / `beta.2` supported `linux/amd64` only with bundled CPA `v8.0.55`, and `v2.0.0-beta.3`–`v2.0.0-beta.7` bundled `v8.1.12`); from `v2.0.0-beta.6+`, native archives also ship for `darwin/amd64`, `darwin/arm64`, `windows/amd64`, and `windows/arm64` (likewise bundling CPA `v8.1.29`). Automated commands in this playbook remain scoped to **Linux (Docker and Linux `systemd` Native)**; on `v2.0.0-beta.6+` macOS or Windows native hosts, the agent should stop running Linux commands and direct the operator to the matching sections in [Native Packages](./native.md). This page defines what the agent may run automatically, which approval gates must stop execution, and which browser steps remain strictly human-only.

Standalone pure-Markdown runbooks built for direct agent fetching (no web chrome, absolute links only): [中文纯 Markdown](https://cpamp-docs.seakee.dev/next/agent-deploy-v2.md) | [English pure Markdown](https://cpamp-docs.seakee.dev/next/agent-deploy-v2.en.md).

::: tip Recommended workflow
Give your agent one of the copy-paste prompts below together with the pure-Markdown runbook URL. Require read-only discovery first and explicit confirmation before any write, download, or stop action—never let an agent guess image tags, skip offline backups, or attempt to automate browser wizard completion.
:::

## Ready-to-Use Prompts for Your Agent

### Scenario 1: Fresh CPAMP v2 Beta Deployment

```text
First read the CPAMP v2 Beta Agent Runbook:
- 中文: https://cpamp-docs.seakee.dev/next/agent-deploy-v2.md
- English: https://cpamp-docs.seakee.dev/next/agent-deploy-v2.en.md

Task: Perform a fresh deployment of CPAMP v2 Beta on this host (target version: <v2-tag, e.g. v2.0.0-beta.3 or published v2.0.0-beta.1>).
Execution rules:
1. Run only Phase 0 read-only discovery first (host OS/architecture, Docker/Compose, port :18317 usage, existing containers, and filesystem type), then report findings and recommend a deployment option (note: v2.0.0-beta.1 / beta.2 support linux/amd64 only; linux/arm64 requires v2.0.0-beta.3+; macOS / Windows native packages ship from v2.0.0-beta.6+ only and do not use the automated Linux Docker / systemd commands in this playbook).
2. Do not download, modify, or start any service until I explicitly confirm the deployment option (Embedded named volume / Host bind / Native) and CPAMP_PUBLIC_ORIGIN.
3. Never run the 1.x install-cpamp.sh script, never use :latest or v-prefixed OCI image tags, and never pass CPAMP_IMAGE to docker-compose.v2-embedded.yml.
4. After starting the service, run cpamp initialize and hand me the full /.well-known/cpamp-bootstrap/ui URL including #handoff= so I can finish setup in the browser; then assist with read-only verification.
```

### Scenario 2: Controlled 1.x Docker to v2 Beta Upgrade

```text
First read the CPAMP v2 Beta Agent Runbook:
- 中文: https://cpamp-docs.seakee.dev/next/agent-deploy-v2.md
- English: https://cpamp-docs.seakee.dev/next/agent-deploy-v2.en.md

Task: Perform a controlled upgrade of this host's 1.x Docker deployment to CPAMP v2 Beta (target version: <v2-tag>).
Execution rules:
1. Run only Phase 0 read-only discovery first to verify whether 1.x is on a supported v1.14.x release (v1.14.10 recommended), whether CPA is v8 (>= v8.0.55), and how data volumes and networks are configured.
2. Do not stop the 1.x service until I explicitly confirm an offline full backup (data.key, usage.sqlite plus -wal/-shm, and usage-archives/) is complete and verify CPAMP_PUBLIC_ORIGIN.
3. Never pass --confirm on the first run of upgrade-cpamp-v2.sh; show me the complete dry-run upgrade plan first and wait for approval.
4. Once the script finishes preparing, hand me the printed /.well-known/cpamp-bootstrap/ui link so I can sign in with the original 1.x Manager Admin Key in the browser to complete reconciliation, prefix confirmation, and activation; never run --handoff-compose or --rollback without my approval.
```

## Non-Negotiable Agent Guardrails (Hard Stop Rules)

::: warning An agent is a supervised operator, never an autonomous approver
Every step involving service downtime, data migration, browser credential handoff, history-gap acknowledgement, Compose handoff, or rollback requires explicit human approval. On any architecture mismatch, preflight failure, or unexpected state, the agent must stop immediately and report the evidence rather than bypassing checks.
:::

| Guardrail | Forbidden Action | Required Behavior |
| --- | --- | --- |
| Read-only discovery first | Downloading files, editing configs, or stopping/starting containers before discovery and approval | Run Phase 0 read-only commands first, report architecture, ports, storage, and upgrade preconditions, then wait for explicit confirmation |
| Platform & version gate | Running this playbook's Linux Docker / `systemd` commands on macOS / Windows hosts; attempting `v2.0.0-beta.1`–`beta.5` native on macOS / Windows; or running `linux/amd64`-only `v2.0.0-beta.1` / `beta.2` on `arm64`/`aarch64` Linux | Automated workflows in this playbook target **Linux** (`x86_64` = `linux/amd64`; `aarch64`/`arm64` = `linux/arm64`, requiring `v2.0.0-beta.3+`). On macOS (`darwin/amd64`, `darwin/arm64`) or Windows (`windows/amd64`, `windows/arm64`): stop if targeting `v2.0.0-beta.1`–`beta.5` (no native packages exist); for `v2.0.0-beta.6+` native packages, stop Linux playbook automation and follow the macOS / Windows sections in [Native Packages](./native.md) |
| Mandatory offline backup before stopping 1.x | Stopping or upgrading a 1.x instance before backup confirmation | Require human confirmation that `data.key`, the entire data directory (`usage.sqlite`, `-wal`, `-shm`), and `usage-archives/` are backed up offline |
| Never pass `--confirm` on first run | Passing `--confirm` to `upgrade-cpamp-v2.sh` or `cpampctl migrate-from-v1` before human plan review | Omit `--confirm` on the first run so the script prints the full stop and migration plan for human review |
| Never run 1.x `install-cpamp.sh` for v2 | Executing `bin/install-cpamp.sh` to install or upgrade v2 Beta | `bin/install-cpamp.sh` targets 1.x Stable only; always use a controlled v2 workflow (the Linux workflows below or the non-Linux native guide) |
| OCI image tag discipline | Using `:latest`, mutable aliases, or leading-`v` tags (such as `:v2.0.0-beta.1`) | OCI image tags have no leading `v`: use `seakee/cpamp:2.0.0-beta.1-full` or `seakee/cpamp:2.0.0-beta.1` (Beta does not publish `:latest`) |
| Embedded Compose ignores `CPAMP_IMAGE` | Passing `CPAMP_IMAGE` to `docker-compose.v2-embedded.yml` expecting `slim` | `docker-compose.v2-embedded.yml` pins the `full` image directly; for `slim`, use `docker run`, edit `image:` in `docker-compose.yml`, or use Option B |
| Human-only browser handoff | Automating the browser wizard, acknowledging history gaps on the user's behalf, or fabricating completion | Pause after `cpamp initialize` or upgrade Step 1 and hand the `/.well-known/cpamp-bootstrap/ui` URL to the human operator |
| Never edit SQLite, permissions, or diverged credentials directly | Editing `usage.sqlite`, deleting lock files, stripping `01771` (`0:10002`) on `/data`, running `chown` on 1.x data, blindly overwriting diverged credentials on `upgrade_cpa_import_verify_failed`, or mounting a 1.x volume at `/data` | Let official scripts and v2 processes handle writes and target ownership (`root` mutating upgrade CLI subcommands restore `10002:10002` on exit); distinguish genuine contention (`upgrade_store_locked`) from `upgrade_store_permission_denied` / `upgrade_store_lock_invalid` / `upgrade_store_lock_failed`; recover failed Beta.1/Beta.2 upgrades via explicit rollback, and keep source data untouched on mis-mounted 1.x volumes |
| Never pass `--confirm-v2-removed` blindly | Retrying a failed rollback with `--confirm-v2-removed` without inspection | Use `--confirm-v2-removed` only after verifying a post-handoff Compose container was manually removed and no other container holds the directory |
| Never print or log secrets | Echoing `data.key`, Admin Key, CPA Management Key, Client Key, or persisting `#handoff=` fragments in logs or screenshots | Keep credentials redacted; deliver the short-lived claim URL directly to the operator, and use secret-free `cpamp access show` for lookups |

## Phase 0: Read-Only Environment Discovery

Before downloading files or mutating state, the agent must run only read-only checks and report the results to the operator:

```bash
# 1. Verify OS and architecture (Linux playbook automation supports linux/amd64 [x86_64] and linux/arm64 [aarch64/arm64] on v2.0.0-beta.3+; macOS / Windows native packages ship from v2.0.0-beta.6+ only and do not use the Linux commands below)
uname -s -m

# 2. Check Docker and Docker Compose availability
docker --version
docker compose version

# 3. Inspect existing containers, images, and port 18317 listeners
docker ps -a --format 'table {{.Names}}\t{{.Image}}\t{{.Status}}\t{{.Ports}}'
ss -ltnp | grep ':18317' || true

# 4. If planning Option B (Host Bind) or Option C (--target-data-dir), check filesystem type
# Must be local Linux POSIX (ext4, xfs, btrfs, zfs) — never NFS/SMB/NTFS/9P/VirtioFS
df -T /srv 2>/dev/null || df -T /var/lib
```

After presenting the discovery report, the agent must confirm the following items with the operator before executing any write step:

- **Workflow and image variant**: Fresh deployment or 1.x upgrade (Options A–D for Linux Docker / Linux Native; `v2.0.0-beta.6+` only for macOS / Windows Native), plus image variant (`full` recommended for Docker; `slim` only when using an external CPA or preparing CPA in the wizard).
- **Public origin (`CPAMP_PUBLIC_ORIGIN`)**: Production or remote access must use a real HTTPS origin behind a configured TLS reverse proxy; plain HTTP is restricted to trusted local or isolated test networks. If the operator confirms CPAMP sits behind Cloudflare Access or another same-origin authenticating proxy, confirm setting `CPAMP_EDGE_AUTH_SAME_ORIGIN_COOKIES=true` (default `false`) and remind the operator to reload the browser page after restart (see [Authenticating reverse proxies and same-origin cookies](./reverse-proxy.md#edge-auth-same-origin-cookies)).
- **Additional 1.x upgrade preconditions** (Option C or 1.x Native Option D): Confirm the 1.x source is on a supported `v1.14.x` release (`v1.14.10` recommended), managed CPA is `v8` (`>= v8.0.55`), and the human operator has completed an offline backup (`data.key`, `usage.sqlite` plus `-wal`/`-shm`, and `usage-archives/`).

## Execution Workflows

All v2 Beta OCI image tags have **no leading `v`** and Beta does **not** publish `:latest`. Current `v2` (`v2.0.0-beta.3+`) publishes dual-arch OCI Image Index images for **`linux/amd64` and `linux/arm64`**: primary images are `seakee/cpamp:<semver>-full` (bundled official CPA `v8.1.29`) and `seakee/cpamp:<semver>` (`slim`, for external CPA `>= v8.0.55` or wizard-fetched CPA `v8.1.29`), mirrored at `ghcr.io/cpamp-hq/cpamp:<semver>-full` / `<semver>`. Historical published `v2.0.0-beta.1` / `beta.2` releases are `linux/amd64`-only with bundled CPA `v8.0.55` (such as `seakee/cpamp:2.0.0-beta.1-full` and `seakee/cpamp:2.0.0-beta.1`, with transitional aliases at `seakee/cpa-manager-plus:2.0.0-beta.1-full` / `2.0.0-beta.1`), and `v2.0.0-beta.3`–`v2.0.0-beta.7` bundled CPA `v8.1.12`. Native packages expand in `v2.0.0-beta.6+` to 6 platforms (`linux`, `darwin`, `windows` × `amd64`/`arm64`, all bundling CPA `v8.1.29`).

| Option | Best For | Image or Package | Storage |
| --- | --- | --- | --- |
| Option A: Embedded single container | Fresh Docker deployment (Linux, default) | `seakee/cpamp:<semver>-full` (e.g. `2.0.0-beta.1-full` with CPA `v8.0.55`; `v2.0.0-beta.3+` dual-arch with CPA `v8.1.29`; `v2.0.0-beta.3`–`v2.0.0-beta.7` with `v8.1.12`) | Docker named volume |
| Option B: Host bind storage | Fresh Docker deployment needing direct host directory management/backup | `seakee/cpamp:<semver>-full` or `seakee/cpamp:<semver>` | Single local Linux POSIX host directory |
| Option C: 1.x Docker upgrade | Controlled migration from a supported `v1.14.x` Docker instance to v2 | `seakee/cpamp:<semver>-full` or `seakee/cpamp:<semver>` | Fresh named volumes or `--target-data-dir` |
| Option D: Linux Native package | `linux/amd64` or `linux/arm64` hosts without Docker (fresh install or 1.x Native migration, `systemd`-managed; `arm64` requires `v2.0.0-beta.3+`) | `cpamp-native-v2_<tag>_linux_amd64.tar.gz` / `cpamp-native-v2_<tag>_linux_arm64.tar.gz` | `/opt/cpamp/data` host directory |
| Non-Linux Native (`v2.0.0-beta.6+`) | macOS (`darwin/amd64`, `darwin/arm64`) or Windows (`windows/amd64`, `windows/arm64`) native hosts; **unavailable on `v2.0.0-beta.1`–`beta.5`** | `cpamp-native-v2_<tag>_darwin_<arch>.tar.gz` (`./cpampctl`) or `..._windows_<arch>.zip` (`.\cpampctl.ps1`) | `data/` under extracted directory (stop Linux automation; follow [Native Packages](./native.md)) |

### Option A: Fresh Embedded Single Container (`full` Recommended)

Download the `docker-compose.v2-embedded.yml` release asset, start the container with the confirmed `CPAMP_PUBLIC_ORIGIN`, and run the one-shot initialization command (commands below use the published `v2.0.0-beta.1` release on `linux/amd64` with CPA `v8.0.55`; for `v2.0.0-beta.3+` dual-arch and CPA `v8.1.29`, substitute the target release tag):

```bash
curl -fsSLO https://github.com/cpamp-hq/cpamp/releases/download/v2.0.0-beta.1/docker-compose.v2-embedded.yml
CPAMP_PUBLIC_ORIGIN="https://cpamp.example.com" \
  docker compose -f docker-compose.v2-embedded.yml up -d
docker compose -f docker-compose.v2-embedded.yml exec -u 10002:10002 cpamp cpamp initialize
```

- **Note on `slim`**: `docker-compose.v2-embedded.yml` pins the `full` image directly and does **not** interpolate `CPAMP_IMAGE`. If `slim` (`seakee/cpamp:2.0.0-beta.1`) is required, use `docker run` with that image, edit `image:` in `docker-compose.yml`, or use Option B (`docker-compose.bind.yml`).
- **Human handoff**: Once `cpamp initialize` prints `/.well-known/cpamp-bootstrap/ui#handoff=...`, pause immediately and hand the full URL (with `CPAMP_PUBLIC_ORIGIN` prepended) to the human operator to finish Admin Key, prefix, and CPA mode setup in the browser.

### Option B: Fresh Host Single-Directory Bind Storage

Use this option only when the target directory resides on a local Linux POSIX filesystem (`ext4`, `xfs`, `btrfs`, `zfs`). Download and review both files first, then run `prepare` to preflight the filesystem and generate `.env.bind`:

```bash
curl -fsSLO https://raw.githubusercontent.com/cpamp-hq/cpamp/v2.0.0-beta.1/bin/cpamp-docker-storage.sh
curl -fsSLO https://raw.githubusercontent.com/cpamp-hq/cpamp/v2.0.0-beta.1/docker-compose.bind.yml
# Review both files before running
bash cpamp-docker-storage.sh prepare \
  --image seakee/cpamp:2.0.0-beta.1-full \
  --pull \
  --data-dir /srv/cpamp/data \
  --create \
  --env-file .env.bind
CPAMP_PUBLIC_ORIGIN="https://cpamp.example.com" \
  docker compose -f docker-compose.bind.yml --env-file .env.bind up -d
docker compose -f docker-compose.bind.yml --env-file .env.bind exec -u 10002:10002 cpamp cpamp initialize
```

- For `slim`, replace `--image` with `seakee/cpamp:2.0.0-beta.1`.
- If preflight fails, stop and fix the filesystem rather than starting the service. Pass `-f docker-compose.bind.yml --env-file .env.bind` on every subsequent Compose command, and preserve both `.cpamp-storage-id` inside the data directory and `.env.bind`.

### Option C: Controlled 1.x Docker to v2 Upgrade

Verify all three hard preconditions before proceeding: the 1.x source is on a supported `v1.14.x` release (`v1.14.10` recommended); CPA is `v8` (`>= v8.0.55`); and before running `upgrade-cpamp-v2.sh`, 1.x was stopped first and a complete offline backup of `data.key`, the entire data directory (`usage.sqlite`, `-wal`, `-shm`), and `usage-archives/` was taken. `bin/upgrade-cpamp-v2.sh` is self-contained and embeds `docker-compose.bind.yml` internally.

Download and review the upgrade script first:

```bash
curl -fsSLO https://raw.githubusercontent.com/cpamp-hq/cpamp/v2.0.0-beta.1/bin/upgrade-cpamp-v2.sh
# Review upgrade-cpamp-v2.sh before executing
```

**Step 1: Generate and review the upgrade plan (never pass `--confirm` on first run)**. On a non-TTY shell, the first run without `--confirm` prints the read-only upgrade plan and exits requesting confirmation; only after the operator explicitly approves the plan, type `UPGRADE` in an interactive TTY or re-run the exact same command with `--confirm` to proceed and obtain the Upgrade UI link. Omit the `mkdir` line and `--target-data-dir` if you want Docker named volumes instead of a host bind directory:

```bash
mkdir -p /var/lib/cpamp-v2-data
bash upgrade-cpamp-v2.sh \
  --image seakee/cpamp:2.0.0-beta.1-full \
  --public-origin https://cpamp.example.com \
  --state-dir /var/lib/cpamp-v2-upgrade \
  --target-data-dir /var/lib/cpamp-v2-data
```

::: warning Mandatory pause for browser upgrade handoff
After Step 1 finishes, hand the printed `/.well-known/cpamp-bootstrap/ui` URL to the human operator. The operator signs in with the **original 1.x Manager Admin Key** (not the CPA Management Key), reviews and confirms history gaps, chooses the CPA mode and access prefixes, runs verification, and clicks Activate. While the upgrade is unfinished, `/health` returning `503` is expected.
:::

**Step 2 (optional, only after browser activation completes for `--target-data-dir`)**: Run Compose handoff separately without Step 1 flags once the operator confirms activation succeeded (on a non-TTY shell, preview the handoff plan without `--confirm` first, then re-run with `--confirm` only after explicit human approval):

```bash
bash upgrade-cpamp-v2.sh \
  --state-dir /var/lib/cpamp-v2-upgrade \
  --handoff-compose
```

**Explicit rollback (run only when the operator explicitly chooses to return to 1.x; on a non-TTY shell, preview without `--confirm` first, then re-run with `--confirm` only after explicit human approval)**:

```bash
bash upgrade-cpamp-v2.sh \
  --state-dir /var/lib/cpamp-v2-upgrade \
  --rollback
```

Add `--confirm-v2-removed` only if a post-handoff Compose container was already manually removed after inspection and no other container holds the directory. Rollback preserves v2 data and backup artifacts for diagnostics and does not copy post-upgrade v2 writes back to 1.x.

### Option D: Linux Native Package (linux/amd64 & linux/arm64)

Current `v2` (`v2.0.0-beta.3+`) provides both `linux_amd64` and `linux_arm64` native archives (with bundled CPA `v8.1.29`), whereas historical `v2.0.0-beta.1` / `beta.2` shipped `linux_amd64` only (with bundled CPA `v8.0.55`). The example below uses the published `v2.0.0-beta.1` `linux_amd64` release; on `aarch64`/`arm64` hosts deploying `v2.0.0-beta.3+`, substitute the target `<tag>` and `linux_arm64`. Always verify SHA-256 against `checksums.txt` before extracting and installing:

```bash
curl -fsSLO https://github.com/cpamp-hq/cpamp/releases/download/v2.0.0-beta.1/cpamp-native-v2_v2.0.0-beta.1_linux_amd64.tar.gz
curl -fsSLO https://github.com/cpamp-hq/cpamp/releases/download/v2.0.0-beta.1/checksums.txt
sha256sum -c checksums.txt --ignore-missing
sudo mkdir -p /opt/cpamp
sudo tar -xzf cpamp-native-v2_v2.0.0-beta.1_linux_amd64.tar.gz --strip-components=1 -C /opt/cpamp
sudo /opt/cpamp/cpampctl install --home /opt/cpamp
sudo systemctl start cpamp.service
sudo env USAGE_DATA_DIR=/opt/cpamp/data /opt/cpamp/bin/cpamp initialize
```

If remote or reverse-proxy access is required, set `CPAMP_PUBLIC_ORIGIN` in `/opt/cpamp/cpamp.env` (`root:root`, `0600`) and run `sudo systemctl restart cpamp.service` before running `initialize`. Behind a local reverse proxy, add `--http-addr 127.0.0.1:18317` to `cpampctl install` (default `0.0.0.0:18317`; persists `HTTP_ADDR` to both the systemd unit and `<home>/cpamp.env`). Then pause and hand the full `/.well-known/cpamp-bootstrap/ui#handoff=...` claim URL to the operator.

To **migrate an existing 1.x Native (`v1.14.x`) installation to v2 Native**, after downloading, verifying, and extracting the archive, do **not** run `cpampctl install` or `cpamp initialize`. Verify that 1.x data, optional `--from-cpa-dir`, target `--home`, target `USAGE_DATA_DIR`, and `CPAMP_RUN_DIR` are all outside `/home`, `/root`, and `/run/user` (`cpamp.service` enforces `ProtectHome=true`, so `migrate-from-v1` fails closed before stopping 1.x if any match). Run the read-only dry-run first, execute `--confirm` only after human plan and backup approval, then hand off `https://<public-origin>/.well-known/cpamp-bootstrap/ui` for browser activation (which sends `SIGUSR1` for same-PID `unix.Exec` into normal `cpamp.service`; always manage with `systemctl`, never `cpampctl start/stop/restart`):

```bash
# 1. Read-only dry-run (never pass --confirm first; add --from-* flags for custom 1.x or CPA paths)
sudo /opt/cpamp/cpampctl migrate-from-v1 --public-origin https://cpamp.example.com

# 2. Execute after plan review and offline backup (run sudo systemctl restart cpamp.service if editing cpamp.env later)
sudo /opt/cpamp/cpampctl migrate-from-v1 --public-origin https://cpamp.example.com --confirm

# 3. Pre-activation rollback only with explicit authorization (restores 1.x service without modifying 1.x data)
sudo /opt/cpamp/cpampctl migrate-from-v1 --rollback
```

Migration option notes: if the managed 1.x CPA `config.yaml` lacks `config-version: 8`, pass `--from-cpa-version <8.x>` (alias `--cpa-version`); for a separate 1.x CPA systemd unit pass `--from-cpa-service <unit>` (stopped and disabled during migration and restored on failure or rollback; otherwise a live 1.x CPA process causes refusal before staging); behind a local reverse proxy pass `--http-addr 127.0.0.1:18317` (persisted to both the systemd unit and `<home>/cpamp.env` `HTTP_ADDR`). The completion summary prints the listen address, an Nginx reference snippet when `--public-origin` is set, the `cpampctl access show` command, and the console `Accept: text/html` verification note.

**macOS / Windows Native packages (`v2.0.0-beta.6+` only; do NOT run the Linux commands above)**:

- **macOS (`darwin/amd64`, `darwin/arm64`)**: download `cpamp-native-v2_<tag>_darwin_<arch>.tar.gz` and verify SHA-256; initial unsigned binaries have no Apple notarization yet, so clear Gatekeeper quarantine first if blocked (`xattr -dr com.apple.quarantine <extracted-dir>`); runs single-user non-root via `./cpampctl start|stop|restart|status|logs` or optional LaunchAgent via `./cpampctl install` (`~/Library/LaunchAgents/io.cpamp.native.plist`).
- **Windows (`windows/amd64`, `windows/arm64`)**: download `cpamp-native-v2_<tag>_windows_<arch>.zip` and verify SHA-256; initial unsigned binaries have no Authenticode signature yet, so clear SmartScreen / Mark-of-the-Web first if blocked (`Unblock-File <archive.zip>` or recursively on the extracted directory); runs single-user via `.\cpampctl.ps1 start|stop|restart|status|logs` (no built-in Windows service registration; `windows/arm64` is cross-compiled and verified via PE header + SHA-256 checks without native ARM64 hardware verification yet).
- **Shared non-Linux limits**: `migrate-from-v1` on macOS and Windows currently migrates 1.x Manager data only (`--from-cpa-dir`, CPA version/service options `--from-cpa-version`/`--cpa-version` and `--from-cpa-service`, and `--external-cpa-url` are rejected), and online slot self-update / online CPA updates are disabled (upgrade by stopping CPAMP, backing up `data/`, and replacing binaries/scripts from the new archive). Direct the operator to [Native Packages](./native.md).

## Human Handoff Checkpoints & Post-Setup Verification

| Stage | Agent Responsibility | Human Operator Responsibility |
| --- | --- | --- |
| Phase 0 discovery & plan proposal | Run read-only checks covering architecture, ports, filesystem, and 1.x state; propose an option | Approve the deployment option and `CPAMP_PUBLIC_ORIGIN`, and confirm offline 1.x backup before any upgrade |
| Download, checksums & dry-run review | Download assets, verify `checksums.txt`, and display the dry-run upgrade plan without `--confirm` | Review scripts and stop plan, then authorize execution |
| Fresh `initialize` handoff | Start the container/service, run `cpamp initialize`, and pass the full claim URL privately | Open the URL in a browser, set Admin Key, commit prefixes, select CPA mode, and save the one-time Client Key |
| 1.x upgrade browser wizard | Complete upgrade Step 1 and deliver the `/.well-known/cpamp-bootstrap/ui` URL | Sign in with the original 1.x Manager Admin Key, confirm history gaps, choose CPA mode/prefixes, verify, and click Activate |
| Compose handoff or rollback | Run `--handoff-compose`, `--rollback`, or `migrate-from-v1 --rollback` only after explicit authorization | Confirm browser activation succeeded (or authorize rollback) and review retained state |
| Post-setup read-only verification | Run `cpampctl access show` (Docker: `cpamp access show`) and status checks without printing secrets | Verify console login at the control prefix and test a model request with the Client Key |

### Recovering or Inspecting Committed Prefixes

After browser setup or upgrade activation completes, run this read-only command to inspect active control and inference addresses (prints no secrets and changes no state):

```bash
# Option A (Embedded Compose):
docker compose -f docker-compose.v2-embedded.yml exec -u 10002:10002 cpamp cpamp access show

# Option B (Host Bind Compose):
docker compose -f docker-compose.bind.yml --env-file .env.bind exec -u 10002:10002 cpamp cpamp access show

# Option D (Linux Native Package):
sudo /opt/cpamp/cpampctl access show
```

`cpampctl access show` reads the instance unit and `<home>/cpamp.env` and supplies `CPAMP_INGRESS_CONTROL_URL` automatically (default `http://127.0.0.1:18320`); on macOS / Windows run `bin/cpamp access show` as the current user inside the extracted dir. `cpamp access show` supports `--ingress-control-url URL` or `CPAMP_INGRESS_CONTROL_ADDR`, and probes the Docker (`127.0.0.1:9082`) and Native (`127.0.0.1:18320`) loopback control listeners by default.

### Acceptance Criteria

- **Legacy path behavior**: `/management.html` returning **`404`** is expected on v2 Full Mode (v2 serves the console only at the committed control prefix).
- **Health endpoint during upgrade**: Before browser activation finishes on a 1.x → v2 upgrade, `/health` returning **`503`** is expected; it turns `200` after activation.
- **Console entry verification**: the console returns HTML only when `Accept: text/html` is sent (`curl -sI -H 'Accept: text/html' <origin><control-prefix>` returns **`200`**; a probe without it returns `404` by design).
- **Model endpoint verification**: For Managed mode, requesting `<origin><inference-prefix>/v1/models` with a valid Client Key must return **`200`**, and an invalid key must return **`401`**. For External mode, verify `<cpa-host>/v1/models` directly.

```bash
# Console entry: include Accept: text/html (a probe without it returns 404 by design)
curl -sI -H 'Accept: text/html' "<origin><control-prefix>"

# Managed mode: valid Client Key -> 200; invalid key -> 401
curl -sS -o /dev/null -w '%{http_code}\n' \
  -H "Authorization: Bearer <client-key>" \
  "<origin><inference-prefix>/v1/models"
curl -sS -o /dev/null -w '%{http_code}\n' \
  -H "Authorization: Bearer invalid-key" \
  "<origin><inference-prefix>/v1/models"

# External mode: test external CPA directly
curl -sS -o /dev/null -w '%{http_code}\n' \
  -H "Authorization: Bearer <client-key>" \
  "<cpa-host>/v1/models"
```

### Related Documentation

- [Script Deployment and Upgrade](./installer.md)
- [v2 Docker Installation](./docker.md)
- [Host Bind Storage for Docker](./host-bind-storage.md)
- [Native Packages](./native.md)
- [Upgrade and Rollback](../operations/update.md)
- [Backup and Restore](../operations/backup.md)
