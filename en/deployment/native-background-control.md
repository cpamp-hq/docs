# Native background control

This page covers both **v2 Beta** (a 6-platform native control summary) and **1.x Stable** (`cpa-manager-plusctl` / `cpa-manager-plusctl.ps1`) background control. For complete v2 installation, claiming, migration, and upgrade steps, see [v2 native deployment](./native.md).

## v2 Beta native control overview

Starting with `v2.0.0-beta.6+`, v2 native packages target 6 platforms across Linux, macOS, and Windows (historical `v2.0.0-beta.1` / `beta.2` shipped `linux/amd64` only, and `v2.0.0-beta.3`–`beta.5` shipped `linux/amd64` + `linux/arm64`). Control behavior differs by OS:

| Platform | Control Entry & Service Integration | Supported Commands | Runtime & Security Boundaries |
| --- | --- | --- | --- |
| `linux/amd64` / `linux/arm64` | `cpampctl` + `systemd` (`cpamp.service`) | `install`, `upgrade`, `migrate-from-v1` (manage via `systemctl` and `journalctl -u cpamp.service` after install; do not bypass `systemd` with `cpampctl start/stop/restart`) | Root-owned `cpamp-native-launcher` manages the stack and drops only CPA to `cpamp-cpa`; `ProtectHome=true`; online `cpamp-slot` & online CPA updates supported |
| `darwin/amd64` / `darwin/arm64` | `cpampctl` + LaunchAgent (`~/Library/LaunchAgents/io.cpamp.native.plist`) | `start`, `stop`, `restart`, `status`, `logs [lines\|-f\|--follow]`, `install`, `migrate-from-v1` (no `upgrade`) | Single-user non-root; default label `io.cpamp.native`, logs to `logs/cpamp.log` & `logs/cpamp.err.log`; unsigned first release (`xattr -dr com.apple.quarantine` if blocked); manual full-package upgrade |
| `windows/amd64` / `windows/arm64` | `cpampctl.ps1` (no built-in Windows Service registration) | `start`, `stop`, `restart`, `status`, `logs [lines\|-f\|--follow]`, `migrate-from-v1` (no `install` or `upgrade`) | Single-user; `cpamp-launcher.exe` enforces private NTFS ACLs, rejects reparse points/junctions/symlinks in path ancestors, holds `run\launcher.lock`, and uses `run\launcher.stop` for graceful shutdown; unsigned first release (`Unblock-File` if blocked); manual full-package upgrade |

