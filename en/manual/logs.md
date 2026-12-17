# Logs

Logs helps diagnose runtime issues. Use it when monitoring summaries are not enough, OAuth callbacks fail, plugin pages are blank, or configuration reload does not behave as expected.

Use [System](./system.md) for version, runtime mode, and model-list checks.

Open the [Logs Demo](https://cpamp-demo.seakee.dev/v2/logs) to browse fictional runtime log streams, error request logs, and log settings.

## When to use logs

- Provider requests fail and Monitoring does not explain enough.
- OAuth login or callback fails.
- Plugin loading, plugin configuration, or plugin page resources fail.
- Configuration saves but does not take effect.
- Reverse proxy paths hit the wrong upstream.
- CPA or Manager Server connection is unhealthy.

## Page actions

- Refresh, pause, or clear the log stream, search by keyword, and expand structured filters when needed.
- Hide management-panel logs so model requests and runtime errors are easier to see.
- Toggle the raw log view for multi-line copying.
- Switch to Error Request Logs to search and paginate error log files, then click a filename or **View** to inspect the file inline in a preview modal (with word-wrap toggle, copy, and direct download; inline preview decodes up to 512 KB while downloading retrieves the full file).
- Use the Log Settings tab to configure gateway log file persistence, request logging, and size limits.

If request logging is enabled, CPA's separate error-request log list may be empty. That does not mean no request failed. Use [Monitoring](./monitoring.md) for sanitized failure summaries.

## Investigation flow

1. Get the approximate time from Monitoring or the page error.
2. Refresh logs and locate the same time window.
3. Copy sanitized error lines, status codes, and upstream summaries.
4. If logs point to auth or quota, continue with [Accounts](./accounts.md).
5. If logs point to plugins, continue with [Plugin Management](./plugins.md) and check status, resource paths, and CPA `v8.1.29` plugin management routes; plugin pages share the Console origin, so see [Same-Origin Plugin UI & Trust Boundary](./plugins.md#same-origin-plugin-ui-trust-boundary) for the trust boundary.

## Do not share

Logs may include paths, headers, or upstream summaries. Before sharing, remove:

- CPA Management Key
- CPAMP Admin Key
- Provider API Key
- OAuth Token
- Full auth file content
- Unsanitized Authorization headers
