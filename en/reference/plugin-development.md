---
title: Third-party plugin development and open access
description: Two-tier third-party plugin open-access specification for CPA v8.1.29 and CPAMP v2, covering zero-modification CPAMC compatibility, Extension Manifest v1, opt-in native UI kit (@layer cpamp-base), account-detail drawer tabs, unified OAuth grid parity, and security checklist.
---

# Third-party plugin development and open access

CPAMP v2 offers a **two-tier open-access model** for CPA third-party plugins: existing plugins built for official CPAMC (`router-for-me/Cli-Proxy-API-Management-Center`) continue running with zero modifications, while plugins opting into the declarative extension manifest gain native visual integration, global provider branding, unified OAuth metadata, and account drawer tabs.

> **Prerequisite baseline**: Extension manifest discovery and plugin management routes require **CPA `>= v8.1.29`** and **`pluginabi` `schema_version >= 6`** (where CPA preserves raw JSON bodies on plugin management responses without HTML-escaping strings; multi-provider OAuth identifiers and entries require `schema_version >= 10`).

## Two-tier open-access model

| Capability | Tier 1: Zero-modification CPAMC compatibility | Tier 2: CPAMP Native Open-Access Extension (Manifest v1) |
| --- | --- | --- |
| Runtime container | Same-origin iframe at origin root `/v0/resource/plugins/<pluginId>/*` | Same-origin iframe + optional `GET /v0/management/cpamp-ext/<pluginId>/manifest` |
| Default canvas surface | Solid opaque `--app-surface-strong` (`#ffffff` light / `#1b1f2a` dark) | Opt-in transparent iframe with matching `color-scheme`, blending into host `.app-background` gradient |
| Host theme and context | Injects `@layer cpamp-base` CSS variables, `data-cpamp-plugin-host`, and `cpamp:plugin-theme` / `cpamp:plugin-locale` / `cpamp:plugin-host-context` | Additionally injects the opt-in native visual kit (`#cpamp-plugin-native-ui`, also inside `@layer cpamp-base`) |
| Network probe overhead | **Zero extra probes** (no 404 noise when no manifest route is declared) | Fetched only when the plugin declares the manifest route (cached by generation & SHA-256) |
| Global branding and icons | Uses plugin metadata name, icon, and default OAuth entries | Localized names/descriptions and dark-mode `logoDark` (icons and names propagate to account tabs, rows, drawer headers, and OAuth tiles; Monitoring consumes localized names) |
| OAuth grid integration | Joins the unified OAuth & Device Code grid with default browser flow | Declares `flow` (`browser` / `device`), `supportsCallback`, `region`, and localized copy/placeholders |
| Account detail extensions | Built-in Overview, Quota, Models, Config, and Diagnostics tabs only | Mounts up to 3 lazy-loaded `account-detail` drawer tabs on plugin-owned accounts with gated IPC actions |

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
| Request headers and caching | Sends `Accept: application/json`, `X-CPA-Plugin-Generation: <runtime_generation>`, and optional 64-hex `X-CPA-Plugin-SHA256`; disables redirects (`redirect: "error"`) with `cache: "no-store"`; Console caches validated manifests per `(pluginId, runtimeGeneration, artifactSha256)` |
| Timeout and size cap | Both frontend and Go proxy enforce a **3-second (`3000 ms`) timeout** and a **hard `64 KiB` (`65536`-byte) cap**; the Go Manager proxy sends `Accept-Encoding: identity` upstream and fails closed with `502` if upstream responds with non-`identity` encodings such as `gzip`/`br` |
| Content-Type and JSON bounds | Strictly requires `application/json` (rejects `text/html`, `application/octet-stream`, or missing media type); parser bounds nesting depth `<= 12`, total keys `<= 512`, total nodes `<= 2048`, and strips `__proto__`, `constructor`, and `prototype` keys |
| `409` generation mismatch retry | When upstream returns `409` with JSON `error`/`code` equal to `plugin_generation_mismatch` or `plugin_artifact_mismatch`, Console clears cache, reloads the plugin catalog, and retries **once** |
| Go proxy isolation | Manager strips `Set-Cookie` / `Set-Cookie2` (including chunked trailers) on all `/v8/management/plugin-routes/*` responses; `2xx` plugin responses never reset `callerAuthGuard`; External prechecks still fail closed (`409` if already refused), then release the global credential gate without latching External refusals on plugin `401`/`403` |
| Client revocation isolation | A `401`/`403`/`404` on `/plugins` or `401`/`403` on any concurrent manifest fetch immediately wipes cached catalog and manifests, aborts sibling requests, cancels active plugin OAuth attempts, and closes stale config drawers |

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

