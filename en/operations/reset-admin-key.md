# Reset Admin Key

Use `reset-admin-key` while the service is stopped when you need to replace Manager's administrator login credential. The command updates only `settings.admin_credential_v1` (salt and HMAC digest) in SQLite. It cannot recover a lost `/data/data.key`, does not modify `/data/runtime` or `/data/runtime-secret/token`, and does not rotate the CPA Management Key / Client Keys, claim a Fresh installation, or finish an incomplete upgrade. For first installation use [Host Initialize and Handoff](../deployment/docker.md); for upgrade refusals follow [Upgrade and Rollback](./update.md) (starting from `v1.14.10` is recommended, and supported `v1.14.x` schemas/profiles must pass offline preflight; v2 supports CPA v8 only: current `v2` Embedded pins `v8.1.29` while historical `v2.0.0-beta.1` / `beta.2` pinned `v8.0.55` and `v2.0.0-beta.3`–`v2.0.0-beta.7` pinned `v8.1.12`, External requires CPA v8 at `v8.0.55` or newer with qualification, and Managed upgrade sources must also already run CPA v8).

## Before you run it

1. Stop the entire v2 service (`docker compose stop` for Docker; for Native packages, stop the complete launcher / `systemd` unit with `sudo systemctl stop cpamp.service` on Linux, `./cpampctl stop` or unload the LaunchAgent on macOS, or `.\cpampctl.ps1 stop` on Windows) so the SQLite process lock is released.
2. Back up the single `/data` volume (Manager's `usage.sqlite`, WAL/SHM, `data.key`, and `usage-archives/` when present, plus Embedded `/data/runtime` and `/data/runtime-secret/token`) following [Backup and Restore](./backup.md).
3. Never delete volumes, `usage.sqlite.manager.lock`, or installation records.
4. If Fresh setup has not yet accepted an initial Admin Key, do not run `reset-admin-key`; use `initialize` to obtain another Handoff and continue the wizard. Reset does not update Fresh's `AdminInitialized` state, so writing a credential early makes Fresh state inconsistent.
5. If startup config sets `CPAMP_ADMIN_KEY` or `CPAMP_ADMIN_KEY_FILE`, update it to the reset key or remove that startup setting before restarting. A Fresh instance with a startup key differing from the database reports `Fresh authority conflict` and stays unready; it **does not overwrite the database**. An instance upgraded from 1.x retains the existing database credential, which startup environment settings do not overwrite either.

## Docker Compose (single image)

Run in the existing Compose project with its digest-pinned `seakee/cpamp:<tag>@sha256:<digest>` image. For [host bind storage](../deployment/host-bind-storage.md), pass the original Compose files, project name, env file, and handoff override (if any) on each invocation below.

```bash
docker compose stop
docker compose run --rm --no-deps -u 10002:10002 --entrypoint cpamp \
  cpamp reset-admin-key --db-path /data/usage.sqlite
```

`-u 10002:10002 --entrypoint cpamp` invokes the CLI directly as the unprivileged Manager identity (`10002:10002`), avoiding starting the PID 1 launcher and keeping SQLite, WAL, and lock-file ownership on `10002:10002` rather than `0:0`. When no key flag is supplied, a random key is printed once:

```text
CPAMP admin key reset.
New admin key: cpamp_...
Save this value now. It will not be shown again.
```

Save the key immediately and keep terminal output out of public logs or chat transcripts. Restart only after the command succeeds and startup credentials have been aligned as described above, then confirm the CPA connection. Completed v2 Fresh and upgraded instances both open at their committed Control Base Path (for example `https://<host>/<control-prefix>`, with existing `/console` deployments keeping `/console`; neither uses `/management.html` or `/`).

```bash
docker compose up -d
```

## Provide a specific Admin Key (`--admin-key-file`)

To set a chosen key explicitly, pass `--admin-key-file` (cannot be combined with `--admin-key`, and keeps plaintext out of shell history). Because the one-shot Docker container runs as `10002:10002`, make the temporary host file readable by UID `10002` and mount it read-only:

```bash
sudo install -m 0400 -o 10002 -g 10002 /dev/null /srv/new-cpamp-admin-key.txt
sudo sh -c "printf '%s\n' 'replace-with-a-long-random-admin-key' > /srv/new-cpamp-admin-key.txt"
docker compose stop
docker compose run --rm --no-deps -u 10002:10002 --entrypoint cpamp \
  -v /srv/new-cpamp-admin-key.txt:/run/secrets/new_admin_key:ro \
  cpamp reset-admin-key \
  --db-path /data/usage.sqlite \
  --admin-key-file /run/secrets/new_admin_key
docker compose up -d
```

When a key is provided, only its digest is stored and the plaintext is never echoed (`Use the provided admin key to log in after restarting Manager Server.`). Remove `/srv/new-cpamp-admin-key.txt` after verifying console login and the CPA connection.

## Native packages (Linux / macOS / Windows)

Back up `data/` first, stop the full service, run `reset-admin-key` from the extracted package root, record the new key (aligning any `CPAMP_ADMIN_KEY*` startup setting), and start the original service again to verify login rather than rerunning `initialize`.

Linux (`linux/amd64` and `linux/arm64`, `systemd`):

```bash
sudo systemctl stop cpamp.service
sudo ./bin/cpamp reset-admin-key --db-path "$PWD/data/usage.sqlite"
sudo systemctl start cpamp.service
```

With `--admin-key-file`, pass a restricted private host file before starting `cpamp.service`.

- **macOS (`darwin/amd64`, `darwin/arm64`)**: single-user non-root runtime (no `sudo` required). From the extracted package root, run `./cpampctl stop` (or unload the LaunchAgent if installed via `cpampctl install`), run `./bin/cpamp reset-admin-key --db-path ./data/usage.sqlite` (optionally with `--admin-key-file <path>`), save the key, and run `./cpampctl start` (or reload the LaunchAgent).
- **Windows (`windows/amd64`, `windows/arm64`)**: single-user runtime. From the extracted package root in PowerShell, run `.\cpampctl.ps1 stop`, run `.\bin\cpamp.exe reset-admin-key --db-path .\data\usage.sqlite` (optionally with `--admin-key-file <path>`), save the key, and run `.\cpampctl.ps1 start`.

::: details Advanced: command internals
`cpamp reset-admin-key` (alias `reset-admin-password`) acquires the exclusive process lock, verifies that the target file exists, is non-empty, and contains the `settings` and `usage_events` tables, and writes a new salted HMAC credential to `settings.admin_credential_v1` (preserving an existing `CreatedAtMS` and updating `RotatedAtMS`). It does not start the HTTP server, collector, or background workers, and does not read `data.key` or `/data/runtime-secret/token`.
:::

## Troubleshooting

- `acquire admin reset lock; stop Manager Server and retry`: the service is still running or another process holds the lock. Confirm `docker compose stop`, `systemctl stop`, `./cpampctl stop`, or `.\cpampctl.ps1 stop` finished; never delete lock files manually.
- `SQLite database not found at ...` / `is empty` / `does not look like a CPAMP Manager Server database`: `--db-path` points to the wrong path or a newly created empty volume. Leave services stopped and inspect the actual volume mapping.
- The generated key was not saved: run the same command again while the service remains stopped to generate a fresh random key.

## 1.x Legacy (before upgrading)

1.x (`maint/1.14`) deployments (`docker-compose.manager.yml`, `install-cpamp.sh` with `CPAMP_OPERATION=repair`, or multi-platform 1.x native binaries) use a different recovery procedure; see the archived 1.x docs at [Reset Admin Key (1.x Legacy)](https://cpamp-docs.seakee.dev/v1/en/operations/reset-admin-key.html).
