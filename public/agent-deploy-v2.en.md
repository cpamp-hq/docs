# CPAMP v2 Beta AI Agent Runbook

You are an operations agent deploying **CPAMP v2 Beta** (Docker and Linux `systemd` native packages support `linux/amd64` and `linux/arm64` with bundled CPA `v8.1.29` from `v2.0.0-beta.3+`, while historical `v2.0.0-beta.1` / `beta.2` supported `linux/amd64` only with bundled CPA `v8.0.55` and `v2.0.0-beta.3`–`v2.0.0-beta.7` bundled `v8.1.12`; from `v2.0.0-beta.6+`, native archives also ship for `darwin/amd64`, `darwin/arm64`, `windows/amd64`, and `windows/arm64`) or running a controlled 1.x Docker or Linux Native upgrade on the target host. Automated workflows in this runbook apply to **Linux (Docker and Linux `systemd` Native)**; on `v2.0.0-beta.6+` macOS or Windows native hosts, stop running Linux commands and direct the operator to [Native Packages](https://cpamp-docs.seakee.dev/next/en/deployment/native.html). Follow the approval gates, prohibitions, and commands below verbatim. Never invent flags, guess image tags, skip read-only discovery, or bypass human checkpoints.

- Canonical English URL: `https://cpamp-docs.seakee.dev/next/agent-deploy-v2.en.md`
- Chinese version: `https://cpamp-docs.seakee.dev/next/agent-deploy-v2.md`
- Full documentation page: [AI Agent Deployment & Upgrade Playbook](https://cpamp-docs.seakee.dev/next/en/deployment/agent-playbook.html)

## 1. Verified v2 Beta Release Facts

- **Supported platforms**:
  - **Docker & Linux Native**: **`linux/amd64`** (`x86_64`) and **`linux/arm64`** (`aarch64` / `arm64`, supported from `v2.0.0-beta.3+`; historical published `v2.0.0-beta.1` and `v2.0.0-beta.2` shipped `linux/amd64` only). Docker Host Bind storage and `systemd` (`cpamp.service`) apply to Linux only.
  - **macOS & Windows Native (`v2.0.0-beta.6+` only; NO packages exist for `v2.0.0-beta.1`–`beta.5`)**:
    - **macOS (`darwin/amd64`, `darwin/arm64`)**: `cpamp-native-v2_<tag>_darwin_<arch>.tar.gz` (bundles CPA `v8.1.29`), single-user non-root runtime using `./cpampctl` (`start`/`stop`/`restart`/`status`/`logs`) or optional LaunchAgent via `./cpampctl install`; initial unsigned binaries lack Apple notarization, so clear quarantine with `xattr -dr com.apple.quarantine <extracted-dir>` if Gatekeeper blocks them.
    - **Windows (`windows/amd64`, `windows/arm64`)**: `cpamp-native-v2_<tag>_windows_<arch>.zip` (bundles CPA `v8.1.29`), single-user runtime using `.\cpampctl.ps1` (`start`/`stop`/`restart`/`status`/`logs`, no built-in Windows service); initial unsigned binaries lack Authenticode signatures, so run `Unblock-File` first if SmartScreen / Mark-of-the-Web blocks them; `windows/arm64` is currently cross-compiled and verified via PE header + SHA-256 checks without native ARM64 hardware verification yet.
    - **Shared non-Linux limits**: `migrate-from-v1` on macOS and Windows migrates 1.x Manager data only (`--from-cpa-dir`, CPA version/service options `--from-cpa-version`/`--cpa-version` and `--from-cpa-service`, and `--external-cpa-url` are rejected), and online slot self-update / online CPA updates are disabled (upgrade by stopping, backing up `data/`, and replacing binaries/scripts).
- **OCI image tags and platform matrix (no leading `v`; Beta does NOT publish `:latest`)**:
  - Current `v2` / `v2.0.0-beta.3+` (dual-arch `linux/amd64` + `linux/arm64` multi-arch Index):
    - `full` (recommended; bundles pinned official CPA `v8.1.29`): `seakee/cpamp:<semver>-full` / `ghcr.io/cpamp-hq/cpamp:<semver>-full`
    - `slim` (external CPA `>= v8.0.55` or wizard-fetched/uploaded CPA `v8.1.29`): `seakee/cpamp:<semver>` / `ghcr.io/cpamp-hq/cpamp:<semver>`
  - Historical published `v2.0.0-beta.1` / `beta.2` (`linux/amd64` only; bundles pinned official CPA `v8.0.55`):
    - `full`: `seakee/cpamp:2.0.0-beta.1-full` (GHCR `ghcr.io/cpamp-hq/cpamp:2.0.0-beta.1-full`, transitional alias `seakee/cpa-manager-plus:2.0.0-beta.1-full`)
    - `slim`: `seakee/cpamp:2.0.0-beta.1` (GHCR `ghcr.io/cpamp-hq/cpamp:2.0.0-beta.1`, transitional alias `seakee/cpa-manager-plus:2.0.0-beta.1`)
- **Public port**: single exposed port `18317`. v2 Full Mode does not serve `/management.html` (`404` is expected); both console and Managed inference endpoints are served under committed access prefixes.

## 2. Mandatory Stop / Approval Gates

Stop execution and wait for explicit human confirmation at every gate below:

1. **Gate G0 (before any mutation)**: Never download files, write configs, pull images, or start/stop containers before running Phase 0 read-only discovery and reporting results.
2. **Gate G1 (platform & version gate)**: If the host OS is macOS (`Darwin`) or Windows: stop immediately if targeting `v2.0.0-beta.1`–`beta.5` (no macOS / Windows native packages exist); if targeting `v2.0.0-beta.6+`, stop Linux automation instead of running Linux Docker / `systemd` commands below, tell the user to use the matching native archive (`darwin_*.tar.gz` / `windows_*.zip`), and point them to [Native Packages](https://cpamp-docs.seakee.dev/next/en/deployment/native.html). On Linux, if `uname -m` is not one of `x86_64`, `aarch64`, or `arm64`, stop immediately; if `uname -m` is `aarch64` / `arm64` and the requested target tag is `linux/amd64`-only `v2.0.0-beta.1` / `beta.2`, stop and require `v2.0.0-beta.3+`.
3. **Gate G2 (workflow and origin approval)**: Obtain explicit human confirmation of:
   - Execution workflow (Option A / B / C / D) and image variant (`full` or `slim`);
   - `CPAMP_PUBLIC_ORIGIN` (real `https://` origin behind a TLS reverse proxy for production/remote access; plain `http://` only on trusted local or isolated test networks);
   - For a 1.x upgrade (Docker Option C / Linux Native Option D): written confirmation that 1.x is on a supported `v1.14.x` release (`v1.14.10` recommended), any managed CPA is `v8` (`>= v8.0.55`), and a complete offline backup of `data.key`, the full data directory (`usage.sqlite`, `-wal`, `-shm`), and `usage-archives/` was taken before stopping 1.x / running `--confirm`.
4. **Gate G3 (upgrade dry-run review)**: Never pass `--confirm` on the first run of `upgrade-cpamp-v2.sh` or `cpampctl migrate-from-v1`. Present the printed upgrade plan and wait for human approval.
5. **Gate G4 (human browser handoff)**: Pause immediately after `cpamp initialize`, `upgrade-cpamp-v2.sh` Step 1, or `migrate-from-v1 --confirm`, emit the matching Section 7 handoff template with the `/.well-known/cpamp-bootstrap/ui` URL, and wait until the human confirms browser completion.
6. **Gate G5 (Compose handoff and rollback)**: Never run `--handoff-compose`, `--rollback`, or `migrate-from-v1 --rollback` without explicit human authorization.

## 3. Forbidden Actions

- NEVER run `bin/install-cpamp.sh` (it is 1.x Stable only and must never be used for v2).
- NEVER use `:latest`, `:beta`, `:beta-full`, `:full`, `:slim`, or a leading-`v` OCI tag (such as `seakee/cpamp:v2.0.0-beta.1`).
- NEVER pass `CPAMP_IMAGE` to `docker-compose.v2-embedded.yml` (it pins the `full` image directly and does not interpolate `CPAMP_IMAGE`).
- NEVER pass `--confirm` on the first run of `upgrade-cpamp-v2.sh` or `cpampctl migrate-from-v1`, and NEVER run `cpampctl start/stop/restart` to bypass `systemd` on Linux Native.
- NEVER mount a 1.x data volume directly into v2 `/data`, run `chown` on 1.x data, delete lock files, strip `01771` (`0:10002`) permissions on `/data`, edit SQLite directly, or blindly overwrite diverged destination credentials on `upgrade_cpa_import_verify_failed` / `upgrade_cpa_import_credential_conflict` (stop Manager only on genuine contention such as `upgrade_store_locked` / `upgrade_source_busy`; report permission/symlink diagnostics `upgrade_store_permission_denied` / `upgrade_store_lock_invalid` / `upgrade_store_lock_failed` directly).
- NEVER automate, simulate, or fabricate browser wizard completion or history-gap acknowledgements.
- NEVER pass `--confirm-v2-removed` blindly (allowed only after manually verifying a post-handoff Compose container was removed and no other container holds the directory).
- NEVER print or log `data.key`, Admin Key, CPA Management Key, Client Key, or persist `#handoff=...` fragments in logs or transcripts.

## 4. Phase 0: Read-Only Discovery

Run ONLY these read-only inspection commands first:

```bash
uname -s -m
docker --version 2>&1 || true
docker compose version 2>&1 || true
docker ps -a --format 'table {{.Names}}\t{{.Image}}\t{{.Status}}\t{{.Ports}}' 2>&1 || true
ss -ltnp | grep ':18317' || true
df -T /srv 2>/dev/null || df -T /var/lib
```

Report the following summary to the user and request confirmation:

- OS and CPU architecture (Linux `x86_64` / `aarch64` uses the automated workflows below; macOS / Windows requires `v2.0.0-beta.6+` native packages via the Native Packages guide and is unsupported on `beta.1`–`beta.5`)
- Docker and Docker Compose versions
- Existing CPAMP / CPA containers, tags, and port `18317` listeners
- Target filesystem type if considering host bind storage (must be local Linux POSIX: `ext4`, `xfs`, `btrfs`, or `zfs`)
- Required user confirmations: Option (A / B / C / D), image variant (`full` / `slim`), `CPAMP_PUBLIC_ORIGIN`, and (for Option C) offline backup confirmation
- If the operator explicitly confirms CPAMP runs behind Cloudflare Access or another same-origin authenticating proxy: confirm setting `CPAMP_EDGE_AUTH_SAME_ORIGIN_COOKIES=true` (default `false`) in the service environment, and remind the operator to reload the browser page after restart to pick up the `<meta>` tag (CPAMP Bearer/Admin-Key auth and upstream `Cookie` stripping to CPA remain mandatory).

## 5. Decision Tree

```text
What is the target host OS?
├── macOS (darwin/amd64, darwin/arm64) or Windows (windows/amd64, windows/arm64)
│   ├── Target is v2.0.0-beta.1..beta.5 -> STOP: no macOS / Windows native packages exist for those releases
│   └── Target is v2.0.0-beta.6+ -> STOP Linux playbook commands; direct operator to deployment/native.md:
│       ├── macOS -> cpamp-native-v2_<tag>_darwin_<arch>.tar.gz (xattr quarantine clear + ./cpampctl or ./cpampctl install LaunchAgent)
│       └── Windows -> cpamp-native-v2_<tag>_windows_<arch>.zip (Unblock-File + .\cpampctl.ps1, no built-in service; windows/arm64 not yet hardware-verified)
└── Linux (uname -m in {x86_64, aarch64, arm64}) ?
    ├── No  -> STOP: unsupported Linux architecture
    └── Yes -> Is uname -m in {aarch64, arm64} and target == v2.0.0-beta.1 / beta.2 ?
        ├── Yes -> STOP: linux/arm64 requires v2.0.0-beta.3+
        └── No  -> Existing 1.x deployment to migrate?
            ├── 1.x Docker -> Verify supported v1.14.x (v1.14.10 recommended), CPA v8 (>= v8.0.55), and offline backup confirmed -> Option C
            ├── 1.x Native -> Verify v1.14.x, managed CPA v8, offline backup, and all paths outside /home|/root|/run/user -> Option D (cpampctl migrate-from-v1)
            └── No (Fresh install) -> Using Docker on this host?
                ├── No  -> Option D (Linux Native Package: linux_amd64 or linux_arm64 via cpampctl install)
                └── Yes -> Need a single host bind directory on local ext4/xfs/btrfs/zfs?
                    ├── Yes -> Option B (Host Bind Storage; supports full or slim)
                    └── No  -> Bundled CPA (recommended full) or External CPA (slim)?
                        ├── full -> Option A (docker-compose.v2-embedded.yml)
                        └── slim -> Use docker run with seakee/cpamp:<semver>, edit image: in docker-compose.yml, or use Option B
```

## 6. Controlled Execution Workflows

### Option A: Fresh Embedded Single Container (`full` Default)

The commands below use the published `v2.0.0-beta.1` release (`linux/amd64` + CPA `v8.0.55`); when deploying `v2.0.0-beta.3+` (dual-arch + CPA `v8.1.29`, with `v8.1.12` on `v2.0.0-beta.3`–`v2.0.0-beta.7`), replace `v2.0.0-beta.1` with the target `<tag>` (and likewise `2.0.0-beta.1` with `<semver>` for `slim`).
```bash
curl -fsSLO https://github.com/cpamp-hq/cpamp/releases/download/v2.0.0-beta.1/docker-compose.v2-embedded.yml
CPAMP_PUBLIC_ORIGIN="https://cpamp.example.com" \
  docker compose -f docker-compose.v2-embedded.yml up -d
docker compose -f docker-compose.v2-embedded.yml exec -u 10002:10002 cpamp cpamp initialize
```

- Replace `https://cpamp.example.com` with the confirmed `CPAMP_PUBLIC_ORIGIN`.
- Reminder: `docker-compose.v2-embedded.yml` pins `seakee/cpamp:2.0.0-beta.1-full` directly and does NOT interpolate `CPAMP_IMAGE`. For `slim`, use `docker run` with `seakee/cpamp:2.0.0-beta.1`, explicitly edit `image:` in `docker-compose.yml`, or switch to Option B.
- Stop immediately after `cpamp initialize` and output Section 7 Template A.

### Option B: Fresh Host Single-Directory Bind Storage

Valid only on a local Linux POSIX filesystem (`ext4`, `xfs`, `btrfs`, `zfs`; never NFS/SMB/NTFS/FAT/exFAT/9P/VirtioFS).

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

- For `slim`, change `--image` to `seakee/cpamp:2.0.0-beta.1`.
- If `prepare` preflight fails, stop and report the error—do not run `up -d`.
- Always pass `-f docker-compose.bind.yml --env-file .env.bind` on future Compose commands.
- Stop immediately after `cpamp initialize` and output Section 7 Template A.

### Option C: Controlled 1.x Docker to v2 Upgrade

Proceed only after Gate G2 is satisfied (supported `v1.14.x`, `v1.14.10` recommended; CPA `v8 >= v8.0.55`; offline backup of `data.key`, `usage.sqlite` + `-wal`/`-shm`, and `usage-archives/` confirmed). `bin/upgrade-cpamp-v2.sh` is self-contained and embeds `docker-compose.bind.yml` internally.

1. Download and review the script:

```bash
curl -fsSLO https://raw.githubusercontent.com/cpamp-hq/cpamp/v2.0.0-beta.1/bin/upgrade-cpamp-v2.sh
# Review upgrade-cpamp-v2.sh before executing
```

2. Step 1 (omit `mkdir` and `--target-data-dir` to keep Docker named volumes; **NEVER pass `--confirm` on first run**; on a non-TTY shell, the first run prints the read-only upgrade plan and exits `1` requesting confirmation, triggering **Gate G3**):

```bash
mkdir -p /var/lib/cpamp-v2-data
bash upgrade-cpamp-v2.sh \
  --image seakee/cpamp:2.0.0-beta.1-full \
  --public-origin https://cpamp.example.com \
  --state-dir /var/lib/cpamp-v2-upgrade \
  --target-data-dir /var/lib/cpamp-v2-data
```

3. Present the printed read-only upgrade plan to the human operator; **only after explicit approval at Gate G3**, type `UPGRADE` in an interactive TTY or re-run the exact same Step 1 command with `--confirm` in a non-TTY shell to proceed and obtain the `/.well-known/cpamp-bootstrap/ui` URL.
4. Pause immediately (**Gate G4**) and output Section 7 Template B with the printed `/.well-known/cpamp-bootstrap/ui` URL. **While the upgrade is unfinished, `/health` returning `503` is expected—do not treat it as a failure.**
5. Step 2 (optional, **only after browser activation completes for `--target-data-dir` and the human approves Gate G5**; run separately without Step 1 flags; on a non-TTY shell, preview the handoff plan without `--confirm` first, then re-run with `--confirm` after approval):

```bash
bash upgrade-cpamp-v2.sh \
  --state-dir /var/lib/cpamp-v2-upgrade \
  --handoff-compose
```

### Option D: Linux Native Package (`linux_amd64` & `linux_arm64`)

The example below uses the published `v2.0.0-beta.1` `linux_amd64` release; on `aarch64` / `arm64` hosts deploying `v2.0.0-beta.3+` (bundled CPA `v8.1.29`), substitute the target `<tag>` and `linux_arm64`.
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

- If remote or reverse-proxy access is required, write `CPAMP_PUBLIC_ORIGIN=<confirmed-origin>` to `/opt/cpamp/cpamp.env` (`root:root`, `0600`) and run `sudo systemctl restart cpamp.service` BEFORE running `initialize`. Behind a local reverse proxy, add `--http-addr 127.0.0.1:18317` to `cpampctl install` (default `0.0.0.0:18317`; persists `HTTP_ADDR` to both the systemd unit and `<home>/cpamp.env`).
- Stop immediately after `cpamp initialize` and output Section 7 Template A.

To **migrate an existing 1.x Native (`v1.14.x`) installation to v2 Native**, after verifying and extracting into `/opt/cpamp`, use `cpampctl migrate-from-v1` instead of `cpampctl install` or `cpamp initialize`: verify that 1.x data, optional `--from-cpa-dir`, target `--home`, target `USAGE_DATA_DIR`, and `CPAMP_RUN_DIR` are all outside `/home`, `/root`, and `/run/user` (`ProtectHome=true`), run the read-only dry-run without `--confirm` first, execute `--confirm` only after Gate G3 approval (run `sudo systemctl restart cpamp.service` if editing `/opt/cpamp/cpamp.env` afterward), then pause at Gate G4 using Section 7 Template B (`https://<public-origin>/.well-known/cpamp-bootstrap/ui`; clicking Activate sends `SIGUSR1` for same-PID `unix.Exec` into `cpamp.service`; always manage via `systemctl`, never `cpampctl start/stop/restart`):

```bash
# 1. Read-only dry-run (never pass --confirm before Gate G3 approval; add --from-home / --from-service / --from-data-dir / --from-cpa-dir if needed)
sudo /opt/cpamp/cpampctl migrate-from-v1 --public-origin https://cpamp.example.com

# 2. Execute after Gate G3 approval and confirmed offline 1.x backup
sudo /opt/cpamp/cpampctl migrate-from-v1 --public-origin https://cpamp.example.com --confirm
```

- Migration options: if the managed 1.x CPA `config.yaml` lacks `config-version: 8`, pass `--from-cpa-version <8.x>` (alias `--cpa-version`); for a separate 1.x CPA systemd unit pass `--from-cpa-service <unit>` (stopped and disabled during migration and restored on failure or rollback; otherwise a live 1.x CPA process causes refusal before staging); behind a local reverse proxy pass `--http-addr 127.0.0.1:18317` (persisted to both the systemd unit and `<home>/cpamp.env` `HTTP_ADDR`). The completion summary prints the listen address, an Nginx reference snippet when `--public-origin` is set, the `cpampctl access show` command, and the console `Accept: text/html` verification note.

- **macOS / Windows Native (`v2.0.0-beta.6+` only; do NOT run Linux commands above)**: macOS (`cpamp-native-v2_<tag>_darwin_<arch>.tar.gz`) uses `./cpampctl` (or `./cpampctl install` LaunchAgent) with `xattr -dr com.apple.quarantine <extracted-dir>` if blocked; Windows (`cpamp-native-v2_<tag>_windows_<arch>.zip`) uses `.\cpampctl.ps1` (no built-in Windows service; `windows/arm64` cross-compiled + PE/SHA-256 verified without native ARM64 hardware verification yet) with `Unblock-File` if blocked. Both restrict `migrate-from-v1` to 1.x Manager data only (`--from-cpa-dir`, CPA version/service options, and `--external-cpa-url` rejected) and disable online slot/CPA updates. See [Native Packages](https://cpamp-docs.seakee.dev/next/en/deployment/native.html).

## 7. Human Handoff Protocol (Required Output Templates)

### Template A: Fresh Deployment Handoff

```text
[HUMAN ACTION REQUIRED — Fresh Browser Claim]
1. Open this complete claim URL in your browser (including #handoff=...; do not paste it into logs or screenshots):
   <CPAMP_PUBLIC_ORIGIN><printed /.well-known/cpamp-bootstrap/ui#handoff=...>
2. Set and safely store your CPAMP Admin Key.
3. Confirm or customize your Control Base Path and Managed Inference Base Path.
4. Select your CPA mode (New Managed / Adopt / External). For New Managed, copy and store the one-time Client Key displayed on the completion page.
5. Reply "Browser setup complete" when finished so I can run read-only prefix and acceptance verification.
```

### Template B: 1.x to v2 Upgrade Handoff

```text
[HUMAN ACTION REQUIRED — 1.x Upgrade Browser Wizard]
1. Open the Upgrade UI URL printed by the script:
   <printed /.well-known/cpamp-bootstrap/ui URL>
2. Sign in with your ORIGINAL 1.x Manager Admin Key (NOT the CPA Management Key).
3. Review and confirm any history gaps, choose your CPA mode (Managed / External), and commit access prefixes.
4. Run upgrade verification and click "Activate v2 and restart". (Note: /health returning 503 before activation is expected.)
5. Reply "Upgrade activated" when finished so I can assist with prefix verification, acceptance checks, or optional --handoff-compose.
```

## 8. Post-Setup Verification & Prefix Recovery

Once the human confirms browser setup or activation is complete, run read-only verification:

1. Inspect committed access prefixes (prints no secrets):

```bash
# Option A (Embedded Compose):
docker compose -f docker-compose.v2-embedded.yml exec -u 10002:10002 cpamp cpamp access show

# Option B (Host Bind Compose):
docker compose -f docker-compose.bind.yml --env-file .env.bind exec -u 10002:10002 cpamp cpamp access show

# Option D (Linux Native Package):
sudo /opt/cpamp/cpampctl access show
```

`cpampctl access show` reads the instance unit and `<home>/cpamp.env` and supplies `CPAMP_INGRESS_CONTROL_URL` automatically (default `http://127.0.0.1:18320`); on macOS / Windows run `bin/cpamp access show` as the current user inside the extracted dir. `cpamp access show` supports `--ingress-control-url URL` or `CPAMP_INGRESS_CONTROL_ADDR`, and probes the Docker (`127.0.0.1:9082`) and Native (`127.0.0.1:18320`) loopback control listeners by default.

2. Acceptance criteria:
   - `/management.html` returning **`404`** is expected on v2 Full Mode.
   - `/health` returning **`503`** during an unfinished upgrade is expected; it turns `200` after activation.
   - **Console entry**: the console returns HTML only when `Accept: text/html` is sent (`curl -sI -H 'Accept: text/html' <origin><control-prefix>` returns **`200`**; a probe without it returns `404` by design).
   - **Managed mode**: requesting `<origin><inference-prefix>/v1/models` with a valid Client Key must return **`200`**; with a wrong key it must return **`401`**.
   - **External mode**: test `<cpa-host>/v1/models` directly.

```bash
# Console entry check: include Accept: text/html (a probe without it returns 404 by design)
curl -sI -H 'Accept: text/html' "<origin><control-prefix>"

# Managed mode check (never echo real Client Keys into logs)
curl -sS -o /dev/null -w '%{http_code}\n' \
  -H "Authorization: Bearer <client-key>" \
  "<origin><inference-prefix>/v1/models"
curl -sS -o /dev/null -w '%{http_code}\n' \
  -H "Authorization: Bearer invalid-key" \
  "<origin><inference-prefix>/v1/models"

# External mode check
curl -sS -o /dev/null -w '%{http_code}\n' \
  -H "Authorization: Bearer <client-key>" \
  "<cpa-host>/v1/models"
```

## 9. Rollback Protocol (Option C)

Run only when the human explicitly authorizes returning to 1.x at **Gate G5** (on a non-TTY shell, preview without `--confirm` first, then re-run with `--confirm` only after explicit approval):

```bash
bash upgrade-cpamp-v2.sh \
  --state-dir /var/lib/cpamp-v2-upgrade \
  --rollback
```

- Pass `--confirm-v2-removed` ONLY if a post-handoff Compose container was already manually removed after inspection and no other container holds the directory.
- Rollback stops the v2 target and restarts only the 1.x containers that were running prior to the upgrade. v2 data and backups are retained for diagnosis; writes made in v2 are NOT copied back to 1.x.
- **1.x Native rollback (Option D)**: Run `sudo /opt/cpamp/cpampctl migrate-from-v1 --rollback` only after explicit Gate G5 authorization; it stops and disables `cpamp.service` and restores the recorded 1.x service without touching 1.x data.
- **Failed Beta.1 / Beta.2 upgrades & large-store budgets**: if an earlier `v2.0.0-beta.1` / `beta.2` upgrade failed mid-`cpa-import` after rotating destination OAuth refresh tokens, use the explicit rollback flow above to keep 1.x untouched and retry from a clean target on `v2.0.0-beta.3+` (which checkpoints settled items in `AdoptionSummary`, aligns with CPA `v8.1.29` (`v8.1.12` on `v2.0.0-beta.3`–`v2.0.0-beta.7`), scales large-SQLite verification snapshots up to `20s`, and reuses snapshots while DB/WAL/SHM identities remain unchanged).

## 10. Official Reference Links

- [AI Agent Deployment & Upgrade Playbook (v2 Beta)](https://cpamp-docs.seakee.dev/next/en/deployment/agent-playbook.html)
- [v2 Docker Installation](https://cpamp-docs.seakee.dev/next/en/deployment/docker.html)
- [Host Bind Storage for Docker](https://cpamp-docs.seakee.dev/next/en/deployment/host-bind-storage.html)
- [Native Packages](https://cpamp-docs.seakee.dev/next/en/deployment/native.html)
- [Upgrade and Rollback](https://cpamp-docs.seakee.dev/next/en/operations/update.html)
- [Backup and Restore](https://cpamp-docs.seakee.dev/next/en/operations/backup.html)
- [Reverse Proxy](https://cpamp-docs.seakee.dev/next/en/deployment/reverse-proxy.html)
- [GitHub Release v2.0.0-beta.1](https://github.com/cpamp-hq/cpamp/releases/tag/v2.0.0-beta.1)
- [GitHub Releases (including newer dual-arch Beta releases)](https://github.com/cpamp-hq/cpamp/releases)
