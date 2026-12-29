# 备份与恢复

CPAMP 的请求历史、配置和加密凭证都在本机。备份时最容易犯的错，是只复制 `usage.sqlite`，漏掉 WAL/SHM、`data.key` 或安装目录里的 secret 文件。

## 持久化目录、拓扑与必备备份项

先通过运行容器的挂载信息确认当前实例属于以下三种 Docker 存储拓扑中的哪一种，再决定备份范围（不要仅凭部署时间或镜像标签猜测）：

| 部署拓扑 | Manager 数据（`usage.sqlite` / `data.key`） | 生效 Runtime 根（`R`） | Runtime 传输密钥 |
| --- | --- | --- | --- |
| 全新标准命名卷部署（`docker-compose.yml` / `docker-compose.v2-embedded.yml`） | `/data`（单卷） | `/data/runtime`（同卷） | `/data/runtime-secret` |
| 全新宿主目录或 `--target-data-dir` 升级（`docker-compose.bind.yml`） | `/data`（单一宿主目录） | `/data/runtime`（同目录） | `/data/runtime-secret` |
| 默认命名卷 `1.x → v2` 升级（未传 `--target-data-dir`） | `/data`（独立数据卷） | `/runtime`（独立运行卷，优先于 `/data/runtime`） | `/data/runtime-secret`（仍在 `/data` 卷） |

从 1.x 升级仍须通过[升级预检与对账](./update.md)；备份不能代替该流程。`cpamp-data` 是 Compose 逻辑卷键，不是固定的 Docker 卷名；未覆盖卷名时实际名称为 `<project>_cpamp-data`。单卷 Compose 命令始终复用同一 Compose 项目，避免用裸 `docker run -v cpamp-data:/data` 误建空卷；直接挂卷或排查默认升级分卷时，先用窄格式 `docker inspect --format` 核对实际 `.Mounts`（命令见下文双卷备份第 1 步；不要打印完整 `docker inspect` 以免暴露环境变量）。请成套保留下列内容：

- **Manager 数据（`/data`，目录 `0:10002` `01771`，文件 `10002:10002`）**：`/data/usage.sqlite`、`/data/usage.sqlite-wal`、`/data/usage.sqlite-shm`、`/data/usage.sqlite-journal`（存在时）、`/data/usage.sqlite.manager.lock`、`/data/data.key`（`0600`）、`/data/usage-archives/`（存在时；含原始请求归档与清单，不可只备份 SQLite）、自动槽位/跨代迁移快照目录 `/data/backups/`（存在时）以及升级生成的 `/data/upgrade-backup/`（存在时）。
- **Embedded Runtime 与控制面槽位状态（`R` 为 `/data/runtime` 或默认升级时的独立 `/runtime`，根属主 `0:0` `0711`）**：`R/.cpamp-v8-bootstrap`（`0:0`）、`R/cpamp/`（存在时，`0:0`，含已验签控制面槽位 `slots/<ver>/` 与 `slot-state.json`）、`R/supervisor/`（`0:10001` `0710`，含 `operations.sqlite`、WAL/SHM、已激活 Managed CPA 生效目录 `destination/{config.yaml,auth/}`、CPA 制品 `artifacts/cpa/` 及 `active/cpa/selection-provenance.json`）和 `R/gateway/`（`10001:10001` `0700`，含插件二进制 `plugins/`、插件持久数据 `data/`、引导态 `config.yaml`/`auth/` 及默认文件日志目录 `logs/`）。不要只复制 CPA `config.yaml`，也不要把引导态 `R/gateway/{config.yaml,auth/}` 当成已激活 Managed 的生效凭据目录。
- **Runtime 传输密钥（`/data/runtime-secret/` `0:10002` `0750`）**：`/data/runtime-secret/token`（`0640`）与 `/data/runtime-secret/launcher-token`（Docker 下 `0640`）。无论是否拆分 `/runtime` 卷，这两份密钥都位于 `/data/runtime-secret/`。
- **部署配置**：固定摘要的 `docker-compose.yml`（`seakee/cpamp:<tag>@sha256:<digest>`）、绑定部署的 `.env`/交接覆盖文件、`CPAMP_PUBLIC_ORIGIN`、自定义环境变量与反向代理配置。备份归档应加密存储并限制访问权限。

## 为什么必须备份 data.key

Manager 保存的 CPA Management Key 使用 `data.key` 加密后写入 SQLite：

