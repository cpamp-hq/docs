# FAQ

CPAMP provides full monitoring and analytics through Manager Server. It does not support the old CPA-Manager workflow that attached an External Usage Service.

The CPAMP analytics browser entry depends on the version:

- **v2**: the **Control Base Path** committed at installation or upgrade, such as `https://<host>/<your-control-prefix>` (new installations pre-fill a 16-character CSPRNG prefix instead of a fixed `/console` default; existing `/console` deployments keep `/console`). v2 does not serve `/management.html`, which returns 404.
- **1.x Legacy**: the Manager Server-hosted panel, for example `http://<host>:18317/management.html`.

```text
v2:           https://<host>/<control-prefix>   (committed at setup/upgrade; existing /console kept)
1.x Legacy:   http://<host>:18317/management.html
```

## Choosing and installing

### Which usage option should I choose?

| Goal                                                                            | Recommended mode                                      |
| ------------------------------------------------------------------------------- | ----------------------------------------------------- |
| New deployment requiring all features                                           | CPAMP Full Mode (Docker, recommended)                 |
| Request monitoring, historical statistics, model prices, aliases, import/export | CPAMP Full Mode                                       |
| Replace the official UI with a clearer interface and no additional service      | [CPAMP Lightweight Panel](../deployment/cpa-panel.md) |
| No Docker, but all features are required                                        | CPAMP Full Mode (native package)                      |

The CPAMP Lightweight Panel is an enhanced alternative to the official Management Center and is hosted directly by CPA. It does not configure Manager Server or read Manager Server SQLite data. Use Docker or native packages to run Manager Server and open its browser entry: the control prefix committed at setup or upgrade for v2 (existing `/console` deployments keep `/console`), or `:18317/management.html` for 1.x Legacy.

### Which address should I open?

The CPAMP Full Mode entry depends on the version.

v2 (the control prefix committed at installation or upgrade under the public origin; new installations pre-fill a 16-character CSPRNG prefix, while existing `/console` installs keep `/console`):

```text
https://<host>/<control-prefix>   (your committed random/custom prefix, or existing /console)
```

The console and its frontend API move together: the frontend calls `<control-prefix>/api/v2/*`. For Managed (`New Managed` / `Adopt` / `Upgrade Managed`), model clients also use the committed `<inference-prefix>` (or explicit shared prefix) followed by the protocol path; for External, model clients continue using the External CPA's actual URL directly. v2 does not serve `/management.html`; that path returns 404.

1.x Stable (the Manager Server-hosted panel):

```text
http://<host>:18317/management.html
```

The CPAMP Lightweight Panel is hosted by CPA and is normally accessed from the CPA port:

```text
http://<cpa-host>:8317/management.html
```

If you see login instead of setup, Manager Server is already configured. Use the CPAMP Admin Key to log in.

### Full Docker opens login instead of setup

Manager Server is already configured.

Use the CPAMP Admin Key:

```text
cpamp_...
```

Do not use the CPA Management Key on the CPAMP login form. If the admin key is lost, follow [Reset Admin Key](../operations/reset-admin-key.md).

### Setup shows the wrong default CPA URL

The setup form can suggest a default CPA URL from the frontend build.

Fix options:

```text
1. Enter the correct CPA URL manually.
2. Rebuild the panel with VITE_DEFAULT_CPA_BASE_URL=<your-cpa-url>.
```

Docker Desktop host CPA commonly uses:

```text
http://host.docker.internal:8317
```

Same Compose network commonly uses:

```text
http://cli-proxy-api:8317
```

Linux host CPA + Docker CPAMP needs `--add-host=host.docker.internal:host-gateway`. See [Docker Deployment](../deployment/docker.md).

### Container cannot connect to host CPA

Inside a Docker container, `127.0.0.1` means the container itself.

For **1.x Stable** CPAMP in Docker with CPA on the Linux host, use the example below. For v2, follow the [single-image deployment guide](../deployment/docker.md) and configure External mode instead of swapping the image tag in this example:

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

Test from inside the container:

