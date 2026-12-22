---
title: Runtime status and database diagnostics
description: Inspect CPAMP Manager state, managed or external CPA gateway health, gateway start/stop/restart controls, collector stream metrics, SQLite Database Status, Available Models, and Quick Links at /system/runtime.
---

# Runtime status

`/system/runtime` is the Full Web runtime diagnostics and process-control workspace. It brings together Manager state, CPA gateway health, the usage collector stream, SQLite database status, and currently exposed models in one place.

For editable settings (CPA binding, request monitoring toggle, collector settings, retention, and account processing policy), see [System Config](./system.md). For online self-updates and platform boundaries, see [Upgrade CPAMP](../operations/update.md).

## Main sections

- **CPAMP Manager status**: shows the active connection mode (Embedded or External), background data migration status, SQLite database size, and **Quick Links** to [System Config](./system.md), [Monitoring](./monitoring.md), and [Logs](./logs.md).
- **CPA gateway status and controls**:
  - **Embedded / Managed mode**: shows managed CPA readiness, version, engine source (bundled or acquired), and artifact digest, provides **Start gateway**, **Stop gateway**, and **Restart gateway** actions, and displays auto-recovery or `manual_intervention` state.
  - **External mode**: shows external CPA version, version compatibility, and write readiness, with quick links to [Configuration](./configuration.md) and [Logs](./logs.md).
- **Usage Collector Stream**: shows stored event count, last consumed and last inserted timestamps, inserted/skipped/dead-letter counters, last error hint, and the `source -> transport -> SQLite` pipeline state.
- **Database Status**: shows SQLite file size, WAL size and limit, checkpoint mode/progress/busy status, and notices for deferred maintenance indexes or pending offline jobs.
- **Available Models**: collapsible model catalog grouped by provider for the active runtime, with search/filtering, click-to-copy model IDs, and upstream sync/refresh.
- **Runtime details and Quick Links**: collapsible diagnostic JSON snapshot (with one-click copy) and shortcuts to related pages so troubleshooting context can be gathered cleanly.

## Gateway controls and auto-recovery

In Embedded / Managed deployments, Runtime Supervisor manages the CPA process lifecycle and automatic recovery:

- **Backoff restarts**: unexpected CPA exits are restarted automatically with exponential backoff (`1s -> 3s -> 10s`, up to 3 attempts) without manual intervention.
- **Healthy-window budget reset**: once the recovered CPA stays healthy continuously for **5 minutes**, the recovery budget resets back to 3 attempts so occasional exits do not accumulate into permanent `manual_intervention`.
- **Recovering from `manual_intervention`**: if rapid crashes exhaust the budget, the runtime enters `manual_intervention` and halts auto-restarts. Confirm the root cause in [Logs](./logs.md) (commonly insufficient memory, invalid configuration, or port/directory permissions), fix it, then use **Start gateway** or **Restart gateway** on this page.

## Model list and database checks

- When a client request fails for a specific model, check **Available Models** here first; if missing, inspect [AI Providers](./ai-providers.md) and model rules. Visibility alone does not guarantee success because auth, quota, upstream health, and routing rules still apply.
- When **Database Status** reports sustained high WAL usage or pending maintenance, verify host disk space and permissions, and use [Usage Maintenance](./usage-maintenance.md) for archive cleanup or offline compaction.

## What to collect for troubleshooting

Before reporting a runtime issue, capture sanitized context for:

- CPAMP version, connection mode (Embedded / External), and CPA version.
- Collector stream last consumed time, last inserted time, and recent error summary.
- SQLite/WAL sizes and maintenance notices from Database Status.
- Whether Available Models loads, paired with [Logs](./logs.md) from the same time window.
