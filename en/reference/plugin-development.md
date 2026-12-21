---
title: Third-party plugin development and open access
description: Two-tier third-party plugin open-access specification for CPA v8.1.29 and CPAMP v2, covering same-origin zero-modification CPAMC compatibility (direct same-origin in Panel Lite; automatic declared-route forwarding in Full Web), Extension Manifest v1, Plugin Host Bridge v1 (window.parent.__CPAMP_PLUGIN_HOST__ getBridgeContext() / request() / refreshBridge()), opt-in native UI kit (@layer cpamp-base), account-detail drawer tabs, unified OAuth grid parity, and author checklist.
---

# Third-party plugin development and open access

CPAMP v2 offers a **two-tier open-access model** for CPA third-party plugins: existing plugins built for official CPAMC (`router-for-me/Cli-Proxy-API-Management-Center`) continue running out of the box for UI pages, static assets, and basic OAuth entries (under Panel Lite they reach CPA `/v0/management/*` directly same-origin; under Full Web, plugin-owned `/v0/management/<subpath>` routes declared in `management_routes` are automatically forwarded through Plugin Host Bridge v1 by a static early-boot route shim), while plugins calling management APIs in Full Web mode or opting into the declarative extension manifest integrate via **Plugin Host Bridge v1**, native visual integration, global provider branding, unified OAuth metadata, and account drawer tabs.

> **Prerequisite baseline**: Extension manifest discovery and plugin management routes require **CPA `>= v8.1.29`** and **`pluginabi` `schema_version >= 6`** (where CPA preserves raw JSON bodies on plugin management responses without HTML-escaping strings; multi-provider OAuth identifiers and entries require `schema_version >= 10`).

## Two-tier open-access model

| Capability | Tier 1: Same-origin CPAMC compatibility (including L1 automatic declared-route forwarding) | Tier 2: CPAMP Native Open-Access Extension (Manifest v1) |
| --- | --- | --- |
| Runtime container | Same-origin iframe at origin root `/v0/resource/plugins/<pluginId>/*` | Same-origin iframe + optional `GET /v0/management/cpamp-ext/<pluginId>/manifest` |
| Default canvas surface | Solid opaque `--app-surface-strong` (`#ffffff` light / `#1b1f2a` dark) | Opt-in transparent iframe with matching `color-scheme`, blending into host `.app-background` gradient |
| Host theme and context | Injects `@layer cpamp-base` CSS variables, `data-cpamp-plugin-host`, and `cpamp:plugin-theme` / `cpamp:plugin-locale` / `cpamp:plugin-host-context` | Additionally injects the opt-in native visual kit (`#cpamp-plugin-native-ui`, also inside `@layer cpamp-base`) |
| Network probe overhead | **Zero extra probes** (no 404 noise when no manifest route is declared) | Fetched only when the plugin declares the manifest route (cached by generation & SHA-256) |
| Global branding and icons | Uses plugin metadata name, icon, and default OAuth entries | Localized names/descriptions and dark-mode `logoDark` (icons and names propagate to account tabs, rows, drawer headers, and OAuth tiles; Monitoring consumes localized names) |
| OAuth grid integration | Joins the unified OAuth & Device Code grid with default browser flow | Declares `flow` (`browser` / `device`), `supportsCallback`, `region`, and localized copy/placeholders |
| Account detail extensions | Built-in Overview, Quota, Models, Config, and Diagnostics tabs only | Mounts up to 3 lazy-loaded `account-detail` drawer tabs on plugin-owned accounts with gated IPC actions |
| Management API & auth access | **Automatic declared-route forwarding**: in Full Web, a static early-boot route shim automatically forwards same-origin `/v0/management/<subpath>` paths declared in `management_routes` through Plugin Host Bridge v1 (`target: "route"` -> `/v8/management/plugin-routes/<id>/*`); the host mediates the call, adds `X-CPA-Plugin-Generation` and optional `X-CPA-Plugin-SHA256` (only when an artifact digest is reported), and never exposes management keys to plugins; `panel-lite` reaches CPA `/v0/management/*` directly same-origin; Full Web defaults to `rememberPassword = false`, keeping management keys out of `localStorage['cli-proxy-auth']` | **Explicit `Host Bridge v1`**: `target: "config"` with `ETag`/`If-Match` conditional configuration, no plugin login form, `refreshBridge`, `nativeKit`, drawer tabs, and the unified OAuth grid; `target: "route"` proxies `/v8/management/plugin-routes/*` against the declared `managementRoutes` allowlist (`2 MiB` JSON body cap + `X-CPA-Plugin-Generation` and optional `X-CPA-Plugin-SHA256` binding) |

## Prerequisites and manifest discovery contract

### Plugin route declaration

To enable Tier 2 manifest discovery, a plugin declares the exact route below in `management_routes` returned by CPA `GET /v8/management/plugins`:

```json
{
  "method": "GET",
  "path": "/v0/management/cpamp-ext/<pluginId>/manifest"
}
```

If the plugin is not effectively enabled (`effective_enabled: false`), is fused (`fused: true`), has an invalid plugin ID, lacks a positive integer `runtime_generation`, or omits this exact route declaration, the Console sends zero manifest requests.

### Host fetch and proxy contract

The Console fetches `/v8/management/plugin-routes/<pluginId>/cpamp-ext/<pluginId>/manifest` using native `fetch()`, while the Go Manager proxy enforces strict transport and isolation guards:

| Stage | Contract and safeguard |
| --- | --- |
| Request headers and caching | Sends `Accept: application/json`, `X-CPA-Plugin-Generation: <runtime_generation>`, and optional 64-hex `X-CPA-Plugin-SHA256` when an artifact digest is reported; disables redirects (`redirect: "error"`) with `cache: "no-store"`; Console caches validated manifests per `(pluginId, runtimeGeneration, artifactSha256)` |
| Timeout and size cap | Both frontend and Go proxy enforce a **3-second (`3000 ms`) timeout** and a **hard `64 KiB` (`65536`-byte) cap**; the Go Manager proxy sends `Accept-Encoding: identity` upstream and fails closed with `502` if upstream responds with non-`identity` encodings such as `gzip`/`br` |
| Content-Type and JSON bounds | Strictly requires `application/json` (rejects `text/html`, `application/octet-stream`, or missing media type); parser bounds nesting depth `<= 12`, total keys `<= 512`, total nodes `<= 2048`, and strips `__proto__`, `constructor`, and `prototype` keys |
| `409` generation mismatch retry | When upstream returns `409` with JSON `error`/`code` equal to `plugin_generation_mismatch` or `plugin_artifact_mismatch`, Console clears cache, reloads the plugin catalog, and retries **once** |
| Go proxy isolation | Manager strips `Set-Cookie` / `Set-Cookie2` (including chunked trailers) on all `/v8/management/plugin-routes/*` responses; `2xx` plugin responses never reset `callerAuthGuard`; External prechecks still fail closed (`409` if already refused), then release the global credential gate without latching External refusals on plugin `401`/`403` |
| Client revocation isolation | A `401`/`403`/`404` on `/plugins` or `401`/`403` on any concurrent manifest fetch immediately wipes cached catalog and manifests, aborts sibling requests, cancels active plugin OAuth attempts, and closes stale config drawers |

> **General route payload tiers**: The `3s` / `64 KiB` / `Accept-Encoding: identity` limits above apply specifically to `GET .../cpamp-ext/<pluginId>/manifest` discovery requests. General declared plugin routes under `/v8/management/plugin-routes/*` allow up to **`2 MiB`** (`2,097,152` bytes) for JSON request bodies in the Go proxy (`413` above `2 MiB`, `415` on unsupported `Content-Encoding`), while legacy `/v0/management/*` plugin endpoints retain their **`256 KiB`** cap.

### Manifest Schema v1 example and field reference

