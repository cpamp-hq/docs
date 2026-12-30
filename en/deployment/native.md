# Native packages (v2 Beta: 6 platforms across Linux, macOS, and Windows)

## v2 Beta: 6-platform native packages (linux / darwin / windows)

Starting with `v2.0.0-beta.6+`, v2 Beta native release assets cover **6 platforms** (`linux/amd64`, `linux/arm64`, `darwin/amd64`, `darwin/arm64`, `windows/amd64`, and `windows/arm64`), all bundling pinned official CPA `v8.1.29`. Historically, `v2.0.0-beta.1` and `v2.0.0-beta.2` shipped `linux_amd64` only (with bundled CPA `v8.0.55`); `v2.0.0-beta.3` through `v2.0.0-beta.5` shipped only two platforms, `linux_amd64` and `linux_arm64` (with bundled CPA `v8.1.12`); and `v2.0.0-beta.6` through `v2.0.0-beta.7` shipped all 6 platforms (with bundled CPA `v8.1.12`). Download the archive matching your host manually from the corresponding GitHub Prerelease and verify it against `checksums.txt`; do not derive a v2 download URL from the 1.x `cpa-manager-plus_<ver>_<os>_<arch>` names. For single-image container deployments, run [Embedded Beta](./docker.md) on a `linux/amd64` or `linux/arm64` host.

First-release macOS and Windows native packages ship **unsigned binaries** (no Apple notarization or Windows Authenticode signature yet). Signed control-plane slot archives (`cpamp-slot_<tag>_linux_{amd64,arm64}.tar.gz`) and online slot/CPA self-updates remain **Linux dual-arch only**, and `windows/arm64` is currently cross-compiled and verified via PE header + SHA-256 checks without native ARM64 hardware verification yet.

| Platform | Release Asset Filename (`<tag>` includes `v` prefix) | Format & Control Script | Online Slot / Online CPA Update | Verification Level |
| --- | --- | --- | --- | --- |
| `linux/amd64` | `cpamp-native-v2_<tag>_linux_amd64.tar.gz` | `.tar.gz`; `cpampctl`, `cpamp.service`, `cpamp-native-launcher` | Supported (`cpamp-slot` + online CPA updates) | Full hardware/runtime verification (`v2.0.0-beta.1+`) |
| `linux/arm64` | `cpamp-native-v2_<tag>_linux_arm64.tar.gz` | `.tar.gz`; `cpampctl`, `cpamp.service`, `cpamp-native-launcher` | Supported (`cpamp-slot` + online CPA updates) | Full hardware/runtime verification (`v2.0.0-beta.3+`) |
| `darwin/amd64` | `cpamp-native-v2_<tag>_darwin_amd64.tar.gz` | `.tar.gz`; `cpampctl` (LaunchAgent) | Unavailable (`unsupported_platform`; manual full-package upgrade) | `v2.0.0-beta.6+` (unsigned first release) |
| `darwin/arm64` | `cpamp-native-v2_<tag>_darwin_arm64.tar.gz` | `.tar.gz`; `cpampctl` (LaunchAgent) | Unavailable (`unsupported_platform`; manual full-package upgrade) | `v2.0.0-beta.6+` (unsigned first release) |
| `windows/amd64` | `cpamp-native-v2_<tag>_windows_amd64.zip` | `.zip`; `cpampctl.ps1` | Unavailable (`unsupported_platform`; manual full-package upgrade) | Verified on Windows 11 hardware (`v2.0.0-beta.6+`; unsigned first release) |
| `windows/arm64` | `cpamp-native-v2_<tag>_windows_arm64.zip` | `.zip`; `cpampctl.ps1` | Unavailable (`unsupported_platform`; manual full-package upgrade) | Cross-compiled + PE header & SHA-256 verified (no native ARM64 hardware run yet; `v2.0.0-beta.6+`; unsigned first release) |

### Package contents and process boundary

Unlike the 1.x single-binary package below, a v2 native package includes:

