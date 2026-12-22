---
name: cpamp-docs
description: Install, configure, operate, and troubleshoot CPA Manager Plus (CPAMP) 1.x Stable using the official documentation and LLM indexes.
---

# CPA Manager Plus (CPAMP) Documentation Skill

Use this skill when helping users install, configure, operate, back up, upgrade, or troubleshoot **CPA Manager Plus (CPAMP) 1.x Stable**.

## Product Modes and Boundaries

Always distinguish these three surfaces:

1. **CPAMP Lightweight Panel** (`http://<cpa-host>:8317/management.html`):
   - Hosted directly by CPA / CLIProxyAPI by setting `panel-github-repository: 'https://github.com/seakee/CPA-Manager-Plus'` under `remote-management:` in CPA `config.yaml`.
   - Requires no Manager Server, SQLite database, extra container, or extra port.
   - Supports CPA config, providers, accounts, OAuth, logs, API keys, and plugins exposed by CPA APIs; does not provide persistent request history, cost analytics, or server-side inspection.
2. **CPAMP Full Mode** (`http://<cpamp-host>:18317/management.html`):
   - Runs Manager Server with local SQLite (`usage.sqlite`, `usage.sqlite-wal`, `usage.sqlite-shm`, and `data.key`).
   - Deployed via Docker (recommended) or native packages (Linux, macOS, Windows).
   - Adds persistent request monitoring, usage and cost analytics, model prices, API key aliases, server-side Codex/xAI inspection, quota cooldowns, and account action queues.
3. **Live Demo** (`https://cpamp-demo.seakee.dev/`):
   - Previews the UI with fictional data only. It is not a deployment or runtime mode and cannot connect to, manage, or monitor a real CPA instance.

## 1.x Stable Quick Installation

- **Lightweight Panel**: Set `remote-management.panel-github-repository` to `'https://github.com/seakee/CPA-Manager-Plus'`, keep `remote-management.disable-control-panel: false`, restart/reload CPA, and open `:8317/management.html` with the CPA Management Key.
- **Full Mode (one-click installer, 1.x Stable only)**:
  ```bash
  curl -fsSLO https://raw.githubusercontent.com/seakee/CPA-Manager-Plus/main/bin/install-cpamp.sh
  bash install-cpamp.sh
  ```
  Open `:18317/management.html` and sign in with the CPAMP Admin Key (`cpamp_...`).
- **Key Full Mode environment variables**: `CPA_MANAGER_ADMIN_KEY`, `CPA_MANAGER_ADMIN_KEY_FILE`, and `USAGE_COLLECTOR_MODE=auto` (tries RESP Pub/Sub, HTTP queue, then RESP pop).

## v2 Beta / RC Pointer

Do **not** use `bin/install-cpamp.sh` for CPAMP v2 Beta/RC. For v2 Beta/RC deployments or controlled 1.x-to-v2 upgrades, read:

- English runbook: `https://cpamp-docs.seakee.dev/next/agent-deploy-v2.en.md`
- Chinese runbook: `https://cpamp-docs.seakee.dev/next/agent-deploy-v2.md`

## Documentation Indexes and Key Pages

- English index (`llms.txt`): `https://cpamp-docs.seakee.dev/llms.txt`
- Full English docs (`llms-full.txt`): `https://cpamp-docs.seakee.dev/llms-full.txt`
- Chinese index (`llms-zh.txt`): `https://cpamp-docs.seakee.dev/llms-zh.txt`
- Full Chinese docs (`llms-full-zh.txt`): `https://cpamp-docs.seakee.dev/llms-full-zh.txt`
- Quick start: `https://cpamp-docs.seakee.dev/en/guide/getting-started.html`
- Choosing a mode: `https://cpamp-docs.seakee.dev/en/guide/choosing-a-panel.html`
- Lightweight Panel setup: `https://cpamp-docs.seakee.dev/en/deployment/cpa-panel.html`
- Configuration and data directory: `https://cpamp-docs.seakee.dev/en/operations/configuration.html`
- Monitoring troubleshooting: `https://cpamp-docs.seakee.dev/en/troubleshooting/request-monitoring.html`
- Capability matrix: `https://cpamp-docs.seakee.dev/en/reference/capability-matrix.html`
