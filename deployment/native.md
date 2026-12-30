# 原生包部署（v2 Beta 支持 Linux / macOS / Windows 六平台）

## v2 Beta：六平台原生包（linux / darwin / windows）

自 `v2.0.0-beta.6+` 起，v2 Beta 原生发行资产覆盖 **6 个平台**（`linux/amd64`、`linux/arm64`、`darwin/amd64`、`darwin/arm64`、`windows/amd64`、`windows/arm64`），均内置固定官方 CPA `v8.1.29`。历史预发布版本中，`v2.0.0-beta.1` 与 `v2.0.0-beta.2` 仅提供 `linux_amd64`（内置 CPA `v8.0.55`），`v2.0.0-beta.3` 至 `v2.0.0-beta.5` 仅提供 `linux_amd64` 与 `linux_arm64` 两个平台（内置 CPA `v8.1.12`），`v2.0.0-beta.6` 至 `v2.0.0-beta.7` 提供 6 个平台（内置 CPA `v8.1.12`）。请从对应的 GitHub Prerelease 手动下载与宿主机匹配的归档，并按同版 `checksums.txt` 校验；不要用 1.x 的 `cpa-manager-plus_<ver>_<os>_<arch>` 命名推算 v2 下载地址。若需通过单镜像容器部署，可在 `linux/amd64` 或 `linux/arm64` 宿主机运行 [Embedded Beta](./docker.md)。

macOS 与 Windows 首版原生包均为**未签名二进制**（尚未加入 Apple 公证或 Windows Authenticode 签名）；`cpamp-slot_<tag>_linux_{amd64,arm64}.tar.gz` 离线签名槽位包及在线槽位/CPA 自更新仅支持 **Linux 双架构**，`windows/arm64` 目前通过交叉编译生成并完成 PE 头与 SHA-256 校验（尚无原生 ARM64 实机验证）。

| 平台 | 发行资产文件名（`<tag>` 含 `v` 前缀） | 格式与控制脚本 | 在线槽位 / 在线 CPA 更新 | 验证级别 |
| --- | --- | --- | --- | --- |
| `linux/amd64` | `cpamp-native-v2_<tag>_linux_amd64.tar.gz` | `.tar.gz`；`cpampctl`、`cpamp.service`、`cpamp-native-launcher` | 支持（`cpamp-slot` + 在线 CPA 更新） | 实机完整验证（`v2.0.0-beta.1+`） |
| `linux/arm64` | `cpamp-native-v2_<tag>_linux_arm64.tar.gz` | `.tar.gz`；`cpampctl`、`cpamp.service`、`cpamp-native-launcher` | 支持（`cpamp-slot` + 在线 CPA 更新） | 实机完整验证（`v2.0.0-beta.3+`） |
| `darwin/amd64` | `cpamp-native-v2_<tag>_darwin_amd64.tar.gz` | `.tar.gz`；`cpampctl`（LaunchAgent） | 不支持（`unsupported_platform`，手动整包替换） | `v2.0.0-beta.6+`（首版未公证） |
| `darwin/arm64` | `cpamp-native-v2_<tag>_darwin_arm64.tar.gz` | `.tar.gz`；`cpampctl`（LaunchAgent） | 不支持（`unsupported_platform`，手动整包替换） | `v2.0.0-beta.6+`（首版未公证） |
| `windows/amd64` | `cpamp-native-v2_<tag>_windows_amd64.zip` | `.zip`；`cpampctl.ps1` | 不支持（`unsupported_platform`，手动整包替换） | Windows 11 实机验证（`v2.0.0-beta.6+`，首版未签名） |
| `windows/arm64` | `cpamp-native-v2_<tag>_windows_arm64.zip` | `.zip`；`cpampctl.ps1` | 不支持（`unsupported_platform`，手动整包替换） | 交叉编译 + PE 头与 SHA-256 校验（暂无 ARM64 实机验证，`v2.0.0-beta.6+`，首版未签名） |

### 包内容与运行边界

与下方 1.x 单二进制包不同，v2 原生包内包含：

- `bin/cpamp`、`bin/cpamp-ingress`、`bin/cpamp-runtime-supervisor`、`bin/cli-proxy-api`（Windows 为 `.exe`；当前 `v2` 基线为固定官方 CPA `v8.1.29`，历史 `v2.0.0-beta.1` / `beta.2` 为 `v8.0.55`、`v2.0.0-beta.3`–`v2.0.0-beta.7` 为 `v8.1.12`）以及 `bin/cpamp-launcher`（Windows 为 `bin/cpamp-launcher.exe`）。
- 平台根目录控制脚本与服务文件：Linux 为 `cpampctl`、`cpamp.service`、`cpamp-native-launcher`（同时位于 `bin/cpamp-native-launcher`）；macOS 为 `cpampctl`；Windows 为 `cpampctl.ps1`。
- `share/cpamp/runtime/{cpa-artifact.json,config.seed.yaml,seed-lineage.json}`、`share/cpamp/provenance.json`、`share/cpamp/release/{base-abi.json,fullweb-manifest.json,public-api-transport-contract.json,third-party-inventory.txt}`、`share/cpamp/release/source-dependency-inventory.json`、根 `LICENSE` 与 `share/licenses/`（含 `share/licenses/cli-proxy-api/LICENSE` 与各组件 `inventory.json`）。
- `data/`、`run/`、`logs/`；默认 Manager 数据位于 `data/usage.sqlite`、`data/data.key`，Runtime 数据位于 `data/runtime/`。备份还要包含 SQLite WAL/SHM、`usage-archives/`（存在时）与 Runtime 状态，见 [备份](../operations/backup.md)。

