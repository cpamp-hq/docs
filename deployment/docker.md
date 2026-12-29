# Docker 部署

## v2：单镜像安装

::: warning 请先区分版本通道
本节面向 v2 单镜像部署。下文原有的 1.x 单服务或独立 CPA Compose 示例仍属 **1.x 历史版本（`maint/1.14`）**说明；`bin/install-cpamp.sh` 也仅用于 1.x。切勿把 1.x 数据卷直接挂进 v2：从 1.x 升级默认运行与所选 v2 版本同版的 `bin/upgrade-cpamp-v2.sh`，再在浏览器完成升级向导，见[升级与回滚](../operations/update.md)。
:::

镜像使用 `seakee/cpamp` 或 `ghcr.io/cpamp-hq/cpamp`：其中 `:latest` / `:slim` / `:2` / `:2.0` / `:2.0.0` 指向不含内置 CPA 的 **`slim`** 变体，如需内置官方 CPA `v8.1.29` 请使用 **`:full`** 或 **`:2.0.0-full`**。当前 `v2`（`v2.0.0-beta.3+`）发布覆盖 **`linux/amd64` 与 `linux/arm64`** 的多架构 OCI Image Index 镜像（历史 `v2.0.0-beta.1` / `beta.2` 为 `linux/amd64` 单架构）。生产部署请固定已发布镜像的摘要。1.x 历史维护镜像保留在 `seakee/cpa-manager-plus`（及 `ghcr.io/seakee/cpa-manager-plus`）的 `:1` / `:1.14` / `:latest`，见[发布与镜像通道](../reference/releases.md)。

### 镜像构建目标：`full` 与 `slim`

根 `Dockerfile` 提供两个构建目标（共享完全一致的 `cpamp-launcher`、`cpamp-runtime-supervisor`、`cpamp` 与 `cpamp-ingress` 二进制）：

| 构建目标 | 内置组件 | 当前支持范围 |
| --- | --- | --- |
| `full`（当前 Compose 默认） | CPAMP 全套组件 + 官方固定版本 CPA `v8.1.29`（历史 `v2.0.0-beta.1` / `beta.2` 为 `v8.0.55`，`v2.0.0-beta.3`–`v2.0.0-beta.7` 为 `v8.1.12`） | 支持离线完成 **Fresh New / New Managed（新建托管 CPA）** 与 **External（连接外部 CPA）** |
| `slim` | 仅 CPAMP 组件（不含 `cli-proxy-api` 二进制） | 支持 **External**，也可在向导中准备固定版本 CPA（**Fresh New / Adopt** 在确认页，**Upgrade Managed** 在 `cpa_import` 步骤；支持官方 GitHub、CDN 前缀或浏览器上传，并校验 SHA-256 摘要） |

### 单容器运行或 Docker Compose 启动

v2 在单个容器内由 `cpamp-launcher` 统一拉起并监管 `Runtime Supervisor`（`127.0.0.1:9081`）、`Manager`（`127.0.0.1:18319`）、`Ingress`（对外 `0.0.0.0:18317`，控制口 `127.0.0.1:9082`）以及托管 `CPA`（`127.0.0.1:8317`），仅暴露单一端口 `18317` 与单一数据卷 `/data`：

**方式一：`docker run`**

```bash
docker build --target full \
  --build-arg VERSION=dev \
  --build-arg SOURCE_COMMIT="$(git rev-parse HEAD)" \
  -t cpamp:full-local .
docker run -d \
  --name cpamp \
  -p 18317:18317 \
  -v cpamp-data:/data \
  --stop-timeout 150 \
  -e CPAMP_PUBLIC_ORIGIN='https://cpamp.example.com' \
  cpamp:full-local
```

**方式二：`docker compose`**

```bash
export CPAMP_PUBLIC_ORIGIN='https://cpamp.example.com'
export VERSION=dev
export SOURCE_COMMIT="$(git rev-parse HEAD)"
docker compose config
docker compose up -d --build
```

