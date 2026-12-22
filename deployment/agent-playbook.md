---
title: AI Agent 部署与升级手册（v2 Beta）
description: 让 Claude Code、Codex、OpenClaw、Cursor 等 AI Agent 安全执行 CPAMP v2 Beta 全新部署或 1.x 到 v2 受控升级的操作手册与硬停规则。
---

# AI Agent 部署与升级手册（v2 Beta）

本页适用于计划将 **CPAMP v2 Beta** 的全新部署或 1.x 到 v2 的受控升级交由 AI 编程/运维 Agent（如 Claude Code、Codex、OpenClaw、Cursor）协助执行的用户。其中 Docker 镜像与 Linux systemd 原生包自 `v2.0.0-beta.3+` 起支持 `linux/amd64` 与 `linux/arm64` 并内置 CPA `v8.1.29`（历史 `v2.0.0-beta.1` / `beta.2` 仅支持 `linux/amd64` 并内置 CPA `v8.0.55`，`v2.0.0-beta.3`–`v2.0.0-beta.7` 为 `v8.1.12`）；自 `v2.0.0-beta.6+` 起，原生包还提供 `darwin/amd64`、`darwin/arm64`、`windows/amd64` 与 `windows/arm64`（同样内置 CPA `v8.1.29`）。本文档的自动化命令流程仍限定在 **Linux（Docker 与 Linux `systemd` 原生包）**；对于 `v2.0.0-beta.6+` 的 macOS / Windows 原生部署，Agent 应停止执行 Linux 命令并引导运维人员按 [原生包部署](./native.md) 的对应章节操作。文档明确划分了 Agent 可自动执行的命令边界、必须停机确认的门禁，以及只能由运维人员在浏览器亲自完成的交接步骤。

