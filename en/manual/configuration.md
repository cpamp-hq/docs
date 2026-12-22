# Gateway & Configuration

In Full Web mode, `/config` is the **Gateway** workspace dedicated to CPA's `config.yaml`, routing and retry policy, payload rules, and the global plugin runtime switch. CPA connection binding, the request monitoring toggle, collector settings, data retention, and account processing policy live in [System Config (`/system`)](./system.md). Use [AI Providers](./ai-providers.md) to add model services, and [OAuth Login](./oauth.md) or [Accounts](./accounts.md) to add accounts.

Open the [Gateway Configuration Demo](https://cpamp-demo.seakee.dev/gateway) to inspect fictional CPA gateway settings, routing strategy, and plugin runtime controls without changing real configuration.

| What you want to do                                              | Entry to use                                                             |
| ---------------------------------------------------------------- | ------------------------------------------------------------------------ |
| Change common CPA gateway settings (7 visual tabs)               | Full Web `/config` → Visual configuration                                |
| View or edit scoped non-secret `config.yaml` source              | Full Web `/config` → Source                                              |
| Check configuration ownership and the global `plugins.enabled` switch | Full Web `/config` → Configuration ownership / Plugin runtime switch     |
| Bind CPA, enable Monitoring, or adjust collector and retention settings | Full Web [System Config (`/system`)](./system.md); Panel Lite `/config` → Manager Server tab |

## Full Web Gateway (`/config`)

In Full Web mode, `/config` organizes CPA gateway settings into three core views:

- **Visual configuration (7 tabs)**: grouped into **Common**, **Routing**, **Network**, **Clients**, **Upstream**, **Payload Config**, and **Media**, with per-group validation and scoped patching to avoid YAML syntax errors.
- **Source editing**: scoped non-secret `config.yaml` source editing with diff review and protected-path guards (read-only in Private mode) for reviewing or updating multiple sections together.
- **Configuration ownership and plugin runtime switch**: shows which Console workspace owns each configuration domain (API Keys, AI Providers, Accounts, Plugins, System Config) so those fields are not duplicated here, and exposes the global `plugins.enabled` runtime switch on default managed installations.

Before saving source edits, check indentation, arrays, and quoted strings. If a saved change does not take effect immediately, check whether CPA supports hot reload or inspect gateway state on [Runtime Status (`/system/runtime`)](./runtime-status.md).

## Lightweight Panel (Panel Lite) `/config`

In Panel Lite (served by CPA at `:8317/management.html`), `/config` provides the classic visual and source CPA config editor, plus a **Manager Server** tab only when connected to a Manager Server (in Full Web mode those controls live in [System Config (`/system`)](./system.md)). The Live Demo only shows fictional data and cannot configure a real CPA instance or validate its runtime state.

On the Manager Server side (Full Web `/system` or Panel Lite's Manager Server tab), most users only need to confirm three fields:

- **CPA URL**: the address Manager Server uses to reach CPA. In Docker this is often a service name on the Docker network, not the browser URL.
- **CPA Management Key**: used by CPAMP to call CPA management APIs. It is not a client model API key.
- **Request monitoring**: enables CPA usage publishing and starts the CPAMP collector.

After saving, return to Dashboard to confirm that CPA is connected, then send a real request and check Monitoring.

::: details Advanced collection settings

- **Collector mode**: auto, RESP, or HTTP. RESP must connect directly to the CPA API port and cannot go through a normal HTTP reverse proxy.
- **Managed (Embedded) mode**: locked to push-based RESP `subscribe` collection (pending backlog is replayed over an independent connection after subscribe). Polling-only fields such as `pollIntervalMs`, `popSide`, and `tlsSkipVerify` are hidden/locked in the UI and the API refuses switching away from `subscribe`; collection latency is not governed by those fields.
- **External mode**: `auto` (default) prefers `subscribe`, falls back to HTTP polling on structural incompatibility such as HTTP-only reverse proxies or after transient errors, and probes back to `subscribe` with exponential backoff (`1m -> 30m`); an explicit `http` choice stays on HTTP polling.
- **Poll interval, batch size, and query limit**: control collection latency and read volume. Do not set the poll interval longer than CPA queue retention.
- **Configuration source**: environment, SQLite, or unsaved. Environment values win over panel saves.

Keep automatic mode and default values unless your network has a known restriction or Monitoring remains empty. For transport details and environment variables, see [Configuration and data directory](../operations/configuration.md#collection-configuration).

:::

## Saving semantics on the gateway page

The gateway page edits CPA's own `config.yaml` and always saves one group at a time:

- One save is one group: only the leaves you changed are sent in a single PATCH, and untouched leaves are not rewritten.
- "Use default" does not write a default number; it removes the key and lets CPA decide its own default.
- The payload rule lists (fill when missing, force override, remove parameters) are written a whole list at a time, and a duplicated path inside one model is rejected by the editor.
- The page re-reads the configuration before saving. If the same group changed while you were editing, it reports a conflict, keeps your draft, and lets you compare before saving again.
- A lost connection or a 5xx is an unknown result. An unknown result is resolved by reading the original operation back; the write is never resent automatically.
- Saved and effective are reported separately. CPA reloads asynchronously, so effectiveness needs a read-back confirmation.

The proxy URL accepts standard `http`, `https`, `socks5`, and `socks5h` URLs, including inline credentials (such as `http://user:pass@host:port`), while redacting embedded credentials in read-only summaries and logs. Every other bound stays CPA's business; the page checks types and its own product rules only.

The read-only ownership area lists configuration owned by the API key, provider, account, log and system workspaces. Do not re-edit those fields here. Manage Client API Keys, gateway activation verification, recovery, and verified protocol endpoints in the **API Keys** workspace (see [Client Configuration](../gateway/clients.md)); committed Control and Managed Inference access prefixes persist across ordinary updates and have no generic editor here or environment-variable override.

In a default managed installation, the global plugin runtime switch (`plugins.enabled`) is also managed on the gateway configuration page using the same baseline-checked save, read-back confirmation, and separate persisted-vs-running readout; the switch governs CPA host-privileged plugin binaries, and enabled plugin pages share the Console origin (Full Web defaults to `rememberPassword = false`, keeping the Admin Key in memory rather than `localStorage['cli-proxy-auth']` unless the user opts in, and never exposing a raw CPA Management Key), so enable only trusted plugins. See [Plugins](./plugins.md) for installing and managing individual plugins.

## Weighted round-robin routing

To distribute requests proportionally across credentials in the same priority tier, select Weighted Round Robin in Visual Configuration. The equivalent source configuration is:

```yaml
routing:
  strategy: weighted-round-robin
```

CPA first selects the highest currently available `priority` tier, then applies weighted round robin to credentials in that tier. An omitted `weight` defaults to `1`. Weights must be integers with a maximum of `1,000,000`; non-positive values exclude the credential while this strategy is active. Clearing a weight in CPAMP removes the explicit `weight` field and restores the default of `1`.

The strategy and weight fields require a CPA build that supports weighted routing. Older CPA versions may ignore or reject them. After upgrading CPA, set credential weights in [AI Providers](./ai-providers.md) or [Accounts](./accounts.md). Use multiple independent requests when checking the distribution; session affinity can keep one session bound to an existing credential.

## Verify after saving

1. Return to Dashboard and check connection and collector state.
2. Open [AI Providers](./ai-providers.md) and confirm provider entries are still present.
3. Send a low-cost request.
4. Open [Monitoring](./monitoring.md) and confirm the event appears.
5. If the change affects usage data, refresh [Usage Analytics](./usage-analytics.md).

## Common mistakes

- CPAMP Admin Key, CPA Management Key, client API keys, and provider API keys are different secrets.
- Stopping the CPAMP collector does not clear CPA's usage queue.
- Model prices only affect CPAMP cost estimation. They do not change provider billing.
- Environment-sourced settings must be changed in the deployment environment and then restarted. A panel save will not override them.
