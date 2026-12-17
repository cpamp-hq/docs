# 快速开始

先根据需求选择一条路线。两种模式都使用 CPAMP 界面，但安装方式和可用能力不同。

| 你的情况                                       | 推荐路线                                            |
| ---------------------------------------------- | --------------------------------------------------- |
| 已有 CPA，只想换一个更清晰的管理界面           | [CPAMP 轻量面板](#路线一-安装轻量面板)               |
| 需要请求历史、成本分析、账号巡检或自动化       | [CPAMP 完整模式](#路线二-安装完整模式)               |
| 想通过单文件脚本手动部署或从 1.x 受控升级      | [脚本手动部署与升级](../deployment/installer.md)     |
| 想交给 AI Agent（Claude Code / Codex 等）执行  | [AI Agent 部署与升级指南](../deployment/agent-playbook.md) |
| 还不确定                                       | 先看[如何选择面板](./choosing-a-panel.md)           |

## 路线一：安装轻量面板

适合已经运行 CPA、只想替换官方 Management Center 的用户。不需要额外服务、数据库或端口。

1. 在 CPA 配置中将 `panel-github-repository` 设为 `https://github.com/cpamp-hq/cpamp`。
2. 重启或重新加载 CPA。
3. 打开：

```text
http://<cpa-host>:8317/management.html
```

使用 CPA Management Key 登录。完整配置示例和更新方法见 [安装轻量面板](../deployment/cpa-panel.md)。

## 路线二：安装完整模式

v2 Beta 完整模式使用单一集成栈（`cpamp-launcher` 在内部统一监管 Runtime Supervisor、Manager、Ingress 与可选托管 CPA，对外只暴露 `18317` 端口与单一 `/data` 数据卷）。大多数环境建议使用 [v2 单镜像 Docker 部署](../deployment/docker.md)（支持 `linux/amd64` 与 `linux/arm64`）；不使用 Docker 时可使用 [原生包部署](../deployment/native.md)，覆盖 Linux（`amd64`/`arm64`，`linux/arm64` 自 `v2.0.0-beta.3+` 起支持）以及 macOS 与 Windows（`amd64`/`arm64`，自 `v2.0.0-beta.6+` 起支持）。从既有 1.x 升级不属于原地覆盖，请按[更新与升级](../operations/update.md)执行离线迁移。

Docker 单容器最短安装流程（当前 `v2` / `v2.0.0-beta.3+` 多架构镜像支持 `linux/amd64` 与 `linux/arm64` 并内置固定 CPA `v8.1.29`（历史 `v2.0.0-beta.3`–`v2.0.0-beta.7` 为 `v8.1.12`）；下方命令以已发布的 `v2.0.0-beta.1` Compose 文件为例，该历史版本仅支持 `linux/amd64` 且内置 CPA `v8.0.55`，部署新版时请改用对应版本的 `docker-compose.v2-embedded.yml`；如需 `slim` 镜像或宿主机单目录存储，见[脚本手动部署与升级](../deployment/installer.md)与[Docker 部署](../deployment/docker.md)）：

1. 下载锁定镜像摘要的 `docker-compose.v2-embedded.yml`，设置真实的 `CPAMP_PUBLIC_ORIGIN` 并启动容器（生产或跨网访问请先配好 TLS 反向代理并使用 `https://` Origin，见[反向代理](../deployment/reverse-proxy.md)；仅本机回环测试时可省略 `CPAMP_PUBLIC_ORIGIN`）：

```bash
curl -fsSLO https://github.com/cpamp-hq/cpamp/releases/download/v2.0.0-beta.1/docker-compose.v2-embedded.yml

CPAMP_PUBLIC_ORIGIN="https://cpamp.example.com" \
  docker compose -f docker-compose.v2-embedded.yml up -d
```

2. 在宿主机执行一次性授权命令 `initialize`，获取短期认领片段：

```bash
docker compose -f docker-compose.v2-embedded.yml exec -u 10002:10002 cpamp cpamp initialize
```

3. 将输出完整拼到 `CPAMP_PUBLIC_ORIGIN` 后在浏览器打开：

```text
https://cpamp.example.com/.well-known/cpamp-bootstrap/ui#handoff=...
```

4. 在浏览器向导中设置 **CPAMP Admin Key**，配置**控制入口前缀**与（Managed/Adopt 所需的）**推理前缀**（向导默认预填两套独立 16 位随机前缀而不再默认 `/console`，可各自自定义、重新随机或显式确认共用入口；External 只配置控制前缀），选择 **New Managed**、**Adopt** 或 **External** 并完成资格验证；New Managed 完成后请立即保存页面一次性展示的首把 **Client API Key**。
5. 初始化完成后，打开已提交的 `<CPAMP_PUBLIC_ORIGIN>/<control-prefix>` 并使用 Admin Key 登录。如果之后忘记接入前缀，可在宿主机只读查询：

```bash
docker compose -f docker-compose.v2-embedded.yml exec -u 10002:10002 cpamp cpamp access show
```

## 首次连接 CPA

在 `initialize` Handoff 向导中选择适合当前拓扑的模式完成 CPA 连接（v2 仅支持 CPA v8 主版本）：

1. **New Managed**：当前 `v2`（`v2.0.0-beta.3+`）`full` 镜像内置官方固定版本 `v8.1.29`（历史 `v2.0.0-beta.1` / `beta.2` 为 `v8.0.55`、`v2.0.0-beta.3`–`v2.0.0-beta.7` 为 `v8.1.12`；`slim` 镜像可在向导内下载或上传对应架构的固定版本产物），向导自动完成内部连接，无需手工填写 CPA 地址与 CPA Management Key。
2. **Adopt**：接管网络中已运行的 CPA v8（`network_existing`），在向导中提交目标地址与凭据并通过资格校验后导入托管。
3. **External**：连接外部独立运维的 CPA v8，在向导中填写外部 CPA 地址与 CPA Management Key 并通过 v8 资格校验；模型客户端仍直连外部 CPA 的真实地址。

## 如何确认安装成功

### 轻量面板

- 可以用 CPA Management Key 登录。
- Provider、凭证管理、OAuth、日志和插件等 CPA 管理功能可以正常读取。
- 页面地址仍然是 CPA 的 `:8317/management.html`。

### 完整模式

- 打开安装或升级时提交的控制入口前缀（先前已提交 `/console` 的旧实例继续使用 `/console`；若为旧 Managed 实例升级后缺少推理前缀，登录后先完成一次性推理前缀补全）并用 Admin Key 登录；`/management.html` 返回 404 属于预期。
- Managed 客户端请求发往 `<origin><inference-prefix>` + 协议路径（例如 OpenAI `<origin><inference-prefix>/v1`，Claude/Gemini `<origin><inference-prefix>`），External 客户端继续使用外部 CPA 的真实地址，均使用独立的 Client API Key，详情见[客户端接入](../gateway/clients.md)。
- 仪表盘显示 CPA 已连接。
- 发送一条真实请求后，请求监控出现记录。
- 用量分析可以看到对应的 Token 和成本估算。

如果完整模式能打开但没有请求数据，查看 [请求监控为空](../troubleshooting/request-monitoring.md)。

## 接下来做什么

- 添加模型服务：[AI 提供商](../manual/ai-providers.md)
- 登录或导入账号：[OAuth 登录](../manual/oauth.md)和[凭证管理](../manual/accounts.md)
- 配置客户端：[客户端接入](../gateway/clients.md)
- 更新和备份：[更新 CPAMP](../operations/update.md)和[备份与恢复](../operations/backup.md)
- 查看完整部署参数：[Docker 部署](../deployment/docker.md)或[原生包部署](../deployment/native.md)

## 1.x（升级前）

`bin/install-cpamp.sh` 始终只安装或维护 **1.x Stable**（面板入口为 `http://<host>:18317/management.html`），不会安装 v2 Beta，也不能把 1.x 数据迁移到 v2。如果你仍在维护 1.x Stable 或准备先整理 1.x 基线再升级，请参阅 [一键安装器（1.x Stable）](https://cpamp-docs.seakee.dev/deployment/installer.html)、[快速开始（1.x Stable）](https://cpamp-docs.seakee.dev/guide/getting-started.html) 与 [v2 升级指南](../operations/update.md)。
