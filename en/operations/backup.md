# Backup and restore

CPAMP keeps request history, configuration, and encrypted credentials on the host. The common mistake is backing up only `usage.sqlite` and missing WAL/SHM files, `data.key`, or secret files in the install directory.

## Persistent layout and required backup set

All Docker v2 persistent state lives under `/data` in the container. The default is the `cpamp-data` named volume; [single-directory host bind storage](../deployment/host-bind-storage.md) is optional. Backups do not replace [upgrade preflight and reconciliation](./update.md) for 1.x sources. Back up this complete set:

`cpamp-data` is a Compose logical volume key, not a fixed Docker volume name. Without an explicit name override, Docker uses `<project>_cpamp-data`. The commands below reuse the same Compose project to avoid creating an empty volume with plain `docker run -v cpamp-data:/data`; inspect the running container's actual `.Mounts` with `docker inspect` before mounting a volume directly.

- **Manager state (`10002:10002`)**: `/data/usage.sqlite`, `/data/usage.sqlite-wal`, `/data/usage.sqlite-shm`, `/data/usage.sqlite-journal` when present, `/data/usage.sqlite.manager.lock`, `/data/data.key` (`0600`), `/data/usage-archives/` when present (including raw request archives and manifests; SQLite alone is insufficient), automatic slot/schema snapshot directories under `/data/backups/` when present, and `/data/upgrade-backup/` when upgraded from 1.x.
- **Embedded Runtime and control-plane slot state (`/data/runtime`, root `0:0`)**: `/data/runtime/.cpamp-v8-bootstrap` (`0:0`), `/data/runtime/cpamp/` when present (`0:0`, holding Ed25519-verified control-plane `slots/<ver>/` and `slot-state.json`), `/data/runtime/supervisor/` (`0:10001`, including `operations.sqlite`, WAL/SHM, Managed `destination/`, verified CPA artifacts under `artifacts/cpa/`, and `active/cpa/selection-provenance.json`), and `/data/runtime/gateway/` (`10001:10001`, including `config.yaml`, singular `auth/`, `logs/`, and `plugins/` when present). Copying CPA `config.yaml` alone is insufficient.
- **Runtime transport secret (`0:10002`)**: `/data/runtime-secret/token` (`0640`).
- **Deployment configuration**: the digest-pinned `docker-compose.yml` (`seakee/cpamp:<tag>@sha256:<digest>`), `CPAMP_PUBLIC_ORIGIN`, custom environment settings, and reverse-proxy configuration. Encrypt backup archives and restrict access.

## Why data.key is required

CPA Management Keys stored by Manager are encrypted with `data.key` before being written to SQLite:

- If only `usage.sqlite` leaks, the plaintext CPA Management Key cannot be read directly.
- If both `usage.sqlite` and `data.key` leak, the stored key can be decrypted, so treat backup archives as secrets.
- If `data.key` is lost, the encrypted CPA connection key cannot be recovered, and resetting the CPAMP Admin Key cannot repair a missing `data.key`.
- On v2 Managed (built-in CPA) deployments, as long as `usage.sqlite` and `data.key` are preserved together, you can recover the built-in CPA Management Key offline while stopped via [Export CPA Management Key](./export-cpa-management-key.md).

## Full offline Docker backup

From the `docker-compose.yml` directory and the same project, run the following complete subshell block as one operation. `docker compose stop` drains and stops all in-container processes within `stop_grace_period: 150s` (at least `CPAMP_DRAIN_TIMEOUT` + `60s`); `mktemp -d` creates a private unique directory, container-side `-u 0:0` with `--numeric-owner` preserves all numeric UIDs/GIDs and permissions inside `/data`, `set -C` refuses existing archive destinations, and `set -eu` stops on any failure without restarting services. Record the printed backup path:

```bash
(
  set -eu
  umask 077
  BACKUP_DIR="$(mktemp -d "$PWD/cpampd-backup.XXXXXX")"
  printf 'Backup directory: %s\n' "$BACKUP_DIR"
  docker compose stop
  docker compose run --rm --no-deps -u 0:0 \
    -v "$BACKUP_DIR":/backup --entrypoint sh cpamp -ec '
      set -C
      tar --numeric-owner -czpf - -C /data . > /backup/cpamp-data.tgz
      gzip -t /backup/cpamp-data.tgz
      tar -tzf /backup/cpamp-data.tgz > /dev/null
    '
  docker compose up -d
)
```

The final `up -d` runs only after the archive write, gzip integrity check, and tar directory read all succeed. On any failure, retain the directory/error, leave services stopped, resolve the cause, and use a fresh backup directory rather than overwriting a partial archive. The commands reuse the Digest-pinned single image; no other process may write the original volume while offline.

For bind storage, use the original deployment’s `-f docker-compose.bind.yml`, `--env-file`, project name, and handoff override (if any) with every `docker compose` command above. Alternatively, stop all writers and archive the entire `CPAMP_DATA_DIR` directly on the Docker host. Preserve hidden files, including `.cpamp-storage-id`, numeric UID/GID, and permissions; save the Compose configuration and its matching env file separately. Do not copy individual SQLite files while the service is running.


