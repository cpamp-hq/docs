---
title: CPA plugin management and store
description: Install, select versions, enable, configure, and troubleshoot CPA plugins with GitHub Releases, prereleases, manual tags, sandboxed plugin pages, and the theme message protocol.
---

# CPA plugin management and store

The Plugins page installs, upgrades, enables, configures, and troubleshoots CPA plugins. CPAMP provides the management UI and plugin-page container; actual runtime capability depends on CPA and the plugin.

Open the [Plugin Management Demo](https://cpamp-demo.seakee.dev/v2/plugins) to inspect fictional plugin and store data.

## Page areas

- **Installed Plugins** shows versions, authors, state, configuration, OAuth, menus, and page resources.
- **Plugin Store** loads installable plugins from `plugins.store-sources`.

When `plugins.enabled` is off, an individually enabled plugin still cannot run.

The plugin entry appears only when the Manager proves that the current connection supports plugins (`X-CPA-SUPPORT-PLUGIN`). The Manager does not infer this from a route existing: it reads the saved CPA connection's own configuration document and requires the plugin section in it. A default managed installation satisfies that, so no extra configuration is required. If the entry disappears, the saved connection could not prove plugin support — typically an older CPA without the plugin namespace, or a connection the Manager cannot read.

The entry stays visible while `plugins.enabled` is off: the page shows a disabled banner with a shortcut to [Configuration](./configuration.md) to re-enable plugins, and only the plugins' own menus disappear.

## Plugin runtime switch

In a default managed installation the Runtime Supervisor writes `plugins.enabled` and the plugin directory into the target CPA configuration, and the first-run wizard selection decides the initial value. After installation the managed installation can change the switch from the "Plugin runtime" control in [Configuration](./configuration.md) (Gateway configuration):

- Each flip is one baseline-checked save through the same journal, CAS, and read-back path as the gateway configuration page (Manager API: `plugins/runtime`). External CPA connections and the private H1 profile are refused server-side, so those profiles never show the control.
- The page shows the persisted value and the running value separately. CPA reloads configuration asynchronously, so a successful save only means the value is persisted. The running readout reports that it is unknown until CPA reloads; this release does not observe CPA's reload, so it does not update that readout afterwards either.
- If the result of the last write is unknown, the page offers "Read back result": it reads CPA's current document and records what it proves, and never sends the write again.
- The plugin directory (`plugins.dir`) is published by the Runtime Supervisor and cannot be changed here.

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

## Installed plugin actions

- Enable or disable a plugin.
- Edit string, number, boolean, array, or object fields.
- Change priority.
- Start plugin-provided OAuth.
- Open plugin page resources.
- Remove plugin configuration or files.

If the UI says a restart is required, restart CPA or Manager Server for the deployment mode; a browser refresh is not enough.

## Sandbox boundary for plugin pages

Plugin pages open inside the Console as an iframe and always run in a **sandboxed opaque origin**. This is not a setting; the Manager enforces it on every response:

- Every `/v0/resource/plugins/*` response carries `Content-Security-Policy: sandbox allow-scripts allow-forms`, without `allow-same-origin`.
- The iframe itself uses `sandbox="allow-scripts allow-forms"`, which grants no popups, top-level navigation, downloads, or same-origin access.
- Responses are reduced to an allowlist of representation headers (`Content-Type`, `Content-Length`, `Content-Encoding`, `Content-Language`, `Content-Disposition`, `ETag`, `Last-Modified`, `Cache-Control`, `Expires`, `Vary`, `Accept-Ranges`, `Content-Range`, and a validated `Location`) and always include `Referrer-Policy: no-referrer` (while Console HTML sets `Referrer-Policy: same-origin`). `Cookie` and `Cookie2` are always stripped before forwarding upstream, and `Referer` is additionally stripped on plugin resource requests; everything else the plugin sends is dropped, including `Set-Cookie`, `Clear-Site-Data`, `NEL`, `Report-To`, `Reporting-Endpoints`, `Strict-Transport-Security`, `Alt-Svc`, and `Access-Control-Allow-Credentials`. Redirects may only stay inside the plugin's own prefix, and admin endpoints explicitly reject `Origin: null` from sandboxed iframes.

The consequences:

- A plugin page **cannot** read `localStorage`, `sessionStorage`, cookies, or the admin document's DOM, and cannot call the management API.
- The sandbox gives the page an **opaque origin**, which is what removes admin authority. It does **not** confine the plugin's network access: the plugin CSP carries no fetch directives, so a page can load from and send data to any origin it likes, and it can read other plugins' resources because those are served with `Access-Control-Allow-Origin: *`. Treat a plugin page as untrusted third-party code that happens to run inside the Console frame, not as a page with a narrowed network.
- Plugins that depend on same-origin access (reading Console storage, relative API paths under the Console, same-origin cookies) are **not supported**. The UI shows a "cannot display this plugin page" explanation instead of falling back to a same-origin load.

The plugin resource namespace is read-only in CPA: a `pluginapi.ResourceRoute` is the plugin's own page ("the management UI menu label for this GET resource"), and CPA's plugin host serves it only for GET. A plugin that needs to accept input registers a Management route instead — the official Codex Invite plugin serves its page from `/v0/resource/plugins/codex-invite/invite` over GET and posts the send action to `/v0/management/codex-invite/invite`.

What a write gets depends on which layer answers it, and both layers refuse:

- **Full Docker (Ingress in front):** the Ingress routes the plugin resource namespace itself and only a bare, unescaped `GET` or `HEAD` for a canonical resource is forwarded to the Manager. Any other method is denied at the transport edge with `404`, before it reaches the Manager or the Gateway.
- **Manager only (no Ingress):** the Manager's plugin proxy is a generic reverse proxy and forwards whatever method the caller used, so the write reaches CPA, and CPA refuses it (`404`, because the resource route is GET-only).

The Manager does not add a method veto of its own, because it does not own that namespace. Nothing about the isolation depends on the method either way: the sandbox CSP, the response-header allowlist, redirect confinement and the Fetch Metadata policy apply to a write exactly as to a read.

The Manager also enforces Fetch Metadata on every plugin resource request: on `https://` and loopback (`localhost`, `127.0.0.1`, `[::1]`) origins, a request without `Sec-Fetch-Site` is rejected with 403, and so are same-origin subresource requests whose `Sec-Fetch-Dest` is not a document destination (for example `script`, `worker`, `style`, or `font`). That check, not the CSP, is what stops an admin document from loading plugin code; the admin document's CSP does not exclude plugin URLs by path.

When accessed over plain HTTP on a LAN (for example `http://192.168.x.x:18317` or an internal hostname), modern browsers omit `Sec-Fetch-*` headers outside trustworthy contexts. For missing-`Sec-Fetch-*` `GET`/`HEAD` requests on eligible plain-HTTP LAN origins, the Manager applies a strict fail-closed fallback: it requires no TLS-terminating or non-plain-HTTP forwarding indicators (`X-Forwarded-Proto`, `X-Forwarded-Scheme`, `X-Url-Scheme`, `Front-End-Https`, `X-Forwarded-Ssl`, mismatching `X-Forwarded-Host`, or RFC 7239 `Forwarded`; in Full Docker, Ingress still strips untrusted forwarding headers while preserving a downgrade-only fail-closed TLS indicator on the Manager leg whenever outer non-plain-HTTP forwarding headers are observed), and requires the full request origin (scheme, host, and port) to either match a configured non-trustworthy `http://` `CPAMP_PUBLIC_ORIGIN` or (when `CPAMP_PUBLIC_ORIGIN` is unset) be a non-loopback private/CGNAT/link-local/ULA IP address. It rejects any concrete non-`null` `Origin` header (including a same-origin `Origin`), foreign or malformed `Referer`, and disallowed subresource `Accept` headers while keeping the full opaque-origin sandbox CSP and header allowlist intact. If you access plugin pages over plain HTTP via a custom LAN hostname (such as `http://nas.local:18317`), set `CPAMP_PUBLIC_ORIGIN` explicitly to that exact `http://` origin; if you terminate TLS in front of CPAMP at an external reverse proxy, always set `CPAMP_PUBLIC_ORIGIN=https://...` explicitly so proxies that strip forwarding headers still fail closed.

On `https://` and loopback origins, older browsers without Fetch Metadata still support plugin management, but cannot open plugin pages. That degradation is expected; trustworthy contexts never relax the `Sec-Fetch-Site` requirement.

## Theme message protocol

The host cannot read or write the plugin document, so theme synchronization is a strictly optional message protocol. The Console posts to the iframe window after the frame loads, when the host theme changes, and after the page navigates again:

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

- Because the sandboxed document's origin is `null`, `targetOrigin` can only be `*`. The payload contains no credentials, only theme variables already visible in the admin UI.
- A plugin follows the theme only if it listens for `message` in its own document and applies the variables itself; otherwise it keeps its own styling.
- The Console only sends. It never listens for plugin messages and exposes no callback or API to the plugin.
- `variables` are CSS custom properties (`--app-*`, `--bg-*`, `--text-*`, `--border-*`, `--primary-*`, and others) that can be written directly to `document.documentElement.style`.

Minimal implementation:

```js
window.addEventListener('message', (event) => {
  const data = event.data;
  if (!data || data.type !== 'cpamp:plugin-theme' || data.version !== 1) return;
  const root = document.documentElement;
  root.setAttribute(data.hostAttribute, '');
  root.setAttribute('data-theme', data.themeAttribute);
  for (const [name, value] of Object.entries(data.variables)) {
    root.style.setProperty(name, value);
  }
});
```

## Plugin pages and reverse proxies

Plugin pages use `/v0/resource/plugins/*`, in the site's root namespace rather than below `/api/v2/cpamp`. A custom reverse proxy must route that path to CPAMP or the page may be blank.

Common causes:

- The plugin is disabled or declares no menu.
- Resource files are missing.
- Reverse-proxy paths are wrong.
- The plugin version is incompatible with CPA runtime.
- Required configuration is missing.
- The plugin page depends on same-origin access: only resources below `/v0/resource/plugins/<plugin id>/` are supported.

## CPA version upgrade regression checklist

CPAMP v2 supports CPA v8 only (the bundled managed runtime is pinned to official `v8.1.12` on current `v2`, and was `v8.0.55` on historical `v2.0.0-beta.1` / `beta.2`; releases below v8 and 9+ are rejected, and future major versions are not qualified by this release). When updating the pinned CPA v8 version, re-verify:

1. **Plugin v0 endpoints** — `/v0/management/plugins`, `/v0/management/plugins/<id>/enabled`, `/v0/management/plugins/<id>/config`, and `/v0/management/plugin-store` still exist with the same semantics. Plugin enable/disable and configuration exist only in `v0`; `/v8/management` does not replace them.
2. **Management path ownership** — `cpaBuiltinManagementPathHeads` must match CPA's current built-in routes. If the "not built-in means plugin" test drifts, plugin endpoints are classified wrongly in either direction.
3. **`pluginabi` version** — `pluginabi.SchemaVersion` (7 in v8.0.44) and the store plugins' compatibility. A mismatch installs successfully but never loads.
4. **Resource prefix** — `/v0/resource/plugins/<id>/` has not changed from `v8.0.13` through `v8.1.12`; re-verify that plugin pages open and that theme synchronization still works.

## Security boundaries

- Plugins are executable extensions. Review sources, permissions, and updates like server-side code.
- CPAMP displays metadata and proxies management operations; it does not guarantee third-party plugin security or compatibility.
- An unauthenticated request never receives the saved CPA management key; plugin management proxying happens only inside an authenticated admin session.
- Do not publish plugin directories, configuration, or credentials in logs and issues.
- After production upgrades, observe [Dashboard](./dashboard.md), [Monitoring](./monitoring.md), and [Logs](./logs.md).