可直接交给 Agent 抓取的独立纯 Markdown 运行手册（无网页排版噪音、仅含绝对链接）：[中文纯 Markdown](https://cpamp-docs.seakee.dev/next/agent-deploy-v2.md) ｜ [English pure Markdown](https://cpamp-docs.seakee.dev/next/agent-deploy-v2.en.md)。

::: tip 推荐使用方式
建议直接将下方提示词与纯 Markdown 手册链接一起发给 Agent，让 Agent 先执行只读探测、输出方案并等待你确认后再落地变更，而不要让它自行猜测镜像标签、跳过备份或尝试接管浏览器向导。
:::

## 可直接复制给 Agent 的提示词

### 场景 1：全新部署 CPAMP v2 Beta

```text
请先读取 CPAMP v2 Beta Agent 操作手册：
- 中文：https://cpamp-docs.seakee.dev/next/agent-deploy-v2.md
- English: https://cpamp-docs.seakee.dev/next/agent-deploy-v2.en.md

任务：在当前主机全新部署 CPAMP v2 Beta（目标版本：<v2-tag，例如 v2.0.0-beta.3 或已发布的 v2.0.0-beta.1>）。
执行规则：
1. 先只执行 Phase 0 只读环境检查（主机系统与架构、Docker/Compose、端口 :18317 占用、现有容器与磁盘文件系统），向我汇报并推荐部署方式（注意 v2.0.0-beta.1 / beta.2 仅支持 linux/amd64，linux/arm64 需使用 v2.0.0-beta.3+，macOS / Windows 原生包仅自 v2.0.0-beta.6+ 起提供且不适用本手册中的 Linux Docker / systemd 自动命令）。
2. 在我明确确认部署方式（Embedded 命名卷 / 宿主目录 / Native）与 CPAMP_PUBLIC_ORIGIN 之前，不要下载、修改或启动任何服务。
3. 严禁运行 1.x 的 install-cpamp.sh，严禁使用 :latest 或带 v 前缀的镜像标签，也不要向 docker-compose.v2-embedded.yml 传入 CPAMP_IMAGE。
4. 服务启动后运行 cpamp initialize，将包含 #handoff= 的完整 /.well-known/cpamp-bootstrap/ui 链接交给我，由我在浏览器完成初始化；随后协助我做只读验收。
```

### 场景 2：从 1.x Docker 受控升级到 v2 Beta

```text
请先读取 CPAMP v2 Beta Agent 操作手册：
- 中文：https://cpamp-docs.seakee.dev/next/agent-deploy-v2.md
- English: https://cpamp-docs.seakee.dev/next/agent-deploy-v2.en.md

任务：将当前主机的 1.x Docker 部署受控升级到 CPAMP v2 Beta（目标版本：<v2-tag>）。
执行规则：
1. 先只执行 Phase 0 只读环境检查，核实 1.x 是否已在受支持的 v1.14.x（推荐 v1.14.10）、CPA 是否为 v8（>= v8.0.55），并汇报现有数据卷与网络配置。
2. 在我明确确认已完成 1.x 离线全量备份（data.key、usage.sqlite 及 -wal/-shm、usage-archives/）并核对 CPAMP_PUBLIC_ORIGIN 之前，不要停止 1.x 服务。
3. 首次运行 upgrade-cpamp-v2.sh 严禁传入 --confirm，先向我完整展示只读升级计划并等待批准。
4. 脚本准备就绪后，将输出的 /.well-known/cpamp-bootstrap/ui 链接交给我，由我在浏览器使用原 1.x Manager Admin Key 完成对账、前缀确认与激活；未经我确认不得执行 --handoff-compose 或 --rollback。
```

## 不可逾越的 Agent 安全红线（硬停规则）

::: warning Agent 是受控执行助手，不是自主审批人
所有涉及停服、数据迁移、浏览器密钥认领、历史差异确认、Compose 交接或回滚的节点，都必须由人工明确确认后才可推进。遇到架构不匹配、预检失败或状态异常时，Agent 必须立刻停止并如实报告，不得绕过检查。
:::

| 规则 | 禁止行为 | 正确做法 |
| --- | --- | --- |
| 先做只读探测 | 未做环境检查或未经用户确认就下载文件、修改配置、启停容器 | 先执行 Phase 0 只读命令并汇报架构、端口、存储与升级前置条件，获得明确确认后再执行写操作 |
| 平台与版本门禁 | 在 macOS / Windows 主机上执行本手册的 Linux Docker / `systemd` 命令；在 macOS / Windows 上部署 `v2.0.0-beta.1`–`beta.5` 原生包；或在 `arm64`/`aarch64` Linux 上部署仅支持 `linux/amd64` 的 `v2.0.0-beta.1` / `beta.2` | 本手册自动化命令仅执行于 **Linux**（`x86_64` 为 `linux/amd64`，`aarch64`/`arm64` 为 `linux/arm64` 且需 `v2.0.0-beta.3+`）。若为 macOS（`darwin/amd64`、`darwin/arm64`）或 Windows（`windows/amd64`、`windows/arm64`）：`v2.0.0-beta.1`–`beta.5` 无原生包应立即停止；`v2.0.0-beta.6+` 原生包请停止执行 Linux 自动化命令并转至 [原生包部署](./native.md) 的 macOS / Windows 章节 |
| 停服前强制离线备份 | 未经人工确认备份就直接停止或升级 1.x 实例 | 升级前必须由人工确认已完成 `data.key`、完整数据目录（`usage.sqlite`、`-wal`、`-shm`）及 `usage-archives/` 的离线备份 |
| 首次运行禁止 `--confirm` | 首次调用 `upgrade-cpamp-v2.sh` 或 `cpampctl migrate-from-v1` 时附带 `--confirm` 跳过计划审阅 | 首次运行不带 `--confirm`，让脚本打印完整停机与迁移计划，待人工审阅确认后再推进 |
| 严禁对 v2 运行 `install-cpamp.sh` | 调用 1.x 的 `bin/install-cpamp.sh` 来安装或升级 v2 Beta | `bin/install-cpamp.sh` 仅用于 1.x Stable；v2 必须使用对应的受控路径（下文 Linux 路径或非 Linux 原生包指南） |
| 镜像标签规范 | 使用 `:latest`、浮动别名或带前导 `v` 的标签（如 `:v2.0.0-beta.1`） | OCI 镜像标签不带前导 `v`：使用 `seakee/cpamp:2.0.0-beta.1-full` 或 `seakee/cpamp:2.0.0-beta.1`（Beta 不发布 `:latest`） |
| Embedded Compose 不读 `CPAMP_IMAGE` | 试图靠传入 `CPAMP_IMAGE` 让 `docker-compose.v2-embedded.yml` 切换为 `slim` | `docker-compose.v2-embedded.yml` 直接固定了 `full` 镜像；需要 `slim` 时改用 `docker run`、显式修改 `docker-compose.yml` 中的 `image:` 或采用方案 B |
| 浏览器交接必须人工完成 | 使用无头浏览器自动填写向导、自行确认历史差异或伪造激活完成 | 在 `cpamp initialize` 或升级脚本第 1 步后暂停，将 `/.well-known/cpamp-bootstrap/ui` 地址交给人工在浏览器完成 |
| 禁止直接改库或改属主 | 手工编辑 SQLite、删除锁文件、破坏 `/data` 的 `01771`（`0:10002`）权限、对 1.x 数据执行 `chown`、盲目覆盖 `upgrade_cpa_import_verify_failed` 分叉凭据，或将 1.x 卷直接挂到 `/data` | 所有写入与属主交由官方脚本与 v2 进程完成（root 变更类升级 CLI 退出时自动恢复 `10002:10002`）；区分真实占锁（`upgrade_store_locked`）与权限/符号链接错误（`upgrade_store_permission_denied` / `upgrade_store_lock_invalid` / `upgrade_store_lock_failed`）；Beta.1/Beta.2 升级失败按显式回滚恢复，误挂 1.x 卷时仅停止容器并保持原数据不变 |
| 禁止盲传 `--confirm-v2-removed` | 回滚失败时直接加上 `--confirm-v2-removed` 强行重试 | 仅在人工核实交接后的 Compose 容器已被彻底删除且无其他容器占用目录后，才允许使用该参数 |
| 禁止泄露或打印密钥 | 在命令输出、工单回复、截图或日志中打印 `data.key`、Admin Key、CPA Management Key、Client Key 或长期留存 `#handoff=` 片段 | 全程屏蔽敏感凭证；仅向用户私密转交一次性认领链接，验收查询只使用不输出密钥的 `cpamp access show` |

## Phase 0：只读环境检查

在执行任何下载或写操作之前，Agent 应仅运行以下只读命令，并将结果汇总给用户：

```bash
# 1. 核对系统与架构（Linux 自动化流程支持 linux/amd64 [x86_64] 与 v2.0.0-beta.3+ 的 linux/arm64 [aarch64/arm64]；macOS / Windows 仅 v2.0.0-beta.6+ 提供原生包且不走下文 Linux 命令）
uname -s -m

# 2. 检查 Docker 与 Docker Compose 可用性
docker --version
docker compose version

# 3. 检查现有容器、镜像及 18317 端口占用
docker ps -a --format 'table {{.Names}}\t{{.Image}}\t{{.Status}}\t{{.Ports}}'
ss -ltnp | grep ':18317' || true

# 4. 若计划使用宿主目录存储（方案 B）或 --target-data-dir（方案 C），核对目标所在文件系统类型
# 必须为 Linux 本地 POSIX 文件系统（ext4 / xfs / btrfs / zfs），禁止 NFS/SMB/NTFS/9P/VirtioFS
df -T /srv 2>/dev/null || df -T /var/lib
```

汇报完上述结果后，Agent 必须向用户确认以下信息，收到明确答复前不得进入执行阶段：

- **操作类型与路径**：全新部署或 1.x 升级（Linux Docker / Linux Native 对应方案 A–D；macOS / Windows 仅限 `v2.0.0-beta.6+` 原生包），以及镜像变体（Docker 推荐 `full`，仅使用外部 CPA 时可选 `slim`）。
- **公开访问 Origin（`CPAMP_PUBLIC_ORIGIN`）**：公网或跨网访问必须确认真实 HTTPS 域名（已配好 TLS 反向代理），明文 HTTP 仅限可信本地或隔离测试网。若用户确认前端处于 Cloudflare Access 等同源前置认证反代之后，需同步确认设置 `CPAMP_EDGE_AUTH_SAME_ORIGIN_COOKIES=true`（默认 `false`），并在重启后提醒用户刷新浏览器页面（详情见[前置认证反代与同源 Cookie 透传](./reverse-proxy.md#edge-auth-same-origin-cookies)）。
- **1.x 升级额外前置确认**（方案 C 或 1.x Native 方案 D）：确认 1.x 已在受支持的 `v1.14.x`（推荐 `v1.14.10`）、托管 CPA 为 `v8`（`>= v8.0.55`），并且人工已完成离线备份（`data.key`、`usage.sqlite` 及 `-wal`/`-shm`、`usage-archives/`）。

## 执行路径（按场景选择）

v2 Beta 的 OCI 镜像标签均**不带前导 `v`**，也不发布 `:latest`：当前 `v2`（`v2.0.0-beta.3+`）发布覆盖 **`linux/amd64` 与 `linux/arm64`** 的多架构 OCI Image Index，主要仓库为 `seakee/cpamp:<semver>-full`（内置固定官方 CPA `v8.1.29`）与 `seakee/cpamp:<semver>`（`slim`，适配外部 CPA `>= v8.0.55` 或向导内准备 CPA `v8.1.29`），同时镜像至 `ghcr.io/cpamp-hq/cpamp:<semver>-full` / `<semver>`。历史已发布的 `v2.0.0-beta.1` / `beta.2` 仅提供 `linux/amd64` 且内置 CPA `v8.0.55`（例如 `seakee/cpamp:2.0.0-beta.1-full`、`seakee/cpamp:2.0.0-beta.1`，并在过渡期保留 `seakee/cpa-manager-plus:2.0.0-beta.1-full` / `2.0.0-beta.1` 别名），`v2.0.0-beta.3`–`v2.0.0-beta.7` 内置 CPA `v8.1.12`。原生包自 `v2.0.0-beta.6+` 起扩展至 6 平台（`linux`、`darwin`、`windows` × `amd64`/`arm64`，均内置 CPA `v8.1.29`）。

| 方案 | 适用场景 | 镜像或安装包 | 存储方式 |
| --- | --- | --- | --- |
| 方案 A：Embedded 单容器 | 全新 Docker 部署（Linux，默认首选） | `seakee/cpamp:<semver>-full`（如 `2.0.0-beta.1-full` 内置 `v8.0.55`；`v2.0.0-beta.3+` 双架构内置 `v8.1.29`，`v2.0.0-beta.3`–`v2.0.0-beta.7` 为 `v8.1.12`） | Docker 命名卷 |
| 方案 B：宿主目录存储 | 全新 Docker 部署且需直接在宿主机管理/备份数据目录 | `seakee/cpamp:<semver>-full` 或 `seakee/cpamp:<semver>` | 单一 Linux 本地 POSIX 宿主目录 |
| 方案 C：1.x Docker 升级 | 将受支持的 `v1.14.x` Docker 实例受控迁移到 v2 | `seakee/cpamp:<semver>-full` 或 `seakee/cpamp:<semver>` | 新建独立命名卷或指定 `--target-data-dir` |
| 方案 D：Linux 原生包 | 无 Docker 的 Linux 主机（`linux/amd64` 与 `linux/arm64`，全新部署或 1.x Native 迁移，`systemd` 托管；`arm64` 需 `v2.0.0-beta.3+`） | `cpamp-native-v2_<tag>_linux_amd64.tar.gz` / `cpamp-native-v2_<tag>_linux_arm64.tar.gz` | `/opt/cpamp/data` 宿主目录 |
| 非 Linux 原生包（macOS / Windows，`v2.0.0-beta.6+`） | macOS（`darwin/amd64`、`darwin/arm64`）或 Windows（`windows/amd64`、`windows/arm64`）原生部署；**`v2.0.0-beta.1`–`beta.5` 无原生包** | `cpamp-native-v2_<tag>_darwin_<arch>.tar.gz`（`./cpampctl`）或 `..._windows_<arch>.zip`（`.\cpampctl.ps1`） | 解压目录下的 `data/`（停止 Linux 自动流程，转交 [原生包部署](./native.md) 执行） |

### 方案 A：全新部署 — Embedded 单容器（推荐 `full`）

下载发布资产 `docker-compose.v2-embedded.yml`，传入用户确认的 `CPAMP_PUBLIC_ORIGIN` 启动容器，并执行一次性初始化认领（下方命令以已发布的 `v2.0.0-beta.1` 为例，适用于 `linux/amd64` + CPA `v8.0.55`；部署 `v2.0.0-beta.3+` 多架构与 CPA `v8.1.29` 时请将版本号替换为目标 tag）：

```bash
curl -fsSLO https://github.com/cpamp-hq/cpamp/releases/download/v2.0.0-beta.1/docker-compose.v2-embedded.yml
CPAMP_PUBLIC_ORIGIN="https://cpamp.example.com" \
  docker compose -f docker-compose.v2-embedded.yml up -d
docker compose -f docker-compose.v2-embedded.yml exec -u 10002:10002 cpamp cpamp initialize
```

- **关于 `slim` 镜像**：`docker-compose.v2-embedded.yml` 直接固定了 `full` 镜像，**不会**读取或插值 `CPAMP_IMAGE`。若确实需要部署 `slim`（`seakee/cpamp:2.0.0-beta.1`），请改用 `docker run` 指定该镜像、显式修改 `docker-compose.yml` 中的 `image:` 字段，或直接使用下方的方案 B（`docker-compose.bind.yml`）。
- **人工交接**：`cpamp initialize` 输出 `/.well-known/cpamp-bootstrap/ui#handoff=...` 后，Agent 必须立刻暂停，将拼接好 `CPAMP_PUBLIC_ORIGIN` 的完整链接交给用户，由用户在浏览器完成 Admin Key、前缀与 CPA 模式配置。

### 方案 B：全新部署 — 宿主单一目录存储（Host Bind）

仅在目标目录位于 Linux 本地 POSIX 文件系统（`ext4`、`xfs`、`btrfs`、`zfs`）时使用。先下载并审阅脚本与 Compose 文件，再通过 `prepare` 完成文件系统预检并生成 `.env.bind`：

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

- 若需 `slim` 变体，将 `--image` 替换为 `seakee/cpamp:2.0.0-beta.1`。
- 预检失败时必须立刻停止并排查文件系统，不得强行启动服务。后续所有 Compose 命令都必须携带 `-f docker-compose.bind.yml --env-file .env.bind`，并妥善保留目录内的 `.cpamp-storage-id` 标记与 `.env.bind`。

### 方案 C：1.x Docker 到 v2 的受控升级

升级前必须逐项确认三项硬前提：1.x 来源位于受支持的 `v1.14.x`（推荐 `v1.14.10`）；CPA 已是 `v8`（`>= v8.0.55`）；在运行 `upgrade-cpamp-v2.sh` 之前，已先停止 1.x 并完成 `data.key`、整个数据目录（`usage.sqlite`、`-wal`、`-shm`）以及 `usage-archives/` 的离线备份。`bin/upgrade-cpamp-v2.sh` 为自包含脚本，内部已内嵌 `docker-compose.bind.yml`，无需单独下载。

先下载并审阅升级脚本：

```bash
curl -fsSLO https://raw.githubusercontent.com/cpamp-hq/cpamp/v2.0.0-beta.1/bin/upgrade-cpamp-v2.sh
# 运行前请先审阅 upgrade-cpamp-v2.sh
```

**第 1 步：生成并确认升级计划（严禁首次传入 `--confirm`）**。首次无 `--confirm` 运行会在非交互终端打印只读升级计划并退出（要求确认）；待人工审阅并批准计划后，在交互终端输入 `UPGRADE`，或在非交互终端用完全相同的命令追加 `--confirm` 继续执行以获取 Upgrade UI 链接。若希望沿用 Docker 命名卷而非宿主目录，请省略下方 `mkdir` 行与 `--target-data-dir` 参数：

```bash
mkdir -p /var/lib/cpamp-v2-data
bash upgrade-cpamp-v2.sh \
  --image seakee/cpamp:2.0.0-beta.1-full \
  --public-origin https://cpamp.example.com \
  --state-dir /var/lib/cpamp-v2-upgrade \
  --target-data-dir /var/lib/cpamp-v2-data
```

::: warning 在浏览器升级向导处必须暂停交接
第 1 步完成后，Agent 必须将脚本打印的 `/.well-known/cpamp-bootstrap/ui` 链接交给人工操作：使用**原 1.x Manager Admin Key**（不是 CPA Management Key）登录，核对并确认历史差异缺口，选择 CPA 模式与控制/推理前缀，执行升级验证并点击激活。在浏览器激活完成前，`/health` 返回 `503` 属于正常现象。
:::

**第 2 步（可选，仅限使用 `--target-data-dir` 且浏览器激活完成后）**：在用户明确确认浏览器已激活 v2 后，单独执行 Compose 交接（不要附带第 1 步参数；在非交互终端先不加 `--confirm` 预览交接计划，获人工批准后再追加 `--confirm` 执行）：

```bash
bash upgrade-cpamp-v2.sh \
  --state-dir /var/lib/cpamp-v2-upgrade \
  --handoff-compose
```

**显式回滚（仅在用户明确要求退回 1.x 时执行；在非交互终端同样先不加 `--confirm` 预览计划，获人工批准后再追加 `--confirm` 执行）**：

```bash
bash upgrade-cpamp-v2.sh \
  --state-dir /var/lib/cpamp-v2-upgrade \
  --rollback
```

仅当交接后的 Compose 容器已被人工核实并手动移除、且无其他容器占用目录时，才可追加 `--confirm-v2-removed`。回滚会保留 v2 数据与备份目录供排查，不会将升级后 v2 新增的写入反向迁移回 1.x。

### 方案 D：Linux 原生包部署（linux/amd64 与 linux/arm64）

当前 `v2`（`v2.0.0-beta.3+`）同时提供 `linux_amd64` 与 `linux_arm64` 原生包（内置 CPA `v8.1.29`）；历史 `v2.0.0-beta.1` / `beta.2` 仅提供 `linux_amd64`（内置 CPA `v8.0.55`）。下方以已发布的 `v2.0.0-beta.1` `linux_amd64` 为例，在 `aarch64`/`arm64` 主机部署 `v2.0.0-beta.3+` 时请将版本号与 `linux_amd64` 替换为目标 `<tag>` 与 `linux_arm64`，并务必先用同版 `checksums.txt` 完成 SHA-256 校验再解压安装：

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

如需远程或经反向代理访问，请在运行 `initialize` 之前将 `CPAMP_PUBLIC_ORIGIN` 写入 `/opt/cpamp/cpamp.env`（属主 `root:root`、权限 `0600`）并执行 `sudo systemctl restart cpamp.service`。若是本地反向代理前置，可在 `cpampctl install` 追加 `--http-addr 127.0.0.1:18317`（默认 `0.0.0.0:18317`，同时持久化到 systemd unit 与 `<home>/cpamp.env` 的 `HTTP_ADDR`）。随后同样暂停并将完整的 `/.well-known/cpamp-bootstrap/ui#handoff=...` 认领地址交给用户。

若目标主机需要从 **1.x Native（`v1.14.x`）引导迁移到 v2 Native**，在完成以上下载、校验与解压后，**不要**执行 `cpampctl install` 或 `cpamp initialize`：先确认 1.x 数据目录、可选 `--from-cpa-dir`、目标 `--home`、目标 `USAGE_DATA_DIR` 与 `CPAMP_RUN_DIR` 均不在 `/home`、`/root` 或 `/run/user` 下（受 `cpamp.service` `ProtectHome=true` 约束，命中的话命令会在停止 1.x 前直接拒绝），再先运行只读 dry-run 预览计划、获人工确认后执行 `--confirm`，最后转交 `https://<public-origin>/.well-known/cpamp-bootstrap/ui` 完成激活（激活会通过 `SIGUSR1` 触发同 PID 原地 `unix.Exec` 切入正常 `cpamp.service`；始终使用 `systemctl`，禁止用 `cpampctl start/stop/restart` 绕过 `systemd`）：

```bash
# 1. 只读 dry-run（严禁首次传入 --confirm；如 1.x 使用自定义路径或外部位置 CPA，追加 --from-* 参数）
sudo /opt/cpamp/cpampctl migrate-from-v1 --public-origin https://cpamp.example.com

# 2. 人工审阅计划并确认 1.x 离线备份后执行迁移（若后续编辑 /opt/cpamp/cpamp.env，执行 sudo systemctl restart cpamp.service）
sudo /opt/cpamp/cpampctl migrate-from-v1 --public-origin https://cpamp.example.com --confirm

# 3. 仅在激活前且获人工明确授权回滚时执行（保持 1.x 原数据不改写并恢复原 1.x 服务）
sudo /opt/cpamp/cpampctl migrate-from-v1 --rollback
```

迁移选项提示：若 1.x 托管 CPA 的 `config.yaml` 未声明 `config-version: 8`，须传 `--from-cpa-version <8.x>`（别名 `--cpa-version`）；独立 1.x CPA systemd 服务传 `--from-cpa-service <unit>`（迁移时停止并禁用，失败或回滚时恢复；否则检测到在运行 1.x CPA 进程会在暂存前拒绝）；本地反向代理前置可传 `--http-addr 127.0.0.1:18317`（同时持久化到 systemd unit 与 `<home>/cpamp.env` 的 `HTTP_ADDR`）。迁移完成输出会打印监听地址、设置 `--public-origin` 时的 Nginx 参考片段、`cpampctl access show` 命令，以及控制台 `Accept: text/html` 验证提示。

**macOS / Windows 原生包（仅 `v2.0.0-beta.6+`，不走上方 Linux 命令）**：

- **macOS（`darwin/amd64`、`darwin/arm64`）**：下载 `cpamp-native-v2_<tag>_darwin_<arch>.tar.gz` 并校验 SHA-256；首版尚未苹果公证，若被 Gatekeeper 拦截需先执行 `xattr -dr com.apple.quarantine <extracted-dir>`；单用户非 root 运行，用 `./cpampctl start|stop|restart|status|logs` 控制，或用 `./cpampctl install` 注册可选 LaunchAgent（`~/Library/LaunchAgents/io.cpamp.native.plist`）。
- **Windows（`windows/amd64`、`windows/arm64`）**：下载 `cpamp-native-v2_<tag>_windows_<arch>.zip` 并校验 SHA-256；首版尚未签名，若被 SmartScreen / Mark-of-the-Web 拦截需先执行 `Unblock-File <archive.zip>`（或对解压目录递归执行 `Unblock-File`）；单用户运行，使用 `.\cpampctl.ps1 start|stop|restart|status|logs`（无内置 Windows 服务注册；`windows/arm64` 当前为交叉编译并通过 PE 头与 SHA-256 校验，尚无 ARM64 实机验证）。
- **非 Linux 共同约束**：macOS 与 Windows 上的 `migrate-from-v1` 当前仅迁移 1.x Manager 数据（拒绝 `--from-cpa-dir`、CPA 版本/服务参数 `--from-cpa-version`/`--cpa-version` 与 `--from-cpa-service`、以及 `--external-cpa-url`），且不启用在线 slot 自更新与在线 CPA 更新（升级须停服、备份 `data/` 并整包替换二进制与脚本）。完整步骤请引导用户阅读 [原生包部署](./native.md)。

## 人工交接检查点与部署后验收

| 阶段 | Agent 职责 | 人工运维职责 |
| --- | --- | --- |
| Phase 0 探测与方案确认 | 执行只读环境检查，识别架构、端口、文件系统与 1.x 版本并给出建议 | 明确批准部署方案、`CPAMP_PUBLIC_ORIGIN`，并在升级前确认已完成 1.x 离线备份 |
| 下载、校验与升级计划审阅 | 下载资产、核对 `checksums.txt`、在不带 `--confirm` 时展示升级计划 | 审阅脚本与停机计划，明确授权继续执行 |
| 全新部署 `initialize` 认领 | 启动容器或服务、运行 `cpamp initialize` 并将完整认领链接私密转交 | 在浏览器打开链接，设置 Admin Key、提交访问前缀、选择 CPA 模式并保存一次性 Client Key |
| 1.x 升级浏览器向导 | 运行升级第 1 步并转交 `/.well-known/cpamp-bootstrap/ui` 地址 | 使用原 1.x Manager Admin Key 登录、确认历史差异、选择 CPA 与前缀、运行验证并点击激活 |
| Compose 交接或回滚 | 仅在收到明确指令后运行 `--handoff-compose`、`--rollback` 或 `migrate-from-v1 --rollback` | 确认激活完成或决定回滚，并核实容器/服务与数据留存状态 |
| 部署后只读验收 | 运行 `cpampctl access show`（Docker 为 `cpamp access show`）与只读状态核对，不输出任何密钥 | 登录控制前缀验证后台可用，并使用 Client Key 完成首次模型请求验收 |

### 找回或核对访问前缀

完成浏览器初始化或升级激活后，可用只读命令查询当前已生效的控制前缀与推理基址（不输出密钥、不修改状态）：

```bash
# 方案 A（Embedded Compose）：
docker compose -f docker-compose.v2-embedded.yml exec -u 10002:10002 cpamp cpamp access show

# 方案 B（宿主目录 Compose）：
docker compose -f docker-compose.bind.yml --env-file .env.bind exec -u 10002:10002 cpamp cpamp access show

# 方案 D（Linux Native 原生包）：
sudo /opt/cpamp/cpampctl access show
```

`cpampctl access show` 会读取实例 unit 与 `<home>/cpamp.env` 并自动提供 `CPAMP_INGRESS_CONTROL_URL`（默认 `http://127.0.0.1:18320`）；macOS / Windows 在解压目录内以当前用户运行 `bin/cpamp access show`。`cpamp access show` 支持 `--ingress-control-url URL` 或 `CPAMP_INGRESS_CONTROL_ADDR`，默认依次探测 Docker（`127.0.0.1:9082`）与 Native（`127.0.0.1:18320`）回环控制监听。

### 验收判定标准

- **旧路径行为**：v2 完整模式不再提供 `/management.html`，访问返回 **`404`** 属于预期行为。
- **升级中健康状态**：1.x → v2 升级尚未在浏览器完成激活前，`/health` 返回 **`503`** 属于预期行为；激活完成后才转为 `200`。
- **控制台入口验收**：控制台页面仅在携带 `Accept: text/html` 时返回（`curl -sI -H 'Accept: text/html' <origin><control-prefix>` 返回 **`200`**；不带该头返回 `404` 属于预期）。
- **模型入口验收**：Managed 模式使用有效 Client Key 请求 `<origin><inference-prefix>/v1/models` 必须返回 **`200`**，使用错误 Key 必须返回 **`401`**；External 模式直接验证外部 CPA 的 `<cpa-host>/v1/models`。

```bash
# 控制台入口：携带 Accept: text/html（不带该头返回 404 属于预期）
curl -sI -H 'Accept: text/html' "<origin><control-prefix>"

# Managed 模式：正确 Client Key 返回 200，错误 Key 返回 401
curl -sS -o /dev/null -w '%{http_code}\n' \
  -H "Authorization: Bearer <client-key>" \
  "<origin><inference-prefix>/v1/models"
curl -sS -o /dev/null -w '%{http_code}\n' \
  -H "Authorization: Bearer invalid-key" \
  "<origin><inference-prefix>/v1/models"

# External 模式：直连外部 CPA 推理入口
curl -sS -o /dev/null -w '%{http_code}\n' \
  -H "Authorization: Bearer <client-key>" \
  "<cpa-host>/v1/models"
```

### 相关文档

- [脚本手动部署与升级](./installer.md)
- [v2 Docker 安装](./docker.md)
- [Docker 宿主目录存储](./host-bind-storage.md)
- [原生包部署](./native.md)
- [升级与回滚](../operations/update.md)
- [备份与恢复](../operations/backup.md)