- 只有 `usage.sqlite` 泄露时，无法直接读出明文 CPA Management Key。
- `usage.sqlite` 与 `data.key` 同时泄露时，已保存的密钥可被解密，因此备份归档本身必须按机密保护。
- 丢失 `data.key` 时，已加密的 CPA 连接密钥无法恢复，重置 CPAMP Admin Key 也不能修复丢失的 `data.key`。
- 在 v2 Managed（内置 CPA）部署中，只要 `usage.sqlite` 与 `data.key` 成套保留，就可在停机后通过 [导出 CPA Management Key](./export-cpa-management-key.md) 离线恢复内置 CPA 的 Management Key。

## Docker 全量停机备份

在 `docker-compose.yml` 所在目录、同一项目下，将以下完整子 shell 块作为一次操作执行。`docker compose stop` 会按 `stop_grace_period: 150s`（至少 `CPAMP_DRAIN_TIMEOUT` + `60s`）有序排空并停止容器内全部进程；`mktemp -d` 创建私有唯一目录，容器内以 `-u 0:0` 配合 `--numeric-owner` 完整保留 `/data` 内多角色数字 UID/GID 与权限，`set -C` 拒绝覆盖已有归档，`set -eu` 在任一步失败时立即停止，不自动重启服务。记录打印的备份路径：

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

只有归档写入、gzip 完整性检查及 tar 目录读取全部成功，才会运行最后的 `up -d`。任一步失败时保留目录及错误信息，服务保持停止，排除原因后重新创建新的备份目录；不在半成品目录重写归档。命令复用已固定 Digest 的单镜像，离线期间不能有其他进程写入原卷。

使用宿主目录时，以上各处 `docker compose` 都要带原部署的 `-f docker-compose.bind.yml`、`--env-file`、项目名及交接覆盖文件（如有）；或者在 Docker 宿主机停止全部写入后直接归档整个 `CPAMP_DATA_DIR`。保留所有隐藏文件（包括 `.cpamp-storage-id`）、数字 UID/GID 和权限，另行保存 Compose 配置及匹配的环境文件。不要在服务运行时复制 SQLite 文件。


## 恢复到全新、已核对为空的数据卷

先准备备份对应的 `docker-compose.yml`（保持同版固定摘要镜像）与原公开 origin/环境配置，保留原卷不动。以下 `BACKUP_DIR` 必须替换为上一节成功备份的真实绝对目录。其余 `RESTORE_*` 仅是本段 shell/Compose override 的变量，不是新的 CPAMP 配置项。脚本先生成并校验合法的恢复项目名、验证合并后的 Compose 配置和新卷名；这些检查全部通过后，才停止原项目、创建全新的 `cpamp-data` 恢复卷，通过 override 显式绑定并确认空目录后才按数字属主解压。不要删除原项目的卷来制造“空卷”。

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

脚本只在空卷检查、归档校验和解压全部成功后启动恢复项目；失败则不启动，保留原卷及恢复目录以便诊断，再换用新的空卷重试。后续必须保留打印的恢复项目名及 `volumes.yml`，始终使用同一 `-p` 和两份 `-f` 参数管理恢复实例；直接运行原项目命令会使用原卷，不是恢复卷。两个项目不能同时占用同一公开端口。

保留归档中的数字属主、权限及目录隔离（`/data` 为 `0:10002 01771`、Manager 文件为 `10002:10002`、Runtime 根为 `0:0 0711`、`supervisor/` 为 `0:10001 0710`、`gateway/` 为 `10001:10001 0700`、`/data/runtime-secret/` 为 `0:10002 0750`），切勿对 `/data` 或 `/runtime` 递归 `chown -R` 为单一用户身份，也不要手工重建密钥或跨拓扑零散拷贝子目录。核对 Admin 登录、CPA 连接、Client Key、历史/coverage 与 Gateway；`/health` 单独成功不代表全部恢复。回退 1.x 必须使用迁移前的原 1.x 卷，不能使用 v2 归档或恢复卷。

## 默认命名卷 1.x → v2 升级的双卷停机备份与恢复（`/data` + `/runtime`）

使用 `bin/upgrade-cpamp-v2.sh` 且未传 `--target-data-dir` 时，v2 运行容器为独立容器并同时挂载 `/data`（数据卷）与 `/runtime`（运行卷）。`cpamp-launcher` 在检测到独立 `/runtime` 挂载时会优先选中 `/runtime`，此时**只备份 `/data` 会静默遗漏受管 CPA 的 `destination/{config.yaml,auth/}`、插件、Supervisor 状态与控制面槽位**。

### 双卷同点停机备份

1. 先用窄格式同时核对运行容器的固定镜像 ID 与 `/data`、`/runtime` 挂载对应的真实 Docker 卷名（另行保留迁移生成的备份卷与 `--state-dir` 状态目录，它们不能替代本次实况备份）；若该实例以 `--history-mode deferred` 升级，请先确认后台历史回填已完成（`cpamp upgrade status --json` 中不再等待回填），或一并记录其只读 `/upgrade/source` 挂载与 `CPAMP_BACKFILL_READER_SOCKET` 环境变量：

