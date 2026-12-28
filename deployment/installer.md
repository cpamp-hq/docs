# 脚本手动部署与升级

::: warning `bin/install-cpamp.sh` 仅适用于 1.x Stable
原有的 `bin/install-cpamp.sh` 一键脚本只面向 **1.x Stable**（管理页面为 `:18317/management.html`），**不会**安装 v2 Beta，也**不能**把 1.x 数据迁移到 v2。如果你仍需维护 1.x 生产环境，请跳到文末的[1.x（升级前）](#_1-x-升级前)。
:::

v2 Beta 不需要整仓 `git clone`，即可直接通过版本锁定的单文件脚本或发行包完成全新安装、宿主机目录准备与 1.x → v2 受控升级。如果你想把整个过程交给 Claude Code、Codex、OpenClaw 或 Cursor 等 AI Agent 执行，请直接查看 [AI Agent 部署与升级指南](./agent-playbook.md)。

## v2 可用脚本与安装入口一览

| 目标场景 | 使用的脚本 / 文件 | 是否需要整仓 | 说明与详细文档 |
| --- | --- | --- | --- |
| 全新单容器部署（`full`，推荐） | `docker-compose.v2-embedded.yml` | 否（Release 资产） | 当前 `v2`（`v2.0.0-beta.3+`）支持 `linux/amd64` 与 `linux/arm64` 并内置固定 CPA `v8.1.29`（历史 `v2.0.0-beta.1` / `beta.2` 为 `linux/amd64` + `v8.0.55`，`v2.0.0-beta.3`–`v2.0.0-beta.7` 为 `v8.1.12`），见 [Docker 部署](./docker.md) |
| 宿主机单目录 Bind 存储（Linux） | `bin/cpamp-docker-storage.sh` + `docker-compose.bind.yml` | 否（2 个单文件） | 支持 `prepare` 目录预检与 `migrate` 无损卷迁移，见 [宿主机单目录存储](./host-bind-storage.md) |
| 1.x Docker → v2 受控升级与回滚 | `bin/upgrade-cpamp-v2.sh` | 否（单文件自包含） | 自动发现 1.x、离线备份、对账与可选 `--handoff-compose`，见 [更新 CPAMP](../operations/update.md) |
| 原生包部署（Linux / macOS / Windows） | Linux：`cpampctl` + `cpamp.service`；macOS：`cpampctl`；Windows：`cpampctl.ps1` | 否（Release 压缩包） | 6 平台发行包（`linux_amd64`/`linux_arm64` `.tar.gz`、`darwin_amd64`/`darwin_arm64` `.tar.gz`、`windows_amd64`/`windows_arm64` `.zip`，macOS/Windows 自 `v2.0.0-beta.6+` 起，均附 `checksums.txt`），见 [原生包部署](./native.md) |

::: tip 生产与安全原则
所有脚本链接均锁定到具体发布 tag（下方示例以已发布的 `v2.0.0-beta.1` 为例；请注意 `v2.0.0-beta.1` / `beta.2` 仅提供 `linux/amd64` 与内置 CPA `v8.0.55`，`linux/arm64` 多架构支持与内置 CPA `v8.1.29` 自 `v2.0.0-beta.3+` 起提供（`v2.0.0-beta.3`–`v2.0.0-beta.7` 内置 `v8.1.12`），macOS 与 Windows 原生包自 `v2.0.0-beta.6+` 起提供，部署新版时请将 tag 与镜像版本替换为实际目标版本号）。运行任何从网络下载的脚本前，请先下载到本地审阅，再执行 `bash ...`；不要直接 `curl | bash`。
:::

## 方式一：单容器快速部署（`docker-compose.v2-embedded.yml`）

适合全新部署、希望一步到位启用内置固定 CPA 的环境（当前 `v2` / `v2.0.0-beta.3+` 为双架构镜像并内置 `v8.1.29`；下方 `v2.0.0-beta.1` 示例为已发布资产，`linux/amd64` 且内置 `v8.0.55`；`CPAMP_PUBLIC_ORIGIN` 替换为浏览器实际访问地址，仅本机测试可省略）：

```bash
curl -fsSLO https://github.com/cpamp-hq/cpamp/releases/download/v2.0.0-beta.1/docker-compose.v2-embedded.yml

CPAMP_PUBLIC_ORIGIN="https://cpamp.example.com" \
  docker compose -f docker-compose.v2-embedded.yml up -d

# 生成一次性浏览器初始化链接
docker compose -f docker-compose.v2-embedded.yml exec -u 10002:10002 cpamp cpamp initialize
```

> `docker-compose.v2-embedded.yml` 已直接固定 `full` 镜像摘要，不会读取 `CPAMP_IMAGE`。如需使用 `slim` 镜像（`seakee/cpamp:2.0.0-beta.1`）对接外部 CPA v8（`>= v8.0.55`），请改用 [Docker 部署](./docker.md) 或下方方式二。

## 方式二：宿主机单目录 Bind 存储脚本（`cpamp-docker-storage.sh`）

适合希望将数据库、密钥、配置与日志集中存放在宿主机单个本地 Linux 目录（`ext4` / `xfs` / `btrfs` / `zfs`）的场景。无需克隆仓库，直接下载两个锁定 tag 的文件并审阅后运行：

```bash
# 1. 下载脚本与 Bind Compose 文件（审阅后再执行）
curl -fsSLO https://raw.githubusercontent.com/cpamp-hq/cpamp/v2.0.0-beta.1/bin/cpamp-docker-storage.sh
curl -fsSLO https://raw.githubusercontent.com/cpamp-hq/cpamp/v2.0.0-beta.1/docker-compose.bind.yml

# 2. 创建并预检宿主机目录，同时写入 .env.bind（Beta 必须显式指定固定版本镜像）
bash cpamp-docker-storage.sh prepare \
  --image seakee/cpamp:2.0.0-beta.1-full \
  --pull \
  --data-dir /srv/cpamp/data \
  --create \
  --env-file .env.bind

# 3. 启动并初始化
CPAMP_PUBLIC_ORIGIN="https://cpamp.example.com" \
  docker compose -f docker-compose.bind.yml --env-file .env.bind up -d
docker compose -f docker-compose.bind.yml --env-file .env.bind exec -u 10002:10002 cpamp cpamp initialize
```

若要把已有 v2 Docker 命名卷迁到宿主机目录，可使用同一脚本的 `migrate` 子命令（详见 [宿主机单目录存储](./host-bind-storage.md)）。

## 方式三：1.x Docker → v2 受控升级脚本（`upgrade-cpamp-v2.sh`）

`bin/upgrade-cpamp-v2.sh` 是自包含单文件脚本（已内置 `docker-compose.bind.yml` 模板）。升级前请确认 1.x 来源为受支持的 `v1.14.x`、CPA 已为 v8（`>= v8.0.55`），并按 [备份与恢复](../operations/backup.md) 做好 `data.key`、SQLite（含 `-wal` / `-shm`）与 `usage-archives/` 的离线备份。请务必从与目标镜像一致的发布 tag 下载脚本（诸如 `--plan-only`、`--status`、`--history-mode deferred`、`--detach-backfill-source` 等较新参数仅存在于包含它们的发布版本，不能用早期 `v2.0.0-beta.1` 旧脚本调用）。

```bash
# 1. 下载并审阅与目标版本匹配的锁定单文件升级脚本（先将占位值替换为实际发布 tag 与镜像版本）
TARGET_TAG='REPLACE_WITH_RELEASE_TAG'
TARGET_IMAGE='REPLACE_WITH_PINNED_V2_IMAGE'
curl -fsSLO "https://raw.githubusercontent.com/cpamp-hq/cpamp/${TARGET_TAG}/bin/upgrade-cpamp-v2.sh"

# 2. 首次运行不带 --confirm，先核对脚本打印的停机与备份计划（如使用命名卷，省略 mkdir 与 --target-data-dir）
mkdir -p /var/lib/cpamp-v2-data
bash upgrade-cpamp-v2.sh \
  --image "$TARGET_IMAGE" \
  --public-origin https://cpamp.example.com \
  --state-dir /var/lib/cpamp-v2-upgrade \
  --target-data-dir /var/lib/cpamp-v2-data
```

脚本准备完成后，可随时使用 `--status` 只读查看升级状态与存储位置；打开终端输出的 Upgrade UI 地址（`/.well-known/cpamp-bootstrap/ui`）并用原 1.x Manager 管理员密钥完成对账、CPA 导入与激活后，如需将 `--target-data-dir` 实例移交 Docker Compose 长期管理，再**单独**执行 `--handoff-compose`：

```bash
# 3. 严格只读查看升级状态、存储位置与可用命令（零写入、零容器变更）
bash upgrade-cpamp-v2.sh \
  --state-dir /var/lib/cpamp-v2-upgrade \
  --status

# 4. 可选：浏览器激活完成后移交 Docker Compose 管理（--target-data-dir 适用）
bash upgrade-cpamp-v2.sh \
  --state-dir /var/lib/cpamp-v2-upgrade \
  --handoff-compose

# 如需退回原有 1.x 容器，随时显式执行回滚（v2 新增数据不会回写 1.x）
bash upgrade-cpamp-v2.sh \
  --state-dir /var/lib/cpamp-v2-upgrade \
  --rollback
```

完整参数与边界条件请参考 [更新 CPAMP](../operations/update.md)。

## 方式四：原生安装包（Linux / macOS / Windows）

自 `v2.0.0-beta.6+` 起，原生发行包提供 6 个平台归档（均内置固定官方 CPA `v8.1.29` 并附 `checksums.txt`）：`linux_amd64` / `linux_arm64`（`.tar.gz`，`linux_arm64` 自 `v2.0.0-beta.3+` 起提供）、`darwin_amd64` / `darwin_arm64`（`.tar.gz`）与 `windows_amd64` / `windows_arm64`（`.zip`）。历史 `v2.0.0-beta.1` / `beta.2` 仅提供 `linux_amd64`（内置 `v8.0.55`），`v2.0.0-beta.3`–`v2.0.0-beta.7` 内置 `v8.1.12`。

- **Linux（`linux_amd64` / `linux_arm64`）**：使用包内 `cpampctl` + `cpamp.service`（`systemd` 托管）；下方命令以已发布的 `v2.0.0-beta.1` `linux_amd64` 为例，`linux/arm64` 请改用 `v2.0.0-beta.3+` 的 `cpamp-native-v2_<tag>_linux_arm64.tar.gz`。
- **macOS（`darwin_amd64` / `darwin_arm64`，`v2.0.0-beta.6+`）**：单用户非 root 运行，使用 `./cpampctl`（`start`/`stop`/`restart`/`status`/`logs`）管理或通过 `./cpampctl install` 注册可选 LaunchAgent；首次解压若遇 Gatekeeper 拦截，先执行 `xattr -dr com.apple.quarantine <extracted-dir>` 清除隔离属性。
- **Windows（`windows_amd64` / `windows_arm64`，`v2.0.0-beta.6+`）**：单用户运行，使用 PowerShell 脚本 `.\cpampctl.ps1`（`start`/`stop`/`restart`/`status`/`logs`，无内置 Windows 服务注册）；若 SmartScreen / Mark-of-the-Web 拦截压缩包或脚本，先执行 `Unblock-File <archive.zip>`（或对解压目录递归执行 `Unblock-File`）。

```bash
# 1. 下载发行包与校验文件并验证 SHA-256
curl -fsSLO https://github.com/cpamp-hq/cpamp/releases/download/v2.0.0-beta.1/cpamp-native-v2_v2.0.0-beta.1_linux_amd64.tar.gz
curl -fsSLO https://github.com/cpamp-hq/cpamp/releases/download/v2.0.0-beta.1/checksums.txt
sha256sum -c checksums.txt --ignore-missing

# 2. 解压并通过 cpampctl 注册 systemd 服务
sudo mkdir -p /opt/cpamp
sudo tar -xzf cpamp-native-v2_v2.0.0-beta.1_linux_amd64.tar.gz --strip-components=1 -C /opt/cpamp
sudo /opt/cpamp/cpampctl install --home /opt/cpamp
sudo systemctl start cpamp.service

# 3. 生成一次性初始化链接（如需外部域名访问，先在 /opt/cpamp/cpamp.env 中设置 CPAMP_PUBLIC_ORIGIN 并重启服务）
sudo env USAGE_DATA_DIR=/opt/cpamp/data /opt/cpamp/bin/cpamp initialize
```

Linux 完整参数与 macOS / Windows 非 Linux 安装、1.x 迁移和版本升级说明，请参考 [原生包部署](./native.md)。

## 1.x（升级前）

如果你仍在维护 **1.x Stable** 生产环境，或准备先把早期 1.x 升级到受支持的 `v1.14.x` 基线再迁移 v2，`bin/install-cpamp.sh` 仍可按 1.x 文档照常使用。请阅读 1.x Stable 站点文档：[一键安装器（1.x Stable）](https://cpamp-docs.seakee.dev/deployment/installer.html)。