```json
{
  "schemaVersion": 1,
  "ui": {
    "nativeKit": true,
    "shell": "contained"
  },
  "locales": {
    "zh-CN": { "name": "示例扩展", "description": "第三方账号与用量扩展" },
    "en": { "name": "Example Extension", "description": "Third-party account and usage extension" }
  },
  "providers": {
    "acme-cloud": {
      "name": "Acme Cloud",
      "locales": {
        "zh-CN": { "name": "Acme 云服务", "description": "支持 OAuth 与实时配额" }
      },
      "logo": "/v0/resource/plugins/acme-plugin/assets/logo.png",
      "logoDark": "/v0/resource/plugins/acme-plugin/assets/logo-dark.png",
      "oauth": {
        "flow": "device",
        "region": "Global",
        "supportsCallback": true,
        "description": {
          "en": "Sign in via Acme device verification code.",
          "zh-CN": "通过 Acme 设备码完成授权登录。"
        },
        "callbackHint": {
          "en": "Paste the full localhost redirect URL if remote callback fails.",
          "zh-CN": "远程回调无法自动完成时，请粘贴完整回调 URL。"
        },
        "callbackPlaceholder": "http://localhost:3000/callback?code=...&state=..."
      }
    }
  },
  "drawerTabs": [
    {
      "id": "quota-detail",
      "target": "account-detail",
      "providers": ["acme-cloud"],
      "label": { "en": "Acme Quota", "zh-CN": "Acme 配额" },
      "entry": "/v0/resource/plugins/acme-plugin/tabs/quota.html",
      "order": 10
    }
  ]
}
```

| Field path | Type / constraint | Description |
| --- | --- | --- |
| `schemaVersion` | Fixed number `1` | Only supported manifest version; any other value or type fails closed and discards the manifest |
| `ui.nativeKit` | `boolean` (optional) | When `true`, injects the native visual kit and activates transparent frame rendering; `false` suppresses kit activation |
| `ui.shell` | `"contained"` \| `"full-bleed"` (optional) | `contained` adds standard page padding (`20px` desktop / `12px` mobile) matching native Console views; defaults to `full-bleed` |
| `locales` | `Record<lang, { name?, description? }>` | Plugin-level localized fallback name (`64` chars) and description (`240` chars), capped at 32 valid locale tags |
| `providers.<providerKey>` | Object map | `<providerKey>` is lowercased with `_` converted to `-` and strictly intersected with server-owned non-reserved providers |
| `providers.<key>.name` / `locales` | String / locale map | Display name precedence: `provider.locales[lang]` > `provider.name` > `oauth_provider_entries[].name` > `manifest.locales` > plugin title |
| `providers.<key>.logo` / `logoDark` | Owned plugin asset or raster data URI | Accepts `/v0/resource/plugins/<pluginId>/...` or `<= 64 KiB` base64 `png`/`jpeg`/`webp`; blocks `data:image/svg+xml` and external URLs |
| `providers.<key>.oauth.flow` | `"browser"` \| `"device"` | Controls unified OAuth grid subtitle and flow dialog mode (defaults to `"browser"`) |
| `providers.<key>.oauth.supportsCallback` | `boolean` | Controls whether the remote callback URL paste step is shown in the OAuth dialog (defaults to `true`) |
| `providers.<key>.oauth.region` | `string` (max `32`) | Rendered in the OAuth tile subtitle, such as `Device code · CN` |
| `providers.<key>.oauth.description` | `string` \| `Record<string, string>` | Modal description copy (max `240` chars) |
| `providers.<key>.oauth.callbackHint` / `callbackPlaceholder` | `string` \| locale map | Remote callback instructions and input placeholder (`240` chars in manifest; `callbackPlaceholder` is rendered up to `160` chars in the OAuth dialog) |
| `drawerTabs` | Array (max `3` accepted per plugin) | Account detail drawer extension tabs; extra valid entries beyond 3 are ignored |
| `drawerTabs[].id` | `^[a-z0-9][a-z0-9-]{0,47}$` | Unique within the plugin; resolves internally as `plugin:<pluginId>:<tabId>` |
| `drawerTabs[].target` | Fixed `"account-detail"` | Only `account-detail` is supported; other targets are skipped |
| `drawerTabs[].providers` | `string[]` (optional) | When omitted or empty, defaults to all server-owned non-reserved providers of the plugin; otherwise intersected with that set |
| `drawerTabs[].label` | `string` \| `Record<string, string>` (required) | Tab label shown in the drawer (max `32` chars), resolved by active UI locale |
| `drawerTabs[].entry` | `"/v0/resource/plugins/<pluginId>/..."` | Strictly bound to the exact case-sensitive `pluginId`; forbids query strings, `#`, `..`, `\`, and trailing `/` |
| `drawerTabs[].order` | `number` (optional, default `0`) | Ascending sort order; ties break by ascending ASCII code-point order on `tabId` |

### Server-derived ownership and built-in reservation

To prevent third-party plugins from hijacking built-in providers or another plugin's accounts, branding, and re-authentication flows, CPAMP mirrors CPA's deterministic ownership arbitration in the browser:

1. **Eligibility**: Only plugins with `effective_enabled !== false`, `fused !== true`, and a valid `plugin.id` participate.
2. **Server-derived intersection**: A plugin's eligible provider set is derived strictly from CPA `/v8/management/plugins` metadata: `oauth_provider` ∪ `oauth_providers[]` ∪ `oauth_provider_entries[].identifier` ∪ `quota_provider` ∪ `credential_provider(s)`. Any unowned key in manifest `providers` or `drawerTabs[].providers` is dropped.
3. **Reserved built-in providers and aliases**: The following `23` keys and their underscore forms (`anti_gravity`, `gemini_cli`, `kimi_ai`, `x_ai`, `openai_compatibility`) are **permanently reserved** and cannot be claimed for branding, OAuth tiles, re-auth, or drawer tabs:
   `codex`, `anthropic`, `claude`, `antigravity`, `anti-gravity`, `gemini`, `gemini-cli`, `aistudio`, `vertex`, `qwen`, `iflow`, `kimi`, `kimi-ai`, `xai`, `x-ai`, `grok`, `devin`, `meta`, `muse`, `siwc`, `openai`, `openai-compatibility`, `unknown`.
4. **Deterministic arbitration and tie-breaking**: When multiple active plugins claim the same external provider slug, **higher finite `priority` wins** (unspecified or non-finite values default to `0`, matching CPA `internal/pluginhost/snapshot.go`); equal priorities break by ascending **ASCII code-point order (`<`)** on `plugin.id` (for example, `'Z-plugin' < 'a-b' < 'a-plugin' < 'a_b'`).

## Opt-in native visual kit and starter template

### Opt-in and opt-out controls

- **Enable via either**:
  - Adding `<html data-cpamp-ui="native">` in the plugin document (optionally with `data-cpamp-shell="contained"`); or
  - Setting `"ui": { "nativeKit": true, "shell": "contained" }` in the Extension Manifest.
- **Opt out when needed**:
  - Add `<meta name="cpamp-native-ui" content="off">` in `<head>` to suppress the native UI kit even if the manifest enables `nativeKit`;
  - Add `<html data-cpamp-theme="self">` if the plugin manages its own `data-theme`, `theme-dark`/`theme-light` classes, and `color-scheme` while still receiving host CSS variables.

### Cascade layering and transparent canvas

- When `nativeKit` is active, the iframe surface becomes `background: transparent` with matching `style="color-scheme: light|dark"`, allowing the host `.app-background` ambient gradient to shine through seamlessly. Unmodified legacy CPAMC plugins stay on solid opaque `--app-surface-strong` (`#ffffff` in light mode / `#1b1f2a` in dark mode).
- Both `#cpamp-plugin-host-style` and `#cpamp-plugin-native-ui` are wrapped inside `@layer cpamp-base { ... }` at the start of `<head>` (`#cpamp-plugin-native-ui` immediately following `#cpamp-plugin-host-style`). Unlayered plugin CSS and Tailwind v4 `@layer utilities` always outrank `@layer cpamp-base`.
- When the user enables reduced visual effects (`data-visual-effects="reduced"`), host variables automatically disable backdrop blur (`--glass-backdrop-filter: none`) and fall back card backgrounds to `--app-surface-strong`.

### Minimal copy-pasteable HTML/JS starter template

