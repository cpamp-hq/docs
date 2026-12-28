# System

System shows what runtime the panel is connected to, which models are visible, and which basic details to collect before troubleshooting.

Use [Logs](./logs.md) for log content. Use [Monitoring](./monitoring.md), [Usage Analytics](./usage-analytics.md), and [Accounts](./accounts.md) for requests, cost, and account state.

Open the [System Demo](https://cpamp-demo.seakee.dev/v2/system) to browse fictional connection state, version info, and available model lists.

## Main content

- **Quick links**: main repository, Web UI repository, and documentation.
- **Model list**: available models from the current connection, grouped by source.
- **Clear login storage**: remove saved panel connection state from the browser.
- **Connection state**: confirm whether the panel is connected to a usable CPA or Manager Server.
- **Runtime status and recovery**: in Embedded / Managed mode, inspect the managed CPA process state, recent exits, and recovery attempts, and trigger recovery when needed.
- **System updates**: in Full Mode (Manager Server), inspect the running and base versions, check for releases, and follow platform-specific online or manual upgrade guidance.

The exact content depends on the usage option. The CPAMP Lightweight Panel connects to CPA, while Full Mode connects to Manager Server; Full Mode can be installed with Docker or a native package. The Live Demo only displays fictional data and is not a runtime mode that can connect to real services.

## Model list

Use the model list to answer:

1. Which models the runtime currently exposes.
2. Which provider or configuration a model comes from.

If a client fails to request a model, first check whether the model is visible here. If it is not, inspect [AI Providers](./ai-providers.md) and model rules.

A visible model does not guarantee requests will succeed. Auth, quota, upstream state, and routing rules can still fail.

If the initial configuration is still loading when you open **Runtime Status**, the page waits for that request to finish before fetching models. Repeated refresh clicks during this wait trigger just one model request. On the same connection, a failed refresh keeps the previous list visible. A successful empty response means no models are currently available.

When you select **Sync upstream**, the panel fetches the model list again after the upstream sync completes. Switching to the dashboard and back during the same login session does not cancel this request. The success message shows the count from the newly fetched list.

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
- **Handling `manual_intervention`**: if repeated rapid crashes exhaust the budget, the runtime enters `manual_intervention` and stops auto-restarts. Confirm the underlying cause in the logs (commonly insufficient memory, a configuration error, or port/data-directory permissions), resolve it, then use **Start gateway** or **Restart gateway** on the Runtime Status page to recover.

If Supervisor cannot report the current state, the gateway shows **Unknown**. A previous ready observation does not confirm that the gateway is still serving. Start, stop, and restart controls return when a current observation confirms those actions are available.

Self-updates in **System Updates** add a readiness gate for Embedded runtimes during the Trial phase: when a managed runtime exists and its desired state is `running`, `cpamp-launcher` verifies Embedded runtime readiness via an internal loopback readiness check before committing the updated slot and automatically rolls back if readiness fails; External mode, installs without a configured managed runtime, and `desired=stopped` are not blocked. For disk and memory guidance on large databases or low-RAM hosts, see [Hardware sizing and memory guardrails](../deployment/docker.md#hardware-sizing-and-memory-guardrails).

## What to collect for troubleshooting

Before reporting a problem, record:

- CPAMP version and runtime mode.
- CPA version.
- Connection target: CPA, Manager Server, or a local development service.
- Whether the model list loads.
- Whether login storage was recently cleared or the address changed.

Then combine it with sanitized evidence from [Logs](./logs.md) and [Monitoring](./monitoring.md) for the same time window.
