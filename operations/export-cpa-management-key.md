# 导出 CPA Management Key

在灾难恢复、故障排查、数据迁移或退出 CPAMP 托管时，可使用离线 CLI 命令 `cpamp export-cpa-management-key` 导出内置受管（Managed）CPA 的 Management Key。

该命令仅面向 **v2 Managed（内置 CPA）** 部署（包括全新安装 **New Managed**、收纳迁移 **Adopt** 以及已验证完成的 **1.x 升级到 v2 Managed**），在服务停机后以只读方式解密并导出密钥。CPAMP 不会通过任何 HTTP API、Web UI、日志或调试接口返回可逆解密后的 CPA Management Key。

## 适用场景与不支持范围

| 场景 / 模式 | 是否支持 | 说明 |
| --- | --- | --- |
| Fresh **New Managed**（已提交） | 支持 | 从本地加密存储读取内置 CPA 的 Management Key |
| Fresh **Adopt**（已提交） | 支持 | 仅导出 CPAMP 托管目标 CPA 的 Management Key，不会导出旧源 CPA 密钥 |
| 1.x → v2 **Upgrade Managed**（已验证完成） | 支持 | 校验升级记录、`upgrade_cpa_import_destination_v1` 与 `manager_config_v1` 一致后导出 |
| **External CPA** 模式（Fresh 或 Upgrade） | 不支持 | 外部 CPA 密钥由部署者自行管理，命令明确拒绝并返回非零退出码 |
| 未初始化 / 未提交 / 未完成升级 / 数据损坏 | 不支持 | 严格 fail-closed，不猜测、不自动修复、不自动生成 `data.key` |

## 执行前准备

1. **先停止整个 v2 服务**：执行 `docker compose stop`（原生包在 Linux 执行 `sudo systemctl stop cpamp.service`，在 macOS 执行 `./cpampctl stop` 或卸载 LaunchAgent，在 Windows 执行 `.\cpampctl.ps1 stop`），释放 Manager 进程锁。服务仍在运行时，命令会检测到锁被占用并明确报错拒绝导出。
2. **确认解密密钥可用**：命令需要对应的 `data.key` 文件（默认与数据库同目录的 `/data/data.key`），或与运行期一致的环境变量（`CPAMP_DATA_KEY` / `CPAMP_DATA_KEY_FILE` / `CPAMP_DATA_KEY_PATH` 及 `CPA_MANAGER_*` 兼容变量）。若显式传入 `--data-key-path`，则优先使用该路径并覆盖环境变量。缺失 `data.key` 时命令直接失败，**绝不会**生成新密钥。
3. **准备受控私有输出目录**：优先使用 `--output` 导出到宿主机上独立于 `/data`、不会被自动备份或共享同步的私有目录；不要写入 `/data`、代码仓库或公共临时共享目录。
4. **切勿手动删锁**：不要删除 `usage.sqlite.manager.lock`、WAL/SHM 文件或任何安装状态记录。

## 输出方式（二选一，互斥）

命令禁止在未指定输出目标时默认打印明文密钥；必须显式选择以下两种方式之一，且不能同时指定：

| 参数 | 用途 | 行为与约束 |
| --- | --- | --- |
| `--output <path>`（推荐） | 写入私有文件 | 以 `0600` 权限原子创建新文件（自动创建的缺失父目录为 `0700`）；拒绝覆盖已有文件，拒绝符号链接、硬链接、目录与 FIFO 等非普通文件；stdout 仅输出非敏感确认信息 |
| `--stdout` | 输出到标准输出 | 仅向 stdout 输出纯密钥（单行 `<key>\n`），便于脚本、管道或安全终端捕获；绝不把提示混入 stdout，任何错误仅输出到 stderr |

常用可选参数：

- `--db-path <path>`：指定 SQLite 数据库路径（默认按 `USAGE_DB_PATH`、`config.json` 或 `<USAGE_DATA_DIR>/usage.sqlite` 解析，Docker 容器内默认为 `/data/usage.sqlite`）。
- `--data-key-path <path>`：显式指定 `data.key` 路径（优先级高于环境变量；未指定且显式传入 `--db-path` 时，若未配置数据密钥环境变量，默认读取 `<db-dir>/data.key`）。

## Docker 部署（命名卷 `cpamp-data`）

