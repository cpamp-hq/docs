# Docker deployment

## v2: single-image installation

::: warning Choose the correct channel
This section covers v2 single-image deployment. The existing 1.x single-service and separate CPA examples below remain **1.x Legacy (`maint/1.14`)** instructions; `bin/install-cpamp.sh` is also for 1.x only. Do not mount an existing 1.x volume directly into v2: the default 1.x upgrade runs `bin/upgrade-cpamp-v2.sh` from the same v2 version and completes the wizard in the browser; see [Upgrade and Rollback](../operations/update.md).
:::

Use `seakee/cpamp` or `ghcr.io/cpamp-hq/cpamp`: `:latest` / `:slim` / `:2` / `:2.0` / `:2.0.0` point to the **`slim`** variant (no bundled CPA); use **`:full`** or **`:2.0.0-full`** for bundled official CPA `v8.1.29`. Current `v2` (`v2.0.0-beta.3+`) publishes multi-arch OCI Image Index images for **`linux/amd64` and `linux/arm64`** (historical `v2.0.0-beta.1` / `beta.2` were `linux/amd64`-only). Pin the digest of a published image for production. Legacy 1.x maintenance images remain on `seakee/cpa-manager-plus` (and `ghcr.io/seakee/cpa-manager-plus`) under `:1` / `:1.14` / `:latest`; see [Releases and image channels](../reference/releases.md).

### Build targets: `full` vs `slim`

The root `Dockerfile` provides two targets sharing byte-identical `cpamp-launcher`, `cpamp-runtime-supervisor`, `cpamp`, and `cpamp-ingress` binaries:

| Target | Bundled components | Current S1 support |
| --- | --- | --- |
| `full` (current Compose default) | All CPAMP components + pinned official CPA `v8.1.29` (`v8.0.55` on historical `v2.0.0-beta.1` / `beta.2`, `v8.1.12` on `v2.0.0-beta.3`–`v2.0.0-beta.7`) | Completes **Fresh New / New Managed** offline as well as **External** |
| `slim` | CPAMP components only (no `cli-proxy-api` binary) | Supports **External**, or prepares the pinned CPA in the setup wizard (**Fresh New** and **Adopt** on the review step, **Upgrade Managed** at the `cpa-import` step; via official GitHub, a CDN prefix, or upload, with SHA-256 digest verification) |

### Run with `docker run` or Docker Compose

Inside the single container, `cpamp-launcher` supervises `Runtime Supervisor` (`127.0.0.1:9081`), `Manager` (`127.0.0.1:18319`), `Ingress` (public `0.0.0.0:18317`, control `127.0.0.1:9082`), and managed `CPA` (`127.0.0.1:8317`), exposing only port `18317` and a single `/data` volume:

**Option 1: `docker run`**

```bash
docker build --target full \
  --build-arg VERSION=dev \
  --build-arg SOURCE_COMMIT="$(git rev-parse HEAD)" \
  -t cpamp:full-local .
docker run -d \
  --name cpamp \
  -p 18317:18317 \
  -v cpamp-data:/data \
  --stop-timeout 150 \
  -e CPAMP_PUBLIC_ORIGIN='https://cpamp.example.com' \
  cpamp:full-local
```

**Option 2: `docker compose`**

```bash
export CPAMP_PUBLIC_ORIGIN='https://cpamp.example.com'
export VERSION=dev
export SOURCE_COMMIT="$(git rev-parse HEAD)"
docker compose config
docker compose up -d --build
```

Preserve the single-container security boundary: no Docker socket mount, privileged mode, host networking, or published internal loopback ports; do not use `--pid=host`, `--pid=container:...`, `--init`, or Compose `pid:` / `init: true`, and do not mount `/proc` with `hidepid` (`cpamp-launcher` must run as PID 1 in a private container PID namespace with an unfiltered `/proc` procfs view, and container UID `10001` is reserved for the managed CPA process). Back up the `/data` mount as a complete unit; see [Backup and Restore](../operations/backup.md). Configure graceful drain duration via `CPAMP_DRAIN_TIMEOUT` (default `90s`) and ensure `--stop-timeout` / `stop_grace_period >= CPAMP_DRAIN_TIMEOUT + 60s` (default `150s`).

