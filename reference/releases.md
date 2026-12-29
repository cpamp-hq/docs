# 版本说明

查看新版本时，重点关注三件事：新增了什么、是否有不兼容变化、升级前是否需要额外备份或配置调整。

## 查看最新版本

- [GitHub Releases（1.x 请手动选择 `v1.14.x` 版本标签）](https://github.com/cpamp-hq/cpamp/releases)：`releases/latest` 在 v2 GA 后指向 v2，1.x 用户请从全部版本列表中选择目标 `v1.14.x` 标签。

每个 Release 会列出主要功能、修复、下载文件和必要的升级说明。

## 版本通道与镜像标签

1.x（`maint/1.14`）已进入历史维护分支，自 `v2.0.0` GA 起提供 **90 天有限维护窗口**，主线版本已切换至 **CPAMP v2**（[v2 文档](https://cpamp-docs.seakee.dev/) · [v2 升级指南](https://cpamp-docs.seakee.dev/operations/update.html)）。Docker Hub `seakee/cpa-manager-plus` 的 1.x 维护标签如下：

| 标签 | 指向 |
| --- | --- |
| `1` | 最新的 1.x 维护补丁版本 |
| `1.14` | 最新的 1.14.x 维护补丁版本 |
| `latest` | 保持冻结在 1.x，不会被 v2 覆盖 |
| `1.14.10`、`v1.14.10` | 该确切版本，两种写法都可用 |
| `preview` | 预览构建，不用于生产 |

`:1` 与 `:1.14` 跟踪 1.x 维护补丁；`seakee/cpa-manager-plus:latest` 保持冻结在 1.x，不会被 v2 覆盖。生产环境请固定确切版本，避免重启后未经确认就换镜像。v2 GA 发布后，新部署请使用 `seakee/cpamp` / `ghcr.io/cpamp-hq/cpamp`（`:latest` / `:slim` / `:full` / `:2` / `:2.0`）。

v2 文档已迁至根路径 https://cpamp-docs.seakee.dev/ ；本归档文档位于 https://cpamp-docs.seakee.dev/v1/ 。1.x 应用内更新仅读取 1.x 索引，不会自动跨主版本升级到 v2；迁移至 v2 请遵循[v2 升级指南](https://cpamp-docs.seakee.dev/operations/update.html)。

## 上游 CPA `/v0/management` 移除兼容说明（2027-01-01 UTC）

- **上游移除计划**：上游 CLIProxyAPI 已宣布将于 **2027-01-01 00:00 UTC** 移除内置 `/v0/management/*` 管理端点，并由 `/v8/management/*` 替代。
- **1.x 历史版本范围**：**CPAMP 1.x**（`maint/1.14`，自 `v2.0.0` GA 起 90 天有限维护）继续使用 `/v0/management/*`，不会移植到 `/v8/management/*`。
- **1.x 部署应对方式**：在将 CPA 升级至 **2027-01-01 UTC** 节点之后的版本前，请继续使用仍提供 `/v0/management/*` 的 CPA 版本，或按 [v2 升级指南](https://cpamp-docs.seakee.dev/operations/update.html)迁移至 **CPAMP v2**（参见 [CPAMP v2 文档](https://cpamp-docs.seakee.dev/)），v2 已将管理调用迁移至 `/v8/management/*`。

## 升级前

1. 阅读目标版本的 Upgrade Notes。
2. 确认当前使用的是轻量面板、Docker 完整模式还是原生包。
3. 完整模式先备份 SQLite、`data.key` 和安装目录中的 secret。
4. 再按[更新 CPAMP](../operations/update.md)执行对应步骤。

轻量面板通常由 CPA 自动检查新的 `management.html`。如果升级后仍显示旧界面，查看[轻量面板更新与缓存](../deployment/cpa-panel.md#更新与缓存)。

## 遇到问题

- 更新后无法登录：[重置管理员密钥](../operations/reset-admin-key.md)
- 更新后监控为空：[请求监控没有数据](../troubleshooting/request-monitoring.md)
- 不确定数据文件位置：[配置与数据目录](../operations/configuration.md)