## Deployment and compatibility matrix

| Deployment mode and CPA version | Compatibility tier | `/v8/management/plugin-routes/*` manifest behavior |
| --- | --- | --- |
| **Full Web Managed Runtime** (`CPA >= v8.1.29`) | **Full Tier 1 + Tier 2** | Full manifest discovery, `account-detail` drawer tabs, global provider branding, and unified OAuth through hardened Manager proxy |
| **Full Web External Mode** (`CPA >= v8.1.29`) | **Full Tier 1 + Tier 2** | Full extension capabilities; Go proxy isolates plugin `401`/`403` responses from External saved-credential refusal lockouts |
| **Full Web Mode** (`CPA < v8.1.29`) | **Tier 1 only** | Gracefully skips manifest probes without `/v8/management/plugin-routes/*`; same-origin CPAMC pages and basic OAuth continue working |
| **Transitional Panel Lite `management.html`** (direct `CPA >= v8.1.29`) | **Tier 1 + Tier 2 (direct CPA only)** | Direct CPA access admits `/v8/management/plugin-routes/<id>/cpamp-ext/<id>/manifest`; behind public CPAMP Ingress, `/v8/management/*` returns `404` and degrades cleanly to Tier 1 |

## Scheme 1 trust boundary and author checklist

- **Same-origin trust model (not an opaque sandbox)**: Enabled plugin pages execute in the Console origin without an iframe `sandbox` attribute, matching official CPAMC, so they can read `localStorage['cli-proxy-auth']` and call same-origin paths. Only enable trusted plugins.
- **Gate A non-sandbox defenses remain in force**:
  - Allowlisted representation headers plus `X-Frame-Options: SAMEORIGIN`, `X-Content-Type-Options: nosniff`, and `Referrer-Policy: no-referrer`;
  - Strips `Set-Cookie`, `Set-Cookie2`, `Content-Security-Policy`, `Service-Worker-Allowed`, `Access-Control-*`, and upstream `Cookie`/`Referer`;
  - Enforces Fetch Metadata (`Sec-Fetch-Site` / `Sec-Fetch-Dest`), path canonicalization, single-value `Location` prefix confinement, `OPTIONS /v0/resource/plugins/*` `405` without CORS headers, and `RejectCrossSiteAdmin`.
- **Author checklist**:
  1. **Strictly owned paths**: Every `menus[].path` and `drawerTabs[].entry` must use case-sensitive `/v0/resource/plugins/<pluginId>/...` without `..`, dot segments (`/./`, `/.`), `%`-encoding, `?`, `#`, `\`, `//`, trailing `/`, or cross-plugin prefixes.
  2. **Safe image sources**: `logo` and `logoDark` only permit owned `/v0/resource/plugins/<pluginId>/...` assets or `<= 64 KiB` base64 `data:image/png|jpeg|webp` URIs — never `data:image/svg+xml` or remote URLs.
  3. **Plain-text metadata**: Keep manifest and `plugin.register` `name`, `description`, `label`, `region`, and hints as plain text; CPAMP renders them through single-pass entity decoding and BiDi/control-character stripping.
  4. **Secret config field hygiene**: String `config_fields` matching `secret`, `token`, `password`, `api_key`, `access_key`, `private_key`, `cookie`, `jwt`, `bearer`, `credential`, or `dsn` patterns are masked in the Plugins config drawer (`type="password"` and `autoComplete="new-password"`) with an explicit reveal toggle; suffix non-secret URL/header/ID fields with `_url`, `_header`, or `_id`, and avoid storing long-lived secrets in browser `localStorage`.
  5. **No privilege probing**: Never probe `/v8/management/config/management` or extract saved CPA management keys; cross-plugin or unexposed management routes fail closed at CPA and Manager layers.

## Related documentation

- [CPA plugin management and store](../manual/plugins.md)
- [OAuth login](../manual/oauth.md)
- [Accounts and credential health](../manual/accounts.md)
- [Releases](../reference/releases.md)
