# Reverse proxy

Use a reverse proxy when one domain needs to serve both the CPAMP panel and CPA APIs. HTTP panels and HTTP APIs can be proxied; RESP Pub/Sub and RESP pop cannot go through a normal HTTP reverse proxy.

::: warning v2 entries, prefixes, and proxy rules differ from 1.x
v2 exposes only one Ingress port (`18317`) across single-image and native builds, and **new installations no longer use a fixed `/console` default or unprefixed `/v1/*`**:

- The console lives at the **Control Base Path** committed at installation or upgrade (for example `/<16-char-random>`, with frontend APIs at `<control-prefix>/api/v2/*`; existing v2 deployments that already committed `/console` keep `/console`).
- Managed (`New Managed`, `Adopt`, `Upgrade Managed`) model traffic lives under an **Inference Base Path** (or an explicitly confirmed shared prefix) as `<origin><inference-prefix>` followed by the original protocol subpath.
- **External mode** does not allocate a Manager inference prefix: clients connect directly to the External CPA's actual URL (with its own reverse proxy/ownership), while CPAMP serves only `<control-prefix>`.
- Your reverse proxy **must forward full prefixed paths unchanged to `18317`**: **never strip prefixes before forwarding** (CPAMP Ingress strips `<inference-prefix>` once internally; stripping at the proxy causes double-stripping or 404s), **never add a `/` redirect or unprefixed `/v1` fallback**, and keep **SSE streaming** (`proxy_buffering off`, long read timeout) plus **WebSocket** (`Upgrade` / `Connection`) working.

The split table, 1.x Nginx example, and `/management.html` troubleshooting below target **1.x Legacy** (and external CPA proxy references).
:::

This guide uses a 1.x Legacy same-domain setup (see the v2 notes and verification below for v2):