```bash
V2_CONTAINER='REPLACE_WITH_V2_CONTAINER'
docker inspect --format 'Image={{.Image}}' "$V2_CONTAINER"
docker inspect --format '{{range .Mounts}}{{println .Destination .Type .Name .Source}}{{end}}' "$V2_CONTAINER"
```

2. 确认无其他容器写入这两个卷后，先核验传入的卷名与容器实际挂载完全一致，再在同一停机点成对归档 `/data` 与 `/runtime` 并校验完整性（将下方占位变量替换为第 1 步确认的真实值）：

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

两份归档的写入、gzip 检验和 tar 目录读取全部通过后才会重新启动容器；卷名核验失败则不会停机，归档任一步失败则保持停机，排查后换用新的空备份目录重试。

### 双卷恢复要点

- **适用前提（延迟回填边界）**：仅恢复 `cpamp-data.tgz` 与 `cpamp-runtime.tgz` 的自包含双卷流程适用于**普通同步升级或延迟历史回填已完成的实例**。若备份时仍处于 `--history-mode deferred` 回填未完成状态（且默认命名卷模式暂不支持 `--detach-backfill-source`），替代容器还必须保留原只读 `/upgrade/source` 挂载及 `CPAMP_BACKFILL_READER_SOCKET` 等回填环境，否则未回填的历史数据会中断。
- **保持原始双卷布局成对恢复**：创建**两个全新的空卷**（分别对应 `/data` 与 `/runtime`），先停止原容器并核对两个新卷均为空，再用同一固定镜像以 `-u 0:0 --entrypoint tar` 配合 `--numeric-owner` 分别将 `cpamp-data.tgz` 解压到新 `/data` 卷、将 `cpamp-runtime.tgz` 解压到新 `/runtime` 卷，两卷均解压校验完成后再创建替代容器。
- **按原运行契约拉起替代容器**：使用与原容器一致的固定镜像、端口/监听、网络、`CPAMP_PUBLIC_ORIGIN`、必要环境变量及原始挂载布局（`/data` + `/runtime`，以及延迟回填未完成时的只读 `/upgrade/source`）创建并启动替代容器；在退役原容器前，先完整核对 Admin 登录、CPA 运行与凭据状态、Client Key、历史/coverage 完整性、生效 Runtime 根与槽位状态。
- **严禁混搭拓扑**：切勿给单根 `/data` 恢复实例多挂一个空的 `/runtime` 卷（启动器会优先选中空 `/runtime`，使已恢复的 `/data/runtime` 失效）；也切勿把双卷备份中的 `cpamp-runtime.tgz` 漏解或误放到未挂载路径下。

## 恢复到新的宿主目录

停止原实例并保留原目录。选择另一处空目录，先按[宿主目录预检](../deployment/host-bind-storage.md)用 `cpamp-launcher storage-check --require-empty` 验证文件系统（此时不初始化存储身份）。离线解开已验证的完整 `/data` 归档，保留原数字 UID/GID、权限和 `.cpamp-storage-id`。将 `CPAMP_DATA_DIR` 改为恢复目录；如已固定存储身份，启动前用 `storage-check --expect-storage-id` 核对备份中的 `CPAMP_STORAGE_ID`。使用保留的镜像摘要、Compose 配置与环境文件启动，执行与命名卷恢复相同的登录、CPA、历史及 Gateway 验证。不要让原实例与恢复实例同时处理同一 CPA 队列。

## Manager 离线快照（`manager-data-snapshot`）的边界

`manager-data-snapshot` 在停止服务后为数据库、WAL/SHM、rollback journal 和 `data.key` 创建带完整性清单的快照；**不包含 `usage.sqlite.manager.lock`、`usage-archives/`、自定义配置、`/data/runtime`、`/data/runtime-secret` 或外部 CPA**，不能替代全量备份。Fresh 的非空 `usage.sqlite.manager.lock` 保存与数据库身份绑定的准入凭据，不能删除、清空或用其他安装的文件替代；仅在新目录恢复 Manager 快照不足以恢复 Fresh 实例。整实例恢复请使用上文同次全卷归档，以一并恢复该凭据、归档分片及 Runtime 状态。下面的命令只用于保留原实例其他状态的离线数据库快照；在原生 v2 包根目录执行（快照目录必须尚不存在）：

```bash
sudo ./bin/cpamp manager-data-snapshot create \
  --db-path "$PWD/data/usage.sqlite" --data-key-path "$PWD/data/data.key" \
  --snapshot-dir "$PWD/backup/manager-snapshot"
```

