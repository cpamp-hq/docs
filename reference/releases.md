# 版本说明

## v2 稳定版（GA）发布通道与资产

自 **`v2.0.0` GA** 起，**CPAMP v2** 成为主线稳定发布通道（`releases/latest` 指向 v2 GA；`seakee/cpamp` 与 `ghcr.io/cpamp-hq/cpamp` 中 `:latest` / `:slim` / `:2` / `:2.0` / `:2.0.0` 指向不含内置 CPA 的 `slim` 变体，`:full` / `:2.0.0-full` 指向内置官方 CPA `v8.1.29` 的 `full` 变体）。**1.x**（`maint/1.14`）转入历史维护线（镜像位于 `seakee/cpa-manager-plus` 与 `ghcr.io/seakee/cpa-manager-plus`；`:1` 与 `:1.14` 跟踪 1.x 维护补丁，`:latest` 保持冻结在 1.x 且不会被 v2 覆盖），提供 **90 天有限维护窗口（至 `2027-03-30`）**，且上游 CLIProxyAPI 将于 **`2027-01-01 00:00 UTC`** 移除 `/v0/management/*`。请从 [全部 Releases](https://github.com/cpamp-hq/cpamp/releases) 选择已发布的版本下载；不要用单文件轻量面板替换 Embedded Full Web。

v2 的主要镜像仓库为 `seakee/cpamp`（Docker Hub）和 `ghcr.io/cpamp-hq/cpamp`（GHCR）：`:latest` / `:slim` / `:2` / `:2.0` 及无后缀确切版本（如 `:2.0.0`）均指向 **`slim`** 变体，需要内置官方 CPA `v8.1.29` 时请使用 **`:full`** 或 **`:2.0.0-full`**。历史 1.x Docker Hub 仓库 `seakee/cpa-manager-plus` 中 `:1` 与 `:1.14` 跟踪 1.x 维护补丁，`:latest` 保持冻结在 1.x 且不会被 v2 覆盖（请勿将历史 `seakee/cpa-manager-plus:latest` 误作 v2 镜像；早期 Beta 过渡期别名不会覆盖 1.x `:1.14`）。1.x GHCR 仍使用 `ghcr.io/seakee/cpa-manager-plus`。生产环境建议固定版本与摘要，不要依赖未经确认的浮动别名。

当前源码具备覆盖 `linux/amd64` 与 `linux/arm64` 的双架构单镜像 `slim` / `full` 构建 target：`slim` 在向导中按固定摘要获取与当前架构匹配的官方 CPA `v8.1.29`，`full` 内置同版 CPA。从源码本地构建请自选 `cpamp:full-local` / `slim-local`，避免覆盖生产镜像标签；源码中的 `docker-compose.yml` 不是下载资产，部署示例见 [v2 Docker 安装](../deployment/docker.md)。

Docker 单镜像（`slim` / `full`）与离线签名槽位包（`cpamp-slot`）的目标平台定义为 **`linux/amd64` 与 `linux/arm64`**：已发布的 `v2.0.0-beta.1` 与 `v2.0.0-beta.2` 为 `linux/amd64` 单架构并内置官方 CPA `v8.0.55`；`v2.0.0-beta.3`–`v2.0.0-beta.7` 提供 `linux/amd64` 与 `linux/arm64` 双架构并内置官方 CPA `v8.1.12`；自 **`v2.0.0-rc.1`** 起（含 `v2.0.0-rc.2`–`v2.0.0-rc.8` 与 `v2.0.0` GA）内置官方 CPA 基线已升级至 **`v8.1.29`**。Native 原生包在 `v2.0.0-beta.3`–`beta.5` 提供 `linux/amd64` 与 `linux/arm64`，自 **`v2.0.0-beta.6+`** 起扩展至 **6 个平台**（`linux/amd64`、`linux/arm64`、`darwin/amd64`、`darwin/arm64`、`windows/amd64`、`windows/arm64`）。其中 macOS 与 Windows 首版为**未签名二进制**（尚未加入 Apple 公证或 Windows Authenticode 签名，见 [原生部署](../deployment/native.md) 的隔离属性/解锁说明），`windows/amd64` 已在 Windows 11 实机验证，而 `windows/arm64` 当前仅完成交叉编译与 PE 头 + SHA-256 校验（尚无原生 ARM64 硬件验证）。单镜像 Docker 变体角色统一为 `slim`（`<semver>` / `:slim`，以及主标签 `:latest` / `:2` / `:2.0`）与 `full`（`<semver>-full` / `:full`），同时保留 1.x 历史维护标签 `:1` / `:1.14`。安装前必须核对真实 Release 的同版镜像 `@sha256` 摘要（多架构 OCI Image Index 或对应平台 manifest）、平台与 Compose 是否一致。

v2 发布包资产清单如下：

| 文件 | 用途 |
| --- | --- |
| `cpamp-native-v2_<tag>_linux_amd64.tar.gz`<br>`cpamp-native-v2_<tag>_linux_arm64.tar.gz`<br>`cpamp-native-v2_<tag>_darwin_amd64.tar.gz`<br>`cpamp-native-v2_<tag>_darwin_arm64.tar.gz`<br>`cpamp-native-v2_<tag>_windows_amd64.zip`<br>`cpamp-native-v2_<tag>_windows_arm64.zip` | 六平台 Native 归档，`<tag>` 包含 `v` 前缀（`v2.0.0-beta.1` / `beta.2` 仅发布 `linux_amd64` + CPA `v8.0.55`；`v2.0.0-beta.3`–`beta.5` 提供 `linux_amd64` 与 `linux_arm64` + CPA `v8.1.12`；`v2.0.0-beta.6`–`beta.7` 扩展至含 `darwin_{amd64,arm64}.tar.gz` 与 `windows_{amd64,arm64}.zip` 在内的六平台 + CPA `v8.1.12`；`v2.0.0-rc.1+` 统一升级至 CPA `v8.1.29`；macOS/Windows 首版未签名；`windows/arm64` 为交叉编译 + PE/SHA-256 校验） |
| `cpamp-slot_<tag>_linux_amd64.tar.gz`<br>`cpamp-slot_<tag>_linux_arm64.tar.gz` | **仅限 Linux 双架构**的离线 Ed25519 签名控制面槽位包，按 `host_platform` 自动匹配架构（已配置签名私钥时自 `v2.0.0-beta.1` 起随版签发 `linux_amd64`，`v2.0.0-beta.2` 起强制校验，`v2.0.0-beta.3+` 起双架构签发；含 `slot-manifest.json` 与 `slot-manifest.json.sig`，由 `cpamp-launcher` 按内置根公钥 `cpamp-root-2026-01` 验签；macOS 与 Windows Native 不使用槽位包） |
| `management.html` | 独立 CPA 轻量面板，不是 Embedded Full Web |
| `docker-compose.v2-embedded.yml` | 生成的 Embedded 单镜像 Compose 模板，不能用仓库根 `docker-compose.yml` 冒充 |
| `embedded-release-pairing.json` | 同次双架构单镜像 `slim` / `full` 配对与构建证据（`schema_version: 2`：`images.<role>.manifest_digest` 为多架构 OCI Image Index 摘要，并附 `images.<role>.platforms.{linux/amd64,linux/arm64}` 各平台摘要） |
| `release-info.json` | 同次发布元数据（`schema_version: 2`） |
| `checksums.txt` | 同次资产 SHA-256 校验和 |

v2 的 `release-info.json` 使用 `schema_version: 2`、`minimum_direct_upgrade_version: v1.14.10`；历史 `v2.0.0-beta.1` / `beta.2` 对应 `minimum_cpa_version: v8.0.55`，`v2.0.0-beta.3`–`v2.0.0-beta.7` 对应 `v8.1.12`，`v2.0.0-rc.1+`（含 `v2.0.0` GA）对应 `v8.1.29`，双架构资格认证 `consumer.json` 同步使用 `schemaVersion: 2`。发布通道物理隔离为两套索引：1.x 继续独占 `update-index.json`（`schema_version: 1`）与 `stable-version.txt`；v2 独立写入 **`update-index-v2.json`**（`schema_version: 2`，含单调递增 `revision`、`channels.stable`、`channels.beta`、`channels.rc`、按 Linux `host_platform` 匹配的槽位坐标及绑定的 `release_info_sha256`）。Native 见 [原生部署](../deployment/native.md)，轻量面板取得方式见 [轻量面板](../deployment/cpa-panel.md)。

**1.x 与 v2 应用内更新严格隔离：** 1.x 实例仅读取 `update-index.json`，不会自动跨主版本升级到 v2；从 1.x 升级到 v2 必须按 [离线预检、copy-in 与对账](../operations/update.md) 执行。已运行的 v2 实例读取 `update-index-v2.json`：单容器 Docker 与 Linux Native 内置一键 Ed25519 签名槽位自更新、60 秒 Trial 看门狗自动回滚、在线 Managed CPA 更新与 `:full` 内置 CPA 基线回归，同时保留变体匹配的 `@sha256` 镜像命令与 `cpampctl upgrade` 原生升级指引；macOS 与 Windows Native 不支持在线槽位或在线 CPA 自更新，需手动下载对应平台新归档整包替换（详见 [既有 v2 实例升级](../operations/update.md#既有-v2-实例升级-签名槽位自更新、手动换版与-cpa-基线)）。

### 已发布 `v2.0.0-beta.1`–`rc.8` 里程碑与 `v2.0.0` GA 基线

- **已发布 Beta 里程碑（`v2.0.0-beta.1`–`v2.0.0-beta.7`）**：已完成 `update-index-v2.json` 通道隔离、Ed25519 签名槽位 `unix.Exec` 自更新与 60 秒看门狗自动回滚、`linux/amd64` + `linux/arm64` 双架构单镜像、六平台 Native 打包、`SQLite` 降级围栏与 `restore-pre-migrate`、`access show` 无密钥接入回显；`v2.0.0-beta.7` 进一步合入自定义 Client API Key、跨工作区偏好持久化、External Config API Key 回填、WAL 原地只读启动准入、采集器/巡检队列可靠性及离线第三方许可声明。
- **已发布 `v2.0.0-rc.1`**：全平台内置官方 CPA 基线升级至 **`v8.1.29`**（附双架构资格验证）；Manager Server、Web 与 `management.html` 内置管理调用全量迁移至 **`/v8/management/*`**（仅对早期 v8 External 保留受限 `404`/`405` `/v0/management/*` 回退）；合入同源插件宿主、`/v8/management/plugin-routes/*` 代理与第三方插件开放接入扩展宿主（`schemaVersion: 1` Manifest、`@layer cpamp-base`、`account-detail` 抽屉标签、统一 OAuth 登录网格；详见 [第三方插件开发与开放接入](./plugin-development.md)）及低配（`1C/1G`）运行时调优。
- **已发布 `v2.0.0-rc.2`**：接入官方双源 **CPAMP Plugins Store** 并在 Full Web 自动转发插件已声明的 `/v0/management/*` 路由至 `Plugin Host Bridge v1` 与 `/v8/management/plugin-routes/*`（未加前缀请求返回 `404` 并按需提示）；槽位激活改为异步握手（`202 Accepted` + 服务端阶段持久化）并上线有界快速启动准入；Linux `cpampctl upgrade` 与回滚保留原 `systemd` 状态与 `--no-restart`，冷启动保留未完成 `trial`/`recovery_required` 事务；支持 `requests.proxy-url` 内联凭据脱敏、统一 Go/Web token 与 Gemini 独立推理计价口径、对齐 Claude 预测及修复 External 接管密钥归因。
- **已发布 `v2.0.0-rc.3`**：面向 1.x 大库升级上线「延迟历史回填」（先快速切流并在后台分批补齐历史用量及实时进度 UI）；完整打通 macOS 与 Windows 原生内置 CPA 受管模式及 1.x 到 v2 Manager 数据迁移链路；改版用量分析工作台并引入全站 SWR 缓存、防闪烁骨架屏与热路由保活；打磨凭证详情告警去重、可点击 Antigravity 验证/申诉入口、模型别名子卡片，并修复 External CPA 删除凭据 `502`、Codex 定时巡检保存 `409` 与插件商店同 ID / Logo 代理问题。
- **已发布 `v2.0.0-rc.4`**：新增 Claude OAuth 响应头被动配额采集与共享窗口 `429` 冷却恢复；打通凭据重授与 1.x 升级后的持久化血缘关联、跨代历史查询与运行时状态衔接；上线在线衍生索引维护控制，并优化大库归档写锁、启动校验复用与 Codex 标记索引；修复 Codex 空闲 `0%` 巡检提前锁定重置时间、通用插件配额提示刷新丢失、Antigravity 重置预测对齐与含已归档记录的 1.x 升级投影。
- **已发布 `v2.0.0-rc.5`**：新增存量托管升级的后台历史用量自动关联与「账号关联」维护页面（`/usage-maintenance?tab=account-links`），在不改写原始事件的前提下找回跨代账号历史统计并支持按需复核或撤销；改进配额周期在提前补充与微小时间抖动下的累计用量保留与剩余容量预测，统一活跃预测与过期历史展示；增强 Linux 原生更新的端口监听交接、Slot 恢复一致性与启动等待诊断，并缩短用量归档分批清理的 SQLite 写锁占用。
- **已发布 `v2.0.0-rc.6`**：恢复配额提前重置或空窗后的上一个周期用量展示，消除窗口外稀疏归档删除触发的历史不完整误报；保留凭证管理页视图模式、脱敏、筛选与分页并隔离监控下钻筛选；明晰账号关联扫描进度、等待原因与页头筛选；统一系统更新页 CPA 引擎版本说明、移动端排版与内嵌数据库维护控件；为 Full Web 提供按管理前缀生效的 Web App Manifest，改善主屏幕独立访问体验。
- **已发布 `v2.0.0-rc.7`**：优化账号历史与配额快照查询速度并修正 Antigravity、Claude 与 Codex 周期切换与外推展示；在运行态或持久化配额确认正常后清除陈旧「需重新登录」提示；修复外部采集器重绑定与轮询保留时长校验；对齐离线维护命令、原生迁移脚本与 Docker `--status` 检查流程；收口 HTTP(S) 链接与 API 路径校验、插件生命周期、原生启动器子进程环境过滤、`cpamp reset-admin-key` 校验与代理路由边界，并统一 Full Web API Keys 列表样式。
- **已发布 `v2.0.0-rc.8`**：改进突发流量下的用量采集（订阅事件微批写入并在高写入负载下退让后台任务，减少 SQLite 锁争用与漏录风险，事件去重哈希纳入 CPA `execution_id`）；修复 Codex 周期被迟到上一周期数据拆分的问题并在读取时合并碎片周期；加快关联账号历史用量查询，凭证列表优先刷新当前页并在手动刷新时保留现有数据。

## 2027-01-01 UTC 上游 `/v0/management` 移除兼容性说明 {#cpa-version-policy}

- **上游移除时间线**：上游 CLIProxyAPI 已计划在 **`2027-01-01 00:00 UTC`** 移除内置 `/v0/management/*` 管理端点。
- **CPAMP v2 现状**：自 **`v2.0.0-rc.1`** 起，Manager Server 与 Web / 轻量面板的内置管理调用已全量迁至 `/v8/management/*`（仅对旧版 External 服务在 `404`/`405` 时做受限 `/v0/management/*` 回退）；同时保留 `/v0/resource/plugins/*` 只读插件静态资源，并通过 `/v8/management/plugin-routes/*` 代理插件自定义路由。**注意**：此前已发布的 `v2.0.0-beta.1`–`v2.0.0-beta.7` 仍处于 `/v8/management/*` 全量迁移之前，生产跟进上游 CPA 升级前请升级至 `v2.0.0-rc.1+`。
- **1.x 历史版本（`maint/1.14`）影响**：处于仅维护状态的 `1.x` 分支仍调用 `/v0/management/*`。如果部署环境计划停留在 `1.x`，请固定使用兼容 `/v0/management/*` 的 CPA 版本，或在升级 CPA 跨越该时间线前按 [更新与升级](../operations/update.md) 迁移至 CPAMP v2。

## 当前许可证与可核验文件

**当前仓库根 `LICENSE` 是 MIT**，镜像复制该文件；官方 CPA 的 MIT LICENSE 独立分发，第三方依赖保留各自许可证。不要把未来许可提案视为已生效，也不要仅根据 CPAMP 的 MIT 推断所有打包依赖均采用 MIT。实际分发内容与对应许可证文本是核验依据。

### Embedded 单镜像

| 文件 | 含义 |
| --- | --- |
| `/usr/local/share/licenses/cpamp/LICENSE` | 单镜像（`slim` 与 `full`）中的 CPAMP 项目许可证 |
| `/usr/local/share/licenses/cli-proxy-api/LICENSE` | `full` 变体中随内置 CPA 分发的官方许可证（`slim` 不内置 CPA 二进制，因此不含该文件） |
| `/usr/local/share/cpamp/runtime/cpa-artifact.json` | 镜像锁定的官方 CPA 版本（`v2.0.0-beta.1` / `beta.2` 为 `8.0.55`、`v2.0.0-beta.3`–`beta.7` 为 `8.1.12`、`v2.0.0-rc.1+` 为 `8.1.29`）与对应架构的 `artifactId` SHA256 清单 |
| `/usr/local/share/cpamp/runtime/seed-lineage.json` | 兼容历史与当前网关 `config.seed.yaml` 引导指纹的只读谱系清单 |
| `/usr/local/share/cpamp/release/base-abi.json` | 底座运行库与目录契约代际声明（`base_epoch`，供签名槽位校验 `min_base_epoch`） |
| `/usr/local/share/cpamp/release/third-party-inventory.txt` | JSON 内容的聚合第三方收集清单（不要因 `.txt` 后缀当作纯文本列表） |
| `/usr/local/share/licenses/<component>/inventory.json` | 单镜像各组件清单和原始 LICENSE/NOTICE 文件摘要 |
| `/usr/local/share/cpamp/provenance.json` | 版本、源码、角色（`cpamp`）/平台、二进制与第三方清单的字节绑定记录（`slim` 标记 `"cpaBundled": false`） |

单镜像（`role: "cpamp"`）的 `<component>` 包含 `manager`、`web`、`ingress`、`runtime-supervisor`、`base-image`（Alpine）与 `glibc-runtime`（供官方 CPA 二进制运行的 Debian `libc6`/`libgcc-s1`/`gcc-12-base` 运行库）。Go/Web 收集原始许可文本；Alpine 基础镜像的边界是已安装 APK 许可元数据及可取得的包内声明，`glibc-runtime` 使用对应 Debian 包的 copyright 文件。`VERIFIED_LICENSE_COLLECTION` 不代表法律审批，也不把“仅元数据”自动变为完整原文覆盖。

在运行中实例的同一 Compose 项目中查验（如使用宿主目录，仍需带原 Compose 文件、环境文件和覆盖文件参数）。这些命令只输出公开构建资料，不包含运行密钥：

```bash
docker compose exec -T cpamp \
  cat /usr/local/share/licenses/cpamp/LICENSE
# 仅 full 变体内置 CPA 许可证：
docker compose exec -T cpamp \
  cat /usr/local/share/licenses/cli-proxy-api/LICENSE
docker compose exec -T cpamp \
  cat /usr/local/share/cpamp/runtime/cpa-artifact.json
docker compose exec -T cpamp \
  cat /usr/local/share/cpamp/release/third-party-inventory.txt
docker compose exec -T cpamp \
  cat /usr/local/share/licenses/manager/inventory.json
docker compose exec -T cpamp \
  cat /usr/local/share/cpamp/provenance.json
```

将版本、`sourceCommit`、平台与镜像摘要同对应 GitHub Release 说明及 `checksums.txt` 核对，并按 inventory 列出的路径/摘要查验具体声明。Provenance 是**未签名的构建来源声明**，不是受保护发布者证明、签名或法律结论；校验和只证明下载内容匹配相应记录，仍须信任取得记录的发布来源。

### 原生包（Linux / macOS / Windows 六平台）

从解压后的包根目录读取（Windows 可在 PowerShell 中对相同相对路径使用 `Get-Content`）：

```bash
cat LICENSE
cat share/licenses/cli-proxy-api/LICENSE
cat share/cpamp/runtime/cpa-artifact.json
cat share/cpamp/runtime/seed-lineage.json
cat share/cpamp/release/base-abi.json
cat share/cpamp/release/fullweb-manifest.json
cat share/cpamp/release/public-api-transport-contract.json
cat share/licenses/manager/inventory.json
cat share/cpamp/release/third-party-inventory.txt
cat share/cpamp/release/source-dependency-inventory.json
cat share/cpamp/provenance.json
```

六平台 Native 包均携带 CPAMP 根 `LICENSE`、`share/licenses/`（含官方 CPA `LICENSE` 与各组件 `share/licenses/<component>/inventory.json` 及原始声明）、`share/cpamp/runtime/{cpa-artifact.json,config.seed.yaml,seed-lineage.json}`、`share/cpamp/provenance.json` 与 `share/cpamp/release/{base-abi.json,fullweb-manifest.json,public-api-transport-contract.json,third-party-inventory.txt,source-dependency-inventory.json}`（原生归档不拥有宿主机操作系统，因此不包含容器专用的 `base-image` 与 `glibc-runtime` 组件）。

## 相关维护入口

- 从 1.x（`v1.14.x` 兼容来源）迁移与回滚：[更新与升级](../operations/update.md)
- 单一 `/data` 数据卷停机备份与恢复：[备份与恢复](../operations/backup.md)
- 重置管理员凭证：[重置管理员密钥](../operations/reset-admin-key.md)
- CPA 轻量面板缓存清理与手动固定版本：[更新与缓存](../deployment/cpa-panel.md#更新与缓存)

## 1.x 历史版本（`maint/1.14`）

1.x（`maint/1.14`）进入 **90 天有限维护窗口（至 `2027-03-30`）**。1.x 历史文档、发布资产与更新指引请参阅：[版本与更新说明（1.x 历史版本）](https://cpamp-docs.seakee.dev/v1/reference/releases.html)。
