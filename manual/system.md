# 系统信息

系统信息页面用于确认当前面板连接到什么运行时、可用哪些模型，以及排障时应提供哪些基础信息。

日志内容请看 [日志查看](./logs.md)。请求、成本和账号状态请分别看 [请求监控](./monitoring.md)、[用量分析](./usage-analytics.md) 和 [凭证管理](./accounts.md)。

打开[系统信息演示](https://cpamp-demo.seakee.dev/v2/system)可以浏览虚构的连接状态、版本信息和可用模型列表。

## 主要内容

- **快速链接**：打开主仓库、Web UI 仓库和文档入口。
- **模型列表**：从当前连接读取可用模型，并按来源分组展示。
- **登录存储清理**：清除浏览器里保存的登录连接信息。
- **连接状态**：用于判断当前是否已经连接到可用 CPA 或 Manager Server。
- **系统更新**：在完整模式（Manager Server）下查看当前运行版本与底座版本、检查新版本，并按宿主机平台执行在线自更新或手动换包升级。

实际显示内容会随使用方式变化。CPAMP 轻量面板连接 CPA，完整模式连接 Manager Server；完整模式可以通过 Docker 或原生包安装。在线演示只显示虚构数据，不属于可连接真实服务的运行模式。

## 模型列表怎么用

模型列表适合回答两个问题：

1. 当前运行时能看到哪些模型。
2. 模型是来自哪个提供商或配置。

如果客户端请求某个模型失败，先在这里确认模型是否可见；如果不可见，再去 [AI 提供商](./ai-providers.md) 检查配置和模型规则。

模型可见不代表请求一定成功。认证、配额、上游状态和路由规则仍然可能导致请求失败。

## 清除登录存储

清除登录存储会删除浏览器里保存的面板连接信息，适合这些情况：

- 切换到另一个 CPAMP 或 CPA 地址。
- 管理员密钥变更后，浏览器一直使用旧连接。
- 本地开发或演示环境之间来回切换。

这不会删除服务器上的配置、认证文件、SQLite 数据或 CPA 配置。它只影响当前浏览器。

## 系统更新与平台边界

完整模式下的「系统管理 → 系统更新」通过 `update-index-v2.json` 发现新版本，并根据当前宿主机部署平台展示对应的更新能力：

- **Linux 部署（Docker `slim` / `full` 与 Linux Native）**：开放面板内一键在线 Ed25519 签名槽位自更新（匹配 `cpamp-slot_<tag>_linux_amd64.tar.gz` 或 `cpamp-slot_<tag>_linux_arm64.tar.gz`）以及在线 Managed CPA 运行时更新（包括 `:full` 切回内置基线与 `:slim` 基线演进）。
- **macOS 与 Windows Native（`darwin/{amd64,arm64}` 与 `windows/{amd64,arm64}`）**：在线签名槽位自更新与在线 Managed CPA 更新均不可用，内置 Managed CPA 在下一次整包升级前保持固定 `v8.1.12`。系统更新抽屉会自动匹配宿主机对应的原生包文件名（`cpamp-native-v2_<tag>_darwin_<arch>.tar.gz` 或 `cpamp-native-v2_<tag>_windows_<arch>.zip`）并提供直链下载，但抽屉内置的可复制终端命令与提示仍面向 Linux `systemd`（`cpampctl upgrade --home /opt/cpamp`）。macOS 与 Windows 运维人员请忽略该 Linux 命令，直接按照下方「原生包部署」与「更新 CPAMP」手册中的手动整包替换步骤操作：先停机、备份 `data/` 及任何自定义 `config.json` 或 macOS LaunchAgent plist（`~/Library/LaunchAgents/io.cpamp.native.plist`；`cpamp.env` 仅限 Linux），保留上述数据与自定义配置后替换二进制与控制脚本并重启。

完整升级与平台运维步骤见 [更新 CPAMP](../operations/update.md) 与 [原生包部署](../deployment/native.md)。

## 排障时建议提供

反馈问题前，先在系统信息页确认并记录：

- CPAMP 版本和运行模式。
- CPA 版本。
- 当前连接目标：CPA、Manager Server 或本地开发服务。
- 模型列表是否能正常加载。
- 是否刚清理过登录存储或更换过地址。

再结合 [日志查看](./logs.md) 和 [请求监控](./monitoring.md) 提供同一时间段的脱敏证据。
