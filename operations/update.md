# 更新 CPAMP

## v2 Beta：从 1.x 升级，不是原地换镜像

::: warning 支持的来源、停止条件与验证范围
- **支持已证明的 v1.14.x 来源**：预检同时核对 1.x 的物理 schema 与语义 profile（历史、定价、覆盖、身份等）后才放行。不是要求精确 `v1.14.10`，也不代表任意 1.x 都能直升；更早的 1.x 先在原部署内升级到受支持的 v1.14.x 并验证。来源补丁未知时保持未知，`--source-version` 只是如实声明，不会把不兼容格式变成兼容。
- **CPA 只支持 v8 主版本**（`8.0.0` 起、含 8.x；拒绝 7.x 与 9+，也不承诺未来主版本）。当前 `v2`（`v2.0.0-beta.3+`）`full` 镜像内置官方固定 `v8.1.29`（历史 `v2.0.0-beta.1` / `beta.2` 为 `v8.0.55`、`v2.0.0-beta.3`–`v2.0.0-beta.7` 为 `v8.1.12`）；Managed 导入要求原 1.x 托管 CPA 已是 CPA v8（`>= v8.0.55`，低于 v8 必须先在 1.x 栈内升级并验证再停机）；External 要求外部 CPA 已是 CPA v8 并提供 v8 配置文档。
- **结构上不支持或无法安全归类的来源、配置与加密路径在停机前拒绝**：例如使用外部 `CPA_MANAGER_CONFIG`、外部 data-key secret 或 `config.json` 挂载的旧 Manager，无法安全归类的数据路径，嵌套来源挂载，多个不同发布端口，或 `host`/`none` 网络；拒绝时不会停止旧服务。来源数据本身的 schema/profile 由停机后的离线预检判定，不兼容时不会写入目标，原数据不变，修正后按同一 `--state-dir` 恢复或显式回滚。
- 本页的 Docker 升级流程面向 **v2 Beta 预发布通道**，升级前仍请先做好完整离线备份，且不要在未验证回滚方案的情况下直接操作关键生产实例。如需交给 AI Agent 执行升级，请配合 [AI Agent 部署与升级指南](../deployment/agent-playbook.md) 的安全护栏操作。
:::

