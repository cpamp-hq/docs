# 配置与数据目录

CPAMP 的核心数据都在本地。部署时先搞清楚三件事：SQLite 放在哪里，`data.key` 怎么保存，管理员密钥从哪里来。

## 关键文件

| 文件               | 说明                                                  |
| ------------------ | ----------------------------------------------------- |
| `usage.sqlite`     | SQLite 数据库，保存请求事件、配置、价格、别名等数据。 |
| `usage.sqlite-wal` | SQLite WAL 文件，存在时必须一起备份。                 |
| `usage.sqlite-shm` | SQLite SHM 文件，存在时必须一起备份。                 |
| `data.key`         | 数据密钥，用于加密写入 SQLite 的敏感配置。            |

Docker 默认路径：

```text
/data/usage.sqlite
/data/data.key
```

原生包默认路径：

```text
./data/usage.sqlite
./data/data.key
```

## v2 环境变量

优先使用 `CPAMP_CONFIG`、`CPAMP_ADMIN_KEY` / `CPAMP_ADMIN_KEY_FILE`、`CPAMP_DATA_KEY` / `CPAMP_DATA_KEY_FILE` / `CPAMP_DATA_KEY_PATH`、`CPAMP_PPROF_ADDR`、`CPAMP_UPDATE_INDEX_URL` 和 `CPAMP_PREFLIGHT_TIMEOUT`。对于这些已重命名的设置，v2 优先读取 `CPAMP_*`，仅在未设置对应新变量时回退读取 `CPA_MANAGER_*`。不需要同时维护两套变量；Fresh 实例仍在浏览器向导设置管理员密钥。

