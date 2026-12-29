# Backup and restore

CPAMP keeps request history, configuration, and encrypted credentials on the host. The common mistake is backing up only `usage.sqlite` and missing WAL/SHM files, `data.key`, or secret files in the install directory.

## Persistent layout, topologies, and required backup set

Confirm which of the three Docker storage topologies your running container actually uses before taking a backup (do not guess from deployment age or image tag):

| Deployment topology | Manager state (`usage.sqlite` / `data.key`) | Selected Runtime root (`R`) | Runtime transport secrets |
| --- | --- | --- | --- |
| Fresh standard named-volume deployment (`docker-compose.yml` / `docker-compose.v2-embedded.yml`) | `/data` (single volume) | `/data/runtime` (same volume) | `/data/runtime-secret` |
| Fresh bind deployment or migrated `--target-data-dir` deployment (`docker-compose.bind.yml`) | `/data` (single host dir) | `/data/runtime` (same dir) | `/data/runtime-secret` |
| Default named-volume `1.x → v2` migration (without `--target-data-dir`) | `/data` (data volume) | `/runtime` (dedicated runtime volume; takes precedence over `/data/runtime`) | `/data/runtime-secret` (still on `/data`) |

Backups do not replace [upgrade preflight and reconciliation](./update.md) for 1.x sources. `cpamp-data` is a Compose logical volume key, not a fixed Docker volume name; without an explicit name override, Docker uses `<project>_cpamp-data`. Single-volume Compose commands below reuse the same Compose project to avoid creating an empty volume with plain `docker run -v cpamp-data:/data`. Before mounting a volume directly or backing up a split-volume upgrade, inspect the running container's actual `.Mounts` with a narrow `docker inspect --format` query (see Step 1 of the split-volume backup section below; avoid raw full `docker inspect` output, which can expose environment variables). Back up this complete set:

- **Manager state (`/data`, dir `0:10002` `01771`, files `10002:10002`)**: `/data/usage.sqlite`, `/data/usage.sqlite-wal`, `/data/usage.sqlite-shm`, `/data/usage.sqlite-journal` when present, `/data/usage.sqlite.manager.lock`, `/data/data.key` (`0600`), `/data/usage-archives/` when present (including raw request archives and manifests; SQLite alone is insufficient), automatic slot/schema snapshot directories under `/data/backups/` when present, and `/data/upgrade-backup/` when upgraded from 1.x.
- **Embedded Runtime and control-plane slot state (`R` is `/data/runtime`, or dedicated `/runtime` on default upgrades; root `0:0` `0711`)**: `R/.cpamp-v8-bootstrap` (`0:0`), `R/cpamp/` when present (`0:0`, holding Ed25519-verified control-plane `slots/<ver>/` and `slot-state.json`), `R/supervisor/` (`0:10001` `0710`, including `operations.sqlite`, WAL/SHM, activated Managed CPA `destination/{config.yaml,auth/}`, verified CPA artifacts under `artifacts/cpa/`, and `active/cpa/selection-provenance.json`), and `R/gateway/` (`10001:10001` `0700`, holding plugin binaries `plugins/`, plugin persistent data `data/`, bootstrap-only `config.yaml`/`auth/`, and default file-log directory `logs/`). Copying CPA `config.yaml` alone is insufficient, and bootstrap `R/gateway/{config.yaml,auth/}` is not the active Managed CPA credential directory after activation.
- **Runtime transport secrets (`/data/runtime-secret/` `0:10002` `0750`)**: `/data/runtime-secret/token` (`0640`) and `/data/runtime-secret/launcher-token` (`0640` on Docker). Both secrets always stay under `/data/runtime-secret/`, even when `/runtime` is a separate volume.
- **Deployment configuration**: the digest-pinned `docker-compose.yml` (`seakee/cpamp:<tag>@sha256:<digest>`), bind `.env` and handoff override files, `CPAMP_PUBLIC_ORIGIN`, custom environment settings, and reverse-proxy configuration. Encrypt backup archives and restrict access.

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

