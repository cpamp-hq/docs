---
name: cpamp-docs
description: Install, configure, operate, and troubleshoot CPAMP v2 (CPA Manager Plus) using the official documentation, runbooks, and LLM indexes.
---

# CPAMP Documentation Skill

Use this skill when helping users install, configure, operate, back up, upgrade, or troubleshoot **CPAMP v2 (CPA Manager Plus)**.

## Product Modes and Boundaries

Always distinguish these three surfaces:

1. **CPAMP Lightweight Panel** (`http://<cpa-host>:8317/management.html`):
   - Hosted directly by CPA / CLIProxyAPI by setting `panel-github-repository: 'https://github.com/cpamp-hq/cpamp'` under `remote-management:` in CPA `config.yaml` (supports CPA v8; `v2.0.0` GA is served via `releases/latest`).
   - Requires no Manager Server, SQLite database, extra container, or extra port.
   - Supports CPA config, providers, accounts, OAuth, logs, API keys, and plugins exposed by CPA APIs; does not provide persistent request history, cost analytics, or server-side inspection.
2. **CPAMP Full Mode** (`https://<cpamp-host>/<control-prefix>` on port `18317`):
   - Deployed via Docker (recommended; `full` image `seakee/cpamp:2.0.0-full` bundles pinned CPA `v8.1.29`, `slim` image `seakee/cpamp:2.0.0` connects to external CPA v8 `>= v8.0.55`) or native packages (`linux/amd64`, `linux/arm64`, `darwin/amd64`, `darwin/arm64`, `windows/amd64`, `windows/arm64`).
   - Stores local SQLite (`usage.sqlite`, `usage.sqlite-wal`, `usage.sqlite-shm`, and `data.key`) under `/data` (Docker) or `./data` (native).
   - Serves the console and `<control-prefix>/api/v2/*` under the Control Base Path committed at setup or upgrade (existing `/console` installs keep `/console`). Does **not** serve `/management.html` (`404` is expected).
   - Adds persistent request monitoring, usage and cost analytics, model prices, API key aliases, server-side Codex/xAI inspection, quota cooldowns, and account action queues.
3. **Live Demo** (`https://cpamp-demo.seakee.dev/`):
   - Previews the UI with fictional data only. It is not a deployment or runtime mode and cannot connect to, manage, or monitor a real CPA instance.

## v2 Quick Installation

- **Lightweight Panel**: Set `remote-management.panel-github-repository` to `'https://github.com/cpamp-hq/cpamp'`, keep `remote-management.disable-control-panel: false`, restart/reload CPA, and open `:8317/management.html` with the CPA Management Key.
- **Full Mode (Docker single-container quick deploy)**:
  ```bash
  curl -fsSLO https://github.com/cpamp-hq/cpamp/releases/download/v2.0.0/docker-compose.v2-embedded.yml
  CPAMP_PUBLIC_ORIGIN="https://cpamp.example.com" \
    docker compose -f docker-compose.v2-embedded.yml up -d
  docker compose -f docker-compose.v2-embedded.yml exec -u 10002:10002 cpamp cpamp initialize
  ```
  Open the printed one-time `/.well-known/cpamp-bootstrap/ui` link in a browser to complete setup and set the Admin Key and Control Base Path.
- **Key Full Mode environment variables**: `CPAMP_CONFIG`, `CPAMP_ADMIN_KEY` / `CPAMP_ADMIN_KEY_FILE`, `CPAMP_DATA_KEY` / `CPAMP_DATA_KEY_FILE` / `CPAMP_DATA_KEY_PATH`, `CPAMP_PUBLIC_ORIGIN`, and `CPAMP_EDGE_AUTH_SAME_ORIGIN_COOKIES` (with `CPA_MANAGER_*` fallback for renamed settings). Do **not** use the 1.x-only `bin/install-cpamp.sh` script for v2.

## AI Agent Runbook and 1.x Legacy Archive

For automated Linux Docker / `systemd` Native deployments or controlled 1.x-to-v2 upgrades (including `bin/upgrade-cpamp-v2.sh` and `cpampctl migrate-from-v1`), read the canonical runbooks:

- English runbook: `https://cpamp-docs.seakee.dev/agent-deploy-v2.en.md`
- Chinese runbook: `https://cpamp-docs.seakee.dev/agent-deploy-v2.md`

Archived 1.x documentation remains available at:

- English archive: `https://cpamp-docs.seakee.dev/v1/en/`
- Chinese archive: `https://cpamp-docs.seakee.dev/v1/`

## Documentation Indexes and Key Pages

- English index (`llms.txt`): `https://cpamp-docs.seakee.dev/llms.txt`
- Full English docs (`llms-full.txt`): `https://cpamp-docs.seakee.dev/llms-full.txt`
- Chinese index (`llms-zh.txt`): `https://cpamp-docs.seakee.dev/llms-zh.txt`
- Full Chinese docs (`llms-full-zh.txt`): `https://cpamp-docs.seakee.dev/llms-full-zh.txt`
- Quick start: `https://cpamp-docs.seakee.dev/en/guide/getting-started.html`
- Choosing a mode: `https://cpamp-docs.seakee.dev/en/guide/choosing-a-panel.html`
- Docker deployment: `https://cpamp-docs.seakee.dev/en/deployment/docker.html`
- Lightweight Panel setup: `https://cpamp-docs.seakee.dev/en/deployment/cpa-panel.html`
- Configuration and data directory: `https://cpamp-docs.seakee.dev/en/operations/configuration.html`
- Upgrade and rollback: `https://cpamp-docs.seakee.dev/en/operations/update.html`
- Monitoring troubleshooting: `https://cpamp-docs.seakee.dev/en/troubleshooting/request-monitoring.html`
- Capability matrix: `https://cpamp-docs.seakee.dev/en/reference/capability-matrix.html`
