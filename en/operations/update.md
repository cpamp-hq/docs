# Upgrade CPAMP

## v2 Beta: upgrade from 1.x, not an in-place image change

::: warning Supported sources, stop conditions, and verification scope
- **Supported sources are proven v1.14.x installations**: the preflight admits a source only after checking both the physical schema and the semantic profile of the 1.x data (history, pricing, coverage, identity, and related domains). It does not require the exact `v1.14.10` patch, and it does not make every 1.x release eligible. Older 1.x installations must first be upgraded inside their original deployment to a supported v1.14.x release and verified. An unknown source patch stays unknown; `--source-version` is only a truthful declaration and never turns an incompatible format into a compatible one.
- **CPA support is the v8 major only** (`8.0.0` and later 8.x; 7.x and 9+ are refused, and future major versions are not promised). A current `v2` (`v2.0.0-beta.3+`) `full` image bundles the official pinned `v8.1.29` (`v8.0.55` on historical `v2.0.0-beta.1` / `beta.2`, `v8.1.12` on `v2.0.0-beta.3`–`v2.0.0-beta.7`); Managed import requires the original 1.x managed CPA to already be CPA v8 (`>= v8.0.55`; below v8, upgrade it inside the 1.x stack and verify before stopping); External requires a CPA that is already v8 and serves a v8 configuration document.
- **Structurally unsupported or unsafe-to-classify sources, configuration, and encrypted paths are refused before any stop**: for example an old Manager using external `CPA_MANAGER_CONFIG`, an external data-key secret or a `config.json` mount, data paths that cannot be classified safely, nested source mounts, multiple different published ports, or `host`/`none` networking; a refusal does not stop the old service. The source data's own schema/profile is judged by the offline preflight after the stop; an incompatible source is never written into the target, the original data is unchanged, and recovery or an explicit rollback uses the same `--state-dir` after correction.
- The Docker upgrade flow on this page targets the **v2 Beta prerelease channel**. Always take a complete offline backup first and verify your rollback plan before touching critical production instances. If you want an AI agent to run the upgrade, follow the guardrails in the [AI Agent Deployment and Upgrade Playbook](../deployment/agent-playbook.md).
:::

