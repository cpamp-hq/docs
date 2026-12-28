---
title: Host bind storage for Docker
description: Opt in to a single Linux host directory for CPAMP v2, verify the filesystem, and migrate from Docker named volumes.
---

# Host bind storage for Docker

Docker named volumes remain the default: `docker-compose.yml` mounts `cpamp-data` at `/data`. Use `docker-compose.bind.yml` only when you want to manage, back up, or snapshot a directory directly on the Docker host. Set `CPAMP_DATA_DIR` to an absolute host path. The `cpamp` service binds it to `/data` with `create_host_path: false`: Compose refuses a missing directory instead of creating one. There is no separate `/runtime` mount. Manager data, Runtime Supervisor and Gateway state, update slots, and runtime secrets all live under `/data` (including `/data/runtime` and `/data/runtime-secret`).

Start from the [CPAMP source repository](https://github.com/cpamp-hq/cpamp) at the matching release tag. Use a v2 image that includes `cpamp-launcher storage-check`; pin an actual published image by digest. The Compose file and helper come from source and are not separate release assets.

## Filesystem requirements and preflight

Use a local Linux POSIX filesystem such as ext4, XFS, Btrfs, or ZFS. Do not use NFS/SMB, NTFS/FAT/exFAT, or 9P. On macOS Docker Desktop, use a Docker named volume or local storage inside a Linux VM, not a shared macOS filesystem: VirtioFS host shares can fail the lock check. A passing check only verifies local lock exclusion; it cannot establish cross-client network locking or SQLite WAL safety. On SELinux-enforcing hosts, give the dedicated directory a container-writable label before checking it. Do not pre-create runtime subdirectories or loosen ownership or permissions to make the check pass.

`cpamp-launcher storage-check` fails closed if it cannot open the directory without following symlinks, preserve numeric ownership and exact modes (including the `0:10002` owner/group and sticky `01771` mode of `/data`), atomically rename a file, or obtain local advisory `flock` exclusion. Keeping `/data` at `0:10002` with sticky group-writable `01771` works together with no-`O_CREAT` existing-file opens in lock/SQLite VFS and exit-time `10002:10002` ownership preservation on mutating root `cpamp upgrade` commands to maintain compatibility under Linux `fs.protected_regular=2`. Never `chmod` away `01771`, manually `chown` data files to `root`, or delete lock files; if you hit `upgrade_store_permission_denied`, `upgrade_store_lock_invalid`, or `upgrade_store_lock_failed`, inspect host permissions and mount boundaries directly (see [Cross-UID lock compatibility and target ownership](../operations/update.md#cross-uid-lock-and-ownership)). The preparation and migration helper runs this probe in a one-shot container using the target image. Use the diagnostic to fix the filesystem or switch to a named volume; do not start the stack on a failed check.

`CPAMP_STORAGE_ID` pins Compose to the expected directory: when set, the launcher checks it against `/data/.cpamp-storage-id` before mutating directories. The helpers initialize or verify this marker. Preserve it with the directory and save the matching env file; an unset or empty variable skips identity checking for backwards compatibility.

### Internal layout and host permission expectations

After initialization or activation, `CPAMP_DATA_DIR` (mounted at `/data` in the container) contains:

- `usage.sqlite` (with `-wal` / `-shm` / `.manager.lock`) and `data.key` (`10002:10002`): Manager database, encryption key, and admission lock.
- `runtime/supervisor/destination/{config.yaml,auth/}` (`supervisor/` is `0:10001 0710`): live configuration and OAuth credentials for an activated Managed CPA (both Fresh Managed and Migrated Managed).
- `runtime/gateway/{plugins/,data/}` (`gateway/` is `10001:10001 0700`): Managed CPA plugin binaries and persistent plugin data (`runtime/gateway/{config.yaml,auth/}` is bootstrap-only rather than the active credential directory; Managed CPA defaults to `logging-to-file: false`, so check `docker logs` first).
- `runtime-secret/{token,launcher-token}` (`0:10002 0750` / `0640`): internal runtime transport secrets.
- `backups/`, `usage-archives/` (when present), and `.cpamp-storage-id`: automatic pre-upgrade snapshots, raw request archives, and storage identity marker.

Because these subdirectories enforce strict multi-UID permissions (`0710`/`0700`), `Permission denied` when running non-root `ls` on the host is expected—inspect with `sudo` and never loosen permissions or run `chown -R`.

## Prepare a fresh directory

Set `CPAMP_IMAGE` to the chosen image reference before running this example. Use a new env file outside the data directory, and set `CPAMP_PUBLIC_ORIGIN` for the actual public HTTPS endpoint.

```bash
bash bin/cpamp-docker-storage.sh prepare \
  --image "$CPAMP_IMAGE" --pull \
  --data-dir /srv/cpamp/data --create --env-file .env.bind
export CPAMP_PUBLIC_ORIGIN='https://cpamp.example.com'
docker compose -f docker-compose.bind.yml --env-file .env.bind config
docker compose -f docker-compose.bind.yml --env-file .env.bind up -d
```

`prepare` requires an empty directory unless `--allow-existing` is set. Use `--allow-existing` only for a known CPAMP directory with the service stopped; provide `--storage-id` when you need to enforce a known ID. The helper writes `CPAMP_DATA_DIR`, `CPAMP_STORAGE_ID`, and `CPAMP_IMAGE` to `.env.bind`.

For a fresh install, continue with [Initialize and claim the installation](./docker.md#initialize-and-claim-the-installation). Use the same project, `-f docker-compose.bind.yml`, and `--env-file .env.bind` on **every** Compose invocation, including `exec`, `stop`, and `run`.

## Verify an existing directory offline

Stop all writers. Set `CPAMP_STORAGE_ID` to the recorded value from the deployment's env file and `CPAMP_IMAGE` to its pinned image. This probe does not start the stack or initialize a new identity:

```bash
docker run --rm --network none --user 0:0 \
  --mount type=bind,src=/srv/cpamp/data,dst=/data \
  --entrypoint /usr/local/bin/cpamp-launcher "$CPAMP_IMAGE" \
  storage-check --data-dir /data --expect-storage-id "$CPAMP_STORAGE_ID" --json
```

## Move an existing v2 deployment from named volumes

First take a [full offline backup](../operations/backup.md). Reserve the destination and keep all other containers, host processes, and jobs from writing to either side during migration. Set `SOURCE_CONTAINER` to the existing **v2** container name or ID. Set `CPAMP_IMAGE` to a pinned v2 image with `storage-check`; it can differ from the source image. Create an empty destination first, then review the detected source and destination and the stop plan before confirming.

```bash
mkdir -p /srv/cpamp/data
bash bin/cpamp-docker-storage.sh migrate \
  --container "$SOURCE_CONTAINER" --target-image "$CPAMP_IMAGE" --pull \
  --target-data-dir /srv/cpamp/data --env-file .env.bind
```

- `--container` detects the actual `/data` volume and any separate `/runtime` volume. If selecting volumes explicitly, use `--data-volume` and optional `--runtime-volume` with the real Docker volume names, and stop the source yourself if no `--container` is supplied.
- `--create` lets the helper create a missing destination, in which case the prompt may come before the full checks. For non-interactive use, pass `--confirm` only after reviewing the stop plan. Use a new env file for the migration.
- The helper checks the empty target **before stopping** the source, refuses other running volume holders, and copies from read-only mounts, preserving numeric ownership and permissions. A separate `/runtime` volume is copied into the host directory's `runtime/`. Do not start Compose until the copy and final check pass. If migration fails after stopping the source, the helper attempts to restart it; inspect the source and any retained destination data before retrying.
- Preserve your public origin, ports, and network settings. Start `docker-compose.bind.yml` with the generated env file as above. Verify admin login, CPA reachability, and the model entry before restoring traffic. Keep the original named volumes and old deployment definition intact. To return to the pre-migration state, stop bind-mode v2 before restarting the original named-volume deployment. This does **not** copy writes made after the switch back to the original volumes.

Do not use this helper on a 1.x source volume. For 1.x, use the [host-bind upgrade and Compose handoff](../operations/update.md#host-bind-upgrade) instead.
