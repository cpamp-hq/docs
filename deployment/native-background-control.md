# 原生包后台运行控制

本页同时列出 **v2 Beta**（六平台原生包控制入口概览）与 **1.x Stable**（`cpa-manager-plusctl` / `cpa-manager-plusctl.ps1`）的后台运行控制说明。v2 完整安装、首次认领、迁移与升级步骤见 [v2 原生包部署](./native.md)。

## v2 Beta 原生控制概览

自 `v2.0.0-beta.6+` 起，v2 原生包覆盖 Linux、macOS 与 Windows 共 6 个平台（历史 `v2.0.0-beta.1` / `beta.2` 仅提供 `linux/amd64`，`v2.0.0-beta.3`–`beta.5` 提供 `linux/amd64` 与 `linux/arm64`）。各平台控制方式如下：

| 平台 | 控制入口与服务托管 | 支持命令 | 运行与安全边界 |
| --- | --- | --- | --- |
| `linux/amd64` / `linux/arm64` | `cpampctl` + `systemd`（`cpamp.service`） | `install`、`upgrade`、`migrate-from-v1`（安装后用 `systemctl` 与 `journalctl -u cpamp.service`；勿用 `cpampctl start/stop/restart` 绕过 `systemd`） | root 级 `cpamp-native-launcher` 拉起全栈并仅对 CPA 子进程降权到 `cpamp-cpa`；`ProtectHome=true`；支持在线 `cpamp-slot` 与在线 CPA 更新 |
| `darwin/amd64` / `darwin/arm64` | `cpampctl` + LaunchAgent（`~/Library/LaunchAgents/io.cpamp.native.plist`） | `start`、`stop`、`restart`、`status`、`logs [lines\|-f\|--follow]`、`install`、`migrate-from-v1`（无 `upgrade`） | 单用户非 root；默认 label `io.cpamp.native`，日志输出到 `logs/cpamp.log` 与 `logs/cpamp.err.log`；首版未公证，必要时先 `xattr -dr com.apple.quarantine`；手动整包升级 |
| `windows/amd64` / `windows/arm64` | `cpampctl.ps1`（无内置 Windows 服务注册） | `start`、`stop`、`restart`、`status`、`logs [lines\|-f\|--follow]`、`migrate-from-v1`（无 `install` / `upgrade`） | 单用户；`cpamp-launcher.exe` 强制私有 NTFS ACL、拒绝路径祖先中的重解析点/联接/符号链接、`run\launcher.lock` 防重入、`run\launcher.stop` 优雅停机；首版未签名，必要时先 `Unblock-File`；手动整包升级 |

