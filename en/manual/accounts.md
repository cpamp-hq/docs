---
title: Accounts and credential health
description: Manage CPA credentials, account health, quota windows, inspection results, cooldowns, and safe bulk actions in the unified Accounts workspace.
---

# Accounts and credential health

`/accounts` is CPAMP's unified credential-management entry. It combines the former auth-file, account-quota, and inspection state into one workspace that answers: which accounts exist, whether they are enabled, whether they can serve requests now, and which accounts need reauthentication or manual review.

Use [OAuth Login](./oauth.md) to add OAuth accounts. Import, editing, status decisions, and troubleshooting after the credential is saved belong in Accounts.

Open the unified [Accounts Demo](https://cpamp-demo.seakee.dev/v2/accounts) to inspect fictional credentials, quota, inspection, and automation state.

## What to check first

- **Credential and provider**: confirm whether the account belongs to Codex, Claude, Vertex, Antigravity, Kimi, xAI, or another source.
- **`auth_index`**: the stable account index used to connect usage, quota, inspection, and account actions.
- **Enabled state**: automated recovery does not override manually disabled accounts.
- **Note, priority, and project ID**: use them to separate account purpose and routing preference.
- **Account health**: combines credential state, the latest inspection, Provider queries, response Headers, cooldowns, and pending actions.
- **Quota windows**: shows confirmed usage, reset, source, and observation time. Unknown does not mean unlimited.

Keep `auth_index` stable in multi-account deployments. File-name-only identity is not sufficient for reliably joining history and operational state to one account.

## Common actions

- Refresh the credential list or explicitly refresh Provider quota for one credential.
- Percentage-based quota windows in the table and cards show progress, usage and forecast figures when available, and reset time. Open the **Quota** tab in the credential details to see model groups, provider notes, or why a forecast is unavailable.
- Paste JSON, upload, download, edit, disable, restore, or delete credentials.
- Filter by search, provider, state, plan (the **Plan filter** supports multi-select OR matching across plans, single-item unchecking, and one-click **Reset to all plans**), quota window, or operational state; sort the list by **Plan remaining** (remaining paid subscription time, placing accounts without an expiry last), remaining quota, reset time, priority, recent requests, or creation time.
- Pin credentials you watch from the inline button next to each credential name. Pinned credentials stay at the top in pin order across providers and plans, but filters still apply. Pins are stored only in the current browser and are hidden in selection mode.
- Batch change priority or enabled state, and toggle WebSockets for selected Codex credentials.
- Inspect overview, configuration, supported models, quota history, and diagnostic evidence; when an enabled third-party plugin on `CPA >= v8.1.29` declares an Extension Manifest for an external provider it owns on the server, the workspace also surfaces plugin provider branding (including dark-mode `logoDark`) and lazy-mounted `account-detail` extension tabs (strictly isolated from built-in providers and never exposing raw credentials or management keys; see [Third-party plugin development](../reference/plugin-development.md)).
- The **Models** tab count loads when you open credential details, without selecting the tab first. It counts all entries in that tab, including excluded models, regardless of search or filters.
- View, add, edit, or clear per-credential **Model aliases** (`model_aliases`) in Credential Configuration (the Models section), with compatible reading and CPA-precedence merging across legacy `model-aliases` and alias entries under `models`: supports model `name`, unique `alias` (distinct from `name`), optional `display-name`, `fork` (keep the original model in `/v1/models`), and `force-mapping` (rewrite the response `model` field to the alias). All mutations run strictly through CPA v8 `/v8/management/credentials` so CPA synchronously refreshes `Attributes["model_aliases"]` and `/v1/models` on save, while preserving non-alias `models` entries, non-alias Vertex `openapi` rules with custom properties, and existing `model_aliases` during unrelated credential edits.
  To create a mapping, select **Add alias** next to the **Model aliases** heading, enter the source model and alias, and save the configuration.
- Run local or Manager Server Codex/xAI inspection from the health workspace.

If you are unsure whether an account is still needed, disable it before deleting it. Disable preserves history joins; deletion makes later inspection, quota, and action tracking harder.

## Add or update credentials

1. Complete [OAuth Login](./oauth.md) for OAuth accounts.
2. Paste or upload JSON when credentials already exist.
3. Confirm the provider, account, file name, and `auth_index` after saving.
4. Send one low-cost request.
5. Open [Monitoring](./monitoring.md) and confirm the request used the expected account.

Official Sub2API multi-account exports are converted in the browser into independent CPA Codex credentials. Empty exports, malformed fields, and partial upload failures produce explicit results; a top-level array is not silently saved as one ordinary credential file.

## Quota and health evidence

Account state may come from:

- Provider quota queries explicitly started by the user.
- Local or Manager Server Codex/xAI inspection results.
- Safe response Headers from recent successful requests.
- Failure summaries such as `usage_limit_reached`, HTTP `401`, `402`, or `429`.
- Manager Server quota cooldowns and account-action candidates.

Provider quota refresh remains explicit. Opening Accounts, reading history, or passively loading Header evidence does not poll upstream quota endpoints.

CPAMP reconciles evidence by credential identity and observation time. Newer healthy evidence can supersede older reauth, quota-limit, cooldown, and action-candidate state; a newer `401` or explicit quota exhaustion remains authoritative. After reauthentication, inspection and quota evidence from the replaced credential cannot reattach to the new credential.

After a successful xAI OAuth quota refresh, CPAMP queries `/user?include=subscription` and `/settings` through CPA in the background to resolve plan names such as SuperGrok Heavy. Quota appears first; optional lookup failures retain existing data and do not edit auth files. The live subscription takes precedence over a potentially stale settings label. A plan name alone does not prove all models available: health still requires current quota or request evidence. Observed quota remains visible in the overview when the plan is unrecognized.

| Provider        | Possible evidence                                                              | Boundary                                                                                            |
| --------------- | ------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------- |
| Codex           | Five-hour/weekly windows, isolated image generation quota, reset, Headers, workspace, and inspection state | Fields depend on plan and API responses; image quota is observed passively from `imagegen_premium` Headers without active probing. |
| Claude          | Base quota, weekly quota, and model-scoped limits                              | Scoped limits can be duplicated, missing, or inactive; CPAMP groups them by identity and freshness. |
| xAI/Grok OAuth  | CLI billing weekly/monthly data, official API identity, and request exhaustion | Official API identity does not provide queryable cost or remaining percentages.                     |
| Other providers | CPA credential metadata or recent response Headers                             | No common active quota API is assumed.                                                              |

### Reading usage and forecasts

The bar shows the last remaining percentage reported by the provider. Blue figures show usage recorded by CPAMP in this period. Purple figures estimate **total capacity for the period**, not what is left. Dollar amounts use model prices, not subscription charges. Open **Quota** in credential details for the forecast basis and estimated remaining capacity.

Model limits appear together by model group. For example, **Gemini · 5-hour limit** and **Gemini · Weekly limit** are separate windows. Any countdown in the note beside the title reflects the last check, not the current time. After an early reset, the previous window shows the interval used for the usage figures. If the original schedule differs, use the info icon to see it.

Codex image generation quota (displayed as **Image generation quota (24h)** when the upstream reports a 24-hour cycle, or with its actual reported duration) keeps an independent lifecycle and usage attribution separate from the 5-hour and weekly text windows. Image response Headers do not overwrite text windows, text quota refreshes do not remove active image windows, and confirmed image-pool `429` limits do not mark the credential globally limited or trigger credential-wide cooldown. Text-window usage and forecasts exclude confirmed image-pool consumption, while requests with missing or conflicting pool evidence remain in account totals without fabricating per-window attribution.

For Codex, Claude, and Antigravity, **Previous window** shows the latest confirmed, independently closed period. You can see the usage recorded for that period even if it ended early or there was a gap before the current period. Showing a period does not make it a forecast basis. A refill within the same period keeps both portions in that period's totals; it does not make the portion before the refill a previous window.

A gray bar and **Last remaining** indicate a stale snapshot, not the current balance. The tab hides live forecasts for that window. Expand **View usage history** when records are available, or refresh quota for a new reading.

![Example: an expired Gemini five-hour window and a weekly forecast after a refill](../../images/quota-windows.webp)

- **New period:** Usage starts over at normal expiry or when an early Codex reset establishes a new full window. A sliding reset time from an idle inspection alone does not establish a new period.
- **Refill within a period:** When a Claude window or an Antigravity Claude/Gemini window regains quota without changing its expiry, earlier usage still counts. After each refill, CPAMP estimates remaining capacity from new quota readings and usage over the same interval. The time shown is when CPAMP detected the refill, not necessarily when it happened. Five-hour and weekly windows are independent.

For example, if you used $1,200 before a refill and $200 after it, with an estimated $1,800 left, the period shows $1,400 used and $3,200 total. Dividing cumulative usage by the provider's current used percentage would give the wrong result.

When newer requests arrive after a quota reading within the observation freshness window (up to 30 minutes for standard windows, or up to 2 hours for Antigravity), CPAMP produces an **approximate estimate** using only aligned usage up to that quota reading: compact list forecasts carry a `~` prefix, and the **Quota** tab notes the quota observation timestamp while omitting live remaining capacity so post-snapshot traffic is not misrepresented as remaining balance; recorded usage continues to accumulate live. Once the reading exceeds that freshness window, lacks aligned usage data, or has incomplete boundaries, model scope, or usage history, the forecast is temporarily hidden (this does not mean the quota is exhausted). When calibrating—such as waiting for at least one percentage point above the current segment baseline, cycle boundary confirmation, or aligned counter readings—the **Quota** tab explains the specific reason. If model pricing is incomplete or missing, request and token forecasts still display independently while projected cost stays omitted. You can refresh quota after further use.

## Quota cooldown and account actions

When quota cooldown is enabled and a supported account reaches a strict exhaustion signal, CPAMP can temporarily disable the related credential and restore it after recovery. Auto-restore only affects credentials disabled by that cooldown record; it does not override manual, inspection-owned, or authentication-failure disables.

Quota cooldown is for clear quota exhaustion, not expired login, upstream bans, or configuration errors. Use [Account Action Queue](./account-actions.md) or [OAuth Login](./oauth.md) for those cases.

When CPA reports an active local routing cooldown for a non-Codex credential, you can run **Clear proxy cooldown** from the credential detail drawer or the **Proxy cooldown** card in the **Quota** tab. The action runs a live CPA v8 inventory check (`GET /v8/management/credentials`) before calling `POST /v8/management/routing/cooldown/reset`, clearing only local CLIProxyAPI routing cooldown state without resetting upstream provider limits or consuming any provider reset grant, and stays strictly separate from upstream limit reset controls. Codex credentials continue using their unified cooldown card without duplicate actions; disabled, `runtime_only`, and authentication, policy, or billing failure accounts (`auth_failure`, `invalid_grant`, `unauthorized`, `forbidden`, `payment_required`, or `401`/`402`/`403`) are excluded and never auto-re-enabled; unsupported CPA backends return a clear upgrade notice without falling back to legacy endpoints.

## Troubleshooting order

1. Read status codes and sanitized failure summaries in [Monitoring](./monitoring.md).
2. Check whether the credential is manually disabled, needs reauth, or is cooling down.
3. Run [Account Inspection](./codex-inspection.md) and review provider, workspace, billing, and authentication evidence.
4. Check [Account Action Queue](./account-actions.md) for pending candidates.
5. If quota is unavailable, confirm whether the provider supports active lookup or only passive Header observation.

Use [Usage Analytics](./usage-analytics.md) for cost breakdowns; cost is not part of credential management.

## Security notes

Credential files contain sensitive data. Do not share full JSON, OAuth tokens, API keys, Management Keys, `Set-Cookie`, or unredacted Authorization Headers. For troubleshooting, share sanitized request summaries, account-state screenshots, and log timestamps.
