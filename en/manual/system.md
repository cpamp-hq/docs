# System

System shows what runtime the panel is connected to, which models are visible, and which basic details to collect before troubleshooting.

Use [Logs](./logs.md) for log content. Use [Monitoring](./monitoring.md), [Usage Analytics](./usage-analytics.md), and [Accounts](./accounts.md) for requests, cost, and account state.

Open the [System Demo](https://cpamp-demo.seakee.dev/v2/system) to browse fictional connection state, version info, and available model lists.

## Main content

- **Quick links**: main repository, Web UI repository, and documentation.
- **Model list**: available models from the current connection, grouped by source.
- **Clear login storage**: remove saved panel connection state from the browser.
- **Connection state**: confirm whether the panel is connected to a usable CPA or Manager Server.
- **System updates**: in Full Mode (Manager Server), inspect the running and base versions, check for releases, and follow platform-specific online or manual upgrade guidance.

The exact content depends on the usage option. The CPAMP Lightweight Panel connects to CPA, while Full Mode connects to Manager Server; Full Mode can be installed with Docker or a native package. The Live Demo only displays fictional data and is not a runtime mode that can connect to real services.

## Model list

Use the model list to answer:

1. Which models the runtime currently exposes.
2. Which provider or configuration a model comes from.

If a client fails to request a model, first check whether the model is visible here. If it is not, inspect [AI Providers](./ai-providers.md) and model rules.

A visible model does not guarantee requests will succeed. Auth, quota, upstream state, and routing rules can still fail.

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

## What to collect for troubleshooting

Before reporting a problem, record:

- CPAMP version and runtime mode.
- CPA version.
- Connection target: CPA, Manager Server, or a local development service.
- Whether the model list loads.
- Whether login storage was recently cleared or the address changed.

Then combine it with sanitized evidence from [Logs](./logs.md) and [Monitoring](./monitoring.md) for the same time window.
