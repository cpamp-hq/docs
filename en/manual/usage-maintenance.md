---
title: Usage maintenance (archive cleanup, JSONL transfer, and compaction)
description: Manage raw usage archive cleanup runs, JSONL export/import transfer, aggregate diagnostics, and offline cpamp compact-usage compaction commands at /usage-maintenance.
---

# Usage maintenance

`/usage-maintenance` is the Full Web usage-storage governance and maintenance workspace for long-running or high-volume instances. It covers raw event archive cleanup, JSONL data transfer, and storage diagnostics, and can also be reached from the archive summary card in [System Config (`/system`)](./system.md).

## Three workspace tabs

| Tab                    | Main purpose                                                                                     |
| ---------------------- | ------------------------------------------------------------------------------------------------ |
| **Archive & Cleanup**  | Preview online raw event range and retention cutoff, start archive-verify-delete runs, and inspect history |
| **Data Transfer**      | Export usage events as JSONL or import JSONL usage files via chunked upload sessions             |
| **Diagnostics**        | Inspect migration/hourly rollup coverage, delete readiness, maintenance locks, and `cpamp compact-usage` commands |

## Archive and cleanup runs

As raw request history grows over time, you can archive and prune raw events older than the retention window while preserving hourly and summary aggregates:

1. Review the current online raw event range and retention cutoff (`retentionDays` is configured in [System Config](./system.md)).
2. Create an archive cleanup run: the server runs **archive export -> integrity verification -> delete archived raw rows** in stages so raw records are never deleted before verification succeeds.
3. Filter runs by status or source (manual / auto), open the run drawer to inspect files and progress, and resume, verify, delete archived raw rows, or cancel where permitted.

::: warning Effect of archive cleanup on model price tier structure
Once raw usage events have been archived and deleted, affected model price records enter `structure_locked_by_usage_archive`: rate edits remain allowed, while structural tier additions, removals, or threshold changes are locked. See [Model Prices](./model-prices.md).
:::

## JSONL export and import

- **Export**: download usage events as JSONL for migration, auditing, or offline analysis.
- **Import**: upload JSONL usage data through chunked import sessions with live progress, inserted/skipped counts, and error reporting.

Before large imports or cross-instance transfers, take a full SQLite backup per [Backup and Restore](../operations/backup.md).

## Diagnostics and offline compaction (`cpamp compact-usage`)

The **Diagnostics** tab displays live storage-governance indicators:

- Migration coverage and hourly aggregate coverage.
- Archive delete readiness and the active online raw event range.
- Any active maintenance task and database maintenance lock status.

Deleting raw rows in SQLite does not immediately shrink the file on disk. This tab provides copyable offline compaction commands for Docker Compose, Docker Run, and Native binaries—stop the service first, run `cpamp compact-usage` to reclaim disk space safely, and verify startup afterward.