Launcher 管理 Runtime Supervisor、Manager、Ingress，并由 Runtime 托管 CPA；不能仅启动 Manager 二进制替代完整栈。在 Linux 上，Launcher 以 root 运行，仅 CPA 子进程降权到 `cpamp-cpa`（由 `cpampctl install` 创建账号及隔离目录）；在 macOS 与 Windows 上，CPAMP 采用**单用户非 root** 模型运行，不需要 `sudo` 或单独的 `cpamp-cpa` 系统账号。不要将下方 1.x 的单进程示例套用到 v2。

### 硬件规格与内存护栏

与 Docker 形态相同，Embedded / Managed 原生部署在单机同时运行 CPA Engine、Manager Server、Runtime Supervisor 与 Ingress：

| 规模 | vCPU | 内存 | 说明 |
| --- | --- | --- | --- |
| **最低（个人 / 小规模）** | `1 vCPU` | `1 GiB RAM` | 强烈建议额外配置 **`1–2 GiB swap`**；`<= 1 GiB` 宿主机无 swap 时，上游 CPA 内存峰值可能触发 OOM kill |
| **推荐（生产 / 多账号 / 持续使用）** | `2 vCPU` | `2 GiB+ RAM` | 高并发或大型 SQLite 历史建议 `4 GiB RAM` |

磁盘建议使用 SSD：SQLite WAL 在用量与状态写入时使用 `synchronous=FULL`。

