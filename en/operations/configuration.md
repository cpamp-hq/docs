# Configuration and data directory

CPAMP stores its core data locally. During deployment, identify three things first: where SQLite lives, how `data.key` is stored, and where the admin key comes from.

## Key files

| File               | Description                                                                           |
| ------------------ | ------------------------------------------------------------------------------------- |
| `usage.sqlite`     | SQLite database for request events, configuration, prices, aliases, and related data. |
| `usage.sqlite-wal` | SQLite WAL file. Back it up when present.                                             |
| `usage.sqlite-shm` | SQLite SHM file. Back it up when present.                                             |
| `data.key`         | Data key used to encrypt sensitive configuration written to SQLite.                   |

Docker defaults:

```text
/data/usage.sqlite
/data/data.key
```

Native package defaults:

```text
./data/usage.sqlite
./data/data.key
```

## v2 environment variables

Use `CPAMP_CONFIG`, `CPAMP_ADMIN_KEY` / `CPAMP_ADMIN_KEY_FILE`, `CPAMP_DATA_KEY` / `CPAMP_DATA_KEY_FILE` / `CPAMP_DATA_KEY_PATH`, `CPAMP_PPROF_ADDR`, `CPAMP_UPDATE_INDEX_URL`, and `CPAMP_PREFLIGHT_TIMEOUT`. For these renamed settings, v2 reads `CPAMP_*` first and falls back to `CPA_MANAGER_*` when the corresponding new variable is unset. Do not maintain both sets; set the initial Admin Key for Fresh deployments in the browser wizard.

