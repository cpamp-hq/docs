# Native packages (v2 Beta: linux/amd64 and linux/arm64)

## v2 Beta: Linux dual-arch (linux/amd64 and linux/arm64)

v2 Beta native release assets are published for **`cpamp-native-v2_<ver>_linux_amd64.tar.gz`** (`x86_64`) and **`cpamp-native-v2_<ver>_linux_arm64.tar.gz`** (`aarch64` / `arm64`). Download the archive matching your host architecture manually from the matching GitHub Prerelease and verify it against that release's `checksums.txt`. Note that historical `v2.0.0-beta.1` and `v2.0.0-beta.2` prereleases shipped `linux_amd64` only (with bundled CPA `v8.0.55`); `linux_arm64` native packages and bundled CPA `v8.1.12` arrive with current `v2` / `v2.0.0-beta.3+` releases. Do not derive a v2 download URL from the 1.x `cpa-manager-plus_<ver>_<os>_<arch>` names. v2 Beta still ships **no** `darwin_amd64`, `darwin_arm64`, `windows_amd64`, or `windows_arm64` native packages. Those platforms can stay on 1.x Stable or run [Embedded Beta](./docker.md) on a `linux/amd64` or `linux/arm64` Docker host. External is a CPA operating mode, not a native package for unsupported platforms.

### Package contents and process boundary

Unlike the 1.x single-binary package below, v2 includes:

- `bin/cpamp`, `bin/cpamp-ingress`, `bin/cpamp-runtime-supervisor`, and `bin/cli-proxy-api` (pinned official CPA `v8.1.12` on current `v2`; `v8.0.55` on historical `v2.0.0-beta.1` / `beta.2`).
- `cpamp-native-launcher` (at the root and in `bin/`), `cpampctl`, and `cpamp.service`.
- `share/cpamp/runtime/cpa-artifact.json`, `share/cpamp/runtime/config.seed.yaml`, root `LICENSE`, and `share/licenses/cli-proxy-api/LICENSE`.
- `data/`, `run/`, and `logs/`; Manager defaults to `data/usage.sqlite` and `data/data.key`, Runtime to `data/runtime/`. Backups must also include SQLite WAL/SHM, `usage-archives/` when present, and Runtime state; see [Backup and Restore](../operations/backup.md).

The launcher manages Runtime Supervisor, Manager, and Ingress, with CPA managed by Runtime. Starting only the Manager binary does not start this stack. The launcher runs as root and only the CPA child drops to a dedicated identity; `cpampctl install` creates `cpamp-cpa` and the isolated directory layout. Do not use the 1.x single-process systemd example below for v2.

### Install and claim

Extract into a fixed directory (the example uses `/opt/cpamp`, directly containing `bin/` and the control script, not another nested archive directory). From that directory:

```bash
sudo ./cpampctl install --home /opt/cpamp
sudo env USAGE_DATA_DIR=/opt/cpamp/data \
  ./bin/cpamp initialize
```

Keep the short-lived `/.well-known/cpamp-bootstrap/ui#handoff=...` output private (neither Admin Key, Client Key, nor CPA Management Key plaintext is printed to logs or placed in URLs); it is neither a log entry nor an Admin Key. The generated systemd unit reads **`<home>/cpamp.env`**, `/opt/cpamp/cpamp.env` in this example. Create/edit it without discarding existing settings, and restrict it to root ownership and mode `0600`:

```bash
sudo touch /opt/cpamp/cpamp.env
sudo chown root:root /opt/cpamp/cpamp.env
sudo chmod 0600 /opt/cpamp/cpamp.env
sudoedit /opt/cpamp/cpamp.env
```

Set the real public origin in that file, for example a domain with a configured TLS reverse proxy:

```dotenv
CPAMP_PUBLIC_ORIGIN=https://cpamp.example.com
```

