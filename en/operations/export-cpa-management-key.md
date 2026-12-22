# Export CPA Management Key

Use the offline CLI command `cpamp export-cpa-management-key` when you need the built-in Managed CPA's Management Key for disaster recovery, troubleshooting, data migration, or exiting CPAMP management.

This command applies only to **v2 Managed (built-in CPA)** deployments (Fresh **New Managed**, Fresh **Adopt**, and verified completed **1.x-to-v2 Upgrade Managed**). It runs offline in read-only mode after the service is stopped. CPAMP never exposes a reversibly decrypted CPA Management Key over any HTTP API, Web UI, log, or debug endpoint.

## Supported scope and exclusions

| Scenario / mode | Supported | Notes |
| --- | --- | --- |
| Fresh **New Managed** (committed) | Yes | Reads the built-in CPA Management Key from encrypted local storage |
| Fresh **Adopt** (committed) | Yes | Exports only the Manager-owned destination CPA Management Key, never the old source CPA key |
| 1.x → v2 **Upgrade Managed** (verified complete) | Yes | Verifies `upgrade_operations`, `upgrade_cpa_import_destination_v1`, and `manager_config_v1` consistency before exporting |
| **External CPA** mode (Fresh or Upgrade) | No | The operator manages the external CPA key outside CPAMP; the command refuses with a non-zero exit code |
| Uninitialized / uncommitted / incomplete upgrade / corrupted store | No | Strictly fail-closed; never guesses, repairs in place, or generates a new `data.key` |

## Before you run it

1. **Stop the entire v2 service first**: run `docker compose stop` (for Native packages, run `sudo systemctl stop cpamp.service` on Linux, `./cpampctl stop` or unload the LaunchAgent on macOS, or `.\cpampctl.ps1 stop` on Windows) so the Manager process lock is released. While the service is active, the command detects the held lock and refuses to export.
2. **Ensure the decryption key is available**: the command needs the matching `data.key` file (by default `/data/data.key` beside the database) or the same environment variable used at runtime (`CPAMP_DATA_KEY` / `CPAMP_DATA_KEY_FILE` / `CPAMP_DATA_KEY_PATH` and legacy `CPA_MANAGER_*` aliases). Passing `--data-key-path` explicitly takes precedence over environment variables. If `data.key` is missing, the command fails closed and **never** generates a replacement key.
3. **Prepare a controlled private output directory**: prefer `--output` into a private host directory outside `/data` that is not included in automated backups or shared mounts; avoid writing inside `/data`, repositories, or shared temporary folders.
4. **Never delete locks manually**: do not remove `usage.sqlite.manager.lock`, WAL/SHM files, or installation records.

## Output modes (choose exactly one)

The command refuses to print a plaintext key to stdout by default. You must pass exactly one of the two mutually exclusive output flags:

| Flag | Purpose | Behavior and guards |
| --- | --- | --- |
| `--output <path>` (recommended) | Write to a private file | Atomically creates a new `0600` file (any missing parent directories are created as `0700`); refuses existing files, symlinks, hard links, directories, and FIFOs/special files; prints only non-secret confirmation to stdout |
| `--stdout` | Write to standard output | Writes only the raw key (`<key>\n`) to stdout for scripts, pipes, or secure terminals; never mixes extra notices into stdout, and sends errors strictly to stderr |

Common optional flags:

- `--db-path <path>`: SQLite database path (defaults via `USAGE_DB_PATH`, `config.json`, or `<USAGE_DATA_DIR>/usage.sqlite`, which is `/data/usage.sqlite` in Docker).
- `--data-key-path <path>`: explicit `data.key` path (overrides environment variables; when omitted and `--db-path` is passed without data-key env vars, defaults to `<db-dir>/data.key`).

## Docker deployment (named volume `cpamp-data`)

Run from the existing `docker-compose.yml` directory and Compose project with the digest-pinned image (avoid running plain `docker run -v cpamp-data:/data`, which can create an empty volume).

### Option 1: Export to a private file (`--output`, recommended)

Create a controlled private host directory outside `/data` and backup directories, owned by the unprivileged Manager UID/GID `10002:10002`:

