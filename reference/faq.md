# 常见问题

CPAMP 通过 Manager Server 提供完整监控和分析能力，不支持旧 CPA-Manager 通过 External Usage Service 接入用量服务的工作流。

CPAMP 的统计和监控能力来自 Manager Server，浏览器入口按版本区分：

- **v2**：安装或升级时提交的**控制入口前缀（Control Base Path）**，例如 `https://<host>/<你的控制前缀>`（新安装默认预填 16 位加密随机前缀而不再使用固定 `/console`；此前已提交 `/console` 的旧实例继续保留 `/console`）。v2 不提供 `/management.html`，访问返回 404。
- **1.x 历史版本**：Manager Server 托管的面板，例如 `http://<host>:18317/management.html`。

```text
v2:           https://<host>/<control-prefix>   （安装或升级时提交；旧 /console 实例保持不变）
1.x Legacy:   http://<host>:18317/management.html
```

## 选择与安装

### 应该选择哪种使用方式？

| 目标                                         | 推荐模式                                     |
| -------------------------------------------- | -------------------------------------------- |
| 新部署，需要全部功能                         | CPAMP 完整模式（Docker，推荐）               |
| 请求监控、历史统计、模型价格、别名、导入导出 | CPAMP 完整模式                               |
| 不增加额外服务，用更清晰的界面替代官方 UI    | [CPAMP 轻量面板](../deployment/cpa-panel.md) |
| 不使用 Docker，但需要全部功能                | CPAMP 完整模式（原生包）                     |

CPAMP 轻量面板由 CPA 直接托管，是官方 Management Center 的增强替代 UI。它不配置 Manager Server，也不读取 Manager Server SQLite 数据。需要完整 CPAMP 能力时，使用 Docker 或原生包启动 Manager Server，并打开它的浏览器入口：v2 是安装或升级时提交的控制入口前缀（先前已提交 `/console` 的旧实例保持不变），1.x 历史版本是 `:18317/management.html`。

### 打开面板后应该访问哪个地址？

CPAMP 完整模式的入口取决于版本。

v2（公开 origin 下安装或升级时提交的控制前缀；新安装预填独立 16 位加密随机前缀，旧 `/console` 实例保持 `/console`）：

```text
https://<host>/<control-prefix>   （例如随机前缀或旧实例的 /console）
```

控制台和它的前端 API 一起移动：前端调用 `<control-prefix>/api/v2/*`。Managed（New Managed / Adopt / Upgrade Managed）模型客户端另需使用独立提交的 `<inference-prefix>`（或显式勾选共用后的同一前缀）拼接协议路径；External 模式客户端继续直连外部 CPA 的真实地址。v2 不提供 `/management.html`，访问该路径返回 404。

1.x Stable（Manager Server 托管的面板）：

```text
http://<host>:18317/management.html
```

CPAMP 轻量面板由 CPA 托管，通常从 CPA 端口访问：

```text
http://<cpa-host>:8317/management.html
```

如果你看到登录页而不是 setup，说明 Manager Server 已经配置过。请使用 CPAMP 管理员密钥登录。

### Full Docker 打开的是登录页，不是 setup

说明 Manager Server 已经配置过。

请使用 CPAMP 管理员密钥：

```text
cpamp_...
```

不要在 CPAMP 登录表单中使用 CPA Management Key。如果管理员密钥丢失，阅读 [重置管理员密钥](../operations/reset-admin-key.md)。

### setup 默认 CPA 地址不符合环境

setup 表单中的默认 CPA 地址可能来自前端构建配置。

修复方式：

```text
1. 手动填写正确的 CPA 地址。
2. 使用 VITE_DEFAULT_CPA_BASE_URL=<your-cpa-url> 重新构建面板。
```

Docker Desktop 访问宿主机 CPA 常用：

```text
http://host.docker.internal:8317
```

同一个 Compose 网络常用：

```text
http://cli-proxy-api:8317
```

Linux 宿主机 CPA + Docker CPAMP 需要加 `--add-host=host.docker.internal:host-gateway`。详情见 [Docker 部署](../deployment/docker.md)。

### 容器无法连接宿主机 CPA

Docker 容器里的 `127.0.0.1` 指容器自身。

如果 CPA 跑在 Linux 宿主机且使用 **1.x Stable** 的 CPAMP Docker 部署，可用下方示例。v2 应按 [v2 单镜像部署](../deployment/docker.md)配置 External 模式，不要只改下方示例的镜像标签：

