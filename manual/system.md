# 系统配置

在 Full Web 完整模式中，`/system` 是 **系统配置（System Config）** 工作区，用于管理 CPA 绑定/重绑、请求监控开关、采集器参数、数据保留策略与账号处理策略；进程健康、网关启停/重启、数据库状态、可用模型与快速链接位于 [运行状态（`/system/runtime`）](./runtime-status.md)，归档清理与离线压缩位于 [用量维护（`/usage-maintenance`）](./usage-maintenance.md)，在线更新位于 `/system/updates`。

日志内容请看 [日志查看](./logs.md)。请求、成本和账号状态请分别看 [请求监控](./monitoring.md)、[用量分析](./usage-analytics.md) 和 [凭证管理](./accounts.md)。

打开[系统配置演示](https://cpamp-demo.seakee.dev/system)可以浏览虚构的系统配置、连接状态与版本信息。

## Full Web 系统配置（`/system`）

Full Web 下的 `/system` 分为两个主要配置标签页：

- **监控采集与自动化**：
  - **请求监控开关**：统一启停 CPA 用量发布与 CPAMP 采集器（External 模式提供外部用量采集控制）。
  - **采集器设置**：配置采集模式（`auto` / `subscribe` / `http`）、轮询间隔、批量大小与查询上限（Embedded 模式强制使用 RESP `subscribe` 并隐藏/锁定轮询专用项）。
  - **账号处理策略**：配置 [账号处理队列](./account-actions.md) 的启用开关及安全自动禁用/清理策略。
- **连接、存储与安全**：
  - **CPA 绑定与重绑**：查看控制台入口路径、CPA 上游地址与凭据状态；External 模式可在此执行**重新绑定（Rebind）**切换或更新上游 CPA 连接。
  - **数据保留与归档入口**：配置历史原始明细保留天数（`retentionDays`，环境变量锁定时只读展示），并通过归档摘要卡片直达 [用量维护（`/usage-maintenance`）](./usage-maintenance.md)。
  - **管理员安全**：提供离线重置管理员密钥（`cpamp reset-admin-key`）指引与清除浏览器登录存储入口。

## 运行状态与轻量面板系统信息

- **Full Web 运行诊断（`/system/runtime`）**：需要查看托管或外部 CPA 网关状态、执行网关**启动 / 停止 / 重启**、检查 **数据库状态（Database Status）**、查看 **可用模型（Available Models）** 或复制 **快速链接 / JSON 诊断快照** 时，请前往 [运行状态（`/system/runtime`）](./runtime-status.md)。
- **Full Web 系统更新（`/system/updates`）**：查看当前运行版本与底座版本、检查新版本并按宿主机平台执行在线自更新或手动整包升级，见下文与 [更新 CPAMP](../operations/update.md)。
- **轻量面板（Panel Lite `/system`）**：由 CPA 托管的轻量面板仅展示系统信息（快速链接、可用模型列表、清除登录存储；连接 Manager Server 时额外展示数据库状态）。在线演示只显示虚构数据，不属于可连接真实服务的运行模式。

## 清除登录存储

清除登录存储会删除浏览器里保存的面板连接信息，适合这些情况：

- 切换到另一个 CPAMP 或 CPA 地址。
- 管理员密钥变更后，浏览器一直使用旧连接。
- 本地开发或演示环境之间来回切换。

这不会删除服务器上的配置、认证文件、SQLite 数据或 CPA 配置。它只影响当前浏览器。

## 系统更新与平台边界

完整模式下的「系统管理 → 系统更新」通过 `update-index-v2.json` 发现新版本，并根据当前宿主机部署平台展示对应的更新能力：

- **Linux 部署（Docker `slim` / `full` 与 Linux Native）**：开放面板内一键在线 Ed25519 签名槽位自更新（匹配 `cpamp-slot_<tag>_linux_amd64.tar.gz` 或 `cpamp-slot_<tag>_linux_arm64.tar.gz`）以及在线 Managed CPA 运行时更新（包括 `:full` 切回内置基线与 `:slim` 基线演进）。
- **macOS 与 Windows Native（`darwin/{amd64,arm64}` 与 `windows/{amd64,arm64}`）**：在线签名槽位自更新与在线 Managed CPA 更新均不可用，内置 Managed CPA 在下一次整包升级前保持固定 `v8.1.29`。系统更新抽屉会自动匹配宿主机对应的原生包文件名（`cpamp-native-v2_<tag>_darwin_<arch>.tar.gz` 或 `cpamp-native-v2_<tag>_windows_<arch>.zip`）并提供直链下载，但抽屉内置的可复制终端命令与提示仍面向 Linux `systemd`（`cpampctl upgrade --home /opt/cpamp`）。macOS 与 Windows 运维人员请忽略该 Linux 命令，直接按照下方「原生包部署」与「更新 CPAMP」手册中的手动整包替换步骤操作：先停机、备份 `data/` 及任何自定义 `config.json` 或 macOS LaunchAgent plist（`~/Library/LaunchAgents/io.cpamp.native.plist`；`cpamp.env` 仅限 Linux），保留上述数据与自定义配置后替换二进制与控制脚本并重启。

完整升级与平台运维步骤见 [更新 CPAMP](../operations/update.md) 与 [原生包部署](../deployment/native.md)。

## 运行时自动恢复与试运行就绪门禁

Embedded / Managed 部署中，Runtime Supervisor 负责托管 CPA 进程的异常恢复：

- **退避重启**：意外的 CPA 退出会按 `1s -> 3s -> 10s` 的指数退避自动重启（最多 3 次），无需人工介入。
- **健康窗口预算重置**：恢复后的 CPA 连续健康运行满 **5 分钟**后，恢复预算自动重置回 3 次，间歇性 OOM 或偶发退出不会累积为永久 `manual_intervention`。
- **`manual_intervention` 处理**：若连续快速崩溃耗尽预算，状态会进入 `manual_intervention` 并停止自动重启。请先在日志中确认底层原因（常见为内存不足、配置错误或端口/数据目录权限），解决后在 [运行状态（`/system/runtime`）](./runtime-status.md) 执行 `启动网关` 或 `重启网关` 恢复服务。

在「系统更新」执行自更新时，Trial 阶段对 Embedded 运行时增加就绪门禁：当托管运行时被管理且期望状态为 `running` 时，`cpamp-launcher` 会在提交新槽位前通过内部回环就绪检查验证 Embedded 运行时；就绪检查失败会自动回滚到上一可用槽位，而 External 模式、未配置托管运行时的安装与 `desired=stopped` 状态不会被阻塞。超大库或低内存宿主机的磁盘与内存建议见[硬件规格与内存护栏](../deployment/docker.md#硬件规格与内存护栏)。

## 排障时建议提供

反馈问题前，先在系统配置与 [运行状态（`/system/runtime`）](./runtime-status.md) 确认并记录：

- CPAMP 版本和运行模式（Embedded / External / Panel Lite）。
- CPA 版本与网关状态。
- 采集器状态、数据库状态与可用模型列表是否正常加载。
- 是否刚清理过登录存储或更换过地址。

再结合 [日志查看](./logs.md) 和 [请求监控](./monitoring.md) 提供同一时间段的脱敏证据。