Prefer HTTPS, with a correctly configured proxy/certificate and the example replaced by your reachable domain. Plain HTTP is only for trusted local/isolated test networks, not for sending Handoff, Admin Key, or Client Key across untrusted networks. If the domain sits behind Cloudflare Access or another same-origin authenticating proxy, also set `CPAMP_EDGE_AUTH_SAME_ORIGIN_COOKIES=true` in `/opt/cpamp/cpamp.env` (or `"edgeAuthSameOriginCookies": true` in `config.json`; default `false`), restart the service, and reload the browser page (see [Authenticating reverse proxies and same-origin cookies](./reverse-proxy.md#edge-auth-same-origin-cookies)). Restart the service to apply environment-file changes (`restart` also starts it initially):

```bash
sudo systemctl restart cpamp.service
sudo systemctl status cpamp.service
```

Append the entire Handoff path to the public origin in a browser, set an Admin Key, and configure the access prefixes—new installations pre-fill separate 16-character CSPRNG prefixes instead of a fixed `/console` default, allow independent custom paths or independent re-randomization, and require an explicit confirmation to share one prefix (External sets only the control prefix and clients call the External CPA's actual URL directly). Then select New Managed / Adopt / External and complete qualification (v2 supports CPA v8 only—current `v2` bundles pinned `v8.1.12`, with `v8.0.55` on historical `v2.0.0-beta.1` / `beta.2`, rejecting `< 8` and `9+` without promising future major versions; public Fresh Adopt admits only network-existing CPA v8 `network_existing` and refuses `legacy_managed`; External requires CPA v8 at `v8.0.55` or newer within v8 plus actual qualification). For New Managed, save the one-time Client Key shown on completion and verify a model request through `<origin><inference-prefix>/v1` (OpenAI) or `<origin><inference-prefix>` (Claude/Gemini native); keep Admin Key and Client Key strictly separate. After installation, later logins open the committed control prefix (for example `https://cpamp.example.com/<your-control-prefix>`, with frontend API `<control-prefix>/api/v2/*`; existing v2 installations that committed `/console` keep it, and old Managed instances without an inference prefix complete it once after signing in without falling back to `/` or unprefixed `/v1`). Ordinary patches preserve committed prefixes with no generic editor or env-var second authority. v2 does not serve `/management.html`, which returns 404. If behind a reverse proxy, forward complete prefixed paths without double-stripping and support SSE and WebSocket ([Reverse Proxy](./reverse-proxy.md)). Stop the entire service before reissuing `initialize`, resetting Admin, backing up, or migrating; do not run systemd and `cpampctl start` concurrently. Existing 1.x Native users must follow [`cpampctl migrate-from-v1`](#migrate-from-v1) below and the [v1.14.10 offline migration and rollback procedure](../operations/update.md) (Managed upgrade sources must also already run CPA v8 before stopping, and upgrade verification configures access prefixes and opens at the committed control prefix rather than `/management.html`); never start v2 directly against the old data directory.

Check Native licensing using the actual package's `LICENSE` and `share/licenses/cli-proxy-api/LICENSE`. Container third-party inventory and Provenance paths do not apply to Native; see [Releases and Licensing](../reference/releases.md).

### Migrating from 1.x Native to v2 (`cpampctl migrate-from-v1`) {#migrate-from-v1}

To migrate an existing Linux (`amd64` or `arm64`) 1.x Native installation (`v1.14.x`, such as `/opt/cpa-manager-plus` with `cpa-manager-plus.service`) to the matching-architecture v2 Native package (`linux_arm64` requires `v2.0.0-beta.3+` or newer), use the built-in `cpampctl migrate-from-v1` guided workflow (for full source prerequisites, reconciliation behavior, and error codes, see the [Upgrade and Rollback Guide](../operations/update.md#linux-native-1x-v2-guided-migration)).

**Prerequisites (fail-closed checks before stopping 1.x)**

- **Root required**: `--confirm` and `--rollback` must run as root via `sudo`; running the dry-run with `sudo` is also recommended so all 1.x unit, environment, data, and CPA paths can be inspected read-only.
- **`ProtectHome=true` path rule**: because `cpamp.service` sets `ProtectHome=true` (masking `/home`, `/root`, and `/run/user`), source data (`--from-data-dir` or auto-detected), optional 1.x CPA (`--from-cpa-dir` or `<from-home>/cpa`), target `--home`, target `USAGE_DATA_DIR`, and `CPAMP_RUN_DIR` must **not** reside under `/home`, `/root`, or `/run/user`; `migrate-from-v1` fails closed before stopping 1.x if any of those paths do.
- **Empty non-overlapping target & no symlinks**: target `USAGE_DATA_DIR` (defaults to `<home>/data`) must be empty and non-overlapping with 1.x directories or `--state-dir`; when `--scratch-dir <dir>` is supplied, it is also validated before stopping 1.x to reject symlinks, non-directory files, and overlaps with 1.x, target, backup/run, `--state-dir`, or `--from-cpa-dir` paths. Symlinks on source, target, or CPA paths and their ancestors are refused fail-closed.
- **CPA v8 prerequisite**: if the 1.x deployment includes a managed CPA, it must already be upgraded to **CPA v8** (`>= v8.0.55`, `v8.1.12` recommended) inside 1.x before stopping and importing; pass `--from-cpa-dir <v1-cpa-dir>` if 1.x CPA lives outside `<from-home>/cpa`.

**Step 1: extract, run read-only dry-run, and execute `--confirm`**

Verify `checksums.txt`, then extract the matching-architecture `cpamp-native-v2_<ver>_linux_amd64.tar.gz` or `cpamp-native-v2_<ver>_linux_arm64.tar.gz` (`linux_arm64` arrives from `v2.0.0-beta.3+`) into `/opt/cpamp` (or extract to a temporary staging directory outside `/opt/cpamp` and invoke `sudo ./cpampctl migrate-from-v1 --home /opt/cpamp ...`, which automatically installs the v2 release files into `--home` after reconciliation succeeds). Always preview the read-only plan without `--confirm` first, confirm your offline 1.x backup, and then re-run with `--confirm`:

```bash
# 1. Read-only dry-run (default /opt/cpa-manager-plus layout; add --from-* / --home / --public-origin as needed)
sudo /opt/cpamp/cpampctl migrate-from-v1 \
  --public-origin https://cpamp.example.com

# Example with explicit 1.x paths (pass --from-cpa-dir if managed CPA lives outside <from-home>/cpa)
sudo /opt/cpamp/cpampctl migrate-from-v1 \
  --from-home <v1-home> \
  --from-service <v1-unit> \
  --from-data-dir <v1-data-dir> \
  --from-cpa-dir <v1-cpa-dir> \
  --home /opt/cpamp \
  --public-origin https://cpamp.example.com

# 2. Execute migration after reviewing the plan and completing offline backups (include the same custom flags)
sudo /opt/cpamp/cpampctl migrate-from-v1 \
  --public-origin https://cpamp.example.com \
  --confirm
```

- Additional options: `--source-version <v1.14.x>` (default `v1.14.10`), `--state-dir <dir>` (default `/var/lib/cpamp-v2-upgrade`), `--service-name <unit>` (default `cpamp.service`), and `--scratch-dir <dir>` (optional: place temporary scratch I/O on another filesystem for multi-GB `usage.sqlite` stores).
- `--confirm` stops the 1.x service, runs `upgrade preflight` -> `upgrade run` -> `upgrade reconcile`, **preserves 1.x data byte-for-byte untouched**, writes a `0600` migration manifest in `--state-dir` and `<home>/cpamp.env` (`0600`) with `CPAMP_UPGRADE_*` (plus optional `CPAMP_PUBLIC_ORIGIN`), and installs and starts `cpamp.service` with `upgrade-worker` enabled. Never run `cpamp initialize` on a migrated installation.

**Step 2: complete Upgrade UI & activation (`SIGUSR1` same-PID re-exec)**

- If you omitted `--public-origin` during `--confirm`, edit `/opt/cpamp/cpamp.env` (preserving `root:root`, `0600`, and existing `CPAMP_UPGRADE_*` entries) to set `CPAMP_PUBLIC_ORIGIN=https://<your-domain>`, then apply with `sudo systemctl restart cpamp.service`.
- Open `https://<public-origin>/.well-known/cpamp-bootstrap/ui` in a browser, sign in with your **original 1.x Manager Admin Key**, complete reconciliation acknowledgements, CPA mode, and prefix configuration, run verification, and click **Activate**.
- On Linux Native, clicking **Activate** sends `SIGUSR1` from `upgrade-worker` to `cpamp-launcher`, triggering an orderly drain and **same-PID in-place `unix.Exec`** directly into normal v2 operation under `cpamp.service` (keeping `Restart=on-failure` active without stopping the unit) and stripping `CPAMP_UPGRADE_*` automatically.
- Always manage the migrated service via `sudo systemctl stop/start/restart cpamp.service`; do **not** run `cpampctl start/stop/restart` to bypass `systemd`.

**Step 3: verification & explicit pre-activation rollback (`--rollback`)**

```bash
# Verify service health and committed prefixes after activation
sudo systemctl status cpamp.service
sudo env USAGE_DATA_DIR=/opt/cpamp/data /opt/cpamp/bin/cpamp access show

# Always use systemctl after editing cpamp.env or for normal service control:
sudo systemctl restart cpamp.service

# Explicit rollback before activation or when aborting (pass --state-dir <dir> if customized):
sudo /opt/cpamp/cpampctl migrate-from-v1 --rollback
```

`--rollback` stops and disables `cpamp.service`, restores and restarts the recorded 1.x service if it was originally enabled/active, and leaves 1.x data untouched (retaining the v2 directory and backup bundle for diagnostics).

## 1.X Stable: multi-platform single-binary packages


Use native packages when Docker is not part of your environment. They fit deployments already managed by systemd, launchd, Windows services, or another process supervisor.

Native mode is still Manager Server mode: the binary serves `/management.html`, stores SQLite data locally, and uses the CPAMP Admin Key for login. The `:18317/management.html` entry in this section belongs to 1.x Stable; v2 Beta uses the control prefix committed at setup or upgrade (existing `/console` deployments keep `/console`). It is not the old "external Usage Service for the CPA-port panel" workflow.

If you only want to install the CPAMP native package, you can use [One-Click Installer](./installer.md). The script does not install CPA natively; use Docker for a full new deployment.

## Shortest installation path

1. Confirm that CPA already runs and prepare its URL and CPA Management Key.
2. Download the native package for your operating system and architecture from GitHub Releases.
3. Extract and run `cpa-manager-plus`, or use the included background control script.
4. Open the 1.x Stable entry `http://<host>:18317/management.html`.
5. Log in with the generated CPAMP Admin Key from the logs and connect CPA.

For long-running production use, choose systemd, launchd, Windows Service Manager, or another process manager afterward.

## Requirements

Before running it, prepare:

- CPA / CLI Proxy API running separately.
- CPA Management API enabled.
- A CPA Management Key.
- A persistent and backed-up CPAMP data directory.
- Exactly one CPAMP Manager Server consuming one CPA usage queue.

1.x Stable recommended CPA version (1.x Stable historical compatibility only; v2 supports CPA v8 only and rejects `< 8`):

```text
v7.1.39+
```

Minimum for HTTP usage queue:

```text
v6.10.8+
```

## Download

Download the package for your platform from [GitHub Releases](https://github.com/cpamp-hq/cpamp/releases/latest).

Common package names:

```text
cpa-manager-plus_<version>_linux_amd64.tar.gz
cpa-manager-plus_<version>_linux_arm64.tar.gz
cpa-manager-plus_<version>_darwin_amd64.tar.gz
cpa-manager-plus_<version>_darwin_arm64.tar.gz
cpa-manager-plus_<version>_windows_amd64.zip
cpa-manager-plus_<version>_windows_arm64.zip
```

Check Linux architecture:

```bash
uname -m
```

Mapping:

```text
x86_64  -> linux_amd64
aarch64 -> linux_arm64
arm64   -> linux_arm64
```

## Run manually

macOS / Linux:

```bash
tar -xzf cpa-manager-plus_vX.Y.Z_linux_amd64.tar.gz
cd cpa-manager-plus_vX.Y.Z_linux_amd64
./cpa-manager-plus
```

Windows PowerShell:

```powershell
Expand-Archive .\cpa-manager-plus_vX.Y.Z_windows_amd64.zip -DestinationPath .
cd .\cpa-manager-plus_vX.Y.Z_windows_amd64
.\cpa-manager-plus.exe
```

Open (1.x Stable):

```text
http://<host>:18317/management.html
```

If no admin key is configured, the process prints a generated `cpamp_...` key once. Save it immediately.

You can also set it explicitly.

macOS / Linux:

```bash
CPA_MANAGER_ADMIN_KEY='replace-with-a-long-random-admin-key' ./cpa-manager-plus
```

Windows PowerShell:

```powershell
$env:CPA_MANAGER_ADMIN_KEY = 'replace-with-a-long-random-admin-key'
.\cpa-manager-plus.exe
```

## Data location

By default, native packages create:

```text
config.json
data/usage.sqlite
data/data.key
```

next to the binary.

Override with:

```bash
USAGE_DATA_DIR=/var/lib/cpa-manager-plus ./cpa-manager-plus
```

or:

```bash
USAGE_DB_PATH=/var/lib/cpa-manager-plus/usage.sqlite ./cpa-manager-plus
```

Back up:

```text
data/usage.sqlite
data/usage.sqlite-wal
data/usage.sqlite-shm
data/data.key
```

`data.key` decrypts the saved CPA Management Key. If it is lost, save the CPA connection again.

::: details Advanced: Linux systemd example

## Linux systemd example

Install to a fixed directory:

```bash
sudo mkdir -p /opt/cpa-manager-plus /var/lib/cpa-manager-plus
sudo cp -a cpa-manager-plus_vX.Y.Z_linux_amd64/* /opt/cpa-manager-plus/
sudo useradd --system --no-create-home --shell /usr/sbin/nologin cpa-manager-plus
sudo chown -R cpa-manager-plus:cpa-manager-plus /opt/cpa-manager-plus /var/lib/cpa-manager-plus
```

Create `/etc/systemd/system/cpa-manager-plus.service`:

```ini
[Unit]
Description=CPAMP Manager Server
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
User=cpa-manager-plus
Group=cpa-manager-plus
WorkingDirectory=/opt/cpa-manager-plus
ExecStart=/opt/cpa-manager-plus/cpa-manager-plus
Restart=on-failure
RestartSec=3

Environment=HTTP_ADDR=0.0.0.0:18317
Environment=USAGE_DATA_DIR=/var/lib/cpa-manager-plus
# Recommended: provide a stable secret through an environment file or secret manager.
# Environment=CPA_MANAGER_ADMIN_KEY=replace-with-a-long-random-admin-key

[Install]
WantedBy=multi-user.target
```

Start:

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now cpa-manager-plus
sudo systemctl status cpa-manager-plus
```

Logs:

```bash
journalctl -u cpa-manager-plus -f
```

:::

## First setup

Open (1.x Stable):

```text
http://<host>:18317/management.html
```

Enter:

```text
Admin Key:          cpamp_... from logs, or your configured admin key
CPA URL:            http://127.0.0.1:8317, http://<cpa-host>:8317, or your CPA URL
CPA Management Key: CPA remote-management.secret-key
```

After setup:

- Browser login uses the CPAMP Admin Key.
- CPA Management Key is stored server-side and encrypted.
- New browsers no longer need the CPA Management Key.

## Running in the background

Native packages include background control scripts for `start`, `status`, `logs`, `restart`, and `stop`. The scripts write PID records and log files, and protect the default runtime directories with private permissions. See [Native Background Control](./native-background-control.md).

For production, you can also run the process through systemd, launchd, Windows Service Manager, or another process manager. Whichever method you use, make sure the data directory is persistent and backed up.

## Upgrade

1. Stop the native process.
2. Back up the data directory, including `data.key`.
3. Extract the new package.
4. Copy over `config.json` and `data/`, or keep using `USAGE_DATA_DIR` / `USAGE_DB_PATH`.
5. Start the new binary.

systemd example:

```bash
sudo systemctl stop cpa-manager-plus
sudo cp -a /var/lib/cpa-manager-plus /var/lib/cpa-manager-plus.backup.$(date +%Y%m%d%H%M%S)
sudo cp -a cpa-manager-plus_vX.Y.Z_linux_amd64/* /opt/cpa-manager-plus/
sudo systemctl start cpa-manager-plus
```

Upgrades do not require manual SQLite migration. Compatible migrations run automatically at startup.

## Verification (1.x Stable)

The commands below apply to **1.x Stable** (`/usage-service/info` and root `/status` are 1.x endpoints; for v2 Beta, verify `/health` returns `200`, sign in at your committed `<control-prefix>` console, and test model requests through `<inference-prefix>/v1/models` or the External CPA):

```bash
curl http://127.0.0.1:18317/health
curl http://127.0.0.1:18317/usage-service/info
curl -H "Authorization: Bearer <CPAMP_ADMIN_KEY>" \
  http://127.0.0.1:18317/status
```

Check `configured`, `collector.lastError`, `lastConsumedAt`, `lastInsertedAt`, and `eventCount`.

If the monitoring page is empty, continue with [Request Monitoring Troubleshooting](../troubleshooting/request-monitoring.md).