## Restore into a new volume proven empty

Prepare the backup's `docker-compose.yml` (retaining the same digest-pinned image) and restore the saved public origin/environment without changing the original volume. Replace `BACKUP_DIR` below with the actual absolute directory of a successful backup. Other `RESTORE_*` variables are local shell/Compose override values, not new CPAMP settings. The script first generates and validates a legal restore project name, the merged Compose configuration, and the new volume name. Only after those checks pass does it stop the original project, create one new `cpamp-data` volume, bind it explicitly through the override, verify `/data` is empty, and extract with numeric ownership preserved. Do not delete the original project's volume to make it empty.

```bash
(
  set -eu
  umask 077
  BACKUP_DIR='/absolute/path/to/successful/cpampd-backup.XXXXXX'
  test -d "$BACKUP_DIR"
  RESTORE_DIR="$(mktemp -d "$PWD/cpampd-restore.XXXXXX")"
  RESTORE_PROJECT="$(basename "$RESTORE_DIR" | tr '[:upper:].' '[:lower:]-')"
  case "$RESTORE_PROJECT" in
    ''|[!a-z0-9]*|*[!a-z0-9_-]*)
      printf 'Invalid restore project name: %s\n' "$RESTORE_PROJECT" >&2
      exit 1 ;;
  esac
  RESTORE_DATA_VOLUME="$RESTORE_PROJECT-data"
  printf 'Restore project: %s\nRestore directory: %s\n' "$RESTORE_PROJECT" "$RESTORE_DIR"
  cat > "$RESTORE_DIR/volumes.yml" <<YAML
volumes:
  cpamp-data:
    external: true
    name: "$RESTORE_DATA_VOLUME"
YAML
  restore_compose() {
    docker compose -p "$RESTORE_PROJECT" -f docker-compose.yml \
      -f "$RESTORE_DIR/volumes.yml" "$@"
  }
  restore_compose config > /dev/null
  if docker volume inspect "$RESTORE_DATA_VOLUME" > /dev/null 2>&1; then
    printf 'Refusing existing volume: %s\n' "$RESTORE_DATA_VOLUME" >&2
    exit 1
  fi
  docker compose stop
  docker volume create "$RESTORE_DATA_VOLUME"
  restore_compose run --rm --no-deps -u 0:0 --entrypoint sh cpamp -ec '
    entries="$(find /data -mindepth 1 -maxdepth 1 -print -quit)"
    test -z "$entries"
  '
  restore_compose run --rm --no-deps -u 0:0 -v "$BACKUP_DIR":/backup:ro \
    --entrypoint sh cpamp -ec '
      gzip -t /backup/cpamp-data.tgz
      tar -tzf /backup/cpamp-data.tgz > /dev/null
    '
  restore_compose run --rm --no-deps -u 0:0 -v "$BACKUP_DIR":/backup:ro \
    --entrypoint tar cpamp --numeric-owner -xzpf /backup/cpamp-data.tgz -C /data
  restore_compose up -d
)
```

The restore project starts only after the empty-volume check, archive validation, and extraction succeed. On failure, do not start it; retain the original volume and restore records, then retry with another new empty volume. Keep the printed restore project name and `volumes.yml`, always using the same `-p` and both `-f` arguments to manage this instance. Original-project commands address the original volume, not the restored one. Both projects cannot publish the same host port simultaneously.

Preserve archived numeric owners, permissions, and directory isolation (`/data/runtime` root `0:0`, Manager files `10002:10002`, Gateway `10001:10001`); never run `chown -R` across `/data` to a single UID. Verify Admin login, CPA connection, Client Key, history/coverage, and Gateway; `/health` alone is insufficient. A 1.x rollback uses the original pre-migration 1.x volume, never v2 archives or restored volumes.

## Restore into a new host directory

Stop the original instance but retain its directory. Choose a different, empty directory and verify it with `cpamp-launcher storage-check --require-empty` as described in [host bind preflight](../deployment/host-bind-storage.md), without initializing a new identity. Extract the validated full `/data` archive offline, preserving numeric UID/GID, permissions, and `.cpamp-storage-id`. Point `CPAMP_DATA_DIR` at the restored directory. If identity was pinned, verify the backup’s `CPAMP_STORAGE_ID` using `storage-check --expect-storage-id` before starting. Start with the saved image digest, Compose configuration, and env file; verify login, CPA, history, and Gateway as for a named-volume restore. Do not let the original and restored instances consume the same CPA queue.

## Scope of offline Manager snapshots (`manager-data-snapshot`)

With the service stopped, `manager-data-snapshot` snapshots the database, WAL/SHM, rollback journal, and `data.key`, with an integrity manifest. It **does not include `usage.sqlite.manager.lock`, `usage-archives/`, custom configuration, `/data/runtime`, `/data/runtime-secret`, or external CPA**, so it does not replace a full backup. Fresh's non-empty `usage.sqlite.manager.lock` holds an admission receipt bound to the database identity; never remove it, empty it, or substitute a different installation's file. Restoring only a Manager snapshot into a new directory cannot restore a Fresh instance. For whole-instance recovery, use the same full-volume archive described above to restore that receipt, archive shards, and Runtime state together. The following commands are only offline database snapshots while retaining the original instance's other state. Run from the v2 native package root (the snapshot directory must not already exist):