在原 `docker-compose.yml` 所在目录与同一 Compose 项目中执行（沿用已固定 Digest 的镜像，避免用裸 `docker run -v cpamp-data:/data` 误建空卷）。

### 方式一：导出到私有文件（`--output`，推荐）

先在宿主机创建受控私有导出目录（独立于 `/data` 与备份目录），把属主设为容器内 Manager UID/GID `10002:10002`：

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

完成后宿主机上的 `/srv/cpamp-export/cpa-management-key.txt` 权限为 `0600`（属主 `10002:10002`），仅包含单行明文 CPA Management Key。使用完毕后请立即清理该文件与目录：

```bash
sudo rm -f /srv/cpamp-export/cpa-management-key.txt
sudo rmdir /srv/cpamp-export
```

### 方式二：仅输出纯密钥到标准输出（`--stdout`）

适合在受控终端或本地安全管道中直接捕获（例如导入密码管理器），注意避免被 shell 历史、录屏或 CI/共享日志记录：

```bash
docker compose stop
docker compose run --rm --no-deps -u 10002:10002 --entrypoint cpamp \
  cpamp export-cpa-management-key --db-path /data/usage.sqlite --stdout
docker compose up -d
```

若使用独立 `docker run`（先通过 `docker inspect` 确认实际数据卷名），也可将卷以只读方式（`:ro`）挂载进行离线导出：

```bash
docker stop <container-name>
docker run --rm --network none -u 10002:10002 --entrypoint cpamp \
  -v <actual-data-volume>:/data:ro \
  -v /srv/cpamp-export:/export \
  seakee/cpamp:<tag>@sha256:<digest> \
  export-cpa-management-key --output /export/cpa-management-key.txt
docker start <container-name>
```

## Docker 宿主目录存储（Bind Mount）

使用[宿主目录存储](../deployment/host-bind-storage.md)时，每条 `docker compose` 命令都必须沿用原部署的 `-f docker-compose.bind.yml`、`--env-file`、项目名及覆盖文件（如有），并将导出目录放在 `CPAMP_DATA_DIR` 之外：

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

## 原生包部署（Linux / macOS / Windows）

Linux（`linux/amd64` / `linux/arm64`，`systemd`）先停止完整的 launcher / `systemd` 服务（`sudo systemctl stop cpamp.service`），再在受控私有目录（非 `data/` 目录）执行，完成后重启原服务（`sudo systemctl start cpamp.service`）：

```bash
sudo install -d -m 0700 /root/cpamp-export
sudo ./bin/cpamp export-cpa-management-key \
  --db-path "$PWD/data/usage.sqlite" \
  --output /root/cpamp-export/cpa-management-key.txt
```

