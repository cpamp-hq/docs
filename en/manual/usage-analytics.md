---
title: CPA usage and cost analytics
description: Analyze requests, tokens, cache, cost, latency, and failures by model, account, API key, provider, project, and time range.
---

# CPA usage and cost analytics

Usage Analytics answers "where did the money go?" and "which requests caused the abnormal pattern?" It uses request-monitoring events and [Model Prices](./model-prices.md). It does not change provider billing.

Open the [Usage Analytics Demo](https://cpamp-demo.seakee.dev/v2/usage-analytics) to browse fictional Overview, trends, models, API keys, credentials, and heatmap data.

## Pick the range first

Start with time range and granularity:

- Visible time options are `Today`, `Yesterday`, `This Week`, `This Month`, and `Custom` (defaulting to `Today`, shared with [Request Monitoring](./monitoring.md)). `Today` or `Last 24 hours` inside `Custom` works best for recent incidents.
- `This Week`, `This Month`, or the `Custom` quick ranges (`Last 7 days`, `Last 30 days`, `Last 6 months`) are better for trend and cost-structure review.
- The `Custom` modal supports both those quick ranges and manual start/end timestamps for billing periods or incident windows.
- Finer granularity helps find spikes. Coarser granularity helps read trends.

Filters include model, API key, provider, status, auth file, latency, and cache state. Once filters are applied, trend charts, rankings, and preview rows all use the same request set.

## Main views

- **Overview**: request count, tokens, cost, failure rate, and latency.
- **Model ranking**: the most expensive, most active, or least healthy models.
- **API Key ranking**: callers responsible for cost or failures.
- **Credential ranking**: account-level usage, useful with quota and inspection.
- **Trend charts**: request volume, cost, tokens, and failure rate over time.
- **Anomaly points**: sudden changes in cost, tokens, or failures.
- **Heatmap**: peak and quiet hours for scheduling decisions.
- **Request preview**: jump back to Monitoring for individual requests.

## Cost spike workflow

1. Check whether only cost increased, or whether request count and failure rate also increased.
2. Open model ranking to find expensive model concentration.
3. Open API Key ranking to find unusual callers.
4. Open credential ranking to find account or project concentration.
5. Jump to request details and confirm model names, tokens, and caller.

If the model name is an alias or internal name, add the matching entry in [Model Prices](./model-prices.md), or cost will be underestimated or empty.

## Long histories and query behavior

- Each tab requests only the data it needs; stable filter selectors load separately from main analytics.
- Strictly unfiltered long-range statistics can use incremental hourly rollups, while search, provider, account, latency, cache, and other complex filters continue to read raw events.
- Credential timelines load only after a credential is selected.
- When a rollup checkpoint is pending, a timezone cannot be represented losslessly, or a rollup read fails, the query falls back to raw events to preserve correctness.
- Historical cost may be recalculated with current model prices.
- **Adopting an API key after archive deletion**: Unattributed requests from before adoption are not assigned to the new key. Manager verifies the canonical projections, deletion references, and event ledger retained in the database, preserves original attribution, and automatically reprocesses requests whose raw events remain (deleted raw events are not re-added to key totals from archive files). Key statistics may be unavailable during recovery, and a window spanning adoption may still have partial coverage afterward. If historical evidence is missing or conflicts with current bindings, Manager pauses advancing canonical attribution and retries periodically without stopping raw usage collection; keep the database and private local archive segments intact and do not clear deletion markers manually. Public usage JSONL exports lack the raw `Auth.ID` evidence needed to reconstruct credential attribution, and automatic recovery relies on database-retained evidence rather than re-importing archive files.
- When pricing rollup coverage is incomplete while core hourly aggregates remain readable, non-price metrics (requests, tokens, latency, failures) remain available while affected costs are marked unavailable with affected-range and model diagnostics rather than failing with HTTP 500; responses with permanent incomplete-day marks also surface a dedicated lower-bound warning. Adding or syncing model prices with zero historical usage advances rollup revisions in place without triggering a full rebuild.

## Large databases and external consumers

When `usage.sqlite` grows to multiple gigabytes—especially on small-RAM hosts—follow these operational boundaries:

- **Avoid unbounded full-history scans by external consumers**: Third-party dashboards or scripts should not repeatedly scan raw `usage_events` or materialize unbounded multi-month JSON snapshots in memory. Prefer bounded time-range aggregate queries (under the v2 control prefix: `<control-prefix>/api/v2/cpamp/v0/management/monitoring/analytics` and `.../monitoring/summary`) or incremental time-window fetches.
- **Observe database size and coverage via the maintenance API**: Unauthenticated status surfaces intentionally omit internal database volume details. For alerting on SQLite size, raw event counts, archive cleanup progress, and derived-rollup readiness, query the admin-authenticated Usage Maintenance status endpoint (`GET .../v0/management/usage/maintenance`) for `storage`, `raw_event_count`, `raw_archived_event_count`, `raw_deleted_event_count`, `hourly_aggregate`, and `readiness`.
- **Small-host memory guardrails**: Archive and clean older raw events periodically and reclaim space offline with `compact-usage`, pace external refresh intervals, and configure container memory limits for CPA and external consumers so concurrent spikes do not exhaust host swap.

## Accuracy boundary

- Provider bills are the source of truth.
- CPAMP estimates cost from request events and model prices.
- If model names are rewritten by clients, providers, or route aliases, maintain the corresponding name in Model Prices.
- Missing token fields can make cost incomplete.
- Requests lost while Manager Server was stopped or queue data expired cannot be reconstructed.
- Performance depends on data volume, filter complexity, disk, and SQLite state. See the [Performance Report](../operations/performance-optimization-2026-07-10.md) for diagnostic details.
