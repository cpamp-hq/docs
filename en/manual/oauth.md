# OAuth login

OAuth Login adds or reauthorizes accounts. It answers "how do I get a usable credential saved?" Account enablement, batch maintenance, and status decisions belong in [Accounts](./accounts.md).

Open the [OAuth Login Demo](https://cpamp-demo.seakee.dev/oauth) to inspect fictional login entries, remote callback handling, and Vertex import controls without starting a real authorization.

## Available entries

The page shows login methods based on CPA and plugin capabilities. Common entries include:

- **Codex**
- **Claude**
- **Antigravity**
- **Kimi (`kimi.com`)**
- **Kimi (`kimi.ai`)**
- **xAI**
- **Devin**
- **Muse (Meta)**
- **Vertex JSON Login** (upload a Google service account JSON to `auth-dir/vertex-<project>.json`)
- **Bind SIWC** (bind SIWC to a Codex credential)
- **Plugin-provided OAuth**

Some entries appear only when the runtime supports them. If an entry is missing, check CPA version, plugin status, and configuration.

Plugin-provided OAuth entries appear alongside built-in providers in the unified OAuth & Device Code grid with an extension badge: when a plugin declares an Extension Manifest on `CPA >= v8.1.29`, its card reflects manifest `flow` (`browser` / `device`), `region`, dark-mode `logoDark`, and localized callback hints/placeholders, while unmodified legacy plugins still work seamlessly; active OAuth attempts are scoped to the live plugin instance identity (auto-canceling on disable, fuse, upgrade, or revocation), and re-authentication launched from Accounts only auto-opens after `sessionStorage` single-use verification (navigating safely to `/oauth` when multiple entries or plugins match). See [Same-Origin Plugin UI & Trust Boundary](./plugins.md#same-origin-plugin-ui-trust-boundary) and [Third-party plugin development](../reference/plugin-development.md) for the trust model and manifest contract.

## Standard flow

1. Click the provider login button.
2. Complete login and authorization in the provider page.
3. Wait for the panel to poll auth state.
4. After success, open Accounts and confirm the credential was saved.
5. Send one low-cost request and confirm it in [Monitoring](./monitoring.md).

OAuth success does not guarantee request success. After saving, still check provider configuration, auth-file binding, model rules, and quota state.

## Remote browser callback

If CPAMP runs on a remote server, the provider may redirect to `http://localhost:...`. In that case:

1. Copy the full callback URL from the browser address bar.
2. Paste it into the callback URL field.
3. Submit it and wait for auth state to update.
4. If the page reports an upgrade or API issue, check CPA version and management API availability.

Paste the full callback URL. Do not manually extract `code` or `state`; that can break state matching.

## Vertex credential import

Vertex usually requires a service-account file and a location. After import, check the returned project, email, location, and file name.

If import succeeds but requests fail, check both [AI Providers](./ai-providers.md) for Vertex routing and Accounts for project ID.

## Reauthorize

Reauthorize when:

- Accounts says the credential needs login again.
- Monitoring shows `token_revoked`, `invalidated oauth token`, or a similar summary.
- Codex Inspection recommends reauth.
- The upstream account password, organization, or authorization scope changed.

After reauth, do not immediately delete old files. Confirm the new file works first, then clean up accounts that are clearly invalid.

## Security notes

Authorization links, callback URLs, and auth files can contain sensitive data. Do not paste full values into public issues or chats. For troubleshooting, describe the stage and share sanitized errors.