- CPAMP 1.x panel: `https://your-domain.com/management.html`
- CPAMP v2 console: `https://your-domain.com/<control-prefix>` (existing `/console` installs keep `/console`)
- CPAMP v2 Managed inference: `https://your-domain.com/<inference-prefix>/...` (External uses the External CPA's own real URL)
- CPA / CLI Proxy API (1.x or direct External): `https://your-domain.com/v1/...`
- CPA OAuth callbacks, Codex API, Amp routes, and other CPA-side endpoints

This applies to 1.x Legacy Full Docker / Manager Server mode. CPA itself serves `/management.html` for the CPAMP Lightweight Panel, so this mixed routing is usually unnecessary.

## Choose your scenario

| Goal                                        | Recommended approach                                                |
| ------------------------------------------- | ------------------------------------------------------------------- |
| Proxy only the CPAMP Lightweight Panel      | Send all management pages and APIs to CPA; do not use mixed routing |
| Use separate domains for CPAMP and CPA      | Simplest: send CPAMP to `18317` and CPA to `8317`                   |
| Use one domain for CPAMP panel and CPA APIs | Continue with the path-routing configuration on this page           |

For most deployments, use separate domains or subdomains for CPAMP and CPA. Read the full route table only when both must share one domain.

## Route boundaries

The table below is the **1.x Legacy** split (for v2, pass full prefixed paths—or the whole origin—unchanged to Ingress `18317` without splitting or stripping):

| Traffic                                      | Recommended backend | Notes                                                                                                                                                  |
| -------------------------------------------- | ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `/management.html` (1.x)                     | CPAMP `:18317`      | Manager Server-hosted management panel.                                                                                                                |
| `/usage-service/*`                           | CPAMP `:18317`      | Manager Server mode detection and config APIs.                                                                                                         |
| `/v0/management/*`                           | CPAMP `:18317`      | CPAMP handles usage, model-prices, aliases, dashboard, monitoring, and codex-inspection first; other management APIs are then proxied by CPAMP to CPA. |
| `/v0/resource/plugins/*`                     | CPAMP `:18317`      | Plugin page resources used by the CPAMP panel. CPAMP proxies them to CPA when needed.                                                                  |
| `/v8/management/config/api-keys[/*]`         | CPAMP `:18317`      | Read-only CPA v8 provider key groups, including group names and `auth_index`. CPAMP forwards `GET` only, accepts the CPAMP admin key only, and uses the saved CPA Management Key; other `/v8/management/*` paths are not forwarded. |
| `/v8/management/*` (everything else)         | Refused (404)       | Both CPAMP and the public Ingress refuse these; a reverse proxy must answer 404 explicitly instead of falling through to CPA, which would bypass CPAMP admin authorization. |
| `/models`                                    | CPAMP `:18317`      | Compatibility proxy to CPA after setup.                                                                                                                |
| `/v1/*`, `/v1beta/*`, `/backend-api/codex/*` | CPA `:8317`         | Actual model API, Codex API, and provider requests.                                                                                                    |
| OAuth callback                               | CPA `:8317`         | For example `/anthropic/callback` and `/codex/callback`.                                                                                               |
| New paths without explicit ownership         | CPA `:8317`         | Avoid blocking future CPA endpoints, except `/v8/management/*` (see above).                                                                             |
| RESP Pub/Sub / RESP pop                      | Direct CPA `:8317`  | Cannot go through an HTTP reverse proxy.                                                                                                               |

This `/v8/management/config/api-keys[/*]` read-only route belongs to the 1.x Legacy `/management.html` management surface. v2 does not serve `/management.html`, and the public Ingress refuses the whole `/v8/management/*` namespace (even under shared-entry mode, `/v8` and `/v0` stay blocked); CPA `v8.1.29` plugin management routes `/v8/management/plugin-routes/<plugin id>/*subpath` and plugin management endpoints registered under `/v0/management/<plugin-route>` are proxied only internally by the Manager for verified admins (using the saved CPA management key), and the public Ingress also returns `404` for them. Plugin pages themselves share the Console origin, which is the trusted-plugin trust boundary; see [Same-Origin Plugin UI & Trust Boundary](../manual/plugins.md#same-origin-plugin-ui-trust-boundary).

1.x Stable recommended architecture:

```text
Browser
  -> https://your-domain.com
      -> /management.html       -> CPAMP :18317
      -> /usage-service/*       -> CPAMP :18317
      -> /v0/management/*       -> CPAMP :18317
      -> /v0/resource/plugins/* -> CPAMP :18317
      -> /v8/management/config/api-keys[/*] -> CPAMP :18317
      -> /v8/management/* (rest)  -> 404 (not forwarded)
      -> /v1/*, /backend-api/*  -> CPA :8317
      -> fallback               -> CPA :8317
```

If the collector uses RESP, the Manager Server to CPA address should still be a direct CPA address, such as `http://cli-proxy-api:8317` or an internal IP. Do not point RESP connections at a public proxy entry that only handles HTTP.

## Prerequisites

CPA and CPAMP are two services. Common ports:

```text
CPA / CLI Proxy API: 8317
CPAMP:    18317
```

CPA must have Management API enabled:

```yaml
remote-management:
  secret-key: 'your CPA Management Key'
  allow-remote: true
```

Even when both containers are in the same Docker network, CPA usually does not see the request source as `localhost`, so `allow-remote: true` is required.

1.x Legacy recommended CPA version (1.x historical compatibility only; v2 supports CPA v8 only—current `v2` Embedded pins `v8.1.29` (`v8.0.55` on historical `v2.0.0-beta.1` / `beta.2`, and `v8.1.12` on `v2.0.0-beta.3`–`v2.0.0-beta.7`), External requires CPA v8 at `v8.0.55` or newer within v8 plus actual qualification—rejecting `< 8` and `9+` without promising future major versions):

```text
v7.1.39+
```

Minimum for HTTP usage queue:

```text
v6.10.8+
```

## Docker Compose example (1.x Stable two-container)

The example assumes:

- CPA service name: `cli-proxy-api`.
- CPAMP service name: `cpa-manager-plus`.
- Nginx, CPA, and CPAMP are in the same Docker network.
- Only Nginx exposes `80` / `443` publicly.

```yaml
services:
  cli-proxy-api:
    image: your-cpa-image:latest
    container_name: cli-proxy-api
    restart: unless-stopped
    volumes:
      - ./cliproxyapi/config.yaml:/app/config.yaml
      - ./cliproxyapi/auths:/app/auths
      - ./cliproxyapi/logs:/app/logs
    expose:
      - '8317'

  cpa-manager-plus:
    image: seakee/cpa-manager-plus:latest
    container_name: cpa-manager-plus
    restart: unless-stopped
    volumes:
      - ./cpa-manager-plus-data:/data
    expose:
      - '18317'
    depends_on:
      - cli-proxy-api

  nginx:
    image: nginx:alpine
    container_name: cpa-nginx
    restart: unless-stopped
    ports:
      - '80:80'
      # Expose 443 if HTTPS is enabled.
      # - "443:443"
    volumes:
      - ./nginx/conf.d:/etc/nginx/conf.d:ro
      # Mount certificates if HTTPS is enabled.
      # - ./nginx/ssl:/etc/nginx/ssl:ro
    depends_on:
      - cli-proxy-api
      - cpa-manager-plus
```

If CPA already runs on the host machine, omit the CPA service and point the Nginx upstream to a host-accessible address instead.

## Nginx HTTP example

The full split example below targets the **1.x Legacy** `/management.html` panel. For **v2**, do not reuse `location = / { return 302 /management.html; }` or the 1.x path split—the snippet below is a **self-contained minimal v2 `nginx.conf`** (`events` plus `http`-scoped `map $http_upgrade $connection_upgrade`, `upstream cpamp`, and `server` all live in the same config so `$connection_upgrade` is never undefined; if you use a `conf.d/*.conf` layout instead, keep `map` inside `http {}` in `nginx.conf` and place `upstream`/`server` in `conf.d/`, switching `127.0.0.1:18317` to `cpamp:18317` when Nginx shares the Docker Compose network):

```nginx
# Self-contained minimal v2 nginx.conf (http-scoped map, SSE + WebSocket enabled, exact encoded URI preserved)
events {
    worker_connections 1024;
}

http {
    map $http_upgrade $connection_upgrade {
        default upgrade;
        ''      close;
    }

    upstream cpamp {
        server 127.0.0.1:18317; # Use cpamp:18317 when Nginx shares the Docker Compose network
    }

    server {
        listen 80;
        server_name your-domain.com;

        client_max_body_size 64m;
        merge_slashes off; # Preserve duplicate slashes and raw encoded URIs for strict CPAMP Ingress checks

        location / {
            proxy_http_version 1.1;
            proxy_buffering off;
            proxy_request_buffering off;
            proxy_cache off;
            proxy_read_timeout 3600s;
            proxy_send_timeout 3600s;
            proxy_set_header Host              $http_host;
            proxy_set_header X-Real-IP         $remote_addr;
            proxy_set_header X-Forwarded-For   $proxy_add_x_forwarded_for;
            proxy_set_header X-Forwarded-Proto $scheme;
            proxy_set_header Upgrade           $http_upgrade;
            proxy_set_header Connection        $connection_upgrade;
            proxy_pass http://cpamp; # Keep no-URI proxy_pass (no trailing / and no rewrite) so the exact encoded URI is forwarded unchanged
        }
    }
}
```

Key boundaries:

- **No-URI `proxy_pass` and exact encoded URI**: keep `proxy_pass http://cpamp;` with no URI or trailing `/`, avoid `rewrite` or `$uri` rewrites, and keep `merge_slashes off;` so Nginx does not collapse `//` or decode/re-encode `%XX` segments before forwarding—delivering the exact client-sent encoded URI to CPAMP Ingress (`18317`) for strict prefix validation and stripping.
- **SSE and WebSocket**: `proxy_http_version 1.1;`, `proxy_buffering off;`, `proxy_request_buffering off;`, `proxy_cache off;`, long `3600s` timeouts, `Upgrade $http_upgrade`, and `Connection $connection_upgrade` support streaming SSE and WebSocket routes under `<inference-prefix>` (such as `/v1/responses`, `/openai/v1/...`, and `/backend-api/codex/...`).
- **Path rules and allowlists**: CPAMP Ingress itself validates `<control-prefix>`, `<inference-prefix>`, `/.well-known/cpamp-bootstrap` during initial claim, `/health`, and `/v0/resource/plugins/`, and rejects unprefixed `/v1/*`, `/management.html`, and `/v8/management/*`. Any proxy-level allowlist must forward those complete prefixes and bootstrap/health paths without stripping prefixes.
- **External mode boundary**: in External mode, CPAMP does not allocate an `<inference-prefix>` or proxy model traffic through `18317`. This proxy block only fronts the CPAMP control plane; model clients connect directly to the External CPA's own domain and reverse proxy (do not add an unprefixed `/v1/*` route or `:8317` fallback to the CPAMP vhost, and keep `/v8/management/*` blocked from public access on any External CPA proxy).

### Authenticating reverse proxies (Cloudflare Access) and same-origin cookies {#edge-auth-same-origin-cookies}

If CPAMP v2 runs behind Cloudflare Access or another same-origin authenticating reverse proxy, explicitly opt in to same-origin cookie forwarding so browser requests back to the CPAMP origin (including `/api/v2/*`) carry the proxy's session cookie (such as `CF_Authorization`). Leave this disabled when no authenticating edge proxy fronts CPAMP:

```dotenv
CPAMP_EDGE_AUTH_SAME_ORIGIN_COOKIES=true
```

You can alternatively set the matching field in `config.json` (when `CPAMP_EDGE_AUTH_SAME_ORIGIN_COOKIES` is set in the environment, it takes precedence and also covers pre-setup Bootstrap and Upgrade UI paths):

```json
{
  "edgeAuthSameOriginCookies": true
}
```

Security boundaries and reload requirements:

- **Disabled by default (`false`)**: by default, Full Web fetch paths use `credentials: 'omit'`, so browser cookies are never sent unless explicitly enabled.
- **Exact same-origin only**: when enabled, only **exact same-origin** requests switch to `credentials: 'same-origin'` to attach edge session cookies; cross-origin requests still stay `credentials: 'omit'`.
- **`redirect: 'error'` and mandatory CPAMP auth**: Full Web `fetch` calls enforce `redirect: 'error'`, so an expired edge session attempting an IdP redirect fails explicitly rather than following a cross-origin redirect silently (refresh the page to re-authenticate at the proxy). Edge cookies **never** grant CPAMP authentication or act as a session fallback—explicit CPAMP Bearer/Admin-Key authentication (or upgrade credentials) remains mandatory.
- **Both Manager and Ingress strip `Cookie` upstream to CPA**: both Manager (management and `/models` proxy paths) and Ingress (Gateway inference forwarding to CPA, stripping both `Cookie` and `Cookie2`) strip cookie headers before forwarding upstream to Managed or External CPA so edge session cookies never leak to CPA.
- **Page reload required after toggling**: CPAMP signals this mode by injecting `<meta name="cpamp-edge-auth-same-origin-cookies" content="true">` into served HTML. Whenever you toggle the setting and restart CPAMP, **reload the browser page** so the frontend picks up the updated `<meta>` tag.
- **Same-origin plugin pages**: enabled plugin pages share the Console origin (Full Web defaults to `rememberPassword = false`, keeping the Admin Key in memory rather than `localStorage['cli-proxy-auth']` unless the user opts in, and never exposing a raw CPA Management Key) and therefore share Console-origin cookies and storage, so enable only trusted plugins; edge authentication cookies still only affect same-origin browser requests to CPAMP and never grant CPAMP authority. See [Same-Origin Plugin UI & Trust Boundary](../manual/plugins.md#same-origin-plugin-ui-trust-boundary).

Full **1.x Legacy** `nginx.conf` split example:

Add this to the `http {}` block in `nginx.conf`:

```nginx
map $http_upgrade $connection_upgrade {
    default upgrade;
    ''      close;
}
```

Site config:

```nginx
upstream cpa_api {
    server cli-proxy-api:8317;
}

upstream cpamp {
    server cpa-manager-plus:18317;
}

server {
    listen 80;
    server_name your-domain.com;

    client_max_body_size 64m;

    proxy_http_version 1.1;
    proxy_read_timeout 3600s;
    proxy_send_timeout 3600s;
    proxy_buffering off;

    proxy_set_header Host              $host;
    proxy_set_header X-Real-IP         $remote_addr;
    proxy_set_header X-Forwarded-For   $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_set_header Upgrade           $http_upgrade;
    proxy_set_header Connection        $connection_upgrade;

    # Default entry point: CPAMP panel
    location = / {
        return 302 /management.html;
    }

    # ===== CPAMP =====

    location = /management.html { proxy_pass http://cpamp; }
    location = /health          { proxy_pass http://cpamp; }
    location = /status          { proxy_pass http://cpamp; }
    location = /setup           { proxy_pass http://cpamp; }

    # CPAMP compatibility and runtime APIs
    location ^~ /usage-service/ { proxy_pass http://cpamp; }

    # /v0/management/* goes to CPAMP first:
    # - usage / model-prices / api-key-aliases / dashboard / monitoring /
    #   codex-inspection / import-export are handled by CPAMP
    # - other CPA management APIs are proxied by CPAMP to CPA using the saved CPA Management Key
    #
    # Do not only configure location = /v0/management
    # Use the prefix match with trailing slash: /v0/management/
    location ^~ /v0/management/ { proxy_pass http://cpamp; }

    # CPAMP plugin page resources. Without this rule, plugin pages may be blank or return 404 for assets.
    location ^~ /v0/resource/plugins/ { proxy_pass http://cpamp; }

    # Read-only CPA v8 provider key groups. CPAMP forwards GET only, accepts the CPAMP
    # admin key only, and uses the saved CPA Management Key.
    # Nginx collapses leading // in the request target to a single / before forwarding,
    # so CPAMP's own path guard would never see a leading duplicate slash; refuse that
    # raw shape from $request_uri before location matching.
    if ($request_uri ~* "^(?:https?://[^/]+)?//+v8/management(?:/|\?|$)") {
        return 404;
    }
    location = /v8/management/config/api-keys   { proxy_pass http://cpamp; }
    location ^~ /v8/management/config/api-keys/ { proxy_pass http://cpamp; }

    # Every other /v8/management/* path is refused with 404:
    # - it must not reach CPA: /v8/management/config/* accepts GET/PUT/PATCH/DELETE
    #   there, so a direct hit would bypass CPAMP admin authorization and the public
    #   Ingress refusal;
    # - it must not reach CPAMP either, because CPAMP does not forward it.
    # Nginx prefers the exact match first and then the longest ^~ prefix, so the two
    # allowed locations above still win.
    location = /v8/management  { return 404; }
    location ^~ /v8/management/ { return 404; }

    # /models is provided through CPAMP's compatibility proxy
    # If CPAMP has not completed setup yet, this path returns 428 (usage service is not configured)
    location = /models          { proxy_pass http://cpamp; }

    # ===== CPA / CLI Proxy API =====

    # Actual OpenAI / Claude Code / Codex API requests should go directly to CPA
    location ^~ /v1/                 { proxy_pass http://cpa_api; }
    location ^~ /v1beta/             { proxy_pass http://cpa_api; }
    location ^~ /backend-api/codex/  { proxy_pass http://cpa_api; }
    location ^~ /api/                { proxy_pass http://cpa_api; }

    # CPA special routes and OAuth callbacks
    location = /v1internal:method    { proxy_pass http://cpa_api; }
    location = /healthz              { proxy_pass http://cpa_api; }
    location = /anthropic/callback   { proxy_pass http://cpa_api; }
    location = /codex/callback       { proxy_pass http://cpa_api; }
    location = /google/callback      { proxy_pass http://cpa_api; }
    location = /antigravity/callback { proxy_pass http://cpa_api; }

    # Fallback to CPA
    # This covers CPA root routes, Amp routes, and future CPA endpoints
    location / {
        proxy_pass http://cpa_api;
    }
}
```

## HTTPS

For HTTPS, only the listener and certificate settings change. Keep the same location routing rules:

```nginx
server {
    listen 443 ssl http2;
    server_name your-domain.com;

    ssl_certificate     /etc/nginx/ssl/your-domain.com/fullchain.pem;
    ssl_certificate_key /etc/nginx/ssl/your-domain.com/privkey.pem;

    # Keep the same proxy_set_header and location blocks as above.
}

server {
    listen 80;
    server_name your-domain.com;
    return 301 https://$host$request_uri;
}
```

In production, terminate TLS at the reverse proxy. Manager Server listens on `0.0.0.0:18317` by default. Use `HTTP_ADDR` to change it.

## Nginx runs on the host

If Nginx runs directly on the host instead of inside the Docker network, change the upstreams to host ports:

```nginx
upstream cpa_api {
    server 127.0.0.1:8317;
}

upstream cpamp {
    server 127.0.0.1:18317;
}
```

Make sure both services expose ports to the host:

```yaml
ports:
  - '8317:8317'
```

```yaml
ports:
  - '18317:18317'
```

## CPAMP first setup (1.x Stable)

For v2, do not use this `/management.html` first-setup flow; run host `cpamp initialize` and complete the browser Handoff wizard as described in [v2 Docker deployment](./docker.md).

Open:

```text
https://your-domain.com/management.html
```

During first setup, enter:

```text
Admin Key:          cpamp_... from CPAMP startup logs or the secret file
CPA URL:            http://cli-proxy-api:8317
CPA Management Key: CPA remote-management.secret-key
```

Important notes:

- CPAMP panel login uses the CPAMP Admin Key.
- The CPA Management Key is stored server-side and used by CPAMP when talking to CPA.
- The recommended CPA URL is the Docker internal URL: `http://cli-proxy-api:8317`.
- Avoid using the public domain itself as the CPA URL, because it creates a loop like `CPAMP -> Nginx -> CPAMP/CPA`, which makes troubleshooting harder.

If CPAMP runs directly on the host, the CPA URL can be:

```text
http://127.0.0.1:8317
```

If CPAMP runs in Docker and CPA runs on the host, Docker Desktop may support:

```text
http://host.docker.internal:8317
```

For Linux Docker environments, it is usually better to put CPA and CPAMP in the same Docker network and use the service name.

## Verification

After configuring Nginx, test in this order. The first block targets **v2**; the commands afterward target the **1.x Legacy** `/management.html` panel.

The v2 console lives at the `<control-prefix>` committed at setup or upgrade (existing `/console` deployments keep `/console`) and returns HTML only on browser-style navigation (`Accept: text/html`):

```bash
# 1. v2 console should return 200 with Accept: text/html (substitute your committed <control-prefix>)
curl -sI -H 'Accept: text/html' https://your-domain.com/<control-prefix>

# 2. Managed inference requests must include <inference-prefix> and a Client Key (unstripped)
curl -i https://your-domain.com/<inference-prefix>/v1/models \
  -H "Authorization: Bearer your Client API Key"

# 3. Unprefixed /v1/models must not fall back on Managed v2 (404 once configured, or 503 while pending)
curl -i https://your-domain.com/v1/models
```

A plain `curl -I https://your-domain.com/<control-prefix>` (curl sends `Accept: */*` by default) returns 404 by design; that does not mean the console is unavailable. In External mode, test `/v1/models` directly against the External CPA's actual URL. Check the console's Access Info / Key Workspace for the verified endpoints.

**1.x Stable** verification commands:

```bash
# 1. CPAMP panel should be reachable
curl -I https://your-domain.com/management.html

# 2. CPAMP health check
curl -i https://your-domain.com/health

# 3. CPA health check
curl -i https://your-domain.com/healthz

# 4. CPAMP runtime info
curl -i https://your-domain.com/usage-service/info

# 5. CPA API request, should hit CPA
curl -i https://your-domain.com/v1/models \
  -H "Authorization: Bearer your API Key"

# 6. CPAMP-proxied management API, should hit CPAMP first and then CPA
curl -i https://your-domain.com/v0/management/config \
  -H "Authorization: Bearer your CPAMP Admin Key"

# 7. Plugin resource path should hit CPAMP. A missing resource may return 404,
# but it should not be sent to the wrong upstream by Nginx.
curl -i https://your-domain.com/v0/resource/plugins/

# 8. Read-only CPA v8 provider key groups; requires the CPAMP Admin Key, and the
# public Ingress denies this namespace.
curl -i https://your-domain.com/v8/management/config/api-keys \
  -H "Authorization: Bearer your CPAMP Admin Key"
```

## Troubleshooting

### `/management.html` opens, but setup cannot save the CPA URL (1.x Stable)

Check whether the CPAMP container can reach CPA:

```bash
docker exec -it cpa-manager-plus sh
wget -O- http://cli-proxy-api:8317/healthz
```

If it fails, check:

- Whether CPA and CPAMP are in the same Docker network.
- Whether CPA listens on `0.0.0.0:8317`.
- Whether the service name is really `cli-proxy-api`.
- Whether the CPA container is running.
- Whether `remote-management.allow-remote` is set to `true`.

### Which key should I use?

In CPAMP Full Docker / Manager Server mode:

```text
Panel login:        CPAMP Admin Key
CPA connection:     CPA Management Key
Normal API request: CPA API Key
```

Do not mix these three keys.

### `/models` returns 428

This usually means CPAMP has not completed first setup yet (no usable usage-service configuration). Open:

```text
https://your-domain.com/management.html
```

Complete setup first, then retry.

### Request monitoring has no data

Check these items in order:

1. CPA Management API is enabled.
2. CPA Management Key is correct.
3. Request monitoring is enabled in CPAMP.
4. CPA usage publishing is enabled.
5. CPA version supports HTTP usage queue.
6. No other CPAMP / Usage Service instance is consuming the same CPA usage queue.
7. CPAMP keeps running continuously so queue items do not expire before collection.

For more checks, see [Request Monitoring Troubleshooting](../troubleshooting/request-monitoring.md).

### `/v1/models` returns 401

`/v1/models` is a CPA API route, not a CPAMP management route. Use a normal API Key:

```bash
curl -i https://your-domain.com/v1/models \
  -H "Authorization: Bearer your API Key"
```

Do not use the CPAMP Admin Key or CPA Management Key.

### `/v0/management/config` returns 401

In this setup, this path goes to CPAMP first. In Full Docker / Manager Server mode, browser-side login uses the CPAMP Admin Key. If you manually call management APIs with curl, use the CPAMP Admin Key first:

```bash
curl -i https://your-domain.com/v0/management/config \
  -H "Authorization: Bearer your CPAMP Admin Key"
```

### Some new CPA endpoints do not work

Make sure the fallback rule exists:

```nginx
location / {
    proxy_pass http://cpa_api;
}
```

This ensures future CPA endpoints are not blocked just because they do not have explicit Nginx location rules yet.

`/v8/management/*` is the one exception: it must stay outside the fallback (everything there is a 404 except `/v8/management/config/api-keys[/*]`, which goes to CPAMP), or CPA's v8 management writes would be exposed directly.

### Plugin pages are blank or plugin resources return 404

Make sure plugin resources go to CPAMP:

```nginx
location ^~ /v0/resource/plugins/ { proxy_pass http://cpamp; }
```

The CPAMP panel uses this path to load plugin page resources. Do not send it to the normal CPA fallback, or a plugin menu may appear while its page content fails to load. CPA `v8.1.29` plugin management routes `/v8/management/plugin-routes/<plugin id>/*subpath` are proxied only internally by CPAMP and must not be exposed by a reverse proxy; the public Ingress still returns `404` for `/v8/management/*`. Plugin pages share the Console origin; see [Same-Origin Plugin UI & Trust Boundary](../manual/plugins.md#same-origin-plugin-ui-trust-boundary) for the trust boundary.

### Should `/config`, `/logs`, and `/auth-files` be proxied to CPAMP?

Usually, do not add them at first. Start with:

```nginx
location ^~ /v0/management/ { proxy_pass http://cpamp; }
location ^~ /v0/resource/plugins/ { proxy_pass http://cpamp; }
location ^~ /usage-service/ { proxy_pass http://cpamp; }
```

If the CPAMP panel later shows 401 / 404 on configuration, logs, or Credential Management, add precise routing rules based on the actual failing path.

Avoid sending every uncertain path to CPAMP by default, because it may interfere with native CPA routes or future CPA endpoints.

### Requests fail with redirect errors behind Cloudflare Access or an authenticating proxy (v2)

If CPAMP v2 sits behind Cloudflare Access or a similar same-origin authenticating reverse proxy and Full Web requests fail due to missing edge cookies or `redirect: 'error'`:

1. Set `CPAMP_EDGE_AUTH_SAME_ORIGIN_COOKIES=true` in the container environment or `/opt/cpamp/cpamp.env` (or `"edgeAuthSameOriginCookies": true` in `config.json`; default is `false`).
2. Restart CPAMP and **reload the browser page** so the frontend receives the server-injected `<meta name="cpamp-edge-auth-same-origin-cookies" content="true">` tag (if the proxy session expired, reloading lets the proxy complete sign-in first).
3. Explicit CPAMP Admin Key Bearer authentication remains mandatory after the proxy forwards traffic; see [Authenticating reverse proxies and same-origin cookies](#edge-auth-same-origin-cookies) for full boundaries.
