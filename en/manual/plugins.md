---
title: CPA plugin management and store
description: Install, select versions, enable, configure, and troubleshoot CPA plugins with GitHub Releases, prereleases, manual tags, same-origin CPAMC compatibility scope in Panel Lite and Full Web, CPA v8.1.29 plugin management routes with automatic declared-route forwarding, and theme synchronization.
---

# CPA plugin management and store

The Plugins page installs, upgrades, enables, configures, and troubleshoots CPA plugins. CPAMP provides the management UI and plugin-page container; actual runtime capability depends on CPA and the plugin.

Open the [Plugin Management Demo](https://cpamp-demo.seakee.dev/v2/plugins) to inspect fictional plugin and store data.

## Page areas

- **Installed Plugins** shows versions, authors, state, configuration, OAuth, menus, and page resources.
- **Plugin Store** loads installable plugins from `plugins.store-sources`.
- **CPAMP Plugins Store & adaptation badges**: Managed installations enable the aggregated [`cpamp-hq/plugins-store`](https://github.com/cpamp-hq/plugins-store) source (`https://raw.githubusercontent.com/cpamp-hq/plugins-store/main/registry.json`) by default with a toolbar toggle to opt out at any time; External CPA installations never modify external config automatically and update `plugins.store-sources` only after explicit confirmation. See [Third-party plugin development and open access](../reference/plugin-development.md#publishing-to-cpamp-plugins-store-and-requesting-the-cpamp-adapted-badge) for listing and adaptation-badge instructions.

When `plugins.enabled` is off, an individually enabled plugin still cannot run.

The plugin entry appears only when the Manager proves that the current connection supports plugins (`X-CPA-SUPPORT-PLUGIN`). The Manager does not infer this from a route existing: it reads the saved CPA connection's own configuration document and requires the plugin section in it. A default managed installation satisfies that, so no extra configuration is required. If the entry disappears, the saved connection could not prove plugin support — typically an older CPA without the plugin namespace, or a connection the Manager cannot read.

The entry stays visible while `plugins.enabled` is off: the page shows a disabled banner with a shortcut to [Configuration](./configuration.md) to re-enable plugins, and only the plugins' own menus disappear.

## Plugin runtime switch

In a default managed installation the Runtime Supervisor writes `plugins.enabled` and the plugin directory into the target CPA configuration, and the first-run wizard selection decides the initial value. After installation the managed installation can change the switch from the "Plugin runtime" control in [Configuration](./configuration.md) (Gateway configuration):

- Each flip is one baseline-checked save through the same journal, CAS, and read-back path as the gateway configuration page (Manager API: `plugins/runtime`). External CPA connections and the private H1 profile are refused server-side, so those profiles never show the control.
- The page shows the persisted value and the running value separately. CPA reloads configuration asynchronously, so a successful save only means the value is persisted. The running readout reports that it is unknown until CPA reloads; this release does not observe CPA's reload, so it does not update that readout afterwards either.
- If the result of the last write is unknown, the page offers "Read back result": it reads CPA's current document and records what it proves, and never sends the write again.
- The plugin directory (`plugins.dir`) is published by the Runtime Supervisor and cannot be changed here.

## CPAMP Plugins Store source, shelves, and adaptation badges

The Plugin Store page layers CPAMP ecosystem projection and source controls on top of standard CPA `plugins.store-sources` (Full Web canonical API: `GET` / `PUT /api/v2/plugins/store-source`):

- **Mode-specific toggle behavior**:
  - **Managed mode (Fresh / Adopt / Upgrade Managed)**: `cpamp_plugin_source_enabled` defaults to enabled and reconciles managed CPA `plugins.store-sources` before store reads; disabling removes the CPAMP source while preserving all other custom sources.
  - **External CPA mode (External)**: Never writes to external CPA config silently; `GET` only inspects current `plugins.store-sources` and CPA v8 write readiness, and updates occur only after the operator toggles the switch and confirms.
  - **Private H1 profile**: Displays a read-only unavailable notice and rejects write requests with `409`.
  - **Panel Lite direct mode**: Makes no Manager control-plane requests and renders only the sources returned by the target CPA.
- **Shelf ordering and filters**: Entries are sorted across **CPAMP Official → CPA Official → CPAMP Community → Custom Sources** before pagination, with source filters (All / CPAMP Store / CPA Official / Custom Sources) and adaptation filters (All / CPAMP Adapted / CPAMP Native).
- **Tiered installation confirmation**: Only `cpamp-hq/*` repositories from the CPAMP store and `router-for-me/*` repositories from CPA's official store use light confirmation; CPAMP Community, third-party repositories in CPA's official store, and custom sources require the confirmation modal with the repository or subproject identifier (`direct` subproject entries such as `owner/repo/tree/main/plugins/<name>` preserve the full subpath instead of collapsing to `owner/repo`).
- **Two-layer adaptation badges**:
  - **Plugin Store (before install)**: Manager caches and validates `adapted.json` (short TTL, bounded response, graceful fallback when offline) and displays **CPAMP Native** (with Tier 2 capability pills) or **CPAMP Adapted** (Tier 1 verified) strictly on exact `(id, repository)` match rather than untrusted source `tags`.
  - **Installed Plugins (after install)**: Displays live **CPAMP Native** and active capability pills (Native UI, Drawer Tabs, OAuth) directly from the runtime-validated `cpamp-ext/<id>/manifest` (`schemaVersion: 1`), working fully offline.

## Install versions

The store supports three version modes:

- **Latest** uses the default latest version from the store or repository.
- **GitHub Release** loads releases and lets you select a tag, with an option to show prereleases.
- **Manual tag** pins an explicit tag when the release API is unavailable or a fixed version is required.

GitHub release discovery may fail because of repository access, network/proxy configuration, or API rate limits. Latest and manual tag remain fallback paths.

Before installing or upgrading:

1. Trust the repository and download source.
2. Confirm support for the current CPA version, OS, and architecture.
3. Persist the plugin directory.
4. Use prereleases only when the environment accepts compatibility risk.

## Install source consistency and clean reinstall

When multiple plugin store sources are configured—or when a plugin was installed manually or on an older CPA release without source metadata—**Installed Plugins** and **Plugin Store** use one shared source-resolution rule set:

- **Uniquely matched source**: Store updates, clean reinstall, and store-side deletion are enabled only when a local plugin uniquely matches one store entry (consistent source ID and repository/subpath identity with no conflicting siblings). Failures in unrelated store sources do not block operations on a confirmed target.
- **ID conflict, assumed source, and unverified source**: When multiple sources list the same plugin ID, source fields conflict, the original source is offline or removed, the plugin was installed manually, or an older CPA omits source fields, the store card shows the corresponding status badge, blocks cross-source replacement or deletion, and never downgrades the installation to "Not installed". Local management, configuration editing, and standalone uninstall remain available on the **Installed** tab without automatic source switching.
- **Update vs. clean reinstall**:
  - **Update**: Installs a pinned target version directly from the confirmed source (manual tags reject empty values and bare `v`/`V`) without deleting CPA plugin configuration first.
  - **Clean reinstall**: A destructive delete-then-install flow rather than a lossless repair. Before running, the confirmation modal lists the plugin name/ID, confirmed source, target source, repository path, and version change. It deletes the current plugin file and CPA-saved plugin configuration before reinstalling from the confirmed original source. Reinstallation may fail after deletion (CPA validates version and host-architecture package availability only during install); on failure it never falls back to another source, settings may need to be re-entered, and recovery of plugin-private data is not guaranteed.
- **Disabled plugins**: Current CPA enables plugins automatically during store install and update. To avoid enabling a plugin unexpectedly, store updates and clean reinstall are disabled while the plugin is disabled; enable it first on the Installed tab or uninstall and maintain it manually.
- **State re-checks and restart notices**: If the connection, permissions, source provenance, target repository/version, or local plugin state changes between opening confirmation and submitting, the confirmation expires without writing. Reinstallation stops if deletion fails, local files/records remain after deletion, or a restart is required; if CPA reports that a loaded plugin is locked and requires a restart, restart CPA before retrying.

## Installed plugin actions

- Enable or disable a plugin.
- Edit string, number, boolean, array, or object fields.
- Change priority.
- Start plugin-provided OAuth.
- Open plugin page resources.
- Run a clean reinstall from the confirmed original source (removes plugin files and CPA configuration first).
- Remove plugin configuration or files independently (remains available even when the original store source is offline, conflicted, or unverified).

If the UI says a restart is required, restart CPA or Manager Server for the deployment mode; a browser refresh is not enough.
## Same-Origin Plugin UI & Trust Boundary

Plugin pages open inside the Console as a **same-origin iframe**, matching the official CPAMC (`router-for-me/Cli-Proxy-API-Management-Center`) runtime. The Manager no longer serves an opaque-origin iframe sandbox for plugin resources and no longer sends a wildcard `Access-Control-Allow-Origin: *` on plugin resources. Compatibility for existing CPAMC plugins (such as WorkBuddy, CommandCode, Candy, and Sub2API Balance) depends on the deployment mode:

- **Panel Lite (CPA `:8317` serves `management.html` directly):** the panel shares CPA's origin, and root `/v0/management/*` is CPA's own management surface, so existing CPAMC plugin pages can call management endpoints without modification.
- **Full Web (`:18317` managed Console behind an isolated control prefix):** plugin pages still load same-origin and sync themes automatically; for plugin-owned `/v0/management/<subpath>` routes declared by the plugin in `management_routes`, when the connected CPA exposes scoped plugin route capability (that is, `CPA >= v8.1.29`), the host **automatically forwards them through Plugin Host Bridge v1** to `/v8/management/plugin-routes/<id>/*`: same-origin paths inside the plugin page stay unchanged, the host adds `X-CPA-Plugin-Generation` and optional `X-CPA-Plugin-SHA256` (when an artifact digest is reported) on the mediated request, and the Manager forwards it using the saved CPA management key on the server without exposing management keys to the plugin.

Three measured boundaries apply in Full Web:

1. **Plugins with their own built-in login/key form**: plugins that check plugin-private storage (for example, their own login state) before sending requests still require triggering submission (any non-empty placeholder triggers the bridged route request) unless they are updated to Tier 2 `Host Bridge v1`. CPAMP never writes or fabricates plugin-private credentials.
2. **Calls to built-in CPA management endpoints**: calls to built-in CPA `/v0/management/*` endpoints outside the plugin's declared `management_routes` (such as provider configuration reads or `/v0/management/auth-files`) are **not** transparently forwarded in Full Web. Also note CPA's official schedule: **CLIProxyAPI plans to retire built-in `/v0/management/*` endpoints on January 1, 2027 at 00:00 UTC** (migrate to `/v8/management/*`), while plugin-defined management endpoints and plugin resource paths remain unaffected.
3. **Streaming, binary, and connections without scoped capability**: `Host Bridge v1` (`request` and L1 declared-route `fetch()` forwarding) transports **UTF-8 text/JSON payloads only**; it rejects binary or streaming responses (`text/event-stream`, `image/*`, `application/octet-stream`, `application/pdf`, `application/zip`, and non-UTF-8 bodies) fail-closed (`unsupported_response_content_type` / `invalid_response_encoding`) rather than passing them through to root `/v0/management/*` or silently mangling bytes. Streaming (`EventSource` / WebSocket) and binary transfers (such as multipart uploads/downloads or file downloads) therefore do not run over `Host Bridge v1`. When one of these boundaries applies (built-in `/v0/management/*` endpoints, a built-in login/key form, binary/streaming responses, or a connection that does not expose scoped plugin route capability), fallback depends on the deployment mode:

- **Embedded CPA**: does not expose an external `:8317/management.html`, so there is no Panel Lite or native external CPA panel fallback. Prefer installing CPAMP-adapted versions from the plugin store (for example community-adapted plugins listed in [`cpamp-hq/plugins-store`](https://github.com/cpamp-hq/plugins-store) such as `cpamp-workbuddy`), or ask the plugin author to adopt `Plugin Host Bridge v1`.
- **External CPA**: can also use CPAMP-adapted plugin versions, and additionally retains the option to use external CPA's native `/management.html` (or Panel Lite, served directly by the external CPA on `:8317`).

Plugin pages show a dismissible notice banner on demand: normal and adapted plugins see no banner; only when an unmodified plugin hits an undeclared management route (`404`), receives an unsupported binary/SSE response, or connects to a CPA without scoped plugin route capability does CPAMP display the banner with a link to the Plugin Management page.

The previous opaque iframe sandbox was removed because CPA plugin binaries already execute with CPA host privilege: that previous sandbox did not reduce the plugin binary's authority; it only prevented official CPAMC plugins from reading Console storage or calling same-origin endpoints. Treat a plugin page as **trusted third-party code running in the Console origin**.

The trust boundary is explicit:

- Enabled plugin pages share the CPAMP Console origin and can read `localStorage['cli-proxy-auth']` and other Console storage, and reach relative paths and endpoints under the Console origin.
- In External mode a plugin page can therefore laterally call CPAMP admin APIs, and XSS inside a plugin page has Console-origin impact.
- CPAMP aligns the `enc::v2::` `localStorage` obfuscation key with official CPAMC (`${SECRET_SALT}|${host}`) and performs a one-time automatic migration for earlier CPAMP v2 sessions, so existing users stay logged in.
- Install and enable only plugins you trust; do not enable plugins from untrusted sources.

The non-sandbox defenses remain intact:

- **Path canonicalization and redirect confinement**: Gate A canonicalizes paths and rejects `..`, encoded traversal, duplicate slashes, and non-canonical segments; `Location` must be single-valued and stay inside the answering plugin's own prefix — multi-valued or out-of-prefix redirects are rejected.
- **Response header hardening**: only an allowlist of representation headers is kept (`Content-Type`, `Content-Length`, `Content-Encoding`, `Content-Language`, `Content-Disposition`, `ETag`, `Last-Modified`, `Cache-Control`, `Expires`, `Vary`, `Accept-Ranges`, `Content-Range`, and a validated `Location`); `X-Frame-Options: SAMEORIGIN`, `X-Content-Type-Options: nosniff`, and `Referrer-Policy: no-referrer` are always attached; `Set-Cookie`, `Clear-Site-Data`, `NEL`, `Report-To`, `Reporting-Endpoints`, `Strict-Transport-Security`, `Alt-Svc`, `Service-Worker-Allowed`, `Content-Security-Policy`, and `Access-Control-*` are stripped. `Cookie` and `Cookie2` are always stripped before forwarding upstream, and `Referer` is additionally stripped on plugin resource requests.
- **Method confinement**: `OPTIONS /v0/resource/plugins/*` returns `405` without any CORS headers.
- **Cross-site protection**: plugin resource requests validate Fetch Metadata (`Sec-Fetch-Site` / `Sec-Fetch-Dest`), and `RejectCrossSiteAdmin` rejects cross-site requests to management endpoints.
- **Existing invariants**: the `v1.11.11` unauthenticated saved-key guard (the saved CPA management key is never attached to unauthenticated requests), the Console nonce CSP, and the Fresh / Upgrade single-writer fences all remain in force; when Fresh / Full Web routing is active, the public Ingress returns `404` consistently for unprefixed root `/v0/management/*` and `/v8/management/*` in both Embedded and External Full Web modes (no longer `503` on External).

The plugin resource namespace is read-only in CPA: a `pluginapi.ResourceRoute` is the plugin's own page ("the management UI menu label for this GET resource"), and CPA's plugin host serves it only for GET. A plugin that needs to accept input registers a Management route instead — the official Codex Invite plugin serves its page from `/v0/resource/plugins/codex-invite/invite` over GET and posts the send action to `/v0/management/codex-invite/invite`.

What a write gets depends on which layer answers it, and both layers refuse:

- **Full Docker (Ingress in front):** the Ingress routes the plugin resource namespace itself and only a bare, unescaped `GET` or `HEAD` for a canonical resource is forwarded to the Manager. Any other method is denied at the transport edge with `404`, before it reaches the Manager or the Gateway.
- **Manager only (no Ingress):** the Manager admits only `GET`/`HEAD`/`POST`/`PUT`/`PATCH`/`DELETE` and returns `405` for every other method (for example `OPTIONS` or `TRACE`). Write methods (`POST`/`PUT`/`PATCH`/`DELETE`) are admitted only with `Sec-Fetch-Site: same-origin`; non-same-origin or missing-`Sec-Fetch-Site` writes are rejected at the Manager with `403`. A same-origin write that reaches CPA's resource route still gets CPA's own `404` (the resource route is GET-only).

The Manager validates Fetch Metadata (`Sec-Fetch-Site` / `Sec-Fetch-Dest`) on every plugin resource request:

- `Sec-Fetch-Site: same-origin`: admits `GET`/`HEAD`/`POST`/`PUT`/`PATCH`/`DELETE` with any `Sec-Fetch-Dest` (including same-origin `script`/`style`/`worker`/`font`/`empty` subresources).
- `Sec-Fetch-Site` of `same-site`, `none`, or absent: admits `GET`/`HEAD` only; there is no `CPAMP_PUBLIC_ORIGIN`, private-IP, or forwarding-header fallback.
- `Sec-Fetch-Site: cross-site`: admits only top-level `GET`/`HEAD` navigations with `Sec-Fetch-Dest: document`; cross-site subresource loads (`iframe`/`script`/`style`/`image`/`empty`) and all cross-site writes are rejected with `403`.
- Unknown or multi-valued `Sec-Fetch-*` headers fail closed with `403`.

The response-header allowlist and redirect confinement apply to writes exactly as to reads.

## CPA v8.1.29 plugin management route discovery

Starting with CPA `v8.1.29`, plugins can declare their management routes in `management_routes` on `GET /v8/management/plugins`. CPAMP:

- Reads `management_routes` from the saved CPA connection (cached per connection fingerprint with TTL and singleflight, invalidated immediately on plugin or connection changes).
- Proxies `/v8/management/plugin-routes/<plugin id>/<subpath>` to verified admins using the saved CPA management key; incomplete or non-canonical paths targeting `/v8/management/plugin-routes` (such as a missing `<subpath>`, a trailing `/`, or dot/encoded segments) and unexposed `/v8/management/*` subtrees (including the discovery-only `GET /v8/management/plugins`) return `404`. The Go proxy strips `Set-Cookie`/`Set-Cookie2` headers and chunked trailers on all `/v8/management/plugin-routes/*` responses, prevents `2xx` plugin responses from resetting `callerAuthGuard` or plugin `401`/`403` responses from locking out External saved credentials, and enforces `Accept-Encoding: identity`, a 3-second timeout, and a 64 KiB cap on `GET /v8/management/plugin-routes/<plugin id>/cpamp-ext/<plugin id>/manifest`.
- Admits plugin routes registered at `/v0/management/<plugin-route>` after checking `cpaBuiltinManagementPathHeads` built-in slug reservation: plugin routes can never shadow built-in CPA management paths or bypass the `api-keys`, `config.yaml`, `config`, or External credential gates.
- **Automatic route forwarding**: in Full Web, a static early-boot route shim automatically forwards `/v0/management/<subpath>` routes declared in `management_routes` through Plugin Host Bridge v1 (`target: "route"`), and the host mediates them to `/v8/management/plugin-routes/<id>/*`; it applies only when `bridge.mode === 'full-web'` and `bridge.pluginRouteBase !== null`, while `panel-lite` or connections without scoped plugin route capability pass through unchanged.
- On CPA `< v8.1.29`, route discovery degrades gracefully (treated as unsupported) without breaking core features; when Fresh / Full Web routing is active, the public Ingress still returns `404` for `/v8/management/*`. See [Third-party plugin development](../reference/plugin-development.md) for the full extension manifest, native visual kit, and development contract.
- **CPA built-in `/v0/management/*` retirement schedule**: CLIProxyAPI plans to retire built-in `/v0/management/*` management endpoints on **2027-01-01 00:00 UTC** (migrate to `/v8/management/*`); plugin-defined `/v0/management/<subpath>` management endpoints and `/v0/resource/plugins/*` plugin resource paths are unaffected.

## Theme sync and host styles

Because plugin pages share the Console origin, the host writes the theme directly into the same-origin iframe DOM and keeps `postMessage` as a compatible fallback. After the iframe loads, when the host theme changes, and after the page navigates again, the Console injects theme attributes (`data-cpamp-plugin-host`, `data-theme`, the `theme-dark` / `theme-light` classes) and a `<style id="cpamp-plugin-host-style">` inside `@layer cpamp-base` (plus `#cpamp-plugin-native-ui` in the same layer and a transparent canvas when opted in via `<html data-cpamp-ui="native">` or manifest `ui.nativeKit`), containing CSS custom properties already visible in the admin UI (`--app-*`, `--bg-*`, `--text-*`, `--border-*`, `--primary-*`, and others); writes are observed with a bounded `MutationObserver` to avoid unbounded scanning of plugin DOM. It also posts `cpamp:plugin-theme`, `cpamp:plugin-locale`, and `cpamp:plugin-host-context` messages to the iframe window:

```json
{
  "type": "cpamp:plugin-theme",
  "version": 1,
  "theme": "light",
  "themeAttribute": "white",
  "hostAttribute": "data-cpamp-plugin-host",
  "variables": { "--primary-color": "#409eff" }
}
```

- Because the document is same-origin, `targetOrigin` strictly uses the Console's own origin (`window.location.origin`) and **never falls back to `*`**. The payload contains no credentials or management keys, only theme variables already visible in the admin UI and non-secret display metadata.
- Plugins follow the theme without changes (legacy CPAMC plugins that do not opt into the native kit stay on an opaque `--app-surface-strong` surface); plugins that listen for `message` can apply variables and live host context themselves.
- For general plugin pages, the Console only listens for same-origin `cpamp:plugin-ready` to re-deliver theme and context; for `account-detail` drawer tabs declared in an extension manifest (`schemaVersion: 1`), the Console additionally accepts `cpamp:plugin-resize` (`[120, 4000]` px) and the 4-action `cpamp:plugin-action` allowlist (`refresh-account`, `notify`, `open-tab`, `start-reauth`) guarded by per-document rotated `channelToken` and 4-way gate validation as described in [Third-party plugin development](../reference/plugin-development.md).
- `variables` are CSS custom properties that can be written directly to `document.documentElement.style`.

Minimal message fallback implementation:

```js
window.addEventListener('message', (event) => {
  const data = event.data;
  if (!data || data.type !== 'cpamp:plugin-theme' || data.version !== 1) return;
  const root = document.documentElement;
  root.setAttribute(data.hostAttribute, data.theme);
  root.setAttribute('data-theme', data.themeAttribute);
  for (const [name, value] of Object.entries(data.variables)) {
    root.style.setProperty(name, value);
  }
});
```

## Plugin pages and reverse proxies

Plugin pages use `/v0/resource/plugins/*`, in the site's root namespace rather than below `/api/v2/cpamp`. A custom reverse proxy must route that path to CPAMP or the page may be blank. CPA `v8.1.29` plugin management routes under `/v8/management/plugin-routes/*` are proxied only internally by the Manager; when Fresh / Full Web routing is active, the public Ingress returns `404` for unprefixed root `/v0/management/*` and `/v8/management/*` in both Embedded and External Full Web modes (no longer `503` on External).

Common causes:

- The plugin is disabled or declares no menu.
- Resource files are missing.
- Reverse-proxy paths are wrong.
- The plugin version is incompatible with CPA runtime.
- Required configuration is missing.
- The plugin page uses an external, `data:`, or `blob:` URL: only resources below `/v0/resource/plugins/<plugin id>/` are supported.
- The plugin page depends on Console storage or same-origin endpoints: that is part of the same-origin trust model, so enable only trusted plugins.

## CPA version upgrade regression checklist

CPAMP v2 supports CPA v8 only (the bundled managed runtime is pinned to official `v8.1.29` on current `v2`; `v8.0.55` on historical `v2.0.0-beta.1` / `beta.2`, and `v8.1.12` on `v2.0.0-beta.3`–`v2.0.0-beta.7`; releases below v8 and 9+ are rejected, and future major versions are not qualified by this release). When updating the pinned CPA v8 version, re-verify:

1. **Plugin v0 endpoints** — `/v0/management/plugins`, `/v0/management/plugins/<id>/enabled`, `/v0/management/plugins/<id>/config`, and `/v0/management/plugin-store` still exist with the same semantics. Plugin enable/disable and configuration exist only in `v0`; `/v8/management` does not replace them.
2. **Management path ownership** — `cpaBuiltinManagementPathHeads` must match CPA's current built-in routes. If the "not built-in means plugin" test drifts, plugin endpoints are classified wrongly in either direction.
3. **`pluginabi` version** — `pluginabi.SchemaVersion` (7 in v8.0.44) and the store plugins' compatibility. A mismatch installs successfully but never loads.
4. **Resource prefix** — `/v0/resource/plugins/<id>/` has not changed from `v8.0.13` through `v8.1.29`; re-verify that plugin pages open and that theme synchronization still works.
5. **Management route discovery** — on CPA `v8.1.29`, verify `management_routes` discovery, `/v8/management/plugin-routes/<id>/*subpath` proxying, built-in slug reservation, automatic declared-route forwarding in Full Web, and graceful degradation on `< v8.1.29`.

## Security boundaries

- Plugins are executable extensions. Review sources, permissions, and updates like server-side code; enabled plugin pages share the Console origin.
- CPAMP displays metadata and proxies management operations; it does not guarantee third-party plugin security or compatibility.
- An unauthenticated request never receives the saved CPA management key; plugin management proxying happens only inside an authenticated admin session.
- Do not publish plugin directories, configuration, or credentials in logs and issues.
- After production upgrades, observe [Dashboard](./dashboard.md), [Monitoring](./monitoring.md), and [Logs](./logs.md).
