# 反向代理

如果你想用同一个域名访问 CPAMP 面板和 CPA API，就需要明确分流规则。HTTP 面板和 HTTP API 可以走反向代理；RESP Pub/Sub / RESP pop 不能走普通 HTTP 反向代理。

::: warning v2 Beta 的入口、前缀与反代规则不同于 1.x
v2 Beta 在单镜像与原生包中只对外公开 `18317` 一个 Ingress 端口，**新安装不再使用固定的 `/console` 默认路径或无前缀 `/v1/*`**：

- 控制台位于安装或升级时提交的 **Control Base Path**（例如 `/<随机16字符>`，前端 API 位于 `<control-prefix>/api/v2/*`；先前已提交 `/console` 的旧 v2 实例继续保留 `/console`）。
- Managed（New Managed / Adopt / Upgrade Managed）模型流量位于独立的 **Inference Base Path**（或显式确认的共用前缀），格式为 `<origin><inference-prefix>` + 原始协议路径。
- **External 模式**不分配 Manager 推理前缀：模型客户端直连外部 CPA 的真实 URL（由外部 CPA 自管反代与入口），CPAMP 只提供 `<control-prefix>` 控制台。
- 反向代理**必须完整透传带前缀路径到 `18317`**，**禁止在反代层剥离前缀**（CPAMP Ingress 会在内部剥离一次，反代先剥离会导致二次剥离或 404），也**禁止添加根路径 `/` 跳转到控制台或把根路径回退到无前缀 `/v1`**；同时须保留 **SSE 流式**（关闭 `proxy_buffering`、长读超时）与 **WebSocket**（`Upgrade` / `Connection`）支持。

下文路径分流表、1.x Nginx 拆分示例与 `/management.html` 排障项面向 **1.x Stable**（以及需要代理外部 CPA 时参考）。
:::

本文按 1.x Stable 的同域名部署来说明（v2 Beta 规则见下文「v2 Beta 反向代理说明」与末尾验证）：

- CPAMP 1.x 面板：`https://your-domain.com/management.html`
- CPAMP v2 Beta 控制台：`https://your-domain.com/<control-prefix>`（先前已提交 `/console` 的旧实例继续为 `/console`）
- CPAMP v2 Beta Managed 推理入口：`https://your-domain.com/<inference-prefix>/...`（External 模式使用外部 CPA 自身真实域名/路径）
- CPA / CLI Proxy API（1.x 或 External 直连）：`https://your-domain.com/v1/...`
- CPA OAuth 回调、Codex API、Amp 路由等 CPA 侧接口

本文适用于 1.x Stable 的 Full Docker / Manager Server 模式。CPAMP 轻量面板由 CPA 自己托管 `/management.html`，通常不需要这套混合分流。

## 先选场景

| 目标                                  | 推荐方式                                             |
| ------------------------------------- | ---------------------------------------------------- |
| 只代理 CPAMP 轻量面板                 | 所有管理页面和接口都转发到 CPA，不使用本页的混合分流 |
| CPAMP 和 CPA 使用不同域名             | 最简单：CPAMP 转发到 `18317`，CPA 转发到 `8317`      |
| CPAMP 面板和 CPA API 必须使用同一域名 | 继续使用本页的路径分流配置                           |

大多数用户建议为 CPAMP 和 CPA 使用不同域名或子域名。只有必须共用域名时，才需要理解下面的完整路径表。

## 路径边界

下表是 **1.x Stable** 的分流规则（v2 Beta 把带前缀请求或整个 origin 原样透传给 `18317` Ingress，不要按此表拆分或剥离前缀）：