### Hardware sizing and memory guardrails

`full` and `slim` images share the same `cpamp-launcher` and runtime stack. In `full` (Embedded) mode, CPA Engine, Manager Server, Runtime Supervisor, and Ingress run in one container, so plan RAM for the whole stack:

| Scale | vCPU | Memory | Notes |
| --- | --- | --- | --- |
| **Minimum (personal / small scale)** | `1 vCPU` | `1 GiB RAM` | **`1–2 GiB swap`** is strongly recommended; without swap on `<= 1 GiB` hosts, upstream CPA memory spikes can trigger OOM kills |
| **Recommended (production / multi-account / continuous usage)** | `2 vCPU` | `2 GiB+ RAM` | Use `4 GiB RAM` for high concurrency or large SQLite history |

Use SSD storage: SQLite WAL writes use `synchronous=FULL` for usage and state writes, so disk latency directly affects write throughput.

Memory guardrails are enabled by default and normally need no tuning:

- **Adaptive `GOMEMLIMIT`**: on Linux containers with a finite cgroup v2/v1 memory limit, or on low-RAM hosts (`<= 2 GiB`), `cpamp-launcher` automatically computes default `GOMEMLIMIT` soft budgets for the managed process group: ~`40%` for Embedded CPA (passed to CPA's `GOMEMLIMIT` via `CPAMP_RUNTIME_CPA_GOMEMLIMIT`), `30%` for Manager Server, `7%` for Runtime Supervisor, and `7%` for Ingress, reserving headroom for the OS, page cache, and SQLite.
- **Explicit override**: if the operator explicitly sets `GOMEMLIMIT`, `cpamp-launcher` preserves that value instead of overriding it.
- **Embedded runtime auto-recovery**: Runtime Supervisor restarts unexpected Embedded CPA exits with exponential backoff (`1s -> 3s -> 10s`, up to 3 attempts). After the recovered CPA stays healthy continuously for **5 minutes**, the recovery budget automatically resets to 3 attempts, so intermittent OOMs do not accumulate into permanent `manual_intervention`. If repeated rapid crashes exhaust the budget and enter `manual_intervention`, inspect the logs, resolve the underlying resource or configuration issue, and use **Start gateway** or **Restart gateway** on the Runtime Status page to recover.

For environment variable and UI details, see [Configuration and data directory](../operations/configuration.md) and [System](../manual/system.md).

The `cpamp-data` named volume is the default. `/data` keeps `0:10002` ownership and sticky group-writable mode `01771` (paired with no-`O_CREAT` existing-file opens in lock/SQLite VFS and exit-time CLI ownership preservation) for cross-UID compatibility under Linux `fs.protected_regular=2`; see [Cross-UID lock compatibility](../operations/update.md#cross-uid-lock-and-ownership). For direct access on the Docker host, opt in to [host bind storage](./host-bind-storage.md). Use that deployment’s Compose files, project, and env file for all subsequent commands.

The v2 `/health` response identifies the service as `"cpamp"`. A passing health check does not replace initialization and routing verification below.

### Initialize and claim the installation

Configure the real public origin reachable from the deployment environment. **Prefer an HTTPS origin behind a configured TLS reverse proxy**, for example `https://cpamp.example.com`; replace it with your actual domain and configure the proxy/certificate first. Plain HTTP is only for trusted local/isolated test networks, never for sending Handoff, Admin Key, or Client Key over untrusted networks. Set `CPAMP_PUBLIC_PORT` as well if the host port differs. The origin is not CPA's internal URL.

```bash
docker compose exec -T -u 10002:10002 cpamp cpamp initialize
# Or when started via docker run:
# docker exec -u 10002:10002 cpamp cpamp initialize
```

`initialize` is a one-shot host-authorized operation. It prints `/.well-known/cpamp-bootstrap/ui#handoff=...` (only the claim fragment—never Admin Key, Client Key, or CPA Management Key secrets in URLs or logs). Append the **entire output, including the fragment**, to your public origin and open it in a browser. This short-lived claim credential must not enter screenshots or service logs. To reissue/resume, stop the writable Manager first, run `docker compose run --rm --no-deps -u 10002:10002 --entrypoint cpamp cpamp initialize`, then `up -d` again; do not delete the database to reset installation.

In the browser, set and save the CPAMP Admin Key, then configure access prefixes and the installation mode (new v2 installations no longer default to a fixed `/console` path):

- **Control Base Path** and **Managed Inference Base Path**: the wizard pre-fills **separate 16-character CSPRNG prefixes** (for example `/<16-char-random>`) and lets you customize or randomize each independently. Keeping them independent is the default and recommended posture so control traffic and model traffic stay isolated; sharing one prefix requires explicitly enabling the shared-entry opt-in (under shared entry, Ingress forwards only supported model protocol subpaths while keeping `/v0`, `/v8`, `/management.html`, health, and OAuth callbacks blocked).
- **Installation modes**: v2 supports the **CPA v8 major only** (`8.0.0` and later 8.x; 7.x and 9+ are refused, and future major versions are not promised; the bundled official `v8.1.29` on current `v2`—`v8.0.55` on historical `v2.0.0-beta.1` / `beta.2` and `v8.1.12` on `v2.0.0-beta.3`–`v2.0.0-beta.7`—is the image's version, while the minimum for external CPA and 1.x managed migration sources remains CPA v8 `>= v8.0.55`). Choose **New Managed** (new managed CPA; on `slim`, the wizard prepares the pinned CPA engine before Managed setup completes), **Adopt** (qualify and migrate an existing network CPA v8, `network_existing`; the public Fresh wizard still refuses `legacy_managed` sources, so 1.x managed CPA uses the [upgrade script and wizard](../operations/update.md); on `slim`, the wizard also prepares the pinned CPA engine first), or **External** (connect to an independently operated CPA, supported on both `full` and `slim`). **External configures only the Control prefix** (no Manager inference prefix or shared entry); clients keep calling the External CPA's actual URL directly. Adopt/External are not unconditional success paths: resolve the wizard's source, version, credential, or evidence refusals and stop if admission fails; do not edit installation records manually. External requires a CPA that is already v8 and serves a v8 configuration document, passing actual qualification; see [Runtime Model](../guide/runtime-model.md).
- **Existing earlier v2 installations**: an existing v2 instance that already committed `/console` (or another control prefix) keeps it across updates. If an earlier Managed v2 instance has no committed inference prefix yet, signing in at the existing control entry prompts a one-time inference prefix completion dialog (independent custom/random prefix or explicit shared-entry opt-in); until completed, the model gateway stays closed with no fallback to `/` or unprefixed `/v1`. Once committed, prefixes persist across ordinary patches with no generic UI editor or environment-variable second authority.

For New Managed, save the one-time installation Client Key displayed on the completion page (it is not re-emitted on wizard reload; see [Connect Clients](../gateway/clients.md) for the Key Workspace and client rules) and verify a model request through the inference entry (for example OpenAI base `<origin><inference-prefix>/v1`, Claude/Gemini native base `<origin><inference-prefix>`) before sending production traffic. Admin Key, CPA Management Key, and Client Key are strictly separate credentials—never mix them or place plaintext secrets in URLs or logs. A successful process `/health` is not installation completion or Gateway readiness: require wizard completion, committed prefixes, routing verification, and client connectivity.

After the wizard completes, sign in at the root of the committed **control prefix** on the same public origin (for example `https://cpamp.example.com/<your-control-prefix>`, without `/ui`; management API at `<control-prefix>/api/v2/*`). Only deployments that already committed `/console` continue to use `/console`. v2 does not serve `/management.html`, which returns 404. If placed behind Nginx/Caddy, forward full prefixed paths without stripping them twice and keep SSE and WebSocket support enabled; see [Reverse Proxy](./reverse-proxy.md). If placed behind Cloudflare Access or another same-origin authenticating proxy, set `CPAMP_EDGE_AUTH_SAME_ORIGIN_COOKIES=true` (or `"edgeAuthSameOriginCookies": true` in `config.json`; default `false`), restart the container, and reload the browser page while keeping CPAMP Bearer/Admin-Key auth mandatory and `Cookie` stripped upstream to CPA; see [Authenticating reverse proxies and same-origin cookies](./reverse-proxy.md#edge-auth-same-origin-cookies).

### Recover a forgotten access prefix

Use **Copy access details (no keys)** on the completion page. If you lose the address later, run this on the Docker host, replacing `<container>` with the name of the running v2 container:

```bash
docker exec -u 10002:10002 <container> cpamp access show
```

The command prints the console root URL, management API base, and either the Managed inference base or the configured direct External CPA address (if the External CPA address was changed in console settings after an upgrade, the command omits the stale upgrade-time URL and prints the generic direct-External-CPA notice `External CPA: use the directly reachable CPA address; no local inference prefix.`; check the current connection in console settings). `active in Ingress` means the private Ingress route matches the committed configuration; it does not attest inference backend health. `saved; not confirmed active` means only that the route was saved. If `CPAMP_PUBLIC_ORIGIN` is unset, the command prints relative paths unless you pass `--origin 'https://cpamp.example.com'`.

The command prints no keys, does not change the database or routing, and does not restart the service. It uses a private SQLite snapshot and requires available system temporary space. By default `cpamp access show` probes the Docker (`127.0.0.1:9082`) and Native (`127.0.0.1:18320`) loopback control listeners to confirm whether the route is active; pass `--ingress-control-url URL` or set `CPAMP_INGRESS_CONTROL_URL` / `CPAMP_INGRESS_CONTROL_ADDR` to target an explicit control address (no fallback when explicit). Do not publish the private Ingress port. If you only have an administrator key, ask the deployment operator for the original address.

## 1.x Legacy: manual deployment reference

Docker is the simplest path for a new deployment. The CPAMP image contains Manager Server and the embedded `management.html` panel. CPA / CLI Proxy API is still a separate service, and can run in the same Compose stack.

If you want the script to check the environment and generate Compose files for you, start with [One-Click Installer](./installer.md). The rest of this page is for manual Compose maintenance or merging CPAMP into an existing deployment.

For 1.x Legacy deployments, use the Manager Server-hosted panel (v2 uses the control prefix committed during setup or upgrade; existing `/console` deployments keep `/console`):

```text
http://<host>:18317/management.html
```

Do not carry over the old CPA-Manager "CPA panel + External Usage Service URL" workflow. In Plus, the full feature set comes from Manager Server. The CPAMP Lightweight Panel is an independent UI choice hosted by CPA and does not connect to or read Manager Server SQLite monitoring data.

### Choose your scenario

| Your environment                         | Recommended action                                |
| ---------------------------------------- | ------------------------------------------------- |
| Neither CPA nor CPAMP is installed       | Use the [One-Click Installer](./installer.md)     |
| CPA already runs and you need Full Mode  | Jump to [Deploy CPAMP Only](#deploy-cpamp-only)   |
| You maintain your own Compose file       | Use the CPA + CPAMP example on this page          |
| You only want to replace the official UI | Use the [CPAMP Lightweight Panel](./cpa-panel.md) |

If you do not need custom networking, images, or Compose integration, use the installer and skip the advanced sections on this page.

### Requirements

Before deployment, confirm:

- A running CPA / CLI Proxy API instance, or a plan to start CPA in the same Compose stack.
- CPA Management API enabled.
- A CPA Management Key.
- Persistent `/data` storage mounted and backed up.
- Exactly one CPAMP Manager Server consuming one CPA usage queue.

1.x Legacy recommended CPA version (1.x historical compatibility only; v2 supports CPA v8 only and rejects `< 8`):

```text
v7.1.39+
```

Minimum for HTTP usage queue:

```text
v6.10.8+
```

CPA must allow Manager Server to access the Management API:

```yaml
remote-management:
  secret-key: 'your CPA Management Key'
  allow-remote: true
```

Request monitoring depends on CPA usage publishing:

```yaml
usage-statistics-enabled: true
```

CPAMP can also enable this during first setup or config save.

The environment-variable examples on this page are for manual Docker deployments and legacy compatibility. The one-click installer does not leave the CPA URL or CPA Management Key in the final Compose environment; it runs `store-cpa-connection` once and encrypts the connection into SQLite with `/data/data.key`. The configuration API also returns only `managementKeyConfigured`, never the saved CPA Key.

### Deploy CPA and CPAMP together

If CPA is not running yet, start CPA and CPAMP with this Compose file:

```yaml
services:
  cli-proxy-api:
    image: eceasy/cli-proxy-api:latest
    container_name: cli-proxy-api
    restart: unless-stopped
    ports:
      - '8317:8317'
    volumes:
      - cpa-data:/app/data

  cpa-manager-plus:
    image: seakee/cpa-manager-plus:latest
    container_name: cpa-manager-plus
    restart: unless-stopped
    ports:
      - '18317:18317'
    environment:
      HTTP_ADDR: '0.0.0.0:18317'
      USAGE_DB_PATH: '/data/usage.sqlite'
      CPA_MANAGER_DATA_KEY_PATH: '/data/data.key'
      # Recommended for managed deployments:
      # CPA_MANAGER_ADMIN_KEY: "replace-with-a-long-random-admin-key"
      USAGE_COLLECTOR_MODE: 'auto'
      USAGE_BATCH_SIZE: '100'
      USAGE_POLL_INTERVAL_MS: '500'
      USAGE_QUERY_LIMIT: '50000'
    volumes:
      - cpa-manager-plus-data:/data
    depends_on:
      - cli-proxy-api
    healthcheck:
      test: ['CMD', 'wget', '-qO-', 'http://127.0.0.1:18317/health']
      interval: 10s
      timeout: 3s
      retries: 3

volumes:
  cpa-data:
  cpa-manager-plus-data:
```

```bash
docker compose up -d
```

Open (1.x Stable):

```text
http://<host>:18317/management.html
```

On first setup, enter:

```text
Admin Key:          cpamp_... from startup logs or the secret file
CPA URL:            http://cli-proxy-api:8317
CPA Management Key: CPA remote-management.secret-key
```

If `CPA_MANAGER_ADMIN_KEY` is not set, CPAMP generates an admin key and prints it once in the startup log:

```bash
docker compose logs cpa-manager-plus
```

After setup, new browsers log in with the CPAMP Admin Key. The CPA Management Key is encrypted and stored server-side.

### Deploy CPAMP only

If CPA is already running, start only CPAMP:

```bash
docker run -d \
  --name cpa-manager-plus \
  --restart unless-stopped \
  -p 18317:18317 \
  -v cpa-manager-plus-data:/data \
  seakee/cpa-manager-plus:latest
```

You can also use the GHCR image:

```text
ghcr.io/seakee/cpa-manager-plus:latest
```

### CPA URL examples

| Scenario                                       | CPA URL to enter during CPAMP setup                                                    |
| ---------------------------------------------- | -------------------------------------------------------------------------------------- |
| CPA and CPAMP in the same Compose network      | `http://cli-proxy-api:8317`                                                            |
| CPA runs on Docker Desktop host                | `http://host.docker.internal:8317`                                                     |
| CPA runs on Linux host, CPAMP in Docker        | `http://host.docker.internal:8317` plus `--add-host=host.docker.internal:host-gateway` |
| CPA is remote and only suitable for HTTP queue | `https://your-cpa.example.com`                                                         |

Linux host CPA example:

```bash
docker run -d \
  --name cpa-manager-plus \
  --restart unless-stopped \
  --add-host=host.docker.internal:host-gateway \
  -p 18317:18317 \
  -v cpa-manager-plus-data:/data \
  seakee/cpa-manager-plus:latest
```

Then use:

```text
http://host.docker.internal:8317
```

Do not use `127.0.0.1` from inside a container to reach CPA on the host. Inside the container, `127.0.0.1` means the container itself.

::: details Advanced: common environment variables

### Common environment variables

| Variable                     | Default                           | Description                                      |
| ---------------------------- | --------------------------------- | ------------------------------------------------ |
| `HTTP_ADDR`                  | `0.0.0.0:18317`                   | Manager Server listen address.                   |
| `USAGE_DATA_DIR`             | `/data`                           | Data directory.                                  |
| `USAGE_DB_PATH`              | `/data/usage.sqlite`              | SQLite database path.                            |
| `CPA_MANAGER_DATA_KEY_PATH`  | `/data/data.key`                  | Data key path.                                   |
| `CPA_MANAGER_ADMIN_KEY`      | empty                             | Explicit Manager Server admin key.               |
| `CPA_MANAGER_ADMIN_KEY_FILE` | `/run/secrets/cpa_admin_key`      | Read the admin key from a file.                  |
| `CPA_MANAGER_DATA_KEY`       | empty                             | Explicit data encryption key.                    |
| `CPA_MANAGER_DATA_KEY_FILE`  | `/run/secrets/cpa_data_key`       | Read the data encryption key from a file.        |
| `CPA_UPSTREAM_URL`           | empty                             | Optional environment-managed CPA URL.            |
| `CPA_MANAGEMENT_KEY`         | empty                             | Optional environment-managed CPA Management Key. |
| `CPA_MANAGEMENT_KEY_FILE`    | `/run/secrets/cpa_management_key` | Read the CPA Management Key from a file.         |
| `USAGE_COLLECTOR_MODE`       | `auto`                            | `auto`, `subscribe`, `http`, or `resp`.          |
| `USAGE_BATCH_SIZE`           | `100`                             | Max collected records per batch.                 |
| `USAGE_POLL_INTERVAL_MS`     | `500`                             | Idle poll interval.                              |
| `USAGE_QUERY_LIMIT`          | `50000`                           | Max recent usage events returned.                |

For the full runtime reference, see [Manager Server Guide](../operations/manager-server.md).

:::

### Data persistence and backup

Always mount `/data`. Docker defaults:

```text
/data/usage.sqlite
/data/usage.sqlite-wal
/data/usage.sqlite-shm
/data/data.key
```

Backups must include both SQLite files and `data.key`:

```bash
docker run --rm \
  -v cpa-manager-plus-data:/data \
  -v "$PWD":/backup \
  alpine \
  tar czf /backup/cpa-manager-plus-data-backup.tar.gz -C /data .
```

Why `data.key` matters:

- `usage.sqlite` stores usage data and encrypted CPAMP configuration.
- `data.key` decrypts CPA Management Keys saved to SQLite through setup or the panel.
- If `data.key` is lost, CPA Management Keys saved to SQLite cannot be recovered; save the CPA connection again.
- If this is a manual env/secret deployment, or the installer has not completed/skipped the CPA connection import, also back up `secrets/` in the install directory.

### Read-Only root filesystem

Standard CPAMP Docker/Compose deployments use a writable root filesystem and require no additional temporary-volume configuration.

If you harden the Manager Server container with `readOnlyRootFilesystem: true`, SQLite still needs a writable temporary directory. For Kubernetes, mount a writable ephemeral volume at `/tmp`:

```yaml
volumeMounts:
  - name: tmp
    mountPath: /tmp

volumes:
  - name: tmp
    emptyDir: {}
```

If you set an `emptyDir.sizeLimit`, size it for your database size and workload. On Unix-like environments you can alternatively point `SQLITE_TMPDIR` at a writable ephemeral path.

The database file and its WAL/SHM sidecars must also be writable by the Manager Server process. CPAMP does not automatically change file ownership or permissions, and does not relocate SQLite temporary files.

::: details Advanced: collection protocols and network requirements

### Collection paths

When `USAGE_COLLECTOR_MODE=auto`, Manager Server tries these paths in order:

1. RESP Pub/Sub.
2. HTTP usage queue.
3. RESP pop fallback.

RESP Pub/Sub and RESP pop must connect directly to the CPA API port, usually `8317`. Normal HTTP reverse proxies do not work for RESP. HTTP usage queue can go through an HTTP proxy.

If you see `unsupported RESP prefix 'H'`, the RESP collector is probably connected to an HTTP address. Prefer `auto` or `http`, and confirm CPA meets the channel requirement (at least `v6.10.8+` on 1.x Stable; v2 supports CPA v8 only).

:::

### Upgrade

Back up `/data` first.

Compose:

```bash
docker compose pull
docker compose up -d
```

`docker run`:

```bash
docker pull seakee/cpa-manager-plus:latest
docker stop cpa-manager-plus
docker rm cpa-manager-plus
docker run -d \
  --name cpa-manager-plus \
  --restart unless-stopped \
  -p 18317:18317 \
  -v cpa-manager-plus-data:/data \
  seakee/cpa-manager-plus:latest
```

#### Database maintenance is pending after upgrade

To keep HTTP startup bounded on large historical databases, Manager Server does not run unbounded `CREATE INDEX` or derived cleanup before listening. If the global warning, System Info, or `/status.databaseMaintenance.required` reports pending maintenance, collection and HTTP remain available, but historical request queries can become noticeably slower or time out.

Run these commands from the Compose directory:

```bash
docker compose stop cpa-manager-plus

docker compose run --rm --no-deps \
  cpa-manager-plus \
  cleanup-derived --db-path /data/usage.sqlite

docker compose start cpa-manager-plus
```

Replace `cpa-manager-plus` if your Compose service uses another name. Do not run cleanup while Manager Server is still active, and do not trigger it from the web UI; the command requires the exclusive SQLite process lock. After restart, Manager Server derives the state from database metadata again, so the warning disappears automatically when maintenance is clean.

`cleanup-derived` handles derived cleanup, deferred indexes, and legacy index replacement only. It never deletes, rebuilds, or rewrites authoritative `usage_events`. Back up `/data` and `data.key` first.

### Verification

Basic health checks:

```bash
curl http://127.0.0.1:18317/health
curl http://127.0.0.1:18317/usage-service/info
```

After setup, check collector status:

```bash
curl -H "Authorization: Bearer <CPAMP_ADMIN_KEY>" \
  http://127.0.0.1:18317/status
```

Important fields:

```text
configured
collector.lastError
lastConsumedAt
lastInsertedAt
eventCount
databaseMaintenance.required
databaseMaintenance.deferredIndexes
databaseMaintenance.offlineJobs
```

`databaseMaintenance.required=true` means the service is running but query performance may be degraded. Follow the offline steps above. After maintenance and restart, it should be `false`, with both counts at `0`.

If the monitoring page is empty, continue with [Request Monitoring Troubleshooting](../troubleshooting/request-monitoring.md).

### What changed from CPA-Manager

Old CPA-Manager Docker docs used `seakee/cpa-manager` and described an external Usage Service for a CPA-hosted panel. In CPAMP 1.x Legacy:

- Image is `seakee/cpa-manager-plus`.
- Container is usually named `cpa-manager-plus`.
- Full Docker / Manager Server mode login uses the CPAMP Admin Key, not the CPA Management Key.
- Setup/panel-saved CPA Management Keys are encrypted with `/data/data.key`; installer env/secret input is one-time import data and is removed from the final runtime configuration after success.
- The CPAMP Lightweight Panel does not configure or attach external Manager Server analytics.