Preserve archived numeric owners, permissions, and directory isolation (`/data` `0:10002 01771`, Manager files `10002:10002`, Runtime root `0:0 0711`, `supervisor/` `0:10001 0710`, `gateway/` `10001:10001 0700`, `/data/runtime-secret/` `0:10002 0750`); never run `chown -R` across `/data` or `/runtime` to a single UID, regenerate secrets, or manually copy subdirectories across topologies. Verify Admin login, CPA connection, Client Key, history/coverage, and Gateway; `/health` alone is insufficient. A 1.x rollback uses the original pre-migration 1.x volume, never v2 archives or restored volumes.

## Full offline backup and restore for split-volume 1.x → v2 migrations (`/data` + `/runtime`)

When `bin/upgrade-cpamp-v2.sh` runs without `--target-data-dir`, the live v2 container is a standalone container mounting separate `/data` (Manager data) and `/runtime` (Runtime) volumes. Because `cpamp-launcher` gives `/runtime` precedence over `/data/runtime`, **archiving `/data` alone silently omits Managed CPA `destination/{config.yaml,auth/}`, plugins, Supervisor state, and control-plane slots**.

### Coordinated offline split-volume backup

1. Identify both the pinned container image ID and the actual Docker volume names mounted at `/data` and `/runtime` using narrow format queries (retain the separate migration backup volume and `--state-dir` separately; they do not replace a live-state archive). If this instance was upgraded with `--history-mode deferred`, confirm historical backfill has completed first (or also record the read-only `/upgrade/source` mount and `CPAMP_BACKFILL_READER_SOCKET` environment):

```bash
V2_CONTAINER='REPLACE_WITH_V2_CONTAINER'
docker inspect --format 'Image={{.Image}}' "$V2_CONTAINER"
docker inspect --format '{{range .Mounts}}{{println .Destination .Type .Name .Source}}{{end}}' "$V2_CONTAINER"
```

2. Verify no other container holds either volume, reconcile the supplied volume names against the live container mounts before stopping it, and archive both `/data` and `/runtime` at the same offline checkpoint with numeric ownership preserved (replace placeholders with the exact verified values):

```bash
(
  set -eu
  umask 077
  V2_CONTAINER='REPLACE_WITH_V2_CONTAINER'
  DATA_VOLUME='REPLACE_WITH_DATA_VOLUME'
  RUNTIME_VOLUME='REPLACE_WITH_RUNTIME_VOLUME'
  PINNED_IMAGE='REPLACE_WITH_PINNED_V2_IMAGE'
  ACTUAL_DATA_VOLUME="$(docker inspect --format '{{range .Mounts}}{{if eq .Destination "/data"}}{{.Name}}{{end}}{{end}}' "$V2_CONTAINER")"
  ACTUAL_RUNTIME_VOLUME="$(docker inspect --format '{{range .Mounts}}{{if eq .Destination "/runtime"}}{{.Name}}{{end}}{{end}}' "$V2_CONTAINER")"
  if [ -z "$ACTUAL_DATA_VOLUME" ] || [ "$ACTUAL_DATA_VOLUME" != "$DATA_VOLUME" ]; then
    printf 'Data volume mismatch: expected %s, got %s\n' "$DATA_VOLUME" "$ACTUAL_DATA_VOLUME" >&2
    exit 1
  fi
  if [ -z "$ACTUAL_RUNTIME_VOLUME" ] || [ "$ACTUAL_RUNTIME_VOLUME" != "$RUNTIME_VOLUME" ]; then
    printf 'Runtime volume mismatch: expected %s, got %s\n' "$RUNTIME_VOLUME" "$ACTUAL_RUNTIME_VOLUME" >&2
    exit 1
  fi
  BACKUP_DIR="$(mktemp -d "$PWD/cpampd-split-backup.XXXXXX")"
  printf 'Backup directory: %s\n' "$BACKUP_DIR"
  docker stop -t 150 "$V2_CONTAINER"
  docker run --rm --network none -u 0:0 \
    -v "$DATA_VOLUME":/data:ro \
    -v "$RUNTIME_VOLUME":/runtime:ro \
    -v "$BACKUP_DIR":/backup \
    --entrypoint sh "$PINNED_IMAGE" -ec '
      set -C
      tar --numeric-owner -czpf - -C /data . > /backup/cpamp-data.tgz
      tar --numeric-owner -czpf - -C /runtime . > /backup/cpamp-runtime.tgz
      gzip -t /backup/cpamp-data.tgz
      tar -tzf /backup/cpamp-data.tgz > /dev/null
      gzip -t /backup/cpamp-runtime.tgz
      tar -tzf /backup/cpamp-runtime.tgz > /dev/null
    '
  docker start "$V2_CONTAINER"
)
```