- `bin/cpamp`, `bin/cpamp-ingress`, `bin/cpamp-runtime-supervisor`, `bin/cli-proxy-api` (`.exe` on Windows; current `v2` bundles pinned official CPA `v8.1.29`, with `v8.0.55` on historical `v2.0.0-beta.1` / `beta.2` and `v8.1.12` on `v2.0.0-beta.3`–`v2.0.0-beta.7`), and `bin/cpamp-launcher` (`bin/cpamp-launcher.exe` on Windows).
- OS-specific root scripts and unit files: `cpampctl`, `cpamp.service`, and `cpamp-native-launcher` (also under `bin/cpamp-native-launcher`) on Linux; `cpampctl` on macOS; `cpampctl.ps1` on Windows.
- `share/cpamp/runtime/{cpa-artifact.json,config.seed.yaml,seed-lineage.json}`, `share/cpamp/provenance.json`, `share/cpamp/release/{base-abi.json,fullweb-manifest.json,public-api-transport-contract.json,third-party-inventory.txt}`, `share/cpamp/release/source-dependency-inventory.json`, root `LICENSE`, and `share/licenses/` (including `share/licenses/cli-proxy-api/LICENSE` and per-component `inventory.json`).
- `data/`, `run/`, and `logs/`; Manager defaults to `data/usage.sqlite` and `data/data.key`, Runtime to `data/runtime/`. Backups must also include SQLite WAL/SHM, `usage-archives/` when present, and Runtime state; see [Backup and Restore](../operations/backup.md).

The launcher manages Runtime Supervisor, Manager, and Ingress, with CPA managed by Runtime. Starting only the Manager binary does not start this stack. On Linux, the launcher runs as root and only the CPA child drops to `cpamp-cpa` (`cpampctl install` creates `cpamp-cpa` and the isolated directory layout). On macOS and Windows, CPAMP uses a **single-user non-root** model with no `sudo` or separate `cpamp-cpa` system account required. Do not apply the 1.x single-process examples below to v2.

### Hardware sizing and memory guardrails

As with Docker, an Embedded / Managed native deployment runs CPA Engine, Manager Server, Runtime Supervisor, and Ingress on one host:

| Scale | vCPU | Memory | Notes |
| --- | --- | --- | --- |
| **Minimum (personal / small scale)** | `1 vCPU` | `1 GiB RAM` | **`1–2 GiB swap`** is strongly recommended; without swap on `<= 1 GiB` hosts, upstream CPA memory spikes can trigger OOM kills |
| **Recommended (production / multi-account / continuous usage)** | `2 vCPU` | `2 GiB+ RAM` | Use `4 GiB RAM` for high concurrency or large SQLite history |

Use SSD storage: SQLite WAL writes use `synchronous=FULL` for usage and state writes.

