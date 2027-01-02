---
title: CPA request monitoring and failure diagnosis
description: Persist and filter CPA requests by account, caller API key, provider, model, trace, latency, cache, and status while inspecting sanitized failure evidence.
---

# CPA request monitoring and failure diagnosis

Monitoring is the main entry point for request failures. Dashboard tells you something is wrong. Monitoring tells you which request type, account, model, or caller is involved.

Account handling is documented separately in [Account Action Queue](./account-actions.md). This page focuses on request events.

Open the [Monitoring Demo](https://cpamp-demo.seakee.dev/v2/monitoring) to browse fictional account overview, API key summary, and realtime request data.

## Availability

Monitoring is available only in the Manager Server-hosted panel or console and requires CPA usage publishing. The CPAMP Lightweight Panel does not connect to Manager Server or read its SQLite data; open the Full Mode entry when monitoring is required: the control prefix committed at setup or upgrade for v2 Beta (existing `/console` deployments keep `/console`), or `http://<cpamp-host>:18317/management.html` for 1.x Stable.

If the page says request monitoring is disabled, enable it in [Configuration](./configuration.md) under Manager Server configuration.

## Views

- Account Overview: start here to see whether failures concentrate on one account.
- API Key Summary: see whether one caller key causes unusual traffic or cost.
- Realtime Requests: inspect one request's model, status code, latency, tokens, and failure summary.
- Summary cards: total requests, failures, success rate, latency, and tokens.
- Filters: narrow by time, provider, model, project, account, API key, status, failure type, latency, and cache state.

Failure summaries are sanitized. Raw failure bodies stay in local SQLite and are not exposed through normal APIs or JSONL exports.

## Common investigation flow

1. Select the time range first: visible options are `Today`, `Yesterday`, `This Week`, `This Month`, and `Custom` (shared with [Usage Analytics](./usage-analytics.md)). Inside the `Custom` modal, you can pick a quick range (`Last 24 hours`, `Last 7 days`, `Last 30 days`, or `Last 6 months`) or enter custom start and end times. Use a short range for active incidents and a larger range for trend review.
2. Check summary cards to see whether failures concentrate on a status code or model.
3. Open Account Overview to see whether only a few accounts are unhealthy.
4. Open API Key Summary to find abnormal callers.
5. Open a realtime request row and inspect model, provider, account, latency, tokens, and failure summary.
6. If the failure points to auth or quota, continue with [Accounts](./accounts.md) or [Codex Inspection](./codex-inspection.md).

## Filters

- **Status**: split successful, failed, and unusual status codes.
- **HTTP failure status**: quickly exclude `429` or exclude/focus on one or more real HTTP failure status codes (`100`–`599`).
- **Provider and model**: find upstream or model-alias mistakes.
- **Account and auth file**: inspect one account over time with `auth_index`.
- **API Key**: find the caller behind traffic or cost spikes.
- **Project, request type, and Trace ID**: reconstruct one business request.
- **Latency and cache state**: inspect slow requests, cache misses, or streaming behavior.

Filters should lead to the next action. Cost issues go to [Usage Analytics](./usage-analytics.md). Auth issues go to [Account Action Queue](./account-actions.md).

Caller API keys remain masked. Copy appears only when the key still exists in the current configuration and can be read safely; historical or deleted keys are not restored.

## Filtering by HTTP failure status code

When expected upstream rate-limit failures (such as HTTP `429`) drown out failure metrics, filter by real HTTP failure status codes directly in the Monitoring filter bar:

- **Quick toggle and custom codes**: click `Exclude 429` for a one-click toggle, or enter one or more comma-separated integer status codes from `100` to `599` (up to 64 codes, deduplicated and sorted). Switch between `Exclude` and `Only` to omit matching failures or focus exclusively on them. Invalid input shows an inline error and keeps the previous valid filter without silently widening the query.
- **Real HTTP status matching only**: matching uses only the persisted HTTP `fail_status_code` on failed events and never guesses from business error codes, header error codes, or error text. `Exclude` keeps successful requests and failures without an HTTP status code; `Only` keeps only failed events matching the selected status codes.
- **Consistent metrics and rows**: the same filter scope drives Monitoring KPI cards (calls, success count, failure count, success rate, latency, tokens, and cost), Account Overview, API Key Summary, Realtime Requests, and pagination. Clear the active filter chip or click `Clear` at any time to restore the unfiltered view.
- **View-only scope**: this filter only affects the active Request Monitoring view. It does not modify raw events, Dashboard, Usage Analytics, alerts, routing or retries, 429 cooldowns, credential health, or quota accounting.
- **URL parameters and persistence**: filters accept `failure_status_codes` and `failure_status_code_mode` (`exclude` / `include`) URL parameters and stay visible in the filter bar across reloads. Malformed URL parameters display an error and suspend the query until corrected or cleared.

## Empty monitoring

If Monitoring has no data, check this order:

1. Client requests actually go through CPA.
2. CPA usage publishing is enabled.
3. The CPAMP collector is running.
4. CPA usage queue retention is long enough.
5. More than one Manager Server is not consuming the same CPA queue.
6. RESP mode connects directly to CPA `:8317`, not through an HTTP reverse proxy.

See [Request Monitoring Troubleshooting](../troubleshooting/request-monitoring.md).

## Data boundaries

- Monitoring only shows events CPAMP collected. Expired queue data cannot be recovered.
- Multiple Manager Servers consuming one CPA queue can cause missing data.
- Cost is estimated from model prices, not provider billing.
- Sanitized summaries are useful for troubleshooting, but do not share tokens, management keys, or auth files.
- Archived time ranges whose raw events have been pruned do not retain HTTP status code dimensions. When HTTP failure status filtering is active, coverage is limited to retained raw events and the page displays an explicit coverage notice rather than estimating archived splits.
- If the panel connects to an older Manager Server version that does not support server-side HTTP status filtering, the page displays a compatibility warning: summary KPIs, Account Overview, and API Key Summary remain unfiltered while only loaded Realtime rows are filtered locally. Upgrade Manager Server for consistent statistics.
