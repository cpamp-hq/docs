# CPAMP documentation

Standalone bilingual documentation for [CPAMP](https://github.com/cpamp-hq/cpamp), a CPA / CLIProxyAPI management panel.

- `main`: **v2 (GA)**, published at <https://cpamp-docs.seakee.dev/>.
- `v1`: **1.x Legacy (`maint/1.14`)**, published at <https://cpamp-docs.seakee.dev/v1/> with `noindex, follow` (excluded from the v2 sitemap). 90-day limited maintenance from `v2.0.0` GA; upstream CLIProxyAPI removes `/v0/management/*` on 2027-01-01 00:00 UTC.
- Chinese is the default language; English lives at `en/` within each channel.

## Preview and checks

Use Node **24.22.1** (`nvm use`), then:

```sh
npm ci
npm test
npm run dev
# Production build, including dead-link checks:
npm run build
npm run preview
```

A push to `main` or `v1` builds both branches and deploys one GitHub Pages artifact containing v2 at `/`, 1.x Legacy at `/v1/`, and static redirect stubs at `/next/*` -> `/*` (plus copied raw `agent-deploy-v2*.md` runbooks under `/next/`). Channel configuration lives in `.vitepress/channel.ts`, where `major` (feature/sidebar gating) is decoupled from `beta` (prerelease banner/`noindex`) and `legacy` (archive banner/`noindex, follow`).

PRs targeting `main`, `v1`, or `next` run content checks and a production build, then upload a preview artifact without deploying. Download and unpack it; serve v2 at `/`, or place a `v1` artifact in a `v1/` directory before serving its parent with `npx serve` (without SPA mode). For a complete preview, combine `main` dist at the root, `v1` dist at `v1/`, and run `node scripts/generate-next-redirects.mjs <site-dir>`. Pages uses the root `404.html` for missing URLs.

## Coordinating product and docs PRs

Open user-facing documentation changes here, targeting `main` for v2 or `v1` for 1.x maintenance hotfixes (`maint/1.14`). In the product PR's Docs section, link the corresponding `cpamp-hq/docs` PR (or explain why none is needed), and cross-link the product PR from the docs PR. Merge the docs PR before the related release. Product source and release assets live in [cpamp-hq/cpamp](https://github.com/cpamp-hq/cpamp) (legacy 1.x line: `seakee/CPA-Manager-Plus` / `maint/1.14`); this repo owns documentation only. The edit links deliberately point to `cpamp-hq/docs` on the branch for the current channel.

## Imported history

| Channel | Product source commit | `git subtree split --prefix=apps/docs` commit |
| --- | --- | --- |
| `main` | `a67ed8834a914ab24c36d2490fa6bb6d4166724c` (`v1.14.10`) | `4717913de1cc2f043747ef3353a24bbd2864e072` |
| `next` | `daf0f6b4c02b4d2cafa068c0d470ed561c6be310` | `5979dfdae66b0485d9eeb66fddb202d65d3a6dc3` |

Content integrity checks were ported from the corresponding product tests. Product README-only assertions stay with the product; docs assertions run against actual pages here. The additional Beta reverse-proxy and Lite panel wording checks are channel-gated.