- **macOS（`darwin/amd64`、`darwin/arm64`）**：单用户非 root 运行，无需 `sudo`。在包根目录先停止服务（`./cpampctl stop`，若已安装 LaunchAgent 则先卸载），在 `data/` 之外的私有目录（例如先 `install -d -m 0700 "$HOME/cpamp-export"`）执行 `./bin/cpamp export-cpa-management-key --db-path "$PWD/data/usage.sqlite" --output "$HOME/cpamp-export/cpa-management-key.txt"`（或改用 `--stdout`），完成后执行 `./cpampctl start`（或重新加载 LaunchAgent）。
- **Windows（`windows/amd64`、`windows/arm64`）**：单用户运行。在包根目录的 PowerShell 中先执行 `.\cpampctl.ps1 stop`，导出到 `data\` 之外的私有路径（例如 `.\bin\cpamp.exe export-cpa-management-key --db-path .\data\usage.sqlite --output "$env:LOCALAPPDATA\cpamp-export\cpa-management-key.txt"` 或改用 `--stdout`），完成后执行 `.\cpampctl.ps1 start`。

如果数据密钥不是存放在默认的 `data/data.key`（Windows 为 `data\data.key`），而是通过环境变量或自定义路径管理，可相应传入 `--data-key-path /path/to/data.key` 或在执行环境中设置 `CPAMP_DATA_KEY` / `CPAMP_DATA_KEY_FILE` / `CPAMP_DATA_KEY_PATH`。导出并重启原服务后，请及时删除导出的明文文件。

## 安全注意事项

::: warning 妥善保管并及时清理导出密钥
- **隔离存放**：导出目标文件必须放在受控私有目录（如独立的 `0700` 目录），避免写入 `/data`、会被[全量停机备份](./backup.md)或外部同步工具自动采集的目录，以及多用户共享目录；若目标位于数据目录或 `data.key` 所在目录内，命令会在 stderr 输出额外告警。
- **用完即删**：完成灾备恢复、排查或迁移后，立即删除导出的明文密钥文件（或安全转入密码管理器 / 密钥库）。
- **防止泄露**：不要把 `--stdout` 输出粘贴到工单、聊天记录、公开日志或终端录屏；不要将密钥放入命令行参数（环境变量或私有文件更安全）。
- **职责边界**：CPA Management Key 仅用于直接管理 CPA 网关（`/v8/management/*`），请勿与 CPAMP Admin Key 或客户端推理 Client Key 混用，详见 [CPAMP 与 CPA 如何协作](../guide/runtime-model.md)。
:::

::: details 高级：命令内部机制与只读保障
`cpamp export-cpa-management-key` 按以下顺序执行并保证全程只读不改源库：

1. 先校验 `--output` / `--stdout` 互斥参数及输出目标预检（拒绝已有文件、符号链接、硬链接、目录与非普通文件）。
2. 对 `<db-path>.manager.lock` 获取独占进程锁：当既有锁文件存在时（标准停机部署），以只读文件描述符加锁，兼容 `:ro` 只读挂载且零写入 `/data`；当独立恢复的快照目录缺少 `.manager.lock` 时，会在可写目录下回退创建 `.manager.lock` 以阻止并发 Manager 启动（只读文件系统下缺少锁文件则按只读锁错误拒绝）。锁被占用、权限不足、符号链接/硬链接、只读文件系统或不支持文件锁均按独立错误类别返回。
3. 通过隔离只读 SQLite 快照访问数据库：无未合并 WAL 时直接使用 `mode=ro&immutable=1` + `PRAGMA query_only=ON`；存在未合并 `-wal` 时先校验摘要并复制到系统临时目录中的 `0700` 私有副本再只读回放，绝不触发 migration，也绝不修改源 `usage.sqlite`、`-wal`、`-shm` 或 `data.key`。
4. 严格校验安装身份与存储一致性（Fresh `NewManaged` / `AdoptExisting` 校验 `DestinationConnectionIdentity` 与 `manager_config_v1`；完成升级的 Managed 校验 `upgrade_operations`、`upgrade_cpa_import_destination_v1`、可选旧镜像 `upgrade_cpa_destination`、`manager_config_v1` 与 `setup` 权威一致性），校验 `enc:v1:...` 密文信封格式后再加载已有 `data.key` 解密并校验密钥格式。
5. 复核快照稳定性与进程锁仍有效后，再以原子无覆盖方式落盘 `0600` 文件或输出纯密钥到 stdout。
:::

## 常见问题排查

- `stop Manager Server and retry`：Manager 进程仍在运行并持有 `.manager.lock`。确认 `docker compose stop`、`systemctl stop`、`./cpampctl stop` 或 `.\cpampctl.ps1 stop` 已彻底完成；切勿手动删除锁文件。
- `permission denied` / `symlink, hardlink, or regular-file validation` / `the data filesystem is read-only`：分别表示运行 UID 权限不匹配（Docker 请使用 `-u 10002:10002`）、数据库或锁文件存在非法符号链接/硬链接，或缺少既有 `.manager.lock` 且文件系统只读。命令不会把这类异常误报为“服务正在运行”。
- `only supports Managed (built-in CPA) installations`：当前库为 **External CPA** 模式，CPAMP 不托管该 CPA 实例，请直接使用外部 CPA 自身的 Management Key。
- `data key file not found` / `decrypt Managed CPA management key`：`data.key` 缺失、路径不对或与 `usage.sqlite` 不匹配。确认与备份配套的 `data.key` 或 `CPAMP_DATA_KEY*` 环境变量；缺失 `data.key` 时请从完整备份恢复，见[备份与恢复](./backup.md)。
- `output file ... already exists; refusing to overwrite`：目标路径已存在文件、链接或目录，请换一个不存在的文件路径或清理旧文件后重试。