```html
<!doctype html>
<html lang="en" data-cpamp-ui="native" data-cpamp-shell="contained">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Acme Extension</title>
  </head>
  <body>
    <main class="cpamp-page">
      <section class="cpamp-card">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;">
          <h2 id="title" style="margin:0;font-size:16px;">Acme Extension</h2>
          <span id="status-badge" class="cpamp-badge cpamp-badge-success">Ready</span>
        </div>
        <p id="summary" style="margin:12px 0;color:var(--text-secondary);">Waiting for host context...</p>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button id="refresh-btn" type="button" class="cpamp-btn cpamp-btn-primary">Refresh Account</button>
          <button id="quota-btn" type="button" class="cpamp-btn cpamp-btn-secondary">Open Quota Tab</button>
        </div>
      </section>
    </main>

    <script>
      (() => {
        const HOST_ORIGIN = window.location.origin;
        let hostContext = null;

        function renderContext(ctx) {
          hostContext = ctx;
          const badge = document.getElementById('status-badge');
          const summary = document.getElementById('summary');
          if (ctx.account) {
            summary.textContent = `${ctx.account.accountLabel} (${ctx.account.provider}) · locale=${ctx.locale} · theme=${ctx.theme}`;
            badge.textContent = ctx.account.disabled ? 'Disabled' : (ctx.account.status || 'Active');
          } else {
            summary.textContent = `Plugin page mode · locale=${ctx.locale} · theme=${ctx.theme}`;
          }
        }

        window.addEventListener('message', (event) => {
          if (event.origin !== HOST_ORIGIN || event.source !== window.parent) return;
          const data = event.data;
          if (!data || typeof data !== 'object') return;

          if (data.type === 'cpamp:plugin-host-context' && data.version === 1) {
            renderContext(data);
          } else if (data.type === 'cpamp:plugin-theme' && data.version === 1 && data.variables) {
            for (const [key, value] of Object.entries(data.variables)) {
              document.documentElement.style.setProperty(key, value);
            }
          } else if (data.type === 'cpamp:plugin-locale' && data.version === 1) {
            document.documentElement.lang = data.locale;
            document.documentElement.dir = data.dir || 'ltr';
          }
        });

        function postDrawerAction(payload) {
          if (!hostContext || !hostContext.channelToken || !hostContext.account) return;
          window.parent.postMessage(
            {
              type: 'cpamp:plugin-action',
              channelToken: hostContext.channelToken,
              selectionKey: hostContext.account.selectionKey,
              ...payload,
            },
            HOST_ORIGIN
          );
        }

        document.getElementById('refresh-btn').addEventListener('click', () => {
          postDrawerAction({ action: 'refresh-account' });
        });
        document.getElementById('quota-btn').addEventListener('click', () => {
          postDrawerAction({ action: 'open-tab', tab: 'quota' });
        });

        window.parent.postMessage({ type: 'cpamp:plugin-ready' }, HOST_ORIGIN);
      })();
    </script>
  </body>
</html>
```

## `account-detail` drawer tab protocol and security gates

### Lazy mounting and non-secret account context

- **Lazy mounting**: An `account-detail` plugin iframe is mounted only when the user selects that `plugin:<pluginId>:<tabId>` tab (default initial height `360px`).
- **Live path check before delivery**: After `onLoad`, the host verifies that the live `iframe.contentWindow.location.pathname` starts with `/v0/resource/plugins/<pluginId>/` before injecting styles, rotating `channelToken`, or posting `cpamp:plugin-host-context`. Documents at `about:blank` or navigated outside the plugin's own prefix disconnect the bridge and render an error state.
- **Non-secret context only**: The `account` object in `cpamp:plugin-host-context` carries only display and correlation metadata (`selectionKey` is an opaque host string `fileName + "\u0000" + authIndex` that plugins echo back verbatim in action messages) — **never** credential files, OAuth `access_token`/`refresh_token`, API keys, or saved CPA management keys:

```json
{
  "selectionKey": "acme-1.json\u0000auth-1",
  "fileName": "acme-1.json",
  "authIndex": "auth-1",
  "provider": "acme-cloud",
  "accountLabel": "user@example.com",
  "status": "active",
  "disabled": false,
  "runtimeOnly": false,
  "quotaProvider": "acme-cloud",
  "quotaPluginId": "acme-plugin"
}
```

### Channel token rotation and bounded auto-height

- **Per-document rotated `channelToken`**: Every verified load or manual retry mints a fresh cryptographic `channelToken`, immediately invalidating tokens from prior loads.
- **Auto-height `[120, 4000]` px**: The host attaches a `ResizeObserver` to `documentElement` and `body` (`100ms` + `requestAnimationFrame` debounce) and also accepts verified `{ type: "cpamp:plugin-resize", channelToken, height }` messages, clamping the resulting iframe height to `[120, 4000]` px.

### `cpamp:plugin-action` 4-way gates and action allowlist

Every `cpamp:plugin-action` message must pass **all 4 gates** or it is dropped silently:

1. **Gate 1 (Origin)**: `event.origin` must equal the Console `window.location.origin` (never `'*'`).
2. **Gate 2 (Source)**: `event.source` must strictly equal the active `iframe.contentWindow`.
3. **Gate 3 (Token & account key)**: Non-empty `channelToken` must match the current document token, and `selectionKey` must be a strictly matching non-empty string.
4. **Gate 4 (Live owned pathname)**: Reading `iframe` pathname on receipt must still match `/v0/resource/plugins/<pluginId>/...`; unreadable or cross-plugin locations fail closed.

Only **4 actions** are permitted:

| `action` | Payload parameters | Cooldown | Behavior and extra guards |
| --- | --- | --- | --- |
| `refresh-account` | None | `1500 ms` | Refreshes the selected account list and triggers a quota refresh when supported |
| `notify` | `tone`: `"info"` \| `"success"` \| `"warning"` \| `"error"`; `message`: `string` | `2000 ms` | Sanitizes `message` via single-pass plain-text decoding (`200`-char cap) and shows a toast |
| `open-tab` | `tab`: `"overview"` \| `"quota"` \| `"models"` \| `"config"` \| `"diagnostics"` | `500 ms` | Navigates only to native drawer tabs after verifying plugin ownership and checking unsaved config prompts |
| `start-reauth` | None | `2000 ms` | Blocks `runtimeOnly` accounts; runs `confirmConfigurationDiscard()` and re-validates connection fingerprint, plugin instance, and ownership |

## Unified native OAuth grid and safe re-auth

- **Unified grid integration**: Plugin OAuth tiles render alongside built-in providers in the unified OAuth & Device Code grid with a subtle extension badge.
- **Metadata and dark-mode icon parity**: Manifest and `oauth_provider_entries` fields (`flow`, `region`, `logoDark`, `description`, `callbackHint`, `callbackPlaceholder`) drive tile subtitles (such as `Device code · Global` or `Browser OAuth · Global`), dark-mode `logoDark` icon switching, and localized dialog copy.
- **Instance-identity scoped cancellation**: Each active plugin OAuth attempt is bound to `pluginId + runtimeGeneration + artifactSha256`. Disabling, fusing, upgrading, revoking, or losing ownership during an attempt immediately cancels polling, resets local state, and closes the stale dialog.
- **Verified single-use re-auth**: Re-authenticating from Accounts creates a single-use `sessionStorage` record bound to `connectionFingerprint` and `oauthProvider`. `/oauth?accountReauth=...#oauth-provider-<id>` auto-opens the modal only when that uncompleted session matches. Multi-plugin or multi-entry ambiguity navigates safely to `/oauth` with guidance instead of guessing.

## Plugin Host Bridge and management API access (Full Web & direct CPA compatibility)

> **Availability baseline**: **Plugin Host Bridge v1** (`window.parent.__CPAMP_PLUGIN_HOST__`, `getBridgeContext()`, `request()`) and the **`2 MiB`** `/v8/management/plugin-routes/*` JSON proxy body cap shipped in **`v2.0.0-rc.1`** (prior `v2.0.0-beta.1`–`beta.7` releases do not include this capability). **L1 automatic declared-route forwarding (the static early-boot route shim), `host.refreshBridge()`, and the active-Fresh `/v0/management` `404` unification** are currently on CPAMP **`dev`**, targeted for upcoming **`v2.0.0-rc.2`**. Existing CPAMC plugins can use Panel Lite directly (CPA `:8317` serves it); under Full Web, plugin-owned `/v0/management/<subpath>` routes declared in `management_routes` are automatically forwarded through Plugin Host Bridge v1 by a static early-boot route shim, while other management calls (built-in `/v0/management/*` endpoints, `target: "config"`, conditional configuration, drawer tabs, and the native kit) integrate explicitly as described in this section.

