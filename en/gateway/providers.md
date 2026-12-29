# Providers and compatibility reference

To add, edit, or test a model service, go directly to [AI Providers](../manual/ai-providers.md). This page is a reference for how provider families and client interfaces relate.

## Common providers

| Provider type     | Common use                                  | Related pages                               |
| ----------------- | ------------------------------------------- | ------------------------------------------- |
| Codex             | Codex CLI, accounts, and quota              | AI Providers, Accounts, Inspection          |
| Claude            | Claude Code and compatible calls            | AI Providers, Accounts, Monitoring          |
| OpenAI-compatible | Relays, self-hosted, or compatible services | AI Providers, Model Prices, Usage Analytics |
| Gemini / Vertex   | Google models and project credentials       | AI Providers, OAuth, Accounts               |
| xAI / Grok        | API key or OAuth accounts                   | AI Providers, Accounts, Inspection          |

When adding a provider, confirm four things first: base URL, authentication method, model names used by clients, and the account or auth file binding.

## When requests fail

1. Run an available model or key test from AI Providers.
2. Check whether the auth file is disabled or out of quota.
3. Send a low-cost real request.
4. Read the status code and sanitized failure summary in Monitoring.
5. Use Logs only after those checks.

::: details Advanced: compatibility APIs and reverse proxy

Common client interfaces include:

- `/v1/...` for OpenAI-compatible clients.
- `/v1beta/...` for Gemini-compatible clients.
- `/backend-api/codex/...` for Codex CLI.
- Provider callback paths for OAuth login.

Routing depends on deployment mode: in **v2 Managed mode**, model requests go through CPAMP Ingress (`:18317<inference-prefix>`, or via a reverse proxy forwarding that prefix unchanged to `:18317`) rather than exposing internal `8317`; in **v2 External mode** and **1.x Legacy**, model requests go directly to CPA rather than CPAMP. For same-domain routing, see [Reverse Proxy](../deployment/reverse-proxy.md).

Model prices affect CPAMP local cost estimates only. They do not change CPA routing or provider billing.

:::