```bash
docker exec -it cpa-manager-plus sh
wget -qO- http://host.docker.internal:8317/healthz
```

## Sign-in and keys

### What is the difference between Admin Key and CPA Management Key?

| Place                                 | Key                                                |
| ------------------------------------- | -------------------------------------------------- |
| CPAMP Full Docker / native login      | CPAMP Admin Key, usually starting with `cpamp_...` |
| CPAMP first setup CPA connection      | CPA Management Key                                 |
| CPAMP Lightweight Panel login         | CPA Management Key                                 |
| Normal model API calls                | Client API Key (not Admin or Management Key)       |
| `GET /<inference-prefix>/v1/models` (or 1.x `/v1/models`) | Client API Key                 |
| CPAMP Manager Server APIs after setup | CPAMP Admin Key                                    |

Do not mix these keys. CPA connections saved through setup or the panel are encrypted with `data.key` and written to SQLite. The one-click installer uses env/secret input only for a one-time import; after a successful import it is encrypted into SQLite and removed from the final runtime configuration. Manual env/secret deployments still read the key from their deployment environment. In the CPAMP Lightweight Panel, the browser holds the CPA Management Key.

### What if I forget the Admin Key?

Stop Manager Server, back up the data directory, then follow [Reset Admin Key](../operations/reset-admin-key.md).

### Startup or import reports conflicting CPA connection records (1.x Stable)

The message means the connection resolver cannot safely derive one connection from the historical SQLite rows, usually because partial records without a complete authority conflict. A complete `manager_config_v1` always wins; if it differs from stale legacy `setup`, Manager keeps the manager connection and canonicalizes setup without repair. A complete compatible legacy setup can also complete a partial manager row. If the resolver reports an unresolvable conflict, stop Manager Server, confirm the correct CPA URL and CPA Management Key, then repair explicitly:

```bash
cpa-manager-plus store-cpa-connection \
  --repair-conflict \
  --cpa-base-url '<cpa-url>' \
  --management-key-file '<key-file>' \
  --db-path '<usage.sqlite>' \
  --data-key-path '<data.key>'
```

The repair canonicalizes both rows to the connection you provide, keeps it encrypted at rest, and preserves collector settings and other data; startup then proceeds normally. See [backup and migration](../operations/backup.md).

### 401 from Manager Server

After setup, Manager Server endpoints require:

```text
Authorization: Bearer <CPAMP_ADMIN_KEY>
```

1.x Legacy examples (in v2, management APIs live under your committed `<control-prefix>/api/v2/*`):

```bash
curl -H "Authorization: Bearer <CPAMP_ADMIN_KEY>" \
  http://<cpamp-host>:18317/status
```

```bash
curl -H "Authorization: Bearer <CPAMP_ADMIN_KEY>" \
  http://<cpamp-host>:18317/v0/management/config
```

The CPA Management Key is not accepted for CPAMP Manager Server-only APIs.

### Web console requests fail behind Cloudflare Access or an authenticating reverse proxy (v2)

