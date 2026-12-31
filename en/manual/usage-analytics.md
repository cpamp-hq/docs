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

Filters include model, API key (multi-select), provider, status, auth file, latency, and cache state. Once filters are applied, charts, rankings, sessions, and drilldowns across the active view all use the same request set.

## Main views (six-tab workbench)

In Full Web, `/usage-analytics` is organized into six focused tabs (the CPAMP Lightweight Panel does not host the Manager Server analytics backend and keeps the analytics view as an unavailable placeholder):

- **Insights**: headline KPI tiles with sparklines, multi-series trend charts (`stacked`, `line`, and `percent` modes with up to 5 pinned series), movers, an 8-metric `API Key × Model` cross-matrix, a Sankey traffic flow view, and a period-over-period cost attribution waterfall. Click an entity to open the **Entity Detail Drawer** for trends, efficiency details, and drilldowns.
- **Cost**: token volume vs. blended unit cost (`$/1M`) bubble scatter, coverage-matched entity unit-cost rankings, and cache-savings simulation. Only rows whose consumed token components are all covered by configured model prices count toward full priced cost and cache simulation; when a base input price or any consumed component price is missing, the UI states why simulation is unavailable instead of fabricating `$0` cost or negative savings. Credential rows and the Entity Detail Drawer link directly to [quota cycle history](./accounts.md#quota-cycle-history-and-per-1-yield).
- **Performance**: exact full-scan min/max extremes alongside bounded percentiles (P50/P95/P99), up to 5 entity comparison curves, a Performance × Cost scatter view, low-height bottom failure overlays, and a top-toolbar throughput basis toggle (`Include TTFT` / `Exclude TTFT`, defaulting to `Include TTFT`).
- **Stability**: grouped failure lanes, model substitution pairs, and filtered drilldowns back to [Request Monitoring](./monitoring.md).
- **Sessions**: Agent session trees, adaptive timelines, breakdowns, and request lists with window vs. full-retention scope switching (see "Inspect Agent sessions" below).
- **Rhythm**: two-column master view with a sticky detail inspector, supporting `Weekday × Hour`, `Date × Hour`, and `Calendar` grid modes, a coaxial volume + health band chart, and 10 selectable metrics including `Active sessions`.

Each tab supports lazy CSV export for the active scope with formula escaping and display-boundary filtering.

## Inspect Agent sessions

In Full Web, open **Usage Analytics → Sessions**. Use the time range and filters shared with the other analytics views, then sort by recent activity, estimated cost, or request count. The summary shows the share of retained requests that could be attributed, active root sessions, and the cost split between roots and children. Expand the attribution note for exceptions. The child-session count describes observed relationships, not how many agents ran concurrently.

The Models column lists models used by the root and its child sessions. Each session is titled with its recognized client name and a stable short code derived from the opaque reconcile key (consistent across sort changes without exposing raw `session_id`); historical rows with an empty stored client category are classified read-only during session queries without modifying stored data, and mixed or unrecognized clients use a neutral icon rather than a model brand. Requests, success rate, cost, and cache hit rate appear in separate columns: Requests shows tree request and token totals within the selected filters, Success rate shows the rate and failure count when failures occur, and when a session has child sessions and every request is priced, Cost shows root and child totals with a proportional split bar when positive; partial pricing coverage is explicitly labeled.

Open a row to inspect its **Tree**, **Timeline**, **Breakdown**, and **Requests** in one drawer. Sessions with children open on the tree; standalone sessions open on requests. **Own usage** counts requests made by the node itself. **Usage including descendants** counts its entire branch, so do not add a parent's total to a child's total. Ancestors outside the selected range establish relationships only and do not add usage.

- **Timeline**: adapts its interval to the session's observed span within the filters and shows requests, failures, tokens, cache hit rate, and cost per interval.
- **Breakdown**: shows model and credential shares by cost or requests. If pricing is incomplete, cost shares use only fully priced amounts. Concrete credential labels and provider names appear when available.
- **Requests**: lists matching requests newest first, shows dates for sessions that cross midnight, and labels the originating node for trees. Cache hit rate appears when available. Close the drawer to return to the same list.
- **Window vs. full-retention scope**: the detail drawer switches in place between **Current window** and **Full retention** without blanking out the current view before the new snapshot settles. If underlying retained events are deleted or model prices change while inspecting, the backend signals snapshot expiry (HTTP 409) so the list can be refreshed consistently.

Requests with insufficient attribution, missing parents, or conflicting relationships are not assigned to another session by guesswork. Historical request details removed from the database are not included. Unpriced requests still contribute request and token counts, and partial pricing coverage is indicated. If the range is too broad or exceeds the single-query span limit (366 days), shorten it or add a filter and retry. CSV exports summarize the current list page without raw session or request identifiers.

### Derived index readiness on large databases and subscribe mode

Session trees and Rhythm active-session queries rely on derived indexes such as `idx_usage_events_session_ancestry`. When `usage_events` exceeds 20,000 rows and the required derived index is not ready yet, the endpoint returns HTTP 503 ("index preparing") instead of falling back to an unbounded full scan:

- When total database + WAL size is below `256 MiB` and the collector is running in a polling mode (`http` / `resp`) with sufficient retention headroom, Manager Server advances online index creation automatically in the background; refresh Sessions once it completes.
- When database + WAL size reaches `256 MiB` or more, or the collector is running in push-based `subscribe` mode (including Managed / Embedded mode), background auto-indexing does not run automatically: trigger online maintenance manually from **System Info / database maintenance notice** (`subscribe` mode requires acknowledging a brief collection gap), or stop the service and run offline `cleanup-derived` (see [Update and offline maintenance](../operations/update.md#offline-derived-indexes-and-data-maintenance-cleanup-derived)).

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
- When a rollup checkpoint is pending, a timezone has midnight or sub-hour DST transitions within the window (while raw events remain), or a rollup read fails, the query falls back to raw events and buckets with actual local offsets; if raw events in that span were already archived and deleted, historical hourly rollups remain on UTC-hour approximation.
- Historical cost may be recalculated with current model prices. Multi-filter credential lineage expansion is bounded on the server and returns a query-limit response when exceeded.
- **Adopting an API key after archive deletion**: Unattributed requests from before adoption are not assigned to the new key. Manager verifies the canonical projections, deletion references, and event ledger retained in the database, preserves original attribution, and automatically reprocesses requests whose raw events remain (deleted raw events are not re-added to key totals from archive files). Key statistics may be unavailable during recovery, and a window spanning adoption may still have partial coverage afterward. If historical evidence is missing or conflicts with current bindings, Manager pauses advancing canonical attribution and retries periodically without stopping raw usage collection; keep the database and private local archive segments intact and do not clear deletion markers manually. Public usage JSONL exports lack the raw `Auth.ID` evidence needed to reconstruct credential attribution, and automatic recovery relies on database-retained evidence rather than re-importing archive files.
- When pricing rollup coverage is incomplete while core hourly aggregates remain readable, non-price metrics (requests, tokens, latency, failures) remain available while affected costs are marked unavailable with affected-range and model diagnostics rather than failing with HTTP 500; responses with permanent incomplete-day marks also surface a dedicated lower-bound warning. Adding or syncing model prices with zero historical usage advances rollup revisions in place without triggering a full rebuild.

## Large databases and external consumers

When `usage.sqlite` grows to multiple gigabytes—especially on small-RAM hosts—follow these operational boundaries:

- **Avoid unbounded full-history scans by external consumers**: Third-party dashboards or scripts should not repeatedly scan raw `usage_events` or materialize unbounded multi-month JSON snapshots in memory. Prefer bounded time-range aggregate queries (under the v2 control prefix: `<control-prefix>/api/v2/cpamp/v0/management/monitoring/analytics`, `.../analytics/{cube,telemetry,clients,sessions,session-detail,rhythm}`, `.../quota-history`, and `.../monitoring/summary`) or incremental time-window fetches.
- **Observe database size and coverage via the maintenance API**: Unauthenticated status surfaces intentionally omit internal database volume details. For alerting on SQLite size, raw event counts, archive cleanup progress, and derived-rollup readiness, query the admin-authenticated Usage Maintenance status endpoint (`GET .../v0/management/usage/maintenance`) for `storage`, `raw_event_count`, `raw_archived_event_count`, `raw_deleted_event_count`, `hourly_aggregate`, and `readiness`.
- **Small-host memory guardrails**: Archive and clean older raw events periodically and reclaim space offline with `compact-usage`, pace external refresh intervals, and configure container memory limits for CPA and external consumers so concurrent spikes do not exhaust host swap.

## Accuracy boundary

- Provider bills are the source of truth.
- CPAMP estimates cost from request events and model prices.
- If model names are rewritten by clients, providers, or route aliases, maintain the corresponding name in Model Prices.
- Missing token fields can make cost incomplete.
- Requests lost while Manager Server was stopped or queue data expired cannot be reconstructed.
- Performance depends on data volume, filter complexity, disk, and SQLite state. See the [Performance Report](../operations/performance-optimization-2026-07-10.md) for diagnostic details.
