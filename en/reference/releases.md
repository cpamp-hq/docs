# Releases

## v2 Stable (GA) channel and assets

Starting with **`v2.0.0` GA**, **CPAMP v2** is the primary stable release line (`releases/latest` points to v2 GA; on `seakee/cpamp` and `ghcr.io/cpamp-hq/cpamp`, `:latest` / `:slim` / `:2` / `:2.0` / `:2.0.0` point to the `slim` variant without bundled CPA, while `:full` / `:2.0.0-full` point to the `full` variant bundling official CPA `v8.1.29`). **1.x** (`maint/1.14`) moves to legacy maintenance (published on `seakee/cpa-manager-plus` and `ghcr.io/seakee/cpa-manager-plus`; `:1` and `:1.14` track 1.x maintenance patches while `:latest` stays frozen on 1.x and is never overwritten by v2) with a **90-day limited maintenance window through `2027-03-30`**, ahead of upstream CLIProxyAPI removing `/v0/management/*` on **`2027-01-01 00:00 UTC`**. Download published releases from [All Releases](https://github.com/cpamp-hq/cpamp/releases); do not replace Embedded Full Web with the single-file lightweight panel.

The primary v2 repositories are `seakee/cpamp` (Docker Hub) and `ghcr.io/cpamp-hq/cpamp` (GHCR): `:latest`, `:slim`, `:2`, `:2.0`, and unsuffixed exact versions (such as `:2.0.0`) point to the **`slim`** variant; use **`:full`** or **`:2.0.0-full`** for bundled official CPA `v8.1.29`. On the legacy 1.x Docker Hub repository `seakee/cpa-manager-plus`, `:1` and `:1.14` track 1.x maintenance patches while `:latest` stays frozen on 1.x and is never overwritten by v2 (do not treat historical `seakee/cpa-manager-plus:latest` as a v2 image; earlier Beta transition aliases do not overwrite 1.x `:1.14`). The 1.x GHCR repository remains `ghcr.io/seakee/cpa-manager-plus`. In production, pin an exact version and digest rather than relying on rolling aliases.

Current source provides dual-arch (`linux/amd64` and `linux/arm64`) single-image `slim` / `full` build targets: `slim` acquires architecture-matched, digest-pinned official CPA `v8.1.29` in the wizard, while `full` bundles the same CPA. Choose local tags such as `cpamp:full-local` / `slim-local` when building from source instead of overwriting production tags. The source `docker-compose.yml` is not a downloadable release asset; see [v2 Docker Installation](../deployment/docker.md) for deployment examples.

Docker single-image (`slim` / `full`) and offline signed slot (`cpamp-slot`) targets remain **`linux/amd64` and `linux/arm64`**: published `v2.0.0-beta.1` and `v2.0.0-beta.2` shipped `linux/amd64`-only with bundled CPA `v8.0.55`; `v2.0.0-beta.3`–`v2.0.0-beta.7` shipped `linux/amd64` + `linux/arm64` dual-arch with bundled CPA `v8.1.12`; **`v2.0.0-rc.1`** onward (including `v2.0.0-rc.2`–`v2.0.0-rc.8` and `v2.0.0` GA) upgrades the bundled official CPA baseline to **`v8.1.29`**. Native packages expanded from Linux dual-arch (`v2.0.0-beta.3`–`beta.5`) to **6 platforms** starting with **`v2.0.0-beta.6+`**: `linux/amd64`, `linux/arm64`, `darwin/amd64`, `darwin/arm64`, `windows/amd64`, and `windows/arm64`. First-release macOS and Windows binaries ship **unsigned** (no Apple notarization or Windows Authenticode signature yet; see [Native Deployment](../deployment/native.md) for quarantine/unblock instructions); `windows/amd64` is verified on Windows 11 hardware, while `windows/arm64` is currently cross-compiled and verified via PE header + SHA-256 checks without native ARM64 hardware verification yet. Single-image Docker roles use `slim` (`<semver>` / `:slim`, plus primary tags `:latest` / `:2` / `:2.0`) and `full` (`<semver>-full` / `:full`), while legacy 1.x maintenance uses `:1` / `:1.14`. Before installing, verify that the Release's `@sha256` image digests (multi-arch OCI Image Index or per-platform manifest), platform, and Compose template match.

The v2 release bundle defines the following assets:

| File | Purpose |
| --- | --- |
| `cpamp-native-v2_<tag>_linux_amd64.tar.gz`<br>`cpamp-native-v2_<tag>_linux_arm64.tar.gz`<br>`cpamp-native-v2_<tag>_darwin_amd64.tar.gz`<br>`cpamp-native-v2_<tag>_darwin_arm64.tar.gz`<br>`cpamp-native-v2_<tag>_windows_amd64.zip`<br>`cpamp-native-v2_<tag>_windows_arm64.zip` | 6-platform Native archives; `<tag>` includes its `v` prefix (`v2.0.0-beta.1` / `beta.2` shipped `linux_amd64` only + CPA `v8.0.55`; `v2.0.0-beta.3`–`beta.5` shipped `linux_amd64` & `linux_arm64` + CPA `v8.1.12`; `v2.0.0-beta.6`–`beta.7` expanded to 6 platforms including `darwin_{amd64,arm64}.tar.gz` and `windows_{amd64,arm64}.zip` + CPA `v8.1.12`; `v2.0.0-rc.1+` upgrades to CPA `v8.1.29`; macOS/Windows first releases are unsigned; `windows/arm64` is cross-compiled + PE/SHA-256 verified only) |
| `cpamp-slot_<tag>_linux_amd64.tar.gz`<br>`cpamp-slot_<tag>_linux_arm64.tar.gz` | **Linux dual-arch only** offline Ed25519-signed control-plane slot archive, matched automatically by `host_platform` (`linux_amd64` emitted from `v2.0.0-beta.1` when the signing key is configured, required from `v2.0.0-beta.2` onward, and dual-arch emitted from `v2.0.0-beta.3+`; contains `slot-manifest.json` and `slot-manifest.json.sig` verified by `cpamp-launcher` against embedded root key `cpamp-root-2026-01`; macOS and Windows Native do not use slot packages) |
| `management.html` | Independent CPA lightweight panel, not Embedded Full Web |
| `docker-compose.v2-embedded.yml` | Generated single-image Embedded Compose template, not the repository's source `docker-compose.yml` |
| `embedded-release-pairing.json` | Matching dual-arch single-image `slim` / `full` pairing and build evidence (`schema_version: 2`: `images.<role>.manifest_digest` holds the multi-arch OCI Image Index digest alongside per-platform digests in `images.<role>.platforms.{linux/amd64,linux/arm64}`) |
| `release-info.json` | Matching release metadata (`schema_version: 2`) |
| `checksums.txt` | Matching SHA-256 asset checksums |

The v2 `release-info.json` contract uses `schema_version: 2` and `minimum_direct_upgrade_version: v1.14.10`; historical `v2.0.0-beta.1` / `beta.2` entries set `minimum_cpa_version: v8.0.55`, `v2.0.0-beta.3`–`v2.0.0-beta.7` set `v8.1.12`, and `v2.0.0-rc.1+` (including `v2.0.0` GA) sets `v8.1.29`, while dual-arch qualification `consumer.json` uses `schemaVersion: 2`. Update discovery is physically split across two channel indexes: 1.x exclusively uses `update-index.json` (`schema_version: 1`) and `stable-version.txt`, while v2 publishes to **`update-index-v2.json`** (`schema_version: 2`, carrying a monotonic `revision`, `channels.stable`, `channels.beta`, `channels.rc`, Linux `host_platform`-matched slot archive coordinates, and `release_info_sha256`). See [Native Deployment](../deployment/native.md) and [Lightweight Panel](../deployment/cpa-panel.md).

**Strict isolation between 1.x and v2 in-app updates:** 1.x instances read `update-index.json` only and never auto-upgrade across major versions to v2; migrating from 1.x requires [Offline Preflight, Copy-In, and Reconciliation](../operations/update.md). Running v2 instances read `update-index-v2.json`: single-container Docker and Linux Native include built-in one-click Ed25519-verified slot updates, 60-second Trial Watchdog rollback, online Managed CPA updates, and `:full` bundled CPA baseline adoption alongside variant-matched `@sha256` Docker commands and `cpampctl upgrade` guidance; macOS and Windows Native do not support online slot or online CPA self-updates and upgrade manually by replacing the full platform archive (see [Updating an existing v2 installation](../operations/update.md#updating-an-existing-v2-installation-signed-slot-self-updates-manual-upgrades-and-cpa-baselines)).

### Published `v2.0.0-beta.1`–`rc.8` milestones and `v2.0.0` GA baseline

- **Published Beta milestones (`v2.0.0-beta.1`–`v2.0.0-beta.7`)**: shipped `update-index-v2.json` channel isolation, Ed25519-signed slot `unix.Exec` self-updates with 60-second watchdog rollback, dual-arch `linux/amd64` + `linux/arm64` single-image containers, 6-platform Native archives, SQLite downgrade fences with `restore-pre-migrate`, and non-secret `access show` recovery; `v2.0.0-beta.7` additionally landed custom Client API keys, cross-workspace preference persistence, External Config API keys backfill, in-place WAL startup admission, collector/worker reliability fixes, and embedded offline third-party notices.
- **Published `v2.0.0-rc.1`**: upgraded the bundled official CPA baseline to **`v8.1.29`** across all 6 platforms (with dual-arch qualification evidence); migrated all built-in management calls across Manager Server, Web, and `management.html` to **`/v8/management/*`** (with bounded `404`/`405` `/v0/management/*` fallback for earlier v8 External targets); shipped same-origin plugin hosting, `/v8/management/plugin-routes/*` proxying, the Open-Access Extension Host (`schemaVersion: 1` manifest, `@layer cpamp-base`, `account-detail` drawer tabs, unified OAuth grid; see [Third-party plugin development](./plugin-development.md)), and low-spec (`1C/1G`) runtime tuning.
- **Published `v2.0.0-rc.2`**: integrated the dual-source official **CPAMP Plugins Store** and automatic forwarding of plugin-declared `/v0/management/*` routes through `Plugin Host Bridge v1` and `/v8/management/plugin-routes/*` in Full Web (returning `404` with an on-demand banner for unprefixed requests); switched slot activation to an async handshake (`202 Accepted` with persisted stage progress) and added bounded fast startup admission; preserved `systemd` state and `--no-restart` across Linux `cpampctl upgrade` / rollback and kept unfinished `trial`/`recovery_required` cold-start transactions fail-closed; added redacted inline credentials in `requests.proxy-url`, unified Go/Web token and Gemini reasoning cost attribution, aligned Claude forecasts, and fixed External key adoption attribution.
- **Published `v2.0.0-rc.3`**: introduced deferred historical backfill for large 1.x SQLite upgrades (fast cutover with batched background backfill and live progress UI); completed bundled CPA Fresh Managed support and 1.x-to-v2 Manager data migration for macOS and Windows native packages; redesigned the Usage Analytics workbench with site-wide SWR caching, anti-flash skeletons, and hot-route keep-alive; refined account-detail alert deduplication, clickable Antigravity verification/appeal links, and model-alias subcards, and fixed External CPA credential deletion `502`, Codex scheduled inspection `409`, and plugin store duplicate-ID / logo proxy issues.
- **Published `v2.0.0-rc.4`**: added passive Claude OAuth response-header quota tracking with shared-window `429` cooldown recovery; connected persistent credential lineage across re-authentication and 1.x upgrades for cross-generation history, quota cycles, and runtime state; shipped online derived-index maintenance controls alongside large-DB archive write-lock, startup check reuse, and Codex marker index optimizations; fixed idle `0%` Codex inspection premature reset locking, generic plugin quota hint persistence, Antigravity reset forecasts, and archived 1.x upgrade projections.
- **Published `v2.0.0-rc.5`**: added background historical usage linking and an Account Links maintenance tab (`/usage-maintenance?tab=account-links`) for existing managed upgrades so cross-generation history stays connected and reviewable/revocable without rewriting raw events; improved quota-period cumulative usage retention and remaining-capacity forecasts across early refills and minor timestamp jitter with unified active/expired quota display; improved Linux native update listener handoff, slot recovery consistency, and startup wait diagnostics, and shortened SQLite write-lock holds during batched archive cleanup.
- **Published `v2.0.0-rc.6`**: restored previous-window quota usage after early resets or idle gaps and eliminated false incomplete-history warnings from out-of-window sparse archive deletions; preserved account-list view mode, masking, filters, and pagination across navigation with isolated monitoring drill-down filters; clarified Account Links scan progress, wait reasons, and header filters; unified System Updates CPA version notes, mobile layout, and embedded DB maintenance controls; added a prefix-scoped Web App Manifest for Full Web standalone home-screen access.
- **Published `v2.0.0-rc.7`**: sped up account-history and quota-snapshot queries and refined Antigravity, Claude, and Codex cycle rollover and forecast displays; cleared dated stale re-auth prompts after verified runtime or persisted quota proofs; fixed external collector rebinding and poll-interval retention checks; aligned offline maintenance commands, native migration scripts, and Docker `--status` inspection; tightened HTTP(S) URL and API path validation, plugin lifecycle handling, native launcher child-process environment filtering, `cpamp reset-admin-key` validation, and proxy route boundaries; and unified Full Web API Keys list styling.
- **Published `v2.0.0-rc.8`**: improved burst usage collection (micro-batched subscribe writes, background writer pacing under write contention, and CPA `execution_id` in event deduplication hashes); prevented late predecessor Codex headers from splitting quota cycles and merged fragmented cycles on read without DB migration; accelerated linked account history queries while prioritizing visible credential pages and preserving existing lists during manual refresh.

## 2027-01-01 UTC Upstream `/v0/management` Removal Compatibility Notice {#cpa-version-policy}

- **Upstream removal date**: Upstream CLIProxyAPI removes built-in `/v0/management/*` endpoints on **`2027-01-01 00:00 UTC`**.
- **CPAMP v2 status**: Starting with **`v2.0.0-rc.1`**, Manager Server and Web / Lite panel clients have migrated built-in management requests to `/v8/management/*` (keeping bounded `404`/`405` fallback to `/v0/management/*` for older External targets), while retaining `/v0/resource/plugins/*` for read-only plugin assets and proxying plugin-declared management routes via `/v8/management/plugin-routes/*`. **Note**: Published `v2.0.0-beta.1`–`v2.0.0-beta.7` releases predate this `/v8/management/*` migration; upgrade to `v2.0.0-rc.1+` before upgrading CPA past the cutoff.
- **1.x Legacy (`maint/1.14`) impact**: The maintenance-only `1.x` branch continues calling `/v0/management/*`. Deployments remaining on `1.x` must stay on a compatible CPA version or migrate to CPAMP v2 per [Upgrade CPAMP](../operations/update.md) before upgrading CPA past `2027-01-01 00:00 UTC`.

## Current licensing and inspectable files

**The current repository root `LICENSE` is MIT**, and images copy that file. Official CPA's MIT LICENSE is distributed separately; third-party dependencies retain their own terms. Future licensing proposals are not effective licenses. CPAMP's MIT license does not imply that every bundled dependency uses MIT. Inspect the actual distributed files and matching license texts.

### Embedded single image

| File | Meaning |
| --- | --- |
| `/usr/local/share/licenses/cpamp/LICENSE` | CPAMP project license in both `slim` and `full` variants |
| `/usr/local/share/licenses/cli-proxy-api/LICENSE` | Official bundled CPA license in the `full` variant (`slim` omits the CPA binary and this file) |
| `/usr/local/share/cpamp/runtime/cpa-artifact.json` | Image-pinned official CPA version (`8.0.55` on `v2.0.0-beta.1` / `beta.2`, `8.1.12` on `v2.0.0-beta.3`–`beta.7`, and `8.1.29` on `v2.0.0-rc.1+`) and architecture-matched `artifactId` SHA256 manifest |
| `/usr/local/share/cpamp/runtime/seed-lineage.json` | Read-only lineage manifest accepting historical and current gateway `config.seed.yaml` bootstrap digests |
| `/usr/local/share/cpamp/release/base-abi.json` | Base runtime ABI epoch record (`base_epoch`, checked against `min_base_epoch` before staging signed slots) |
| `/usr/local/share/cpamp/release/third-party-inventory.txt` | Aggregate license collection inventory containing JSON, despite the `.txt` suffix |
| `/usr/local/share/licenses/<component>/inventory.json` | Component inventory and original LICENSE/NOTICE file digests |
| `/usr/local/share/cpamp/provenance.json` | Byte-bound version, source, role (`cpamp`)/platform, binary, and third-party inventory record (`"cpaBundled": false` on `slim`) |

Single-image (`role: "cpamp"`) `<component>` directories are `manager`, `web`, `ingress`, `runtime-supervisor`, `base-image` (Alpine), and `glibc-runtime` (Debian `libc6`/`libgcc-s1`/`gcc-12-base` runtime libraries required by the official CPA binary). Go/Web collect original texts. Alpine base-image coverage is installed APK license metadata and available packaged notices; `glibc-runtime` uses the corresponding Debian copyright files. `VERIFIED_LICENSE_COLLECTION` is not legal approval and does not turn metadata-only coverage into complete original-text coverage.

Use the running instance’s Compose project, including its original Compose files, env file, and overrides if using bind storage. These commands print public build data, not runtime secrets:

```bash
docker compose exec -T cpamp \
  cat /usr/local/share/licenses/cpamp/LICENSE
# full variant only (bundled CPA license):
docker compose exec -T cpamp \
  cat /usr/local/share/licenses/cli-proxy-api/LICENSE
docker compose exec -T cpamp \
  cat /usr/local/share/cpamp/runtime/cpa-artifact.json
docker compose exec -T cpamp \
  cat /usr/local/share/cpamp/release/third-party-inventory.txt
docker compose exec -T cpamp \
  cat /usr/local/share/licenses/manager/inventory.json
docker compose exec -T cpamp \
  cat /usr/local/share/cpamp/provenance.json
```

Compare version, `sourceCommit`, platform, and image digest with the matching GitHub Release notes and `checksums.txt`, and inspect individual notices using inventory paths/digests. Provenance is an **unsigned build-source claim**, not protected-producer proof, a signature, or a legal conclusion. Checksums prove correspondence with a record; you must still trust the release source supplying it.

### Native packages (6 platforms across Linux, macOS, and Windows)

From the extracted package root (on Windows, use `Get-Content` in PowerShell for the same relative paths):

```bash
cat LICENSE
cat share/licenses/cli-proxy-api/LICENSE
cat share/cpamp/runtime/cpa-artifact.json
cat share/cpamp/runtime/seed-lineage.json
cat share/cpamp/release/base-abi.json
cat share/cpamp/release/fullweb-manifest.json
cat share/cpamp/release/public-api-transport-contract.json
cat share/licenses/manager/inventory.json
cat share/cpamp/release/third-party-inventory.txt
cat share/cpamp/release/source-dependency-inventory.json
cat share/cpamp/provenance.json
```

All 6-platform Native packages carry CPAMP's root `LICENSE`, `share/licenses/` (including the official CPA `LICENSE` and per-component `share/licenses/<component>/inventory.json` notices), `share/cpamp/runtime/{cpa-artifact.json,config.seed.yaml,seed-lineage.json}`, `share/cpamp/provenance.json`, and `share/cpamp/release/{base-abi.json,fullweb-manifest.json,public-api-transport-contract.json,third-party-inventory.txt,source-dependency-inventory.json}` (a native archive does not own the host OS, so it omits container-only `base-image` and `glibc-runtime` components).

## Related operations

- Migration from 1.x (compatible `v1.14.x` sources) and rollback: [Upgrade CPAMP](../operations/update.md)
- Full offline `/data` volume backup and restore: [Backup and Restore](../operations/backup.md)
- Replace a forgotten administrator credential: [Reset Admin Key](../operations/reset-admin-key.md)
- CPA lightweight panel cache clearing and manual pinned placement: [Updates and Cache](../deployment/cpa-panel.md#updates-and-cache)

## 1.x Legacy (`maint/1.14`)

1.x (`maint/1.14`) enters a **90-day limited maintenance window through `2027-03-30`**. For legacy 1.x release assets and update guidance, see the archived 1.x docs at [Releases and Update Notes (1.x Legacy)](https://cpamp-docs.seakee.dev/v1/en/reference/releases.html).
