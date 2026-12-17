# 版本说明

查看新版本时，重点关注三件事：新增了什么、是否有不兼容变化、升级前是否需要额外备份或配置调整。

## 查看最新版本

- [最新 GitHub Release](https://github.com/seakee/CPA-Manager-Plus/releases/latest)
- [全部历史版本](https://github.com/seakee/CPA-Manager-Plus/releases)

每个 Release 会列出主要功能、修复、下载文件和必要的升级说明。

## 版本通道与镜像标签

Stable 1.x 是唯一的生产发布通道。Docker Hub `seakee/cpa-manager-plus` 当前发布以下标签：

| 标签 | 指向 |
| --- | --- |
| `latest` | 最新的 Stable 版本 |
| `1.14` | 最新的 1.14.x 版本 |
| `1.14.10`、`v1.14.10` | 该确切版本，两种写法都可用 |
| `preview` | 预览构建，不用于生产 |

生产环境请固定确切版本，避免重启后未经确认就换镜像。`latest` 跟随每个 Stable 版本自动前移。

v2 属于预发布通道，文档位于 https://cpamp-docs.seakee.dev/next/，与本文档的 Stable 内容分开维护。`latest` 与应用内更新都不会提供 v2，因此除非主动切换通道，Stable 部署始终停留在 1.x。

## 上游 CPA `/v0/management` 移除兼容说明（2027-01-01 UTC）

- **上游移除计划**：上游 CLIProxyAPI 已宣布将于 **2027-01-01 00:00 UTC** 移除内置 `/v0/management/*` 管理端点，并由 `/v8/management/*` 替代。
- **1.x 稳定版范围**：**CPAMP 1.x Stable**（`maint/1.14`，仅维护）继续使用 `/v0/management/*`，不会移植到 `/v8/management/*`。
- **1.x 部署应对方式**：在将 CPA 升级至 **2027-01-01 UTC** 节点之后的版本前，请继续使用仍提供 `/v0/management/*` 的 CPA 版本，或规划迁移至 **CPAMP v2**（参见 [CPAMP v2 文档](https://cpamp-docs.seakee.dev/next/)），v2 已将管理调用迁移至 `/v8/management/*`。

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