低内存或容器内存受限的 v2 部署由 `cpamp-launcher` 自动计算受管进程组的 `GOMEMLIMIT` 软预算（Embedded CPA 约 `40%`，经 `CPAMP_RUNTIME_CPA_GOMEMLIMIT` 传递；Manager Server `30%`；Runtime Supervisor 与 Ingress 各 `7%`）；如需指定上限，显式设置 `GOMEMLIMIT` 即可覆盖默认计算值。规格基线与恢复行为见 [Docker 部署](../deployment/docker.md#硬件规格与内存护栏)与[原生包部署](../deployment/native.md#硬件规格与内存护栏)。

原生 systemd 服务从 `/opt/cpamp/cpamp.env` 读取部署环境。Docker 宿主目录模式中的 `CPAMP_DATA_DIR` 是 **Compose 宿主路径**，容器内数据路径仍为 `/data`。见[宿主目录部署](../deployment/host-bind-storage.md)。

如果 CPAMP v2 前置了 Cloudflare Access 等同源认证反代，可设置 `CPAMP_EDGE_AUTH_SAME_ORIGIN_COOKIES=true`（或在 `config.json` 中设置 `"edgeAuthSameOriginCookies": true`，环境变量优先级更高；默认 `false`），重启后**刷新浏览器页面**使服务端注入的 `<meta>` 标签生效。该开关仅在精确同源请求附带前置会话 Cookie（默认 `credentials: 'omit'`），仍强制保留 `redirect: 'error'` 与 CPAMP Bearer/Admin Key 鉴权，且 Manager 与 Ingress 在转发上游 CPA 前均会剥离 `Cookie`；详情见[前置认证反代与同源 Cookie 透传](../deployment/reverse-proxy.md#edge-auth-same-origin-cookies)。

## 管理员密钥（1.x 历史版本启动环境变量）

以下 `CPA_MANAGER_ADMIN_KEY` / `CPA_MANAGER_ADMIN_KEY_FILE` 及首次启动在日志生成随机密钥的行为属于 **1.x 历史版本**兼容方式；**v2** 请使用宿主机命令 `cpamp initialize` 获取 Handoff 链接，并在浏览器向导中设置管理员密钥（见[v2 Docker 部署](../deployment/docker.md)）。

1.x Stable 完整 Docker / 原生 Manager Server 模式使用 `cpamp_...` 管理员密钥登录。

可通过以下方式配置：

| 变量                         | 说明                   |
| ---------------------------- | ---------------------- |
| `CPA_MANAGER_ADMIN_KEY`      | 直接传入管理员密钥。   |
| `CPA_MANAGER_ADMIN_KEY_FILE` | 从文件读取管理员密钥。 |

如果未配置，首次启动会生成随机管理员密钥并输出到日志。该值不会再次显示。

## CPA Management Key

CPA Management Key 用于访问 CPA 管理接口。

下文关于 `install-cpamp.sh` 一次性导入 `CPA_UPSTREAM_URL` / `CPA_MANAGEMENT_KEY` 及手动环境变量兼容方式的说明适用于 **1.x 历史版本**；**v2** 通过 `cpamp initialize` Handoff 在浏览器完成 New Managed、Adopt 或 External CPA 连接配置（从 1.x 迁移请见[更新与升级](./update.md)）。

它的保存位置取决于配置来源：

- 通过 setup 或面板保存的 CPA 连接，会使用 `data.key` 加密后写入 SQLite。
- 一键安装器接收的 `CPA_UPSTREAM_URL` 和 `CPA_MANAGEMENT_KEY` / `CPA_MANAGEMENT_KEY_FILE` 只作为一次性导入输入，成功后会使用 `data.key` 加密写入 SQLite，并删除临时 `secrets/cpa-management-key`。手动部署仍可使用这些环境变量作为运行时兼容方式，但不属于安装器的最终配置。

配置 API 只返回 `managementKeyConfigured` 状态，不返回可逆解密后的 CPA Management Key。CPAMP 服务端在代理请求时读取并解密该密钥，浏览器永不接触明文 CPA Management Key。已启用的插件页面与 Console 同源（Full Web 默认 `rememberPassword = false`，管理员密钥保存在内存中，仅在用户主动勾选记住登录时才会写入 `localStorage['cli-proxy-auth']`），因此只应启用可信插件；插件信任边界见[同源插件页面与信任边界](../manual/plugins.md#同源插件页面与信任边界)。

在 v2 Managed（内置 CPA）部署中，如需进行灾备恢复、排障、数据迁移或退出 CPAMP 托管，可在停机后通过离线 CLI 命令 `cpamp export-cpa-management-key` 安全导出内置 CPA Management Key，详见[导出 CPA Management Key](./export-cpa-management-key.md)。

连接记录的 authority 规则是：完整的 `manager_config_v1` 权威，并会覆盖过期的旧 `setup` 镜像；manager partial 而 setup 完整且兼容时，setup 可以补全 manager。没有完整 authority 且 partial 记录互相冲突时，服务端会拒绝猜测并要求使用 `store-cpa-connection --repair-conflict` 显式修复。

CPAMP 轻量面板由 CPA 托管，仍遵循 CPA 端口访问方式；它与 Manager Server 的服务端密钥存储是两条独立链路。

## 采集配置

采集传输方式按运行形态区分：

- **Embedded / Managed CPA（v2 默认托管形态）**：强制使用推送式 RESP `subscribe`（订阅后通过独立连接的 RESP `LPOP`/`RPOP` 回放积压记录，不会丢失订阅前的队列数据）。仅轮询相关的设置（`pollIntervalMs`、`popSide`、`tlsSkipVerify`）在配置中心界面隐藏/锁定；试图通过 API 将 Embedded 模式切离 `subscribe` 的请求会返回 `400`。
- **External CPA**：支持 `auto`（推荐默认）、`subscribe` 与 `http`。`auto` 优先 `subscribe`；遇到结构性不兼容（例如仅支持 HTTP 的反向代理）或在有界瞬时错误后立即回退 HTTP 轮询（认证被拒时零重试直接熔断，避免触发 CPA 封禁 IP）；随后按指数退避（`1m -> 30m`）周期性探测并自动升级回 `subscribe`。显式 `http` 会保持 HTTP 轮询。
- **Legacy（1.x）形态**：保留完整采集模式选择。

推荐使用：

```text
USAGE_COLLECTOR_MODE=auto
```

自动模式会依次尝试 RESP Pub/Sub、HTTP queue 和 RESP pop。

约束：

- RESP 连接必须直连 CPA API 端口，通常是 `8317`。
- HTTP queue 可以经过 HTTP proxy。
- `pollIntervalMs` 不应超过 CPA 用量队列保留时间。
- CPA retention 默认 60s，最大 3600s。
- 同一个 CPA queue 只应由一个 Manager Server 消费。