- **macOS（`cpampctl`）**：`./cpampctl install [--home DIR] [--plist-dir DIR] [--label NAME] [--no-launchctl]` 写入 `~/Library/LaunchAgents/io.cpamp.native.plist`（默认 label `io.cpamp.native`），以 `RunAtLoad` 与 `KeepAlive` 启动 `bin/cpamp-launcher --mode=native --home=<home>` 并在未传 `--no-launchctl` 时执行 `launchctl load`；不要并行运行 LaunchAgent 与手动 `./cpampctl start`。`./cpampctl migrate-from-v1` 仅迁移 1.x Manager 数据（拒绝 `--from-cpa-dir` 与 `--external-cpa-url`）。
- **Windows（`cpampctl.ps1`）**：不提供 `install` 或 `upgrade` 子命令。`cpamp-launcher.exe` 校验 `data\`、`run\`、`logs\` 与 runtime/gateway 目录的当前用户私有 NTFS ACL 并拒绝祖先路径重解析点；运行配置优先通过环境变量（`CPAMP_HOME`、`CPAMP_PUBLIC_ORIGIN`、`CPAMP_LOG_DIR` 等）注入。`.\cpampctl.ps1 migrate-from-v1` 仅迁移 1.x Manager 数据（拒绝 `--from-cpa-dir` 与 `--external-cpa-url`）。其中 `windows/amd64` 已在 Windows 11 实机验证，`windows/arm64` 当前为交叉编译 + PE 头与 SHA-256 校验（暂无 ARM64 实机验证）。

## 1.x Stable 后台控制（cpa-manager-plusctl）

以下脚本、运行文件和环境变量说明仅适用于 **1.x Stable**。请在解压后的 1.x 原生包目录中使用脚本。

### 命令

macOS 和 Linux：

```bash
./cpa-manager-plusctl start
./cpa-manager-plusctl status
./cpa-manager-plusctl logs
./cpa-manager-plusctl logs -f
./cpa-manager-plusctl restart
./cpa-manager-plusctl stop
```

Windows PowerShell：

```powershell
.\cpa-manager-plusctl.ps1 start
.\cpa-manager-plusctl.ps1 status
.\cpa-manager-plusctl.ps1 logs
.\cpa-manager-plusctl.ps1 logs -f
.\cpa-manager-plusctl.ps1 restart
.\cpa-manager-plusctl.ps1 stop
```

`logs [lines]` 只接受正整数行数。`logs -f` 和 `logs --follow` 会持续跟随当前日志输出。

### 运行文件

默认情况下，脚本会在解压后的包目录中写入运行状态：

| 平台 | PID 记录 | 日志 |
|---|---|---|
| macOS/Linux | `run/cpa-manager-plus.pid` | `logs/cpa-manager-plus.log` |
| Windows | `run\cpa-manager-plus.pid` | `logs\cpa-manager-plus.log`、`logs\cpa-manager-plus.err.log` |

PID 文件记录的是进程元数据，不只是裸 PID。`status`、`stop` 和 `restart` 不会信任无法校验或已经过期的 PID 记录。

### 环境变量覆盖

脚本支持这些环境变量：

| 变量 | 用途 |
|---|---|
| `CPA_MANAGER_PLUS_BIN` | 覆盖二进制路径。 |
| `CPA_MANAGER_PLUS_RUN_DIR` | 覆盖默认运行目录。 |
| `CPA_MANAGER_PLUS_LOG_DIR` | 覆盖默认日志目录。 |
| `CPA_MANAGER_PLUS_PID_FILE` | 覆盖 PID 记录路径。 |
| `CPA_MANAGER_PLUS_LOG_FILE` | 覆盖 stdout 日志路径。 |
| `CPA_MANAGER_PLUS_ERR_LOG_FILE` | 覆盖 Windows stderr 日志路径。 |

示例：

```bash
CPA_MANAGER_PLUS_RUN_DIR=/var/lib/cpa-manager-plus/run \
CPA_MANAGER_PLUS_LOG_DIR=/var/log/cpa-manager-plus \
./cpa-manager-plusctl start
```

PowerShell：

```powershell
$env:CPA_MANAGER_PLUS_RUN_DIR = 'C:\cpamp\run'
$env:CPA_MANAGER_PLUS_LOG_DIR = 'C:\cpamp\logs'
.\cpa-manager-plusctl.ps1 start
```

### 安全说明

Manager Server 首次启动时可能会把生成的管理员密钥打印到 stdout。后台运行模式会把 stdout 和 stderr 写入日志文件，因此日志目录应当视为敏感数据目录。

默认 `run/` 和 `logs/` 目录是私有的。macOS/Linux 上，默认目录权限会设置为 `0700`，运行文件权限为 `0600`。Windows 上，默认运行目录和文件会设置为仅当前用户可访问的受保护 ACL。

如果使用自定义 PID 或日志文件路径，父目录必须是私有、由当前用户控制的目录。脚本会拒绝 symlink/reparse-point 运行文件，也会拒绝已经存在且可被宽泛本地身份写入的自定义父目录，例如 Unix 的 group/world-writable 目录，或 Windows 上 Everyone、Authenticated Users、Users 可写的目录。

### Windows 参数说明

脚本支持简单的 `start [args...]` 参数转发。包含空格或引号的复杂 Windows 参数会经过 `Start-Process -ArgumentList`，具体解析行为可能受 shell 影响。

Windows 上更建议通过环境变量配置运行参数。

### 排障
`status` 提示 stale PID file：
记录中的进程已经不存在。执行一次 `stop` 可以清理过期 PID 记录。

`status` 或 `stop` 提示 PID record 无法校验：
PID 文件指向了一个仍在运行、但和记录元数据不匹配的进程。脚本会拒绝停止它。请手动检查 PID 文件和对应进程后，再决定是否删除 PID 文件。

`start` 失败：
查看脚本打印的最近日志。Windows 上需要同时查看 stdout 和 stderr 日志。

`logs` 提示日志文件不存在：
服务可能还没有写入日志，或者 `CPA_MANAGER_PLUS_LOG_FILE` 配置路径不正确。