Default Docker upgrades no longer require assembling one-shot CLI commands by hand. Run `bin/upgrade-cpamp-v2.sh` from the same v2 source version: it discovers the source, takes the backup, copies in, reconciles, and creates the separate target, then the browser completes the CPA and access-route decisions. The old multi-command `run`/`cpa-import`/`verify`/ownership-correction loop remains only as the advanced CLI path (see the CLI engine below), not the normal Docker flow. For `full`/`slim` image capabilities, see [v2 Docker Installation](../deployment/docker.md); for Linux (`linux/amd64` and `linux/arm64`) Native 1.x → v2 migration, use the built-in guided command in [Linux Native 1.x → v2 guided migration](#linux-native-1x-v2-guided-migration) below.

### Step 1: prepare the script, image, and an isolated state directory

1. **Pin an exact v2 image**: `--image` must be a full reference to an actual v2 release, for example the slim `seakee/cpamp:2.0.0-beta.1`, the full `seakee/cpamp:2.0.0-beta.1-full`, or a full reference with `@sha256:<digest>` (note: `v2.0.0-beta.1` / `beta.2` were `linux/amd64`-only with bundled CPA `v8.0.55`; `linux/arm64` and bundled CPA `v8.1.29` require `v2.0.0-beta.3+` (`v2.0.0-beta.3`–`v2.0.0-beta.7` bundled `v8.1.12`)). Mutable tags such as `latest`, `slim`, and `full` are refused; the script also checks the image's OCI version and 40-character revision, so a locally built image without those labels cannot be the target. Whether that version is published is covered by [Release Assets and Gates](../reference/releases.md).
2. **Obtain and review the script**: `bin/upgrade-cpamp-v2.sh` is a single self-contained script (it embeds the `docker-compose.bind.yml` template internally). On a Docker host without a local checkout, download it directly from an exact release tag (for example `curl -fsSLO https://raw.githubusercontent.com/cpamp-hq/cpamp/v2.0.0-beta.1/bin/upgrade-cpamp-v2.sh`), or extract it from git (`git show v2.0.0-beta.1:bin/upgrade-cpamp-v2.sh > upgrade-cpamp-v2.sh`). Review the saved local file before running it. For all standalone v2 scripts, see [Script Deployment and Upgrade](../deployment/installer.md).
3. **Choose an isolated state directory**: `--state-dir` holds the operation manifest (no credentials). It must be outside the original Manager data and CPA configuration/authentication directories, and it must not resolve into them through symlinks, VM shared aliases, or the current working directory; the default is `.cpamp-v2-<Manager ID prefix>` under the current directory. The script refuses overlapping paths before creating anything.
4. **Keep source data read-only**: the script retains the original 1.x containers and does not change their data, configuration, or authentication files. By default it creates separate `/data`, `/runtime`, and backup volumes; or [upgrade directly to a host directory](#host-bind-upgrade). Keep an additional copy of the original data as described in [Backup](./backup.md).

### Step 2: run the script on the Docker host

The command below is a template: replace every angle-bracket placeholder and do not copy the example values literally.

```bash
bash upgrade-cpamp-v2.sh \
  --image '<full-v2-image-reference: fixed-version-tag-or-@sha256-digest>' \
  --manager '<old-Manager-name-or-ID>' \
  --cpa '<associated-CPA-name-or-ID>' \
  --cpa-version '<actual-CPA-v8-release>' \
  --source-version '<actual-v1.14.x-release>' \
  --mode managed \
  --state-dir '/absolute/isolated-state-directory'
```

Do not add `--confirm` on the first run (you can also pass `--plan-only` first for a read-only metadata preview without pulling images, stopping containers, creating state directories, or saving approval). The script inspects the source and mounts read-only, then prints the objects it will stop, the backup, target volumes, published endpoint, origin, networks, and CPA impact. After checking the plan, type `UPGRADE` to confirm stopping the original Manager; in `--mode managed`, the script then asks for a separate `STOP-CPA-IMPORT` confirmation that the CPA is exclusively owned and may be stopped and imported. For non-interactive runs, `--mode external` requires only `--confirm`, whereas `--mode managed` requires both `--confirm` and `--authorize-cpa-stop-import` (omitting the latter fails closed before pulling or stopping); `--confirm` only skips the interactive prompt and does not mean the script checked the plan for you.

- Without `--manager`, the script accepts only a unique old Compose Manager (the `cpa-manager-plus` service); without `--cpa`, it looks for the associated CPA in the same Compose project, and asks for an explicit choice when no unique object exists. The old Manager's data directory must sit on one exact mount together with `usage.sqlite`/`data.key`; do not work around it by mounting a broad host parent.
- `--mode managed` (the default when both the source CPA's configuration and authentication mounts are available) stops only the selected old Manager and the separately authorized associated old CPA (resuming a legacy state directory without a recorded CPA authorization marker before the target container is created — `prepared` through `reconciled` — requires explicit authorization before stopping or creating the target with CPA mounts; already-created/deployed targets and `--rollback` are unaffected. `cpa_stop_import_authorized` is a forward-only manifest key: newer scripts read legacy manifests, but older scripts reject unknown keys, so retain the same or a newer `upgrade-cpamp-v2.sh` revision for resume/rollback and do not manually edit the manifest). `--mode external` stops only the old Manager, leaves the old CPA running, and rejects `--authorize-cpa-stop-import`. Old containers are never deleted, and original data is never modified.
- When `--source-version`/`--cpa-version` are omitted, the script and engine decide from image tags, OCI versions, and actual evidence; a version that cannot be proven stays unknown. Declare them truthfully when needed; they are not overrides for the format or version gates.
- Other optional flags: `--source-mount` (the old Manager's data mount destination), `--network` (an existing Docker network that reaches the external CPA), `--public-host`/`--public-origin` (see below), and `--scratch-dir <dir>` (place temporary upgrade scratch snapshots on another filesystem or mount; validated before `--confirm` and before stopping 1.x to reject symlinks, non-directory paths, and overlaps with source, target, state, or CPA mounts; incompatible with `--rollback`). The script never exposes the Docker socket to the web UI or Manager and never recursively changes ownership of the source or runtime trees. The Manager stays `10002`; only a transient restricted root worker performs the fixed target-ownership repair.
- If reconciliation needs historical decisions, the script still prints the Upgrade-only UI address. Those acknowledgements must be made item by item in the browser; the script never accepts gaps silently.

### Step 3: complete CPA and access routes in the browser

Open the Upgrade UI address the script prints, and sign in with the **original Manager administrator key** (not a CPA Management Key). While the upgrade is unfinished, the script prints the fixed bootstrap surface `/.well-known/cpamp-bootstrap/ui`, which its local probe gets `200` from; do not assume the root path `/` opens the upgrade page, and do not rewrite the address by hand. Identity comes from the copied original store, so the existing administrator key is retained and no new key is created. While the upgrade is unfinished, `/health` may return `503`; that is expected, so do not use `/health` to judge failure.

1. **Read-only preflight and history confirmation**: confirm the listed historical days and any parity gaps. Accepting a gap only records that you know about it; it does not restore deleted events. When mismatch dates exceed the single-page display cap (366 days) and the list is truncated, review the complete reconciliation report first and then explicitly check the option to confirm all historical mismatch dates in the wizard before continuing.
2. **Choose the CPA target**: select "Managed CPA · Recommended" to import the source CPA, or "External CPA · Alternate" to connect an independently reachable CPA explicitly. Managed requires an **explicit** choice of "Keep plugins disabled (recommended)" or "Enable plugins"; plugins may run privileged capabilities. A `full` image already has the engine; `slim` first prepares the official pinned CPA artifact in the wizard (download or upload with digest verification).
3. **Access prefixes**: Managed configures the control entry and an independent inference prefix (two independent 16-character random prefixes by default, each customizable; sharing requires an explicit toggle). External configures the control prefix only; model inference still connects directly to the external CPA. Do not treat installation/bootstrap endpoints or management APIs (for example `/.well-known/cpamp-bootstrap`, `<control-prefix>/api/v2/*`) as model APIs; model traffic uses only the inference prefix or the external CPA address.
4. **Complete upgrade verification**: "Run the verification" is the only completion gate. After it passes, select "Activate v2 and restart" so the controlled container restart makes the committed routes effective.
5. **Final acceptance**: open the canonical console `<origin><control-prefix>` (no `/ui` suffix; management API at `<control-prefix>/api/v2/*`) and sign in with the original administrator key. For Managed, request `<origin><inference-prefix>/v1/models` with the correct Client Key and expect `200`; a wrong key must return `401`. For External, verify the external CPA model endpoint directly. Do not run normal migration terminal commands afterwards (`cpa-import`/`verify`/ownership correction or repeated `docker compose up`); for recovery, return to the script with the same `--state-dir`.

Copy access details without keys from the completion page. To recover only a forgotten prefix, run [`cpamp access show`](../deployment/docker.md#recover-a-forgotten-access-prefix) in the target v2 container. This does not require rerunning the upgrade or keeping the original `--state-dir`.

### Step 4: recovery, re-run, and explicit rollback

Recovery means re-running the script with the same `--state-dir`. The script binds the original Manager/CPA identities, image, volumes, mounts, and origin; conflicting flags are refused rather than overwritten. A completed operation is not migrated again; the script never rolls back automatically and never pretends a lossless return is possible after v2 writes. After completion and activation, a rerun prints `<origin><committed-control-prefix>`. Open it as printed: do not append `/ui` or return to the retired `/.well-known/cpamp-bootstrap/ui`.

```bash
bash upgrade-cpamp-v2.sh --state-dir '/absolute/isolated-state-directory'
bash upgrade-cpamp-v2.sh --state-dir '/absolute/isolated-state-directory' --rollback
```

`--rollback` is explicit: the script first checks the source identity, the verified target, and the three operation volumes, then stops that target and restarts only the old containers that were actually running before the upgrade. It does **not** migrate v2 writes back to 1.x. The v2 data, backup, and runtime volumes are retained for diagnosis and printed again. Do not continue the same operation after a rollback; a new upgrade must re-evaluate the source.


### Upgrade directly to a host directory {#host-bind-upgrade}

Named volumes are still the default. To use [single-directory host bind storage](../deployment/host-bind-storage.md), add `--target-data-dir` to the Step 2 command. This replaces the new target data and runtime volumes with one bind at `/data`; the separate operation backup volume still exists. Use an existing, empty, non-symlink directory on a supported local Linux filesystem. It must not overlap `--state-dir` or source Manager/CPA mounts. The script runs `cpamp-launcher storage-check --require-empty` in the pinned image **before** stopping 1.x. If the check fails, fix the target or keep the named-volume default. Do not prepare a storage ID in advance: the upgrade initializes and pins `CPAMP_STORAGE_ID` itself.

Set `CPAMP_IMAGE` to an exact released v2 reference as in Step 1. This example uses source discovery; add the Step 2 source, network and public-origin flags as needed.

```bash
mkdir -p /srv/cpamp/data
bash bin/upgrade-cpamp-v2.sh \
  --image "$CPAMP_IMAGE" \
  --target-data-dir /srv/cpamp/data \
  --state-dir /srv/cpamp/upgrade-state
```

Complete reconciliation, activation, and verification in the Upgrade UI as in Step 3. Then hand the running v2 instance off to the `cpamp` service in `docker-compose.bind.yml` using the **same** state directory:

```bash
bash bin/upgrade-cpamp-v2.sh --state-dir /srv/cpamp/upgrade-state --handoff-compose
```

Optional handoff flags: `--compose-file PATH`, `--compose-project NAME`, and `--handoff-env-file PATH`. The script writes the Compose environment and override, validates the rendered project before stopping the temporary upgrade container, and verifies the replacement before retiring it. Save the printed Compose invocation and keep the state directory, env file, and override. Do not run a separate `docker compose up` with the same bind path. If interrupted, repeat `--handoff-compose` with the same state directory to resume from the recorded checkpoint.

To return to 1.x before or after handoff, use the explicit rollback:

```bash
bash bin/upgrade-cpamp-v2.sh --state-dir /srv/cpamp/upgrade-state --rollback
```

Rollback verifies and stops the v2 service before restarting the original 1.x containers. If Compose recreated the service, the replacement must match the recorded operation, project and bind mount. If the handed-off service was removed entirely, verify the removal before retrying with `--rollback --confirm-v2-removed`; this does not override inspection failures or allow 1.x to restart while another container holds the directory. Rollback retains the v2 directory and backup and does not copy v2 writes back to 1.x.

### When 1.x data was mounted directly into `/data`

The 1.x lock files and `data.key` are owned by `0:0`, while the v2 Manager runs as `10002:10002`. Mounting the original 1.x volume directly into v2 at `/data` is unsupported: v2 stops on the read-only bootstrap page and reports `source_ownership_unavailable`, leaving the original database and key untouched.

- **Correct recovery**: stop that manually mounted container, leave the original 1.x container and volume untouched, and upgrade the original Manager with `bin/upgrade-cpamp-v2.sh` from the same version. The script reads the original volume through a read-only source mount and a transient restricted worker, so the original file ownership does not need to change.
- Do **not** run `chown` by hand on the original 1.x data, `/data`, or `/data/runtime`, and do not re-initialize the original installation or delete lock files to force the page open. If the standard flow cannot be restored, keep the original data unchanged and inspect the original deployment on its host.

### Public origin and External network boundaries

- When access goes through a controlled TLS reverse proxy or a remote Docker daemon, declare the fixed http(s) origin the browser uses with `--public-origin 'https://<your-actual-origin>'` (or `CPAMP_PUBLIC_ORIGIN`; conflicting values are refused). The origin is persisted and bound to the target container environment; `--public-host` only shapes a displayed address and is not TLS authority. The server never trusts a spoofable `X-Forwarded-Proto`, so do not infer HTTPS or the origin from that header.
- External sets the control prefix only, and model inference still connects directly to the externally operated CPA. If preparation used `--mode managed`, the script stopped the original CPA; switching to External then requires a separately running and reachable CPA, because the upgrade page cannot start Docker containers.
- The External address must be reachable from both the target container and the actual clients. Across Docker networks, attach an existing network with `--network`; do not assume a Docker-internal DNS name resolves outside its network or on the host.

### Linux Native 1.x → v2 guided migration (`cpampctl migrate-from-v1`) {#linux-native-1x-v2-guided-migration}

Linux (`linux/amd64` and `linux/arm64`) native deployments (`v1.14.x`) no longer need manual multi-step CLI assembly either. After verifying and extracting the architecture-matched `cpamp-native-v2_<ver>_linux_amd64.tar.gz` or `cpamp-native-v2_<ver>_linux_arm64.tar.gz` (`linux_arm64` arrives from `v2.0.0-beta.3+`) into `/opt/cpamp` (or extracting outside `/opt/cpamp` and running `./cpampctl migrate-from-v1 --home /opt/cpamp` to stage files into `--home`), run `cpampctl migrate-from-v1` for guided migration; see [Native Packages](../deployment/native.md#migrate-from-v1) for package layout and service details.

- **Root & `ProtectHome=true` rule**: `--confirm` and `--rollback` must run as root via `sudo` (using `sudo` for the dry-run is also recommended). Because `cpamp.service` sets `ProtectHome=true`, 1.x data (`--from-data-dir` or auto-detected), optional 1.x CPA (`--from-cpa-dir` or `<from-home>/cpa`), target `--home`, target `USAGE_DATA_DIR`, and `CPAMP_RUN_DIR` must **not** reside under `/home`, `/root`, or `/run/user`; `migrate-from-v1` fails closed before stopping 1.x if any do.
- **Empty target & CPA v8 requirement**: target `USAGE_DATA_DIR` (defaults to `<home>/data`) must be empty and non-overlapping with 1.x directories or `--state-dir`, with no symlinks on source, target, or CPA ancestors. Any managed 1.x CPA must already be upgraded to **CPA v8** before stopping (`v8.1.29` recommended; pass `--from-cpa-dir <v1-cpa-dir>` if located outside `<from-home>/cpa`). When 1.x CPA `config.yaml` uses the unversioned v7 layout without `config-version: 8`, pass `--from-cpa-version <8.x>` (alias `--cpa-version`) to confirm the CPA v8 release (`v8.0.0+`); the value is written to `<home>/cpamp.env` as `CPAMP_UPGRADE_CPA_VERSION`, and other `config-version` values are refused. If 1.x CPA runs under a separate systemd unit, pass `--from-cpa-service <unit>` so migration stops and disables it and restores it on failure or `--rollback`; otherwise any live 1.x CPA process still referencing `--from-cpa-dir` causes refusal before staging migration.
- **Listen address & common options**: `--http-addr <ADDR>` sets the public Ingress listen address (default `0.0.0.0:18317`) and persists `HTTP_ADDR` to both the systemd unit and `<home>/cpamp.env`; use `--http-addr 127.0.0.1:18317` when fronting with a local reverse proxy. Other common options are `--source-version <v1.14.x>` (default `v1.14.10`), `--state-dir <dir>` (default `/var/lib/cpamp-v2-upgrade`), `--service-name <unit>` (default `cpamp.service`), and `--scratch-dir <dir>` (temporary scratch offload for large stores).

```bash
# 1. Read-only dry-run: inspect 1.x unit/env/data/CPA and print the exact plan without stopping 1.x
sudo /opt/cpamp/cpampctl migrate-from-v1 \
  --from-home <v1-home> \
  --from-service <v1-unit> \
  --public-origin https://cpamp.example.com

# 2. Execute migration after plan review and offline backup (add --from-data-dir / --from-cpa-dir / --home / --state-dir as needed)
sudo /opt/cpamp/cpampctl migrate-from-v1 \
  --from-home <v1-home> \
  --from-service <v1-unit> \
  --public-origin https://cpamp.example.com \
  --confirm
```

1. `--confirm` stops the 1.x service, runs `upgrade preflight` -> `upgrade run` -> `upgrade reconcile`, **preserves 1.x data byte-for-byte untouched**, writes a `0600` migration manifest in `--state-dir` (default `/var/lib/cpamp-v2-upgrade`) and `<home>/cpamp.env` (`0600`) with `CPAMP_UPGRADE_*` (including optional `CPAMP_UPGRADE_CPA_VERSION`, `CPAMP_PUBLIC_ORIGIN`, and `HTTP_ADDR`), then installs and starts `cpamp.service` with `upgrade-worker` enabled (do not run `cpamp initialize`).
2. To set or update `CPAMP_PUBLIC_ORIGIN` afterward, edit `/opt/cpamp/cpamp.env` (preserving `0600` and existing entries) and run `sudo systemctl restart cpamp.service`. Then open `https://<public-origin>/.well-known/cpamp-bootstrap/ui`, sign in with your **original 1.x Manager Admin Key**, finish reconciliation acknowledgements, CPA and prefix setup, and verification, and click **Activate**.
3. **Linux Native in-place activation**: clicking Activate sends `SIGUSR1` from `upgrade-worker` to `cpamp-launcher`, triggering an orderly drain and **same-PID in-place `unix.Exec`** directly into normal v2 operation under `cpamp.service` (`Restart=on-failure`) while automatically stripping `CPAMP_UPGRADE_*`. Always use `sudo systemctl stop/start/restart cpamp.service` afterward; never run `cpampctl start/stop/restart` to bypass `systemd`.
4. **Post-activation verification**: `sudo /opt/cpamp/cpampctl access show` reads the instance unit and `<home>/cpamp.env` and supplies `CPAMP_INGRESS_CONTROL_URL` automatically (default `http://127.0.0.1:18320`); `bin/cpamp access show --ingress-control-url URL` or `CPAMP_INGRESS_CONTROL_ADDR` also works directly. By default `cpamp access show` probes the Docker (`127.0.0.1:9082`) and Native (`127.0.0.1:18320`) loopback control listeners in order (an explicit control address does not fall back). Console verification requires `Accept: text/html` (for example `curl -sI -H 'Accept: text/html' https://<public-origin>/<control-prefix>`); a probe without it returns 404 by design. The migration completion summary also prints the listen address, an Nginx reference snippet when `--public-origin` is set, and this verification note.
5. **Explicit rollback**: before activation or when aborting migration, run the command below to stop and disable `cpamp.service` and restore/start the recorded 1.x service and any `--from-cpa-service` 1.x CPA service without touching 1.x data (retaining the v2 directory and backup bundle for diagnostics; pass `--state-dir` if customized):

```bash
sudo /opt/cpamp/cpampctl migrate-from-v1 --rollback
```

#### macOS and Windows Native 1.x → v2 migration boundaries (Manager data only)

Starting with `v2.0.0-beta.6+`, macOS (`darwin/amd64`, `darwin/arm64`) and Windows (`windows/amd64`, `windows/arm64`) Native packages also bundle `migrate-from-v1` under a single-user non-root model (no `sudo` or Linux `ProtectHome=true` restriction), subject to the following boundaries:

- **Manager data only**: `migrate-from-v1` on macOS and Windows currently migrates **1.x Manager data only** and rejects `--from-cpa-dir`, CPA version/service options (`--from-cpa-version`/`--cpa-version`, `--from-cpa-service`), and `--external-cpa-url`. After migrating Manager data, initialize the package's bundled official CPA `v8.1.29` or connect an External CPA in the Upgrade UI.
- **macOS (`./cpampctl`)**: clear quarantine with `xattr -dr com.apple.quarantine <extracted-dir>` if Gatekeeper blocks; run read-only `--dry-run` first (accepts `--from-home <1.x-dir>` or `--from-dir <1.x-dir>`), then re-run with `--confirm` (optional `--home <v2-dir>`, `--scratch-dir <dir>`).

```bash
./cpampctl migrate-from-v1 --from-home <1.x-dir> --dry-run
./cpampctl migrate-from-v1 --from-home <1.x-dir> --confirm
```

- **Windows (`.\cpampctl.ps1`)**: unblock with `Unblock-File <archive.zip>` (or `Get-ChildItem -Recurse <dir> | Unblock-File`) if SmartScreen blocks; preview with `--dry-run` first, then re-run with `--confirm` (optional `--scratch-dir <dir>`).

```powershell
.\cpampctl.ps1 migrate-from-v1 --from-dir <1.x-dir> --dry-run
.\cpampctl.ps1 migrate-from-v1 --from-dir <1.x-dir> --confirm
```

### CLI engine (advanced manual path)

`bin/upgrade-cpamp-v2.sh` covers Docker deployments only, and standard Linux Native deployments should use `cpampctl migrate-from-v1` above. Invoke the low-level CLI upgrade engine directly only for custom layouts or manual step-by-step control (these steps are self-contained):

1. Stop the old 1.x Manager, the CPA to be imported, and the target Native launcher/systemd stack. Use the original 1.x absolute data directory as `--legacy` and the new package's absolute `data/` as the target; run `preflight --target-dir ...` → `run --target ...` → `reconcile --target ...` offline. `--target-dir` belongs to `preflight` only; a custom backup directory can be passed via `--bundle` on `preflight`, `run`, and `reconcile` (so per-filesystem disk preflight accounts for the backup mount accurately) and the same path as `--backup` on `rollback --prepare/--verify`. If host `TMPDIR` is tight on space or points inside `--legacy`, `--target`, or `--backup`, pass an explicit `--scratch-dir <dir>` on `preflight`, `run`, `reconcile`, `cpa-import`, `external-connect`, `verify`, `status`, or `rollback --prepare/--verify` to override `TMPDIR` (overlap checks against source, target, and backup roots still apply).
2. For External, run `external-connect` with a private host credential file, synchronize `store-cpa-connection` when needed, and run `verify` offline. For Managed, start the configured Native launcher/systemd service after reconciliation succeeds while public traffic stays isolated; the Manager remains read-only and releases its lock until the upgrade completes, and the Runtime Supervisor must be running. Run `cpa-import --legacy <old-dir> --target <new-data-dir> --cpa-dir <old-CPA-dir> --cpa-auth-dir <old-CPA-auth-dir> --cpa-version <actual-CPA-v8-release> --plugins false`, pointing the actual `CPAMP_RUNTIME_URL` and `CPAMP_RUNTIME_TOKEN_FILE` at the running Supervisor (Native defaults are `http://127.0.0.1:18318` and `<package-root>/run/runtime-token`, not Docker's `9081` and `/data/runtime-secret/token`); `cpa-import` also needs `CPA_UPSTREAM_URL` or `--destination-url`. Then run `verify --legacy ... --target ... --control-base-path '/<control-prefix>' --inference-base-path '/<inference-prefix>'` (omit the inference prefix for External).
3. Run `verify` only while the Supervisor and the Managed CPA are running and Ready. After `status --db-path <new-data-dir>/usage.sqlite --json` reports the `complete` stage, restart the Native service and restore traffic, then open the control entry submitted during the upgrade; for Managed, also prove model requests through the inference prefix.
4. Before a Native rollback, stop the entire target stack, including the public Ingress. `rollback --prepare` generates a **Docker Compose plan, not a systemd service plan**, so do not apply it to a Native service. When generating the plan, bind `--volume` to the original absolute source directory and pass the real `--manager-addr` (default `127.0.0.1:18319`). Restore the exact original 1.x binary, service, and data independently, verify the actual binary, data path, and the plan's dedicated port, then run the planned `rollback --verify ... --status-url http://127.0.0.1:18318/health --manager-addr 127.0.0.1:18319` on the host. The CLI's health identity and data checks cannot replace the Native binary/service identity check; do not use the container-only `host.docker.internal`.

| Report/exit code | Action |
| --- | --- |
| `0` | The current step succeeded; still check the stage, because it does not mean every step is complete |
| `1` | Blocked, refused, or awaiting a decision: read the report and stop advancing automatically |
| `2` | Usage, environment, or retryable error: remove the cause and retry |
| `upgrade_source_version_unsupported` | Check whether the source belongs to the proven v1.14.x family/profile; `--source-version` only declares the actual release and cannot override the format decision. When non-official tables (such as third-party or custom FTS tables) block preflight, the Upgrade UI, CLI, and `cpampctl` list the exact bounded, sanitized table names (`unexpectedTables`) so you can inspect or clean them on a backup copy before retrying |
| `upgrade_disk_insufficient` | Concurrent per-filesystem stage-peak space is insufficient across target, backup (`--bundle`), and temporary scratch (`--scratch-dir` / `TMPDIR`); free space on the reported filesystem or offload scratch to another mount via `--scratch-dir <dir>` |
| `upgrade_cpa_version_unsupported` / `upgrade_cpa_version_required` / `external_cpa_version_unsupported` | CPA must be the v8 major (`8.0.0` and later, 9+ refused); a Managed source must already be CPA v8 inside the 1.x stack, and External must serve a v8 configuration document; when image tags cannot prove it, declare the actual `--cpa-version` |
| `upgrade_source_busy` / `upgrade_store_locked` / `upgrade_target_locked` / `upgrade_cpa_source_locked` | Genuine `flock` lock contention (`EAGAIN`/`EWOULDBLOCK`, or missing source lock during `cpa-import` so stopped state cannot be proved): stop the live source/target Manager or managed CPA; never delete lock files |
| `upgrade_store_permission_denied` / `upgrade_store_lock_invalid` / `upgrade_store_lock_failed` / `upgrade_source_unreadable` / `upgrade_source_symlinked` / `upgrade_source_lock_unavailable` | Non-contention filesystem permission (`EACCES`/`EPERM`), symlink or hardlink validation failure, read-only mount (`EROFS`), missing path, or unsupported locking: fix directory permissions (preserve `01771` and `0:10002` on `/data`), remove symlinks, or adjust mount options directly—do not misdiagnose as "Manager is running" |
| `upgrade_cpa_import_credential_conflict` (`reason=identity_conflict`) | Destination already contains a credential for a different account under the same filename: fails closed without overwriting; inspect and resolve the conflicting destination credential before retrying |
| `upgrade_cpa_import_verify_failed` (`reason=destination_refresh_token_diverged` / `verify_mismatch`) | An unsettled destination file holds a diverged `refresh_token` without an in-run acknowledged upload to an absent filename, or post-upload read-back/schema validation failed: fails closed without blind overwrite; inspect or re-authorize the affected credential before retrying |
| `upgrade_source_changed` | The source is still changing; stop all writers and re-evaluate the source and backup |
| `upgrade_worker_unavailable` | Keep the upgrade page and read the status again; for Docker recovery, re-run the script with the same `--state-dir` instead of re-initializing |
| `source_ownership_unavailable` (`/.well-known/cpamp-bootstrap`) | The original 1.x volume was mounted directly into v2 at `/data`: stop that container, keep the original volume, and use the `bin/upgrade-cpamp-v2.sh` standard flow; do not change the original data ownership or re-initialize. When bootstrap discovery itself fails to confirm source status, the page surfaces a bounded, body-free HTTP status or protocol failure category (for example proxy redirect, non-JSON response, or network error) to aid reverse-proxy troubleshooting |

### Cross-UID lock compatibility under `fs.protected_regular=2` and target ownership {#cross-uid-lock-and-ownership}

In single-container v2 Docker deployments, `/data` uses `0:10002` ownership and sticky + group-writable mode **`01771`** so non-root Manager (`10002:10002`) can safely share the data directory with `root`-executed `cpamp-launcher`, transient `upgrade-worker`, and CLI upgrade commands. On Linux hosts enforcing `fs.protected_regular=2` (standard on modern Ubuntu/Debian kernels), opening another UID's existing regular file inside a sticky group-writable directory with `O_CREAT` fails with `EACCES` even for `root`. Current v2 handles this boundary explicitly:

- **No-`O_CREAT` opens for existing lock files and SQLite VFS members**: `processlock` and the Linux SQLite `"unix"` VFS `open` / `openDirectory` hooks strip `O_CREAT` when opening existing `usage.sqlite.manager.lock`, `usage.sqlite`, `-wal`, `-shm`, and `-journal` files (`O_NOFOLLOW` plus single-link regular-file `fstat` verification), using `O_CREAT|O_EXCL` only when creating a missing file. When `0600` is already verified on an existing database member, redundant descriptor mode-tightening opens are skipped so active POSIX `fcntl` WAL record locks held in the same process remain intact.
- **Exit-time CLI target ownership preservation**: every mutating `cpamp upgrade` subcommand (`run`, `reconcile`, `cpa-import`, `external-connect`, `verify`, `rollback`) executed as `root` against a non-root Manager target arms an exit-time descriptor-safe (`O_PATH` + `fchownat` with `AT_EMPTY_PATH|AT_SYMLINK_NOFOLLOW`) ownership guard that restores created or modified Manager files and `.upgrade-copy-in` / `.upgrade-rollback` staging directories back to the Manager UID/GID (`10002:10002` by default, leaving pre-existing `data.key` untouched and failing closed on setup validation errors).
- **Genuine lock contention vs permission/symlink/read-only classification**: only genuine `flock` exclusion failures return `upgrade_store_locked`, `upgrade_target_locked`, `upgrade_source_busy`, or `upgrade_cpa_source_locked` asking you to stop the active Manager/CPA. Permission (`EACCES`/`EPERM`), symlink/hardlink, read-only mount, and missing-path failures map to `upgrade_store_permission_denied` / `upgrade_store_lock_invalid` / `upgrade_store_lock_failed` (and source equivalents `upgrade_source_unreadable` / `upgrade_source_symlinked` / `upgrade_source_lock_unavailable`), preventing false "stop Manager" prompts or unsafe lock-file deletion.

### Managed CPA import lineage verification, `AdoptionSummary` retries, and Beta.1/Beta.2 recovery {#cpa-import-lineage-and-beta-recovery}

`cpa-import` (and Fresh Adopt) is aligned with bundled official CPA **`v8.1.29`** (`v2.0.0-beta.1` / `beta.2` bundled `v8.0.55`; `v2.0.0-beta.3`–`v2.0.0-beta.7` bundled `v8.1.12`) when importing expired or near-expiry OAuth credentials (`codex`, `claude`, `antigravity`, `kimi`, `xai`) that CPA may auto-refresh on startup—including `refresh_token` rotation, `access_token`/`id_token`/`expired`/`expires_at`/`last_refresh` updates, and CPA `v8.1.29` Codex nested `siwc` `earliest_refresh_at` renewal windows and derived `scopes` (such as `chatgpt.tokens.use.direct`):

- **Acknowledged upload provenance and per-item `AdoptionSummary` checkpointing**: a pre-existing destination credential file is reused only if it retains the exact source `refresh_token` and passes provider-aware identity and schema checks. A rotated `refresh_token` is accepted **only** immediately following an in-run acknowledged upload to a filename confirmed absent on the destination beforehand. As each credential settles (`migrated` or `manual`), its settled status and non-secret rotation receipt are persisted in `AdoptionSummary`, so retries skip already-settled items rather than re-uploading or clobbering rotated destination tokens.
- **Fail-closed on unsettled diverged tokens (no blind overwrite)**: if an unsettled destination credential already holds a diverged `refresh_token` without an in-run acknowledged upload to an absent filename, import fails closed with `upgrade_cpa_import_verify_failed` (`reason=destination_refresh_token_diverged`). Post-upload read-back or schema mismatches report `upgrade_cpa_import_verify_failed` (`reason=verify_mismatch`), and cross-account filename collisions report `upgrade_cpa_import_credential_conflict` (`reason=identity_conflict`). None of these silently overwrite destination credentials; inspect or re-authorize the affected credential before retrying.
- **Recovery from failed Beta.1 / Beta.2 (`v2.0.0-beta.1` / `beta.2`) upgrades**: earlier `v2.0.0-beta.1` / `beta.2` builds (bundled with CPA `v8.0.55`) lacked per-item `AdoptionSummary` checkpointing. If a Beta.1 / Beta.2 Managed `cpa-import` attempt failed after rotating destination OAuth refresh tokens, do **not** blindly overwrite destination credentials or hand-edit state files. Keep the untouched 1.x source intact, run the explicit rollback flow (`bin/upgrade-cpamp-v2.sh --state-dir <state-dir> --rollback` for Docker, `sudo /opt/cpamp/cpampctl migrate-from-v1 --rollback` for Linux Native, or `cpamp upgrade rollback --prepare` plus `--verify` for the CLI engine), and re-run from a clean target on `v2.0.0-beta.3+`. For OAuth providers that invalidate single-use refresh tokens immediately upon rotation, re-authorize any affected account once inside v2 after cutover if its 1.x refresh token was consumed during the aborted Beta.1/Beta.2 attempt.

### Large SQLite database disk peaks, per-filesystem preflight, and snapshot budgets {#large-db-snapshot-budget}

For multi-hundred-MB to multi-GB `usage.sqlite` databases (including uncheckpointed `-wal` sidecars and CPUs without SHA-NI extensions), the v2 upgrade pipeline aligns both peak disk usage and read timeouts:

- **Lower concurrent copy peak and lock-fenced zero-copy reads**: `maintenancebundle` reuses its private scratch database for production-open validation and completes validation and scratch cleanup before materializing the target store (zero hardlinks, `nlink == 1` preserved throughout). For stopped, non-empty, single-link databases with no uncheckpointed `-wal` and no pending rollback `-journal`, the upgrade engine opens the source directly via `mode=ro&immutable=1` under an exclusive or held shared lock fence and verifies `ChangeStamp` on `Close()` (a non-empty rollback `-journal` fails closed immediately until 1.x cleanly recovers; non-empty `-wal`, 0-byte main DB, or unavailable lock/`ChangeStamp` conditions fall back automatically to private scratch copies). Upgrading a WAL-free database of size `S` on a single filesystem requires roughly **`2.2×S`** of extra free space (backup `1×S` + target `1×S` + `0.2×S` headroom; up to `3.2×S` with an uncheckpointed WAL), down from `4×S+` in earlier builds.
- **Per-filesystem stage-peak preflight and `--scratch-dir` offload**: `upgrade preflight` groups `target`, `--bundle`, and `--scratch-dir` (or `TMPDIR`) by underlying filesystem (including conservative Linux `overlay2` pool merging) and checks concurrent stage peaks per pool rather than a single flat multiplier. When the primary disk is tight, both `bin/upgrade-cpamp-v2.sh` and `cpampctl migrate-from-v1` accept `--scratch-dir <dir>` to place temporary scratch I/O on another block device.
- **Size-scaled snapshot budgets (up to 20s) and snapshot reuse**: source verification reads across worker entry authentication, startup prepared-store discovery, reconciliation state reads, and preserved-target status checks use a size-scaled budget (`32 MiB/s`, capped at **`20s`**), aligned with the **`25s`** frontend upgrade polling timeout. Concurrent polls are coalesced, and verified credential/status snapshots are reused while `usage.sqlite`, `-wal`, `-shm`, and `-journal` identities (`dev`, `ino`, `size`, `mtime`, `ctime`) remain unchanged; any change or read error fails closed and forces a fresh verification snapshot.

## Account history after a Managed upgrade {#credential-history}

If you migrated from 1.x to an early v2 Managed installation, a directory change may have split requests for one account across two credential indexes. After you update to a version with automatic history linking, **do not repeat the migration**. The server waits for historical backfill and verification, then checks old records against current bindings in batches. Fresh installations, external CPA deployments and upgrades with a captured source inventory do not use this recovery path.

Automatic linking requires a one-to-one match across the migration boundary, the same provider and filename, and independent evidence of the same account. A filename, display name or shared project alone is not enough. Missing details or a current account with no requests can limit recovery. Linking changes the scope of historical queries only. It neither duplicates requests nor restores deleted records, live quota, cooldown or disabled state.

Administrators can open **System → Usage Maintenance → Account links** (`/usage-maintenance?tab=account-links`). The tab counts only accounts awaiting confirmation. The summary bar shows scan progress or the specific prerequisite being waited on (upgrade verification or historical usage backfill), and once complete summarizes how many credentials were checked and how many have no post-upgrade usage yet. Records that need review, conflict, or are already linked appear first. Use the page control bar to filter by provider and status or search by account and credential index, then expand a row to compare legacy and current request counts, tokens, and active time ranges. Accounts are masked by default; administrators can toggle **Masked / Full** at the top right to display verified account emails for active bindings that match the scanned assessment (credential indexes, filenames, and confirmation dialogs remain masked, and leaving the tab restores masked display). Usage figures are snapshots from the scan: unlinked rows show legacy and current snapshots separately, and only linked records show a combined total.

Rows marked **Awaiting usage** have no recorded requests after the upgrade yet; verification runs automatically once that account records its first new request, and clicking **Rescan** does not substitute for live usage. Confirm only after checking that both records belong to the same account. Conflicts cannot be overridden. If evidence changes, select **Rescan** at the top of the page (disabled while upgrade verification or historical backfill is still pending). Revoking a link separates the totals again. Restarts and rescans do not undo revocation; restoring a link requires explicit confirmation and revalidation.

After you confirm, revoke, or restore a link here, the Monitoring Center updates its statistics when you return, even if auto-refresh is off. Your auto-refresh setting stays unchanged.

Run `cpamp lineage history --target <v2-data-dir>` (or add `--json`) for a read-only online report with scan progress, waiting reasons, and candidate details. For offline revocation, stop Manager Server, run `cpamp lineage history --target <v2-data-dir> --revoke <ID> --revision <N>` with the current `id` and `revision`, then restart. Do not use runtime `rebind` for this purpose.

## Updating an existing v2 installation: signed-slot self-updates, manual upgrades, and CPA baselines

Initialized or migrated v2 installations discover updates through the isolated `update-index-v2.json` channel index (`schema_version: 2`), leaving 1.x `update-index.json` and `releases/latest` untouched, and detect the active deployment variant (`docker-full`, `docker-slim`, or `native`) from the bundled `provenance.json`.

### One-click signed-slot updates and automatic rollback (built in from `v2.0.0-beta.1`)

On single-container Docker (`slim` / `full`) and root-managed Linux Native (`systemd`) deployments, `cpamp-launcher` performs control-plane self-updates in-app without mounting `/var/run/docker.sock` or running a companion container (**online signed-slot self-updates are Linux-only**; macOS and Windows Native disable `slotsEnabled` and do not accept `cpamp-slot` uploads):

1. **Offline Ed25519 verification and read-only slot staging**: under `System -> Updates`, stage the `host_platform`-matched `cpamp-slot_<tag>_linux_amd64.tar.gz` or `cpamp-slot_<tag>_linux_arm64.tar.gz` archive online or upload it offline (`linux_arm64` slots are emitted from `v2.0.0-beta.3+`). `cpamp-launcher` verifies `slot-manifest.json.sig` against its compile-time embedded root public key (`cpamp-root-2026-01`), checks `min_base_epoch` compatibility and every member SHA-256 digest, and extracts the static binaries and runtime seeds into `/data/runtime/cpamp/slots/<ver>/` (`0:0`, binaries `0555`, with zero write permissions for Manager `10002`, Supervisor `10001`, or Ingress `10003`).
2. **Async activation, online snapshot, trial write fence, and in-place `unix.Exec` handoff**: starting with `v2.0.0-rc.2`, clicking Activate immediately returns `202 Accepted` and persists stage progress on the server (`accepted -> quiescing -> snapshotting -> activating`), preventing `504` gateway timeouts behind typical 60-second reverse proxies (such as Nginx or 1Panel) during large SQLite `VACUUM INTO` snapshots and allowing browser refreshes to resume the same `attempt_id` (the initial hop from `v2.0.0-rc.1` or earlier to `v2.0.0-rc.2` still runs the older synchronous handler, so large databases should raise `proxy_read_timeout` or use a direct local port for that one-time upgrade). Once the background `<dataDir>/backups/` online snapshot and trial write fence are in place, `cpamp-launcher` drains child processes in order, replaces `PID 1` in place via `unix.Exec` without exiting the container, and runs a 60-second Trial Watchdog plus a 5-second zero-restart stability soak (`GET /health == 200` and live child processes).
3. **Pre-commit automatic rollback and same-schema one-click rollback**: if health or stability checks fail before user writes reopen, the watchdog automatically restores the pre-stop snapshot and switches back to the previous working slot or base version; committed slots on the same SQLite `schema_generation` also support one-click rollback from the update page. The top bar, System Updates page, and `/health` report both the active running version (`version`) and the underlying image or package version (`base_version`).

- **Unified offline slot archive (Linux-only across `:slim`, `:full`, and Linux Native) and control-plane-only scope**: `:slim`, `:full`, and Linux Native all share the exact same architecture-matched `cpamp-slot_<tag>_linux_<arch>.tar.gz` archive (`cpamp-slot_<tag>_linux_amd64.tar.gz` for `linux/amd64` and `cpamp-slot_<tag>_linux_arm64.tar.gz` for `linux/arm64`)—do **not** look for separate `slim`, `full`, macOS, or Windows slot archives and do **not** upload `cpamp-native-v2_*` base packages. The update panel's offline upload view displays the matched package filename alongside direct GitHub and mirror download links; uploading a slot archive **upgrades only the CPAMP control plane** without changing the CPA gateway binary (upgrade CPA separately via CPA Runtime Update below).
- **Proxy, transparent TUN Fake-IP compatibility, and download failure diagnostics**: both CPAMP signed-slot self-updates (`cpamp-launcher`) and CPA online updates / `:slim` CPA acquisition (`cpamp-runtime-supervisor`) support transparent TUN Fake-IP DNS (IPv4 `198.18.0.0/15` and IPv6 `fc00::/18`, permitted per address family only when observed on `api.github.com`, while continuing to block `fd00::/8`, `fc00:4000::/18`–`fcff::/16`, `::1`, `fe80::/10`, private/loopback/RFC 6598 IPv4 ranges, and all literal Fake-IP URLs such as `198.18.x.x`, `[fc00::x]`, and `[::ffff:198.18.x.x]`) as well as explicit container or `systemd` (`/opt/cpamp/cpamp.env`) `HTTPS_PROXY` / `HTTP_PROXY` / `NO_PROXY` settings (including lowercase `https_proxy` / `http_proxy` / `no_proxy` with uppercase precedence; `http`, `https`, `socks5`, and `socks5h`; `localhost` and loopback targets never proxied and internal loopback health probes kept direct). On online download failure or archive-size mismatch, sanitized single-line failure details (with control characters, URL/proxy credentials, query/fragment tokens, and local staging file paths stripped) are surfaced in the update panel alongside `cpamp-launcher` stderr logs.

### Manual Docker image or Native base-package upgrades

When crossing a `base_epoch` boundary or updating the base image or native package manually, the System Updates page also renders `@sha256:<digest>` commands matched to your variant (prefixless `<semver>` for `slim`, `<semver>-full` for `full`):

- **Single-image Docker**: update the image to the digest-pinned reference and recreate the container. With named volumes, update `docker-compose.yml`. With bind storage, update `CPAMP_IMAGE` and retain the original Compose arguments, `CPAMP_DATA_DIR`, and `CPAMP_STORAGE_ID` (if set). On cold start, `cpamp-launcher` arbitrates `BaseVersion >= SlotVersion`: when a slot is `committed` and the base image version is greater than or equal to the slot version, the base image takes precedence and prunes superseded slots; if an unfinished `trial` or `recovery_required` transaction is present, startup fails closed and preserves state and snapshots instead of silently clearing them.
- **Linux native package (`linux/amd64` and `linux/arm64`)**: extract the matching-architecture `cpamp-native-v2_<tag>_linux_amd64.tar.gz` or `cpamp-native-v2_<tag>_linux_arm64.tar.gz` archive **outside** the existing installation root, then run the atomic upgrade command from the extracted directory (refuses 1.x native directories; preserves prior `systemd` enablement `enabled`/`disabled`/`masked`, custom drop-ins, `Environment=` / `EnvironmentFile=` / `ReadWritePaths=`, and running intent—stopped services remain stopped and `--no-restart` is supported; refuses to overwrite unfinished `trial`/`recovery_required` slot transactions; and automatically rolls back binaries, unit files, and prior enablement if post-start health checks fail):

```bash
sudo ./cpampctl upgrade --home /opt/cpamp
```

- **macOS and Windows native packages (`darwin/{amd64,arm64}` and `windows/{amd64,arm64}`)**: `./cpampctl upgrade` is Linux `systemd`-only (`cpampctl.ps1` has no `upgrade` subcommand), and online signed-slot self-updates and online CPA updates are disabled on non-Linux (bundled CPA stays pinned at `v8.1.29`). On macOS, stop CPAMP (`./cpampctl stop` or unload the LaunchAgent), back up `data/` and any custom `config.json` or modified `~/Library/LaunchAgents/io.cpamp.native.plist` (macOS does not load `cpamp.env`, which is Linux `cpamp.service`-only), replace binaries and scripts from the new `cpamp-native-v2_<tag>_darwin_<arch>.tar.gz` (clearing quarantine with `xattr -dr com.apple.quarantine` if needed) while preserving `data/` and any custom config/LaunchAgent plist, and start again. On Windows, run `.\cpampctl.ps1 stop`, back up `data\` and any custom `config.json`, unblock the new `cpamp-native-v2_<tag>_windows_<arch>.zip` (`Unblock-File`), replace binaries and scripts while preserving `data\` and custom config, and run `.\cpampctl.ps1 start`.

### Cross-generation database fences and `recovery_required` manual recovery

v2 tracks database generations with `upgrade_schema_meta` and `PRAGMA user_version`. Older binaries refuse to write to a newer database. Once the new version accepts writes, CPAMP does not automatically restore an old snapshot over new data. Consider a [manual post-commit database restore](./backup.md#automatic-pre-upgrade-snapshots-and-manual-post-commit-restore-restore-pre-migrate) only after the slot transaction has ended and you accept losing subsequent writes.

**After an interrupted update, preserve the original installation, mounts, slot state and snapshot.** Versions with `slot-recover` use `slot-state.json` format 2 during a transaction. This is not the database generation. Older launchers may refuse to start. Do not edit or remove the state file, switch to Bash, or run `cpamp restore-pre-migrate` separately. If `Fresh admission waiting reason=source_changed` persists, check for external SQLite clients or backup jobs still connected to the database. Close them normally. Do not delete WAL files.

The Bash launcher cannot take over an active slot. It requires `flock` on Linux or `python3` on macOS to lock the data directory. Set `CPAMP_RUNTIME_JOURNAL_PATH` to an absolute path if you override it.

In a private Docker PID namespace or an eligible systemd service, a compatible launcher can recover automatically after verifying that previous processes have exited. If automatic recovery is unavailable, stop the service, disable automatic restarts and confirm that no other process uses the data. Offline recovery does not start services or reverse a recorded commit or rollback decision.

- **Native**: use trusted, compatible tools with the original installation and service environment, including custom systemd overrides. Substitute your absolute paths in `cpampctl recover-slot --home /opt/cpamp --launcher /opt/tools/cpamp-launcher --confirm-stopped`. If the database cannot be located, provide the original absolute `USAGE_DB_PATH`.
- **Docker**: use a one-shot container with the original image digest, data and runtime mounts, storage identity and environment. Mount a trusted compatible launcher read-only at a separate path and use it as the entrypoint (private PID namespace, PID 1, no init) with arguments `slot-recover --mode=docker --confirm-stopped`. Do not run this inside a running container.

Restart the original deployment only after recovery succeeds. Investigate any remaining processes, occupied ports or database locks rather than forcing recovery.

### Managed CPA engine updates and baseline adoption

Under Managed mode, `System -> Updates -> CPA Engine` accepts official CPA `v8` releases only (minimum `v8.0.55`; current `v2` / `v2.0.0-beta.3+` bundles pinned `v8.1.29`, while `v2.0.0-beta.1` / `beta.2` bundled `v8.0.55` and `v2.0.0-beta.3`–`v2.0.0-beta.7` bundled `v8.1.12`), and **online Managed CPA updates are Linux-only (Docker and Linux Native)**. On macOS and Windows Native, online Managed CPA updates are unavailable, and Managed CPA stays pinned to the package's bundled `v8.1.29` until the next full Native package upgrade. Once verified, selection provenance (`selection-provenance.json`) is recorded:

- **`:full` return to bundled baseline (`adopt-baseline`)**: if an instance previously applied an in-app CPA update (`user_update`), use "Adopt Bundled Baseline" on the CPA Engine card to clear the custom override and return to the verified CPA baseline bundled in the current base image or package.
- **`:slim` baseline evolution (`baseline_acquire`)**: when a `:slim` base image upgrade advances the pinned official CPA version, instances still tracking the initial baseline (not overridden by an administrator `user_update`) can acquire the new digest-pinned CPA baseline from the panel or wizard without overwriting deliberate custom CPA selections.
- **Separate upgrade scope and inherited proxy / Fake-IP handling**: uploading or activating a CPAMP slot archive does not change the managed CPA gateway binary; upgrade CPA separately here via CPA Runtime Update. When `cpamp-runtime-supervisor` runs CPA online updates or `:slim` CPA acquisition, it likewise supports transparent TUN Fake-IP DNS (IPv4 `198.18.0.0/15` and IPv6 `fc00::/18`) and explicit container/`systemd` `HTTPS_PROXY` / `HTTP_PROXY` / `NO_PROXY` settings (`cpamp-launcher` forwards only non-empty values for those six standard proxy environment variables to `cpamp-runtime-supervisor`).

## Patch updates for existing v2 installations and one-time inference-prefix completion

- **Ordinary patch updates keep the existing prefixes**: an installed v2 instance (including one that already committed `/console` as its control prefix) keeps its committed `controlBasePath` and `inferenceBasePath` unchanged across ordinary patch updates. The console and environment variables provide no second editing entry.
- **Older Managed v2 instances missing an inference prefix**: if only a control prefix (for example `/console`) was committed before the upgrade and `inferenceBasePath` was never set, the model gateway stays closed after restart (`503`, with no fallback to `/` or prefixless `/v1`). After the administrator signs in to the existing control entry with the original administrator key, the UI triggers a **one-time inference-prefix completion**: enter a valid custom prefix or use the pre-filled 16-character random prefix, and optionally share the control entry after understanding the boundary. The existing control prefix stays unchanged after submission, and the gateway opens on the new inference prefix.
- **Early completed upgrade databases with no recorded control prefix**: if an upgraded database is `complete` but no control prefix was ever committed, the service refuses to open silently. Stop the writing service and run `cpamp upgrade verify --target <v2_data_dir> --control-base-path '/<your-control-prefix>' [--inference-base-path '/<your-inference-prefix>']` once (omit the inference prefix for External) to lock the prefix; the old 1.x source does not need to be mounted again.

## Offline derived indexes and data maintenance (`cleanup-derived`)

To keep startup bounded on large databases, missing indexes for large query tables and old derived-data cleanup are not performed without limit during startup. When the console shows the offline database-maintenance banner (`databaseMaintenance.required = true`), stop the entire v2 service and run `cleanup-derived` as the Manager user (it does not delete or rewrite the authoritative `usage_events`). Offline maintenance and admin CLI commands ask you to stop Manager only on genuine lock contention, surfacing filesystem permission or symlink errors directly:

For bind storage, use the original deployment’s Compose files, project, and env file on the Docker commands below (see [Host bind storage](../deployment/host-bind-storage.md)) so they target the existing instance.

```bash
docker compose stop
docker compose run --rm --no-deps -u 10002:10002 --entrypoint cpamp \
  cpamp cleanup-derived --db-path /data/usage.sqlite
docker compose up -d
```

For the Linux native package (`linux/amd64` and `linux/arm64`), stop the complete launcher / `systemd` service first:

```bash
sudo ./bin/cpamp cleanup-derived --db-path "$PWD/data/usage.sqlite"
```

On macOS and Windows Native, stop the full launcher first (`./cpampctl stop` or `.\cpampctl.ps1 stop`), then pass `--db-path` explicitly: `./bin/cpamp cleanup-derived --db-path ./data/usage.sqlite` (or `.\bin\cpamp.exe cleanup-derived --db-path .\data\usage.sqlite`).

## 1.x (before upgrading)

Any 1.x release older than the supported family, or any 1.x source whose preflight has not proven compatibility, must first be updated inside its original 1.x deployment to a supported **v1.14.x** release and verified before the v2 upgrade on this page; do not merely change `--source-version`. For day-to-day updates that stay on the 1.x Stable line, see the 1.x Stable documentation: [Upgrade CPAMP (1.x Stable)](https://cpamp-docs.seakee.dev/en/operations/update.html).