```bash
sudo install -d -m 0700 -o 10002 -g 10002 /srv/cpamp-export
docker compose stop
docker compose run --rm --no-deps -u 10002:10002 --entrypoint cpamp \
  -v /srv/cpamp-export:/export \
  cpamp export-cpa-management-key \
  --db-path /data/usage.sqlite \
  --output /export/cpa-management-key.txt
docker compose up -d
```

After completion, `/srv/cpamp-export/cpa-management-key.txt` on the host has mode `0600` (owner `10002:10002`) and contains only the single-line plaintext CPA Management Key. Clean it up immediately after use:

```bash
sudo rm -f /srv/cpamp-export/cpa-management-key.txt
sudo rmdir /srv/cpamp-export
```

### Option 2: Print raw key only to standard output (`--stdout`)

Useful when capturing the key directly in a controlled terminal or local pipeline (for example into a password manager). Keep output out of shell history, screen recordings, and shared/CI logs:

```bash
docker compose stop
docker compose run --rm --no-deps -u 10002:10002 --entrypoint cpamp \
  cpamp export-cpa-management-key --db-path /data/usage.sqlite --stdout
docker compose up -d
```

With standalone `docker run` (first inspect `.Mounts` via `docker inspect` to confirm the real volume name), you can also mount `/data` read-only (`:ro`) during offline export:

```bash
docker stop <container-name>
docker run --rm --network none -u 10002:10002 --entrypoint cpamp \
  -v <actual-data-volume>:/data:ro \
  -v /srv/cpamp-export:/export \
  seakee/cpamp:<tag>@sha256:<digest> \
  export-cpa-management-key --output /export/cpa-management-key.txt
docker start <container-name>
```

## Docker host bind storage

When using [host bind storage](../deployment/host-bind-storage.md), pass the original deployment's `-f docker-compose.bind.yml`, `--env-file`, project name, and any override files on every `docker compose` command, and place the export directory outside `CPAMP_DATA_DIR`:

```bash
sudo install -d -m 0700 -o 10002 -g 10002 /srv/cpamp-export
docker compose -f docker-compose.bind.yml --env-file .env.bind stop
docker compose -f docker-compose.bind.yml --env-file .env.bind \
  run --rm --no-deps -u 10002:10002 --entrypoint cpamp \
  -v /srv/cpamp-export:/export \
  cpamp export-cpa-management-key \
  --db-path /data/usage.sqlite \
  --output /export/cpa-management-key.txt
docker compose -f docker-compose.bind.yml --env-file .env.bind up -d
```

## Native packages (Linux / macOS / Windows)

On Linux (`linux/amd64` / `linux/arm64`, `systemd`), stop the complete launcher / `systemd` service (`sudo systemctl stop cpamp.service`) first, run from the extracted package root into a private directory outside `data/`, and restart afterward (`sudo systemctl start cpamp.service`):

```bash
sudo install -d -m 0700 /root/cpamp-export
sudo ./bin/cpamp export-cpa-management-key \
  --db-path "$PWD/data/usage.sqlite" \
  --output /root/cpamp-export/cpa-management-key.txt
```

