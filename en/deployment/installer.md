# One-click installer

::: warning `bin/install-cpamp.sh` Is 1.x Stable Only — Not For v2 Beta
`bin/install-cpamp.sh` resolves GitHub `releases/latest` and therefore **installs or maintains 1.x Stable only** (`:18317/management.html`). It never selects v2 Beta prereleases and cannot migrate 1.x data to v2.
:::

## v2 Beta installation and migration paths

For v2 Beta (`next`), choose the matching guide below instead of running `install-cpamp.sh`:

| Scenario | v2 Beta Procedure |
| --- | --- |
| **Fresh installation (Docker, recommended)** | Deploy the single `seakee/cpa-manager-plus` image pinned via `<tag>@sha256:<digest>` (`slim` tags such as `2.0.0-beta.1` acquire CPA in the wizard from CDN / GitHub Release or a local `.tar.gz` upload, `full` tags such as `2.0.0-beta.1-full` bundle CPA; `:latest`, `:preview`, `:1`, and `:1.14` stay on 1.x Stable during Beta, and v2 image tags have no `v` prefix), then complete browser setup via the host `initialize` Handoff and configure independent random/custom access prefixes (no fixed `/console` default; `:18317/management.html` returns 404 in v2). See [v2 Docker Installation](./docker.md). |
| **Linux x86_64 host without Docker** | Use the `cpa-manager-plus-native-v2_<ver>_linux_amd64.tar.gz` archive (v2 provides no macOS, Windows, or `linux/arm64` native packages). See [Native Packages](./native.md). |
| **Lightweight Panel only on an existing CPA** | Manually place `management.html` from a published v2 Beta prerelease with automatic panel updates disabled. See [CPAMP Lightweight Panel](./cpa-panel.md#try-the-v2-beta-panel-on-cpa). |
| **Upgrade an existing 1.x deployment to v2 Beta** | Update the 1.x instance to a supported **`v1.14.x`** release first (starting from `v1.14.10` is recommended; admission requires the physical schema and semantic profile to pass offline preflight rather than accepting only the exact `v1.14.10` string); v2 supports **CPA v8** only (rejecting `< 8` without promising future major versions: Embedded pins **`v8.0.55`**, External requires CPA v8 at **`v8.0.55`** or newer within v8 plus actual qualification, and Managed upgrade sources must also be upgraded to CPA v8 inside the 1.x stack before stopping for `cpa-import`), then attach a fresh empty `/data` volume, mount the original 1.x volume read-only at `/legacy:ro`, and run offline preflight, copy-in, and four-domain reconciliation. See [Upgrade and Rollback](../operations/update.md). |

In v2 Beta, both Fresh installations and completed 1.x->v2 upgrades open at their committed **control prefix** (existing `/console` installs keep `/console`), and neither serves `/management.html` or `/` as a console fallback. See [Runtime Model](../guide/runtime-model.md) for Ingress isolation and fail-closed rules. Single-image tags are deployment examples, not evidence that current release scripts have published them; see [Release Assets and Gates](../reference/releases.md) for actual asset/platform limitations.

## 1.X (before upgrading)

If you are deploying 1.x Stable, or using the installer script to bring an older 1.x deployment up to a supported `v1.14.x` release (`v1.14.10` recommended) before migrating to v2, see the 1.x Stable documentation for full script options and maintenance modes: [One-Click Installer (1.x Stable)](https://cpamp-docs.seakee.dev/en/deployment/installer.html).
