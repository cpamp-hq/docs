# System config

In Full Web mode, `/system` is the **System Config** workspace for CPA binding and rebinding, the request monitoring toggle, collector settings, data retention, and account processing policy. Process health, gateway start/stop/restart, Database Status, Available Models, and Quick Links live in [Runtime Status (`/system/runtime`)](./runtime-status.md), archive cleanup and offline compaction live in [Usage Maintenance (`/usage-maintenance`)](./usage-maintenance.md), and online updates live at `/system/updates`.

Use [Logs](./logs.md) for log content. Use [Monitoring](./monitoring.md), [Usage Analytics](./usage-analytics.md), and [Accounts](./accounts.md) for requests, cost, and account state.

Open the [System Demo](https://cpamp-demo.seakee.dev/system) to browse fictional system configuration, connection state, and version details.

## Full Web System Config (`/system`)

In Full Web mode, `/system` is organized into two main configuration tabs:

- **Monitoring & Automation**:
  - **Request monitoring toggle**: enables or pauses CPA usage publishing and the CPAMP collector (with external usage controls in External mode).
  - **Collector settings**: configures collector mode (`auto` / `subscribe` / `http`), poll interval, batch size, and query limit (Embedded mode locks push-based RESP `subscribe` and hides/locks polling-only fields).
  - **Account processing policy**: configures the [Account Action Queue](./account-actions.md) toggle and safe auto-disable / cleanup thresholds.
- **Connection, Storage & Security**:
  - **CPA binding and rebind**: inspects the console entry path, upstream CPA URL, and credential state; External mode supports **Rebind** to update or switch the upstream CPA connection.
  - **Data retention and archive entry**: configures raw event retention (`retentionDays`, shown read-only when locked by environment variables) and links directly to [Usage Maintenance (`/usage-maintenance`)](./usage-maintenance.md) from the archive summary card.
  - **Admin security**: provides offline Admin Key recovery guidance (`cpamp reset-admin-key`) and the browser login-storage reset action.

## Runtime status and Lightweight Panel System Info

- **Full Web runtime diagnostics (`/system/runtime`)**: to inspect managed or external CPA gateway health, run **Start / Stop / Restart gateway**, check **Database Status**, browse **Available Models**, or use **Quick Links** and the diagnostic JSON snapshot, open [Runtime Status (`/system/runtime`)](./runtime-status.md).
- **Full Web System Updates (`/system/updates`)**: inspect running and base versions, check for releases, and follow platform-specific online or manual upgrade steps below and in [Upgrade CPAMP](../operations/update.md).
- **Lightweight Panel (Panel Lite `/system`)**: the CPA-hosted lightweight panel displays System Info (Quick Links, Available Models, Clear Login Storage, plus Database Status when connected to a Manager Server). The Live Demo only displays fictional data and is not a runtime mode that can connect to real services.

## Clear login storage

Clear login storage removes saved panel connection information from the current browser. Use it when:

- Switching to another CPAMP or CPA address.
- Admin credentials changed but the browser keeps using the old connection.
- Moving between local development, demo, and production environments.

This does not delete server configuration, auth files, SQLite data, or CPA configuration. It only affects the current browser.

## System updates and platform boundaries

In Full Mode, **System -> Updates** checks `update-index-v2.json` and adapts its available actions to the host deployment platform:

- **Linux deployments (Docker `slim` / `full` and Linux Native)**: support in-app one-click Ed25519-verified signed slot self-updates (matching `cpamp-slot_<tag>_linux_amd64.tar.gz` or `cpamp-slot_<tag>_linux_arm64.tar.gz`) and online Managed CPA runtime updates (including `:full` bundled baseline adoption and `:slim` baseline acquisition).
- **macOS and Windows Native (`darwin/{amd64,arm64}` and `windows/{amd64,arm64}`)**: both online signed-slot self-updates and online Managed CPA updates are unavailable, and bundled Managed CPA stays pinned to `v8.1.29` until the next full Native package upgrade. The update drawer matches the host's native package filename (`cpamp-native-v2_<tag>_darwin_<arch>.tar.gz` or `cpamp-native-v2_<tag>_windows_<arch>.zip`) and provides the direct download link, while the built-in copyable terminal command and hint still target Linux `systemd` (`cpampctl upgrade --home /opt/cpamp`). macOS and Windows operators should ignore that Linux command and follow the manual full-package replacement steps in the Native and Upgrade guides linked below: stop the service, back up `data/` and any custom `config.json` or macOS LaunchAgent plist (`~/Library/LaunchAgents/io.cpamp.native.plist`; `cpamp.env` is Linux-only), replace the binaries and scripts while preserving `data/` and those custom config/plist files, and restart.

For full upgrade and platform procedures, see [Upgrade CPAMP](../operations/update.md) and [Native packages](../deployment/native.md).

## Runtime auto-recovery and trial readiness gate

In Embedded / Managed deployments, Runtime Supervisor handles recovery of the managed CPA process:

- **Backoff restarts**: unexpected CPA exits are restarted automatically with exponential backoff (`1s -> 3s -> 10s`, up to 3 attempts) without manual intervention.
- **Healthy-window budget reset**: once the recovered CPA stays healthy continuously for **5 minutes**, the recovery budget resets to 3 attempts, so intermittent OOMs or occasional exits do not accumulate into permanent `manual_intervention`.
- **Handling `manual_intervention`**: if repeated rapid crashes exhaust the budget, the runtime enters `manual_intervention` and stops auto-restarts. Confirm the underlying cause in the logs (commonly insufficient memory, a configuration error, or port/data-directory permissions), resolve it, then use **Start gateway** or **Restart gateway** on [Runtime Status (`/system/runtime`)](./runtime-status.md) to recover.

Self-updates in **System Updates** add a readiness gate for Embedded runtimes during the Trial phase: when a managed runtime exists and its desired state is `running`, `cpamp-launcher` verifies Embedded runtime readiness via an internal loopback readiness check before committing the updated slot and automatically rolls back if readiness fails; External mode, installs without a configured managed runtime, and `desired=stopped` are not blocked. For disk and memory guidance on large databases or low-RAM hosts, see [Hardware sizing and memory guardrails](../deployment/docker.md#hardware-sizing-and-memory-guardrails).

## What to collect for troubleshooting

Before reporting a problem, confirm and record from System Config and [Runtime Status (`/system/runtime`)](./runtime-status.md):

- CPAMP version and runtime mode (Embedded / External / Panel Lite).
- CPA version and gateway state.
- Collector state, Database Status, and whether Available Models loads.
- Whether login storage was recently cleared or the address changed.

Then combine it with sanitized evidence from [Logs](./logs.md) and [Monitoring](./monitoring.md) for the same time window.
