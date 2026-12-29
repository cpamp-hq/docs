# Releases

When reviewing a new version, focus on three things: what changed, whether anything is incompatible, and whether the upgrade requires extra backup or configuration work.

## View the latest version

- [GitHub Releases (select a `v1.14.x` release tag for 1.x)](https://github.com/cpamp-hq/cpamp/releases): `releases/latest` points to v2 after GA, so 1.x users should select a `v1.14.x` tag from the full releases list.

Each Release lists major features, fixes, downloads, and any required upgrade notes.

## Release channels and image tags

1.x (`maint/1.14`) is now a legacy maintenance line with a **90-day limited maintenance window through `2027-03-30`**. The primary line is **CPAMP v2** ([v2 docs](https://cpamp-docs.seakee.dev/en/) · [v2 upgrade guide](https://cpamp-docs.seakee.dev/en/operations/update.html)). Legacy 1.x tags on Docker Hub `seakee/cpa-manager-plus` are:

| Tag | Points to |
| --- | --- |
| `1` | The newest 1.x maintenance patch release |
| `1.14` | The newest 1.14.x maintenance patch release |
| `latest` | Stays frozen on 1.x and is never overwritten by v2 |
| `1.14.10`, `v1.14.10` | That exact version, under both spellings |
| `preview` | Preview builds that are not for production |

`:1` and `:1.14` track 1.x maintenance patches, while `seakee/cpa-manager-plus:latest` stays frozen on 1.x and is never overwritten by v2. Pin an exact version in production so a restart never changes the running image without review. For new v2 GA deployments, use `seakee/cpamp` / `ghcr.io/cpamp-hq/cpamp` (`:latest` / `:slim` / `:full` / `:2` / `:2.0`).

The v2 documentation now lives at https://cpamp-docs.seakee.dev/en/ ; this legacy archive lives at https://cpamp-docs.seakee.dev/v1/en/ . In-app 1.x updates only read the 1.x index and never auto-upgrade across major versions to v2; follow the [v2 upgrade guide](https://cpamp-docs.seakee.dev/en/operations/update.html) to migrate.

## Upstream CPA `/v0/management` removal compatibility notice (2027-01-01 UTC)

- **Upstream removal schedule**: Upstream CLIProxyAPI announced removal of built-in `/v0/management/*` management endpoints on **2027-01-01 00:00 UTC**, superseded by `/v8/management/*`.
- **1.x Legacy scope**: **CPAMP 1.x** (`maint/1.14`, 90-day limited maintenance through 2027-03-30) continues using `/v0/management/*` and will not port to `/v8/management/*`.
- **Action for 1.x deployments**: Before upgrading CPA past the **2027-01-01 UTC** cutoff, either stay on a CPA version that still provides `/v0/management/*` or follow the [v2 upgrade guide](https://cpamp-docs.seakee.dev/en/operations/update.html) to migrate to **CPAMP v2** (see [CPAMP v2 documentation](https://cpamp-docs.seakee.dev/en/)), which migrates management calls to `/v8/management/*`.

## Before upgrading

1. Read the target version's Upgrade Notes.
2. Confirm whether you use Lightweight Panel, Docker Full Mode, or a native package.
3. For Full Mode, back up SQLite, `data.key`, and secrets in the install directory.
4. Follow the matching steps in [Upgrade CPAMP](../operations/update.md).

Lightweight Panel is normally updated by CPA when it checks for a new `management.html`. If the old interface remains, see [Lightweight Panel Updates and Cache](../deployment/cpa-panel.md#updates-and-cache).

## If something goes wrong

- Cannot log in after upgrade: [Reset Admin Key](../operations/reset-admin-key.md)
- Monitoring is empty after upgrade: [Monitoring Has No Data](../troubleshooting/request-monitoring.md)
- Unsure where data files are stored: [Configuration and Data Directory](../operations/configuration.md)