- **macOS (`darwin/amd64`, `darwin/arm64`)**: single-user non-root runtime (no `sudo` required). From the extracted package root, run `./cpampctl stop` (or unload the LaunchAgent if installed via `cpampctl install`), export to a private directory outside `data/` (for example `install -d -m 0700 "$HOME/cpamp-export"` then `./bin/cpamp export-cpa-management-key --db-path "$PWD/data/usage.sqlite" --output "$HOME/cpamp-export/cpa-management-key.txt"`, or pass `--stdout`), then run `./cpampctl start` (or reload the LaunchAgent).
- **Windows (`windows/amd64`, `windows/arm64`)**: single-user runtime. From the extracted package root in PowerShell, run `.\cpampctl.ps1 stop`, export to a private path outside `data\` (for example `.\bin\cpamp.exe export-cpa-management-key --db-path .\data\usage.sqlite --output "$env:LOCALAPPDATA\cpamp-export\cpa-management-key.txt"`, or pass `--stdout`), then run `.\cpampctl.ps1 start`.

If the data key is stored outside the default `data/data.key` (`data\data.key` on Windows) path or provided via environment variables, pass `--data-key-path /path/to/data.key` or set `CPAMP_DATA_KEY` / `CPAMP_DATA_KEY_FILE` / `CPAMP_DATA_KEY_PATH` in the environment. Delete the exported plaintext file promptly after restarting the service.

## Security precautions

::: warning Protect and clean up the exported key promptly
- **Keep exports isolated**: write the exported file to a controlled private directory (such as a dedicated `0700` directory), never into `/data`, directories captured by [full offline backups](./backup.md) or automated sync tools, or multi-user shared folders; if the output target lies inside the data or `data.key` directory, the command prints an extra warning on stderr.
- **Delete after use**: remove the plaintext export file immediately after disaster recovery, troubleshooting, or migration (or move it into a password manager / secret vault).
- **Avoid accidental leaks**: do not paste `--stdout` output into tickets, chat logs, public logs, or terminal recordings, and avoid passing secrets as command-line arguments.
- **Keep key roles separate**: the CPA Management Key manages the CPA gateway directly (`/v8/management/*`); do not confuse it with the CPAMP Admin Key or client inference Client Keys — see [How CPAMP works with CPA](../guide/runtime-model.md).
:::

::: details Advanced: command internals and read-only guarantees
`cpamp export-cpa-management-key` executes in strict read-only order without mutating the source database:

1. Validates mutually exclusive `--output` / `--stdout` flags and pre-checks the output target (refusing existing files, symlinks, hard links, directories, and special files).
2. Acquires the exclusive Manager process lock on `<db-path>.manager.lock`: when the lock marker already exists (standard stopped deployments), it locks through a read-only descriptor so `:ro` mounts work with zero writes to `/data`; when a standalone restored snapshot directory lacks `.manager.lock`, it falls back to creating `.manager.lock` on writable storage to fence concurrent Manager startup (and fails closed with a read-only lock classification on read-only storage). Lock contention, permission errors, symlink/hardlink violations, read-only filesystems, and unsupported locking are classified distinctly.
3. Reads SQLite via an isolated read-only snapshot: when no non-empty WAL exists, opens directly with `mode=ro&immutable=1` and `PRAGMA query_only=ON`; when uncheckpointed `-wal` frames exist, verifies digests and copies into a private `0700` temporary directory to replay read-only, never running migrations or modifying `usage.sqlite`, `-wal`, `-shm`, or `data.key`.
4. Verifies Managed installation identity and cross-record consistency (Fresh `NewManaged` / `AdoptExisting` checks `DestinationConnectionIdentity` against `manager_config_v1`; completed Managed Upgrades cross-check `upgrade_operations`, `upgrade_cpa_import_destination_v1`, optional legacy `upgrade_cpa_destination`, `manager_config_v1`, and `setup` authority), validates the `enc:v1:...` ciphertext envelope before loading the existing `data.key` and verifying the decrypted key format.
5. Re-verifies snapshot stability and active process lock before atomically publishing the `0600` file (no overwrite) or emitting the raw key to stdout.
:::

## Troubleshooting

- `stop Manager Server and retry`: Manager Server is still running and holds `.manager.lock`. Verify `docker compose stop`, `systemctl stop`, `./cpampctl stop`, or `.\cpampctl.ps1 stop` has finished; never delete lock files manually.
- `permission denied` / `symlink, hardlink, or regular-file validation` / `the data filesystem is read-only`: indicates mismatched UID permissions (use `-u 10002:10002` in Docker), an invalid symlink/hardlink on the database or lock file, or a missing `.manager.lock` on a read-only filesystem. These faults are classified accurately rather than misreported as a running service.
- `only supports Managed (built-in CPA) installations`: the database is in **External CPA** mode; CPAMP does not own that CPA instance, so use your external CPA's own Management Key directly.
- `data key file not found` / `decrypt Managed CPA management key`: `data.key` is missing, points to the wrong path, or does not match `usage.sqlite`. Verify the paired `data.key` or `CPAMP_DATA_KEY*` env var; if `data.key` was lost, restore from a complete backup per [Backup and restore](./backup.md).
- `output file ... already exists; refusing to overwrite`: the target path already exists as a file, link, or directory; choose a fresh path or remove the old file before retrying.
