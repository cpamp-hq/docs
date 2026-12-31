---
title: CPA 插件管理与插件商店
description: 使用 CPAMP 安装、选择版本、启用、配置和排查 CPA 插件，包括 GitHub Release、prerelease、手动 tag、Panel Lite 与 Full Web 下的同源 CPAMC 兼容范围、CPA v8.1.29 插件管理路由与自动声明路由转发，以及主题同步。
---

# CPA 插件管理与插件商店

插件页面用于安装、升级、启用、配置和排查 CPA 插件。CPAMP 提供管理入口和插件页面容器，插件实际运行能力仍由 CPA runtime 和插件自身决定。

打开[插件管理演示](https://cpamp-demo.seakee.dev/v2/plugins)可以查看虚构插件与商店数据。

## 页面入口

- **已安装插件**：版本、作者、状态、配置、OAuth、菜单和资源页面。
- **插件商店**：从 `plugins.store-sources` 获取可安装插件。
- **CPAMP 插件商店与适配徽章**：托管模式下默认开启 [`cpamp-hq/plugins-store`](https://github.com/cpamp-hq/plugins-store) 聚合源（`https://raw.githubusercontent.com/cpamp-hq/plugins-store/main/registry.json`），可在商店顶部开关中随时停用；外部 CPA 连接不自动改写外部配置，仅在管理员显式确认开关后更新 `plugins.store-sources`。插件上架与「CPAMP 原生适配 / 已适配」认证流程见 [第三方插件开发与开放接入](../reference/plugin-development.md#上架-cpamp-插件商店与申请「cpamp-已适配」标签)。

如果 `plugins.enabled` 关闭，单个插件即使标记为启用也不会运行。

插件入口只在 Manager 证明当前连接支持插件时出现（`X-CPA-SUPPORT-PLUGIN`）。Manager 不会因为某条路由存在就宣称该能力：它会读取所保存 CPA 连接自身的配置文档，并要求其中存在插件段。默认托管安装满足这一条件，因此无需额外配置。若入口消失，说明保存的连接无法证明插件支持——通常是旧版 CPA 没有插件命名空间，或 Manager 无法读取该连接。

`plugins.enabled` 关闭时入口仍然保留，页面会显示停用提示横幅并提供前往[配置中心](./configuration.md)重新启用的快捷入口；只有插件自身的菜单会消失。

## 插件运行开关

默认托管安装由 Runtime Supervisor 把 `plugins.enabled` 和插件目录写入目标 CPA 的配置，首次安装向导中的选择决定初始值。安装完成后，托管安装可以在[配置中心](./configuration.md)（网关配置页）的“插件运行开关”中修改它：

- 一次开关操作是一次带基线的保存，走与网关配置页相同的日志、CAS 与读回路径（Manager API：`plugins/runtime`）；外部 CPA 连接与私有 H1 profile 会被服务端拒绝，因此这些 profile 不显示开关。
- 页面分别显示已保存值与运行值。CPA 异步重载配置，保存成功只表示配置已持久化。运行值显示为“未知，直到 CPA 重载”；本版本不观测 CPA 的重载，因此重载后也不会更新该读数。
- 如果上次写入结果未知，页面显示“读回结果”：它只读取 CPA 当前文档并记录结论，不会重发写入。
- 插件目录（`plugins.dir`）由 Runtime Supervisor 发布，页面不能修改它。

## CPAMP 插件商店源、货架与适配徽章

插件商店页在标准 CPA `plugins.store-sources` 之上提供 CPAMP 生态索引投影与来源控制（Full Web 规范接口：`GET` / `PUT /api/v2/plugins/store-source`）：

- **分模式开关行为**：
  - **托管模式（Fresh / Adopt / Upgrade Managed）**：`cpamp_plugin_source_enabled` 偏好默认开启，商店读取前自动与受管 CPA 的 `plugins.store-sources` 对账；关闭后移除 CPAMP 源并保留其他自定义源。
  - **外部 CPA 模式（External）**：不静默修改外部 CPA 配置；`GET` 只读检查当前是否已配置该源及 CPA v8 写入能力，管理员切换开关并显式确认后才更新外部 `plugins.store-sources`。
  - **私有 H1 Profile**：仅展示只读不可编辑提示，服务端对写请求返回 `409`。
  - **Panel Lite 直连模式**：不请求 Manager 控制面接口，仅展示目标 CPA 返回的商店来源。
- **货架排序与筛选**：商店按 **CPAMP 官方 → CPA 官方 → CPAMP 社区精选 → 自定义源** 排序后再分页，并提供按来源（全部 / CPAMP 商店 / CPA 官方 / 自定义源）与按适配档位（全部 / CPAMP 已适配 / CPAMP 原生适配）筛选。
- **安装确认分级**：仅 CPAMP 官方源下的 `cpamp-hq/*` 与 CPA 官方源下的 `router-for-me/*` 走轻确认；CPAMP 社区精选、CPA 官方源第三方仓库及其他自定义源均需通过确认弹窗并输入仓库或子项目标识（`direct` 子项目条目如 `owner/repo/tree/main/plugins/<name>` 会保留完整子路径，不与同仓其他插件合并）。
- **双层适配徽章**：
  - **插件商店（安装前）**：由 Manager 缓存并校验 `adapted.json`（短 TTL、有界响应、离线或异常自动降级），仅按 `(id, repository)` 精确匹配展示 **「CPAMP 原生适配」**（Tier 2 能力标签）或 **「CPAMP 已适配」**（Tier 1 兼容），不采信任意源 `tags` 自声明。
  - **已安装插件（安装后）**：直接依据运行态拉取并校验通过的 `cpamp-ext/<id>/manifest`（`schemaVersion: 1`）实时展示 **「CPAMP 原生适配」** 与激活能力（Native UI、抽屉扩展、OAuth），离线环境同样有效。

## 安装版本

插件商店支持三种版本模式：

- **Latest**：使用商店或仓库提供的默认最新版本。
- **GitHub Release**：读取 Release 列表并选择具体 tag；可以显式显示 prerelease。
- **Manual tag**：手动填写版本 tag，适合固定版本或 Release API 不可用时。

GitHub Release 列表可能受到仓库权限、网络、代理或 API rate limit 影响。读取失败时仍可使用 latest 或 manual tag。

安装或升级前确认：

1. 插件仓库和下载来源可信。
2. 版本支持当前 CPA、操作系统和架构。
3. 插件目录已持久化。
4. prerelease 只用于明确接受兼容风险的环境。

## 安装来源一致性与清空重装

当实例同时配置了多个插件商店源，或存在手工安装、旧版 CPA 缺少来源字段的插件时，**已安装插件**与**插件商店**采用同一套来源判定规则：

- **唯一确认匹配**：只有当本地插件与某个商店条目唯一匹配（来源标识与仓库/子路径一致且无冲突）时，才会在商店页开放更新、清空重装与商店侧删除，或在已安装页开放清空重装。其他无关商店源拉取失败时，不会阻断已确认来源的正常操作。
- **ID 冲突 / 推定来源 / 来源未核实**：当多个商店同时收录相同插件 ID、来源字段冲突、原来源已失联或下架、属于手工本地安装或旧版 CPA 缺少来源元数据时，商店卡片会显示对应状态徽章并禁止跨源替换或代删，也不会将已有安装错误降级为“未安装”。这类插件仍可在**已安装**页正常管理、编辑配置或执行独立卸载，不会自动切换来源。
- **更新 vs 清空重装**：
  - **更新**：直接按锁定的目标版本从原确认来源写入新版本（手动 tag 不接受空的或仅包含 `v`/`V` 的占位值），不先删除 CPA 插件配置。
  - **清空重装**：属于破坏性操作而非无损修复。执行前会弹出确认窗口，明确列出插件名/ID、当前已确认来源、目标来源、仓库路径与当前到目标版本变化；操作会先删除当前插件文件与 CPA 保存的插件配置，再从原确认来源重新安装。删除后重新安装可能失败（CPA 仅在安装阶段校验目标版本与当前宿主机架构包可用性），失败时不会自动切换其他来源，部分配置可能需要重新填写，且不承诺保留或恢复插件自行保存的私有数据。
- **已禁用插件限制**：当前 CPA 在执行商店安装或更新时会自动启用插件。为避免静默启用，处于**停用状态**的插件会暂停商店更新与清空重装；如需升级或重装，请先在已安装页启用，或执行独立卸载后手工维护。
- **状态变化与重启提示**：确认弹窗打开到提交期间，如实例连接、权限、来源归属、目标仓库/版本或本地插件状态发生变化，旧确认会自动失效且不发送写入；删除失败、删除后本地仍有残留或要求重启时不会继续安装；若更新或安装提示已加载插件被锁定需要重启，请先重启 CPA 再重试。

## 已安装插件操作

- 启用或停用插件。
- 编辑字符串、数字、布尔、数组或对象配置。
- 修改优先级。
- 发起插件提供的 OAuth 登录。
- 打开插件声明的页面资源。
- 从已确认原来源执行清空重装（会先删除插件文件与 CPA 配置）。
- 独立删除插件配置或文件（即使原商店失联、冲突或来源未核实仍可执行）。

保存后如果提示需要重启，应按部署方式重启 CPA 或 Manager Server，不要只刷新浏览器。

## 同源插件页面与信任边界

插件页面在 Console 中以**同源 iframe** 打开，与官方 CPAMC（`router-for-me/Cli-Proxy-API-Management-Center`）保持一致的运行方式。Manager 不再为插件资源下发 opaque-origin iframe 沙箱，也不再对插件资源发送通配 `Access-Control-Allow-Origin: *`。现有 CPAMC 插件（例如 WorkBuddy、CommandCode、Candy、Sub2API Balance 等）的兼容范围取决于部署形态：

- **Panel Lite（由 CPA `:8317` 直接托管 `management.html`）**：面板与 CPA 同源，根路径 `/v0/management/*` 就是 CPA 自己的管理面，既有 CPAMC 插件页面无需改造即可直接调用管理接口。
- **Full Web（`:18317` 受管控制台，位于隔离的控制前缀之后）**：插件页面同样同源加载、自动同步主题；对于插件通过 `management_routes` 声明、归属自身的 `/v0/management/<subpath>` 路由，当连接的 CPA 暴露 scoped 插件路由能力（即 `CPA >= v8.1.29`）时，宿主会将其**自动经 Plugin Host Bridge v1 转发**到 `/v8/management/plugin-routes/<id>/*`：插件页内的同源路径保持原样，宿主在代发时补齐 `X-CPA-Plugin-Generation` 与可选 `X-CPA-Plugin-SHA256`（仅在产物摘要已上报时附带），请求由 Manager 使用服务端保存的 CPA 管理密钥转发，管理密钥不会暴露给插件。

Full Web 下已测得 3 条边界：

1. **带自带登录/密钥表单的插件**：在向宿主或接口发送请求之前先检查插件私有存储（例如自建的登录状态）的插件，仍需要先触发一次提交（任意非空占位值即可触发经桥接的路由请求），除非已按 Tier 2 接入 `Host Bridge v1`。CPAMP 不会写入或伪造插件私有凭证。
2. **调用内置 CPA 管理端点**：对不属于插件声明 `management_routes` 的内置 CPA `/v0/management/*` 端点（例如 provider 配置读取或 `/v0/management/auth-files`）的调用，在 Full Web 下**不会**被自动转发。另请注意 CPA 的官方时间表：**CLIProxyAPI 计划于 2027-01-01 00:00 UTC 退役内置 `/v0/management/*` 端点**（请迁移到 `/v8/management/*`），插件自定义的管理端点与插件资源路径不受影响。
3. **流式、二进制与缺少 scoped 能力的连接**：`Host Bridge v1`（`request` 与 L1 声明路由的 `fetch()` 转发）只承载 **UTF-8 文本/JSON 载荷**；对二进制或流式响应（`text/event-stream`、`image/*`、`application/octet-stream`、`application/pdf`、`application/zip` 以及非 UTF-8 响应体），它会按 fail-closed 拒绝并返回 `unsupported_response_content_type` / `invalid_response_encoding`，不会将其透传到根路径 `/v0/management/*`，也不会静默破坏字节。因此流式（`EventSource` / WebSocket）与二进制传输（如 multipart 上传/下载、文件下载）不适用于 `Host Bridge v1`。命中上述边界（内置 `/v0/management/*` 端点、自带登录/密钥表单、二进制/流式响应或未暴露 scoped 插件路由能力的连接）时，回退方式取决于部署形态：

- **内置 CPA（Embedded CPA）**：不对外暴露 `:8317/management.html`，不存在 Panel Lite 或外部 CPA 原生面板回退。请优先从插件商店安装 CPAMP 适配版本（例如 [`cpamp-hq/plugins-store`](https://github.com/cpamp-hq/plugins-store) 收录的社区适配插件 `cpamp-workbuddy`），或请插件作者接入 `Plugin Host Bridge v1`。
- **外部 CPA（External CPA）**：同样可以使用 CPAMP 适配版本；此外仍可选择使用外部 CPA 原生的 `/management.html`（或 Panel Lite，由外部 CPA `:8317` 直接托管）。

插件页顶部会按需显示可关闭的提示横幅：正常插件与已适配插件不会看到横幅；只有当未改造插件触发未声明的管理路由（返回 `404`）、收到不支持的二进制/流式响应，或连接的 CPA 未暴露 scoped 插件路由能力时，CPAMP 才会显示提示横幅，并提供前往插件管理页面的入口。

之所以移除旧的隔离沙箱，是因为 CPA 插件二进制本身已经以 CPA 宿主权限运行：旧的隔离沙箱并没有降低插件二进制的权限，只是让官方 CPAMC 插件无法读取 Console 存储或调用同源接口。插件页面因此应当被视为**在 Console 源中运行的受信任第三方代码**。

信任边界需要明确：

- 已启用的插件页面与 CPAMP Console 同源，可以读取 `localStorage['cli-proxy-auth']` 等 Console 存储，也可以访问 Console 源下的相对路径与接口。
- 在 External 模式下，插件页面可以借此横向调用 CPAMP 管理 API；插件页面内的 XSS 也会以 Console 源为影响范围。
- CPAMP 将 `enc::v2::` 的 `localStorage` 混淆密钥与官方 CPAMC 对齐（`${SECRET_SALT}|${host}`），并对早期 CPAMP v2 会话执行一次性自动迁移，已有用户无需重新登录。
- 请只安装并启用你信任的插件；来源不明的插件不应启用。

非沙箱防护仍然完整保留：

- **路径规范与重定向限制**：Gate A 规范化路径并拒绝 `..`、编码穿越、重复斜杠与非规范段；`Location` 必须是单值且留在应答插件自身的前缀内，多值或越界重定向一律拒绝。
- **响应头加固**：只保留表示型响应头白名单（`Content-Type`、`Content-Length`、`Content-Encoding`、`Content-Language`、`Content-Disposition`、`ETag`、`Last-Modified`、`Cache-Control`、`Expires`、`Vary`、`Accept-Ranges`、`Content-Range` 以及经过校验的 `Location`）；强制附带 `X-Frame-Options: SAMEORIGIN`、`X-Content-Type-Options: nosniff`、`Referrer-Policy: no-referrer`；剥离 `Set-Cookie`、`Clear-Site-Data`、`NEL`、`Report-To`、`Reporting-Endpoints`、`Strict-Transport-Security`、`Alt-Svc`、`Service-Worker-Allowed`、`Content-Security-Policy` 与 `Access-Control-*`。转发给上游前会始终剥离 `Cookie` 与 `Cookie2`，并对插件资源请求额外剥离 `Referer`。
- **方法限制**：`OPTIONS /v0/resource/plugins/*` 返回 `405`，且不附带任何 CORS 头。
- **跨站防护**：插件资源请求校验 Fetch Metadata（`Sec-Fetch-Site` / `Sec-Fetch-Dest`），管理端点由 `RejectCrossSiteAdmin` 拒绝跨站请求。
- **既有不变量**：`v1.11.11` 的未认证保存密钥守卫（保存的 CPA 管理密钥永远不会附加到未认证请求）、Console 的 nonce CSP、Fresh / Upgrade 单写者围栏均保持不变；当 Fresh / Full Web 路由生效时，公开 Ingress 在 Embedded 与 External 两种 Full Web 模式下，对无前缀根路径 `/v0/management/*` 与 `/v8/management/*` 一律返回 `404`（External 模式下不再返回 `503`）。

插件资源命名空间在 CPA 侧是只读的：`pluginapi.ResourceRoute` 就是插件自己的页面（“the management UI menu label for this GET resource”），CPA 的插件宿主只对 GET 提供服务。需要接收输入的插件应注册 Management 路由——官方 Codex Invite 插件用 GET 从 `/v0/resource/plugins/codex-invite/invite` 提供页面，把发送动作 POST 到 `/v0/management/codex-invite/invite`。

写入会被哪一层拦下取决于部署形态，两层都会拒绝：

- **Full Docker（前置 Ingress）：** Ingress 自己接管插件资源命名空间，只有针对规范资源的裸 `GET` 或 `HEAD` 才会被转发给 Manager；其他方法在传输边缘即以 `404` 拒绝，既不会到达 Manager，也不会到达 Gateway。
- **仅 Manager（无 Ingress）：** Manager 仅允许 `GET`/`HEAD`/`POST`/`PUT`/`PATCH`/`DELETE`，其他方法（如 `OPTIONS`、`TRACE`）直接返回 `405`；写请求（`POST`/`PUT`/`PATCH`/`DELETE`）仅在 `Sec-Fetch-Site: same-origin` 时放行，非同源或缺失 `Sec-Fetch-Site` 的写请求在 Manager 层即被 `403` 拒绝。抵达 CPA 资源路由的同源写请求仍按 CPA 自身语义返回 `404`（资源路由只支持 GET）。

Manager 会对每个插件资源请求校验 Fetch Metadata（`Sec-Fetch-Site` / `Sec-Fetch-Dest`），规则如下：

- `Sec-Fetch-Site: same-origin`：放行 `GET`/`HEAD`/`POST`/`PUT`/`PATCH`/`DELETE`，不限 `Sec-Fetch-Dest`（含同源 `script`/`style`/`worker`/`font`/`empty` 子资源）。
- `Sec-Fetch-Site` 为 `same-site`、`none` 或缺失：仅放行 `GET`/`HEAD`；不再依赖 `CPAMP_PUBLIC_ORIGIN`、私有 IP 或转发头回退。
- `Sec-Fetch-Site: cross-site`：仅放行 `Sec-Fetch-Dest: document` 的顶层 `GET`/`HEAD` 导航，拒绝跨站子资源加载（`iframe`/`script`/`style`/`image`/`empty`）与全部跨站写请求（`403`）。
- 未知或多值 `Sec-Fetch-*` 头按 fail-closed 返回 `403`。

响应头白名单与重定向限制对写入与读取一视同仁。

## CPA v8.1.29 插件管理路由发现

CPA `v8.1.29` 起，插件可以在 `GET /v8/management/plugins` 的 `management_routes` 中声明自己的管理路由。CPAMP 会：

- 从已保存 CPA 连接读取 `management_routes`（按连接指纹缓存、TTL 与 singleflight，插件或连接变更后立即失效）。
- 将 `/v8/management/plugin-routes/<插件 id>/<子路径>` 代理给已认证管理员，使用服务端保存的 CPA 管理密钥；指向 `/v8/management/plugin-routes` 的不完整或非规范路径（如缺少 `<subpath>`、末尾带 `/`、点段/编码段）以及未暴露的 `/v8/management/*` 子树（含仅供内部发现的 `GET /v8/management/plugins`）均返回 `404`。Go 代理对所有 `/v8/management/plugin-routes/*` 响应剥离 `Set-Cookie`/`Set-Cookie2`（含 chunked trailers），不会因插件 `2xx` 重置 `callerAuthGuard` 或因插件 `401`/`403` 锁死 External 保存凭证；针对 `GET /v8/management/plugin-routes/<插件 id>/cpamp-ext/<插件 id>/manifest` 额外强制 `Accept-Encoding: identity`、3 秒超时与 64 KiB 响应上限。
- 对注册在 `/v0/management/<插件路由>` 的插件路由做准入：先校验 `cpaBuiltinManagementPathHeads` 内置 slug 保留，插件路由永远不会遮蔽内置 CPA 管理路径，也不能绕过 `api-keys`、`config.yaml`、`config` 或 External 凭证门禁。
- **自动声明路由转发**：在 Full Web 模式下，插件页面通过静态早启动路由 shim 将插件声明在 `management_routes` 中的 `/v0/management/<subpath>` 路由自动经 Plugin Host Bridge v1（`target: "route"`）转发，由宿主代发到 `/v8/management/plugin-routes/<id>/*`；仅在 `bridge.mode === 'full-web'` 且 `bridge.pluginRouteBase !== null` 时生效，`panel-lite` 或未暴露 scoped 插件路由能力时原样直通。
- 在 CPA `< v8.1.29` 上，路由发现会优雅降级（视为不支持），不影响核心功能；当 Fresh / Full Web 路由生效时，公开 Ingress 仍对 `/v8/management/*` 返回 `404`。扩展清单协议、原生 UI 套件与开发规范见 [第三方插件开发与开放接入](../reference/plugin-development.md)。
- **CPA 内置 `/v0/management/*` 退役时间表**：CLIProxyAPI 计划于 **2027-01-01 00:00 UTC** 退役内置 `/v0/management/*` 管理端点（迁移到 `/v8/management/*`）；插件自定义的 `/v0/management/<subpath>` 管理端点与 `/v0/resource/plugins/*` 插件资源路径不受影响。

## 主题同步与宿主样式

插件页面与 Console 同源，宿主可以直接把主题写入同源 iframe 的 DOM，并以 `postMessage` 作为兼容回退。Console 在 iframe 加载完成、自身主题变化以及页面重新导航后，向同源文档注入主题属性（`data-cpamp-plugin-host`、`data-theme`、`theme-dark` / `theme-light` 类）与置于 `@layer cpamp-base` 中的 `<style id="cpamp-plugin-host-style">`（当插件通过 `<html data-cpamp-ui="native">` 或 Manifest `ui.nativeKit` 显式启用时，还会注入同层 `#cpamp-plugin-native-ui` 原生视觉套件与透明画布），其中包含管理界面已可见的 CSS 自定义属性（`--app-*`、`--bg-*`、`--text-*`、`--border-*`、`--primary-*` 等）；写入通过有界 `MutationObserver` 观察，避免对插件 DOM 的无界扫描。同时仍向 iframe 的 window 发送 `cpamp:plugin-theme`、`cpamp:plugin-locale` 与 `cpamp:plugin-host-context` 消息：

```json
{
  "type": "cpamp:plugin-theme",
  "version": 1,
  "theme": "light",
  "themeAttribute": "white",
  "hostAttribute": "data-cpamp-plugin-host",
  "variables": { "--primary-color": "#409eff" }
}
```

- 因为文档同源，`targetOrigin` 严格使用 Console 自身同源（`window.location.origin`），**绝不回退为 `*`**；消息中不含任何凭证或管理密钥，只有管理界面已可见的主题变量及非敏感展示元数据。
- 插件无需任何改造即可跟随主题（未声明原生套件的既有 CPAMC 插件保留实心不透明 `--app-surface-strong` 背景）；监听 `message` 的插件可主动应用变量与实时上下文。
- 对普通插件页，Console 仅接收同源 `cpamp:plugin-ready` 以重发主题与上下文；若插件通过扩展 Manifest（`schemaVersion: 1`）显式声明了 `account-detail` 抽屉标签，Console 还会接受经过每文档轮换 `channelToken` 与四重门禁校验的 `cpamp:plugin-resize`（`[120, 4000]` px）及四项受限 `cpamp:plugin-action`（`refresh-account`、`notify`、`open-tab`、`start-reauth`），详见 [第三方插件开发与开放接入](../reference/plugin-development.md)。
- `variables` 使用 CSS 自定义属性，可直接写入 `document.documentElement.style`。

消息回退的最小实现：

```js
window.addEventListener('message', (event) => {
  const data = event.data;
  if (!data || data.type !== 'cpamp:plugin-theme' || data.version !== 1) return;
  const root = document.documentElement;
  root.setAttribute(data.hostAttribute, data.theme);
  root.setAttribute('data-theme', data.themeAttribute);
  for (const [name, value] of Object.entries(data.variables)) {
    root.style.setProperty(name, value);
  }
});
```

## 插件页面和反向代理

插件页面资源通过 `/v0/resource/plugins/*` 访问，位置在站点根命名空间，而不是 `/api/v2/cpamp` 之下。自定义反向代理必须把该路径交给 CPAMP，否则页面可能空白。CPA `v8.1.29` 的插件管理路由 `/v8/management/plugin-routes/*` 仅在 CPAMP 内部由 Manager 代理；当 Fresh / Full Web 路由生效时，无论 Embedded 还是 External Full Web 模式，公开 Ingress 都对无前缀根路径 `/v0/management/*` 与 `/v8/management/*` 一律返回 `404`（External 模式下不再返回 `503`）。

常见问题：

- 插件未启用或没有注册菜单。
- 插件资源文件缺失。
- 反向代理路径错误。
- 插件版本与 CPA runtime 不兼容。
- 插件配置缺少必填项。
- 插件页面使用了外部、`data:` 或 `blob:` 地址：只支持 `/v0/resource/plugins/<插件 id>/` 前缀下的资源。
- 插件页面依赖 Console 存储或同源接口：这是同源信任模型的一部分，只应启用可信插件。

## CPA 版本升级回归清单

CPAMP v2 仅支持 CPA v8（当前 `v2` 内置受管运行时固定为官方 `v8.1.29`，历史 `v2.0.0-beta.1` / `beta.2` 为 `v8.0.55`、`v2.0.0-beta.3`–`v2.0.0-beta.7` 为 `v8.1.12`；拒绝低于 v8 的版本与 9+，本版本也不承诺未来主版本的资格）。当更新所固定的 CPA v8 版本时，必须回归：

1. **插件 v0 接口**：`/v0/management/plugins`、`/v0/management/plugins/<id>/enabled`、`/v0/management/plugins/<id>/config`、`/v0/management/plugin-store` 仍存在且语义不变。插件启停与配置只在 `v0` 提供，`/v8/management` 不替代它们。
2. **管理路径归属**：`cpaBuiltinManagementPathHeads` 必须与 CPA 当前内置路由一致。"非内置即插件"的判断一旦错位，插件接口会被误判为内置或反之。
3. **`pluginabi` 版本**：`pluginabi.SchemaVersion`（v8.0.44 为 7）与插件商店中插件的兼容性；版本不一致会导致安装成功但无法加载。
4. **资源前缀**：`/v0/resource/plugins/<id>/` 前缀自 `v8.0.13` 至 `v8.1.29` 未变，升级后重新验证一次插件页面打开与主题同步。
5. **管理路由发现**：在 CPA `v8.1.29` 上验证 `management_routes` 发现、`/v8/management/plugin-routes/<id>/*subpath` 代理、内置 slug 保留、Full Web 下插件声明路由的自动转发与 `< v8.1.29` 的优雅降级。

## 安全边界

- 插件是可执行扩展，应像部署服务端代码一样审查来源、权限和更新；已启用的插件页面与 Console 同源。
- CPAMP 展示插件元数据并代理管理操作，不保证第三方插件安全或兼容。
- 未认证请求永远不会获得保存的 CPA 管理密钥；插件管理代发只在已认证管理员会话下发生。
- 不要把插件目录、配置或密钥放入公开日志和 Issue。
- 生产升级后观察[仪表盘](./dashboard.md)、[请求监控](./monitoring.md)和[日志](./logs.md)。