- **macOS (`cpampctl`)**: `./cpampctl install [--home DIR] [--plist-dir DIR] [--label NAME] [--no-launchctl]` writes `~/Library/LaunchAgents/io.cpamp.native.plist` (default label `io.cpamp.native`) launching `bin/cpamp-launcher --mode=native --home=<home>` with `RunAtLoad` and `KeepAlive`, and runs `launchctl load` unless `--no-launchctl` is given; do not run LaunchAgent and manual `./cpampctl start` concurrently. `./cpampctl migrate-from-v1` migrates 1.x Manager data only (`--from-cpa-dir` and `--external-cpa-url` are rejected).
- **Windows (`cpampctl.ps1`)**: provides no `install` or `upgrade` subcommands. `cpamp-launcher.exe` enforces current-user private NTFS ACLs on `data\`, `run\`, `logs\`, and runtime/gateway directories and rejects ancestor reparse points; prefer environment variables (`CPAMP_HOME`, `CPAMP_PUBLIC_ORIGIN`, `CPAMP_LOG_DIR`, etc.) over complex CLI arguments. `.\cpampctl.ps1 migrate-from-v1` migrates 1.x Manager data only (`--from-cpa-dir` and `--external-cpa-url` are rejected). `windows/amd64` is verified on Windows 11 hardware, while `windows/arm64` is currently cross-compiled and verified via PE header + SHA-256 checks without native ARM64 hardware verification yet.

## 1.x Stable background control (cpa-manager-plusctl)

The scripts, runtime files, and environment variables below apply to **1.x Stable** only. Use the script from the extracted 1.x native package directory.

### Commands

macOS and Linux:

```bash
./cpa-manager-plusctl start
./cpa-manager-plusctl status
./cpa-manager-plusctl logs
./cpa-manager-plusctl logs -f
./cpa-manager-plusctl restart
./cpa-manager-plusctl stop
```

Windows PowerShell:

```powershell
.\cpa-manager-plusctl.ps1 start
.\cpa-manager-plusctl.ps1 status
.\cpa-manager-plusctl.ps1 logs
.\cpa-manager-plusctl.ps1 logs -f
.\cpa-manager-plusctl.ps1 restart
.\cpa-manager-plusctl.ps1 stop
```

`logs [lines]` accepts only a positive integer line count. `logs -f` and `logs --follow` follow the current log stream.

### Runtime files

By default, the scripts write runtime state inside the extracted package directory:

| Platform | PID record | Logs |
|---|---|---|
| macOS/Linux | `run/cpa-manager-plus.pid` | `logs/cpa-manager-plus.log` |
| Windows | `run\cpa-manager-plus.pid` | `logs\cpa-manager-plus.log`, `logs\cpa-manager-plus.err.log` |

The PID record stores process metadata, not just a raw PID. `status`, `stop`, and `restart` refuse to trust an unverifiable or stale PID record.

### Environment overrides

The scripts support these environment variables:

| Variable | Purpose |
|---|---|
| `CPA_MANAGER_PLUS_BIN` | Override the binary path. |
| `CPA_MANAGER_PLUS_RUN_DIR` | Override the default runtime directory. |
| `CPA_MANAGER_PLUS_LOG_DIR` | Override the default log directory. |
| `CPA_MANAGER_PLUS_PID_FILE` | Override the PID record path. |
| `CPA_MANAGER_PLUS_LOG_FILE` | Override the stdout log path. |
| `CPA_MANAGER_PLUS_ERR_LOG_FILE` | Override the stderr log path on Windows. |

Example:

```bash
CPA_MANAGER_PLUS_RUN_DIR=/var/lib/cpa-manager-plus/run \
CPA_MANAGER_PLUS_LOG_DIR=/var/log/cpa-manager-plus \
./cpa-manager-plusctl start
```

PowerShell:

```powershell
$env:CPA_MANAGER_PLUS_RUN_DIR = 'C:\cpamp\run'
$env:CPA_MANAGER_PLUS_LOG_DIR = 'C:\cpamp\logs'
.\cpa-manager-plusctl.ps1 start
```

### Security notes

The Manager Server can print the generated first-start admin key to stdout. In background mode, stdout and stderr are written to log files, so treat the log directory as sensitive.

The default `run/` and `logs/` directories are private. On macOS/Linux, default directories are set to `0700` and runtime files to `0600`. On Windows, default runtime directories and files receive a protected ACL for the current user.

When using custom PID or log file paths, keep the parent directories private and user-controlled. The scripts reject symlinked or reparse-point runtime files and reject existing custom parent directories that are writable by broad local identities such as group/world on Unix or Everyone, Authenticated Users, or Users on Windows.

### Windows argument notes

Simple `start [args...]` forwarding is supported. Complex Windows arguments containing spaces or quotes can be shell-dependent because PowerShell forwards them through `Start-Process -ArgumentList`.

Prefer environment variables for runtime configuration on Windows.

### Troubleshooting
`status` reports a stale PID file:
The recorded process is gone. Run `stop` once to remove the stale PID record.

`status` or `stop` reports an unverifiable PID record:
The PID file points at a running process that does not match the recorded process metadata. The script refuses to stop it. Inspect the PID file and process manually before deleting the PID file.

`start` fails:
Check the recent log output printed by the script. On Windows, check both stdout and stderr logs.

`logs` says the log file does not exist:
The server has not written logs yet, or the configured `CPA_MANAGER_PLUS_LOG_FILE` path is wrong.