只有需要恢复时才运行：

```bash
sudo ./bin/cpamp manager-data-snapshot restore \
  --db-path "$PWD/data/usage.sqlite" --data-key-path "$PWD/data/data.key" \
  --snapshot-dir "$PWD/backup/manager-snapshot"
```

锁被占用时命令拒绝，先停止实际服务（macOS/Windows 无需 `sudo`，先分别执行 `./cpampctl stop` 或 `.\cpampctl.ps1 stop` 再调用 `./bin/cpamp` 或 `.\bin\cpamp.exe`）。Docker 可在 `docker compose stop` 后使用同一 Compose 的 `docker compose run --rm --no-deps --user 10002:10002 -v "$SNAPSHOT_PARENT":/snapshots --entrypoint /usr/local/bin/cpamp cpamp manager-data-snapshot ...`（确保宿主机挂载目录对 UID `10002` 可写），指定 `/data/usage.sqlite`、`/data/data.key` 和尚不存在的快照子目录。Native 完整备份/恢复还要包括同次的 `data/runtime/` 及 `run/` 中的 secret，保留属主/权限。

External 的 CPA 配置、OAuth 凭证及进程由操作者独立备份/恢复；Manager 快照不会备份远端主机。只保留配置的导出也不是 v2 完整升级路径。

## 升级前自动快照与事后人工恢复（`restore-pre-migrate`）

执行签名槽位激活或跨代际 SQLite schema 迁移前，Manager 会在 `<dataDir>/backups/` 下自动生成带完整性清单的快照目录（在线槽位切换前通过 `VACUUM INTO` 生成 `pre-slot-*`，跨代 schema 迁移前生成 `pre-migrate-gen*`），内含 `usage.sqlite`、WAL/SHM/journal、`data.key` 与 `snapshot-manifest.json`。

仅在槽位进入 `recovery_required` 锁定态，或管理员明确决定**丢弃升级提交后新写入的业务数据**并回退数据库时，先停止完整服务再运行 `restore-pre-migrate`（必须显式传入 `--confirm`）：

```bash
docker compose stop
docker compose run --rm --no-deps --user 10002:10002 --entrypoint /usr/local/bin/cpamp \
  cpamp restore-pre-migrate --latest --db-path /data/usage.sqlite \
  --data-key-path /data/data.key --confirm
```

Linux 原生包（`linux/amd64` 与 `linux/arm64`）在停止 `systemd` 服务后执行（如需指定特定快照目录，将 `--latest` 替换为 `--snapshot-dir <绝对路径>`，恢复并确认版本匹配后再执行 `sudo systemctl start cpamp.service`）：

```bash
sudo systemctl stop cpamp.service
sudo ./bin/cpamp restore-pre-migrate --latest \
  --db-path "$PWD/data/usage.sqlite" --data-key-path "$PWD/data/data.key" --confirm
```

- **macOS（`darwin/amd64`、`darwin/arm64`）**：单用户非 root 运行，无需 `sudo`。依次执行 `./cpampctl stop`（若已安装 LaunchAgent 则先卸载）、`./bin/cpamp restore-pre-migrate --latest --db-path "$PWD/data/usage.sqlite" --data-key-path "$PWD/data/data.key" --confirm`（或 `--snapshot-dir <绝对路径>`），确认版本匹配后执行 `./cpampctl start`（或重新加载 LaunchAgent）。
- **Windows（`windows/amd64`、`windows/arm64`）**：单用户运行。在 PowerShell 依次执行 `.\cpampctl.ps1 stop`、`.\bin\cpamp.exe restore-pre-migrate --latest --db-path .\data\usage.sqlite --data-key-path .\data\data.key --confirm`（或 `--snapshot-dir <绝对路径>`），确认版本匹配后执行 `.\cpampctl.ps1 start`。

恢复完成后，若此前跨越了 SQLite `schema_generation`，需同步将容器镜像或原生包切回匹配该数据库代际的旧版本再启动服务，否则新版本再次启动仍会重新执行前向迁移。该命令同样仅覆盖 SQLite 与 `data.key`，不能替代上文的全卷停机备份。

## 1.x 历史版本（升级前）

在将 `v1.14.10` 实例离线升级到 v2 前，先停止 1.x 服务并完整备份原 1.x 数据卷/目录（`usage.sqlite`、WAL/SHM、`data.key`、存在时的 `usage-archives/`、配置与 `secrets/`）。1.x（`maint/1.14`）部署的日常备份、恢复与离线 `store-cpa-connection` 步骤请参阅 1.x 历史版本文档：[备份与恢复（1.x 历史版本）](https://cpamp-docs.seakee.dev/v1/operations/backup.html)。