内存护栏由 `cpamp-launcher` 默认处理：低内存 Linux 宿主机（`<= 2 GiB`）或具有有限 cgroup 内存上限时，自动为受管进程组计算 `GOMEMLIMIT` 软预算（Embedded CPA 约 `40%`、Manager Server `30%`、Runtime Supervisor 与 Ingress 各 `7%`）；显式设置的 `GOMEMLIMIT` 会被原样保留。Runtime Supervisor 对意外的 Embedded CPA 退出按 `1s -> 3s -> 10s` 退避重启（最多 3 次）；恢复后的 CPA 连续健康 5 分钟后预算重置，持续快速崩溃耗尽预算后进入 `manual_intervention`，需在运行时状态页排查并恢复。环境变量与界面说明见[配置与数据目录](../operations/configuration.md)与[系统信息](../manual/system.md)；Docker 形态的完整说明见 [Docker 部署](./docker.md#硬件规格与内存护栏)。

### Linux 安装与首次认领（systemd）

将包解压到固定目录（以下以 `/opt/cpamp` 为例，目录里应直接包含 `bin/` 与控制脚本，而非再嵌套一层归档目录）。在该目录执行：

```bash
sudo ./cpampctl install --home /opt/cpamp
sudo env USAGE_DATA_DIR=/opt/cpamp/data \
  ./bin/cpamp initialize
```

`cpampctl install` 支持 `--http-addr ADDR` 设置公开 Ingress 监听地址（默认 `0.0.0.0:18317`），并同时持久化到 systemd unit 与 `<home>/cpamp.env` 的 `HTTP_ADDR`；若前置本地反向代理，建议附加 `--http-addr 127.0.0.1:18317` 仅绑定回环。

记录命令输出的短期 `/.well-known/cpamp-bootstrap/ui#handoff=...`（命令不会向日志或 URL 输出管理员密钥、客户端密钥或 CPA 管理密钥）；不要把它当成日志或管理员密钥。生成的 systemd 服务读取 **`<home>/cpamp.env`**，此例为 `/opt/cpamp/cpamp.env`。创建/编辑时保留该文件已有配置，并限制为 root 所有、`0600`：

```bash
sudo touch /opt/cpamp/cpamp.env
sudo chown root:root /opt/cpamp/cpamp.env
sudo chmod 0600 /opt/cpamp/cpamp.env
sudoedit /opt/cpamp/cpamp.env
```

在文件中设置真实公开 origin，例如已配置 TLS 反向代理的域名：

```dotenv
CPAMP_PUBLIC_ORIGIN=https://cpamp.example.com
```

优先使用 HTTPS，确保反向代理与证书已正确配置，并将示例替换成实际可达域名。明文 HTTP 仅用于可信本地/隔离测试网络，不用于经非可信网络传递 Handoff、Admin Key 或 Client Key。若域名处于 Cloudflare Access 等同源前置认证反代之后，同时在 `/opt/cpamp/cpamp.env` 加入 `CPAMP_EDGE_AUTH_SAME_ORIGIN_COOKIES=true`（或在 `config.json` 中设置 `"edgeAuthSameOriginCookies": true`，默认 `false`），并在重启服务后刷新浏览器页面（具体安全边界见[前置认证反代与同源 Cookie 透传](./reverse-proxy.md#edge-auth-same-origin-cookies)）。修改环境文件后通过重启服务生效（首次也可用 restart 启动）：

```bash
sudo systemctl restart cpamp.service
sudo systemctl status cpamp.service
```

在浏览器将公开 origin 与完整 Handoff 路径拼接，设置 Admin Key、配置独立随机生成的控制入口前缀与（Managed/Adopt 所需的）推理前缀（新安装不再使用固定的 `/console` 默认值；支持独立自定义/重新随机，或显式勾选共用入口确认项；External 仅配置控制前缀且客户端直连外部 CPA 真实地址），再选择 New Managed / Adopt / External 并完成资格检查（v2 仅支持 CPA v8，当前 `v2` 内置固定 `v8.1.29`——历史 `v2.0.0-beta.1` / `beta.2` 为 `v8.0.55`、`v2.0.0-beta.3`–`v2.0.0-beta.7` 为 `v8.1.12`，拒绝 `< 8` 与 `9+` 且不承诺未来主版本；公开 Fresh Adopt 仅接纳网络既有 CPA v8 `network_existing` 并拒绝 `legacy_managed`；External 要求 CPA v8 且最低 `v8.0.55` 并通过真实资格检查）。New Managed 会在完成页一次性展示首次 Client Key，随后应按实际推理前缀（如 OpenAI `<origin><inference-prefix>/v1`，Claude/Gemini `<origin><inference-prefix>`）完成首次请求验证；Admin Key 与 Client Key 严格分离。安装完成后，后续登录打开提交的控制前缀（例如 `https://cpamp.example.com/<你的控制前缀>`，前端 API 位于 `<控制前缀>/api/v2/*`；此前已提交 `/console` 的旧 v2 实例继续保留 `/console`，若缺少推理前缀则在登录后完成一次性补全，且不会回退到 `/` 或无前缀 `/v1`）；普通补丁升级会保留已提交前缀，没有通用前缀编辑页或环境变量覆盖开关。v2 不提供 `/management.html`，访问返回 404。若前置反向代理，须完整透传带前缀路径（不要二次剥离）并支持 SSE 与 WebSocket，见[反向代理](./reverse-proxy.md)。重新签发 `initialize`、重置管理员密钥、备份或迁移前先停止整个服务；不要并行运行 systemd 和 `cpampctl start`。升级已有 1.x 原生部署请按下方 [`cpampctl migrate-from-v1`](#migrate-from-v1) 与 [v1.14.10 离线迁移和回滚手册](../operations/update.md) 执行（Managed 升级来源在停机导入前也须已升级到 CPA v8；升级验证同样会要求配置控制/推理前缀，完成后进入对应控制前缀，而非 `/management.html`），不得指向原 1.x 目录直接启动 v2。

当前 Native 包的许可证与构建证据查验以包根目录下的 `LICENSE`、`share/licenses/`（含 `share/licenses/cli-proxy-api/LICENSE` 与各组件 `inventory.json`）、`share/cpamp/release/third-party-inventory.txt`、`share/cpamp/release/source-dependency-inventory.json` 与 `share/cpamp/provenance.json` 为准；容器内的 `/usr/local/share/...` 路径仅适用于 Docker 镜像，不适用于 Native 的相对路径 `share/...` 布局，见 [发布与许可证](../reference/releases.md)。

### 从 1.x 原生部署迁移到 v2（`cpampctl migrate-from-v1`） {#migrate-from-v1}

如需将现有的 Linux（`amd64` 或 `arm64`）1.x 原生部署（`v1.14.x`，例如 `/opt/cpa-manager-plus` 与 `cpa-manager-plus.service`）迁移到同架构的 v2 Native（`linux_arm64` 需使用 `v2.0.0-beta.3+` 及以上发行包），请使用发行包内置的 `cpampctl migrate-from-v1` 引导流程（完整来源前提、对账说明与故障代码见[更新与回滚手册](../operations/update.md#linux-native-1x-v2-guided-migration)）。

**前置约束（停机前 Fail-Closed 校验）**

- **必须具备 root 权限**：`--confirm` 与 `--rollback` 必须通过 `sudo` 以 root 权限运行，dry-run 同样建议使用 `sudo` 以只读检查 1.x unit、环境文件、数据与 CPA 目录。
- **`ProtectHome=true` 路径限制**：由于 `cpamp.service` 启用了 `ProtectHome=true`（隐藏 `/home`、`/root` 与 `/run/user`），1.x 数据目录（`--from-data-dir` 或自动探测值）、可选 1.x CPA 目录（`--from-cpa-dir` 或 `<from-home>/cpa`）、目标 `--home`、目标 `USAGE_DATA_DIR` 与 `CPAMP_RUN_DIR` 均**不得**位于 `/home`、`/root` 或 `/run/user` 下；命中任一路径时，命令会在停止 1.x 服务之前直接拒绝。
- **非重叠空目标与禁止符号链接**：目标 `USAGE_DATA_DIR`（默认 `<home>/data`）必须为空目录且不与 1.x 目录或 `--state-dir` 重叠；如传入 `--scratch-dir <dir>`，同样会在停止 1.x 前校验其非符号链接、非已有非目录文件，且不与 1.x 目录、目标目录、备份/运行目录、`--state-dir` 或 `--from-cpa-dir` 重叠。源、目标、CPA 目录及其祖先路径上的符号链接均会被拒绝。
- **CPA v8 前提**：若原 1.x 部署包含托管 CPA，停机导入前必须已在 1.x 栈内升级到 **CPA v8**（`>= v8.0.55`，推荐 `v8.1.29`）；如该 CPA 目录不在 `<from-home>/cpa`，需通过 `--from-cpa-dir <v1-cpa-dir>` 显式指定。若 1.x CPA 的 `config.yaml` 为未声明 `config-version: 8` 的 v7 布局，须传 `--from-cpa-version <8.x 版本>`（别名 `--cpa-version`）确认其为 CPA v8 发行版（`v8.0.0+`），该值会写入 `<home>/cpamp.env` 的 `CPAMP_UPGRADE_CPA_VERSION`；其他 `config-version` 值会被直接拒绝。
- **独立 1.x CPA 服务**：若 1.x CPA 由独立 systemd 单元运行，可传 `--from-cpa-service <unit>`，迁移时会停止并禁用该服务，并在失败或 `--rollback` 时恢复启动；若未传该参数且仍检测到引用 `--from-cpa-dir` 的在运行 1.x CPA 进程，命令会在暂存迁移前拒绝，请先传 `--from-cpa-service <unit>` 或停止相关进程。

**第 1 步：解压、只读 dry-run 预览与 `--confirm` 执行**

校验 `checksums.txt` 后，将与宿主机同架构的 `cpamp-native-v2_<ver>_linux_amd64.tar.gz` 或 `cpamp-native-v2_<ver>_linux_arm64.tar.gz`（`linux_arm64` 自 `v2.0.0-beta.3+` 起提供）解压到 `/opt/cpamp`（或先解压到 `/opt/cpamp` 之外的临时解包目录并运行 `sudo ./cpampctl migrate-from-v1 --home /opt/cpamp ...`，命令会在对账完成后自动把 v2 程序发布到 `--home`）。先运行不带 `--confirm` 的只读 dry-run，核对计划并完成 1.x 离线备份后再追加 `--confirm`：

```bash
# 1. 只读 dry-run（默认 /opt/cpa-manager-plus 布局；按需补充 --from-* / --home / --public-origin）
sudo /opt/cpamp/cpampctl migrate-from-v1 \
  --public-origin https://cpamp.example.com

# 指定自定义 1.x 路径示例（若托管 CPA 位于 <from-home>/cpa 之外，传入 --from-cpa-dir）
sudo /opt/cpamp/cpampctl migrate-from-v1 \
  --from-home <v1-home> \
  --from-service <v1-unit> \
  --from-data-dir <v1-data-dir> \
  --from-cpa-dir <v1-cpa-dir> \
  --home /opt/cpamp \
  --public-origin https://cpamp.example.com

# 2. 确认计划并完成离线备份后执行迁移（使用自定义参数时同步传入）
sudo /opt/cpamp/cpampctl migrate-from-v1 \
  --public-origin https://cpamp.example.com \
  --confirm
```

- 其他常用选项：`--source-version <v1.14.x>`（可选；省略时不虚构版本号，由预检按源库实际 schema 判定）、`--state-dir <dir>`（默认 `/var/lib/cpamp-v2-upgrade`）、`--service-name <unit>`（默认 `cpamp.service`）、`--no-systemctl`（仅暂存文件与 unit，不执行停旧启新）、`--from-cpa-version <8.x>`（别名 `--cpa-version`；1.x CPA `config.yaml` 未声明 `config-version: 8` 时必需）、`--from-cpa-service <unit>`（迁移时停止并禁用独立 1.x CPA systemd 服务，失败或回滚时恢复）、`--http-addr <ADDR>`（公开 Ingress 监听地址，默认 `0.0.0.0:18317`；同时持久化到 systemd unit 与 `<home>/cpamp.env` 的 `HTTP_ADDR`，前置本地反向代理时推荐 `--http-addr 127.0.0.1:18317`）、`--scratch-dir <dir>`（可选，针对多 GB `usage.sqlite` 将临时 scratch 放到独立磁盘/文件系统）。
- `--confirm` 会停止 1.x 服务，依次执行 `upgrade preflight` → `upgrade run` → `upgrade reconcile`，**字节级只读保留原 1.x 数据不改写**，在 `--state-dir` 写入 `0600` 迁移清单，在 `<home>/cpamp.env`（`0600`）写入 `CPAMP_UPGRADE_*`（含可选 `CPAMP_UPGRADE_CPA_VERSION`、`CPAMP_PUBLIC_ORIGIN` 与 `HTTP_ADDR`），随后安装并启动启用了 `upgrade-worker` 的 `cpamp.service`（传 `--no-systemctl` 时仅暂存文件与 unit，不启停服务）。**切勿**在迁移后的目录执行 `cpamp initialize`。
- 迁移完成时的输出会打印实际解析的目标安装目录、数据目录、受管 CPA 生效目录（`<data>/runtime/supervisor/destination/{config.yaml,auth/}`）与插件目录（`<data>/runtime/gateway/{plugins/,data/}`）、`cpamp.env`、备份归档路径、实际监听地址、设置 `--public-origin` 时的 Nginx 参考片段、`sudo systemctl` 运维命令、`cpampctl access show` 查询命令以及控制台验证提示（控制台请求需携带 `Accept: text/html`）。

**第 2 步：打开 Upgrade UI 完成激活（`SIGUSR1` 同 PID 原地换代）**

- 如运行 `--confirm` 时未传 `--public-origin`，请编辑 `/opt/cpamp/cpamp.env`（保留 `root:root`、`0600` 与既有 `CPAMP_UPGRADE_*` 变量）设置 `CPAMP_PUBLIC_ORIGIN=https://<你的域名>`，再执行 `sudo systemctl restart cpamp.service` 使其生效。
- 在浏览器打开 `https://<public-origin>/.well-known/cpamp-bootstrap/ui`，使用**原 1.x Manager 管理员密钥**登录，完成历史对账确认、CPA 模式与控制/推理前缀配置并通过验证，然后点击 **激活（Activate）**。
- 在 Linux Native 上，激活会由 `upgrade-worker` 向 `cpamp-launcher` 发送 `SIGUSR1`，触发有序排空并以**同 PID 原地 `unix.Exec`** 直接切入正常 v2 运行拓扑（兼容 `cpamp.service` 的 `Restart=on-failure`，不会退出停机），同时自动剥离 `CPAMP_UPGRADE_*`。
- 迁移与日常运维始终通过 `sudo systemctl stop/start/restart cpamp.service` 管理服务；**不要**运行 `cpampctl start/stop/restart` 绕过 `systemd`。

**第 3 步：验收与激活前显式回滚（`--rollback`）**

```bash
# 激活后确认服务状态与已提交的访问前缀
sudo systemctl status cpamp.service
sudo /opt/cpamp/cpampctl access show

# 控制台验证需声明 Accept: text/html（不带该头返回 404 属于预期）
curl -sI -H 'Accept: text/html' https://cpamp.example.com/<control-prefix>

# 修改 cpamp.env（如补设 CPAMP_PUBLIC_ORIGIN）或日常启停始终通过 systemctl 执行：
sudo systemctl restart cpamp.service

# 激活前或需要中止迁移时显式回滚（若使用了自定义 --state-dir 需一并传入）：
sudo /opt/cpamp/cpampctl migrate-from-v1 --rollback
```

`cpampctl access show [--home DIR] [--service-name NAME] [--unit-dir DIR] [cpamp args...]` 会读取实例 unit 与 `<home>/cpamp.env`，并自动提供 `CPAMP_INGRESS_CONTROL_URL`（默认 `http://127.0.0.1:18320`），无需手动导出 `USAGE_DATA_DIR`；也可直接使用 `bin/cpamp access show` 并传入 `--ingress-control-url URL` 或设置 `CPAMP_INGRESS_CONTROL_ADDR`。`cpamp access show` 默认依次探测 Docker（`127.0.0.1:9082`）与 Native（`127.0.0.1:18320`）回环控制监听地址，显式传入控制地址时仅探测该地址。

`--rollback` 会停止并禁用 `cpamp.service`、恢复并启动原先记录的 1.x 服务及 `--from-cpa-service` 对应的 1.x CPA 服务（若迁移前处于启用/运行状态），原 1.x 数据保持只读未改；已保留的 v2 目录与备份归档供排查使用。若迁移或回滚传入了 `--no-systemctl`（或宿主机无 `systemctl`），脚本跳过 systemd 启停调用，仅记录回滚状态并提示需手工停用 v2 / 恢复 1.x 单元。

### macOS（darwin/amd64 与 darwin/arm64）

- **首版未公证与 Gatekeeper 隔离属性**：macOS 首版原生包（`v2.0.0-beta.6+`）尚未进行 Apple 公证（notarization）。核验 `checksums.txt` 并解压 `cpamp-native-v2_<tag>_darwin_<arch>.tar.gz` 后，如 Gatekeeper 拦截二进制运行，先移除隔离属性：`xattr -dr com.apple.quarantine <extracted-dir>`。
- **单用户非 root 运行与默认监听**：不需要 `sudo` 或单独的 `cpamp-cpa` 系统账号。默认 Ingress 监听 `0.0.0.0:18317`（内部回环端口 `18318`、`18319`、`18320`、`8317`）。macOS 不会在启动时加载 `<home>/cpamp.env`（该文件仅由 Linux `cpamp.service` 读取）：通过 `./cpampctl start` 启动时可将 `CPAMP_HOME`、`CPAMP_PUBLIC_ORIGIN`、`CPAMP_LOG_DIR` 等通过 Shell 环境变量传入；通过 LaunchAgent 托管时，安装目录在 `./cpampctl install --home <dir>` 时写入 `ProgramArguments`，`CPAMP_PUBLIC_ORIGIN` 或代理等环境变量可写入 `~/Library/LaunchAgents/io.cpamp.native.plist` 的 `<key>EnvironmentVariables</key>`（若需更改已生成 plist 的安装根目录或日志路径，请同步调整 `ProgramArguments` 与 `StandardOutPath`/`StandardErrorPath`）；`config.json`（默认 `bin/config.json` 或由 `CPAMP_CONFIG` 指定）仅适用于 Manager 支持的 JSON 配置项（例如 `edgeAuthSameOriginCookies`），不支持上述路径或 `CPAMP_PUBLIC_ORIGIN` 环境变量。
- **前台/后台控制与 LaunchAgent 安装**：使用 `./cpampctl start | stop | restart | status | logs [lines|-f|--follow]` 管理后台进程；或执行 `./cpampctl install [--home DIR] [--plist-dir DIR] [--label NAME] [--no-launchctl]` 写入 `~/Library/LaunchAgents/io.cpamp.native.plist`（默认 label `io.cpamp.native`），以 `RunAtLoad` 与 `KeepAlive` 拉起 `bin/cpamp-launcher --mode=native --home=<home>`（日志输出到 `logs/cpamp.log` 与 `logs/cpamp.err.log`），并在未传 `--no-launchctl` 时自动执行 `launchctl load`。初始化后打开 `<origin>/.well-known/cpamp-bootstrap/ui#handoff=...` 完成认领与前缀配置（同样不提供 `/management.html`）。不要并行运行 LaunchAgent 与手动 `./cpampctl start`。

```bash
xattr -dr com.apple.quarantine ./cpamp-native-v2_<tag>_darwin_arm64
cd ./cpamp-native-v2_<tag>_darwin_arm64
mkdir -p ./data
USAGE_DATA_DIR="$PWD/data" ./bin/cpamp initialize
./cpampctl install --home "$PWD"
./cpampctl status
```

- **1.x → v2 迁移（仅迁移 Manager 数据，External CPA CLI 收尾）**：运行 `./cpampctl migrate-from-v1 --from-home <1.x-dir> --dry-run`（或 `--from-dir <1.x-dir>`）只读预览后，再追加 `--confirm` 执行（可选 `--home <v2-dir>`、`--scratch-dir <dir>`）。**注意**：macOS 当前仅离线迁移 **1.x Manager 数据**，`--from-cpa-dir`、`--from-cpa-version`/`--cpa-version`、`--from-cpa-service` 与 `--external-cpa-url` 会被拒绝；脚本不会拉起 Upgrade UI 做内置 CPA 导入，而是输出后续 External CPA CLI 收尾步骤（`external-connect` → `verify` → `./cpampctl start` → `access show`；示例中的 `/console` 请在运行 `verify` 前替换为你的私有规范前缀）。

```bash
# 1. 只读预览（仅迁移 1.x Manager 数据；拒绝 CPA 目录/版本/服务与外部 CPA 参数）
./cpampctl migrate-from-v1 --from-home <1.x-dir> --dry-run
# 2. 确认后执行迁移（可选 --home <v2-dir> --scratch-dir <dir>）
./cpampctl migrate-from-v1 --from-home <1.x-dir> --confirm
```

- **手动整包升级**：`./cpampctl upgrade` 仅适用于 Linux `systemd`，macOS 上亦不可使用在线签名槽位自更新（`slotsEnabled` 仅限 Linux）或在线 Managed CPA 更新（内置 CPA 保持固定 `v8.1.29`，直至下一次整包升级）。升级时先停止 CPAMP（`./cpampctl stop` 或卸载 LaunchAgent），备份 `data/`（如修改过自定义 `config.json` 或 `~/Library/LaunchAgents/io.cpamp.native.plist` 也一并备份），使用新版 `cpamp-native-v2_<tag>_darwin_<arch>.tar.gz` 中的二进制与脚本覆盖替换（保留 `data/` 及自定义 `config.json` / LaunchAgent plist），再重新启动。

### Windows（windows/amd64 与 windows/arm64）

- **首版未签名、SmartScreen 解除锁定与验证覆盖范围**：Windows 首版原生包（`v2.0.0-beta.6+`）尚未包含 Authenticode 代码签名。核验 `checksums.txt` 后，若 SmartScreen / Mark-of-the-Web 拦截压缩包或脚本，先执行 `Unblock-File <archive.zip>`（或对解压目录执行 `Get-ChildItem -Recurse <dir> | Unblock-File`）。验证覆盖范围：`windows/amd64` 已在 Windows 11 实机完成验证；`windows/arm64` 当前为交叉编译产物，已完成 PE 头与 SHA-256 校验，尚无原生 ARM64 硬件实机验证。
- **单用户运行时与 NTFS 安全契约**：以单用户进程运行，**不提供**内置 Windows 服务注册（`cpampctl.ps1` 不包含 `install` 或 `upgrade` 子命令）。默认 Ingress 监听 `0.0.0.0:18317`（内部回环端口 `18318`、`18319`、`18320`、`8317`）。`cpamp-launcher.exe` 会在 `data\`、`run\`、`logs\` 及 runtime/gateway 目录强制实施当前用户私有 NTFS ACL，拒绝路径祖先中的重解析点（reparse point）/ 目录联接（junction）/ 符号链接，通过 `run\launcher.lock` 防止重复启动，并通过 `run\launcher.stop` 执行优雅停机。运行参数优先使用环境变量（`CPAMP_HOME`、`CPAMP_PUBLIC_ORIGIN` 等），避免复杂的 CLI 参数转义。
- **后台控制与初始化**：使用 `.\cpampctl.ps1 start | stop | restart | status | logs [lines|-f|--follow]` 管理进程，运行 `.\bin\cpamp.exe initialize` 后在浏览器完成引导认领。

```powershell
Unblock-File .\cpamp-native-v2_<tag>_windows_amd64.zip
Expand-Archive .\cpamp-native-v2_<tag>_windows_amd64.zip -DestinationPath .\cpamp
cd .\cpamp\cpamp-native-v2_<tag>_windows_amd64
Get-ChildItem -Recurse . | Unblock-File
New-Item -ItemType Directory -Force .\data | Out-Null
$env:USAGE_DATA_DIR = "$PWD\data"
.\bin\cpamp.exe initialize
.\cpampctl.ps1 start
.\cpampctl.ps1 status
```

- **1.x → v2 迁移（仅迁移 Manager 数据，External CPA CLI 收尾）**：先执行 `.\cpampctl.ps1 migrate-from-v1 --from-dir <1.x-dir> --dry-run` 预览，再追加 `--confirm` 执行（可选 `--scratch-dir <dir>`）。**注意**：Windows 当前仅离线迁移 **1.x Manager 数据**，不支持 `--from-cpa-dir`、`--from-cpa-version`/`--cpa-version`、`--from-cpa-service` 或 `--external-cpa-url`；脚本不会拉起 Upgrade UI 做内置 CPA 导入，而是输出后续 PowerShell External CPA CLI 收尾步骤（`external-connect` → `verify` → `.\cpampctl.ps1 start` → `.\bin\cpamp.exe access show --db-path ...`；示例中的 `/console` 请在运行 `verify` 前替换为你的私有规范前缀）。

```powershell
.\cpampctl.ps1 migrate-from-v1 --from-dir <1.x-dir> --dry-run
.\cpampctl.ps1 migrate-from-v1 --from-dir <1.x-dir> --confirm
```

- **手动整包升级**：Windows 不支持在线槽位自更新或在线 CPA 更新（内置 CPA 保持固定 `v8.1.29`）。下载新版 `cpamp-native-v2_<tag>_windows_<arch>.zip` 并解除锁定后，运行 `.\cpampctl.ps1 stop`，备份 `data\`，保留 `data\` 并替换包内二进制与脚本，再运行 `.\cpampctl.ps1 start`。

---

## 1.x Stable：多平台单二进制包


不想使用 Docker 时，可以直接运行 CPAMP 原生包。它适合已有进程管理、systemd、launchd 或 Windows 服务托管习惯的环境。

原生包模式仍然是 Manager Server 模式：二进制会托管 `/management.html`，本地保存 SQLite 数据，并使用 CPAMP 管理员密钥登录。本节的 `:18317/management.html` 入口属于 1.x Stable；v2 Beta 使用安装或升级时提交的控制前缀（已有 `/console` 实例保持不变）。它不是旧 CPA-Manager 的“给 CPA 端口面板外接 Usage Service”工作流。

如果只想安装 CPAMP 原生包，可以使用 [一键安装脚本](./installer.md)。脚本不会原生安装 CPA；完整新部署仍建议用 Docker。

## 最短安装流程

1. 确认 CPA 已经运行，并准备 CPA 地址和 CPA Management Key。
2. 从 GitHub Release 下载与你系统和架构匹配的原生包。
3. 解压后运行 `cpa-manager-plus`，或使用包内的后台控制脚本。
4. 打开 1.x Stable 入口 `http://<host>:18317/management.html`。
5. 使用日志中生成的 CPAMP 管理员密钥登录并连接 CPA。

需要长期运行时，再选择 systemd、launchd、Windows 服务或其他进程管理方式。

## 前置要求

运行前先准备：

- CPA / CLI Proxy API 单独运行。
- CPA Management API 已启用。
- CPA Management Key。
- CPAMP 数据目录持久化并纳入备份。
- 同一个 CPA 用量队列只由一个 CPAMP Manager Server 消费。

1.x Stable 推荐 CPA 版本（仅限 1.x Stable 历史兼容范围；v2 仅支持 CPA v8，拒绝 `< 8`）：

```text
v7.1.39+
```

HTTP 用量队列最低要求：

```text
v6.10.8+
```

## 下载

从 [GitHub Releases](https://github.com/cpamp-hq/cpamp/releases/latest) 下载对应平台包。

常见包名：

```text
cpa-manager-plus_<version>_linux_amd64.tar.gz
cpa-manager-plus_<version>_linux_arm64.tar.gz
cpa-manager-plus_<version>_darwin_amd64.tar.gz
cpa-manager-plus_<version>_darwin_arm64.tar.gz
cpa-manager-plus_<version>_windows_amd64.zip
cpa-manager-plus_<version>_windows_arm64.zip
```

Linux 查看架构：

```bash
uname -m
```

映射：

```text
x86_64  -> linux_amd64
aarch64 -> linux_arm64
arm64   -> linux_arm64
```

## 手动运行

macOS / Linux：

```bash
tar -xzf cpa-manager-plus_vX.Y.Z_linux_amd64.tar.gz
cd cpa-manager-plus_vX.Y.Z_linux_amd64
./cpa-manager-plus
```

Windows PowerShell：

```powershell
Expand-Archive .\cpa-manager-plus_vX.Y.Z_windows_amd64.zip -DestinationPath .
cd .\cpa-manager-plus_vX.Y.Z_windows_amd64
.\cpa-manager-plus.exe
```

打开（1.x Stable）：

```text
http://<host>:18317/management.html
```

如果没有配置管理员密钥，进程会在日志中输出一次生成的 `cpamp_...`。请立即保存。

也可以显式设置：

macOS / Linux：

```bash
CPA_MANAGER_ADMIN_KEY='replace-with-a-long-random-admin-key' ./cpa-manager-plus
```

Windows PowerShell：

```powershell
$env:CPA_MANAGER_ADMIN_KEY = 'replace-with-a-long-random-admin-key'
.\cpa-manager-plus.exe
```

## 数据位置

默认情况下，原生包会在二进制旁边创建：

```text
config.json
data/usage.sqlite
data/data.key
```

可通过环境变量覆盖：

```bash
USAGE_DATA_DIR=/var/lib/cpa-manager-plus ./cpa-manager-plus
```

或：

```bash
USAGE_DB_PATH=/var/lib/cpa-manager-plus/usage.sqlite ./cpa-manager-plus
```

需要备份：

```text
data/usage.sqlite
data/usage.sqlite-wal
data/usage.sqlite-shm
data/data.key
```

`data.key` 用来解密已保存的 CPA Management Key。丢失后只能重新保存 CPA 连接。

::: details 高级：Linux systemd 示例

## Linux systemd 示例

安装到固定目录：

```bash
sudo mkdir -p /opt/cpa-manager-plus /var/lib/cpa-manager-plus
sudo cp -a cpa-manager-plus_vX.Y.Z_linux_amd64/* /opt/cpa-manager-plus/
sudo useradd --system --no-create-home --shell /usr/sbin/nologin cpa-manager-plus
sudo chown -R cpa-manager-plus:cpa-manager-plus /opt/cpa-manager-plus /var/lib/cpa-manager-plus
```

创建 `/etc/systemd/system/cpa-manager-plus.service`：

```ini
[Unit]
Description=CPAMP Manager Server
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
User=cpa-manager-plus
Group=cpa-manager-plus
WorkingDirectory=/opt/cpa-manager-plus
ExecStart=/opt/cpa-manager-plus/cpa-manager-plus
Restart=on-failure
RestartSec=3

Environment=HTTP_ADDR=0.0.0.0:18317
Environment=USAGE_DATA_DIR=/var/lib/cpa-manager-plus
# 推荐用环境文件或 secret manager 提供稳定密钥。
# Environment=CPA_MANAGER_ADMIN_KEY=replace-with-a-long-random-admin-key

[Install]
WantedBy=multi-user.target
```

启动：

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now cpa-manager-plus
sudo systemctl status cpa-manager-plus
```

查看日志：

```bash
journalctl -u cpa-manager-plus -f
```

:::

## 首次 setup

打开（1.x Stable）：

```text
http://<host>:18317/management.html
```

填写：

```text
管理员密钥:         日志中的 cpamp_... 或你配置的管理员密钥
CPA URL:            http://127.0.0.1:8317、http://<cpa-host>:8317 或你的 CPA 地址
CPA Management Key: CPA remote-management.secret-key
```

setup 后：

- 浏览器登录使用 CPAMP 管理员密钥。
- CPA Management Key 会在服务端加密保存。
- 新浏览器不再需要 CPA Management Key。

## Linux 用户级独立 CPA 部署（无 root / sudo / systemd）

在没有 `root`、`sudo`、Docker 或系统级 `systemd` 权限的 Linux 环境中，可以使用显式用户级模式（`--user-mode`）部署 CPAMP v2，并连接已独立运行的 External CPA：

- 仅启动 **Manager + Ingress** 两个进程，不启动 Runtime Supervisor 或内置 CPA，也不占用/修改原 External CPA 的运行端口与配置。
- 实例配置持久化在私有实例目录的 `.cpamp-user-mode.json`（权限 `0600`），仅允许所属普通账号操作，拒绝 `root` / `sudo` 误启动或向系统安装静默切换。
- 内置托管 CPA、内置制品下载与在线 Slot 自更新在此模式下不可用；版本检查保留，后续通过离线整包替换升级。

### 全新安装（Fresh External）

解压 Linux 原生发行包至用户可写目录后，以普通用户执行：

```bash
./cpampctl install --user-mode \
  --http-addr 127.0.0.1:18317 \
  --manager-addr 127.0.0.1:18319 \
  --ingress-control-addr 127.0.0.1:18320
```

命令会初始化私有数据目录、输出一次性认领引导链接（不写入日志文件）并启动服务。在浏览器打开引导链接，设置管理员密钥与管理前缀，并填写已独立运行的 External CPA 地址与管理密钥即可完成安装。

若一次性认领链接过期，先停止服务再重新签发：

```bash
./cpampctl stop && ./cpampctl initialize && ./cpampctl start
```

### 日常启停、状态与访问地址

进入实例目录后直接运行（已持久化用户模式标识的实例会自动识别）：

```bash
./cpampctl status
./cpampctl access show
./cpampctl restart
./cpampctl stop
./cpampctl start
./cpampctl logs 80
```

停止 CPAMP 用户级实例不会影响或中断外部独立 CPA；同主机运行多个用户级实例时，为每个实例使用独立目录与不冲突的 `--http-addr`、`--manager-addr`、`--ingress-control-addr` 端口即可。

### 从 1.x 原生部署迁移（v1 → v2 User-Mode External）

1. 先执行只读预检（不修改源数据、不停止现有服务）：

```bash
./cpampctl migrate-from-v1 --user-mode --dry-run \
  --legacy /path/to/v1-data \
  --control-base-path /cpamp-admin
```

2. 停止原 1.x Manager（禁止 1.x 与 v2 同时消费同一 External CPA 用量队列），准备权限为 `0600` 的 External CPA 管理密钥文件后执行确认迁移：

```bash
./cpampctl migrate-from-v1 --user-mode --confirm \
  --legacy /path/to/v1-data \
  --cpa-base-url http://127.0.0.1:8317 \
  --management-key-file /path/to/cpa-management.key \
  --control-base-path /cpamp-admin
```

- 停机切换期间产生的请求可能受 External CPA `redis-usage-queue-retention-seconds` 队列保留时长限制，可能出现采集缺口。
- 若中途因网络或外部 CPA 不可达中断，修复后重跑相同的 `--confirm` 命令即可断点续跑；若 v1 原库未保存 CPA 连接或连接已变更，命令会自动在 `external-connect` 验证通过后写入加密连接并完成 `verify`。

3. 需要回退至原 1.x 时，先预览差额再执行回滚：

```bash
./cpampctl migrate-from-v1 --user-mode --rollback --dry-run --legacy /path/to/v1-data
./cpampctl migrate-from-v1 --user-mode --rollback --legacy /path/to/v1-data
```

若 v2 迁移后已产生新增用量，回滚会先拒绝并报告新增记录数与 token 差额；确认接受差额（旧 1.x 库不会自动回灌 v2 新增用量）后追加 `--acknowledge-v2-usage`，命令会先完整备份当前 v2 数据目录再停止 v2 并准备回滚。

### 离线整包升级与失败恢复

```bash
./cpampctl upgrade --user-mode --dry-run --package /path/to/cpamp_vX.Y.Z_linux_amd64.tar.gz
./cpampctl upgrade --user-mode --package /path/to/cpamp_vX.Y.Z_linux_amd64.tar.gz
```

- 升级前自动备份原程序与完整数据目录（含 `data.key` 和 `.cpamp-user-mode.json`），仅替换程序文件并保留原运行/停止状态。
- 若新版本启动失败且数据库未被修改，命令会自动回切旧程序；若数据库（含 WAL）已被新版本写入/迁移，命令会禁止仅降级程序并给出使用匹配备份恢复程序与数据的完整步骤。

## 后台运行

原生包内置后台控制脚本，可以直接执行 `start`、`status`、`logs`、`restart` 和 `stop`。脚本会写入 PID 记录和日志文件，并对默认运行目录使用私有权限。详见 [原生包后台控制](./native-background-control.md)。

生产环境也可以使用 systemd、launchd、Windows 服务管理器或进程管理工具托管进程。无论使用哪种方式，都要保证数据目录持久化并纳入备份。

## 升级

1. 停止原生进程。
2. 备份数据目录，包括 `data.key`。
3. 解压新包。
4. 复制 `config.json` 和 `data/`，或继续使用 `USAGE_DATA_DIR` / `USAGE_DB_PATH`。
5. 启动新二进制。

systemd 示例：

```bash
sudo systemctl stop cpa-manager-plus
sudo cp -a /var/lib/cpa-manager-plus /var/lib/cpa-manager-plus.backup.$(date +%Y%m%d%H%M%S)
sudo cp -a cpa-manager-plus_vX.Y.Z_linux_amd64/* /opt/cpa-manager-plus/
sudo systemctl start cpa-manager-plus
```

升级不会要求手动迁移 SQLite。程序启动时会自动执行兼容迁移。

## 验证（1.x Stable）

以下命令适用于 **1.x Stable**（`/usage-service/info` 与根路径 `/status` 为 1.x 接口；v2 Beta 请验证 `/health` 返回 `200`、登录已提交的 `<control-prefix>` 控制台，并通过 `<inference-prefix>/v1/models` 或外部 CPA 实测模型请求）：

```bash
curl http://127.0.0.1:18317/health
curl http://127.0.0.1:18317/usage-service/info
curl -H "Authorization: Bearer <CPAMP_ADMIN_KEY>" \
  http://127.0.0.1:18317/status
```

检查 `configured`、`collector.lastError`、`lastConsumedAt`、`lastInsertedAt` 和 `eventCount`。

如果监控页面为空，继续按 [请求监控排障](../troubleshooting/request-monitoring.md) 检查。
