# Monitoring has no data

First confirm that you opened CPAMP Full Mode:

```text
v2:           https://<cpamp-host>/<control-prefix>   (committed at setup/upgrade; existing /console kept)
1.x Legacy:   http://<cpamp-host>:18317/management.html
```

The v2 entry is the control prefix committed at setup or upgrade (new installations no longer default to a fixed `/console`; existing `/console` deployments keep `/console`; the frontend API lives under the same prefix). v2 does not serve `/management.html`; it returns 404 and is not the v2 entry.

The Lightweight Panel on CPA `:8317/management.html` does not store request history, so Monitoring is unavailable there by design.

## Check in this order

1. **Send a real request**: confirm that Codex, Claude Code, or another client actually requested a model through CPA.
2. **Check the CPA connection**: Dashboard should show CPA as connected with no authentication error.
3. **Enable Monitoring**: in [System Config (`/system`)](../manual/system.md), confirm that request monitoring is enabled (or in the Manager Server tab under Configuration in Panel Lite).
4. **Wait for a new request**: Monitoring only shows events collected after it is enabled; expired events cannot be recovered.
5. **Use one Full Mode instance**: do not let multiple Manager Servers read the same CPA request queue.

## Troubleshoot by symptom

| Symptom                                 | Check first                                                    |
| --------------------------------------- | -------------------------------------------------------------- |
| Dashboard says CPA is disconnected      | CPA URL, CPA Management Key, network, and remote management    |
| CPA is connected but no requests appear | Client base URL, CPA usage publishing, Monitoring switch       |
| Data appears intermittently             | Manager Server restarts, queue retention, duplicate collectors |
| Data stopped after adding a proxy       | Let Manager Server connect directly to CPA `:8317` first       |
| No new data immediately after upgrade   | Send a new request and check the current connection            |

## Most common fix

1. Match the client base URL to the deployment: v2 Managed uses `<origin><inference-prefix>` from Access Info—do not bypass Ingress or expose internal `8317`. Use the actual CPA URL for 1.x Legacy and v2 External.
2. Enable `usage-statistics-enabled` in CPA configuration.
3. Enable Monitoring in [System Config (`/system`)](../manual/system.md) and keep automatic collection mode (Embedded mode locks `subscribe`).
4. Let Manager Server reach the CPA API port directly.
5. After restarting, send a new request and refresh Monitoring.

If data is still missing, save CPA logs, Manager Server logs, and version/diagnostic details from [Runtime Status (`/system/runtime`)](../manual/runtime-status.md) for the same time window. Do not share real API keys, Management Keys, or auth files.

::: details Advanced diagnostics: status fields and collection protocols

For v2, check the usage collector stream, gateway state, and database status on [Runtime Status (`/system/runtime`)](../manual/runtime-status.md); API diagnostics use `<control-prefix>/api/v2/cpamp/status`, not root `/status`. For 1.x Legacy, open the authenticated Manager Server `/status` endpoint. Check:

| Field                      | Meaning                                            |
| -------------------------- | -------------------------------------------------- |
| `events`                   | Total request events stored in SQLite              |
| `collector.lastConsumedAt` | Last time an event was read from CPA               |
| `collector.lastInsertedAt` | Last time an event was saved to local history      |
| `collector.lastError`      | Most recent network, authentication, or data error |
| `collector.totalInserted`  | Cumulative request events inserted by the collector |

If `collector.lastConsumedAt` is empty, check CPA usage publishing, address, and collection networking. If events are consumed but not inserted, check `collector.lastError` and data directory permissions.

Automatic collection selects an available path. RESP mode must connect directly to the CPA API port; a normal HTTP reverse proxy cannot proxy RESP. The HTTP queue can use an HTTP proxy.

CPA queue retention is intentionally short. Events cannot be recovered after Manager Server stays offline longer than retention. The poll interval must not exceed queue retention.

:::
