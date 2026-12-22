# Quick start

Choose a path based on what you need. Both use the CPAMP interface, but installation and available capabilities differ.

| Your situation                                                  | Recommended path                                                    |
| --------------------------------------------------------------- | ------------------------------------------------------------------- |
| CPA already runs and you only want a clearer management UI      | [CPAMP Lightweight Panel](#path-1-install-lightweight-panel)        |
| Need request history, cost analytics, inspection, or automation | [CPAMP Full Mode](#path-2-install-full-mode)                        |
| Want standalone manual scripts for deploy or 1.x → v2 upgrade   | [Script Deployment and Upgrade](../deployment/installer.md)         |
| Want an AI agent (Claude Code, Codex, etc.) to deploy/upgrade   | [AI Agent Deployment and Upgrade Playbook](../deployment/agent-playbook.md) |
| You are not sure                                                | Read [Choosing A Panel](./choosing-a-panel.md)                      |

## Path 1: Install Lightweight Panel

Use this when CPA already runs and you only want to replace the official Management Center. It needs no additional service, database, or port.

1. Set CPA `panel-github-repository` to `https://github.com/cpamp-hq/cpamp`.
2. Restart or reload CPA.
3. Open:

```text
http://<cpa-host>:8317/management.html
```

Log in with the CPA Management Key. See [Install Lightweight Panel](../deployment/cpa-panel.md) for the complete configuration and update instructions.

## Path 2: Install Full Mode

v2 Full Mode runs as a unified stack (`cpamp-launcher` supervises Runtime Supervisor, Manager, Ingress, and optional managed CPA internally, exposing only port `18317` and a single `/data` volume). Most deployments should use [v2 Docker deployment](../deployment/docker.md) (supporting `linux/amd64` and `linux/arm64`); on hosts without Docker, use [Native Packages](../deployment/native.md), which cover Linux (`amd64`/`arm64`, with `linux/arm64` from `v2.0.0-beta.3+`) as well as macOS and Windows (`amd64`/`arm64`, from `v2.0.0-beta.6+`). Upgrading an existing 1.x deployment is an offline migration rather than an in-place image swap; see [Upgrade CPAMP](../operations/update.md).

Shortest Docker single-container setup (current `v2` / `v2.0.0-beta.3+` multi-arch images support `linux/amd64` and `linux/arm64` with bundled CPA `v8.1.29` (historical `v2.0.0-beta.3`–`v2.0.0-beta.7` bundled `v8.1.12`); the command below uses the published `v2.0.0-beta.1` Compose file, which was `linux/amd64`-only with bundled CPA `v8.0.55`—substitute the target release tag when deploying newer releases; for `slim` images or single-directory host bind storage, see [Script Deployment and Upgrade](../deployment/installer.md) and [Docker Deployment](../deployment/docker.md)):

1. Download the digest-pinned `docker-compose.v2-embedded.yml`, set your real `CPAMP_PUBLIC_ORIGIN`, and start the container (for production or remote access, configure a TLS reverse proxy with an `https://` origin as described in [Reverse Proxy](../deployment/reverse-proxy.md); omit `CPAMP_PUBLIC_ORIGIN` only for local loopback testing):

```bash
curl -fsSLO https://github.com/cpamp-hq/cpamp/releases/download/v2.0.0-beta.1/docker-compose.v2-embedded.yml

CPAMP_PUBLIC_ORIGIN="https://cpamp.example.com" \
  docker compose -f docker-compose.v2-embedded.yml up -d
```

2. Run the one-time `initialize` command on the host to obtain a short-lived claim fragment:

```bash
docker compose -f docker-compose.v2-embedded.yml exec -u 10002:10002 cpamp cpamp initialize
```

3. Append the printed path and fragment to `CPAMP_PUBLIC_ORIGIN` and open it in a browser:

```text
https://cpamp.example.com/.well-known/cpamp-bootstrap/ui#handoff=...
```

4. In the browser wizard, set your **CPAMP Admin Key**, configure the **Control Base Path** and (for Managed/Adopt) **Inference Base Path** (two independent 16-character random prefixes are prefilled by default instead of `/console`; customize, regenerate, or explicitly confirm sharing; External configures only the Control prefix), choose **New Managed**, **Adopt**, or **External**, and complete qualification. For New Managed, save the one-time **Client API Key** displayed on completion.
5. After setup completes, open `<CPAMP_PUBLIC_ORIGIN>/<control-prefix>` and sign in with your Admin Key. If you forget your committed prefixes later, inspect them read-only from the host:

```bash
docker compose -f docker-compose.v2-embedded.yml exec -u 10002:10002 cpamp cpamp access show
```

## First CPA connection

Choose the connection mode inside the `initialize` Handoff wizard (v2 supports the CPA v8 major only):

1. **New Managed**: current `v2` (`v2.0.0-beta.3+`) `full` images bundle pinned official CPA `v8.1.29` (`v8.0.55` on historical `v2.0.0-beta.1` / `beta.2` and `v8.1.12` on `v2.0.0-beta.3`–`v2.0.0-beta.7`; `slim` images download or upload the architecture-matched pinned artifact in the wizard) and connect internally without manually entering a CPA URL or CPA Management Key.
2. **Adopt**: imports an existing network CPA v8 (`network_existing`) into managed runtime after passing wizard qualification.
3. **External**: connects an independently operated CPA v8 by entering its URL and CPA Management Key in the wizard and passing v8 qualification; model clients continue calling the External CPA's actual URL directly.

## Confirm that it works

### Lightweight Panel

- You can log in with the CPA Management Key.
- CPA management features such as providers, Accounts, OAuth, logs, and plugins load normally.
- The page remains on CPA `:8317/management.html`.

### Full Mode

- Open the control prefix committed during setup or upgrade (existing `/console` deployments keep `/console`; if an older Managed v2 instance lacks an inference prefix, sign in to complete the one-time inference prefix step first) and sign in with your Admin Key; `/management.html` returning 404 is expected.
- Managed clients call `<origin><inference-prefix>` followed by the protocol path (such as `<origin><inference-prefix>/v1` for OpenAI and `<origin><inference-prefix>` for Claude/Gemini native routes), whereas External clients keep calling the External CPA's actual URL, always with a separate Client API Key; see [Client Configuration](../gateway/clients.md).
- Dashboard shows that CPA is connected.
- Monitoring shows an event after a real request passes through CPA.
- Usage Analytics shows the corresponding tokens and estimated cost.

If Full Mode opens but has no request data, see [Monitoring Has No Data](../troubleshooting/request-monitoring.md).

## What to do next

- Add model services: [AI Providers](../manual/ai-providers.md)
- Log in or import accounts: [OAuth Login](../manual/oauth.md) and [Accounts](../manual/accounts.md)
- Configure clients: [Client Configuration](../gateway/clients.md)
- Upgrade and back up: [Upgrade CPAMP](../operations/update.md) and [Backup and Restore](../operations/backup.md)
- Review full deployment options: [Docker Deployment](../deployment/docker.md) or [Native Packages](../deployment/native.md)

## 1.x Legacy (before upgrading)

`bin/install-cpamp.sh` installs or maintains **1.x (`maint/1.14`)** only (with the panel at `http://<host>:18317/management.html`); it never installs v2 and cannot migrate 1.x data to v2. If you are still operating 1.x or preparing a 1.x instance before upgrading, see [One-Click Installer (1.x Legacy)](https://cpamp-docs.seakee.dev/v1/en/deployment/installer.html), [Quick Start (1.x Legacy)](https://cpamp-docs.seakee.dev/v1/en/guide/getting-started.html), and [Upgrade CPAMP](../operations/update.md).
