---
title: CPAMP 轻量面板
description: 不部署 Manager Server，直接让 CPA 在 8317 端口托管 CPAMP，作为官方 Management Center 的轻量增强替代 WebUI。
---

# CPAMP 轻量面板

CPAMP 轻量面板由 CPA 直接托管，用 CPAMP 的界面替换官方 Management Center。它不需要 Manager Server、SQLite、额外容器或新的端口，适合希望保持轻量部署但更换管理 UI 的用户。

## 最短安装流程

- **自动跟踪 `releases/latest`（推荐，`v2.0.0` GA 起指向 v2）**：
  1. 在 CPA `config.yaml` 中设置 `panel-github-repository`。
  2. 确认未关闭管理面板。
  3. 重启或重载 CPA。
  4. 打开 `http://<cpa-host>:8317/management.html`。
  5. 输入 CPA 管理密钥登录。
- **手动固定版本（如特定 `v2.0.0` 发行版或预发布验证）**：需从目标 Release 手动下载 `management.html`、在 `config.yaml` 中设置 `disable-auto-update-panel: true` 并放入 `static/management.html`，见下文 [手动安装指定版本轻量面板](#手动安装指定版本轻量面板)。

下方先列出 CPA 面板托管的基础配置与缓存机制，随后说明手动固定指定版本面板的步骤。

```text
浏览器
  -> CPA :8317/management.html
      -> CPAMP 单文件面板
      -> CPA Management API
```

## 适合什么场景

- 已经运行 CPA / CLIProxyAPI。
- 不喜欢官方面板的界面或信息组织。
- 希望继续只维护一个 CPA 进程和一个管理端口。
- 主要管理 Provider、凭证与账号状态、OAuth、API Key、日志、插件和配置。
- 暂时不需要持久化请求历史、成本分析或服务端自动化。

## 前置条件

- 1.x 历史面板保留原 CPA 历史兼容范围；v2 仅支持 CPA v8（拒绝低于 v8 的版本与 9+，也不承诺未来主版本）：当前 `v2` 轻量面板按固定官方 CPA `v8.1.29` 验收（历史 `v2.0.0-beta.1` / `beta.2` 为 `v8.0.55`、`v2.0.0-beta.3`–`v2.0.0-beta.7` 为 `v8.1.12`），External 完整模式要求 CPA v8 且最低为 `v8.0.55` 并通过真实资格检查。插件页面兼容与 CPA `v8.1.29` 插件管理路由见[插件管理](../manual/plugins.md#cpa-v8-1-29-插件管理路由发现)。
- CPA 必须配置 `remote-management.secret-key`，否则 Management API 和面板无法使用。
- `remote-management.disable-control-panel` 必须为 `false`。
- CPA 需要能够访问 GitHub Release，或通过它已经配置的代理下载 `management.html`。
- CPA v8 可用：详见下文「v2 与轻量面板的连续性」。

## 配置 CPA（基础配置与 GA 自动更新基线）

编辑 CPA `config.yaml`（`disable-auto-update-panel: false` 会让 CPA 自动拉取 `releases/latest` 的最新正式版 `management.html`；若要手动固定特定版本或预发布版本，请按后文改为 `disable-auto-update-panel: true`）：

以下手工配置/缓存步骤仅适用于操作者独立运行的 CPA，不适用于 CPAMP Managed Runtime。不要手工编辑 `/data/runtime/gateway/config.yaml` 或 `/data/runtime/supervisor/destination/` 内受管文件：存在 bootstrap 标记时，launcher 会将 Gateway seed 配置逐字节比对，修改后拒绝启动；Supervisor 也校验目标持久化记录。Managed 配置请使用控制台支持的操作或导入/切换流程。

```yaml
remote-management:
  # 安全默认值。只有需要从非 localhost 访问时才改为 true。
  allow-remote: false

  # CPA Management Key。不要把真实密钥提交到 Git。
  secret-key: 'replace-with-your-management-key'

  # 必须允许 CPA 托管管理面板。
  disable-control-panel: false

  # false 表示允许 CPA 定期检查并更新面板。
  disable-auto-update-panel: false

  # 让 CPA 从 CPAMP Release 下载 management.html。
  panel-github-repository: 'https://github.com/cpamp-hq/cpamp'
```

`allow-remote: true` 会开放远程 Management API。只在可信网络、VPN 或受保护的反向代理后使用，不要把管理端口和密钥暴露到不可信网络。

CPA v8 也读取新的配置布局：`config-version: 8` 加顶层 `management:`，字段与上面的 `remote-management` 相同。两种写法都已在 CPA v8 上验证。

## 启动和登录

1. 保存配置并重启或重载 CPA。
2. 打开：

```text
http://<cpa-host>:8317/management.html
```

3. 使用 CPA Management Key 登录。
4. 确认 Dashboard、配置中心、Provider、凭证管理、OAuth 和日志能够正常读取。

CPA 会从指定 GitHub 仓库的 `releases/latest`（最新的正式 Release，不含预发布）查找名为 `management.html` 的资源，并缓存为 CPA `config.yaml` 所在目录旁的 `static/management.html`（即 `config.yaml` 同级的 `static/` 文件夹；设置了 `MANAGEMENT_STATIC_PATH` 或 `WRITABLE_PATH` 时以它们为准）。

## 更新与缓存

当 `disable-auto-update-panel: false` 时，CPA 会定期检查最新面板。升级后仍显示旧界面时：

1. 确认 `panel-github-repository` 仍指向 CPAMP。
2. 停止 CPA。
3. 删除 CPA `config.yaml` 同级 `static/` 文件夹中的面板缓存：

```bash
rm static/management.html
```

4. 重新启动 CPA 并访问 `/management.html`。

如果启用了 `disable-auto-update-panel: true`，CPA 只会在缓存文件不存在时下载面板，不会定期自动更新。

## v2 与轻量面板的连续性

以下是 CPAMP v2 对轻量面板的发布约定：

- **`releases/latest` 指向 v2 GA。** 自 `v2.0.0` GA 起，配置了 `panel-github-repository: 'https://github.com/cpamp-hq/cpamp'` 且启用自动更新的 CPA 会从 `releases/latest` 下载单文件 `management.html`。
- **每个正式与预发布均附带 `management.html`。** 每个 Release 附带单文件 `management.html`（`npm run build:panel` 的产物，不引用任何 `assets/` 资源）。
- **管理接口已迁至 `/v8/management`。** 自 `v2.0.0-rc.1` 起内置管理调用已迁至 `/v8/management/*`（仅对早期 v8 External 保留受限 `/v0/management/*` 回退）；历史 `v2.0.0-beta.1`–`beta.7` 仍使用 `/v0/management`。
- **发布前验收。** `bin/ci/panel-lite-cpa-v8.mjs` 在固定版本的 CPA v8 上验证：CPA 取得的 `static/management.html` 与构建产物逐字节一致，`/management.html` 返回 200，用 Management Key 鉴权 `/v8/management/config` 并通过 `PUT /v8/management/config/routing/retry/request-retry` 写入 `config.yaml` 且重启后保持（面板对旧版服务保留受限 `404`/`405` 回退至 `/v0/management`），`disable-control-panel: true` 时 `/management.html` 返回 404。

### 手动安装指定版本轻量面板

CPA 的 `panel-github-repository` 自动更新入口面向 `releases/latest`，不用于选择特定 Tag 或预发布。不要把 Tag URL 填入该字段来切换版本：

- **`api.github.com` 形式**：地址如果不以 `/releases/latest` 结尾，CPA 会追加该后缀；因此 `.../releases/tags/<tag>` 会变成 `.../releases/tags/<tag>/releases/latest`，而不是获取指定预发布。
- **浏览器形式**：`github.com/<owner>/<repo>/releases/tag/<tag>` 只取前两段，解析为仓库的 `repos/<owner>/<repo>/releases/latest`（自 `v2.0.0` GA 起指向最新 v2 正式版），不会选中网页 Tag。
- **获取失败的备用来源**：如果下载失败且本地没有缓存文件，CPA 会尝试安装来自 `cpamc.router-for.me` 的上游备用面板；它不是所选版本/Tag 的 CPAMP 文件。不能把能够打开 `/management.html` 本身视为已安装目标版本/Tag。

要手动安装指定版本面板，手动放置文件，并保留下述缓存位置与自动更新设置：

1. 从目标 GitHub Release 页面下载 `management.html`，并核对同版 `checksums.txt`。最新正式版（`v2.0.0` GA 起为 v2）地址为 `https://github.com/cpamp-hq/cpamp/releases/latest/download/management.html`；指定版本模板为 `https://github.com/cpamp-hq/cpamp/releases/download/<tag>/management.html`（例如 `v2.0.0`）。
2. 在 CPA `config.yaml` 中设置 `disable-auto-update-panel: true`。否则 CPA 会用 `releases/latest` 的最新面板覆盖手动放置的文件。
3. 停止 CPA，把文件复制为 CPA `config.yaml` 同级 `static/` 文件夹中的 `management.html`，再启动 CPA。
4. 打开 `http://<cpa-host>:8317/management.html`，使用 CPA Management Key 登录。

回到 1.x 面板：从 `https://github.com/cpamp-hq/cpamp/releases` 选择目标 `v1.14.x` 标签手动下载 `management.html`，放入 `static/management.html` 并保持 `disable-auto-update-panel: true`，再重启 CPA（切勿改回 `false`，否则 CPA 会从 `releases/latest` 重新下载 v2 面板覆盖）。

External 完整模式不是这个无后端的轻量面板：它需要 Manager，并由操作者独立运行、升级及备份外部 CPA；CPAMP 不接管其宿主机生命周期，见 [运行模型](../guide/runtime-model.md)。v2 Embedded 则通过固定摘要的 `seakee/cpamp` 单镜像（`slim` 或 `full` 变体，见 [v2 Docker 安装](./docker.md)）交付完整控制台，只复制 `management.html` 不会升级 Full Web。项目当前 MIT、官方 CPA MIT 与镜像第三方声明的核验路径见 [发布与许可证](../reference/releases.md)。


## 轻量面板支持什么

| 能力                                       | CPAMP 轻量面板                  |
| ------------------------------------------ | ------------------------------- |
| CPA 配置、Provider、凭证管理、OAuth 和日志 | 支持                            |
| API Key、模型别名、优先级和插件管理        | 支持，取决于 CPA API 与插件路径 |
| 浏览器本地账号检查                         | 支持页面提供的本地能力          |
| SQLite 请求历史与请求监控                  | 不支持                          |
| 用量与成本分析、模型价格、API Key 别名     | 不支持                          |
| 服务端账号巡检、配额冷却和账号处理队列     | 不支持                          |
| 完整模式的备份、迁移和维护工具             | 不支持                          |

轻量面板不会连接或读取独立运行的 Manager Server。启动 Manager Server 不会让 `:8317/management.html` 自动获得完整能力。

## 升级到 CPAMP 完整模式

当你需要请求历史、成本分析或服务端自动化时：

1. 按 [v2 Docker 安装](./docker.md) 或 [六平台原生包（Linux / macOS / Windows）](./native.md) 启动 v2 服务。
2. 通过 `initialize` Handoff 打开浏览器完成首次向导，或访问安装时提交的完整控制台地址（`http://<cpamp-host>:18317<control-prefix>`）并用 CPAMP 管理员密钥登录；新安装不固定使用 `/console`。
3. 在控制台核对 CPA 连接与请求采集状态。

Fresh 与从 1.x 升级完成的 v2 完整控制台都位于向导或 `upgrade verify` 提交的管理前缀，不在 `/management.html` 或 `/` 提供兼容入口。既有 v2 实例保留已经提交的管理前缀。健康检查 `/health` 及边缘拒绝路由规则见 [运行模型](../guide/runtime-model.md)。CPA `:8317` 上的轻量面板仍可保留，不要与 CPAMP 完整控制台混用。

## 常见问题

- 打不开面板：确认 `secret-key` 非空且 `disable-control-panel` 为 `false`。
- 仍显示官方面板：检查 `panel-github-repository` 拼写并清理缓存。
- 远程访问返回拒绝：检查 `allow-remote`、防火墙和反向代理。
- 手动安装指定版本面板后又被覆盖回最新版：确认 `disable-auto-update-panel: true`；否则 CPA 会用 `releases/latest` 的面板覆盖手动放置的文件。
- 没有请求监控：这是轻量模式的预期行为；使用 Manager Server 面板。

## 1.x 历史版本（升级前）

1.x 轻量面板与 1.x 完整模式（`:18317/management.html`）的说明见 1.x 历史版本文档：[CPAMP 轻量面板（1.x 历史版本）](https://cpamp-docs.seakee.dev/v1/deployment/cpa-panel.html)。