请保持单容器拓扑边界：不要挂载 Docker socket、启用 `privileged`、使用 `network_mode: host` 或将内部回环端口发布到宿主机；禁止使用 `--pid=host`、`--pid=container:...`、`--init` 或在 Compose 中配置 `pid:` / `init: true`，且不要对 `/proc` 挂载 `hidepid`（`cpamp-launcher` 必须作为独立容器 PID 命名空间的 PID 1 运行并拥有未过滤的 `/proc` 视图，且容器内 UID `10001` 专供受管 CPA 进程使用）。备份时应完整保留 `/data` 挂载中的数据，详见[备份与恢复](../operations/backup.md)。可通过 `CPAMP_DRAIN_TIMEOUT`（默认 `90s`）调整停机排空超时，并必须满足 `--stop-timeout` / `stop_grace_period >= CPAMP_DRAIN_TIMEOUT + 60s`（默认 `150s`）。

### 硬件规格与内存护栏

`full` 与 `slim` 镜像共用同一套 `cpamp-launcher` 与运行栈；在 `full`（Embedded）模式下，单容器内同时运行 CPA Engine、Manager Server、Runtime Supervisor 与 Ingress，内存规划需按整套栈计算：

| 规模 | vCPU | 内存 | 说明 |
| --- | --- | --- | --- |
| **最低（个人 / 小规模）** | `1 vCPU` | `1 GiB RAM` | 强烈建议额外配置 **`1–2 GiB swap`**；`<= 1 GiB` 宿主机无 swap 时，上游 CPA 内存峰值可能触发 OOM kill |
| **推荐（生产 / 多账号 / 持续使用）** | `2 vCPU` | `2 GiB+ RAM` | 高并发或大型 SQLite 历史建议 `4 GiB RAM` |

磁盘建议使用 SSD：SQLite WAL 在用量与状态写入时使用 `synchronous=FULL`，磁盘延迟会直接影响写入吞吐。

内存护栏默认开启，通常无需手工调参：

- **自适应 `GOMEMLIMIT`**：在具有有限 cgroup v2/v1 内存上限的 Linux 容器中，或低内存宿主机（`<= 2 GiB`）上，`cpamp-launcher` 会为受管进程组自动计算默认 `GOMEMLIMIT` 软预算——Embedded CPA 约 `40%`（经 `CPAMP_RUNTIME_CPA_GOMEMLIMIT` 传给 CPA 的 `GOMEMLIMIT`）、Manager Server `30%`、Runtime Supervisor `7%`、Ingress `7%`，为操作系统、页缓存与 SQLite 预留余量。
- **显式覆盖**：若操作者显式设置 `GOMEMLIMIT`，`cpamp-launcher` 会保留该显式值而不再改写。
- **Embedded 运行时自动恢复**：Runtime Supervisor 对意外的 Embedded CPA 退出按 `1s -> 3s -> 10s` 指数退避重启（最多 3 次）；恢复后的 CPA 连续健康运行 **5 分钟**后，恢复预算自动重置回 3 次，间歇性 OOM 不会累积为永久 `manual_intervention`。若连续快速崩溃耗尽预算并进入 `manual_intervention`，在解决底层资源或配置问题后，可在运行时状态页执行 `启动网关` 或 `重启网关` 重新恢复。

详细的环境变量与界面说明见[配置与数据目录](../operations/configuration.md)与[系统信息](../manual/system.md)。

