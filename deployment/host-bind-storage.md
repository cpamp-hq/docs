---
title: Docker 宿主目录存储
description: 为 CPAMP v2 选择单一 Linux 宿主目录，预检文件系统，并从 Docker 命名卷迁移。
---

# Docker 宿主目录存储

Docker 命名卷仍是默认方案：`docker-compose.yml` 将 `cpamp-data` 挂载到 `/data`。只有需要直接在 Docker 宿主机上管理、备份或快照目录时，才使用 `docker-compose.bind.yml`。将 `CPAMP_DATA_DIR` 设置为宿主机上的绝对路径。`cpamp` 服务将它绑定到 `/data`，并设置 `create_host_path: false`：目录不存在时 Compose 会拒绝启动，不会自动创建。无需单独挂载 `/runtime`；Manager 数据、Runtime Supervisor 与 Gateway 状态、更新槽位和运行时密钥均位于 `/data` 下（包括 `/data/runtime` 和 `/data/runtime-secret`）。

从 [CPAMP 源码仓库](https://github.com/cpamp-hq/cpamp) 取对应发布标签的源码。选择包含 `cpamp-launcher storage-check` 的实际已发布 v2 镜像，并固定其摘要。Compose 文件和辅助脚本随源码提供，不是独立发布资产。

## 文件系统要求与预检

请使用 Linux 本地 POSIX 文件系统，例如 ext4、XFS、Btrfs 或 ZFS。不要使用 NFS/SMB、NTFS/FAT/exFAT 或 9P。macOS Docker Desktop 请用 Docker 命名卷或 Linux 虚拟机内部的本地存储，不要使用 macOS 共享目录：VirtioFS 共享目录可能无法通过锁检查。通过预检只能证明同一内核上的锁互斥，不能证明网络文件系统跨客户端加锁或 SQLite WAL 的安全性。SELinux 强制模式下，请在检查前为专用目录设置允许容器写入的标签。不要提前创建运行时子目录，也不要靠放宽属主或权限来通过检查。

`cpamp-launcher storage-check` 会拒绝无法在不跟随符号链接的情况下打开的目录；若文件系统无法保留数字 UID/GID 和精确权限（包括 `/data` 的 `0:10002` 和带 sticky bit 的 `01771`）、无法原子重命名文件或无法保证本地 advisory `flock` 互斥，也会拒绝通过。`/data` 采用 `0:10002` 与 sticky + 同组可写权限 `01771`，配合锁与 SQLite VFS 对既有文件剥离 `O_CREAT` 打开，以及 root 运行的变更类 `cpamp upgrade` 子命令退出时自动将新建/更新文件恢复为 `10002:10002` 属主，从而兼容 Linux `fs.protected_regular=2` 跨 UID 访问。切勿手工把 `/data` 的 `01771` 改掉、把数据文件 `chown` 给 `root` 或删掉锁文件；遇到 `upgrade_store_permission_denied` / `upgrade_store_lock_invalid` / `upgrade_store_lock_failed` 时应直接排查宿主机目录权限与挂载边界（参见[跨 UID 容器锁与属主说明](../operations/update.md#cross-uid-lock-and-ownership)）。准备和迁移脚本会用目标镜像启动一次性容器执行该探测。请根据诊断修复文件系统或改用命名卷，预检失败时不要启动服务。

`CPAMP_STORAGE_ID` 用于锁定预期挂载目录：设置后，启动器会在修改目录之前与 `/data/.cpamp-storage-id` 核对。辅助脚本会初始化或验证此标记。请将标记与目录一起保留，并保存与之匹配的环境文件；为兼容旧部署，未设置或设为空时会跳过身份核验。

### 目录内关键路径与宿主机权限预期

服务初始化或激活后，`CPAMP_DATA_DIR`（容器内 `/data`）内部主要布局如下：

- `usage.sqlite`（含 `-wal` / `-shm` / `.manager.lock`）与 `data.key`（`10002:10002`）：Manager 数据库、加密密钥与准入锁。
- `runtime/supervisor/destination/{config.yaml,auth/}`（`supervisor/` 为 `0:10001 0710`）：已激活 Managed CPA（无论全新部署还是 1.x 升级）的生效配置与 OAuth 凭据目录。
- `runtime/gateway/{plugins/,data/}`（`gateway/` 为 `10001:10001 0700`）：受管 CPA 插件二进制与插件持久数据（`runtime/gateway/{config.yaml,auth/}` 仅为引导态，不作为激活后的权威凭据目录；受管 CPA 默认 `logging-to-file: false`，排查日志优先查看 `docker logs`）。
- `runtime-secret/{token,launcher-token}`（`0:10002 0750` / `0640`）：内部通信密钥。
- `backups/`、`usage-archives/`（存在时）与 `.cpamp-storage-id`：升级前快照、原始请求归档与目录身份标记。

上述子目录使用多角色数字 UID/GID 与受限权限（`0710`/`0700`），普通非 root 用户在宿主机直接 `ls` 看到 `Permission denied` 属于预期，查看请使用 `sudo`，切勿手工放宽权限或执行 `chown -R`。

## 准备全新目录

运行前将 `CPAMP_IMAGE` 设为选定的镜像引用。在数据目录外使用新的环境文件，并将 `CPAMP_PUBLIC_ORIGIN` 设置为真实的公开 HTTPS 入口。

```bash
bash bin/cpamp-docker-storage.sh prepare \
  --image "$CPAMP_IMAGE" --pull \
  --data-dir /srv/cpamp/data --create --env-file .env.bind
export CPAMP_PUBLIC_ORIGIN='https://cpamp.example.com'
docker compose -f docker-compose.bind.yml --env-file .env.bind config
docker compose -f docker-compose.bind.yml --env-file .env.bind up -d
```

`prepare` 默认要求目录为空。只对已知的 CPAMP 目录使用 `--allow-existing`，并先停止服务；需要强制核对已知身份时传入 `--storage-id`。脚本将 `CPAMP_DATA_DIR`、`CPAMP_STORAGE_ID` 和 `CPAMP_IMAGE` 写入 `.env.bind`。

全新安装请继续[初始化与认领](./docker.md#初始化与认领)。后续执行 `exec`、`stop`、`run` 等任何 Compose 操作，都要使用相同的项目、`-f docker-compose.bind.yml` 与 `--env-file .env.bind`。

## 离线验证已有目录

停止所有写入方。从部署的环境文件中取得记录的 `CPAMP_STORAGE_ID`，并将 `CPAMP_IMAGE` 设为已固定的镜像。此探测不会启动服务或初始化新身份：

```bash
docker run --rm --network none --user 0:0 \
  --mount type=bind,src=/srv/cpamp/data,dst=/data \
  --entrypoint /usr/local/bin/cpamp-launcher "$CPAMP_IMAGE" \
  storage-check --data-dir /data --expect-storage-id "$CPAMP_STORAGE_ID" --json
```

## 将已有 v2 部署从命名卷迁到宿主目录

先进行一次[完整离线备份](../operations/backup.md)。预留目标目录，迁移期间禁止其他容器、宿主进程或定时任务写入任一侧。将 `SOURCE_CONTAINER` 设为已有 **v2** 容器名或 ID，`CPAMP_IMAGE` 设为包含 `storage-check` 的固定 v2 镜像（可以与源镜像不同）。先创建空目标目录，确认之前核对检测到的源、目标与停机计划。

```bash
mkdir -p /srv/cpamp/data
bash bin/cpamp-docker-storage.sh migrate \
  --container "$SOURCE_CONTAINER" --target-image "$CPAMP_IMAGE" --pull \
  --target-data-dir /srv/cpamp/data --env-file .env.bind
```

- `--container` 探测 `/data` 及可能存在的独立 `/runtime` 卷。手动指定时，用 `--data-volume` 和可选的 `--runtime-volume` 传入 Docker 实际卷名；未传 `--container` 时自行停止源容器。
- `--create` 可让脚本创建不存在的目标目录，此时确认提示可能先于完整检查。仅在已核对停机计划后，才为非交互执行传入 `--confirm`。迁移应使用不同于现有部署的新环境文件。
- 脚本在**源容器停机前**预检空目标，发现其他运行中的容器占用源卷时拒绝迁移；从只读挂载进行复制，保留数字 UID/GID 与权限。独立 `/runtime` 卷复制到宿主目录的 `runtime/`。复制和最终预检均通过后才可启动 Compose。若停机后迁移失败，脚本会尝试重启原容器；重试前先检查源状态及保留的目标目录。
- 保留公开 origin、端口和网络配置，按上文使用生成的环境文件启动 `docker-compose.bind.yml`。恢复流量前验证管理员登录、CPA 连通性与模型入口。保留原命名卷及部署定义。若要回到迁移前状态，先停止绑定目录的 v2，再启动原命名卷部署；此操作**不会**将切换后新增的写入同步回原卷。

不要对 1.x 源卷使用此脚本。请改用[宿主目录升级与 Compose 交接](../operations/update.md#host-bind-upgrade)。