On low-RAM or memory-limited v2 deployments, `cpamp-launcher` automatically computes `GOMEMLIMIT` soft budgets for the managed process group (Embedded CPA ~`40%`, passed via `CPAMP_RUNTIME_CPA_GOMEMLIMIT`; Manager Server `30%`; Runtime Supervisor and Ingress `7%` each). Set `GOMEMLIMIT` explicitly to override the default computation. See [Docker deployment](../deployment/docker.md#hardware-sizing-and-memory-guardrails) and [Native packages](../deployment/native.md#hardware-sizing-and-memory-guardrails) for sizing baselines and recovery behavior.

The native systemd service reads its deployment environment from `/opt/cpamp/cpamp.env`. In Docker bind mode, `CPAMP_DATA_DIR` is the **Compose host path**, not the container data path, which remains `/data`. See [Host bind storage](../deployment/host-bind-storage.md).

If CPAMP v2 runs behind Cloudflare Access or another same-origin authenticating reverse proxy, set `CPAMP_EDGE_AUTH_SAME_ORIGIN_COOKIES=true` (or `"edgeAuthSameOriginCookies": true` in `config.json`; the env var takes precedence and defaults to `false`), restart the service, and **reload the browser page** to pick up the server-injected `<meta>` tag. When enabled, only exact same-origin requests attach edge session cookies (default is `credentials: 'omit'`), `redirect: 'error'` and mandatory CPAMP Bearer/Admin-Key authentication stay enforced, and both Manager and Ingress strip `Cookie` before forwarding upstream to CPA; see [Authenticating reverse proxies and same-origin cookies](../deployment/reverse-proxy.md#edge-auth-same-origin-cookies).

## Admin Key (1.x Legacy startup env vars)

The `CPA_MANAGER_ADMIN_KEY` / `CPA_MANAGER_ADMIN_KEY_FILE` startup variables and one-time log-generated key flow below apply to **1.x Legacy**; **v2** uses the host `cpamp initialize` Handoff URL to set the Admin Key in the browser wizard (see [v2 Docker deployment](../deployment/docker.md)).

1.x Stable Full Docker and native Manager Server modes use a `cpamp_...` admin key for login.

Configure it with:

| Variable                     | Description                     |
| ---------------------------- | ------------------------------- |
| `CPA_MANAGER_ADMIN_KEY`      | Pass the admin key directly.    |
| `CPA_MANAGER_ADMIN_KEY_FILE` | Read the admin key from a file. |

If it is not configured, the first startup generates a random admin key and prints it to the logs. It will not be shown again.

## CPA Management Key

CPAMP uses the CPA Management Key to access the CPA management API.

The `install-cpamp.sh` one-time `CPA_UPSTREAM_URL` / `CPA_MANAGEMENT_KEY` import flow and manual env-var compatibility behavior below apply to **1.x Legacy**; **v2** configures New Managed, Adopt, or External CPA connections through the `cpamp initialize` browser Handoff wizard (for 1.x-to-v2 upgrades, see [Upgrade and Rollback](./update.md)).

Where it is stored depends on the configuration source:

- CPA connections saved through setup or the panel are encrypted with `data.key` and written to SQLite.
- The one-click installer accepts `CPA_UPSTREAM_URL` and `CPA_MANAGEMENT_KEY` / `CPA_MANAGEMENT_KEY_FILE` as one-time import inputs. After a successful import, it encrypts the connection into SQLite with `data.key` and removes the temporary `secrets/cpa-management-key`. Manual deployments may still use these environment variables as a compatibility runtime mode, but that is not the installer's final state.

The configuration API returns only the `managementKeyConfigured` status; it never returns a reversibly decrypted CPA Management Key. Manager Server decrypts the key only when proxying requests, so the browser never receives a raw CPA Management Key. Enabled plugin pages share the Console origin (Full Web defaults to `rememberPassword = false`, keeping the Admin Key in memory rather than `localStorage['cli-proxy-auth']` unless the user opts in), so enable only trusted plugins; see [Same-Origin Plugin UI & Trust Boundary](../manual/plugins.md#same-origin-plugin-ui-trust-boundary) for the plugin trust boundary.

For v2 Managed (built-in CPA) deployments, if you need the built-in CPA Management Key for disaster recovery, troubleshooting, data migration, or exiting CPAMP management, use the offline CLI command `cpamp export-cpa-management-key` while stopped; see [Export CPA Management Key](./export-cpa-management-key.md).

Connection records follow these authority rules: a complete `manager_config_v1` is authoritative and canonicalizes a stale legacy `setup` mirror; a complete compatible setup can complete a partial manager row. When no complete authority exists and partial records conflict, the server refuses to guess and requires an explicit `store-cpa-connection --repair-conflict` repair.

The CPAMP Lightweight Panel is hosted by CPA and continues to follow CPA-port access semantics; its browser-held key path is separate from Manager Server's server-side storage.

## Collection configuration

Collection transport depends on the runtime mode:

- **Embedded / Managed CPA (default v2 managed mode)**: locked to push-based RESP `subscribe` (after subscribe, pending backlog is replayed via independent-connection RESP `LPOP`/`RPOP`, so queued records are not lost). Polling-only settings (`pollIntervalMs`, `popSide`, `tlsSkipVerify`) are hidden/locked in the Configuration UI, and API requests that try to switch Embedded mode away from `subscribe` are rejected with `400`.
- **External CPA**: supports `auto` (recommended default), `subscribe`, and `http`. In `auto` mode, Manager Server prefers `subscribe`; it immediately falls back to HTTP polling on structural subscribe incompatibility (for example HTTP-only reverse proxies) or after bounded transient errors (zero-retry circuit break on auth refusal to avoid CPA IP bans), then periodically probes and auto-promotes back to `subscribe` with exponential backoff (`1m -> 30m`). Explicit `http` mode stays on HTTP polling.
- **Legacy (1.x) mode**: retains full collector mode selection.

Recommended setting:

```text
USAGE_COLLECTOR_MODE=auto
```

Auto mode tries RESP Pub/Sub, HTTP queue, and RESP pop in order.

Constraints:

- RESP connections must connect directly to the CPA API port, usually `8317`.
- HTTP queue can go through an HTTP proxy.
- `pollIntervalMs` should not exceed the CPA usage queue retention.
- CPA retention defaults to 60s and is capped at 3600s.
- Only one Manager Server should consume the same CPA queue.
