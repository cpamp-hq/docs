---
title: AI provider management
description: Manage Gemini, Codex, Claude, Vertex, xAI, and OpenAI-compatible CPA providers with priorities, weights, models, proxies, headers, and key testing.
---

# AI provider management

The AI Providers page controls how CPA routes client requests to upstream model services. These are CPA provider settings, not the CPAMP admin login or CPA Management Key.

Open the [AI Providers Demo](https://cpamp-demo.seakee.dev/v2/ai-providers) to inspect fictional configuration without contacting a real provider.

## Most common workflow

1. Select Add and choose a provider type.
2. Enter the base URL and credential, or choose the related OAuth / Auth File flow.
3. Enter model names or aliases that clients should use.
4. Save and run an available model or key test.
5. Send a low-cost real request and confirm it in [Monitoring](./monitoring.md).

## Supported configuration types

- Gemini / AI Studio
- Codex API Key
- Claude API Key
- Vertex
- xAI API Key
- OpenAI-compatible
- Other compatible configuration exposed by the current CPA version

Fields vary by provider, but they generally cover the base URL, credential, models, headers, proxy, priority, weight, and enabled state.

## Add or edit a provider

1. Select the provider type.
2. Enter the base URL and API key, or use the matching OAuth/Auth File workflow.
3. Use a clear name; when binding an auth file, keep the account identifier `auth_index` stable.
4. Configure model lists, aliases, exclusions, and provider-specific options.
5. Save, then run a low-cost key test or real request.
6. Confirm the provider, model, and account in [Monitoring](./monitoring.md).

OpenAI-compatible upstreams can operate without an API key. Keyless entries loaded from CPA are preserved. Clearing a previously non-empty key removes that entry even if its proxy or weight (including `0`) remains; it does not automatically convert the entry to keyless. To add a keyless entry with a proxy or weight, add a new row and leave its key empty. Completely blank new rows are not saved. Deleting, clearing, or reordering mixed entries keeps the remaining entries' connection-pool and other configuration associated with their original entries.

## Choose a proxy from the directory (experimental)

If the **Proxy Directory** experiment is available in the Full Web Console, turn it on under **Labs → Labs Settings**, then add your proxies under **Labs → Proxy Directory**. Paste a complete URL or enter the fields separately. Supported protocols are `http`, `https`, `socks5`, and `socks5h`; specify a port for each.

In the gateway, Claude, Codex, Gemini, Vertex, OpenAI-compatible, and credential proxy fields, you can type a value, choose a directory entry, or select `direct` to connect without a proxy. You can also clear provider and credential overrides to follow the global proxy. The directory stores proxy credentials encrypted. Entries with inline credentials can be selected for providers and credentials, but not for the global gateway.

Choosing a proxy copies its current value into the form; save the form to apply it. Editing, disabling, or deleting a directory entry, or turning off the experiment, does not change existing configurations. The manual connectivity test checks only the handshake with a public proxy endpoint. It does not contact an upstream site or prove model availability.

![Example: the global gateway picker shows authenticated entries as unavailable](../../images/proxy-directory-gateway-picker.png)

![Example: the Proxy Directory page in the desktop Light theme](../../images/proxy-directory-light.png)

## xAI API keys

The panel manages CPA `xai-api-key` entries, including:

- API key, base URL, proxy, and custom headers.
- Models, aliases, prefixes, and excluded models.
- Provider priority, weight, and enabled state.
- Provider test actions for credential and model access.

An xAI API key is different from an xAI/Grok OAuth credential. See [OAuth Login](./oauth.md), [Accounts](./accounts.md), and [Account Inspection](./codex-inspection.md) for OAuth, billing evidence, and account health.

## Priority, weight, and concurrent saves

Provider priority can be edited directly in the table. It affects routing order supported by CPA; it is not a health or cost priority.

With `weighted-round-robin`, CPA first selects the highest currently available priority tier, then distributes requests by credential weight inside that tier. A credential with a larger weight cannot cross into a higher priority tier. An omitted weight defaults to `1`, the maximum is `1,000,000`, and a non-positive value excludes the credential while weighted round robin is active. Clearing the input removes the explicit weight and restores the default.

Weights take effect only when Weighted Round Robin is enabled in Configuration and the CPA version supports weighted routing. Older CPA versions may ignore or reject the new strategy and weight fields.

CPAMP uses targeted update APIs where available and refreshes configuration caches after saves. Reload before editing if another browser or process may have changed the same configuration.

## Model and key testing

- Model discovery uses the provider base URL, API key, headers, and proxy.
- When upstream `/models` discovery succeeds with a non-empty list, the panel highlights configured models not returned in that upstream list; you can select individual entries or select all to remove stale models from the draft in one click while preserving aliases and modality settings on all remaining models, then save to apply (if upstream does not confirm list completeness, verify the models are truly retired before removing them).
- OpenAI-compatible, Codex, Claude, and xAI entries can expose key or model testing depending on the current panel and CPA capability.
- A successful test proves only that test request; it does not guarantee every model, region, account state, or future quota window.
- Inspect failures only in the authenticated local panel. Never paste API keys or raw credentials into an issue.

## Verify after saving

1. Send a low-cost real request.
2. Confirm provider, model, account, and status in Monitoring.
3. If cost is missing, check [Model Prices](./model-prices.md).
4. For credential or quota failures, check [Accounts](./accounts.md) and the [Account Action Queue](./account-actions.md).
5. If no event appears, troubleshoot collection before repeatedly changing the provider.

## Configuration boundaries

- Provider configuration controls CPA upstream requests, not CPAMP authentication.
- Client aliases, provider model names, and price-table names may differ and require separate mapping.
- Do not mix CPA Management Keys, CPAMP Admin Keys, and ordinary model API keys.
- Provider support depends on the current CPA version; older versions may ignore or reject newer fields.