| 流量                                         | 推荐后端         | 说明                                                                                                    |
| -------------------------------------------- | ---------------- | ------------------------------------------------------------------------------------------------------- |
| `/management.html`（1.x）                    | CPAMP `:18317`   | Manager Server 托管的管理面板。                                                                         |
| `/usage-service/*`                           | CPAMP `:18317`   | Manager Server 模式探测和配置接口。                                                                     |
| `/v0/management/*`                           | CPAMP `:18317`   | CPAMP 先处理用量、模型价格、别名、仪表盘、请求监控、Codex 账号巡检；其他管理接口再由 CPAMP 代理到 CPA。 |
| `/v0/resource/plugins/*`                     | CPAMP `:18317`   | CPAMP 面板中的插件页面资源；CPAMP 会按需代理到 CPA。                                                    |
| `/v8/management/config/api-keys[/*]`         | CPAMP `:18317`   | 只读 CPA v8 provider Key 分组（含分组名称和 `auth_index`）。CPAMP 只转发 `GET` 且只接受 CPAMP 管理员密钥，使用服务端保存的 CPA Management Key；其他 `/v8/management/*` 不转发。 |
| `/v8/management/*`（上述之外的其余路径）      | 直接 404         | CPAMP 与公开 Ingress 都拒绝；反向代理必须显式 404，不能落到 CPA，否则会绕过 CPAMP 管理员鉴权 |
| `/models`                                    | CPAMP `:18317`   | setup 后由 CPAMP 兼容代理到 CPA。                                                                       |
| `/v1/*`、`/v1beta/*`、`/backend-api/codex/*` | CPA `:8317`      | 实际模型 API、Codex API 和提供商请求。                                                                  |
| OAuth 回调                                   | CPA `:8317`      | 例如 `/anthropic/callback`、`/codex/callback`。                                                         |
| 未明确归属的新路径                           | CPA `:8317`      | 避免阻断 CPA 未来新增接口（`/v8/management/*` 除外，见上）。                                            |
| RESP Pub/Sub / RESP pop                      | 直连 CPA `:8317` | 不能经过 HTTP 反向代理。                                                                                |