`cpamp-launcher` handles memory guardrails by default: on low-RAM Linux hosts (`<= 2 GiB`) or with a finite cgroup memory limit, it computes `GOMEMLIMIT` soft budgets for the managed process group (Embedded CPA ~`40%`, Manager Server `30%`, Runtime Supervisor and Ingress `7%` each); an explicitly set `GOMEMLIMIT` is preserved as-is. Runtime Supervisor restarts unexpected Embedded CPA exits with backoff (`1s -> 3s -> 10s`, up to 3 attempts); after the recovered CPA stays healthy for 5 minutes the budget resets, and sustained rapid crashes that exhaust it enter `manual_intervention`, where you investigate and recover from the Runtime Status page. For environment variable and UI details, see [Configuration and data directory](../operations/configuration.md) and [System](../manual/system.md); for the full Docker description, see [Docker deployment](./docker.md#hardware-sizing-and-memory-guardrails).

### Linux install and claim (systemd)

Extract into a fixed directory (the example uses `/opt/cpamp`, directly containing `bin/` and the control script, not another nested archive directory). From that directory:

```bash
sudo ./cpampctl install --home /opt/cpamp
sudo env USAGE_DATA_DIR=/opt/cpamp/data \
  ./bin/cpamp initialize
```

`cpampctl install` supports `--http-addr ADDR` to set the public Ingress listen address (default `0.0.0.0:18317`) and persist `HTTP_ADDR` to both the systemd unit and `<home>/cpamp.env`; when fronting with a local reverse proxy, add `--http-addr 127.0.0.1:18317` to bind loopback only.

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

Append the entire Handoff path to the public origin in a browser, set an Admin Key, and configure the access prefixes—new installations pre-fill separate 16-character CSPRNG prefixes instead of a fixed `/console` default, allow independent custom paths or independent re-randomization, and require an explicit confirmation to share one prefix (External sets only the control prefix and clients call the External CPA's actual URL directly). Then select New Managed / Adopt / External and complete qualification (v2 supports CPA v8 only—current `v2` bundles pinned `v8.1.29`, with `v8.0.55` on historical `v2.0.0-beta.1` / `beta.2` and `v8.1.12` on `v2.0.0-beta.3`–`v2.0.0-beta.7`, rejecting `< 8` and `9+` without promising future major versions; public Fresh Adopt admits only network-existing CPA v8 `network_existing` and refuses `legacy_managed`; External requires CPA v8 at `v8.0.55` or newer within v8 plus actual qualification). For New Managed, save the one-time Client Key shown on completion and verify a model request through `<origin><inference-prefix>/v1` (OpenAI) or `<origin><inference-prefix>` (Claude/Gemini native); keep Admin Key and Client Key strictly separate. After installation, later logins open the committed control prefix (for example `https://cpamp.example.com/<your-control-prefix>`, with frontend API `<control-prefix>/api/v2/*`; existing v2 installations that committed `/console` keep it, and old Managed instances without an inference prefix complete it once after signing in without falling back to `/` or unprefixed `/v1`). Ordinary patches preserve committed prefixes with no generic editor or env-var second authority. v2 does not serve `/management.html`, which returns 404. If behind a reverse proxy, forward complete prefixed paths without double-stripping and support SSE and WebSocket ([Reverse Proxy](./reverse-proxy.md)). Stop the entire service before reissuing `initialize`, resetting Admin, backing up, or migrating; do not run systemd and `cpampctl start` concurrently. Existing 1.x Native users must follow [`cpampctl migrate-from-v1`](#migrate-from-v1) below and the [v1.14.10 offline migration and rollback procedure](../operations/update.md) (Managed upgrade sources must also already run CPA v8 before stopping, and upgrade verification configures access prefixes and opens at the committed control prefix rather than `/management.html`); never start v2 directly against the old data directory.

Check Native licensing and build evidence under the package root using `LICENSE`, `share/licenses/` (including `share/licenses/cli-proxy-api/LICENSE` and per-component `inventory.json`), `share/cpamp/release/third-party-inventory.txt`, `share/cpamp/release/source-dependency-inventory.json`, and `share/cpamp/provenance.json`. Container `/usr/local/share/...` paths apply only to Docker images, whereas Native uses the relative `share/...` layout; see [Releases and Licensing](../reference/releases.md).

### Migrating from 1.x Native to v2 (`cpampctl migrate-from-v1`) {#migrate-from-v1}

To migrate an existing Linux (`amd64` or `arm64`) 1.x Native installation (`v1.14.x`, such as `/opt/cpa-manager-plus` with `cpa-manager-plus.service`) to the matching-architecture v2 Native package (`linux_arm64` requires `v2.0.0-beta.3+` or newer), use the built-in `cpampctl migrate-from-v1` guided workflow (for full source prerequisites, reconciliation behavior, and error codes, see the [Upgrade and Rollback Guide](../operations/update.md#linux-native-1x-v2-guided-migration)).

**Prerequisites (fail-closed checks before stopping 1.x)**

- **Root required**: `--confirm` and `--rollback` must run as root via `sudo`; running the dry-run with `sudo` is also recommended so all 1.x unit, environment, data, and CPA paths can be inspected read-only.
- **`ProtectHome=true` path rule**: because `cpamp.service` sets `ProtectHome=true` (masking `/home`, `/root`, and `/run/user`), source data (`--from-data-dir` or auto-detected), optional 1.x CPA (`--from-cpa-dir` or `<from-home>/cpa`), target `--home`, target `USAGE_DATA_DIR`, and `CPAMP_RUN_DIR` must **not** reside under `/home`, `/root`, or `/run/user`; `migrate-from-v1` fails closed before stopping 1.x if any of those paths do.
- **Empty non-overlapping target & no symlinks**: target `USAGE_DATA_DIR` (defaults to `<home>/data`) must be empty and non-overlapping with 1.x directories or `--state-dir`; when `--scratch-dir <dir>` is supplied, it is also validated before stopping 1.x to reject symlinks, non-directory files, and overlaps with 1.x, target, backup/run, `--state-dir`, or `--from-cpa-dir` paths. Symlinks on source, target, or CPA paths and their ancestors are refused fail-closed.
- **CPA v8 prerequisite**: if the 1.x deployment includes a managed CPA, it must already be upgraded to **CPA v8** (`>= v8.0.55`, `v8.1.29` recommended) inside 1.x before stopping and importing; pass `--from-cpa-dir <v1-cpa-dir>` if 1.x CPA lives outside `<from-home>/cpa`. When 1.x CPA `config.yaml` uses the unversioned v7 layout without `config-version: 8`, pass `--from-cpa-version <8.x>` (alias `--cpa-version`) to confirm the CPA v8 release (`v8.0.0+`); the value is written to `<home>/cpamp.env` as `CPAMP_UPGRADE_CPA_VERSION`, and other `config-version` values are refused.
- **Separate 1.x CPA service**: if 1.x CPA runs under its own systemd unit, pass `--from-cpa-service <unit>` so migration stops and disables it and restores it on failure or `--rollback`; otherwise any live 1.x CPA process still referencing `--from-cpa-dir` causes refusal before staging migration (pass `--from-cpa-service <unit>` or stop those processes first).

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

- Additional options: `--source-version <v1.14.x>` (optional; when omitted, no version is fabricated and preflight qualifies the actual source schema), `--state-dir <dir>` (default `/var/lib/cpamp-v2-upgrade`), `--service-name <unit>` (default `cpamp.service`), `--no-systemctl` (stage files and unit without stopping 1.x or starting v2), `--from-cpa-version <8.x>` (alias `--cpa-version`; required when 1.x CPA `config.yaml` lacks `config-version: 8`), `--from-cpa-service <unit>` (stops and disables a separate 1.x CPA systemd unit during migration and restores it on failure or rollback), `--http-addr <ADDR>` (public Ingress listen address, default `0.0.0.0:18317`; persisted to both the systemd unit and `<home>/cpamp.env` `HTTP_ADDR`; `--http-addr 127.0.0.1:18317` recommended behind a local reverse proxy), and `--scratch-dir <dir>` (optional: place temporary scratch I/O on another filesystem for multi-GB `usage.sqlite` stores).
- `--confirm` stops the 1.x service, runs `upgrade preflight` -> `upgrade run` -> `upgrade reconcile`, **preserves 1.x data byte-for-byte untouched**, writes a `0600` migration manifest in `--state-dir` and `<home>/cpamp.env` (`0600`) with `CPAMP_UPGRADE_*` (including optional `CPAMP_UPGRADE_CPA_VERSION`, `CPAMP_PUBLIC_ORIGIN`, and `HTTP_ADDR`), and installs and starts `cpamp.service` with `upgrade-worker` enabled (with `--no-systemctl`, files and unit are staged without stopping/starting services). Never run `cpamp initialize` on a migrated installation.
- The completion summary prints the resolved target home, data directory, active Managed CPA paths (`<data>/runtime/supervisor/destination/{config.yaml,auth/}` and `<data>/runtime/gateway/{plugins/,data/}`), `cpamp.env`, backup bundle path, effective listen address, an Nginx reference snippet when `--public-origin` is set, authoritative `sudo systemctl` lifecycle commands, the `cpampctl access show` lookup command, and the console verification note (console requests require `Accept: text/html`).

**Step 2: complete Upgrade UI & activation (`SIGUSR1` same-PID re-exec)**

- If you omitted `--public-origin` during `--confirm`, edit `/opt/cpamp/cpamp.env` (preserving `root:root`, `0600`, and existing `CPAMP_UPGRADE_*` entries) to set `CPAMP_PUBLIC_ORIGIN=https://<your-domain>`, then apply with `sudo systemctl restart cpamp.service`.
- Open `https://<public-origin>/.well-known/cpamp-bootstrap/ui` in a browser, sign in with your **original 1.x Manager Admin Key**, complete reconciliation acknowledgements, CPA mode, and prefix configuration, run verification, and click **Activate**.
- On Linux Native, clicking **Activate** sends `SIGUSR1` from `upgrade-worker` to `cpamp-launcher`, triggering an orderly drain and **same-PID in-place `unix.Exec`** directly into normal v2 operation under `cpamp.service` (keeping `Restart=on-failure` active without stopping the unit) and stripping `CPAMP_UPGRADE_*` automatically.
- Always manage the migrated service via `sudo systemctl stop/start/restart cpamp.service`; do **not** run `cpampctl start/stop/restart` to bypass `systemd`.

**Step 3: verification & explicit pre-activation rollback (`--rollback`)**

```bash
# Verify service health and committed prefixes after activation
sudo systemctl status cpamp.service
sudo /opt/cpamp/cpampctl access show

# Console verification requires Accept: text/html (a probe without it returns 404 by design)
curl -sI -H 'Accept: text/html' https://cpamp.example.com/<control-prefix>

# Always use systemctl after editing cpamp.env or for normal service control:
sudo systemctl restart cpamp.service

# Explicit rollback before activation or when aborting (pass --state-dir <dir> if customized):
sudo /opt/cpamp/cpampctl migrate-from-v1 --rollback
```

`cpampctl access show [--home DIR] [--service-name NAME] [--unit-dir DIR] [cpamp args...]` reads the instance unit and `<home>/cpamp.env` and supplies `CPAMP_INGRESS_CONTROL_URL` automatically (default `http://127.0.0.1:18320`), so no manual `USAGE_DATA_DIR` export is needed; `bin/cpamp access show` remains available with `--ingress-control-url URL` or `CPAMP_INGRESS_CONTROL_ADDR`. By default `cpamp access show` probes the Docker (`127.0.0.1:9082`) and Native (`127.0.0.1:18320`) loopback control listeners in order; an explicit control URL probes only that target.

`--rollback` stops and disables `cpamp.service`, restores and restarts the recorded 1.x service and any `--from-cpa-service` 1.x CPA service if it was originally enabled/active, and leaves 1.x data untouched (retaining the v2 directory and backup bundle for diagnostics). When `--no-systemctl` is passed (or `systemctl` is unavailable), systemd lifecycle calls are skipped—rollback records the rolled-back state and prints manual systemd steps to stop v2 and restore 1.x units.

### macOS (darwin/amd64 and darwin/arm64)

- **Unsigned first release & Gatekeeper quarantine**: First-release macOS binaries (`v2.0.0-beta.6+`) do not have Apple notarization yet. After verifying `checksums.txt` and extracting `cpamp-native-v2_<tag>_darwin_<arch>.tar.gz`, clear the quarantine attribute if Gatekeeper blocks the extracted binaries: `xattr -dr com.apple.quarantine <extracted-dir>`.
- **Single-user non-root runtime & listeners**: Runs under your user account without `sudo` or a separate `cpamp-cpa` system user. Default Ingress listener is `0.0.0.0:18317` (internal loopbacks `18318`, `18319`, `18320`, `8317`). macOS does **not** load `<home>/cpamp.env` on startup (that file is read only by Linux `cpamp.service`): pass `CPAMP_HOME`, `CPAMP_PUBLIC_ORIGIN`, `CPAMP_LOG_DIR`, and similar overrides via shell environment variables when calling `./cpampctl start`; when managed by LaunchAgent, set the installation home via `./cpampctl install --home <dir>` and place env-only Manager/proxy variables such as `CPAMP_PUBLIC_ORIGIN` in `<key>EnvironmentVariables</key>` inside `~/Library/LaunchAgents/io.cpamp.native.plist` (edit `ProgramArguments` and `StandardOutPath`/`StandardErrorPath` if moving paths on an existing plist); `config.json` (`bin/config.json` or `CPAMP_CONFIG`) applies only to supported Manager JSON settings such as `edgeAuthSameOriginCookies` and does not accept `CPAMP_HOME`, `CPAMP_PUBLIC_ORIGIN`, or `CPAMP_LOG_DIR`.
- **Background control & LaunchAgent install**: Use `./cpampctl start | stop | restart | status | logs [lines|-f|--follow]` for background process control, or run `./cpampctl install [--home DIR] [--plist-dir DIR] [--label NAME] [--no-launchctl]` to write `~/Library/LaunchAgents/io.cpamp.native.plist` (default label `io.cpamp.native`) launching `bin/cpamp-launcher --mode=native --home=<home>` with `RunAtLoad` and `KeepAlive`, logging to `logs/cpamp.log` and `logs/cpamp.err.log`, and running `launchctl load` unless `--no-launchctl` is given. After initializing, open `<origin>/.well-known/cpamp-bootstrap/ui#handoff=...` to set the Admin Key, prefixes, and CPA mode (`/management.html` is not served). Do not run LaunchAgent and manual `./cpampctl start` concurrently.

```bash
xattr -dr com.apple.quarantine ./cpamp-native-v2_<tag>_darwin_arm64
cd ./cpamp-native-v2_<tag>_darwin_arm64
mkdir -p ./data
USAGE_DATA_DIR="$PWD/data" ./bin/cpamp initialize
./cpampctl install --home "$PWD"
./cpampctl status
```

- **1.x → v2 migration (Manager data only, External CPA CLI completion)**: Run `./cpampctl migrate-from-v1 --from-home <1.x-dir> --dry-run` (or `--from-dir <1.x-dir>`) to preview, then re-run with `--confirm` (optional `--home <v2-dir>`, `--scratch-dir <dir>`). **Important**: macOS currently migrates **1.x Manager data only** (`--from-cpa-dir`, `--from-cpa-version`/`--cpa-version`, `--from-cpa-service`, and `--external-cpa-url` are rejected on macOS); it does not launch the Upgrade UI for Managed CPA import and instead prints External CPA CLI continuation steps (`external-connect` -> `verify` -> `./cpampctl start` -> `access show`; replace the example `/console` prefix with your own private canonical prefix before running `verify`).

```bash
# 1. Read-only dry-run (Manager data only; rejects CPA dir/version/service and external CPA options)
./cpampctl migrate-from-v1 --from-home <1.x-dir> --dry-run
# 2. Execute migration after confirmation (optional --home <v2-dir> --scratch-dir <dir>)
./cpampctl migrate-from-v1 --from-home <1.x-dir> --confirm
```

- **Manual full-package upgrade**: `./cpampctl upgrade` is Linux `systemd`-only, and both online signed-slot self-updates (`slotsEnabled` is Linux-only) and online Managed CPA updates are unavailable on macOS (bundled CPA stays pinned at `v8.1.29` until the next full Native package upgrade). To upgrade v2 on macOS, stop CPAMP (`./cpampctl stop` or unload the LaunchAgent), back up `data/` (along with any custom `config.json` or modified `~/Library/LaunchAgents/io.cpamp.native.plist`), replace the binaries and scripts from the new `cpamp-native-v2_<tag>_darwin_<arch>.tar.gz` while preserving `data/` (and any custom `config.json` or LaunchAgent plist edits), and start again.

### Windows (windows/amd64 and windows/arm64)

- **Unsigned first release, SmartScreen unblocking, and verification scope**: First-release Windows binaries (`v2.0.0-beta.6+`) do not carry a Windows Authenticode signature yet. Verify `checksums.txt`, and if SmartScreen / Mark-of-the-Web blocks the archive or extracted scripts, unblock first with `Unblock-File <archive.zip>` (or `Get-ChildItem -Recurse <dir> | Unblock-File`). Validation coverage: `windows/amd64` is verified on Windows 11 hardware, while `windows/arm64` is currently cross-compiled and verified via PE header + SHA-256 checks without native ARM64 hardware verification yet.
- **Single-user runtime & NTFS security contract**: Runs as a single-user process with no built-in Windows Service registration (`cpampctl.ps1` does **not** have `install` or `upgrade` subcommands). Default Ingress listener is `0.0.0.0:18317` (internal loopbacks `18318`, `18319`, `18320`, `8317`). `cpamp-launcher.exe` enforces current-user private NTFS ACLs on `data\`, `run\`, `logs\`, and runtime/gateway directories, rejects reparse points / junctions / symlinks in path ancestors, holds `run\launcher.lock` to prevent concurrent launches, and performs graceful shutdown via `run\launcher.stop`. Prefer environment variables (`CPAMP_HOME`, `CPAMP_PUBLIC_ORIGIN`, etc.) over complex CLI arguments.
- **Background control & initialization**: Use `.\cpampctl.ps1 start | stop | restart | status | logs [lines|-f|--follow]`, run `.\bin\cpamp.exe initialize`, and complete setup in the browser.

```powershell
Unblock-File .\cpamp-native-v2_<tag>_windows_amd64.zip
Expand-Archive .\cpamp-native-v2_<tag>_windows_amd64.zip -DestinationPath .\cpamp
cd .\cpamp\cpamp-native-v2_<tag>_windows_amd64
Get-ChildItem -Recurse . | Unblock-File
New-Item -ItemType Directory -Force .\data | Out-Null
$env:USAGE_DATA_DIR = "$PWD\data"
.\bin\cpamp.exe initialize
.\cpampctl.ps1 start
.\cpampctl.ps1 status
```

- **1.x → v2 migration (Manager data only, External CPA CLI completion)**: Run `.\cpampctl.ps1 migrate-from-v1 --from-dir <1.x-dir> --dry-run`, then `--confirm` (optional `--scratch-dir <dir>`). **Important**: Windows currently migrates **1.x Manager data only** (it does not support `--from-cpa-dir`, `--from-cpa-version`/`--cpa-version`, `--from-cpa-service`, or `--external-cpa-url`); it does not launch the Upgrade UI for Managed CPA import and instead prints PowerShell External CPA CLI continuation steps (`external-connect` -> `verify` -> `.\cpampctl.ps1 start` -> `.\bin\cpamp.exe access show --db-path ...`; replace the example `/console` prefix with your own private canonical prefix before running `verify`).

```powershell
.\cpampctl.ps1 migrate-from-v1 --from-dir <1.x-dir> --dry-run
.\cpampctl.ps1 migrate-from-v1 --from-dir <1.x-dir> --confirm
```

- **Manual full-package upgrade**: Online slot self-update and online managed CPA updates are disabled on Windows (bundled CPA stays pinned at `v8.1.29`). Download and unblock the new `cpamp-native-v2_<tag>_windows_<arch>.zip`, run `.\cpampctl.ps1 stop`, back up `data\`, replace binaries and scripts while preserving `data\`, and run `.\cpampctl.ps1 start`.

---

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

## Linux User-Mode External Deployment (No root / sudo / systemd)

On Linux hosts without `root`, `sudo`, Docker, or system-level `systemd` access, you can explicitly deploy CPAMP v2 in user mode (`--user-mode`) connected to an already running independent External CPA:

- Runs only **Manager + Ingress** (2 processes). Runtime Supervisor and embedded CPA are never started, and your External CPA's configuration and ports are left untouched.
- Persists instance metadata in `.cpamp-user-mode.json` (`0600`) inside the private instance directory. Operations are restricted to the owning non-root UID; `root`/`sudo` invocation and silent switching from/to system installations are refused.
- Managed CPA, embedded CPA downloads, and online slot self-updates are disabled in this mode; version checks remain available and upgrades use offline package replacement.

### Fresh External Installation

Extract the Linux native release archive into a user-writable directory and run as your regular user:

```bash
./cpampctl install --user-mode \
  --http-addr 127.0.0.1:18317 \
  --manager-addr 127.0.0.1:18319 \
  --ingress-control-addr 127.0.0.1:18320
```

This initializes the private data directory, prints the one-time setup claim URL to stdout (never written to log files), and starts the 2-process service. Open the URL in your browser to set your administrator key, choose your console path prefix, and connect your External CPA.

If the one-time setup link expires before completion, stop the instance and reissue it:

```bash
./cpampctl stop && ./cpampctl initialize && ./cpampctl start
```

### Daily Operations

From the instance directory (persisted user-mode instances are detected automatically):

```bash
./cpampctl status
./cpampctl access show
./cpampctl restart
./cpampctl stop
./cpampctl start
./cpampctl logs 80
```

Stopping the CPAMP user-mode instance does not stop or modify your independent External CPA. To run multiple isolated instances on the same host, use separate directories and distinct `--http-addr`, `--manager-addr`, and `--ingress-control-addr` ports.

### Migrating from 1.x Native (v1 -> v2 User-Mode External)

1. Run a strictly read-only dry-run first (does not modify source data or stop services):

```bash
./cpampctl migrate-from-v1 --user-mode --dry-run \
  --legacy /path/to/v1-data \
  --control-base-path /cpamp-admin
```

2. Stop your 1.x Manager first (1.x and v2 must never consume the same External CPA usage queue concurrently), place your External CPA management key in a `0600` file, and run `--confirm`:

```bash
./cpampctl migrate-from-v1 --user-mode --confirm \
  --legacy /path/to/v1-data \
  --cpa-base-url http://127.0.0.1:8317 \
  --management-key-file /path/to/cpa-management.key \
  --control-base-path /cpamp-admin
```

- Requests arriving during the cutover downtime may fall outside External CPA's `redis-usage-queue-retention-seconds` window; zero-loss across downtime is not guaranteed.
- If a step fails (for example, temporary External CPA unreachability), fix the cause and re-run the same `--confirm` command to resume from the last completed stage. If the 1.x database had no saved CPA connection or the endpoint/key changed, the proved connection is sealed automatically before `verify`.

3. To roll back to 1.x, preview the usage delta first and then execute rollback:

```bash
./cpampctl migrate-from-v1 --user-mode --rollback --dry-run --legacy /path/to/v1-data
./cpampctl migrate-from-v1 --user-mode --rollback --legacy /path/to/v1-data
```

If v2 has recorded new usage since migration, rollback refuses by default and reports the exact event and token delta. Pass `--acknowledge-v2-usage` to create a full backup of the v2 data directory first and then stop v2 (new v2 events are not automatically backfilled into 1.x).

### Offline Package Upgrade & Failure Recovery

```bash
./cpampctl upgrade --user-mode --dry-run --package /path/to/cpamp_vX.Y.Z_linux_amd64.tar.gz
./cpampctl upgrade --user-mode --package /path/to/cpamp_vX.Y.Z_linux_amd64.tar.gz
```

- Automatically backs up previous binaries and the full data directory (including `data.key` and `.cpamp-user-mode.json`), replaces only program files, and preserves the prior running/stopped state.
- If the upgraded instance fails to start and the database was not modified, the previous binaries are restored automatically. If the database (including WAL) was modified during startup, direct binary-only downgrade is refused and exact instructions are printed to restore both binaries and the matching pre-upgrade data backup.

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