### Why Full Web routes management calls through Host Bridge

- **Public root `/v8/management/*` is blocked**: when **Fresh / Full Web routing is active**, the CPAMP Full Web Ingress fails closed with **`404`** on unprefixed root `/v8/management/*` and `/v0/management/*` paths in **both Embedded and External modes** (no longer `503` on External, and never opened under shared-prefix deployments). Authenticated management traffic lives strictly under `/<control-prefix>/api/v2/cpamp/v8/management/*`.
- **No persisted plaintext key & strict Bearer auth**: Full Web defaults to **`rememberPassword = false`**, holding the admin key only in parent Console memory and **never** persisting plaintext keys to `localStorage['cli-proxy-auth']` (even when `rememberPassword = true`, `cli-proxy-auth` holds an obfuscated Console store rather than a raw CPA management key). Meanwhile, Go Manager Server authenticates strictly via `Authorization: Bearer <adminKey>` headers, not browser cookies (unless edge-auth cookie opt-in is explicitly configured).
- **Zero key exposure via host-mediated `fetch()`**: Calling `window.parent.__CPAMP_PLUGIN_HOST__.request(window, req)` or `postMessage` `cpamp:plugin-request` executes a strictly validated native `fetch()` inside the host with `Authorization` injected from parent memory, without exposing any admin or CPA management key to the plugin iframe.

### Tier 1 automatic declared-route forwarding (L1) and measured boundaries

In Full Web mode, the Manager injects a static early-boot script `<script data-cpamp-plugin-route-shim="1">` into same-origin plugin HTML documents. The shim applies only when `bridge.mode === 'full-web'` and `bridge.pluginRouteBase !== null`; for same-origin `/v0/management/<subpath>` requests via `window.fetch` and `XMLHttpRequest` that exactly match `bridge.managementRoutes` (the declared `management_routes` from CPA `GET /v8/management/plugins`), it automatically forwards them through Plugin Host Bridge v1 (`target: "route"`) to `/v8/management/plugin-routes/<id>/*`. Its header allowlist matches `Host Bridge` — `Authorization`, `Cookie`, and `X-CPA-Plugin-*` are not passed through from the plugin side — and `GET`/`HEAD` requests that hit `409 plugin_generation_mismatch` call `refreshBridge` and retry once only when `status === "updated"` (write requests are never retried). Under `panel-lite` or when scoped plugin route capability is absent (`pluginRouteBase === null`), the shim passes through unchanged.

Three measured boundaries:

1. **Plugins with their own built-in login/key form**: plugins that read plugin-private storage (such as their own login state) before sending requests still require triggering submission (any non-empty placeholder triggers the bridged route request) unless updated to Tier 2 `Host Bridge v1`; CPAMP never writes or fabricates plugin-private credentials.
2. **Built-in CPA `/v0/management/*` endpoints**: built-in CPA endpoints outside the plugin's declared `management_routes` (such as provider configuration reads or `/v0/management/auth-files`) are **not** automatically forwarded in Full Web. Also note CPA's official schedule: **CLIProxyAPI plans to retire built-in `/v0/management/*` endpoints on 2027-01-01 00:00 UTC** (migrate to `/v8/management/*`), while plugin-defined management endpoints and plugin resource paths remain unaffected.
3. **Streaming, binary, and missing capability**: `Host Bridge v1` (`request` and L1 declared-route `fetch()` forwarding) transports **UTF-8 text/JSON payloads only**; it rejects binary or streaming responses (`text/event-stream`, `image/*`, `application/octet-stream`, `application/pdf`, `application/zip`, and non-UTF-8 bodies) fail-closed (`unsupported_response_content_type` / `invalid_response_encoding`) rather than passing them through to root `/v0/management/*` or silently mangling bytes. Streaming (`EventSource` / WebSocket) and binary transfers (such as multipart uploads/downloads or file downloads) therefore do not run over `Host Bridge v1`; for these cases and connections without scoped plugin route capability, choose the fallback according to the deployment mode.