默认 Docker 升级不再要求人工拼接一次性 CLI。运行与所选 v2 源码同版的 `bin/upgrade-cpamp-v2.sh`，由它完成来源发现、备份、copy-in、对账与独立目标创建，再在浏览器完成 CPA 与访问入口决策。旧的多命令 `run`/`cpa-import`/`verify`/属主修正循环只是 CLI 高级路径（见下方 CLI 引擎），不是常规 Docker 流程。镜像的 `full`/`slim` 能力见 [v2 Docker 安装](../deployment/docker.md)；Linux（`linux/amd64` 与 `linux/arm64`）原生包 1.x → v2 迁移请使用内置引导命令，见下方 [Linux Native 1.x → v2 引导迁移](#linux-native-1x-v2-guided-migration)。

### 第 1 步：准备脚本、镜像与独立状态目录

1. **固定精确 v2 镜像**：`--image` 必须是实际 v2 版本的完整引用，例如 slim 的 `seakee/cpamp:2.0.0-beta.1`、full 的 `seakee/cpamp:2.0.0-beta.1-full`，或带 `@sha256:<digest>` 的完整摘要（注：`v2.0.0-beta.1` / `beta.2` 仅提供 `linux/amd64` 并内置 CPA `v8.0.55`；`linux/arm64` 与内置 CPA `v8.1.29` 需使用 `v2.0.0-beta.3+`（`v2.0.0-beta.3`–`v2.0.0-beta.7` 内置 `v8.1.12`））。不接受 `latest`、`slim`、`full` 这类浮动标签；脚本还会核对镜像内 OCI version 与 40 位 revision，因此本地自建且无这些标签的镜像不能作为目标。该版本是否已发布见[发布资产与门禁](../reference/releases.md)。
2. **取得并审阅脚本**：`bin/upgrade-cpamp-v2.sh` 是自包含单文件脚本（已内置 `docker-compose.bind.yml` 模板）。未克隆仓库的宿主机可直接按目标发布 tag 下载（将 `TARGET_TAG` 替换为目标发布 tag，例如 `TARGET_TAG='REPLACE_WITH_RELEASE_TAG' && curl -fsSLO "https://raw.githubusercontent.com/cpamp-hq/cpamp/${TARGET_TAG}/bin/upgrade-cpamp-v2.sh"`），也可从本地仓库提取（`git show "${TARGET_TAG}:bin/upgrade-cpamp-v2.sh" > upgrade-cpamp-v2.sh`）；请先审阅保存后的本地文件，再执行运行。更多单文件脚本用法见 [脚本手动部署与升级](../deployment/installer.md)。
3. **选择独立状态目录**：`--state-dir` 保存操作清单（不含凭证）。它必须位于原 Manager 数据、CPA 配置/认证目录之外，也要避开经符号链接、VM 共享别名或当前工作目录解析后仍落在这些目录内的位置；默认在当前目录创建 `.cpamp-v2-<Manager ID 前缀>`。脚本会在创建目录前拒绝重叠路径。
4. **保持原数据只读**：原 1.x 容器不会删除，原数据、配置和认证不改写。默认新建 `/data`、`/runtime` 与备份三个独立卷；也可[直接升级到宿主目录](#host-bind-upgrade)。升级前仍建议按[备份](./backup.md)另行保留原数据副本。

### 第 2 步：在 Docker 宿主机运行脚本

以下命令是模板，必须替换全部尖括号占位符；不要照抄示例值。

```bash
bash upgrade-cpamp-v2.sh \
  --image '<实际v2镜像完整引用：固定版本标签或@sha256摘要>' \
  --manager '<旧Manager容器名或ID>' \
  --cpa '<关联CPA容器名或ID>' \
  --cpa-version '<实际CPA-v8版本>' \
  --source-version '<实际v1.14.x版本>' \
  --mode managed \
  --state-dir '/绝对路径/独立状态目录'
```

先不要加 `--confirm`（也可先加 `--plan-only` 做只读元数据预览：不拉取镜像、不停容器、不创建状态目录，也不持久化授权）。脚本会只读检查来源与挂载，打印将停止的对象、备份、目标卷、发布端口、origin、网络与 CPA 影响。确认计划无误后，按提示输入 `UPGRADE` 确认停止原 Manager；若为 `--mode managed`，脚本还会要求二次输入 `STOP-CPA-IMPORT` 单独确认该 CPA 为独占且允许停机导入配置/凭据。非交互模式下，`--mode external` 仅需 `--confirm`，而 `--mode managed` 必须同时显式传入 `--confirm` 与 `--authorize-cpa-stop-import`（缺少后者会在拉镜与停机前直接中止）；`--confirm` 只跳过交互确认，不代表脚本替你核对了计划。

- 不传 `--manager` 时，脚本只接受唯一的旧 Compose Manager（`cpa-manager-plus` 服务）；不传 `--cpa` 时按同一 Compose 项目查找关联 CPA，找不到唯一对象会要求显式指定。旧 Manager 的数据目录必须与 `usage.sqlite`/`data.key` 同处一个精确挂载，不能靠挂宿主大目录绕过。
- `--mode managed`（在来源 CPA 的配置与认证挂载都可用时的默认值）只停止选中的旧 Manager 与经单独授权的关联旧 CPA（若恢复未记录 CPA 授权且尚未创建目标容器的旧版状态目录，含 `prepared` 至 `reconciled` 阶段，会在停机或挂载 CPA 创建目标前要求补齐该授权；已创建/已部署目标及 `--rollback` 不受影响。`cpa_stop_import_authorized` 为前向兼容 manifest 键，新脚本可读取旧状态，但旧版脚本会拒绝未知键，因此恢复或回滚新授权操作须保留同版或更新版 `upgrade-cpamp-v2.sh`，切勿手工删改 manifest）；`--mode external` 只停止旧 Manager，旧 CPA 继续运行，且拒绝传入 `--authorize-cpa-stop-import`。旧容器不会被删除，原数据不会被修改。
- 省略 `--source-version`/`--cpa-version` 时，脚本与引擎按镜像标签、OCI version 和实际证据判定；无法证明的版本保持未知。需要时用它们如实声明，它们不是格式或版本门禁的覆盖开关。
- 其他可选参数：`--source-mount`（旧 Manager 的数据挂载目标）、`--network`（外部 CPA 所在的既有 Docker 网络）、`--public-host`/`--public-origin`（见下文）、`--scratch-dir <dir>`（将大库升级期间的临时 scratch 快照目录放到另一块磁盘或挂载点；会在 `--confirm` 与停机前校验非符号链接、非已有非目录路径且不与来源、目标、状态目录或 CPA 挂载重叠，且不能与 `--rollback` 同时使用）。脚本不会把 Docker socket 暴露给 Web 或 Manager，也不会递归修改来源或运行时属主；Manager 保持 `10002`，只由临时受限 root worker 执行固定的目标属主修复。
- 若脚本对账后需要历史决策，仍会打印 Upgrade-only UI 地址；确认必须留在浏览器逐项完成，脚本不会静默接受缺口。

### 第 3 步：在浏览器完成 CPA 与访问入口

打开脚本打印的 Upgrade UI 地址，使用**原 Manager 管理员密钥**登录（不是 CPA Management Key）。未完成升级时脚本打印的是本机探测返回 `200` 的固定引导面 `/.well-known/cpamp-bootstrap/ui`；不要假设根路径 `/` 能进入升级页面，也不要手工改写地址。身份来自复制后的原库，沿用原管理员密钥，不创建新 key。未完成升级时 `/health` 可能返回 `503`，这是正常的；不要用 `/health` 判定升级失败。

1. **只读预检与历史确认**：按页面列出的历史日与 parity 缺口确认。接受缺口只代表知悉，不代表恢复已删除事件；当差异日期超过单页展示上限（366 天）被截断时，建议先核对完整对账报告，再在页面显式勾选确认全部历史差异日期后继续。
2. **选择 CPA 目标**：选「内置 Managed CPA · 推荐」导入来源 CPA，或选「外部 External CPA · 备选」显式连接独立可达的 CPA。Managed 必须**显式**选择「保持插件关闭（推荐）」或「启用插件」；插件可能运行高权限能力。`full` 镜像引擎已就绪；`slim` 需先按向导准备官方固定版本的 CPA 产物（下载或上传并校验摘要）。
3. **访问入口前缀**：Managed 配置管理入口与独立推理前缀（默认两套独立随机 16 位，可各自自定义；共用需显式勾选）；External 只配置管理前缀，模型推理仍直连外部 CPA。不要把安装/引导端点或管理 API（例如 `/.well-known/cpamp-bootstrap`、`<控制前缀>/api/v2/*`）当成模型 API，模型流量只走推理前缀或外部 CPA 地址。
4. **完成升级验证**：「完成升级验证」是唯一完成门禁；通过后点「激活 v2 并重启」，由受控容器重启让已提交路由生效。
5. **最终验收**：打开规范控制台 `<origin><控制前缀>`（不加 `/ui`；管理 API 位于 `<控制前缀>/api/v2/*`），用原管理员密钥登录。Managed 用正确 Client Key 请求 `<origin><推理前缀>/v1/models` 应返回 `200`，错误 key 应返回 `401`；External 则直接验证外部 CPA 的模型入口。之后不要再运行常规终端迁移命令（`cpa-import`/`verify`/属主修正或反复 `docker compose up`）；需要恢复时回到脚本同一 `--state-dir`。

完成页可以复制不含密钥的接入地址。若只忘记前缀，用 [`cpamp access show`](../deployment/docker.md#忘记接入前缀) 在目标 v2 容器内查询，不需要重跑升级或保留原 `--state-dir`。

### 升级后数据、凭据与运维命令在哪里 {#where-upgraded-data-lives}

1.x 原部署目录和原容器不会被原地改写（旧容器停在退出状态，供回滚保留），新写入的数据与受管 CPA 凭据统一位于新的 v2 存储目标中：

| 部署形态 | Manager 数据（`usage.sqlite` / `data.key`） | 生效 Runtime 根（`R`） | 日常容器/服务管理 |
| --- | --- | --- | --- |
| 默认 Docker 命名卷升级（未传 `--target-data-dir`） | 独立数据卷 `cpamp-v2-<id>-data` → `/data` | 独立运行卷 `cpamp-v2-<id>-runtime` → `/runtime`（另有备份卷） | 独立容器 `cpamp-v2-<id>`（不在原 1.x `compose` 项目内；完整备份须**同时归档 `/data` 与 `/runtime`**） |
| Docker 宿主目录升级（`--target-data-dir` + `--handoff-compose`） | 宿主机 `<target-data-dir>` → `/data` | `<target-data-dir>/runtime`（容器内 `/data/runtime`） | 按交接输出的完整 `-f <compose> -f <override> --project-name <proj> --env-file <env>` 执行 `docker compose` |
| Linux / macOS / Windows Native | `<home>/data/` | `<home>/data/runtime/` | Linux 用 `sudo systemctl status/restart/stop/start <unit>`；macOS 用 `./cpampctl` 或 LaunchAgent；Windows 用 `.\cpampctl.ps1` |

- **已激活 Managed CPA 的生效目录（Fresh Managed 与 Migrated Managed 一致）**：生效 `config.yaml` 与 OAuth 凭据位于 `R/supervisor/destination/{config.yaml,auth/}`，插件与插件数据位于 `R/gateway/{plugins/,data/}`；`R/gateway/{config.yaml,auth/}` 仅为引导态配置，不是激活后的权威凭据目录。External 模式没有本地受管 CPA 凭据目录。
- **日志与宿主机权限预期**：受管 CPA 默认 `logging-to-file: false`，排查日志优先看容器日志（`docker logs`）或 `journalctl -u <unit>`，而非 `R/gateway/logs/`。Docker 与 Linux Native 对数据与运行时目录实施多角色严格权限（`/data` 为 `0:10002 01771`、`supervisor/` 为 `0:10001 0710`、`gateway/` 为 `10001:10001 0700`），普通非 root 用户 `ls` 报 `Permission denied` 属于预期，查看请使用 `sudo`，**切勿**手工 `chmod`/`chown -R`。

### 第 4 步：恢复、重跑与显式回滚

只读核对升级阶段、已记录存储与容器状态时，使用严格只读的 `--status`（需使用包含 `--status` 的同版或更新版 `upgrade-cpamp-v2.sh`；零锁创建、零文件写入、不执行 `docker exec`，不触发交接或回填剥离）；需要恢复未完成步骤时，再使用同一 `--state-dir` 重跑脚本。脚本会绑定原来的 Manager/CPA 身份、镜像、卷、挂载与 origin；与记录冲突的参数会被拒绝，而不是覆盖。已完成并激活的操作重跑时，脚本打印 `<origin><已提交控制前缀>`，直接打开该地址（不要添加 `/ui` 或回到已退役的 `/.well-known/cpamp-bootstrap/ui`）。

```bash
# 严格只读查看当前升级状态、存储位置与可用命令（零写入、零容器变更）
bash upgrade-cpamp-v2.sh --state-dir '/绝对路径/独立状态目录' --status

# 恢复未完成的升级步骤
bash upgrade-cpamp-v2.sh --state-dir '/绝对路径/独立状态目录'

# 显式回滚到原 1.x 容器
bash upgrade-cpamp-v2.sh --state-dir '/绝对路径/独立状态目录' --rollback
```

`--rollback` 是显式操作：脚本先核对来源身份、已验证的目标与操作卷/目录，再停止该目标，并只重启升级前实际在运行的旧容器。它**不会**把 v2 写入反向迁移回 1.x；v2 的数据、备份和运行时存储保留用于诊断并再次打印。回滚后不要继续同一操作，新的升级必须重新评估来源。

### 直接升级到宿主目录 {#host-bind-upgrade}

默认仍用命名卷。若要选择[单一宿主目录存储](../deployment/host-bind-storage.md)，在第 2 步命令中添加 `--target-data-dir`。此时一个绑定到 `/data` 的目录取代新目标的数据卷和运行时卷，仍保留独立的升级备份卷。选择受支持的 Linux 本地文件系统上已存在的空目录，不能是符号链接，也不能与 `--state-dir` 或原 Manager/CPA 的挂载重叠。脚本在**停止 1.x 前**用固定镜像运行 `cpamp-launcher storage-check --require-empty`。失败时请修正目标或继续用默认命名卷。不要提前准备存储身份：升级脚本会自行初始化并固定 `CPAMP_STORAGE_ID`。

按第 1 步将 `CPAMP_IMAGE` 设为确切的已发布 v2 镜像引用。此示例使用自动探测；如有需要，添加第 2 步中的来源、网络与公开 origin 参数。

```bash
mkdir -p /srv/cpamp/data
bash bin/upgrade-cpamp-v2.sh \
  --image "$CPAMP_IMAGE" \
  --target-data-dir /srv/cpamp/data \
  --state-dir /srv/cpamp/upgrade-state
```

按第 3 步在升级界面完成对账、激活和验证。然后使用**同一**状态目录，将运行中的 v2 交给 `docker-compose.bind.yml` 的 `cpamp` 服务：

```bash
bash bin/upgrade-cpamp-v2.sh --state-dir /srv/cpamp/upgrade-state --handoff-compose
```

可选交接参数：`--compose-file PATH`、`--compose-project NAME` 和 `--handoff-env-file PATH`。脚本写出 Compose 环境文件和覆盖文件，在停止临时升级容器前验证渲染后的项目，验证替代服务成功后才移除原容器。保存脚本打印的完整四段参数调用模板（`-f <compose> -f <override> --project-name <project> --env-file <env>`），并保留状态目录、环境文件及覆盖文件。若原 Manager 使用了 `--inherit-env`，覆盖文件仅通过 `${NAME}` 引用变量名而不落盘值，重建服务（`up -d`）前须自行提供对应可信环境变量并清理宿主冲突的 `COMPOSE_*`/`CPAMP_*`；同时交接环境将 `CPAMP_IMAGE` 固定为本地镜像 ID，常规控制面更新请走应用内槽位热更新，不要直接裸跑 `docker compose pull && docker compose up -d`，也不要对同一绑定目录另行执行 `docker compose up`。

若大库升级使用了 `--history-mode deferred`（可配 `--hot-window`），服务激活与历史回填解耦：浏览器激活后先开放业务，待后台历史回填完成且 `cpamp upgrade status --json` 报告 `canRemoveSourceMount=true` 后，再对已交接的 `--target-data-dir` 部署执行 `bash bin/upgrade-cpamp-v2.sh --state-dir /srv/cpamp/upgrade-state --detach-backfill-source` 剥离只读旧源挂载（默认命名卷模式暂不支持 `--handoff-compose` 与 `--detach-backfill-source`）。交接或剥离中断时，用相同状态目录重跑 `--handoff-compose` 或 `--detach-backfill-source` 从已记录检查点继续；仅作只读核查请始终使用 `--status`。

```bash
bash bin/upgrade-cpamp-v2.sh --state-dir /srv/cpamp/upgrade-state --rollback
```

回滚会核验并停止 v2 后才重启原 1.x 容器。如果 Compose 重建过服务，替代容器必须匹配记录的操作、项目及绑定挂载。如果交接后的服务已彻底删除，核实后可用 `--rollback --confirm-v2-removed` 重试；该参数不会忽略 Docker 检查错误，也不允许在其他容器仍占用目录时重启 1.x。回滚保留 v2 目录与备份，不会把 v2 写入同步回 1.x。

### 误挂 1.x 数据卷时

1.x 的锁文件与 `data.key` 属主是 `0:0`，而 v2 Manager 以 `10002:10002` 运行；把原 1.x 卷直接挂到 v2 的 `/data` 不受支持，会停在只读引导页并报告 `source_ownership_unavailable`，此时原数据库与密钥未被修改。

- **正确做法**：停止那个手工挂载的容器，保留原 1.x 容器与卷不动，改用同版 `bin/upgrade-cpamp-v2.sh` 对原 Manager 执行升级。脚本以只读来源挂载和临时受限 worker 读取原卷，不需要改动原文件属主。
- **不要**对原 1.x 数据、`/data` 或 `/data/runtime` 手工执行 `chown`，也不要重新初始化原安装或删除锁文件来强行打开页面。无法按标准流程恢复时先保持原数据不变，并在宿主机检查原部署。

### 公网 origin 与 External 网络边界

- 通过受控 TLS 反向代理或远程 Docker 访问时，用 `--public-origin 'https://<你的实际origin>'` 明确声明浏览器使用的固定 http(s) origin（也可用 `CPAMP_PUBLIC_ORIGIN`，两者冲突会被拒绝）。origin 会持久化并绑定到目标容器环境；`--public-host` 只用于生成显示地址，不是 TLS 权威。服务端不会信任可伪造的 `X-Forwarded-Proto`，不要靠该头推断 HTTPS 或 origin。
- External 只设置管理入口前缀，模型推理仍直连外部独立运维的 CPA。若先用 `--mode managed` 准备，脚本会停止原 CPA；此时改选 External 必须另行提供一个已运行且可达的 CPA，升级页面不能启动 Docker 容器。
- External 地址必须同时被目标容器和实际客户端访问到；跨 Docker 网络时用 `--network` 接入既有网络，不要假设 Docker 内部 DNS 名在外部网络或宿主机上可用。

### Linux Native 1.x → v2 引导迁移（`cpampctl migrate-from-v1`） {#linux-native-1x-v2-guided-migration}

Linux（`linux/amd64` 与 `linux/arm64`）原生包部署（`v1.14.x`）同样不需要手动拼接多条底层 CLI。校验并解压与宿主机同架构的 `cpamp-native-v2_<ver>_linux_amd64.tar.gz` 或 `cpamp-native-v2_<ver>_linux_arm64.tar.gz`（`linux_arm64` 自 `v2.0.0-beta.3+` 起提供）到 `/opt/cpamp`（或先解压在 `/opt/cpamp` 之外再运行 `./cpampctl migrate-from-v1 --home /opt/cpamp` 自动发布包文件）后，使用内置 `cpampctl migrate-from-v1` 完成引导迁移；包布局与服务细节见 [原生包部署](../deployment/native.md#migrate-from-v1)。

- **root 与 `ProtectHome=true` 约束**：`--confirm` 与 `--rollback` 必须通过 `sudo` 以 root 运行（dry-run 也建议加 `sudo`）。由于 `cpamp.service` 设置了 `ProtectHome=true`，1.x 数据目录（`--from-data-dir` 或自动探测）、可选 1.x CPA 目录（`--from-cpa-dir` 或 `<from-home>/cpa`）、目标 `--home`、目标 `USAGE_DATA_DIR` 与 `CPAMP_RUN_DIR` 均**不得**位于 `/home`、`/root` 或 `/run/user` 下；命中任一路径时命令会在停止 1.x 前直接拒绝。
- **空目标与 CPA v8 要求**：目标 `USAGE_DATA_DIR`（默认 `<home>/data`）必须为空且不与 1.x 目录或 `--state-dir` 重叠，路径与祖先目录不得含符号链接；若原 1.x 托管了 CPA，停机前须已升级至 **CPA v8**（推荐 `v8.1.29`；不在 `<from-home>/cpa` 时显式传入 `--from-cpa-dir <v1-cpa-dir>`）。若 1.x CPA 的 `config.yaml` 为未声明 `config-version: 8` 的 v7 布局，须传 `--from-cpa-version <8.x>`（别名 `--cpa-version`）确认 CPA v8 发行版（`v8.0.0+`），该值写入 `<home>/cpamp.env` 的 `CPAMP_UPGRADE_CPA_VERSION`；其他 `config-version` 值直接拒绝。若 1.x CPA 由独立 systemd 单元运行，传 `--from-cpa-service <unit>` 让迁移停止并禁用该服务、并在失败或 `--rollback` 时恢复；否则检测到仍引用 `--from-cpa-dir` 的在运行 1.x CPA 进程时会在暂存迁移前拒绝。
- **监听地址与常用选项**：`--http-addr <ADDR>` 设置公开 Ingress 监听地址（默认 `0.0.0.0:18317`），并同时持久化到 systemd unit 与 `<home>/cpamp.env` 的 `HTTP_ADDR`；前置本地反向代理时推荐 `--http-addr 127.0.0.1:18317`。其余常用选项包括 `--source-version <v1.14.x>`（可选；省略时不虚构版本号，由预检按源库实际 schema 判定）、`--state-dir <dir>`（默认 `/var/lib/cpamp-v2-upgrade`）、`--service-name <unit>`（默认 `cpamp.service`）、`--no-systemctl`（仅暂存文件与 unit，不执行停旧启新）与 `--scratch-dir <dir>`（大库临时 scratch 分流）。

```bash
# 1. 只读 dry-run：检查 1.x unit/env/data/CPA 并打印完整计划（不停止 1.x，不写入文件）
sudo /opt/cpamp/cpampctl migrate-from-v1 \
  --from-home <v1-home> \
  --from-service <v1-unit> \
  --public-origin https://cpamp.example.com

# 2. 确认计划与离线备份后执行迁移（按需补充 --from-data-dir / --from-cpa-dir / --home / --state-dir）
sudo /opt/cpamp/cpampctl migrate-from-v1 \
  --from-home <v1-home> \
  --from-service <v1-unit> \
  --public-origin https://cpamp.example.com \
  --confirm
```

1. `--confirm` 会停止原 1.x 服务，依次执行 `upgrade preflight` → `upgrade run` → `upgrade reconcile`，**字节级只读保留原 1.x 数据**，在 `--state-dir`（默认 `/var/lib/cpamp-v2-upgrade`）写入 `0600` 迁移清单并在 `<home>/cpamp.env`（`0600`）写入 `CPAMP_UPGRADE_*`（含按需 `CPAMP_UPGRADE_CPA_VERSION`、`CPAMP_PUBLIC_ORIGIN` 与 `HTTP_ADDR`），随后安装并启动启用了 `upgrade-worker` 的 `cpamp.service`（切勿执行 `cpamp initialize`）。
2. 如需后续修改 `CPAMP_PUBLIC_ORIGIN`，在保留 `/opt/cpamp/cpamp.env` 的 `0600` 权限与现有变量后执行 `sudo systemctl restart cpamp.service`。随后打开 `https://<public-origin>/.well-known/cpamp-bootstrap/ui`，使用**原 1.x Manager 管理员密钥**登录并完成对账确认、CPA 与前缀配置和验证，再点击 **激活（Activate）**。
3. **Linux Native 原地激活切换**：点击激活时，`upgrade-worker` 向 `cpamp-launcher` 发送 `SIGUSR1`，触发有序排空与**同 PID 原地 `unix.Exec`**，直接在 `cpamp.service`（`Restart=on-failure`）下切换至正常 v2 服务并自动剥离 `CPAMP_UPGRADE_*`。此后始终使用 `sudo systemctl stop/start/restart cpamp.service` 管理服务，不要用 `cpampctl start/stop/restart` 绕过 `systemd`。
4. **激活后验收**：`sudo /opt/cpamp/cpampctl access show` 会读取实例 unit 与 `<home>/cpamp.env` 并自动提供 `CPAMP_INGRESS_CONTROL_URL`（默认 `http://127.0.0.1:18320`）；也可直接用 `bin/cpamp access show --ingress-control-url URL` 或设置 `CPAMP_INGRESS_CONTROL_ADDR`。`cpamp access show` 默认依次探测 Docker（`127.0.0.1:9082`）与 Native（`127.0.0.1:18320`）回环控制监听（显式指定控制地址时不回退）。控制台验证需携带 `Accept: text/html`（例如 `curl -sI -H 'Accept: text/html' https://<public-origin>/<control-prefix>`）；不带该头返回 404 属于预期。迁移完成输出亦会打印监听地址、设置 `--public-origin` 时的 Nginx 参考片段与该验证提示。
5. **显式回滚**：激活前或需要中止迁移时运行以下命令，将停止并禁用 `cpamp.service`、恢复并启动原 1.x 服务及 `--from-cpa-service` 记录的 1.x CPA 服务且不触碰原 1.x 数据（保留 v2 目录与备份归档供排查；若使用过自定义 `--state-dir` 请一并传入）：

```bash
sudo /opt/cpamp/cpampctl migrate-from-v1 --rollback
```

#### macOS 与 Windows Native 1.x → v2 迁移边界（仅迁移 Manager 数据）

自 `v2.0.0-beta.6+` 起，macOS（`darwin/amd64`、`darwin/arm64`）与 Windows（`windows/amd64`、`windows/arm64`）原生包也内置了 `migrate-from-v1`，采用单用户非 root 模型运行（无需 `sudo`，也不受 Linux `ProtectHome=true` 限制），但具有以下明确边界：

- **仅迁移 1.x Manager 数据，并通过 External CPA CLI 收尾**：macOS 与 Windows 上的 `migrate-from-v1` 当前仅离线复制并对账 **1.x Manager 数据**，传入 `--from-cpa-dir`、CPA 版本/服务参数（`--from-cpa-version`/`--cpa-version`、`--from-cpa-service`）或 `--external-cpa-url` 会直接拒绝。脚本不会拉起 Upgrade UI 做内置 CPA 导入，而是在对账完成后打印后续 **External CPA CLI 收尾命令**（依次执行 `external-connect`、`verify`、`start` 与 `access show`；命令中 `/console` 仅为示例前缀，运行 `verify` 前请替换为你的私有规范前缀，提交后路由受保护）。
- **macOS（`./cpampctl`）**：若 Gatekeeper 拦截，先执行 `xattr -dr com.apple.quarantine <extracted-dir>`；先执行只读 `--dry-run`（支持 `--from-home <1.x-dir>` 或 `--from-dir <1.x-dir>`），确认后再传 `--confirm`（可选 `--home <v2-dir>`、`--scratch-dir <dir>`），随后按终端输出的 External CPA CLI 步骤完成验证与启动。
```bash
./cpampctl migrate-from-v1 --from-home <1.x-dir> --dry-run
./cpampctl migrate-from-v1 --from-home <1.x-dir> --confirm
```

- **Windows（`.\cpampctl.ps1`）**：若 SmartScreen 拦截，先执行 `Unblock-File <archive.zip>`（或 `Get-ChildItem -Recurse <dir> | Unblock-File`）；先运行 `--dry-run` 预览，确认后再传 `--confirm`（可选 `--scratch-dir <dir>`），随后按终端输出的 PowerShell External CPA CLI 步骤完成验证与启动（查询入口使用 `.\bin\cpamp.exe access show --db-path ...`）。

```powershell
.\cpampctl.ps1 migrate-from-v1 --from-dir <1.x-dir> --dry-run
.\cpampctl.ps1 migrate-from-v1 --from-dir <1.x-dir> --confirm
```

### CLI 引擎（高级手动路径）

`bin/upgrade-cpamp-v2.sh` 覆盖 Docker 部署，标准 Linux Native 部署请使用上方的 `cpampctl migrate-from-v1`。仅在定制目录结构或需要手工分步控制时，才需直接调用底层 CLI 升级引擎（下列步骤自包含）：

1. 停止旧 1.x Manager、待导入 CPA 及目标 Native launcher/systemd 栈。用原 1.x 绝对数据目录作为 `--legacy`，新包的绝对 `data/` 作为目标；离线执行 `preflight --target-dir ...` → `run --target ...` → `reconcile --target ...`。`--target-dir` 只属于 `preflight`；自定义备份目录可在 `preflight`、`run` 与 `reconcile` 中通过 `--bundle` 传入（让分盘磁盘预检准确归属备份卷），并在 `rollback --prepare/--verify` 中使用同一路径的 `--backup`。若宿主机 `TMPDIR` 空间紧张或落在 `--legacy`、`--target`、`--backup` 内部，可在 `preflight`、`run`、`reconcile`、`cpa-import`、`external-connect`、`verify`、`status` 与 `rollback --prepare/--verify` 上显式传入 `--scratch-dir <独立临时目录>` 覆盖 `TMPDIR`（仍会校验其不与源/目标/备份目录重叠）。
2. External 用宿主机私有凭证文件执行 `external-connect`，必要时同步 `store-cpa-connection`，再离线执行 `verify`。Managed 则在对账成功后启动已配置的 Native launcher/systemd 服务，保持公开业务隔离；未完成升级时 Manager 保持只读并释放锁，Runtime Supervisor 必须运行。执行 `cpa-import --legacy <旧目录> --target <新data目录> --cpa-dir <旧CPA目录> --cpa-auth-dir <旧CPA凭证目录> --cpa-version <实际CPA-v8版本> --plugins false`，并通过实际的 `CPAMP_RUNTIME_URL`、`CPAMP_RUNTIME_TOKEN_FILE` 指向运行中的 Supervisor（Native 默认 `http://127.0.0.1:18318` 与 `<包根目录>/run/runtime-token`，不是 Docker 的 `9081` 与 `/data/runtime-secret/token`）；`cpa-import` 还需 `CPA_UPSTREAM_URL` 或 `--destination-url`。随后执行 `verify --legacy ... --target ... --control-base-path '/<控制前缀>' --inference-base-path '/<推理前缀>'`（External 不传推理前缀）。
3. `verify` 必须在 Supervisor 与 Managed CPA 运行且 Ready 时执行；`status --db-path <新data目录>/usage.sqlite --json` 确认阶段为 `complete` 后，重启 Native 服务并恢复流量，访问升级时提交的控制入口；Managed 同时按推理前缀验证模型请求。
4. Native 回滚前停止整个目标栈（包括公开 Ingress）。`rollback --prepare` 生成的是 **Docker Compose 计划，不是 systemd 服务计划**，不要直接应用到 Native 服务。生成计划时将 `--volume` 绑定原绝对源目录，并传入真实 `--manager-addr`（默认 `127.0.0.1:18319`）。操作者独立恢复原精确 1.x 二进制、服务和原数据，核对实际二进制、数据路径与计划的独立端口，再从宿主机按计划执行 `rollback --verify ... --status-url http://127.0.0.1:18318/health --manager-addr 127.0.0.1:18319`。CLI 的健康身份和数据检查不能代替 Native 二进制/服务身份核对；不要使用容器专用的 `host.docker.internal`。

| 报告/退出码 | 操作 |
| --- | --- |
| `0` | 当前步骤成功；仍须核对阶段，不等于所有步骤完成 |
| `1` | 阻塞/拒绝/待确认：读报告，停止自动推进 |
| `2` | 用法、环境或可重试错误：排除原因后再重试 |
| `upgrade_source_version_unsupported` | 核对来源是否属于已证明的 v1.14.x family/profile；`--source-version` 只作如实声明，不能覆盖格式判定。若因源库存在非官方数据表（如第三方或自定义表/FTS 表）被拒，Upgrade UI、CLI 与 `cpampctl` 会直接列出受限脱敏后的具体表名（`unexpectedTables`），请先在备份副本核对并清理后再重试 |
| `upgrade_disk_insufficient` | 按文件系统分盘统计的并发阶段峰值空间不足（涵盖 target、备份 `--bundle` 与临时 `--scratch-dir` / `TMPDIR`）；请清理报错文件系统上的空间，或通过 `--scratch-dir <dir>` 将临时目录分流到其他磁盘 |
| `upgrade_cpa_version_unsupported` / `upgrade_cpa_version_required` / `external_cpa_version_unsupported` | CPA 必须为 v8 主版本（`8.0.0` 起，拒绝 9+）；Managed 源须在 1.x 栈内已是 CPA v8，External 须提供 v8 配置文档；无法从镜像/标签证明时如实传入 `--cpa-version` |
| `upgrade_source_busy` / `upgrade_store_locked` / `upgrade_target_locked` / `upgrade_cpa_source_locked` | 真实 `flock` 锁竞争（`EAGAIN`/`EWOULDBLOCK`，或 `cpa-import` 缺少来源锁而无法证明来源已停机）：停止真实运行的源/目标 Manager 或托管 CPA，切勿删除锁文件 |
| `upgrade_store_permission_denied` / `upgrade_store_lock_invalid` / `upgrade_store_lock_failed` / `upgrade_source_unreadable` / `upgrade_source_symlinked` / `upgrade_source_lock_unavailable` | 非锁竞争的权限（`EACCES`/`EPERM`）、符号链接或硬链接校验失败、只读挂载（`EROFS`）、路径缺失或文件系统不支持锁：按诊断直接修复数据目录权限（保留 `/data` 的 `01771` 与 `0:10002`）、移除符号链接或调整挂载选项，不要误判为“Manager 仍在运行” |
| `upgrade_cpa_import_credential_conflict`（`reason=identity_conflict`） | 目标 CPA 同一文件名下已存在其他账号的凭据：故障关闭且不覆盖，人工核对并解决目标冲突凭据后再重试 |
| `upgrade_cpa_import_verify_failed`（`reason=destination_refresh_token_diverged` / `verify_mismatch`） | 未结清的目标凭据在缺乏本次已确认上传到空目标文件的前提下 `refresh_token` 已分叉，或上传后回读/结构校验不一致：故障关闭且不盲目覆盖，需人工核对或重新授权受影响凭据后再重试 |
| `upgrade_source_changed` | 源仍在变化；停止所有写入，重新评估源和备份 |
| `upgrade_worker_unavailable` | 保留升级页面并重新读取状态；Docker 恢复用同一 `--state-dir` 重跑脚本，不要重新初始化 |
| `source_ownership_unavailable`（`/.well-known/cpamp-bootstrap`） | 原 1.x 卷被直接挂到了 v2 的 `/data`：停止该容器、保留原卷，改用 `bin/upgrade-cpamp-v2.sh` 标准流程；不要修改原数据属主或重新初始化。若引导页未能确认源状态，页面会显示不含响应体的 HTTP 状态或协议错误类别（如反代重定向、非 JSON 响应或网络故障）辅助排查反向代理 |

### 跨 UID 容器锁、`fs.protected_regular=2` 与属主保留 {#cross-uid-lock-and-ownership}

v2 单容器 Docker 中 `/data` 采用 `0:10002` 与 sticky + 同组可写权限 **`01771`**，使非 root 的 Manager（`10002:10002`）与在升级/维护期间以 `root` 运行的 `cpamp-launcher`、`upgrade-worker` 及 CLI 工具安全共享数据目录。在启用了内核参数 `fs.protected_regular=2` 的 Linux 宿主机（如现代 Ubuntu/Debian）上，向 sticky 同组可写目录中另一 UID 拥有的现有常规文件传入 `O_CREAT` 会被内核直接以 `EACCES` 拒绝（即使调用方为 `root`）。为此，当前 v2 运行时与升级 CLI 具备以下兼容与安全边界：

- **无 `O_CREAT` 打开既有锁文件与 SQLite VFS 成员**：`processlock` 锁机制与 Linux SQLite `"unix"` VFS `open` / `openDirectory` 钩子在打开既有 `usage.sqlite.manager.lock`、`usage.sqlite`、`-wal`、`-shm` 和 `-journal` 文件时剥离 `O_CREAT`（采用 `O_NOFOLLOW` 并通过 `fstat` 校验单链接常规文件），仅在文件缺失时使用 `O_CREAT|O_EXCL` 原子创建；对于已确认 `0600` 权限的成员文件还会跳过额外的描述符 `chmod` 打开，避免释放同进程内 SQLite WAL 持有的 POSIX `fcntl` 记录锁。
- **CLI 退出期目标属主自动保留**：所有会写入目标目录的 `cpamp upgrade` 子命令（`run`、`reconcile`、`cpa-import`、`external-connect`、`verify`、`rollback`）以 `root` 针对非 root 目标目录运行时，都会注册退出期描述符级（`O_PATH` + `AT_EMPTY_PATH|AT_SYMLINK_NOFOLLOW` `fchownat`）属主保护，将新创建或更新的 Manager 文件及 `.upgrade-copy-in`、`.upgrade-rollback` 工作目录恢复为 Manager UID/GID（默认 `10002:10002`；不改动既有的 `data.key`，且属主保护初始化或校验失败时故障关闭）。
- **真实锁竞争与权限/符号链接/只读错误精确区分**：仅真实的 `flock` 互斥冲突才会报告 `upgrade_store_locked`、`upgrade_target_locked`、`upgrade_source_busy`、`upgrade_cpa_source_locked` 等锁忙状态并提示停机；`EACCES`/`EPERM`、符号链接、多硬链接、只读挂载或缺失路径会分别归类到 `upgrade_store_permission_denied` / `upgrade_store_lock_invalid` / `upgrade_store_lock_failed`（以及来源侧对应的 `upgrade_source_unreadable` / `upgrade_source_symlinked` / `upgrade_source_lock_unavailable`），不会误导运维去停止本未占锁的 Manager 或删除锁文件。

### 托管 CPA 凭据导入血统校验、`AdoptionSummary` 重试与 Beta.1/Beta.2 失败恢复 {#cpa-import-lineage-and-beta-recovery}

`cpa-import`（及 Fresh Adopt）已对齐内置官方 CPA **`v8.1.29`**（`v2.0.0-beta.1` / `beta.2` 内置 `v8.0.55`、`v2.0.0-beta.3`–`v2.0.0-beta.7` 内置 `v8.1.12`）在导入临近过期或已过期 OAuth 凭据（`codex`、`claude`、`antigravity`、`kimi`、`xai`）时的后台自动刷新行为，包括 `refresh_token` 轮换、`access_token`/`id_token`/`expired`/`expires_at`/`last_refresh` 更新，以及 CPA `v8.1.29` 中 Codex 嵌套 `siwc` 分区的 `earliest_refresh_at` 续期窗口与派生 `scopes`（如 `chatgpt.tokens.use.direct`）校验：

- **已确认上传血统与按项 `AdoptionSummary` 检查点**：目标端已存在的同名凭据只有在保留相同 `refresh_token` 且通过账号身份与结构校验时才允许直接复用；目标端发生过 `refresh_token` 轮换的新令牌，**仅在**本轮运行向先前确认不存在的空目标文件名完成“已确认上传”后才会被认定为合法衍生。每项凭据一旦结算（`migrated` 或 `manual`），其结果与非敏感轮换凭据收据即写入 `AdoptionSummary` 持久化检查点；失败后重跑时，已结算项目会自动跳过，不会重复上传或破坏已轮换的新令牌。
- **未结算分叉令牌故障关闭（禁止盲目覆盖）**：若重试前存在尚未写入检查点却已经发生 `refresh_token` 分叉的目标文件，会以 `upgrade_cpa_import_verify_failed`（`reason=destination_refresh_token_diverged`）故障关闭；若上传回读或字段校验不一致，则报 `upgrade_cpa_import_verify_failed`（`reason=verify_mismatch`）；若目标同名文件属于不同账号，则报 `upgrade_cpa_import_credential_conflict`（`reason=identity_conflict`）。以上情况均不会静默覆盖目标凭据，须先人工核查或重新授权对应账号后再继续。
- **Beta.1 / Beta.2（`v2.0.0-beta.1` / `beta.2`）升级失败恢复指引**：早期 `v2.0.0-beta.1` / `beta.2`（随附 CPA `v8.0.55`）尚未引入按项 `AdoptionSummary` 检查点。如果曾在 Beta.1 / Beta.2 中于托管 `cpa-import` 阶段在目的端已轮换部分 OAuth `refresh_token` 后中途失败，**切勿**直接强行覆盖目标凭据文件或手工修改迁移状态：应保持未动过的 1.x 原数据不变，先执行显式回滚（Docker 使用 `bin/upgrade-cpamp-v2.sh --state-dir <state-dir> --rollback`，Linux Native 使用 `sudo /opt/cpamp/cpampctl migrate-from-v1 --rollback`，CLI 引擎则执行 `rollback --prepare` 与 `rollback --verify`），再使用修复后的 `v2.0.0-beta.3+` 重新创建干净目标完成升级。对于采取一次性单次使用轮换语义的上游 OAuth 提供商，若原 1.x `refresh_token` 已在中止的 Beta.1/Beta.2 尝试中被上游消费失效，割接进入 v2 后只需在管理界面对受影响账号完成一次重新授权即可。

### 大库升级磁盘峰值、分盘预检与快照预算 {#large-db-snapshot-budget}

针对数百 MB 至多 GB 级别的 `usage.sqlite`（包括尚未 checkpoint 的 `-wal` 侧文件以及无 SHA-NI 硬件加速的 CPU），v2 升级链路在磁盘峰值与读取预算两方面做了对齐优化：

- **更低的并发拷贝峰值与无拷贝只读打开**：`maintenancebundle` 复用私有临时库做生产打开校验，并在物化目标目录前先完成校验与清理（全程零硬链接、`nlink == 1`）；对于已停机且无未合并 `-wal` 与待回滚 `-journal` 的非空单链接数据库，升级引擎在共享锁或互斥锁围栏保护下直接以 `mode=ro&immutable=1` 只读打开并核验关闭期 `ChangeStamp`（若存在非空 `-journal` 则直接故障关闭，须先令 1.x 干净停机恢复；存在非空 `-wal`、0 字节主库或无法持锁/获取 `ChangeStamp` 时自动回退至私有 scratch 副本）。单盘升级一个不含活跃 WAL 的 `S` 大小数据库时，峰值额外空间需求约为 **`2.2×S`**（备份 `1×S` + 目标 `1×S` + `0.2×S` 冗余；含未合并 WAL 时最高约 `3.2×S`），相比早期版本的 `4×S+` 显著降低。
- **按文件系统分盘的并发阶段峰值预检与 `--scratch-dir` 分流**：`upgrade preflight` 按底层文件系统（含 Linux `overlay2` 保守合并）分别核算 `target`、`--bundle` 与 `--scratch-dir`（或 `TMPDIR`）在各并发阶段的峰值占用，而不是套用单一固定倍数。若主盘空间紧凑，`bin/upgrade-cpamp-v2.sh` 与 `cpampctl migrate-from-v1` 均支持在干跑与正式迁移时传入 `--scratch-dir <独立目录>` 将临时工作区放到另一块磁盘。
- **按大小缩放的快照预算与状态复用（最高 20 秒）**：源库核验读取（凭据认证、启动已准备目标探测、对账状态读取与保留目标状态轮询）按文件大小线性缩放预算（`32 MiB/s`，最高放宽至 **`20s`**），与前端 **`25s`** 轮询/认证超时阈值对齐；并发轮询自动合并（coalesce），且当 `usage.sqlite`、`-wal`、`-shm` 与 `-journal` 文件的系统身份（`dev`、`ino`、`size`、`mtime`、`ctime`）未变化时复用已验证状态，任意变更或读错即故障关闭并重新核验。

## 已迁移账号的历史用量关联 {#credential-history}

如果先从 1.x 迁到早期 v2 Managed，认证目录变化可能使同一账号的请求分在两个索引下。升级到支持自动关联的版本后，无须重跑迁移。服务会在启动后等历史回填和校验结束，再分批核对旧记录和当前绑定。全新安装、外部 CPA 和已有升级凭据清单的实例不走这条补关联流程。

只有同一供应商、同名文件、独立账号身份一致且活动时间分处迁移前后的一对一匹配才自动关联。文件名、显示名或共享项目相同都不足以证明身份。若缺少历史明细或当前账号还没有请求，结果可能不完整。关联只改变历史查询范围，不复制请求，不恢复已删除的明细，也不改变实时额度、冷却或禁用状态。

管理员可打开**系统管理 → 用量维护 → 账号关联**（`/usage-maintenance?tab=account-links`）。标签上的数字只统计待确认的账号。页面顶部说明当前扫描进度或正在等待的前置条件（升级校验或历史用量回填），扫描完成后会汇总已检查的凭据数量及暂无新调用的条数。默认优先显示待确认、存在冲突和已关联的记录，可通过页面控制栏按供应商、状态筛选或搜索账号与凭证索引，再展开记录核对历史与当前两段的请求数、Token 与活跃时间范围。账号默认脱敏显示；管理员可点击右上角的**脱敏 / 完整**按钮，按需查看仍有效且与扫描记录一致的账号邮箱（凭证索引、文件名与确认弹窗始终保持脱敏，离开页面后自动恢复脱敏）。列表用量是扫描时的快照：未关联记录分别显示历史与当前两段快照，只有已关联的记录才显示合计。

若某条记录标记为**待新用量**，说明该凭据升级后尚未产生新请求；系统需要等该账号发出首条新请求后再自动触发核验，手动点击**重新扫描**不会替代首次请求。确认前请核实两段记录是否属于同一账号。明确冲突不能强制关联；证据已变化时，请在页面顶部选择**重新扫描**（前置升级校验或历史回填未完成时不可重扫）。撤销后两段统计重新分开，重启或重扫不会自动恢复。恢复关联需要再次确认并通过校验。

在此页面确认、撤销或恢复关联后，返回监控中心时会更新统计，即使关闭了自动刷新也无需手动刷新。此操作不会更改自动刷新设置。

命令行可用 `cpamp lineage history --target <v2 数据目录>`（或追加 `--json`）在线只读查看扫描进度、等待原因及记录明细。确需离线撤销时，先停止 Manager Server，再用当前结果中的 `id` 和 `revision` 执行 `cpamp lineage history --target <v2 数据目录> --revoke <ID> --revision <N>`，然后重启。不要将运行时 `rebind` 当成补关联命令。

## 既有 v2 实例升级：签名槽位自更新、手动换版与 CPA 基线

已完成初始化或迁移的 v2 实例通过独立的 `update-index-v2.json`（`schema_version: 2`）发现更新，不会读取或影响 1.x 的 `update-index.json` 与 `releases/latest`，并按内置 `provenance.json` 自动识别当前运行形态（`docker-full`、`docker-slim`、`native`）。

### 面板一键签名槽位自更新与自动回滚（`v2.0.0-beta.1` 出厂内置）

在单容器 Docker（`slim` / `full`）及以 root 运行的 Linux Native（`systemd`）部署中，v2 由 `cpamp-launcher` 在应用内完成控制面自更新，无需挂载 `/var/run/docker.sock` 或额外部署伴生容器（**在线签名槽位自更新仅支持 Linux**；macOS 与 Windows Native 不开放 `slotsEnabled`，也不接受 `cpamp-slot` 上传）：

1. **离线 Ed25519 验签与只读槽位暂存**：在「系统管理 → 系统更新」中可按 `host_platform` 在线自动匹配拉取或离线上传同架构的 `cpamp-slot_<tag>_linux_amd64.tar.gz` / `cpamp-slot_<tag>_linux_arm64.tar.gz` 槽位包（`linux_arm64` 槽位自 `v2.0.0-beta.3+` 起随版签发）。`cpamp-launcher` 先使用编译期内置的离线根公钥（`cpamp-root-2026-01`）验证 `slot-manifest.json.sig`、校验 `min_base_epoch` 与全量成员 SHA-256，再将静态二进制与运行时种子写入 `R/cpamp/slots/<ver>/`（其中 `R` 为生效 Runtime 根 `/data/runtime` 或默认升级的 `/runtime`；属主 `0:0`、二进制 `0555`，Manager `10002`、Supervisor `10001` 与 Ingress `10003` 均无写权限）。
2. **异步激活、在线快照、写围栏与原地换代**：自 `v2.0.0-rc.2` 起，点击激活后服务端立即以 `202 Accepted` 返回激活任务并持久化阶段进度（`accepted → quiescing → snapshotting → activating`），即使经过默认 60 秒超时的反向代理（如 Nginx / 1Panel）也不会因大库 `VACUUM INTO` 快照触发 `504`，中途刷新页面也可恢复追踪同一 `attempt_id`（首次从 `v2.0.0-rc.1` 等更早版本升至 `v2.0.0-rc.2` 时仍由旧版执行同步激活，大库场景建议先按反代手册放宽 `proxy_read_timeout` 或直连本地端口）。后台完成 `<dataDir>/backups/` 在线 SQLite 快照并开启试运行写围栏后，`cpamp-launcher` 有序排空子进程并调用 `unix.Exec` 原地替换 `PID 1` 进程镜像（容器不退出），同时启动 60 秒 Trial 看门狗与 5 秒零重启稳定期检查（验证 `/health` 返回 `200` 且子进程稳定存活）。
3. **提交前自动回滚与同代际一键回退**：若新槽位在开放业务写入前未通过健康检查或稳定期，看门狗会自动还原停机前快照并切回上一可用槽位或底座版本；已提交且 SQLite `schema_generation` 未跨代变化的槽位，可在系统更新页一键回退。控制台顶栏、系统更新页与 `/health` 会同时展示当前运行版本（`version`）与底座镜像/原生包版本（`base_version`）。

- **统一离线槽位包（仅限 Linux `:slim`、`:full` 与 Linux Native 共用）与控制面边界**：`:slim`、`:full` 与 Linux Native 三种形态共用完全相同的、按宿主机架构匹配的 `cpamp-slot_<tag>_linux_<arch>.tar.gz`（`linux/amd64` 对应 `cpamp-slot_<tag>_linux_amd64.tar.gz`，`linux/arm64` 对应 `cpamp-slot_<tag>_linux_arm64.tar.gz`）——**不存在**单独的 `slim` 或 `full` 槽位包，也不存在 macOS/Windows 槽位包，离线上传时亦**不要**上传 `cpamp-native-v2_*` 底座包。更新面板的离线上传视图会直接展示当前架构匹配的槽位包文件名以及 GitHub 官方与镜像加速直链；上传并激活槽位包**仅升级 CPAMP 控制面**，不会改变 CPA 网关二进制（如需升级托管 CPA，请通过下方「CPA 引擎」的 CPA 运行时更新单独处理）。
- **在线更新的网络代理、透明 TUN Fake-IP 兼容与失败诊断**：CPAMP 签名槽位自更新（`cpamp-launcher`）与 CPA 在线更新 / `:slim` CPA 制品获取（`cpamp-runtime-supervisor`）均支持透明 TUN Fake-IP DNS（支持 IPv4 `198.18.0.0/15` 与 IPv6 `fc00::/18`，按 `api.github.com` 实际解析到的地址族按族放行，同时继续拦截 `fd00::/8`、`fc00:4000::/18`–`fcff::/16`、`::1`、`fe80::/10`、私网/回环/RFC 6598 IPv4 及 `198.18.x.x`、`[fc00::x]`、`[::ffff:198.18.x.x]` 等字面 Fake-IP URL）以及在容器或原生 `systemd`（`/opt/cpamp/cpamp.env`）中显式配置的 `HTTPS_PROXY` / `HTTP_PROXY` / `NO_PROXY`（兼容小写 `https_proxy` / `http_proxy` / `no_proxy` 且大写优先；支持 `http`、`https`、`socks5`、`socks5h`；`localhost` 与回环地址永不走代理，内部回环健康探测保持直连）。当在线下载失败或下载体积与预期不匹配时，更新面板会展示经脱敏的单行失败详情（已剥离控制字符、URL/代理凭证、查询/片段参数与本地临时文件路径），并可与 `cpamp-launcher` stderr 日志对照排查。

### 手动更新 Docker 镜像或 Native 底座包

跨越 `base_epoch` 基础运行库代际，或按常规运维习惯手动更新底座镜像/原生包时，系统更新页同样会生成匹配当前变体（无 `v` 前缀的 `<semver>` 对应 `slim`、`<semver>-full` 对应 `full`）且绑定 `@sha256:<digest>` 的升级命令：

- **Docker 单镜像**：按页面给出的固定摘要引用更新现有部署的镜像并重建容器。命名卷部署更新 `docker-compose.yml`；绑定目录部署更新 `CPAMP_IMAGE`，沿用原 Compose 参数、`CPAMP_DATA_DIR` 与 `CPAMP_STORAGE_ID`（如有）。冷启动时 `cpamp-launcher` 自动仲裁 `BaseVersion >= SlotVersion`：当槽位处于已提交（`committed`）态且底座镜像版本不低于槽位版本时，新镜像自动接管并清理旧槽位；若检测到未完成的 `trial` 或 `recovery_required` 事务，则故障关闭并保留现场与快照，避免静默清空未收口状态。
- **Linux 原生包（`linux/amd64` 与 `linux/arm64`）**：将同架构的新版本 `cpamp-native-v2_<tag>_linux_amd64.tar.gz` 或 `cpamp-native-v2_<tag>_linux_arm64.tar.gz` 解压到现有安装目录**之外**的独立目录，进入解压目录执行原子升级命令（拒绝直接对 1.x 原生目录执行原地覆盖；精确保留既有 `systemd` 启用状态 `enabled`/`disabled`/`masked`、自定义 drop-in 配置、`Environment=` / `EnvironmentFile=` / `ReadWritePaths=` 与运行意图——原停止实例升级后不会意外自启，也支持 `--no-restart`；遇未完成 `trial`/`recovery_required` 槽位事务时拒绝覆盖，启动后健康检查失败时自动回滚二进制、`systemd` 单元与原启用状态）：

```bash
sudo ./cpampctl upgrade --home /opt/cpamp
```

- **macOS 与 Windows 原生包（`darwin/{amd64,arm64}` 与 `windows/{amd64,arm64}`）**：`./cpampctl upgrade` 仅适用于 Linux `systemd`（`cpampctl.ps1` 无 `upgrade` 子命令），且非 Linux 平台不支持在线签名槽位自更新与在线 CPA 更新（内置 CPA 保持固定 `v8.1.29`）。macOS 升级时先停止服务（`./cpampctl stop` 或卸载 LaunchAgent），备份 `data/` 及任何自定义 `config.json` 或 `~/Library/LaunchAgents/io.cpamp.native.plist` 修改（macOS 不加载 `cpamp.env`，该文件仅限 Linux `cpamp.service`），用新版 `cpamp-native-v2_<tag>_darwin_<arch>.tar.gz` 中的二进制与脚本覆盖替换（必要时执行 `xattr -dr com.apple.quarantine`）并保留 `data/` 与上述自定义配置/plist 后重启；Windows 升级时先运行 `.\cpampctl.ps1 stop`，备份 `data\` 及任何自定义 `config.json`，对新版 `cpamp-native-v2_<tag>_windows_<arch>.zip` 执行 `Unblock-File` 解锁并保留 `data\` 与自定义配置替换二进制与脚本后再运行 `.\cpampctl.ps1 start`。

### 跨代际数据库围栏与 `recovery_required` 人工恢复

v2 使用 `upgrade_schema_meta` 与 `PRAGMA user_version` 记录数据库代际。旧程序遇到更高代际的数据库会拒绝写入。新版本已开放写入后，不会自动恢复旧快照，以免覆盖新增数据。只有在槽位事务已经结束且明确接受丢失后续写入时，才考虑[事后人工恢复数据库](./backup.md#升级前自动快照与事后人工恢复-restore-pre-migrate)。

**升级中断时先保留原安装、挂载、槽位状态和快照。** 支持 `slot-recover` 的版本在事务期间使用 `slot-state.json` 格式 2，这不是数据库代际。旧启动器可能拒绝启动。不要删改状态文件、切换到 Bash 或单独运行 `cpamp restore-pre-migrate`。若日志持续出现 `Fresh admission waiting reason=source_changed`，请检查外部 SQLite 客户端或备份任务是否仍连接数据库，正常关闭它们，不要删除 WAL 文件。

Bash 启动器不能接管活动槽位。使用 Bash 时，Linux 需要 `flock`，macOS 需要 `python3` 来锁定数据目录。自定义 `CPAMP_RUNTIME_JOURNAL_PATH` 必须使用绝对路径。

在具备独立 PID 空间的 Docker 或符合条件的 systemd 服务中，兼容启动器确认旧进程已退出后可自动恢复。如果不能自动恢复，请停止原服务、禁用自动重启并确认没有其他进程访问这些数据。离线恢复不会启动服务，也不会覆盖已经确定的提交或回滚决定。

- **Native**：使用可信兼容版本的工具，保留原安装目录和服务环境（包括自定义 systemd 配置）。将示例路径替换为实际绝对路径：`cpampctl recover-slot --home /opt/cpamp --launcher /opt/tools/cpamp-launcher --confirm-stopped`。若无法确定数据库位置，请提供原服务的绝对 `USAGE_DB_PATH`。
- **Docker**：使用原镜像摘要、原数据与运行时挂载、存储标识和环境创建一次性容器。将可信兼容的启动器只读挂载到独立路径并设为入口（私有 PID 空间、PID 1、不启用 init），参数为 `slot-recover --mode=docker --confirm-stopped`。不要在运行中的容器里执行该命令。

仅在恢复成功后重新启动原部署。若仍提示存在活动进程、端口或数据库锁，先排查占用，不要强行解除。

### 内置 CPA 引擎更新与切回内置基线

Managed 模式的「系统更新 → CPA 引擎」仅接受官方 CPA `v8`（最低 `v8.0.55`；当前 `v2` / `v2.0.0-beta.3+` 内置基线为 `v8.1.29`，历史 `v2.0.0-beta.1` / `beta.2` 为 `v8.0.55`、`v2.0.0-beta.3`–`v2.0.0-beta.7` 为 `v8.1.12`），且**在线 Managed CPA 更新仅支持 Linux（Docker 与 Linux Native）**；在 macOS 与 Windows Native 上不提供在线 Managed CPA 更新，内置 CPA 将保持固定 `v8.1.29` 直至下一次整包替换升级。通过摘要与运行确认后记录来源血统（`selection-provenance.json`）：

- **`:full` 切回内置基线（`adopt-baseline`）**：若此前通过面板将内置 CPA 热更新到了其他 `v8.x` 版本（标记为 `user_update`），可在 CPA 引擎卡片一键执行「切回内置基线」，清除外部覆盖选择并回归当前底座内置且校验通过的 CPA 基线。
- **`:slim` 跨版本基线演进（`baseline_acquire`）**：当 `:slim` 实例更新底座镜像且新镜像锁定更高版本的官方 CPA 时，若当前仍处于初始基线（未由管理员手动覆写为 `user_update`），可在面板或向导中按固定摘要获取新基线 CPA 制品，不会覆盖管理员主动锁定的自定义 CPA 版本。
- **独立于槽位更新且共享网络策略**：上传或激活 CPAMP 槽位包不会改动托管 CPA 网关二进制，CPA 升级需在本卡（CPA Runtime Update）单独执行。`cpamp-runtime-supervisor` 执行 CPA 在线更新与 `:slim` CPA 制品获取时，同样支持上述透明 TUN Fake-IP DNS（IPv4 `198.18.0.0/15` 与 IPv6 `fc00::/18`）以及显式容器/`systemd` `HTTPS_PROXY` / `HTTP_PROXY` / `NO_PROXY` 配置（`cpamp-launcher` 仅向 `cpamp-runtime-supervisor` 透传非空的上述 6 个标准代理环境变量）。

## 既有 v2 实例的补丁更新与推理前缀补全

- **普通补丁更新保留既有前缀**：已部署的 v2 实例（包括此前已提交 `/console` 作为控制前缀的实例）在普通补丁更新后原样保留其已提交的 `controlBasePath` 与 `inferenceBasePath`；控制台与环境变量均不提供二次修改入口。
- **缺少推理前缀的旧 Managed v2 实例**：若升级前仅提交了控制前缀（例如 `/console`）而尚未设置 `inferenceBasePath`，重启后模型网关保持关闭（返回 `503`，不回退到 `/` 或无前缀 `/v1`）。管理员使用原管理员密钥登录既有控制入口后，界面会触发**一次性推理前缀补全**：可输入自定义合法前缀或使用预填的 16 位加密随机前缀，也可以在了解安全边界后显式勾选与控制入口共用。补全提交后既有控制前缀保持不变，网关按新推理前缀开放。
- **早期未记录控制前缀的已完成升级库**：若升级库处于 `complete` 但未提交任何控制前缀，服务会拒绝静默放行；停止写入服务后执行一次 `cpamp upgrade verify --target <v2_data_dir> --control-base-path '/<你的控制前缀>' [--inference-base-path '/<你的推理前缀>']`（External 不传推理前缀）即可一次性锁定前缀，无需重新挂载旧 1.x 源。

## 离线派生索引与数据维护（`cleanup-derived`）

为保证大库启动阶段有界监听，缺失的大表查询索引和旧派生数据清理不会在启动时无界阻塞；当控制台全局提示出现离线数据库维护横幅（`databaseMaintenance.required = true`）时，先停止整个 v2 服务再以 Manager 身份运行 `cleanup-derived`（不会删除或改写权威 `usage_events`）。离线维护及重置管理员密钥等管理 CLI 仅在检测到真实锁竞争时提示先停止 Manager，遇到权限或符号链接问题时会直接报告对应诊断：

使用宿主目录或交接配置时，下方 Docker 命令都要带原部署的 Compose 文件、覆盖文件、项目名与环境文件（见[宿主目录部署](../deployment/host-bind-storage.md)）；独立非 Compose 容器请先 `docker stop` 原容器再用对应数据挂载与固定镜像运行一次性 `docker run --rm --user 10002:10002 --entrypoint /usr/local/bin/cpamp`。注意：覆盖入口运行的是基础镜像内嵌的 `cpamp` 二进制（而非应用内热更新槽位版本），执行前请确认基础镜像版本与当前数据库代际兼容：

```bash
docker compose stop cpamp \
  && docker compose run --rm --no-deps --user 10002:10002 --entrypoint /usr/local/bin/cpamp \
    cpamp cleanup-derived --db-path /data/usage.sqlite \
  && docker compose start cpamp
```

Linux 原生包（`linux/amd64` 与 `linux/arm64`）在停止完整 launcher / `systemd` 服务后执行：

```bash
sudo ./bin/cpamp cleanup-derived --db-path "$PWD/data/usage.sqlite"
```

在 macOS 与 Windows Native 上同样先停止完整服务（`./cpampctl stop` 或 `.\cpampctl.ps1 stop`），再显式指定 `--db-path` 调用 `./bin/cpamp cleanup-derived --db-path ./data/usage.sqlite`（或 `.\bin\cpamp.exe cleanup-derived --db-path .\data\usage.sqlite`）。

## 1.x（升级前）

早于受支持 family 的 1.x，或任何未经预检证明的 1.x 来源，都必须先按原 1.x 部署方式升级到受支持的 **v1.14.x** 并验证运行正常，再执行本页的 v2 升级；不要只修改 `--source-version` 来冒充。继续留在 1.x Stable 分支内的日常更新步骤，请参阅 1.x 稳定版文档：[更新 CPAMP（1.x Stable）](https://cpamp-docs.seakee.dev/operations/update.html)。