命名卷 `cpamp-data` 是默认存储。`/data` 目录采用 `0:10002` 与 sticky + 同组可写权限 `01771`（配合锁与 SQLite VFS 对既有文件剥离 `O_CREAT` 打开及升级 CLI 退出期属主保留），以兼容 Linux `fs.protected_regular=2` 跨 UID 访问，详见[跨 UID 容器锁说明](../operations/update.md#cross-uid-lock-and-ownership)。若需要在 Docker 宿主机上直接管理目录，请使用可选的 [Docker 宿主目录存储](./host-bind-storage.md)；后续命令都必须沿用该实例的 Compose 文件、项目与环境文件。

`/health` 在 v2 返回的 `service` 为 `"cpamp"`。健康探测不能代替下文的初始化和路由验证。

### 初始化与认领

配置实际外部访问 Origin。**生产或跨网访问应配置受控 TLS 反向代理并使用 `https://` Origin**（如 `https://cpamp.example.com`，请替换为你的真实域名并先配好反代与证书）；明文 `http://` 仅适用于本机或受控隔离测试网，切勿在不可信网络明文传输 Handoff、Admin Key 或 Client Key。若宿主机映射端口不同，请同步设置 `CPAMP_PUBLIC_PORT`。该地址不是 CPA 内部地址。

```bash
docker compose exec -T -u 10002:10002 cpamp cpamp initialize
# 若使用 docker run 启动：
# docker exec -u 10002:10002 cpamp cpamp initialize
```

`initialize` 是一次性宿主授权命令，输出形如 `/.well-known/cpamp-bootstrap/ui#handoff=...`（只包含认领片段，不向 URL 或日志输出 Admin Key、Client Key 或 CPA Management Key）。将**包含 `#handoff=...` 在内的完整输出**拼到 `CPAMP_PUBLIC_ORIGIN` 后在浏览器打开；该短时认领凭证不得贴入截图或日志。若需重发或恢复认领，先停写库进程，再执行 `docker compose run --rm --no-deps -u 10002:10002 --entrypoint cpamp cpamp initialize`，随后重新 `up -d`；禁止删库重来。

在浏览器中先设置并保存 CPAMP Admin Key，再完成访问前缀与安装模式配置（新安装不再使用固定的 `/console` 默认值）：

- **控制入口前缀（Control Base Path）**与 **Managed 推理前缀（Inference Base Path）**：向导默认分别预填互相独立的 **16 位加密随机前缀**（例如 `/<随机16字符>`），支持各自独立自定义或独立重新随机生成。默认推荐保持两套前缀独立，将控制台与模型流量隔离；若确需共用同一前缀，必须显式勾选“共用同一入口”确认项（共用模式下仅放行受支持的模型协议子路径，`/v0`、`/v8`、`/management.html`、健康检查与 OAuth 回调等仍保持阻断）。
- **安装模式**：v2 仅支持 **CPA v8 主版本**（`8.0.0` 起、含 8.x，拒绝 7.x 与 9+，不承诺未来主版本；当前 `v2` 内置官方固定版本 `v8.1.29`（历史 `v2.0.0-beta.1` / `beta.2` 为 `v8.0.55`，`v2.0.0-beta.3`–`v2.0.0-beta.7` 为 `v8.1.12`），这只是镜像自带版本，外部 CPA 与 1.x 托管迁移来源的最低要求仍为 CPA v8 `>= v8.0.55`）。选择 **New Managed**（新建托管 CPA；`slim` 镜像会在安装完成前先由向导准备固定版本 CPA 引擎）、**Adopt**（收纳迁移网络中既有的 CPA v8，即 `network_existing`；公开 Fresh 向导仍拒绝 `legacy_managed` 来源，1.x 托管 CPA 须走[升级脚本与升级向导](../operations/update.md)；`slim` 镜像同样会先由向导准备固定版本 CPA 引擎）或 **External**（连接独立维护的外部 CPA，`full` 与 `slim` 均支持）。**External 只设置控制前缀**，不分配推理前缀、也不能共享入口，客户端仍直接连接外部 CPA 的真实地址。Adopt / External 不是无条件成功路径：遇到向导提示的源配置、版本、凭据或证据拒绝时必须按提示修正或中止，不得手改安装记录绕过。External 要求外部 CPA 已是 CPA v8 并能提供 v8 配置文档，须通过真实资格检查，详见[运行时模型说明](../guide/runtime-model.md)。
- **既有的旧版 v2 实例**：先前版本已经提交过 `/console` 等控制前缀的实例，升级后会继续保留既有控制前缀；若是尚未设置推理前缀的旧 Managed 实例，管理员登录现有控制入口后会触发一次性推理前缀补全引导（可自定义/随机独立前缀，或显式勾选与控制入口共用），补全前网关保持关闭且不回退到根路径 `/` 或无前缀 `/v1`。访问前缀一经提交即固化保存在本地加密数据库，普通补丁更新会原样保留，不提供通用页面修改入口或环境变量覆盖。

New Managed 完成后会在完成页**一次性展示**安装生成的首把 Client Key（关闭或刷新向导后不再重发；密钥工作区及接入规则见[接入客户端](../gateway/clients.md)），随后应通过统一推理入口（例如 OpenAI 基础地址 `<origin><inference-prefix>/v1`，Claude/Gemini 原生基础地址 `<origin><inference-prefix>`）完成首次模型请求验证再接入业务流量。Admin Key、CPA Management Key 与 Client Key 职责严格分离，不可混用，也不要把明文密钥放入 URL 或日志。进程 `/health` 返回 200 不代表安装完成或网关已放行，必须以向导完成、前缀提交、路由校验与客户端实测为准。

安装向导完成后，后续登录直接打开同一公开 origin 下已提交的**控制入口前缀根路径**（例如 `https://cpamp.example.com/<你的控制前缀>`，无需添加 `/ui`；管理 API 位于 `<控制前缀>/api/v2/*`）。只有此前已提交 `/console` 的实例才继续使用 `/console`。v2 不提供 `/management.html`，访问返回 404；若前置了 Nginx/Caddy 等反向代理，必须完整透传带前缀路径且不要二次剥离前缀，并保留 SSE 与 WebSocket 支持，见[反向代理](./reverse-proxy.md)。若前方使用了 Cloudflare Access 等同源前置认证反代，需设置 `CPAMP_EDGE_AUTH_SAME_ORIGIN_COOKIES=true`（或 `config.json` 中 `"edgeAuthSameOriginCookies": true`，默认 `false`）、重启容器并刷新浏览器页面，同时 CPAMP 显式 Bearer/Admin Key 鉴权与向上游 CPA 剥离 `Cookie` 均保持不变，见[前置认证反代与同源 Cookie 透传](./reverse-proxy.md#edge-auth-same-origin-cookies)。

### 忘记接入前缀

完成页提供 **复制接入信息（不含密钥）**。如果之后找不到地址，在 Docker 宿主机查询正在运行的 v2 容器（把 `<容器名>` 替换成实际名称）：

```bash
docker exec -u 10002:10002 <容器名> cpamp access show
```

命令打印控制台根地址、管理 API 基址，以及 Managed 推理基址或已配置的外部 CPA 直连地址（若升级后在控制台中变更了外部 CPA 地址，命令会省略升级时的旧地址，改为输出通用的直连外部 CPA 提示 `External CPA: use the directly reachable CPA address; no local inference prefix.`，请在控制台设置中查看当前连接）。`active in Ingress` 表示私有 Ingress 路由与已提交配置一致，不代表推理后端健康；`saved; not confirmed active` 仅表示已保存，不要当作已生效地址。若未配置 `CPAMP_PUBLIC_ORIGIN`，命令会输出相对路径，也可以加 `--origin 'https://cpamp.example.com'` 指定公开 origin。

查询不输出密钥、不修改数据库或路由，也不重启服务。它使用系统临时目录中的私有 SQLite 快照，需要可用的临时空间。`cpamp access show` 默认依次探测 Docker（`127.0.0.1:9082`）与 Native（`127.0.0.1:18320`）回环控制监听以确认路由是否生效，也可通过 `--ingress-control-url URL` 或 `CPAMP_INGRESS_CONTROL_URL` / `CPAMP_INGRESS_CONTROL_ADDR` 显式指定控制地址（显式指定时不回退到其他地址）。无需对外暴露 Ingress 私有端口；如果只有管理员密钥、没有 Docker 权限，请向部署者索取原地址。

## 1.x 历史版本：手动部署参考

Docker 是新部署最省心的方式。CPAMP 镜像包含 Manager Server 和内置 `management.html` 面板；CPA / CLI Proxy API 仍是单独服务，可以和 CPAMP 放在同一个 Compose 文件里。

想让脚本检查环境并生成 Compose 文件，可以先看 [一键安装脚本](./installer.md)。下面的内容适合手动维护 Compose 或把 CPAMP 合入已有部署。

1.x 历史版本新部署使用 Manager Server 托管面板（v2 使用上文在向导或升级时提交的控制入口前缀；已有 `/console` 实例保持不变）：

```text
http://<host>:18317/management.html
```

不要沿用旧 CPA-Manager 的“CPA 面板 + External Usage Service URL”思路。Plus 的完整能力来自 Manager Server；CPAMP 轻量面板是由 CPA 托管的独立 UI 选择，不连接或读取 Manager Server 的 SQLite 监控数据。

### 先选场景

| 你的环境                  | 建议做法                              |
| ------------------------- | ------------------------------------- |
| CPA 和 CPAMP 都没有安装   | 使用 [一键安装脚本](./installer.md)   |
| 已有 CPA，只需要完整模式  | 直接看[仅部署 CPAMP](#仅部署-cpamp)   |
| 需要自己维护 Compose 文件 | 使用本页的 CPA + CPAMP 示例           |
| 只想替换 CPA 官方管理界面 | 改用 [CPAMP 轻量面板](./cpa-panel.md) |

如果没有定制网络、镜像或 Compose 的需求，优先使用安装脚本，不必阅读本页全部高级配置。

### 前置要求

部署前先确认：

- 已运行的 CPA / CLI Proxy API，或准备在同一个 Compose 中启动 CPA。
- CPA Management API 已启用。
- CPA Management Key。
- 挂载并备份持久化 `/data`。
- 同一个 CPA 用量队列只由一个 CPAMP Manager Server 消费。

1.x 历史版本推荐 CPA 版本（仅限 1.x 历史兼容范围；v2 仅支持 CPA v8，拒绝 `< 8`）：

```text
v7.1.39+
```

HTTP 用量队列最低要求：

```text
v6.10.8+
```

CPA 需要允许 Manager Server 访问 Management API：

```yaml
remote-management:
  secret-key: '你的 CPA Management Key'
  allow-remote: true
```

请求监控依赖 CPA 用量发布：

```yaml
usage-statistics-enabled: true
```

也可以由 CPAMP 在首次 setup 或保存配置时启用。

本页的环境变量示例属于手动 Docker 部署和旧版本兼容路径。一键安装脚本不会把 CPA URL 或 CPA Management Key 留在最终 Compose 环境中，而是先执行一次 `store-cpa-connection`，使用 `/data/data.key` 加密写入 SQLite。配置 API 也只返回 `managementKeyConfigured`，不会把已保存的 CPA Key 回传浏览器。

### CPA + CPAMP 一起部署

如果还没有运行 CPA，用下面的 Compose 文件同时启动 CPA 和 CPAMP：

```yaml
services:
  cli-proxy-api:
    image: eceasy/cli-proxy-api:latest
    container_name: cli-proxy-api
    restart: unless-stopped
    ports:
      - '8317:8317'
    volumes:
      - cpa-data:/app/data

  cpa-manager-plus:
    image: seakee/cpa-manager-plus:latest
    container_name: cpa-manager-plus
    restart: unless-stopped
    ports:
      - '18317:18317'
    environment:
      HTTP_ADDR: '0.0.0.0:18317'
      USAGE_DB_PATH: '/data/usage.sqlite'
      CPA_MANAGER_DATA_KEY_PATH: '/data/data.key'
      # 托管部署建议显式设置：
      # CPA_MANAGER_ADMIN_KEY: "replace-with-a-long-random-admin-key"
      USAGE_COLLECTOR_MODE: 'auto'
      USAGE_BATCH_SIZE: '100'
      USAGE_POLL_INTERVAL_MS: '500'
      USAGE_QUERY_LIMIT: '50000'
    volumes:
      - cpa-manager-plus-data:/data
    depends_on:
      - cli-proxy-api
    healthcheck:
      test: ['CMD', 'wget', '-qO-', 'http://127.0.0.1:18317/health']
      interval: 10s
      timeout: 3s
      retries: 3

volumes:
  cpa-data:
  cpa-manager-plus-data:
```

```bash
docker compose up -d
```

打开（1.x Stable）：

```text
http://<host>:18317/management.html
```

首次 setup 填写：

```text
管理员密钥:         启动日志或 secret 文件中的 cpamp_...
CPA URL:            http://cli-proxy-api:8317
CPA Management Key: CPA remote-management.secret-key
```

如果没有设置 `CPA_MANAGER_ADMIN_KEY`，CPAMP 会生成管理员密钥，并只在启动日志输出一次：

```bash
docker compose logs cpa-manager-plus
```

setup 完成后，新浏览器登录只需要 CPAMP 管理员密钥。CPA Management Key 会在服务端加密保存。

### 仅部署 CPAMP

如果 CPA 已经在运行，只启动 CPAMP：

```bash
docker run -d \
  --name cpa-manager-plus \
  --restart unless-stopped \
  -p 18317:18317 \
  -v cpa-manager-plus-data:/data \
  seakee/cpa-manager-plus:latest
```

也可以使用 GHCR 镜像：

```text
ghcr.io/seakee/cpa-manager-plus:latest
```

### CPA URL 怎么填

| 场景                                     | CPAMP setup 中填写的 CPA URL                                                            |
| ---------------------------------------- | --------------------------------------------------------------------------------------- |
| CPA 和 CPAMP 在同一个 Compose network    | `http://cli-proxy-api:8317`                                                             |
| CPA 跑在 Docker Desktop 宿主机           | `http://host.docker.internal:8317`                                                      |
| CPA 跑在 Linux 宿主机，CPAMP 跑在 Docker | `http://host.docker.internal:8317`，并加 `--add-host=host.docker.internal:host-gateway` |
| CPA 是远程服务且只适合 HTTP queue        | `https://your-cpa.example.com`                                                          |

Linux 宿主机 CPA 示例：

```bash
docker run -d \
  --name cpa-manager-plus \
  --restart unless-stopped \
  --add-host=host.docker.internal:host-gateway \
  -p 18317:18317 \
  -v cpa-manager-plus-data:/data \
  seakee/cpa-manager-plus:latest
```

然后填写：

```text
http://host.docker.internal:8317
```

不要在容器里用 `127.0.0.1` 访问宿主机 CPA。容器里的 `127.0.0.1` 是容器自身。

::: details 高级：常用环境变量

### 常用环境变量

| 变量                         | 默认值                            | 说明                                    |
| ---------------------------- | --------------------------------- | --------------------------------------- |
| `HTTP_ADDR`                  | `0.0.0.0:18317`                   | Manager Server 监听地址。               |
| `USAGE_DATA_DIR`             | `/data`                           | 数据目录。                              |
| `USAGE_DB_PATH`              | `/data/usage.sqlite`              | SQLite 数据库路径。                     |
| `CPA_MANAGER_DATA_KEY_PATH`  | `/data/data.key`                  | 数据密钥路径。                          |
| `CPA_MANAGER_ADMIN_KEY`      | 空                                | 显式设置 Manager Server 管理员密钥。    |
| `CPA_MANAGER_ADMIN_KEY_FILE` | `/run/secrets/cpa_admin_key`      | 从文件读取管理员密钥。                  |
| `CPA_MANAGER_DATA_KEY`       | 空                                | 显式设置数据加密 key。                  |
| `CPA_MANAGER_DATA_KEY_FILE`  | `/run/secrets/cpa_data_key`       | 从文件读取数据加密 key。                |
| `CPA_UPSTREAM_URL`           | 空                                | 可选环境变量管理的 CPA URL。            |
| `CPA_MANAGEMENT_KEY`         | 空                                | 可选环境变量管理的 CPA Management Key。 |
| `CPA_MANAGEMENT_KEY_FILE`    | `/run/secrets/cpa_management_key` | 从文件读取 CPA Management Key。         |
| `USAGE_COLLECTOR_MODE`       | `auto`                            | `auto`、`subscribe`、`http` 或 `resp`。 |
| `USAGE_BATCH_SIZE`           | `100`                             | 单批最大采集记录数。                    |
| `USAGE_POLL_INTERVAL_MS`     | `500`                             | 空闲轮询间隔。                          |
| `USAGE_QUERY_LIMIT`          | `50000`                           | 最近用量事件返回上限。                  |

更多运行时配置见 [Manager Server 指南](../operations/manager-server.md)。

:::

### 数据持久化和备份

必须挂载 `/data`。Docker 默认数据：

```text
/data/usage.sqlite
/data/usage.sqlite-wal
/data/usage.sqlite-shm
/data/data.key
```

备份必须包含 SQLite 文件和 `data.key`：

```bash
docker run --rm \
  -v cpa-manager-plus-data:/data \
  -v "$PWD":/backup \
  alpine \
  tar czf /backup/cpa-manager-plus-data-backup.tar.gz -C /data .
```

`data.key` 很重要：

- `usage.sqlite` 保存用量数据和加密后的 CPAMP 配置。
- `data.key` 用来解密通过 setup / 面板保存到 SQLite 的 CPA Management Key。
- 如果 `data.key` 丢失，保存到 SQLite 的 CPA Management Key 无法恢复，只能重新保存 CPA 连接。
- 如果是手动 env/secret 部署，或安装器尚未完成/跳过 CPA 连接导入，同时备份安装目录里的 `secrets/`。

### 只读根文件系统

标准 CPAMP Docker/Compose 部署的根文件系统默认可写，不需要额外的临时卷配置。

如果给 Manager Server 容器启用 `readOnlyRootFilesystem: true` 等加固配置，SQLite 仍需要一个可写的临时目录。Kubernetes 可以在 `/tmp` 挂载可写临时卷：

```yaml
volumeMounts:
  - name: tmp
    mountPath: /tmp

volumes:
  - name: tmp
    emptyDir: {}
```

如果自行设置 `emptyDir.sizeLimit`，应根据数据库规模和实际工作负载评估容量。Unix 类环境也可以通过 `SQLITE_TMPDIR` 指向其他可写临时路径。

同时要确保数据库文件及 WAL/SHM 伴生文件对 Manager Server 运行用户可写。CPAMP 不会自动修改文件属主或权限，也不会迁移 SQLite 临时文件。

::: details 高级：采集协议和网络要求

### 采集路径

`USAGE_COLLECTOR_MODE=auto` 时，Manager Server 会按顺序尝试：

1. RESP Pub/Sub。
2. HTTP 用量队列。
3. RESP pop fallback。

RESP Pub/Sub 和 RESP pop 需要直接连接 CPA API 端口，通常是 `8317`。普通 HTTP 反向代理不适用于 RESP。HTTP 用量队列可以经过 HTTP proxy。

如果看到 `unsupported RESP prefix 'H'`，通常表示 RESP 采集器连到了 HTTP 地址。优先改用 `auto` 或 `http`，并确认 CPA 版本满足要求（1.x Stable 至少为 `v6.10.8+`；v2 仅支持 CPA v8）。

:::

### 升级

升级前先备份 `/data`。

Compose：

```bash
docker compose pull
docker compose up -d
```

`docker run`：

```bash
docker pull seakee/cpa-manager-plus:latest
docker stop cpa-manager-plus
docker rm cpa-manager-plus
docker run -d \
  --name cpa-manager-plus \
  --restart unless-stopped \
  -p 18317:18317 \
  -v cpa-manager-plus-data:/data \
  seakee/cpa-manager-plus:latest
```

#### 升级后显示数据库维护未完成

为避免大型历史数据库在升级时因无界 `CREATE INDEX` 或派生清理而阻塞 HTTP 监听，Manager Server 只会在启动阶段处理有界 schema/metadata 工作。若全局 Warning、系统信息页或 `/status.databaseMaintenance.required` 表示仍需维护，服务可以继续采集和响应，但历史请求查询可能明显变慢或超时。

在 Compose 文件所在目录执行：

```bash
docker compose stop cpa-manager-plus

docker compose run --rm --no-deps \
  cpa-manager-plus \
  cleanup-derived --db-path /data/usage.sqlite

docker compose start cpa-manager-plus
```

如果 Compose 服务名不是 `cpa-manager-plus`，请替换为实际服务名。不要在 Manager Server 仍运行时执行，也不要从 Web UI 在线触发清理；该命令需要独占 SQLite 进程锁。完成后重新启动，维护状态会从数据库 metadata 自动恢复为 clean，UI Warning 也会自动消失。

`cleanup-derived` 只处理派生清理、延后索引和旧索引替换，不会删除、重建或改写 authoritative `usage_events`。执行前仍应备份 `/data` 和 `data.key`。

### 验证

基础健康检查：

```bash
curl http://127.0.0.1:18317/health
curl http://127.0.0.1:18317/usage-service/info
```

setup 后检查采集器状态：

```bash
curl -H "Authorization: Bearer <CPAMP_ADMIN_KEY>" \
  http://127.0.0.1:18317/status
```

重点检查：

```text
configured
collector.lastError
lastConsumedAt
lastInsertedAt
eventCount
databaseMaintenance.required
databaseMaintenance.deferredIndexes
databaseMaintenance.offlineJobs
```

`databaseMaintenance.required=true` 表示服务可运行但查询性能可能降级；按上面的离线步骤处理。维护完成并重启后，应为 `false`，两个计数应为 `0`。

如果监控页面为空，继续按 [请求监控排障](../troubleshooting/request-monitoring.md) 检查。

### 相比旧 CPA-Manager 的变化

旧 CPA-Manager Docker 文档使用 `seakee/cpa-manager`，并描述了 CPA 面板外接 Usage Service。与旧项目相比，CPAMP 1.x 历史版本的变化如下：

- 镜像变为 `seakee/cpa-manager-plus`。
- 容器通常命名为 `cpa-manager-plus`。
- Full Docker / Manager Server 模式登录使用 CPAMP 管理员密钥，不使用 CPA Management Key。
- setup / 面板保存的 CPA Management Key 使用 `/data/data.key` 加密保存；安装器提供的 env/secret 输入只用于一次性导入，成功后从最终运行配置移除。
- CPAMP 轻量面板不会配置或挂接外部 Manager Server 统计。