When v2 sits behind Cloudflare Access or a similar same-origin authenticating reverse proxy, Full Web fetch requests default (`false`) to `credentials: 'omit'` and may fail with `redirect: 'error'` because edge session cookies are omitted. Set `CPAMP_EDGE_AUTH_SAME_ORIGIN_COOKIES=true` (or `"edgeAuthSameOriginCookies": true` in `config.json`), restart CPAMP, and **reload the browser page** so the frontend picks up the server-injected `<meta>` tag. Even when enabled, only exact same-origin requests attach edge cookies, explicit CPAMP Admin Key Bearer authentication stays mandatory, and both Manager and Ingress strip `Cookie` before forwarding upstream to CPA. See [Authenticating reverse proxies and same-origin cookies](../deployment/reverse-proxy.md#edge-auth-same-origin-cookies).

## Request monitoring

### I changed CPA Panel repository, but monitoring is empty

Changing the CPA panel repository only changes the frontend served by CPA.

Request monitoring and historical analytics require Manager Server. The Docker example below is 1.x Legacy, with its entry at `:18317/management.html`; for v2 see [v2 Docker Installation](../deployment/docker.md), where the entry is the control prefix committed at installation or upgrade (existing `/console` installs keep `/console`):

```bash
docker run -d \
  --name cpa-manager-plus \
  --restart unless-stopped \
  -p 18317:18317 \
  -v cpa-manager-plus-data:/data \
  seakee/cpa-manager-plus:latest
```

Open:

```text
http://<host>:18317/management.html
```

Complete setup with:

```text
CPAMP Admin Key
CPA URL
CPA Management Key
```

CPAMP does not use the old External Usage Service setting.

### What if the monitoring page is empty?

Start with [Request Monitoring Troubleshooting](../troubleshooting/request-monitoring.md) to inspect `/status`, collector, usage queue, and retention.

Common causes:

```text
1. CPA usage publishing is not enabled
2. Manager Server is not configured
3. CPA URL is wrong from the Manager Server network perspective
4. CPA Management Key is wrong
5. CPA version is too old
6. Collector mode is incompatible with the network path
7. Multiple Manager Servers consume the same CPA usage queue
8. Manager Server was down longer than CPA queue retention
9. Poll interval is longer than the queue retention window
```

Check CPA usage publishing:

```yaml
usage-statistics-enabled: true
```

Or enable it through CPA Management API:

```bash
curl -X PUT \
  -H "Authorization: Bearer <CPA_MANAGEMENT_KEY>" \
  -H "Content-Type: application/json" \
  -d '{"value":true}' \
  http://<cpa-address>:8317/v0/management/usage-statistics-enabled
```

Check 1.x Legacy Manager Server status (in v2, check the console System Status view or `<control-prefix>/api/v2/*`):

```bash
curl -H "Authorization: Bearer <CPAMP_ADMIN_KEY>" \
  http://<cpamp-host>:18317/status
```

Important fields:

```text
events
collector.lastConsumedAt
collector.lastInsertedAt
collector.lastError
collector.totalInserted
```

If `collector.lastConsumedAt` is empty, Manager Server is not consuming events. Check CPA URL, Management API, CPA version, queue publishing, and collector errors.

If `collector.lastConsumedAt` changes but `collector.lastInsertedAt` does not, SQLite writes are failing. Check disk space, permissions, and `/data` mount.

If both change and `events` increases while the page stays empty, check browser filters, time range, hard-refresh the page, and verify `/v0/management/usage` (for v2, check [Runtime Status](../manual/runtime-status.md)).

### What is `unsupported RESP prefix 'H'`?

This usually means a RESP collector connected to an HTTP endpoint.

RESP mode must directly reach the CPA API port. It cannot pass through a normal HTTP reverse proxy. Recommended fix:

```text
USAGE_COLLECTOR_MODE=auto
```

On 1.x Legacy, use CPA `v6.10.8+` for the HTTP usage queue or the 1.x historical recommendation `v7.1.39+`; v2 supports CPA v8 only (current `v2` Embedded pins `v8.1.29`, historical `v2.0.0-beta.1` / `beta.2` pinned `v8.0.55` and `v2.0.0-beta.3`–`v2.0.0-beta.7` pinned `v8.1.12`; External requires CPA v8 at `v8.0.55` or newer within v8 plus actual qualification, rejecting `< 8` and `9+` without promising future major versions).

If you must use RESP, set CPA URL to a direct address:

```text
http://cli-proxy-api:8317
```

Do not use a public HTTPS reverse proxy domain.

### Can an HTTP reverse proxy proxy RESP?

No. RESP Pub/Sub and RESP pop must connect directly to the CPA API port. HTTP queue can go through an HTTP proxy.

For same-domain deployment, read [Reverse Proxy](../deployment/reverse-proxy.md). The 1.x Legacy path split below does not apply to v2 (v2 Ingress on `18317` serves `<control-prefix>` and Managed `<inference-prefix>`, requiring full prefixed pass-through with no stripping, while External model traffic still goes directly to the External CPA's real URL):

```text
/management.html        -> CPAMP
/usage-service/*        -> CPAMP
/v0/management/*        -> CPAMP
/v1/*                   -> CPA
/backend-api/codex/*    -> CPA
OAuth callbacks         -> CPA
Fallback routes          -> CPA
```

Use CPAMP Admin Key for CPAMP management paths and normal API keys for `/v1/*`.

### Usage from a downtime window is missing

CPA usage queue is memory-backed and has limited retention.

Default retention:

```text
60 seconds
```

Maximum:

```text
3600 seconds
```

If Manager Server is down longer than the retention window, that period usually cannot be recovered from CPA. Keep Manager Server running continuously.

### `/models` returns 428 or 503

1.x Stable: `/models` and `/v1/models` are compatibility-proxied by Manager Server. Before setup completes (no usable usage-service configuration) they return `428 Precondition Required` with the body `usage service is not configured`. Open:

```text
http://<cpamp-host>:18317/management.html
```

Finish setup first. `412` is not this path's status code.

v2: while installation is incomplete or an older Managed v2 installation awaits its one-time inference prefix completion, public ingress stays fail-closed with `503 gateway pending configuration`. Once configured, unprefixed `/v1/models` returns `404` on Managed v2 (no root fallback); clients must call `<inference-prefix>/v1/models` (which returns `503` while admission is pending, and strips `<inference-prefix>` once to forward to CPA once admitted). In External mode, clients call the External CPA's real URL directly. `:18317/management.html` returns 404 in v2.

### What if creating a v2 Client Key fails or returns an unknown outcome?

Do not create a duplicate key or send a blind `PUT`. In v2, a key is verified active only after encrypted Manager persistence, CPA write, and real client-authentication probing succeed. If activation fails (`not_applied`) or times out with an unknown result (`effect_unknown`), refreshing the page or restarting Manager recovers the original canonical key record and operation journal via its request ID: use **Retry gateway activation** on that existing key when failed, or run read-only **Check activation status** first when unknown. See [Client Configuration](../gateway/clients.md) for multi-key support (no 128-key cap), last-key protection, on-demand copy, and External rebind rules.

## Data and backups

### Docker rebuild lost data

Most likely `/data` was not mounted, or CPAMP started with the wrong empty volume or directory.

Correct (1.x Legacy example; v2 single-image uses `-v cpamp-data:/data`):

```bash
-v cpa-manager-plus-data:/data
```

Wrong (missing `/data` mount and using the floating `:latest` tag):

```bash
docker run seakee/cpa-manager-plus:latest
```

For production v2 deployments, pin an exact version and digest (for example, `seakee/cpamp:2.0.0-full@sha256:...`; note that `v2.0.0-beta.1` / `beta.2` were `linux/amd64`-only with bundled CPA `v8.0.55`, whereas `v2.0.0-beta.3+` publishes `linux/amd64` + `linux/arm64` multi-arch Index digests with bundled CPA `v8.1.29` (`v8.1.12` on `v2.0.0-beta.3`–`v2.0.0-beta.7`)), rather than unpinned floating tags like `:latest`, `:full`, or `:slim`. Mount the default persistent `cpamp-data` volume at `/data`, or opt in to [host bind storage](../deployment/host-bind-storage.md).

Watch volume names across versions and legacy migrations:

```text
old CPA-Manager volume:   cpa-manager-data
1.x Stable example:       cpa-manager-plus-data
v2 single-image:     cpamp-data
```

To recover the same v2 instance, verify its actual mount and backup rather than creating another empty volume. Never mount a 1.x data volume directly into v2; follow the [upgrade guide](../operations/update.md).

### Why do backups need data.key?

Back up the full data directory:

```text
usage.sqlite
usage.sqlite-wal
usage.sqlite-shm
data.key
```

CPA connections saved through setup or the panel are encrypted with `data.key` before being written to SQLite. If `data.key` is lost, the encrypted CPA Management Key cannot be recovered and the CPA connection must be saved again.

After a successful one-click import, the CPA Management Key is stored in the encrypted SQLite configuration; back up `data.key` together with SQLite. The installer's temporary `secrets/cpa-management-key` is normally removed, but may remain after a failed upgrade or skipped execution for a retry. Manual env/secret deployments must still back up their matching secret files together with the data directory.

### Does CPAMP upload data?

No telemetry is uploaded. CPAMP does not include analytics SDKs and does not require a cloud account. By default it connects only to the CPA Gateway you configure; optional features such as model price sync, OAuth, and provider checks call external services only when you explicitly configure or trigger them.

### What if a v2 upgrade reports lock permission errors or `upgrade_cpa_import_verify_failed`?

- **Separate real lock contention from permission/symlink errors**: only `upgrade_store_locked`, `upgrade_target_locked`, `upgrade_source_busy`, and `upgrade_cpa_source_locked` indicate genuine `flock` contention (stop the live source/target Manager or managed CPA); `upgrade_store_permission_denied`, `upgrade_store_lock_invalid`, and `upgrade_store_lock_failed` (plus source equivalents `upgrade_source_unreadable`, `upgrade_source_symlinked`, and `upgrade_source_lock_unavailable`) indicate permission, symlink, or read-only mount errors—never delete lock files or strip `01771` (`0:10002`) off `/data`.
- **`cpa-import` lineage verification and Beta.1/Beta.2 recovery**: current v2 (aligned to CPA `v8.1.29`) checkpoints settled items in `AdoptionSummary` so retries skip already-settled credentials; if `upgrade_cpa_import_verify_failed` (`destination_refresh_token_diverged` / `verify_mismatch`) or `upgrade_cpa_import_credential_conflict` (`identity_conflict`) triggers, import fails closed without blind overwrite until you inspect or re-authorize the credential. If an earlier `v2.0.0-beta.1` / `beta.2` upgrade failed mid-import after rotating destination OAuth refresh tokens, run the explicit rollback (`bin/upgrade-cpamp-v2.sh --state-dir <state-dir> --rollback` or `cpampctl migrate-from-v1 --rollback`) to keep 1.x untouched and retry from a clean target on the fixed release; see [Cross-UID lock compatibility and lineage verification](../operations/update.md#cross-uid-lock-and-ownership).
- **Large-database snapshot budgets**: source verification budgets for multi-hundred-MB `usage.sqlite` stores scale at `32 MiB/s` up to `20s` (aligned with `25s` frontend polling timeouts) and reuse verified snapshots while DB/WAL/SHM/journal identities remain unchanged; see [Large SQLite database upgrade snapshot budgets](../operations/update.md#large-db-snapshot-budget).

## Panel and releases

### CPAMP Lightweight Panel is missing monitoring or Model Prices

This is expected.

The CPAMP Lightweight Panel does not use Manager Server analytics and cannot attach to a separate Manager Server. For monitoring, dashboard analytics, model prices, API key aliases, usage import/export, and server inspection, open the Full Mode entry:

```text
v2:           https://<cpamp-host>/<control-prefix>   (committed at setup/upgrade; existing /console kept)
1.x Stable:   http://<cpamp-host>:18317/management.html
```

### CPAMP Lightweight Panel still shows the official or an older UI

Check that CPA configuration points at this project:

```yaml
remote-management:
  panel-github-repository: 'https://github.com/cpamp-hq/cpamp'
```

If the new panel still does not load, clear CPA's cached panel file and reload or restart CPA:

```bash
rm static/management.html
```

If `Disable Panel Auto Updates` is enabled, CPA only downloads the panel again when the cached file is missing.

### What is management.html in a release?

`management.html` is the single-file management panel shipped in release packages and loaded by CPA as the CPAMP Lightweight Panel; each v2 release and prerelease ships it too. The 1.x Legacy Manager Server hosts it at `:18317/management.html`; v2 Full Mode instead serves the console under the control prefix committed at setup or upgrade (existing `/console` deployments keep `/console`) and does not serve `/management.html` (404). The online documentation remains on GitHub Pages and is not distributed with install packages.

### Does the demo site connect to a real backend?

No. The live demo uses frontend mock data and does not need CPA, Manager Server, CPA Management Key, tokens, or SQLite.