```bash
docker run -d \
  --name cpa-manager-plus \
  --restart unless-stopped \
  --add-host=host.docker.internal:host-gateway \
  -p 18317:18317 \
  -v cpa-manager-plus-data:/data \
  seakee/cpa-manager-plus:latest
```

然后使用：

```text
http://host.docker.internal:8317
```

在容器内测试：

```bash
docker exec -it cpa-manager-plus sh
wget -qO- http://host.docker.internal:8317/healthz
```

## 登录与密钥

### 管理员密钥和 CPA Management Key 有什么区别？

| 位置                                | 使用的密钥                                |
| ----------------------------------- | ----------------------------------------- |
| CPAMP Full Docker / 原生登录        | CPAMP 管理员密钥，通常以 `cpamp_...` 开头 |
| CPAMP 首次 setup 连接 CPA           | CPA Management Key                        |
| CPAMP 轻量面板登录                  | CPA Management Key                        |
| 普通模型 API 请求                   | 客户端 Client API Key（非 Admin / Management Key） |
| `GET /<inference-prefix>/v1/models`（或 1.x `/v1/models`） | 客户端 Client API Key |
| setup 后的 CPAMP Manager Server API | CPAMP 管理员密钥                          |

不要混用这些密钥。通过 setup 或面板保存的 CPA 连接会把 CPA Management Key 用 `data.key` 加密后写入 SQLite；一键安装器提供的 env/secret 只作为一次性导入输入，成功后也会写入 SQLite 并从最终运行配置移除。手工 env/secret 部署仍从部署环境读取密钥。CPAMP 轻量面板由浏览器持有 CPA Management Key。

### 忘记管理员密钥怎么办？

先停止 Manager Server 并备份数据目录，然后按 [重置管理员密钥](../operations/reset-admin-key.md) 执行。

### 启动或导入提示 CPA 连接记录冲突怎么办（1.x Stable）？

该提示表示连接解析器无法从 SQLite 中的历史记录安全得出唯一连接，通常是没有完整 authority 的 partial 记录彼此冲突。完整的 `manager_config_v1` 始终优先；它与过期的旧 `setup` 不一致时会保留 manager 并 canonicalize setup，不需要修复；完整且兼容的旧 setup 也可以补全 partial manager。若确实收到无法解析的冲突错误，先停止 Manager Server，确认正确的 CPA URL 与 CPA Management Key，然后显式修复：

```bash
cpa-manager-plus store-cpa-connection \
  --repair-conflict \
  --cpa-base-url '<cpa-url>' \
  --management-key-file '<key-file>' \
  --db-path '<usage.sqlite>' \
  --data-key-path '<data.key>'
```

修复会把两边记录统一为你提供的连接并加密存储，采集器设置与其他数据保持不变；随后正常启动即可。详见[备份与迁移](../operations/backup.md)。

### Manager Server 返回 401

setup 后，Manager Server 接口需要：

```text
Authorization: Bearer <CPAMP_ADMIN_KEY>
```

1.x 历史版本示例（v2 管理 API 位于已提交控制前缀下的 `<control-prefix>/api/v2/*`）：

```bash
curl -H "Authorization: Bearer <CPAMP_ADMIN_KEY>" \
  http://<cpamp-host>:18317/status
```

```bash
curl -H "Authorization: Bearer <CPAMP_ADMIN_KEY>" \
  http://<cpamp-host>:18317/v0/management/config
```

CPA Management Key 不能用于 CPAMP Manager Server-only API。

### 部署在 Cloudflare Access 等前置认证反代后无法加载接口（v2）