> **Embedded CPA note**: Embedded CPA deployments do not expose an external `:8317/management.html`, so there is no Panel Lite or native external CPA panel fallback. For Embedded Full Web users, adopting `Plugin Host Bridge v1` and submitting to [`cpamp-hq/plugins-store`](https://github.com/cpamp-hq/plugins-store) is the primary path (see, for example, the community-adapted `cpamp-workbuddy` plugin). Only External CPA deployments can fall back to external CPA's native `/management.html` (or Panel Lite).

When an undeclared management route returns `404`, a binary/SSE response is rejected, or the connection does not expose scoped plugin route capability, CPAMP shows a dismissible in-page notice banner on the plugin page; normal and adapted plugins see no banner.

### Sync facade `window.parent.__CPAMP_PLUGIN_HOST__` (`version: 1`)

Before mounting a plugin `<iframe>`, the host installs a frozen, non-writable, non-enumerable global `window.__CPAMP_PLUGIN_HOST__` (`version: 1`), so plugins can discover and invoke it immediately during inline `<script>` startup (**`0 ms`** before `window.onload`):

- **`getBridgeContext(window)`**: Returns a deeply frozen `PluginHostBridgeContext` (with a `null`-prototype frozen `headers` map). Returns `null` (fail closed) if the caller window is unregistered, detached, cross-origin, a nested grandchild frame (`callerWindow.parent !== window`), drifted outside `/v0/resource/plugins/<pluginId>/...`, or if the host session logged out, catalog access was revoked, or the plugin is disabled or fused.
- **`refreshBridge(window, options?): Promise<{ status, retryAfterMs?, bridge }>`**: Triggers a coalesced catalog refresh on demand (`usePluginCatalogStore.refreshCatalogCoalesced()`) and returns the refreshed bridge context. The caller is validated through `resolveLiveRegisteredCaller(callerWindow)`: unauthorized/unregistered callers get a frozen `{ status: 'unavailable', bridge: null }` and revoked sessions get `{ status: 'revoked', bridge: null }`; a per-iframe **`3000 ms`** cooldown returns `{ status: 'throttled', retryAfterMs }` without hitting the upstream catalog endpoint; after refresh the host re-resolves `getLivePluginHostBridgeContextForWindow(callerWin)` and verifies the same document / same registration epoch / not superseded; it returns `status: 'updated'` when the bridge semantic key changed, or when `typeof observedGeneration === 'number' && nextBridge && nextBridge.runtimeGeneration !== observedGeneration`.

`refreshBridge` result structure and statuses:

| `refreshBridge` result field / status | Type | Description |
| --- | --- | --- |
| `status` | `'updated'` \| `'unchanged'` \| `'throttled'` \| `'revoked'` \| `'unavailable'` \| `'failed'` \| `'superseded'` | Terminal refresh status; `throttled` carries `retryAfterMs`; `revoked` / `unavailable` return `bridge: null`, and `superseded` caused by iframe navigation, a registration-epoch change, or document replacement also carries `bridge: null` |
| `retryAfterMs` | `number` (optional) | Remaining milliseconds until another refresh is allowed when the per-iframe `3000 ms` cooldown is active |
| `bridge` | `PluginHostBridgeContext` \| `null` | Re-resolved live bridge context after refresh; always `null` for `revoked` and `unavailable`, and `null` for `superseded` when caused by iframe navigation / registration epoch / document replacement |
| `options.observedGeneration` | `number` (optional) | The caller's known `runtimeGeneration`; a mismatch with the refreshed `nextBridge.runtimeGeneration` counts as `'updated'` |

`PluginHostBridgeContext` fields:

| `PluginHostBridgeContext` field | Type | Description |
| --- | --- | --- |
| `version` | `1` | Bridge protocol version (fixed `1`) |
| `mode` | `"full-web"` \| `"panel-lite"` | `"full-web"` under Manager embedded Console; `"panel-lite"` under same-origin Panel Lite |
| `pluginId` | `string` | Active plugin identifier |
| `managementBase` | `string` | `/<control-prefix>/api/v2/cpamp/v8/management` (Full Web) or `/v8/management` (same-origin Panel Lite) |
| `pluginConfigUrl` | `string` | `${managementBase}/config/plugins/configs/${encodeURIComponent(pluginId)}` |
| `pluginRouteBase` | `string` \| `null` | `${managementBase}/plugin-routes/${encodeURIComponent(pluginId)}` when positive safe-integer `runtimeGeneration` exists, else `null` |
| `runtimeGeneration` | `number` \| `null` | Positive safe integer runtime generation (`null` on `CPA < v8.1.29` or when unavailable) |
| `artifactSha256` | `string` \| `null` | 64-character lowercase hex artifact digest, or `null` |
| `headers` | `Readonly<Record<string, string>>` | Contains `X-CPA-Plugin-Generation` and optional `X-CPA-Plugin-SHA256` (only when an artifact digest is reported; empty when `runtimeGeneration === null`); **never** contains `Authorization`, management keys, tokens, or cookies |
| `managementRoutes` | `ReadonlyArray<{ method: string; path: string }>` | Canonicalized declared plugin routes (uppercase HTTP method + `/v0/management/<subpath>`) |
| `credentials` | `"same-origin"` \| `"omit"` | `"omit"` by default; `"same-origin"` only when same-origin edge-auth cookie opt-in is enabled |
| `capabilities` | `readonly ("config" \| "plugin-routes" \| "host-request")[]` | Includes `"plugin-routes"` when positive `runtimeGeneration` is present; otherwise `["config", "host-request"]` |
| `bridgeRevision` | `number` | Monotonically incremented whenever bridge context semantics change |

- **`request(window, req): Promise<PluginHostBridgeResponse>`**:

| Request class / constraint | Contract details |
| --- | --- |
| `target: "config"` | Permits `"GET"` \| `"PUT"` \| `"PATCH"` \| `"DELETE"` (defaults to `"GET"`; `HEAD` is not allowed on `config`); targets `bridge.pluginConfigUrl` |
| `target: "route"` | Permits `"GET"` \| `"HEAD"` \| `"POST"` \| `"PUT"` \| `"PATCH"` \| `"DELETE"` (defaults to `"GET"`); canonicalizes `path` to `/v0/management/<subpath>` and checks `(method, fullPath)` against `bridge.managementRoutes`; merges inline `?query` with `query` (`string` or `Record<string, string \| readonly string[]>`, supporting repeated array params); requires `pluginRouteBase !== null` (`plugin_routes_unavailable`) and injects `X-CPA-Plugin-Generation` plus optional `X-CPA-Plugin-SHA256` (only when an artifact digest is reported) |
| Caller validation & allowed headers | `req`, `req.headers`, and object `req.query` must be plain objects (rejects `Headers` / `URLSearchParams` / `Map` / `Set` / custom prototypes); allowed caller headers are strictly **`Accept`**, **`Content-Type`**, **`If-Match`**, **`If-None-Match`** (rejects `Authorization`, `Cookie`, `X-CPA-Plugin-*`, CRLF, and duplicate casing variants); `body` must be a `string` (forbidden on `GET`/`HEAD`), carrying **UTF-8 text/JSON payloads only**, **`<= 2 MiB`** (`2,097,152` UTF-8 bytes) |
| Transport caps & safe response headers | Response body capped at **`4 MiB`** (`4,194,304` bytes via upfront `Content-Length` check + bounded streaming cancel); finite timeout defaults to **`30,000 ms`** (clamped `100`–`60,000 ms` across headers and body stream); redirects blocked (`redirect: "error"`, `redirect_blocked`), except non-redirected **`304 Not Modified`** (empty `body`); safe response headers expose only **`etag`**, **`content-type`**, **`cache-control`**, **`retry-after`**, **`x-cpa-version`** |
| Frozen response shape | Returns frozen `{ ok, status, statusText, etag, contentType, headers, body, errorCode }`; on non-`2xx` JSON responses, extracts `errorCode` from `code`, string `error`, or `error.code` (else `null`) |
| Startup & abort lifecycle | Startup requests initiated before initial iframe `load` survive initial `load` on the same document and complete normally; actual document reload/replacement, `pagehide`, logout or auth scope change, plugin disable/fuse/revocation, caller `signal`, or in-flight `(runtimeGeneration, artifactSha256)` change (`runtime_changed`) / route removal (`route_revoked`) aborts in-flight requests cleanly |

### Async `postMessage` protocol (`version: 1`)

For message-driven integration, the host exposes a strict same-origin (`event.origin === window.location.origin` and matched `event.source`) `postMessage` protocol (`version: 1`):

- **`cpamp:plugin-host-context` (Host → Plugin)**: Carries `bridge: PluginHostBridgeContext | null`, plus a non-empty `channelToken` inside `account-detail` drawer tabs (`null` on regular menu pages).
- **`cpamp:plugin-ready` (Plugin → Host)**: Sending `{ type: "cpamp:plugin-ready" }` prompts the host to immediately repost the latest `cpamp:plugin-host-context` (including the current drawer `channelToken`), ensuring scripts that initialize after `iframe` `load` still receive the context right away.
- **`cpamp:plugin-request` / `cpamp:plugin-request-result` (Bidirectional)**:
  - Plugin sends `{ type: "cpamp:plugin-request", version: 1, requestId, channelToken?, request }`; host validates inputs, delegates to the same host transport, and replies `{ type: "cpamp:plugin-request-result", version: 1, requestId, channelToken?, ok: true, response }` or `{ ..., ok: false, error: { code, message } }`.
  - `requestId` must be exact non-empty printable ASCII (`0x20`–`0x7e`, `1`–`128` chars, no leading/trailing whitespace or control characters). On `account-detail` drawer tabs, `channelToken` is **required** and echoed back; stale completions are suppressed if document identity or `channelToken` rotates mid-flight.
- **`cpamp:plugin-refresh-bridge` / `cpamp:plugin-refresh-bridge-result` (Bidirectional)**:
  - Plugin sends `{ type: "cpamp:plugin-refresh-bridge", version: 1, requestId, channelToken?, observedGeneration? }` to coalesce a catalog refresh (`refreshCatalogCoalesced`). Host evaluates revocation/unavailability before enforcing a **`3,000 ms` (`3s`) per-iframe cooldown** and pushes a fresh `cpamp:plugin-host-context` when returning `"updated"` or `"revoked"`.
  - Host replies `{ type: "cpamp:plugin-refresh-bridge-result", version: 1, requestId, channelToken?, status, retryAfterMs?, bridge }` across **7 terminal statuses**:
    - `"updated"`: bridge semantics changed or `bridge.runtimeGeneration !== observedGeneration`;
    - `"unchanged"`: catalog refreshed cleanly with identical bridge semantics;
    - `"throttled"`: hit the `3,000 ms` per-iframe cooldown (`retryAfterMs` included; avoids hammering upstream catalog);
    - `"superseded"`: superseded by a newer forced refresh, catalog invalidation, or auth scope change;
    - `"revoked"`: session or catalog access was revoked (`bridge: null`);
    - `"unavailable"`: host refresh handler is unavailable or plugins are disabled (`bridge: null`);
    - `"failed"`: catalog refresh failed (`bridge` retains the previous snapshot).
- **Same-artifact drawer retention**: In `account-detail`, when `runtimeGeneration` increments while `artifactSha256` stays identical (and the plugin remains enabled, unfused, and declares its manifest route), `AccountPluginTab` retains the mounted iframe and current `channelToken` and delivers `cpamp:plugin-refresh-bridge-result`. When `artifactSha256` changes (or is absent) or the plugin is disabled/fused/revoked, the drawer unmounts immediately, aborts in-flight bridge requests, and rotates `channelToken` on remount.

### Go Manager proxy body limits and boundaries

| Endpoint scope | Go Manager proxy limit and HTTP behavior |
| --- | --- |
| `/v8/management/plugin-routes/*` (Scoped plugin routes) | **`2 MiB`** (`2,097,152` bytes) JSON request body cap across known-length and chunked streams (`413` above `2 MiB`; `415` on unsupported `Content-Encoding`; runs `management_origin` rewriting up to `2 MiB`); strips `Set-Cookie`/`Set-Cookie2` + trailers and isolates `401`/`403` from External credential lockout |
| `/v0/management/*` (Legacy plugin management routes) | Keeps the **`256 KiB`** (`262,144` bytes) request body limit |
| `GET /v8/management/plugin-routes/<id>/cpamp-ext/<id>/manifest` | **`64 KiB`** (`65,536` bytes) response cap, **`3s`** timeout, and upstream `Accept-Encoding: identity` |
| Public Ingress `/v8/management/*` & `/v0/management/*` | Fail-closed **`404`** in both Embedded and External modes when Fresh / Full Web routing is active (no longer `503` on External; never exposed publicly) |

### Status-code handling matrix (`400` / `404` / `409`) & conditional config (`ETag` / `If-Match`)

Based on CPA `v8.1.29` (`plugins.go` and `config_v8.go`) and Manager External gateway behavior, branch deterministically on HTTP status and `response.errorCode`:

- **`400 Bad Request` (Header validation errors)**: `missing_plugin_generation`, `invalid_plugin_generation`, and `invalid_plugin_sha256` return **`400`** (not `409`). Send `cpamp:plugin-refresh-bridge` so the host supplies a valid `X-CPA-Plugin-Generation`, plus optional `X-CPA-Plugin-SHA256` when an artifact digest is reported (or treat scoped routes as unavailable if `pluginRouteBase === null`); **never** fabricate these headers in plugin code.
- **`404 Not Found` (Disabled plugin or unregistered route)**: On CPA `v8.1.29`, disabled plugins, missing runtime entries, or undeclared route paths/methods return **`404` (`plugin_route_not_found`)**—there are no `plugin_disabled` or `plugin_not_ready` error codes. Stop retrying and surface an unavailable state.

**7-way `409 Conflict` matrix**:

| Category | Representative `errorCode` | Recommended handling |
| --- | --- | --- |
| 1. Generation mismatch | `plugin_generation_mismatch` | Send `cpamp:plugin-refresh-bridge` (or call `host.refreshBridge(window, { observedGeneration })`), and retry the request **once** only when `status === "updated"`; the L1 automatic forwarding shim performs this one-shot refresh retry for `GET`/`HEAD` automatically, and write requests are never retried |
| 2. Artifact mismatch | `plugin_artifact_mismatch` | Send `cpamp:plugin-refresh-bridge`; if the artifact digest changed, re-sync state or reload UI instead of replaying stale assumptions |
| 3. Route owner mismatch | `plugin_route_owner_mismatch` | Route ownership does not match the caller plugin identity; verify `pluginId` and bridge context and **do not** retry |
| 4. Plugin fused | `plugin_fused` | Stop retrying immediately and display a fused / unavailable notice to the operator |
| 5. Concurrent config conflict | `config_changed` | Concurrent write conflict when updating `target: "config"` without `If-Match`; re-read the latest config and `etag` via `GET`, merge, and retry with `If-Match` |
| 6. Plugin business `409` | `sync_in_progress`, `revision_conflict`, etc. | Handle with domain conflict feedback, backoff, or state reload; **do not** loop `cpamp:plugin-refresh-bridge` |
| 7. External precheck refusal | `external_management_key_rejected`, etc. | Surface the upstream External CPA connection error to the operator; **do not** loop bridge refreshes |

- **Conditional requests & concurrency control (`ETag` / `If-Match` / `If-None-Match`)**:
  - `target: "config"` (CPA `v8.1.29` `ConfigV8`): `GET` returns a strong quoted `response.etag`; `PUT`, `PATCH`, and `DELETE` validate a strong `If-Match` against persisted state (a stale `If-Match` returns **`412 precondition_failed`**, while a concurrent write without `If-Match` returns **`409 config_changed`**). On `412` or `409 config_changed`, re-read the latest config and `etag`, merge changes, and resubmit with `If-Match`;
  - `ConfigV8` `GET` does **not** evaluate `If-None-Match`; **`If-None-Match` → `304 Not Modified`** (empty body, permitted as non-redirect by `host.request()`) applies to custom `target: "route"` handlers that implement conditional polling.

### Direct-CPA & Full-Web compatibility adapter (copy-pasteable snippet)

This dependency-free adapter works seamlessly across **CPAMP Full Web / same-origin Panel Lite (Host Bridge v1)** and **standalone direct CPA** deployments, including both menu pages and `account-detail` drawer tabs:

- **Startup handshake**: When `window.parent !== window`, initialization proactively posts `{ type: "cpamp:plugin-ready" }` so drawer plugins initializing after `iframe` `load` still receive `cpamp:plugin-host-context` (`channelToken`) immediately.
- **Standalone direct-CPA auth & version notes**: When opened standalone outside a host bridge, the plugin **must** inject direct auth headers via `options.getDirectHeaders` (note that `localStorage['cli-proxy-auth']` across CPA/CPAMC versions may contain plaintext JSON or `enc::v1::` / `enc::v2::` obfuscated payloads, so obtain the plaintext Bearer key from your plugin's own auth context). Also note that the direct fallback config URL `/v8/management/config/plugins/configs/<pluginId>` targets `CPA >= v8` (earlier versions used `/v0/management/plugins/<id>/config`).

```js
export function createPluginManagementClient(pluginId, options = {}) {
  let channelToken = null;
  let seq = 0;

  if (typeof window !== 'undefined') {
    if (typeof window.addEventListener === 'function') {
      window.addEventListener('message', (event) => {
        if (event.origin !== window.location.origin || event.source !== window.parent) return;
        const data = event.data;
        if (data && data.type === 'cpamp:plugin-host-context' && data.version === 1) {
          channelToken = typeof data.channelToken === 'string' && data.channelToken ? data.channelToken : null;
        }
      });
    }
    if (window.parent && window.parent !== window) {
      try {
        window.parent.postMessage({ type: 'cpamp:plugin-ready' }, window.location.origin);
      } catch {}
    }
  }

  function isPlainObject(value) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
    const proto = Object.getPrototypeOf(value);
    return proto === Object.prototype || proto === null;
  }

  function mergeHeaders(base, overrides, rejectDuplicateOverrides = false) {
    if (overrides !== undefined && !isPlainObject(overrides)) {
      throw Object.assign(new Error('headers must be a plain object'), { code: 'invalid_headers' });
    }
    const seenOverrideKeys = new Set();
    if (overrides) {
      for (const key of Object.keys(overrides)) {
        const lower = key.toLowerCase();
        if (rejectDuplicateOverrides && seenOverrideKeys.has(lower)) {
          throw Object.assign(new Error(`Duplicate header casing: ${key}`), { code: 'duplicate_header' });
        }
        seenOverrideKeys.add(lower);
      }
    }
    const merged = {};
    if (base !== undefined) {
      if (!isPlainObject(base)) {
        throw Object.assign(new Error('headers must be a plain object'), { code: 'invalid_headers' });
      }
      for (const [key, val] of Object.entries(base)) {
        if (!seenOverrideKeys.has(key.toLowerCase())) merged[key] = val;
      }
    }
    return overrides ? Object.assign(merged, overrides) : merged;
  }

  function detectHostFacade() {
    try {
      const parentWin = window.parent;
      if (!parentWin || parentWin === window) return null;
      const host = parentWin.__CPAMP_PLUGIN_HOST__;
      return host && host.version === 1 ? host : null;
    } catch {
      return null;
    }
  }

  function refreshBridge(observedGeneration, timeoutMs = 5000) {
    const requestId = `req-${++seq}-${Date.now().toString(36)}`;
    return new Promise((resolve, reject) => {
      const timer = window.setTimeout(() => {
        window.removeEventListener('message', onMessage);
        reject(Object.assign(new Error('Bridge refresh timed out'), { code: 'refresh_timeout' }));
      }, timeoutMs);
      function onMessage(event) {
        if (event.origin !== window.location.origin || event.source !== window.parent) return;
        const data = event.data;
        if (
          !data ||
          data.type !== 'cpamp:plugin-refresh-bridge-result' ||
          data.version !== 1 ||
          data.requestId !== requestId ||
          (channelToken && data.channelToken !== channelToken)
        ) {
          return;
        }
        window.clearTimeout(timer);
        window.removeEventListener('message', onMessage);
        resolve(data);
      }
      window.addEventListener('message', onMessage);
      try {
        window.parent.postMessage(
          {
            type: 'cpamp:plugin-refresh-bridge',
            version: 1,
            requestId,
            ...(channelToken ? { channelToken } : {}),
            ...(Number.isSafeInteger(observedGeneration) && observedGeneration > 0
              ? { observedGeneration }
              : {}),
          },
          window.location.origin
        );
      } catch (err) {
        window.clearTimeout(timer);
        window.removeEventListener('message', onMessage);
        reject(err);
      }
    });
  }

  function buildDirectUrl(req) {
    if (req.target === 'config') {
      return `/v8/management/config/plugins/configs/${encodeURIComponent(pluginId)}`;
    }
    const rawPath = String(req.path || '');
    if (!rawPath || rawPath.includes('#')) {
      throw Object.assign(new Error('Invalid route path'), { code: 'invalid_route_target' });
    }
    const qIndex = rawPath.indexOf('?');
    const pathOnly = (qIndex >= 0 ? rawPath.slice(0, qIndex) : rawPath).replace(/^\/+/, '');
    if (!pathOnly || pathOnly === 'v0/management') {
      throw Object.assign(new Error('Invalid route path'), { code: 'invalid_route_target' });
    }
    const canonicalPath = pathOnly.startsWith('v0/management/') ? `/${pathOnly}` : `/v0/management/${pathOnly}`;
    const inlineQuery = qIndex >= 0 ? rawPath.slice(qIndex + 1) : '';
    const extraParams = new URLSearchParams();
    if (req.query !== undefined) {
      if (typeof req.query === 'string') {
        if (req.query.includes('#')) {
          throw Object.assign(new Error('Invalid query string'), { code: 'invalid_route_target' });
        }
        for (const [k, v] of new URLSearchParams(req.query.replace(/^\?/, ''))) extraParams.append(k, v);
      } else if (isPlainObject(req.query)) {
        for (const [k, v] of Object.entries(req.query)) {
          if (typeof v === 'string') {
            extraParams.append(k, v);
          } else if (Array.isArray(v)) {
            for (const item of v) {
              if (typeof item !== 'string') {
                throw Object.assign(new Error('Query array values must be strings'), { code: 'invalid_route_target' });
              }
              extraParams.append(k, item);
            }
          } else {
            throw Object.assign(new Error('Query values must be strings or string[]'), { code: 'invalid_route_target' });
          }
        }
      } else {
        throw Object.assign(new Error('query must be a string or plain object'), { code: 'invalid_route_target' });
      }
    }
    const extraQs = extraParams.toString();
    const qs = inlineQuery && extraQs ? `${inlineQuery}&${extraQs}` : inlineQuery || extraQs;
    return qs ? `${canonicalPath}?${qs}` : canonicalPath;
  }

  async function directRequest(req) {
    if (!isPlainObject(req)) {
      throw Object.assign(new Error('Request must be a plain object'), { code: 'invalid_request' });
    }
    const method = (req.method || 'GET').toUpperCase();
    if ((method === 'GET' || method === 'HEAD') && req.body !== undefined) {
      throw Object.assign(new Error(`${method} requests must not include a body`), { code: 'invalid_body' });
    }
    if (req.body !== undefined && typeof req.body !== 'string') {
      throw Object.assign(new Error('Request body must be a string'), { code: 'invalid_body' });
    }
    if (
      req.timeoutMs !== undefined &&
      (typeof req.timeoutMs !== 'number' || !Number.isFinite(req.timeoutMs) || req.timeoutMs <= 0)
    ) {
      throw Object.assign(new Error('timeoutMs must be a positive finite number'), { code: 'invalid_timeout' });
    }
    const timeoutMs =
      req.timeoutMs === undefined ? 30000 : Math.min(60000, Math.max(100, Math.trunc(req.timeoutMs)));
    const extra = typeof options.getDirectHeaders === 'function' ? options.getDirectHeaders() : undefined;
    const headers = mergeHeaders(extra, req.headers, true);
    const controller = new AbortController();
    let timedOut = false;
    const onCallerAbort = () => controller.abort();
    if (req.signal) {
      if (req.signal.aborted) {
        throw Object.assign(new Error('Request aborted'), { code: 'request_aborted' });
      }
      req.signal.addEventListener('abort', onCallerAbort, { once: true });
    }
    const timer = window.setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, timeoutMs);
    let res;
    let body;
    try {
      res = await fetch(buildDirectUrl(req), {
        method,
        headers,
        ...(req.body !== undefined ? { body: req.body } : {}),
        redirect: 'error',
        cache: 'no-store',
        signal: controller.signal,
      });
      body = res.status === 204 || res.status === 304 || method === 'HEAD' ? '' : await res.text();
    } catch (err) {
      if (timedOut) throw Object.assign(new Error('Request timed out'), { code: 'request_timeout' });
      if (req.signal?.aborted) throw Object.assign(new Error('Request aborted'), { code: 'request_aborted' });
      throw err;
    } finally {
      window.clearTimeout(timer);
      req.signal?.removeEventListener('abort', onCallerAbort);
    }
    const contentType = res.headers.get('content-type');
    let errorCode = null;
    if (!res.ok && contentType && contentType.toLowerCase().includes('json') && body.trim()) {
      try {
        const parsed = JSON.parse(body);
        errorCode = parsed?.code || (typeof parsed?.error === 'string' ? parsed.error : parsed?.error?.code) || null;
      } catch {}
    }
    return {
      ok: res.ok,
      status: res.status,
      statusText: res.statusText,
      etag: res.headers.get('etag'),
      contentType,
      headers: Object.fromEntries(
        ['etag', 'content-type', 'cache-control', 'retry-after', 'x-cpa-version']
          .map((name) => [name, res.headers.get(name)])
          .filter(([, val]) => val !== null)
      ),
      body,
      errorCode,
    };
  }

  async function send(req) {
    const host = detectHostFacade();
    if (!host) return directRequest(req);
    const ctx = host.getBridgeContext(window);
    if (!ctx) {
      throw Object.assign(new Error('Plugin host bridge is unavailable or revoked'), { code: 'bridge_unavailable' });
    }
    const first = await host.request(window, req);
    if (first.status === 409 && first.errorCode === 'plugin_generation_mismatch') {
      try {
        const refreshed = await refreshBridge(ctx.runtimeGeneration);
        if (refreshed.status === 'updated') {
          return host.request(window, req);
        }
      } catch {
        return first;
      }
    }
    return first;
  }

  return {
    send,
    refreshBridge,
    getConfig: (headers) => send({ target: 'config', method: 'GET', headers }),
    putConfig: (value, ifMatch, headers) =>
      send({
        target: 'config',
        method: 'PUT',
        headers: mergeHeaders(
          { 'Content-Type': 'application/json', ...(ifMatch ? { 'If-Match': ifMatch } : {}) },
          headers
        ),
        body: typeof value === 'string' ? value : JSON.stringify(value),
      }),
    callRoute: ({ method = 'GET', path, query, headers, body, signal, timeoutMs }) =>
      send({ target: 'route', method, path, query, headers, body, signal, timeoutMs }),
  };
}
```

At plugin startup, initialize the client as shown below (host-bridged environments require no auth config, while standalone direct CPA supplies auth headers via `getDirectHeaders`), then call `client.getConfig()`, `client.putConfig()`, and `client.callRoute({ path: '/v0/management/plugins/<pluginId>/catalog' })`:

```js
const client = createPluginManagementClient('model-router', {
  getDirectHeaders: () => ({ Authorization: 'Bearer ' + directKey }),
});
```

## Deployment and compatibility matrix

| Deployment mode and CPA version | Compatibility tier | `/v8/management/plugin-routes/*` & Host Bridge behavior |
| --- | --- | --- |
| **Full Web Managed Runtime** (`CPA >= v8.1.29`) | **Full Tier 1 (including L1 automatic declared-route forwarding) + Tier 2** | Full manifest discovery, `account-detail` drawer tabs, global provider branding, unified OAuth, and `/v8/management/plugin-routes/*` (`2 MiB` JSON body cap) through hardened Manager proxy; plugin-declared `management_routes` are automatically forwarded by the static early-boot route shim; `window.parent.__CPAMP_PLUGIN_HOST__` (`mode: "full-web"`) exposes `config` + `plugin-routes` + `host-request` even under `rememberPassword = false` |
| **Full Web External Mode** (`CPA >= v8.1.29`) | **Full Tier 1 (including L1 automatic declared-route forwarding) + Tier 2** | Full extension and Host Bridge capabilities (`mode: "full-web"`); Go proxy isolates plugin `401`/`403` responses from External saved-credential refusal lockouts and fails already-refused External connections locally with `409 external_management_key_rejected`; when Fresh / Full Web routing is active, the public Ingress returns `404` for unprefixed root `/v0/management/*` and `/v8/management/*` (no longer `503`) |
| **Full Web Mode** (`CPA < v8.1.29`) | **Tier 1 only (no automatic route forwarding)** | Gracefully skips manifest probes; Host Bridge sets `pluginRouteBase` / `runtimeGeneration` to `null` (`capabilities: ["config", "host-request"]`), keeping `target: "config"` available while `target: "route"` throws `plugin_routes_unavailable`; because `pluginRouteBase === null`, the static early-boot shim passes through unchanged and plugin-declared `/v0/management/<subpath>` routes are not automatically forwarded |
| **Transitional Panel Lite `management.html`** (direct `CPA >= v8.1.29`) | **Tier 1 + Tier 2 (direct CPA only)** | Same-origin direct CPA exposes Host Bridge in `mode: "panel-lite"` (`managementBase: "/v8/management"`) and `managementTarget` admits `/v8/management/plugin-routes/<id>/cpamp-ext/<id>/manifest`; `panel-lite` reaches CPA `/v0/management/*` directly same-origin; cross-origin `apiBase` fails closed (`getBridgeContext` returns `null`); behind public CPAMP Ingress, `/v8/management/*` returns `404` and degrades cleanly to Tier 1 |

## Scheme 1 trust boundary and author checklist

- **Same-origin runtime & credential isolation**: Enabled plugin pages execute in the Console origin without an iframe `sandbox` attribute, matching official CPAMC, so operators must only enable trusted plugins. However, CPAMP Full Web defaults to **`rememberPassword = false`** (keeping the admin key strictly in parent memory, **never** persisting it to `localStorage['cli-proxy-auth']`), and when Fresh / Full Web routing is active the public Ingress returns `404` on unprefixed root `/v0/management/*` and `/v8/management/*`. Plugin-declared `management_routes` are automatically mediated through `Host Bridge` by the static early-boot route shim in Full Web; `window.parent.__CPAMP_PLUGIN_HOST__.request()` and `cpamp:plugin-request` mediate only `target: "config"` and declared `target: "route"` calls, whereas built-in CPA endpoints outside `management_routes` are not forwarded by `Host Bridge v1` (use Panel Lite served directly by CPA `:8317` or external CPA's native `/management.html`), and plugins must not read `localStorage['cli-proxy-auth']` or probe root `/v8/management/*`.
- **Gate A non-sandbox defenses remain in force**:
  - Allowlisted representation headers plus `X-Frame-Options: SAMEORIGIN`, `X-Content-Type-Options: nosniff`, and `Referrer-Policy: no-referrer`;
  - Strips `Set-Cookie`, `Set-Cookie2`, `Content-Security-Policy`, `Service-Worker-Allowed`, `Access-Control-*`, and upstream `Cookie`/`Referer`;
  - Enforces Fetch Metadata (`Sec-Fetch-Site` / `Sec-Fetch-Dest`), path canonicalization, single-value `Location` prefix confinement, `OPTIONS /v0/resource/plugins/*` `405` without CORS headers, and `RejectCrossSiteAdmin`.
- **Author checklist**:
  1. **Strictly owned paths**: Every `menus[].path` and `drawerTabs[].entry` must use case-sensitive `/v0/resource/plugins/<pluginId>/...` without `..`, dot segments (`/./`, `/.`), `%`-encoding, `?`, `#`, `\`, `//`, trailing `/`, or cross-plugin prefixes.
  2. **Safe image sources**: `logo` and `logoDark` only permit owned `/v0/resource/plugins/<pluginId>/...` assets or `<= 64 KiB` base64 `data:image/png|jpeg|webp` URIs — never `data:image/svg+xml` or remote URLs.
  3. **Plain-text metadata**: Keep manifest and `plugin.register` `name`, `description`, `label`, `region`, and hints as plain text; CPAMP renders them through single-pass entity decoding and BiDi/control-character stripping.
  4. **Secret config field hygiene**: String `config_fields` matching `secret`, `token`, `password`, `api_key`, `access_key`, `private_key`, `cookie`, `jwt`, `bearer`, `credential`, or `dsn` patterns are masked in the Plugins config drawer (`type="password"` and `autoComplete="new-password"`) with an explicit reveal toggle; suffix non-secret URL/header/ID fields with `_url`, `_header`, or `_id`, and avoid storing long-lived secrets in browser `localStorage`.
  5. **No privilege probing & bridge compliance**: Never probe `/v8/management/config/management`, extract saved CPA management keys, or read `localStorage['cli-proxy-auth']`; never pass `Authorization`, `Cookie`, or `X-CPA-Plugin-*` headers into `host.request()`, and never fabricate `X-CPA-Plugin-SHA256` (that header is only attached by the host when an artifact digest is reported).

## Publishing to CPAMP Plugins Store and requesting the CPAMP Adapted badge

CPAMP maintains a lightweight registry and adaptation-verification repository at [`cpamp-hq/plugins-store`](https://github.com/cpamp-hq/plugins-store) (JSON indexes only; plugin binaries and `checksums.txt` stay in each author's own GitHub Releases):

| Index file | URL | Purpose |
| --- | --- | --- |
| `registry.json` (aggregated) | `https://raw.githubusercontent.com/cpamp-hq/plugins-store/main/registry.json` | Standard CPA `schema_version: 2` registry generated by CI from `official.json` + `community.json` (official entries always first) |
| `official.json` | `https://raw.githubusercontent.com/cpamp-hq/plugins-store/main/official.json` | First-party plugins maintained under the `cpamp-hq` GitHub organization |
| `community.json` | `https://raw.githubusercontent.com/cpamp-hq/plugins-store/main/community.json` | Community plugins not already listed in the upstream official store |
| `adapted.json` | `https://raw.githubusercontent.com/cpamp-hq/plugins-store/main/adapted.json` | Cross-source **CPAMP Native / Adapted** verification index (`schema_version: 1`) anchored by `(id, repository)` |

- **Already listed in `router-for-me/CLIProxyAPI-Plugins-Store`?** Do **not** duplicate the same `id` into `community.json` (CPA always loads its built-in `official` source first, so duplicating IDs causes duplicate cards and install-source update lock conflicts). Open a PR updating `adapted.json` only.
- **New community plugin (not in upstream store):** Fork the repo, add your entry to `community.json` (do not hand-edit `registry.json`; run `go run ./scripts/generate.go && go test -v ./...`), and optionally include an `adapted.json` entry.
- **Adaptation tiers in `adapted.json`**:
  - `tier: "native"`: requires at least one Tier 2 capability (`manifest-v1`, `host-bridge-v1`, or `native-kit`) plus source paths and runtime evidence (screenshot or manifest output on CPAMP `v2.0.0-rc.1+` and CPA `v8.1.29+`).
  - `tier: "compatible"`: Tier 1 same-origin CPAMP Full Web compatibility verified (`capabilities: ["same-origin-verified"]`).
- **Console rendering behavior**: Manager matches `adapted.json` strictly by `(id, repository)` (never trusting arbitrary `tags`) to display CPAMP Native / Adapted badges and filters in the Plugin Store; once installed and enabled, the Installed Plugins view also shows live native adaptation and capability pills directly from the validated `cpamp-ext/<id>/manifest` (`schemaVersion: 1`).
- **Review and supply-chain boundary**: Every PR requires passing CI plus maintainer review. Listing or adaptation verification covers submission-time checks only and is not a continuous security guarantee for future third-party releases.

## Related documentation

- [CPA plugin management and store](../manual/plugins.md)
- [OAuth login](../manual/oauth.md)
- [Accounts and credential health](../manual/accounts.md)
- [Releases](../reference/releases.md)