上述 `/v8/management/config/api-keys[/*]` 只读路由属于 1.x Stable 的 `/management.html` 管理面。v2 Beta 不提供 `/management.html`，公开 Ingress 也拒绝整个 `/v8/management/*`（即使在共用前缀模式下也不放行 `/v8` 与 `/v0`）；CPA `v8.1.29` 的插件管理路由 `/v8/management/plugin-routes/<插件 id>/*subpath` 与注册在 `/v0/management/<插件路由>` 的插件管理接口只在 CPAMP 内部由 Manager 代理给已认证管理员（使用服务端保存的 CPA 管理密钥），公开 Ingress 对其同样返回 `404`。插件页面本身与 Console 同源，这是受信任的插件信任边界，详见[同源插件页面与信任边界](../manual/plugins.md#同源插件页面与信任边界)。

1.x Stable 推荐架构：

```text
Browser
  -> https://your-domain.com
      -> /management.html       -> CPAMP :18317
      -> /usage-service/*       -> CPAMP :18317
      -> /v0/management/*       -> CPAMP :18317
      -> /v0/resource/plugins/* -> CPAMP :18317
      -> /v8/management/config/api-keys[/*] -> CPAMP :18317
      -> /v8/management/*（其余）             -> 404（不转发）
      -> /v1/*, /backend-api/*  -> CPA :8317
      -> fallback               -> CPA :8317
```

如果采集器使用 RESP，Manager Server 到 CPA 的地址仍应配置为 CPA 的直连地址，例如 `http://cli-proxy-api:8317` 或内网 IP。不要把 RESP 连接指向只会处理 HTTP 的公网代理入口。

## 前置要求

CPA 与 CPAMP 是两个服务。常见端口：

```text
CPA / CLI Proxy API: 8317
CPAMP:    18317
```

CPA 配置中至少需要开启：

```yaml
remote-management:
  secret-key: '你的 CPA Management Key'
  allow-remote: true
```

两个容器即使在同一个 Docker network 内，CPA 看到的访问来源也通常不是 `localhost`，所以 `allow-remote: true` 是必要的。

1.x Stable 推荐 CPA 版本（仅限 1.x Stable 历史兼容范围；v2 Beta 仅支持 CPA v8，当前 `v2` 内置固定 `v8.1.29`（历史 `v2.0.0-beta.1` / `beta.2` 为 `v8.0.55`、`v2.0.0-beta.3`–`v2.0.0-beta.7` 为 `v8.1.12`），External 要求 CPA v8 且最低 `v8.0.55` 并通过真实资格检查，拒绝 `< 8` 与 `9+` 且不承诺未来主版本）：

```text
v7.1.39+
```

HTTP 用量队列最低要求：

```text
v6.10.8+
```

## Docker Compose 示例（1.x Stable 双容器）

下面示例假设：

- CPA 服务名为 `cli-proxy-api`。
- CPAMP 服务名为 `cpa-manager-plus`。
- Nginx、CPA、CPAMP 在同一个 Docker network 中。
- 对外只暴露 Nginx 的 `80` / `443`。

```yaml
services:
  cli-proxy-api:
    image: your-cpa-image:latest
    container_name: cli-proxy-api
    restart: unless-stopped
    volumes:
      - ./cliproxyapi/config.yaml:/app/config.yaml
      - ./cliproxyapi/auths:/app/auths
      - ./cliproxyapi/logs:/app/logs
    expose:
      - '8317'

  cpa-manager-plus:
    image: seakee/cpa-manager-plus:latest
    container_name: cpa-manager-plus
    restart: unless-stopped
    volumes:
      - ./cpa-manager-plus-data:/data
    expose:
      - '18317'
    depends_on:
      - cli-proxy-api

  nginx:
    image: nginx:alpine
    container_name: cpa-nginx
    restart: unless-stopped
    ports:
      - '80:80'
      # 如果使用 HTTPS，可以再暴露 443。
      # - "443:443"
    volumes:
      - ./nginx/conf.d:/etc/nginx/conf.d:ro
      # 如果使用 HTTPS，挂载证书目录。
      # - ./nginx/ssl:/etc/nginx/ssl:ro
    depends_on:
      - cli-proxy-api
      - cpa-manager-plus
```

如果 CPA 已经在宿主机运行，也可以不把 CPA 写入 Compose，只需要把 Nginx upstream 改成宿主机可访问的地址。

## Nginx HTTP 示例

以下完整拆分示例面向 **1.x Stable** 的 `/management.html` 面板。若部署 **v2 Beta**，请勿复用这里的 `location = / { return 302 /management.html; }` 或 1.x 路径拆分——下面是一份可直接作为最小 `nginx.conf` 使用的 **v2 Beta 自包含完整示例**（`events` + `http` 作用域内的 `map $http_upgrade $connection_upgrade`、`upstream cpamp` 与 `server` 均在同一配置中定义，不会出现未定义变量 `$connection_upgrade`；若采用 `conf.d/*.conf` 拆分目录，请把 `map` 留在 `nginx.conf` 的 `http {}` 块，并把 `upstream` 与 `server` 放入 `conf.d/`；若 Nginx 与 CPAMP 在同一 Docker Compose 网络中，将 `127.0.0.1:18317` 改为 `cpamp:18317`）：

```nginx
# v2 Beta 最小完整 nginx.conf（map 位于 http 作用域，支持 SSE 与 WebSocket，保留原始编码 URI）
events {
    worker_connections 1024;
}

http {
    map $http_upgrade $connection_upgrade {
        default upgrade;
        ''      close;
    }

    upstream cpamp {
        server 127.0.0.1:18317; # Docker Compose 同网络部署请改为 cpamp:18317
    }

    server {
        listen 80;
        server_name your-domain.com;

        client_max_body_size 64m;
        merge_slashes off; # 保留重复斜杠与原始编码 URI，交由 CPAMP Ingress 严格校验

        location / {
            proxy_http_version 1.1;
            proxy_buffering off;
            proxy_request_buffering off;
            proxy_cache off;
            proxy_read_timeout 3600s;
            proxy_send_timeout 3600s;
            proxy_set_header Host              $http_host;
            proxy_set_header X-Real-IP         $remote_addr;
            proxy_set_header X-Forwarded-For   $proxy_add_x_forwarded_for;
            proxy_set_header X-Forwarded-Proto $scheme;
            proxy_set_header Upgrade           $http_upgrade;
            proxy_set_header Connection        $connection_upgrade;
            proxy_pass http://cpamp; # 保持无 URI 形式（不要加末尾 /，也不要用 rewrite），确保原始编码 URI 完整透传
        }
    }
}
```

关键边界说明：

- **无 URI `proxy_pass` 与原始编码 URI**：`proxy_pass http://cpamp;` 必须保持不带任何 URI/末尾 `/` 的形式，并且不要配合 `rewrite` 或 `$uri` 改写路径，再叠加 `merge_slashes off;` 避免 Nginx 合并 `//` 或先解码再重编码 `%XX`，从而把客户端发送的原始编码 URI 完整透传给 CPAMP Ingress（`18317`）校验与剥离前缀。
- **SSE 与 WebSocket**：`proxy_http_version 1.1;`、`proxy_buffering off;`、`proxy_request_buffering off;`、`proxy_cache off;`、长超时（`3600s`）以及 `Upgrade` / `Connection $connection_upgrade` 共同保障 `<inference-prefix>` 下的流式 SSE 与 WebSocket（如 `/v1/responses`、`/openai/v1/...`、`/backend-api/codex/...`）稳定工作。
- **路径与白名单**：CPAMP Ingress 会自行校验 `<control-prefix>`、`<inference-prefix>`、首次认领阶段的 `/.well-known/cpamp-bootstrap`、`/health`、`/v0/resource/plugins/`，并自动拒绝无前缀 `/v1/*`、`/management.html`、`/v8/management/*`。若在反代层追加白名单，也必须完整放行这些前缀与引导/健康检查路径，且严禁剥离前缀。
- **External 模式边界**：在 External 模式下，CPAMP 不分配 `<inference-prefix>`，也不经 `18317` 代理模型推理流量；这里的反代只服务于 CPAMP 控制面，客户端模型请求直接发往外部 CPA 自己的域名与反代（不要在 CPAMP 虚拟主机下补充无前缀 `/v1/*` 或回退到 `:8317`，若外部 CPA 另有反代也应阻止公网访问 `/v8/management/*`）。

### 前置认证反代（Cloudflare Access 等）与同源 Cookie 透传 {#edge-auth-same-origin-cookies}

如果 CPAMP v2 前方部署了 Cloudflare Access 或其他同源前置认证反向代理，需显式开启同源 Cookie 透传，使浏览器在访问同一 origin 下的 CPAMP 页面和 `/api/v2/*` 时附带前置认证会话 Cookie（如 `CF_Authorization`）。未配置前置认证反代时请保持默认关闭：

```dotenv
CPAMP_EDGE_AUTH_SAME_ORIGIN_COOKIES=true
```

也可以在 `config.json` 中配置同名字段（若同时设置了环境变量 `CPAMP_EDGE_AUTH_SAME_ORIGIN_COOKIES`，环境变量优先级更高，且能一并覆盖初始化引导与升级向导页面）：

```json
{
  "edgeAuthSameOriginCookies": true
}
```

安全边界与生效要求：

- **默认关闭（`false`）**：未开启时，Full Web 前端请求统一使用 `credentials: 'omit'`，默认不携带任何浏览器 Cookie。
- **仅限精确同源请求**：开启后，仅当请求目标与当前页面为**精确同源**（same-origin）时才切换为 `credentials: 'same-origin'` 附带前置认证 Cookie；任何跨源请求仍保持 `credentials: 'omit'`。
- **强制保留 `redirect: 'error'` 与 CPAMP 显式鉴权**：Full Web `fetch` 始终携带 `redirect: 'error'`——若前置认证会话过期并触发跳转到 IdP 登录页，前端会显式报错而不静默跟随跨源跳转（此时请刷新页面重新完成前置登录）。前置 Cookie **永不**赋予 CPAMP 权限，也不会作为会话回退：所有 CPAMP 管理接口仍强制要求显式 Bearer / Admin Key（或升级凭据）认证。
- **Manager 与 Ingress 均向上游 CPA 剥离 `Cookie`**：无论是 Manager（代理 CPA 管理与模型列表接口）还是 Ingress（Gateway 向 CPA 转发模型推理请求，同时剥离 `Cookie` 与 `Cookie2`），在转发至 Managed 或 External CPA 前都会移除请求中的 `Cookie` 头，防止前置认证 Cookie 泄露到上游 CPA。
- **切换后必须重新加载页面**：服务端在开启该选项后会在 HTML 文档中注入 `<meta name="cpamp-edge-auth-same-origin-cookies" content="true">`；每次开启或关闭后除了重启 CPAMP 服务，还必须在浏览器**刷新重新加载页面**以读取最新的 `<meta>` 标签。
- **同源插件页面**：已启用的插件页面与 Console 同源，因此会共享 Console 源的 Cookie 与 `localStorage['cli-proxy-auth']`；前置认证 Cookie 只影响浏览器到 CPAMP 的同源请求，仍不赋予 CPAMP 权限。插件信任边界见[同源插件页面与信任边界](../manual/plugins.md#同源插件页面与信任边界)。

下方是 **1.x Stable** 的 `nginx.conf` 拆分示例：

在 `nginx.conf` 的 `http {}` 块中加入：

```nginx
map $http_upgrade $connection_upgrade {
    default upgrade;
    ''      close;
}
```

站点配置：

```nginx
upstream cpa_api {
    server cli-proxy-api:8317;
}

upstream cpamp {
    server cpa-manager-plus:18317;
}

server {
    listen 80;
    server_name your-domain.com;

    client_max_body_size 64m;

    proxy_http_version 1.1;
    proxy_read_timeout 3600s;
    proxy_send_timeout 3600s;
    proxy_buffering off;

    proxy_set_header Host              $host;
    proxy_set_header X-Real-IP         $remote_addr;
    proxy_set_header X-Forwarded-For   $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_set_header Upgrade           $http_upgrade;
    proxy_set_header Connection        $connection_upgrade;

    # 默认进入 CPAMP 面板
    location = / {
        return 302 /management.html;
    }

    # ===== CPAMP =====

    location = /management.html { proxy_pass http://cpamp; }
    location = /health          { proxy_pass http://cpamp; }
    location = /status          { proxy_pass http://cpamp; }
    location = /setup           { proxy_pass http://cpamp; }

    # CPAMP 兼容接口与运行时接口
    location ^~ /usage-service/ { proxy_pass http://cpamp; }

    # /v0/management/* 先进入 CPAMP：
    # - 用量 / 模型价格 / API 密钥别名 / 仪表盘 / 请求监控 /
    #   Codex 账号巡检 / 导入导出 等由 CPAMP 自己处理
    # - 其他 CPA 管理接口由 CPAMP 使用服务端保存的 CPA Management Key 继续代理到 CPA
    #
    # 注意：不要只配置 location = /v0/management
    # 应使用带尾斜杠的前缀匹配 /v0/management/
    location ^~ /v0/management/ { proxy_pass http://cpamp; }

    # CPAMP 插件页面资源。缺少此规则时，插件页面可能打开空白或资源 404。
    location ^~ /v0/resource/plugins/ { proxy_pass http://cpamp; }

    # CPA v8 provider Key 分组只读接口。CPAMP 只转发 GET，只接受 CPAMP 管理员密钥，
    # 并使用服务端保存的 CPA Management Key。
    # Nginx 默认会把请求行开头的 // 合并成单个 / 再转发给上游，原始的前导重复斜杠
    # 到不了 CPAMP 的路径守卫；因此在进入 location 匹配前先按原始 $request_uri 拒绝。
    if ($request_uri ~* "^(?:https?://[^/]+)?//+v8/management(?:/|\?|$)") {
        return 404;
    }
    location = /v8/management/config/api-keys   { proxy_pass http://cpamp; }
    location ^~ /v8/management/config/api-keys/ { proxy_pass http://cpamp; }

    # 其余 /v8/management/* 一律 404：
    # - 不能转发到 CPA：CPA 的 /v8/management/config/* 支持 GET/PUT/PATCH/DELETE，
    #   直接过去会绕过 CPAMP 管理员鉴权，也绕过公开 Ingress 的拒绝；
    # - 也不能转发到 CPAMP：它不转发这些路径。
    # Nginx 里精确匹配优先，其次是更长的 ^~ 前缀，所以上面两条允许规则仍然生效。
    location = /v8/management  { return 404; }
    location ^~ /v8/management/ { return 404; }

    # /models 由 CPAMP 提供兼容代理
    # 如果 CPAMP 尚未完成 setup，访问此路径返回 428（usage service is not configured）
    location = /models          { proxy_pass http://cpamp; }

    # ===== CPA / CLI Proxy API =====

    # OpenAI / Claude Code / Codex 等实际 API 请求应直接走 CPA
    location ^~ /v1/                 { proxy_pass http://cpa_api; }
    location ^~ /v1beta/             { proxy_pass http://cpa_api; }
    location ^~ /backend-api/codex/  { proxy_pass http://cpa_api; }
    location ^~ /api/                { proxy_pass http://cpa_api; }

    # CPA 特殊路由与 OAuth 回调
    location = /v1internal:method    { proxy_pass http://cpa_api; }
    location = /healthz              { proxy_pass http://cpa_api; }
    location = /anthropic/callback   { proxy_pass http://cpa_api; }
    location = /codex/callback       { proxy_pass http://cpa_api; }
    location = /google/callback      { proxy_pass http://cpa_api; }
    location = /antigravity/callback { proxy_pass http://cpa_api; }

    # 兜底给 CPA
    # 用于 CPA 根路径、Amp 路由以及未来新增接口
    location / {
        proxy_pass http://cpa_api;
    }
}
```

## HTTPS

HTTPS 只需要调整监听和证书，location 分流规则保持不变：

```nginx
server {
    listen 443 ssl http2;
    server_name your-domain.com;

    ssl_certificate     /etc/nginx/ssl/your-domain.com/fullchain.pem;
    ssl_certificate_key /etc/nginx/ssl/your-domain.com/privkey.pem;

    # 其余 proxy_set_header、location 配置同上。
}

server {
    listen 80;
    server_name your-domain.com;
    return 301 https://$host$request_uri;
}
```

生产环境建议由反向代理终止 TLS。Manager Server 默认监听 `0.0.0.0:18317`，可以通过 `HTTP_ADDR` 调整。

## Nginx 跑在宿主机

如果 Nginx 不在 Docker network 里，而是直接运行在宿主机上，可以把 upstream 改成宿主机端口：

```nginx
upstream cpa_api {
    server 127.0.0.1:8317;
}

upstream cpamp {
    server 127.0.0.1:18317;
}
```

前提是 CPA 与 CPAMP 都已经把端口映射到宿主机：

```yaml
ports:
  - '8317:8317'
```

```yaml
ports:
  - '18317:18317'
```

## CPAMP 首次 setup（1.x Stable）

v2 Beta 请勿使用本节的 `/management.html` 首次 setup 流程；请按[v2 Docker 部署](./docker.md)运行宿主 `cpamp initialize` 并完成浏览器 Handoff 初始化。

访问：

```text
https://your-domain.com/management.html
```

首次 setup 填写：

```text
管理员密钥:         CPAMP 启动日志或 secret 文件中的 cpamp_...
CPA URL:            http://cli-proxy-api:8317
CPA Management Key: CPA remote-management.secret-key
```

注意：

- 登录 CPAMP 面板用的是 CPAMP 管理员密钥。
- CPA Management Key 是 CPAMP 服务端访问 CPA 时使用的，不再需要浏览器直接保存。
- CPA URL 推荐填写 Docker 内网地址：`http://cli-proxy-api:8317`。
- 不推荐在 CPA URL 里填写当前公网域名，否则会形成 `CPAMP -> Nginx -> CPAMP/CPA` 的回环代理链路，排障更复杂。

如果 CPAMP 是直接跑在宿主机上，CPA URL 可以填写：

```text
http://127.0.0.1:8317
```

如果 CPAMP 在 Docker 内、CPA 在宿主机上，Docker Desktop 可以尝试：

```text
http://host.docker.internal:8317
```

Linux Docker 环境则建议把 CPA 和 CPAMP 放到同一个 Docker network，使用服务名访问。

## 验证

配置完成后按顺序验证。下方前半部分面向 **v2 Beta**，后半部分命令面向 **1.x Stable** 的 `/management.html` 面板。

v2 Beta 控制台位于安装或升级时提交的 `<control-prefix>`（先前已提交 `/console` 的旧实例保持不变），只在浏览器式导航（`Accept: text/html`）下返回页面，因此验证时必须声明 `Accept: text/html`：

```bash
# 1. v2 Beta 控制台在携带 Accept: text/html 时应返回 200（请替换为实际提交的 <control-prefix>）
curl -sI -H 'Accept: text/html' https://your-domain.com/<control-prefix>

# 2. Managed 模式模型推理接口应带 <inference-prefix>，使用普通 Client Key（不剥离前缀）
curl -i https://your-domain.com/<inference-prefix>/v1/models \
  -H "Authorization: Bearer 你的 Client API 密钥"

# 3. 未加前缀的 /v1/models 在 Managed v2 下不应回退放行（应返回 404，或未补全前返回 503）
curl -i https://your-domain.com/v1/models
```

不带 `Accept: text/html` 的 `curl -I https://your-domain.com/<control-prefix>`（curl 默认发送 `Accept: */*`）返回 404 属于预期行为，不代表控制台不可用。External 模式下请直接向外部 CPA 的真实地址验证 `/v1/models`。其余公开路径与端口状态以控制台“接入信息 / 密钥工作区”显示为准。

以下是 **1.x Stable** 验证命令：

```bash
# 1. CPAMP 面板能打开
curl -I https://your-domain.com/management.html

# 2. CPAMP 健康检查
curl -i https://your-domain.com/health

# 3. CPA 健康检查
curl -i https://your-domain.com/healthz

# 4. CPAMP 运行时信息
curl -i https://your-domain.com/usage-service/info

# 5. CPA API 请求，应该命中 CPA
curl -i https://your-domain.com/v1/models \
  -H "Authorization: Bearer 你的 API 密钥"

# 6. CPAMP 代理的管理接口，应该先命中 CPAMP，再由 CPAMP 访问 CPA
curl -i https://your-domain.com/v0/management/config \
  -H "Authorization: Bearer 你的 CPAMP 管理员密钥"

# 7. 插件资源路径应该命中 CPAMP；不存在的资源可以返回 404，但不应被 Nginx 转到错误后端
curl -i https://your-domain.com/v0/resource/plugins/

# 8. CPA v8 provider Key 分组只读接口，需要 CPAMP 管理员密钥；公开 Ingress 会拒绝该命名空间
curl -i https://your-domain.com/v8/management/config/api-keys \
  -H "Authorization: Bearer 你的 CPAMP 管理员密钥"
```

## 排障

### `/management.html` 能打开，但 setup 保存 CPA 地址失败（1.x Stable）

优先检查 CPAMP 容器是否能访问 CPA：

```bash
docker exec -it cpa-manager-plus sh
wget -O- http://cli-proxy-api:8317/healthz
```

如果不通，检查：

- CPA 和 CPAMP 是否在同一个 Docker network。
- CPA 是否监听 `0.0.0.0:8317`。
- 服务名是否真的是 `cli-proxy-api`。
- CPA 容器是否正常启动。
- CPA 的 `remote-management.allow-remote` 是否为 `true`。

### 登录时应该填哪个密钥

CPAMP Full Docker / Manager Server 模式下：

```text
登录面板：     CPAMP 管理员密钥
连接 CPA：     CPA Management Key
普通 API 请求：CPA API 密钥
```

不要混用这三个密钥。

### `/models` 返回 428

通常说明 CPAMP 尚未完成首次 setup（没有可用的用量服务配置）。先访问：

```text
https://your-domain.com/management.html
```

完成 setup 后再重试。

### 请求监控没有数据

按顺序检查：

1. CPA Management API 是否启用。
2. CPA Management Key 是否正确。
3. CPAMP 中是否开启请求监控。
4. CPA 是否启用了用量发布。
5. CPA 版本是否支持 HTTP 用量队列。
6. 是否有多个 CPAMP / Usage Service 同时消费同一个 CPA 用量队列。
7. CPAMP 是否持续运行，避免队列数据过期。

更多检查见 [请求监控排障](../troubleshooting/request-monitoring.md)。

### `/v1/models` 返回 401

`/v1/models` 是 CPA API 路由，不是 CPAMP 管理接口。这里应该使用普通 API 密钥：

```bash
curl -i https://your-domain.com/v1/models \
  -H "Authorization: Bearer 你的 API 密钥"
```

不要使用 CPAMP 管理员密钥或 CPA Management Key。

### `/v0/management/config` 返回 401

这个路径在本文方案中会先进入 CPAMP。Full Docker / Manager Server 模式下，浏览器侧登录使用的是 CPAMP 管理员密钥。如果手动 curl 管理接口，也应优先使用 CPAMP 管理员密钥：

```bash
curl -i https://your-domain.com/v0/management/config \
  -H "Authorization: Bearer 你的 CPAMP 管理员密钥"
```

### 部分 CPA 新接口不可用

确认最后有兜底规则：

```nginx
location / {
    proxy_pass http://cpa_api;
}
```

这样 CPA 新增的普通接口不会因为 Nginx 未显式配置 location 而被拦截。

`/v8/management/*` 是唯一例外：它必须保持在兜底规则之外（除 `/v8/management/config/api-keys[/*]` 进 CPAMP 外一律 404），否则 CPA 的 v8 管理写接口会被直接暴露。

### 插件页面空白或资源 404

确认插件资源路径进入 CPAMP：

```nginx
location ^~ /v0/resource/plugins/ { proxy_pass http://cpamp; }
```

这个路径由 CPAMP 面板加载插件页面资源时使用。不要把它交给普通 CPA API 兜底规则，否则插件页面可能能显示菜单但内容加载失败。CPA `v8.1.29` 的插件管理路由 `/v8/management/plugin-routes/<插件 id>/*subpath` 只在 CPAMP 内部代理，不应在反向代理上公开；公开 Ingress 仍对 `/v8/management/*` 返回 `404`。插件页面与 Console 同源，相关信任边界见[同源插件页面与信任边界](../manual/plugins.md#同源插件页面与信任边界)。

### 是否需要把 `/config`、`/logs`、`/auth-files` 也转给 CPAMP

一般不需要先手动加。推荐先只配置：

```nginx
location ^~ /v0/management/ { proxy_pass http://cpamp; }
location ^~ /v0/resource/plugins/ { proxy_pass http://cpamp; }
location ^~ /usage-service/ { proxy_pass http://cpamp; }
```

如果实际使用中发现 CPAMP 面板中的配置、日志或凭证管理出现 401 / 404，再根据具体路径补充精确规则。

不建议一开始就把所有不确定路径都转给 CPAMP，否则可能影响 CPA 原生接口或未来新增路由。

### Cloudflare Access 等前置认证反代导致页面接口跳转或被拦截（v2 Beta）

如果 CPAMP v2 部署在 Cloudflare Access 或同类同源前置认证反代后面，且页面请求因未附带 Edge Cookie 被拦截或触发 `redirect: 'error'` 报错：

1. 在容器环境变量或 `/opt/cpamp/cpamp.env` 中设置 `CPAMP_EDGE_AUTH_SAME_ORIGIN_COOKIES=true`（或在 `config.json` 中设置 `"edgeAuthSameOriginCookies": true`；默认 `false`）。
2. 重启 CPAMP 服务，并在浏览器**刷新重新加载页面**以获取服务端注入的 `<meta name="cpamp-edge-auth-same-origin-cookies" content="true">` 标记（如果前置认证会话已过期，刷新会先触发代理登录页完成重新认证）。
3. 注意开启后仍需正常提供 CPAMP Admin Key（Bearer）完成后台鉴权；具体边界见 [前置认证反代与同源 Cookie 透传](#edge-auth-same-origin-cookies)。
