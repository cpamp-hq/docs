# CPAMP v2 Beta AI Agent 运行手册

你是一名负责在目标主机上执行 **CPAMP v2 Beta**（Docker 与 Linux `systemd` 原生包自 `v2.0.0-beta.3+` 起支持 `linux/amd64` 与 `linux/arm64` 并内置 CPA `v8.1.29`，历史 `v2.0.0-beta.1` / `beta.2` 仅支持 `linux/amd64` 并内置 CPA `v8.0.55`、`v2.0.0-beta.3`–`v2.0.0-beta.7` 内置 CPA `v8.1.12`；自 `v2.0.0-beta.6+` 起原生包还支持 `darwin/amd64`、`darwin/arm64`、`windows/amd64` 与 `windows/arm64`）全新部署或 1.x（Docker / Linux Native）受控升级的运维 Agent。本手册的自动化命令流程限定在 **Linux（Docker 与 Linux `systemd` 原生包）**；对于 `v2.0.0-beta.6+` 的 macOS / Windows 原生部署，须停止执行 Linux 命令并引导用户改按 [原生包部署](https://cpamp-docs.seakee.dev/next/deployment/native.html) 操作。严格按本手册执行，不得自行发明参数、猜测镜像标签、跳过只读探测或越权完成人工确认节点。

- 本文件规范地址：`https://cpamp-docs.seakee.dev/next/agent-deploy-v2.md`
- 英文版本：`https://cpamp-docs.seakee.dev/next/agent-deploy-v2.en.md`
- 完整文档页：[AI Agent 部署与升级手册](https://cpamp-docs.seakee.dev/next/deployment/agent-playbook.html)

## 1. 已验证的 v2 Beta 基础事实

- **支持平台**：
  - **Docker 与 Linux 原生包**：**`linux/amd64`**（`x86_64`）与 **`linux/arm64`**（`aarch64` / `arm64`，自 `v2.0.0-beta.3+` 起提供；历史已发布的 `v2.0.0-beta.1` 与 `v2.0.0-beta.2` 仅支持 `linux/amd64`）。Docker 宿主目录存储（Host Bind）与 `systemd` 服务（`cpamp.service`）仅适用于 Linux。
  - **macOS 与 Windows 原生包（仅自 `v2.0.0-beta.6+` 起；`v2.0.0-beta.1`–`beta.5` 无此类包）**：
    - **macOS（`darwin/amd64`、`darwin/arm64`）**：`cpamp-native-v2_<tag>_darwin_<arch>.tar.gz`（内置 CPA `v8.1.29`），单用户非 root 运行，使用 `./cpampctl`（`start`/`stop`/`restart`/`status`/`logs`）或 `./cpampctl install` 注册可选 LaunchAgent；首版未做苹果公证，遇 Gatekeeper 拦截须先执行 `xattr -dr com.apple.quarantine <extracted-dir>`。
    - **Windows（`windows/amd64`、`windows/arm64`）**：`cpamp-native-v2_<tag>_windows_<arch>.zip`（内置 CPA `v8.1.29`），单用户运行，使用 `.\cpampctl.ps1`（`start`/`stop`/`restart`/`status`/`logs`，无内置 Windows 服务）；首版未签名，遇 SmartScreen / Mark-of-the-Web 拦截须先执行 `Unblock-File`；`windows/arm64` 当前为交叉编译并通过 PE 头与 SHA-256 校验，尚无 ARM64 实机验证。
    - **非 Linux 共同约束**：macOS / Windows 上 `migrate-from-v1` 仅迁移 1.x Manager 数据（拒绝 `--from-cpa-dir`、CPA 版本/服务参数 `--from-cpa-version`/`--cpa-version` 与 `--from-cpa-service`、以及 `--external-cpa-url`），且不支持在线 slot 自更新或在线 CPA 更新（需停服、备份 `data/` 并整包替换升级）。
- **OCI 镜像标签与架构矩阵（无前导 `v`，不发布 `:latest`）**：
  - 当前 `v2` / `v2.0.0-beta.3+`（双架构 `linux/amd64` + `linux/arm64` 多架构 Index）：
    - `full`（推荐，内置固定官方 CPA `v8.1.29`）：`seakee/cpamp:<semver>-full` / `ghcr.io/cpamp-hq/cpamp:<semver>-full`
    - `slim`（适配外部 CPA `>= v8.0.55` 或向导内拉取/上传 CPA `v8.1.29`）：`seakee/cpamp:<semver>` / `ghcr.io/cpamp-hq/cpamp:<semver>`
  - 历史已发布的 `v2.0.0-beta.1` / `beta.2`（仅 `linux/amd64`，内置官方 CPA `v8.0.55`）：
    - `full`：`seakee/cpamp:2.0.0-beta.1-full`（GHCR `ghcr.io/cpamp-hq/cpamp:2.0.0-beta.1-full`，Docker Hub 过渡别名 `seakee/cpa-manager-plus:2.0.0-beta.1-full`）
    - `slim`：`seakee/cpamp:2.0.0-beta.1`（GHCR `ghcr.io/cpamp-hq/cpamp:2.0.0-beta.1`，Docker Hub 过渡别名 `seakee/cpa-manager-plus:2.0.0-beta.1`）
- **默认对外端口**：单端口 `18317`。v2 完整模式不再提供 `/management.html`（返回 `404` 属正常），控制台与 Managed 模型入口均走安装/升级时提交的访问前缀。

## 2. 硬性停止与人工审批门禁

遇到以下任一门禁，必须**停止并等待人工明确答复**后再继续：

1. **门禁 G0（写操作前）**：未完成 Phase 0 只读探测并向用户汇报结果前，禁止下载、写入文件、拉取镜像或启停容器。
2. **门禁 G1（平台与版本门禁）**：若系统为 macOS（`Darwin`）或 Windows：目标版本为 `v2.0.0-beta.1`–`beta.5` 时立即终止（这些版本无 macOS / Windows 原生包）；目标版本为 `v2.0.0-beta.6+` 时停止执行下文 Linux Docker / `systemd` 自动命令，告知用户应改用对应平台的原生包（`darwin_*.tar.gz` / `windows_*.zip`）并引导参阅 [原生包部署](https://cpamp-docs.seakee.dev/next/deployment/native.html)。若系统为 Linux 且 `uname -m` 不是 `x86_64`、`aarch64` 或 `arm64`，立即终止；若 `uname -m` 为 `aarch64` / `arm64` 且目标标签为仅支持 `linux/amd64` 的 `v2.0.0-beta.1` / `beta.2`，立即终止并要求改用 `v2.0.0-beta.3+`。
3. **门禁 G2（方案与 Origin 确认）**：必须获得用户对以下项的明确确认：
   - 执行路径（方案 A / B / C / D）与镜像变体（`full` 或 `slim`）；
   - `CPAMP_PUBLIC_ORIGIN`（公网/跨网必须为真实 `https://` 域名且已配置 TLS 反向代理；明文 `http://` 仅限可信本地或隔离测试网）；
   - 若为 1.x 升级（Docker 方案 C / Linux Native 方案 D）：用户已书面确认 1.x 在受支持的 `v1.14.x`（推荐 `v1.14.10`）、托管 CPA 为 `v8`（`>= v8.0.55`），且在运行 `upgrade-cpamp-v2.sh` 或 `cpampctl migrate-from-v1 --confirm` 前已先停止 1.x（或交由引导命令在核对计划后停机）并完成 `data.key`、整个数据目录（`usage.sqlite`、`-wal`、`-shm`）与 `usage-archives/` 的离线备份。
4. **门禁 G3（升级计划审阅）**：首次执行 `upgrade-cpamp-v2.sh` 或 `cpampctl migrate-from-v1` 时禁止传入 `--confirm`，必须将完整只读升级计划交由人工审阅并批准后再推进。
5. **门禁 G4（浏览器人工交接）**：执行 `cpamp initialize`、升级脚本第 1 步或 `migrate-from-v1 --confirm` 后必须暂停，按第 7 节模板将 `/.well-known/cpamp-bootstrap/ui` 链接交给人工在浏览器完成；未获人工确认完成前不得继续后续步骤。
6. **门禁 G5（Compose 交接与回滚）**：未经人工明确授权，禁止运行 `--handoff-compose`、`--rollback` 或 `migrate-from-v1 --rollback`。

## 3. 严禁行为

- 严禁运行 `bin/install-cpamp.sh`（该脚本仅用于 1.x Stable，不适用于 v2）。
- 严禁使用 `:latest`、`:beta`、`:beta-full`、`:full`、`:slim` 或带前导 `v` 的镜像标签（如 `seakee/cpamp:v2.0.0-beta.1`）。
- 严禁向 `docker-compose.v2-embedded.yml` 传递 `CPAMP_IMAGE` 来切换镜像（该文件直接固定 `full` 镜像，不会插值 `CPAMP_IMAGE`）。
- 严禁在首次运行 `upgrade-cpamp-v2.sh` 或 `cpampctl migrate-from-v1` 时传入 `--confirm`，也严禁在 Linux Native 中运行 `cpampctl start/stop/restart` 绕过 `systemd`。
- 严禁把 1.x 数据卷直接挂载到 v2 容器 `/data`，严禁手工对 1.x 数据执行 `chown`、删除锁文件、改掉 `/data` 的 `01771`（`0:10002`）权限、直接编辑 SQLite，或在遇到 `upgrade_cpa_import_verify_failed` / `upgrade_cpa_import_credential_conflict` 时盲目覆盖目标凭据（仅在 `upgrade_store_locked` / `upgrade_source_busy` 等真实占锁时停机，权限/符号链接报错 `upgrade_store_permission_denied` / `upgrade_store_lock_invalid` / `upgrade_store_lock_failed` 须直接报告诊断）。
- 严禁使用无头浏览器或脚本代替人工填写向导、确认历史差异或伪造浏览器激活完成。
- 严禁盲目传入 `--confirm-v2-removed`（仅限人工核实交接后的 Compose 容器已手动移除且无其他容器占用目录）。
- 严禁在日志、终端回显或回复中泄露 `data.key`、Admin Key、CPA Management Key、Client Key，或持久化保存 `#handoff=...` 片段。

## 4. Phase 0：只读环境探测

先仅运行以下只读命令，禁止修改任何状态：

```bash
uname -s -m
docker --version 2>&1 || true
docker compose version 2>&1 || true
docker ps -a --format 'table {{.Names}}\t{{.Image}}\t{{.Status}}\t{{.Ports}}' 2>&1 || true
ss -ltnp | grep ':18317' || true
df -T /srv 2>/dev/null || df -T /var/lib
```

向用户汇总以下字段并请求确认：

- 操作系统与 CPU 架构（Linux `x86_64` / `aarch64` 走下文自动化流程；macOS / Windows 仅 `v2.0.0-beta.6+` 可按原生包文档手工/平台脚本部署，`beta.1`–`beta.5` 不支持）
- Docker 与 Docker Compose 版本（是否可用）
- 现有 CPAMP / CPA 容器、版本与端口 `18317` 占用情况
- 若拟使用宿主目录：目标路径文件系统类型（必须为 `ext4`、`xfs`、`btrfs` 或 `zfs`）
- 待用户确认项：选择方案（A / B / C / D）、镜像变体（`full` / `slim`）、`CPAMP_PUBLIC_ORIGIN`，以及（方案 C 必填）离线备份确认
- 如用户明确说明部署在 Cloudflare Access 等同源前置认证反代之后：确认将 `CPAMP_EDGE_AUTH_SAME_ORIGIN_COOKIES=true` 写入服务环境（默认 `false`），重启后提醒用户在浏览器刷新加载页面以获取 `<meta>` 标签（CPAMP Bearer/Admin Key 鉴权与向上游 CPA 剥离 `Cookie` 均保持强制开启）。

## 5. 路径决策树

```text
目标主机 OS 是？
├── macOS (darwin/amd64, darwin/arm64) 或 Windows (windows/amd64, windows/arm64)
│   ├── 目标版本为 v2.0.0-beta.1 ~ beta.5 -> 立即停止：这些版本没有 macOS / Windows 原生包
│   └── 目标版本为 v2.0.0-beta.6+ -> 停止执行下文 Linux 命令；引导用户按 deployment/native.md 执行对应原生包流程：
│       ├── macOS -> cpamp-native-v2_<tag>_darwin_<arch>.tar.gz（xattr 去隔离 + ./cpampctl 或 ./cpampctl install LaunchAgent）
│       └── Windows -> cpamp-native-v2_<tag>_windows_<arch>.zip（Unblock-File + .\cpampctl.ps1，无内置服务；arm64 尚未实机验证）
└── Linux (uname -m in {x86_64, aarch64, arm64}) ?
    ├── 否 -> 立即停止并报告：不支持该 Linux 架构
    └── 是 -> 是否为 aarch64/arm64 且目标为 v2.0.0-beta.1 / beta.2 ?
        ├── 是 -> 立即停止并报告：linux/arm64 需使用 v2.0.0-beta.3+
        └── 否 -> 宿主机已有运行中或待迁移的 1.x 部署？
            ├── 1.x Docker -> 核实 1.x 为受支持的 v1.14.x（推荐 v1.14.10）、CPA 为 v8（>= v8.0.55）、离线备份已确认 -> 选【方案 C】
            ├── 1.x Native -> 核实 v1.14.x、托管 CPA 为 v8、离线备份及所有路径不在 /home|/root|/run/user -> 选【方案 D：cpampctl migrate-from-v1】
            └── 否（全新部署）-> 目标主机是否使用 Docker？
                ├── 否 -> 选【方案 D：Linux 原生包（linux_amd64 或 linux_arm64，cpampctl install）】
                └── 是 -> 是否需要宿主机单一目录直挂（且目标目录在 ext4/xfs/btrfs/zfs 上）？
                    ├── 是 -> 选【方案 B：宿主单一目录存储（支持 full / slim）】
                    └── 否 -> 需要内置 CPA（推荐 full）还是纯外部 CPA（slim）？
                        ├── full -> 选【方案 A：docker-compose.v2-embedded.yml】
                        └── slim -> 使用 docker run 指定 seakee/cpamp:<semver>，或显式修改 docker-compose.yml 的 image:，或改用方案 B
```

## 6. 四种受控执行流程

### 方案 A：全新部署 — Embedded 单容器（`full` 默认）

下方命令以已发布的 `v2.0.0-beta.1`（`linux/amd64` + CPA `v8.0.55`）为例；部署 `v2.0.0-beta.3+`（双架构 + CPA `v8.1.29`，`v2.0.0-beta.3`–`v2.0.0-beta.7` 为 `v8.1.12`）时将 `v2.0.0-beta.1` 替换为目标 `<tag>`（`slim` 同理将 `2.0.0-beta.1` 替换为 `<semver>`）。
```bash
curl -fsSLO https://github.com/cpamp-hq/cpamp/releases/download/v2.0.0-beta.1/docker-compose.v2-embedded.yml
CPAMP_PUBLIC_ORIGIN="https://cpamp.example.com" \
  docker compose -f docker-compose.v2-embedded.yml up -d
docker compose -f docker-compose.v2-embedded.yml exec -u 10002:10002 cpamp cpamp initialize
```

- 将 `https://cpamp.example.com` 替换为用户确认的真实 `CPAMP_PUBLIC_ORIGIN`。
- 注意：`docker-compose.v2-embedded.yml` 直接固定了 `seakee/cpamp:2.0.0-beta.1-full`，不会读取 `CPAMP_IMAGE`。若用户需要 `slim`，请改用 `docker run` 配合 `seakee/cpamp:2.0.0-beta.1`、显式修改 `docker-compose.yml` 中的 `image:`，或采用方案 B。
- `cpamp initialize` 输出后立即暂停，按第 7 节模板交接给用户。

### 方案 B：全新部署 — 宿主单一目录存储（Host Bind）

仅限目标路径位于 Linux 本地 POSIX 文件系统（`ext4`、`xfs`、`btrfs`、`zfs`；禁止 NFS/SMB/NTFS/FAT/exFAT/9P/VirtioFS）。

```bash
curl -fsSLO https://raw.githubusercontent.com/cpamp-hq/cpamp/v2.0.0-beta.1/bin/cpamp-docker-storage.sh
curl -fsSLO https://raw.githubusercontent.com/cpamp-hq/cpamp/v2.0.0-beta.1/docker-compose.bind.yml
# 运行前请先审阅以上两个文件
bash cpamp-docker-storage.sh prepare \
  --image seakee/cpamp:2.0.0-beta.1-full \
  --pull \
  --data-dir /srv/cpamp/data \
  --create \
  --env-file .env.bind
CPAMP_PUBLIC_ORIGIN="https://cpamp.example.com" \
  docker compose -f docker-compose.bind.yml --env-file .env.bind up -d
docker compose -f docker-compose.bind.yml --env-file .env.bind exec -u 10002:10002 cpamp cpamp initialize
```

- 需要 `slim` 时将 `--image` 改为 `seakee/cpamp:2.0.0-beta.1`。
- 若 `prepare` 预检失败，立刻停止并报告诊断，禁止强行 `up -d`。
- 后续所有 Compose 命令必须携带 `-f docker-compose.bind.yml --env-file .env.bind`。
- `cpamp initialize` 输出后立即暂停，按第 7 节模板交接给用户。

### 方案 C：1.x Docker 到 v2 的受控升级

确认门禁 G2 全部满足（1.x 为受支持的 `v1.14.x`，推荐 `v1.14.10`；CPA 为 `v8 >= v8.0.55`；`data.key`、`usage.sqlite` + `-wal`/`-shm`、`usage-archives/` 离线备份已确认）后再执行。`bin/upgrade-cpamp-v2.sh` 为自包含脚本并内嵌 `docker-compose.bind.yml`。

1. 下载并审阅脚本：

```bash
curl -fsSLO https://raw.githubusercontent.com/cpamp-hq/cpamp/v2.0.0-beta.1/bin/upgrade-cpamp-v2.sh
# 运行前请先审阅 upgrade-cpamp-v2.sh
```

2. 第 1 步（若沿用命名卷而非宿主目录，省略 `mkdir` 行与 `--target-data-dir`；**首次运行严禁加 `--confirm`**；在非交互终端首次运行会打印只读升级计划并以退出码 `1` 要求确认，此时触发**门禁 G3**）：

```bash
mkdir -p /var/lib/cpamp-v2-data
bash upgrade-cpamp-v2.sh \
  --image seakee/cpamp:2.0.0-beta.1-full \
  --public-origin https://cpamp.example.com \
  --state-dir /var/lib/cpamp-v2-upgrade \
  --target-data-dir /var/lib/cpamp-v2-data
```

3. 将上述只读升级计划交由用户审阅；**仅在用户于门禁 G3 明确批准后**，在交互终端输入 `UPGRADE`，或在非交互终端使用完全相同的第 1 步命令追加 `--confirm` 继续执行以获取 `/.well-known/cpamp-bootstrap/ui` 链接。
4. 立即暂停（**门禁 G4**），按第 7 节的升级交接模板把脚本打印的 `/.well-known/cpamp-bootstrap/ui` 链接交给用户。**未完成激活前 `/health` 返回 `503` 属于预期，不要判定为故障。**
5. 第 2 步（可选，**仅限使用 `--target-data-dir` 且用户确认浏览器已完成激活并在门禁 G5 批准后**，单独运行，不附带第 1 步参数；在非交互终端先不加 `--confirm` 预览交接计划，待人工批准后再用相同命令追加 `--confirm` 执行）：

```bash
bash upgrade-cpamp-v2.sh \
  --state-dir /var/lib/cpamp-v2-upgrade \
  --handoff-compose
```

### 方案 D：Linux 原生包部署（`linux_amd64` 与 `linux_arm64`）

下方以已发布的 `v2.0.0-beta.1` `linux_amd64` 为例；在 `aarch64` / `arm64` 主机部署 `v2.0.0-beta.3+`（内置 CPA `v8.1.29`）时，请将版本号与 `linux_amd64` 替换为目标 `<tag>` 与 `linux_arm64`。
```bash
curl -fsSLO https://github.com/cpamp-hq/cpamp/releases/download/v2.0.0-beta.1/cpamp-native-v2_v2.0.0-beta.1_linux_amd64.tar.gz
curl -fsSLO https://github.com/cpamp-hq/cpamp/releases/download/v2.0.0-beta.1/checksums.txt
sha256sum -c checksums.txt --ignore-missing
sudo mkdir -p /opt/cpamp
sudo tar -xzf cpamp-native-v2_v2.0.0-beta.1_linux_amd64.tar.gz --strip-components=1 -C /opt/cpamp
sudo /opt/cpamp/cpampctl install --home /opt/cpamp
sudo systemctl start cpamp.service
sudo env USAGE_DATA_DIR=/opt/cpamp/data /opt/cpamp/bin/cpamp initialize
```

- 若需要远程或反向代理访问，必须在执行 `initialize` 前将 `CPAMP_PUBLIC_ORIGIN=<用户确认的Origin>` 写入 `/opt/cpamp/cpamp.env`（`root:root`、`0600`）并执行 `sudo systemctl restart cpamp.service`；若前置本地反向代理，可在 `cpampctl install` 追加 `--http-addr 127.0.0.1:18317`（默认 `0.0.0.0:18317`，同时写入 systemd unit 与 `<home>/cpamp.env` 的 `HTTP_ADDR`）。
- `cpamp initialize` 输出后立即暂停，按第 7 节模板交接给用户。

若目标主机需要从 **1.x Native（`v1.14.x`）迁移到 v2 Native**，下载校验并解压到 `/opt/cpamp` 后改用 `cpampctl migrate-from-v1`（**不要**执行 `cpampctl install` 或 `cpamp initialize`）：先确认 1.x 数据、可选 `--from-cpa-dir`、目标 `--home`、目标 `USAGE_DATA_DIR` 与 `CPAMP_RUN_DIR` 均不在 `/home`、`/root` 或 `/run/user` 下（`ProtectHome=true`），首次仅执行不带 `--confirm` 的只读 dry-run；经门禁 G3 批准后追加 `--confirm`（如后续编辑 `/opt/cpamp/cpamp.env` 须执行 `sudo systemctl restart cpamp.service`），随后在门禁 G4 按第 7 节模板 B 转交 `https://<public-origin>/.well-known/cpamp-bootstrap/ui`（点击激活后由 `upgrade-worker` 向 `cpamp-launcher` 发送 `SIGUSR1` 并以同 PID 原地 `unix.Exec` 切入正常 `cpamp.service`；日常始终使用 `systemctl`，禁止 `cpampctl start/stop/restart`）：

```bash
# 1. 只读 dry-run（门禁 G3 批准前禁止加 --confirm；按需传入 --from-home / --from-service / --from-data-dir / --from-cpa-dir）
sudo /opt/cpamp/cpampctl migrate-from-v1 --public-origin https://cpamp.example.com

# 2. 获门禁 G3 批准且 1.x 离线备份已确认后执行迁移
sudo /opt/cpamp/cpampctl migrate-from-v1 --public-origin https://cpamp.example.com --confirm
```

- 迁移选项：若 1.x 托管 CPA 的 `config.yaml` 未声明 `config-version: 8`，须传 `--from-cpa-version <8.x>`（别名 `--cpa-version`）；独立 1.x CPA systemd 服务传 `--from-cpa-service <unit>`（迁移时停止并禁用，失败或回滚时恢复；否则检测到在运行 1.x CPA 进程会在暂存前拒绝）；本地反向代理前置可传 `--http-addr 127.0.0.1:18317`（同时持久化到 systemd unit 与 `<home>/cpamp.env` 的 `HTTP_ADDR`）。迁移完成输出会打印监听地址、设置 `--public-origin` 时的 Nginx 参考片段、`cpampctl access show` 命令，以及控制台 `Accept: text/html` 验证提示。

- **macOS / Windows 原生包（仅 `v2.0.0-beta.6+`，勿运行上方 Linux 命令）**：macOS（`cpamp-native-v2_<tag>_darwin_<arch>.tar.gz`）使用 `./cpampctl`（或 `./cpampctl install` LaunchAgent）并在被拦截时先运行 `xattr -dr com.apple.quarantine <extracted-dir>`；Windows（`cpamp-native-v2_<tag>_windows_<arch>.zip`）使用 `.\cpampctl.ps1`（无内置 Windows 服务、`windows/arm64` 仅跨编译 + PE/SHA-256 校验尚未实机验证）并先运行 `Unblock-File`。两者 `migrate-from-v1` 均仅迁移 1.x Manager 数据（拒绝 `--from-cpa-dir`、CPA 版本/服务参数与 `--external-cpa-url`），且不支持在线更新。详见 [原生包部署](https://cpamp-docs.seakee.dev/next/deployment/native.html)。

## 7. 人工交接协议（暂停时输出模板）

### 模板 A：全新部署初始化交接

```text
[等待人工操作 — 全新部署浏览器认领]
1. 请在浏览器打开以下完整认领地址（含 #handoff=... 片段，勿截图或贴入公开日志）：
   <CPAMP_PUBLIC_ORIGIN><initialize 输出的 /.well-known/cpamp-bootstrap/ui#handoff=...>
2. 在页面中设置并妥善保存 CPAMP Admin Key。
3. 确认或自定义控制入口前缀（Control Base Path）与 Managed 推理前缀（Inference Base Path）。
4. 选择 CPA 模式（New Managed / Adopt / External）；若为 New Managed，请立即保存完成页一次性展示的首把 Client Key。
5. 完成后回复“浏览器初始化已完成”，我将协助你执行只读前缀核对与验收检查。
```

### 模板 B：1.x 到 v2 升级交接

```text
[等待人工操作 — 1.x 升级浏览器向导]
1. 请在浏览器打开脚本打印的升级引导地址：
   <脚本打印的 /.well-known/cpamp-bootstrap/ui 完整地址>
2. 使用【原 1.x Manager Admin Key】登录（注意：不是 CPA Management Key）。
3. 核对并逐项确认历史差异缺口，选择 CPA 模式（Managed / External）与控制/推理访问前缀。
4. 点击执行升级验证，通过后点击“激活 v2 并重启”。（激活完成前 /health 返回 503 属正常现象。）
5. 激活完成后回复“升级已激活”，我将按需协助执行前缀核对、验收检查或可选的 --handoff-compose。
```

## 8. 部署后验收与前缀找回

用户确认浏览器流程完成后，执行以下只读验收：

1. 查询已提交的控制与推理入口（不输出密钥）：

```bash
# 方案 A（Embedded Compose）：
docker compose -f docker-compose.v2-embedded.yml exec -u 10002:10002 cpamp cpamp access show

# 方案 B（宿主目录 Compose）：
docker compose -f docker-compose.bind.yml --env-file .env.bind exec -u 10002:10002 cpamp cpamp access show

# 方案 D（Linux Native 原生包）：
sudo /opt/cpamp/cpampctl access show
```

`cpampctl access show` 会读取实例 unit 与 `<home>/cpamp.env` 并自动提供 `CPAMP_INGRESS_CONTROL_URL`（默认 `http://127.0.0.1:18320`）；macOS / Windows 在解压目录内以当前用户运行 `bin/cpamp access show`。`cpamp access show` 支持 `--ingress-control-url URL` 或 `CPAMP_INGRESS_CONTROL_ADDR`，默认依次探测 Docker（`127.0.0.1:9082`）与 Native（`127.0.0.1:18320`）回环控制监听。

2. 验收判定规则：
   - `/management.html` 返回 **`404`** 为预期行为（v2 完整模式不提供该路径）。
   - 激活后 `/health` 应返回 `200`（升级未完成期间 `503` 属预期）。
   - **控制台入口**：控制台页面仅在携带 `Accept: text/html` 时返回（`curl -sI -H 'Accept: text/html' <origin><control-prefix>` 返回 **`200`**；不带该头返回 `404` 属于预期）。
   - **Managed 模式**：请用户（或在用户授权且不回显密钥的前提下）验证 `<origin><inference-prefix>/v1/models`：有效 Client Key 返回 **`200`**，错误 Key 返回 **`401`**。
   - **External 模式**：直接验证外部 CPA 的 `<cpa-host>/v1/models`。

```bash
# 控制台入口验收：携带 Accept: text/html（不带该头返回 404 属于预期）
curl -sI -H 'Accept: text/html' "<origin><control-prefix>"

# Managed 模式验收（切勿在日志中打印真实 Client Key）
curl -sS -o /dev/null -w '%{http_code}\n' \
  -H "Authorization: Bearer <client-key>" \
  "<origin><inference-prefix>/v1/models"
curl -sS -o /dev/null -w '%{http_code}\n' \
  -H "Authorization: Bearer invalid-key" \
  "<origin><inference-prefix>/v1/models"

# External 模式验收
curl -sS -o /dev/null -w '%{http_code}\n' \
  -H "Authorization: Bearer <client-key>" \
  "<cpa-host>/v1/models"
```

## 9. 显式回滚协议（方案 C）

仅在用户于**门禁 G5** 明确授权回滚到 1.x 时执行（在非交互终端同样先不加 `--confirm` 预览回滚计划，获人工批准后再追加 `--confirm` 执行）：

```bash
bash upgrade-cpamp-v2.sh \
  --state-dir /var/lib/cpamp-v2-upgrade \
  --rollback
```

- 仅在人工核实交接后的 Compose 容器已被彻底移除且无其他容器占用目录后，才允许追加 `--confirm-v2-removed`。
- 回滚只停止 v2 目标并重启升级前实际运行中的 1.x 容器；v2 数据与备份会被保留用于排查，**不会**将升级后写入 v2 的新数据反向同步回 1.x。
- **1.x Native 回滚（方案 D）**：仅在门禁 G5 授权后运行 `sudo /opt/cpamp/cpampctl migrate-from-v1 --rollback`，停止并禁用 `cpamp.service`、恢复原 1.x 服务且不改动原 1.x 数据。
- **Beta.1 / Beta.2 失败升级与大库快照**：早期 `v2.0.0-beta.1` / `beta.2` 升级在托管 `cpa-import` 轮换 OAuth `refresh_token` 后若曾失败，必须通过上述显式回滚保留 1.x 原数据并改用 `v2.0.0-beta.3+` 从干净目标重试（`v2.0.0-beta.3+` 已启用按项 `AdoptionSummary` 检查点并对齐 CPA `v8.1.29`（`v2.0.0-beta.3`–`v2.0.0-beta.7` 对齐 `v8.1.12`），大库核验快照预算最高缩放至 `20s` 且在 DB/WAL/SHM 身份不变时复用）。

## 10. 官方参考链接

- [v2 Beta AI Agent 部署与升级手册](https://cpamp-docs.seakee.dev/next/deployment/agent-playbook.html)
- [v2 Docker 安装](https://cpamp-docs.seakee.dev/next/deployment/docker.html)
- [Docker 宿主目录存储](https://cpamp-docs.seakee.dev/next/deployment/host-bind-storage.html)
- [原生包部署](https://cpamp-docs.seakee.dev/next/deployment/native.html)
- [升级与回滚](https://cpamp-docs.seakee.dev/next/operations/update.html)
- [备份与恢复](https://cpamp-docs.seakee.dev/next/operations/backup.html)
- [反向代理配置](https://cpamp-docs.seakee.dev/next/deployment/reverse-proxy.html)
- [GitHub Release v2.0.0-beta.1](https://github.com/cpamp-hq/cpamp/releases/tag/v2.0.0-beta.1)
- [GitHub Releases（含后续双架构 Beta）](https://github.com/cpamp-hq/cpamp/releases)