If the volume reconciliation fails, the container is not stopped; the container starts again only after both archives write and pass `gzip -t` and `tar -tzf` verification. On any archive failure, leave the container stopped, investigate, and retry into a new empty backup directory.

### Split-volume restore requirements

- **Deferred-backfill boundary**: restoring `cpamp-data.tgz` and `cpamp-runtime.tgz` alone is self-contained only for **synchronous upgrades or deferred upgrades whose historical backfill has already completed**. If backfill is still incomplete on a `--history-mode deferred` deployment (and note that default named-volume upgrades do not support `--detach-backfill-source`), the replacement container must also preserve and reattach the exact read-only `/upgrade/source` mount and `CPAMP_BACKFILL_READER_SOCKET` environment, or remaining history backfill will be stranded.
- **Restore both volumes together in the original mount layout**: create **two distinct, empty volumes** (one for `/data`, one for `/runtime`), stop the original container, verify both new volumes are empty, extract `cpamp-data.tgz` into `/data` and `cpamp-runtime.tgz` into `/runtime` using `-u 0:0 --entrypoint tar --numeric-owner` with the matching pinned image, and create the replacement container only after both extractions complete.
- **Recreate the replacement with the original runtime contract**: launch the replacement container with the same pinned image, published ports/listener, networks, `CPAMP_PUBLIC_ORIGIN`, required environment variables, and mount layout (`/data` + `/runtime`, plus the read-only `/upgrade/source` mount when deferred backfill is still active). Before retiring the original container, verify Admin login, CPA operation and credentials, Client Key, history/coverage completeness, selected Runtime root, and slot state.
- **Never mix topologies**: never attach an empty `/runtime` volume to a single-root `/data` restore (the launcher selects `/runtime` over `/data/runtime`, hiding the restored `/data/runtime` tree), and never omit `/runtime` when restoring a split-volume archive.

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

A held lock refuses the command: stop the actual service first (on macOS/Windows, omit `sudo`, stop first via `./cpampctl stop` or `.\cpampctl.ps1 stop`, and invoke `./bin/cpamp` or `.\bin\cpamp.exe`). After `docker compose stop`, Docker can run `docker compose run --rm --no-deps --user 10002:10002 -v "$SNAPSHOT_PARENT":/snapshots --entrypoint /usr/local/bin/cpamp cpamp manager-data-snapshot ...` (with a host directory writable by UID `10002`), naming `/data/usage.sqlite`, `/data/data.key`, and a non-existent snapshot subdirectory. A full Native backup/restore also includes the same backup's `data/runtime/` and secrets in `run/`, preserving ownership/permissions.

For External, the operator separately backs up/restores CPA configuration, OAuth credentials, and process state. Manager snapshots do not back up the remote host. Configuration-only export is not a complete v2 upgrade path.

## Automatic pre-upgrade snapshots and manual post-commit restore (`restore-pre-migrate`)

Before activating a signed control-plane slot or running a cross-generation SQLite schema migration, Manager automatically writes a manifest-verified snapshot directory under `<dataDir>/backups/` (`pre-slot-*` via online `VACUUM INTO` before slot activation, and `pre-migrate-gen*` before schema-generation boundaries), capturing `usage.sqlite`, WAL/SHM/journal, `data.key`, and `snapshot-manifest.json`.

Run `restore-pre-migrate` (which requires an explicit `--confirm` flag) only when a slot enters the `recovery_required` lockout state or when an administrator deliberately chooses to **discard business writes recorded after the upgrade committed** and revert the database after stopping the entire stack:

```bash
docker compose stop
docker compose run --rm --no-deps --user 10002:10002 --entrypoint /usr/local/bin/cpamp \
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