```bash
sudo ./bin/cpamp manager-data-snapshot create \
  --db-path "$PWD/data/usage.sqlite" --data-key-path "$PWD/data/data.key" \
  --snapshot-dir "$PWD/backup/manager-snapshot"
```

Only when restoring:

```bash
sudo ./bin/cpamp manager-data-snapshot restore \
  --db-path "$PWD/data/usage.sqlite" --data-key-path "$PWD/data/data.key" \
  --snapshot-dir "$PWD/backup/manager-snapshot"
```

A held lock refuses the command: stop the actual service first (on macOS/Windows, omit `sudo`, stop first via `./cpampctl stop` or `.\cpampctl.ps1 stop`, and invoke `./bin/cpamp` or `.\bin\cpamp.exe`). After `docker compose stop`, Docker can run `docker compose run --rm --no-deps -u 10002:10002 -v "$SNAPSHOT_PARENT":/snapshots --entrypoint cpamp cpamp manager-data-snapshot ...` (with a host directory writable by UID `10002`), naming `/data/usage.sqlite`, `/data/data.key`, and a non-existent snapshot subdirectory. A full Native backup/restore also includes the same backup's `data/runtime/` and secrets in `run/`, preserving ownership/permissions.

For External, the operator separately backs up/restores CPA configuration, OAuth credentials, and process state. Manager snapshots do not back up the remote host. Configuration-only export is not a complete v2 upgrade path.

## Automatic pre-upgrade snapshots and manual post-commit restore (`restore-pre-migrate`)

Before activating a signed control-plane slot or running a cross-generation SQLite schema migration, Manager automatically writes a manifest-verified snapshot directory under `<dataDir>/backups/` (`pre-slot-*` via online `VACUUM INTO` before slot activation, and `pre-migrate-gen*` before schema-generation boundaries), capturing `usage.sqlite`, WAL/SHM/journal, `data.key`, and `snapshot-manifest.json`.

Run `restore-pre-migrate` (which requires an explicit `--confirm` flag) only when a slot enters the `recovery_required` lockout state or when an administrator deliberately chooses to **discard business writes recorded after the upgrade committed** and revert the database after stopping the entire stack:

```bash
docker compose stop
docker compose run --rm --no-deps -u 10002:10002 --entrypoint cpamp \
  cpamp restore-pre-migrate --latest --db-path /data/usage.sqlite \
  --data-key-path /data/data.key --confirm
```

For the Linux native package (`linux/amd64` and `linux/arm64`), stop the `systemd` service first (replace `--latest` with `--snapshot-dir <absolute-path>` to target a specific snapshot directory, and start again with `sudo systemctl start cpamp.service` once matched to the database schema generation):

```bash
sudo systemctl stop cpamp.service
sudo ./bin/cpamp restore-pre-migrate --latest \
  --db-path "$PWD/data/usage.sqlite" --data-key-path "$PWD/data/data.key" --confirm
```

- **macOS (`darwin/amd64`, `darwin/arm64`)**: single-user non-root runtime (no `sudo` required). Run `./cpampctl stop` (or unload the LaunchAgent if installed via `cpampctl install`), run `./bin/cpamp restore-pre-migrate --latest --db-path "$PWD/data/usage.sqlite" --data-key-path "$PWD/data/data.key" --confirm` (or `--snapshot-dir <absolute-path>`), and once matched to the database generation start with `./cpampctl start` (or reload the LaunchAgent).
- **Windows (`windows/amd64`, `windows/arm64`)**: single-user runtime. In PowerShell, run `.\cpampctl.ps1 stop`, run `.\bin\cpamp.exe restore-pre-migrate --latest --db-path .\data\usage.sqlite --data-key-path .\data\data.key --confirm` (or `--snapshot-dir <absolute-path>`), and once matched to the database generation start with `.\cpampctl.ps1 start`.

If the reverted upgrade had crossed a SQLite `schema_generation` boundary, switch the container image or native installation back to the matching earlier release before starting the service again; otherwise starting the newer binary will re-apply forward migrations. Like `manager-data-snapshot`, this command covers SQLite and `data.key` only and does not replace a full offline volume backup.

## 1.x Legacy (before upgrading)

Before running an offline upgrade from `v1.14.10` to v2, stop the 1.x service and back up the full 1.x data volume/directory (`usage.sqlite`, WAL/SHM, `data.key`, `usage-archives/` when present, configuration, and `secrets/`). For ongoing 1.x (`maint/1.14`) backup, restore, and offline `store-cpa-connection` procedures, see the archived 1.x docs at [Backup and Restore (1.x Legacy)](https://cpamp-docs.seakee.dev/v1/en/operations/backup.html).