若 v2 部署在 Cloudflare Access 或类似同源前置认证反代后面，默认（`false`）情况下 Full Web 请求会以 `credentials: 'omit'` 发出，导致无法附带前置会话 Cookie 并可能触发 `redirect: 'error'` 报错。此时请在环境变量设置 `CPAMP_EDGE_AUTH_SAME_ORIGIN_COOKIES=true`（或在 `config.json` 中设置 `"edgeAuthSameOriginCookies": true`），重启 CPAMP 后**刷新浏览器页面**读取服务端注入的 `<meta>` 标签。开启后仍仅对精确同源请求附带 Cookie，且仍强制要求 CPAMP Admin Key（Bearer）认证；Manager 与 Ingress 都会在转发上游 CPA 前剥离 `Cookie`。详情见[前置认证反代与同源 Cookie 透传](../deployment/reverse-proxy.md#edge-auth-same-origin-cookies)。

## 请求监控

### 只改了 CPA Panel Repository，为什么监控为空？

修改 CPA panel repository 只会改变 CPA 托管的前端页面。

请求监控和历史统计需要 Manager Server。下面是 1.x 历史版本的 Docker 示例，入口是 `:18317/management.html`；v2 见 [v2 Docker 安装](../deployment/docker.md)，入口是安装或升级时提交的控制入口前缀（旧 `/console` 实例保持不变）：

```bash
docker run -d \
  --name cpa-manager-plus \
  --restart unless-stopped \
  -p 18317:18317 \
  -v cpa-manager-plus-data:/data \
  seakee/cpa-manager-plus:latest
```

打开：

```text
http://<host>:18317/management.html
```

setup 填写：

```text
CPAMP 管理员密钥
CPA URL
CPA Management Key
```

不要再寻找旧的 External Usage Service 配置项。

### 请求监控为空怎么办？

先按 [请求监控排障](../troubleshooting/request-monitoring.md) 检查 `/status`、采集器、用量队列和保留时间。

常见原因：

```text
1. CPA 用量发布没启用
2. Manager Server 没配置完成
3. CPA URL 从 Manager Server 所在网络看不可达
4. CPA Management Key 错误
5. CPA 版本过旧
6. 采集模式和网络路径不匹配
7. 多个 Manager Server 消费同一个 CPA 用量队列
8. Manager Server 停机超过 CPA 队列保留时间
9. 轮询间隔长于队列保留窗口
```

检查 CPA 用量发布：

```yaml
usage-statistics-enabled: true
```

或通过 CPA Management API 启用：

```bash
curl -X PUT \
  -H "Authorization: Bearer <CPA_MANAGEMENT_KEY>" \
  -H "Content-Type: application/json" \
  -d '{"value":true}' \
  http://<cpa-address>:8317/v0/management/usage-statistics-enabled
```

检查 1.x 历史版本 Manager Server 状态（v2 请在控制台系统运行状态页或 `<control-prefix>/api/v2/*` 查看）：

```bash
curl -H "Authorization: Bearer <CPAMP_ADMIN_KEY>" \
  http://<cpamp-host>:18317/status
```

重点字段：

```text
events
collector.lastConsumedAt
collector.lastInsertedAt
collector.lastError
collector.totalInserted
```

如果 `collector.lastConsumedAt` 为空，说明 Manager Server 没消费到事件。检查 CPA URL、Management API、CPA 版本、用量发布和采集器错误。

如果 `collector.lastConsumedAt` 变化但 `collector.lastInsertedAt` 不变，说明 SQLite 写入失败。检查磁盘空间、权限和 `/data` 挂载。

如果两者都变化且 `events` 增长但页面为空，检查浏览器筛选条件、时间范围、硬刷新页面，并验证 `/v0/management/usage`（v2 见[运行状态](../manual/runtime-status.md)）。

### `unsupported RESP prefix 'H'` 是什么？

通常表示 RESP 采集器连到了 HTTP 端点。

RESP 模式必须直连 CPA API 端口，不能穿过普通 HTTP 反代。推荐修复：

```text
USAGE_COLLECTOR_MODE=auto
```

1.x 历史版本可使用 CPA `v6.10.8+` 的 HTTP 用量队列或 1.x 历史推荐的 CPA `v7.1.39+`；v2 仅支持 CPA v8（当前 `v2` Embedded 固定 `v8.1.29`，历史 `v2.0.0-beta.1` / `beta.2` 为 `v8.0.55`、`v2.0.0-beta.3`–`v2.0.0-beta.7` 为 `v8.1.12`；External 要求 CPA v8 且最低 `v8.0.55` 并通过真实资格检查，拒绝 `< 8` 与 `9+` 且不承诺未来主版本）。

如果必须使用 RESP，CPA URL 应该是直连地址：

```text
http://cli-proxy-api:8317
```

不要使用公网 HTTPS 反代域名。

### HTTP 反向代理能代理 RESP 吗？

不能。RESP Pub/Sub 和 RESP pop 需要直接连接 CPA API 端口。HTTP queue 可以经过 HTTP proxy。

同域名部署时，阅读 [反向代理](../deployment/reverse-proxy.md)。以下 1.x 历史版本路径分流不适用于 v2（v2 单镜像在 `18317` 统一承接 `<control-prefix>` 与 Managed `<inference-prefix>`，反代须原样透传带前缀路径、不能二次剥离，External 模型流量则仍走外部 CPA 真实地址）：

```text
/management.html        -> CPAMP
/usage-service/*        -> CPAMP
/v0/management/*        -> CPAMP
/v1/*                   -> CPA
/backend-api/codex/*    -> CPA
OAuth callbacks         -> CPA
Fallback routes          -> CPA
```

CPAMP 管理路径使用 CPAMP 管理员密钥；`/v1/*` 使用普通 API 密钥。

### 停机期间的用量为什么无法恢复？

CPA 用量队列是内存队列，保留时间有限。

默认：

```text
60 seconds
```

最大：

```text
3600 seconds
```

如果 Manager Server 停机超过保留窗口，通常无法从 CPA 恢复那段时间的数据。请保持 Manager Server 持续运行。

### `/models` 返回 428 或 503

1.x Stable：`/models` 与 `/v1/models` 由 Manager Server 兼容代理，尚未完成 setup（没有可用的用量服务配置）时返回 `428 Precondition Required`，响应体为 `usage service is not configured`。打开：

```text
http://<cpamp-host>:18317/management.html
```

先完成 setup。`412` 不是这条路径的状态码。

v2：在安装未完成或旧 Managed 实例尚未完成一次性推理前缀补全时，公开 Ingress 保持故障关闭并返回 `503 gateway pending configuration`。完成配置与补全后，无前缀的 `/v1/models` 在 Managed v2 下返回 `404`（不会回退到根路径），模型客户端必须访问 `<inference-prefix>/v1/models` 等带前缀路径（若网关尚未放行也返回 `503`；放行后去掉一次 `<inference-prefix>` 转给 CPA，状态码由 CPA 决定）。External 模式下客户端直连外部 CPA 真实地址。`:18317/management.html` 在 v2 返回 404。

### v2 密钥创建失败或结果未知时可以直接再新建或重发吗？

不要重复新建，也不要盲目重发 `PUT`。v2 只有在“Manager 加密持久化 + CPA 写入 + 真实客户端认证探测”全部通过后才算生效；若发生写入失败（`not_applied`）或超时/结果未知（`effect_unknown`），刷新页面或重启 Manager 会依据原请求 ID 恢复既有规范记录与操作日志——失败状态请对该既有密钥点“重试网关激活”，未知状态请先执行只读“核对激活状态”。其余规则（多密钥无 128 上限、最后一把保护、on-demand 复制与 External rebind）见 [客户端接入](../gateway/clients.md)。

## 数据与备份

### Docker 重建后数据没了

通常是 `/data` 没挂载，或 CPAMP 启动时使用了错误的空目录或卷。

正确（1.x 历史版本示例；v2 单镜像使用 `-v cpamp-data:/data`）：

```bash
-v cpa-manager-plus-data:/data
```

错误（未挂载 `/data` 且使用浮动标签 `:latest`）：

```bash
docker run seakee/cpa-manager-plus:latest
```

v2 生产部署建议使用固定版本和摘要（例如 `seakee/cpamp:2.0.0-full@sha256:...`；注：`v2.0.0-beta.1` / `beta.2` 为 `linux/amd64` 单架构并内置 CPA `v8.0.55`，`v2.0.0-beta.3+` 起发布 `linux/amd64` + `linux/arm64` 多架构 Index 摘要并内置 CPA `v8.1.29`（`v2.0.0-beta.3`–`v2.0.0-beta.7` 为 `v8.1.12`）），而不是未固定的浮动标签（如 `:latest`、`:full`、`:slim`）。默认将持久化卷 `cpamp-data` 挂载到 `/data`，也可选择[宿主目录存储](../deployment/host-bind-storage.md)。

区分版本与旧项目的 volume 命名：

```text
旧 CPA-Manager 常见 volume:   cpa-manager-data
CPAMP 1.x Stable 示例 volume: cpa-manager-plus-data
CPAMP v2 单镜像 volume:   cpamp-data
```

要恢复同一 v2 实例，请核对实际挂载与备份，勿误用新建空卷。不要将任何 1.x 数据卷直接挂到 v2；请按[升级文档](../operations/update.md)迁移。

### 为什么备份需要 data.key？

备份完整数据目录：

```text
usage.sqlite
usage.sqlite-wal
usage.sqlite-shm
data.key
```

通过 setup 或面板保存的 CPA 连接会把 CPA Management Key 用 `data.key` 加密后写入 SQLite。丢失 `data.key` 后，已加密的 CPA Management Key 无法恢复，只能重新保存 CPA 连接。

一键安装器成功导入后，CPA Management Key 位于 SQLite 的加密配置中，`data.key` 与 SQLite 必须成对备份；安装器临时的 `secrets/cpa-management-key` 通常会被删除，但升级失败或跳过执行时可能仍需保留以便重试。手工 env/secret 部署则仍需备份对应的 secret 文件和数据目录。

### CPAMP 会上传数据吗？

不会回传遥测。CPAMP 不包含分析 SDK，也不需要云账号。默认只连接你配置的 CPA 网关；模型价格同步、OAuth、提供商检查等可选功能只会在你明确配置或触发时访问对应外部服务。

### v2 升级提示权限/锁错误或 `upgrade_cpa_import_verify_failed` 怎么办？

- **区分真实锁竞争与权限/符号链接错误**：仅 `upgrade_store_locked`、`upgrade_target_locked`、`upgrade_source_busy`、`upgrade_cpa_source_locked` 代表真实 `flock` 占锁（需停止源/目标 Manager 或托管 CPA）；`upgrade_store_permission_denied`、`upgrade_store_lock_invalid`、`upgrade_store_lock_failed`（以及来源侧 `upgrade_source_unreadable` / `upgrade_source_symlinked` / `upgrade_source_lock_unavailable`）代表权限、符号链接或只读挂载问题，切勿删除锁文件或破坏 `/data` 的 `01771`（`0:10002`）权限。
- **`cpa-import` 血统校验与 Beta.1/Beta.2 恢复**：当前 v2（对齐 CPA `v8.1.29`）通过按项 `AdoptionSummary` 检查点在重试时跳过已结算凭据；若出现 `upgrade_cpa_import_verify_failed`（`destination_refresh_token_diverged` / `verify_mismatch`）或 `upgrade_cpa_import_credential_conflict`（`identity_conflict`），系统会故障关闭且不会盲目覆盖，需先核查或重新授权受影响凭据。如果此前在 `v2.0.0-beta.1` / `beta.2` 升级中曾在轮换 OAuth `refresh_token` 后失败，请使用显式回滚（如 `bin/upgrade-cpamp-v2.sh --state-dir <state-dir> --rollback` 或 `cpampctl migrate-from-v1 --rollback`）保留原 1.x 数据并从修复版本干净重建目标，见[跨 UID 锁、血统校验与大库快照预算](../operations/update.md#cross-uid-lock-and-ownership)。
- **大库快照预算**：数百 MB `usage.sqlite` 的升级核验快照按 `32 MiB/s` 最高缩放至 `20s`（对齐前端 `25s` 轮询超时），并在数据库与 `-wal`/`-shm`/`-journal` 身份不变时复用已核验快照，见[大库升级快照预算](../operations/update.md#large-db-snapshot-budget)。

## 面板与版本

### CPAMP 轻量面板缺少监控或模型价格

这是预期行为。

CPAMP 轻量面板不使用 Manager Server 分析能力，也不能挂接独立 Manager Server。需要监控、仪表盘、模型价格、API 密钥别名、用量导入导出和服务端巡检时，请打开完整模式入口：

```text
v2:           https://<cpamp-host>/<control-prefix>   （安装或升级时提交；旧 /console 实例保持不变）
1.x Stable:   http://<cpamp-host>:18317/management.html
```

### CPA 面板仍显示旧面板

确认 CPA 配置指向本项目：

```yaml
remote-management:
  panel-github-repository: 'https://github.com/cpamp-hq/cpamp'
```

如果新面板仍未加载，清理 CPA 缓存的面板文件，然后重新载入或重启 CPA：

```bash
rm static/management.html
```

如果开启了 `Disable Panel Auto Updates`，CPA 只有在缓存文件不存在时才会重新下载面板。

### release 里的 management.html 是什么？

`management.html` 是 release 包中的单文件管理面板，作为 CPAMP 轻量面板由 CPA 加载；每个 v2 正式与预发布版本均附带该文件。1.x 历史版本的 Manager Server 会托管它，入口是 `:18317/management.html`；v2 的完整模式改用安装或升级时提交的控制入口前缀（此前已提交 `/console` 的旧实例保持不变），不提供 `/management.html`（返回 404）。在线文档仍通过 GitHub Pages 访问，不随安装包分发。

### 在线演示站会连接真实后端吗？

不会。在线演示使用前端 mock 数据，不需要 CPA、Manager Server、CPA Management Key、Token 或 SQLite。
