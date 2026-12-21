---
title: 第三方插件开发与开放接入
description: 基于 CPA v8.1.29 与 CPAMP v2 的第三方插件双层开放接入规范：同源 CPAMC 零改造兼容（Panel Lite 直接同源；Full Web 自动声明路由转发）、Extension Manifest v1、Plugin Host Bridge v1（window.parent.__CPAMP_PLUGIN_HOST__ 的 getBridgeContext() / request() / refreshBridge()）、原生视觉套件、account-detail 抽屉扩展标签、统一 OAuth 登录网格与作者检查清单。
---

# 第三方插件开发与开放接入

CPAMP v2 为 CPA 第三方插件提供**双层开放接入模型**：既让遵循官方 CPAMC（`router-for-me/Cli-Proxy-API-Management-Center`）约定的既有页面、静态资源与基础 OAuth 入口开箱即用（Panel Lite 下直接同源访问 CPA `/v0/management/*`；Full Web 下 `management_routes` 声明的插件自有 `/v0/management/<subpath>` 路由由静态早启动路由 shim 自动经 Plugin Host Bridge v1 转发），也为需要接入 Full Web 管理接口与深度融入 CPAMP 视觉、账号工作区的插件提供声明式增强协议与 Plugin Host Bridge v1。

> **开发前置基线**：扩展 Manifest 与管理路由发现要求运行在 **CPA `>= v8.1.29`** 与 **`pluginabi` `schema_version >= 6`**（该版本起插件管理 JSON 响应保留原始文本而非强制 HTML 转义；多提供商 OAuth 标识符与条目标签需 `schema_version >= 10`）。

## 双层开放接入模型

| 能力维度 | Tier 1：同源 CPAMC 兼容（含 L1 自动声明路由转发） | Tier 2：CPAMP 原生开放接入扩展（Manifest v1） |
| --- | --- | --- |
| 运行载体 | 站点根路径 `/v0/resource/plugins/<pluginId>/*` 同源 iframe | 同源 iframe + 可选 `GET /v0/management/cpamp-ext/<pluginId>/manifest` |
| 默认画布背景 | 实心不透明 `--app-surface-strong`（浅色 `#ffffff` / 深色 `#1b1f2a`） | 可选透明 iframe + 匹配 `color-scheme`，透出宿主 `.app-background` 渐变 |
| 宿主主题与上下文 | 自动注入 `@layer cpamp-base` CSS 变量、`data-cpamp-plugin-host`、`cpamp:plugin-theme` / `cpamp:plugin-locale` / `cpamp:plugin-host-context` | 额外启用原生视觉套件（`#cpamp-plugin-native-ui`，同样置于 `@layer cpamp-base`） |
| 网络探测开销 | 未声明 manifest 路由时 **0 次额外探测**（无 404 噪音） | 仅在插件显式声明 manifest 路由时拉取一次（含 Generation/SHA 缓存） |
| 全局品牌与图标 | 使用插件 metadata 名称、图标及默认 OAuth 条目 | 支持多语言名称/描述与暗色图标 `logoDark`（图标与名称同步至账号过滤标签、列表行、抽屉头与 OAuth 卡片；监控中心消费本地化名称） |
| OAuth 网格集成 | 自动接入统一 OAuth 与设备码网格（默认浏览器流程） | 声明 `flow`（`browser` / `device`）、`supportsCallback`、`region`、多语言提示与占位符 |
| 账号详情抽屉扩展 | 仅展示内置概览、配额、模型、配置、诊断标签 | 支持按插件自有 Provider 挂载最多 3 个 `account-detail` 懒加载扩展标签与受控 IPC 动作 |
| 管理接口与鉴权接入 | **自动声明路由转发**：Full Web 下静态早启动路由 shim 对 `management_routes` 声明的 `/v0/management/<subpath>` 同源路径自动经 Plugin Host Bridge v1（`target: "route"` -> `/v8/management/plugin-routes/<id>/*`）转发，宿主代发并补齐 `X-CPA-Plugin-Generation` 与可选 `X-CPA-Plugin-SHA256`（仅在产物摘要已上报时附带），管理密钥不暴露给插件；`panel-lite` 直接同源访问 CPA `/v0/management/*`；Full Web 默认 `rememberPassword = false`，不将管理密钥写入 `localStorage['cli-proxy-auth']` | **显式 `Host Bridge v1`**：`target: "config"` 配合 `ETag`/`If-Match` 条件配置、无插件登录表单、`refreshBridge`、`nativeKit`、抽屉标签与统一 OAuth 网格；按声明的 `managementRoutes` 白名单使用 `target: "route"` 代理 `/v8/management/plugin-routes/*`（`2 MiB` JSON 请求体上限 + `X-CPA-Plugin-Generation` 与可选 `X-CPA-Plugin-SHA256` 绑定） |

## 前置条件与 Manifest 发现契约

### 插件注册声明

插件在 CPA `GET /v8/management/plugins` 返回的 `management_routes` 中声明如下完全匹配的路由，即可启用 Tier 2 Manifest 发现：

```json
{
  "method": "GET",
  "path": "/v0/management/cpamp-ext/<pluginId>/manifest"
}
```

如果插件未有效启用（`effective_enabled: false`）、处于熔断状态（`fused: true`）、插件 ID 不合法、缺少正整数 `runtime_generation`，或未精确声明上述路由，Console 不会发起任何 manifest 请求。

### 宿主拉取与代理契约

Console 通过 `/v8/management/plugin-routes/<pluginId>/cpamp-ext/<pluginId>/manifest` 使用浏览器原生 `fetch()` 拉取扩展清单，并由 Go Manager 代理层实施强制边界防护：

| 环节 | 约束与防线 |
| --- | --- |
| 请求头与缓存 | 携带 `Accept: application/json`、`X-CPA-Plugin-Generation: <runtime_generation>`，以及（当产物摘要已上报时）可选的 64 位小写/大写十六进制 `X-CPA-Plugin-SHA256`；禁止重定向（`redirect: "error"`），`cache: "no-store"`；Console 按 `(pluginId, runtimeGeneration, artifactSha256)` 缓存已验证结果 |
| 超时与大小上限 | 前后端均强制 **3 秒（3000 ms）超时** 与 **64 KiB（65536 字节）硬上限**；Go Manager 代理向上游发送 `Accept-Encoding: identity`，若上游返回 `gzip`/`br` 等非 `identity` 压缩编码直接 `502` 失败关闭 |
| 响应类型与 JSON 边界 | 响应必须为严格 `application/json`（禁止 `text/html`、`application/octet-stream` 或缺失）；前端解析器强制深度 `<= 12`、总键数 `<= 512`、总节点数 `<= 2048`，并剥离 `__proto__`、`constructor`、`prototype` 等原型污染键 |
| `409` 代际错配重试 | 当上游返回 `409` 且 JSON `error`/`code` 为 `plugin_generation_mismatch` 或 `plugin_artifact_mismatch` 时，Console 自动清除缓存并刷新目录重试 **1 次** |
| Go 代理安全隔离 | Manager 对所有 `/v8/management/plugin-routes/*` 响应剥离 `Set-Cookie` / `Set-Cookie2`（含 chunked trailers）；`2xx` 响应不会重置 `callerAuthGuard`；External 模式下先执行既有拒绝预检（已拒绝连接返回 `409`），随后释放全局凭证锁且插件返回的 `401`/`403` **不会**锁死 External 凭证 |
| 客户端吊销隔离 | 当 `/plugins` 返回 `401`/`403`/`404` 或并发 manifest 请求返回 `401`/`403` 时，Console 立即原子清空已缓存目录与 manifest、中止同批请求、取消进行中的插件 OAuth 流程并关闭过期配置抽屉 |

> **通用路由载荷分级**：上述 `3s` / `64 KiB` / `Accept-Encoding: identity` 仅约束 `GET .../cpamp-ext/<pluginId>/manifest` 扩展清单发现请求；一般声明式插件管理路由 `/v8/management/plugin-routes/*` 的 Go 代理 JSON 请求体上限为 **`2 MiB`**（`2,097,152` 字节，超限返回 `413`，不支持的 `Content-Encoding` 返回 `415`），而传统 `/v0/management/*` 插件管理接口保持 **`256 KiB`** 上限。

### Manifest Schema v1 示例与字段表

```json
{
  "schemaVersion": 1,
  "ui": {
    "nativeKit": true,
    "shell": "contained"
  },
  "locales": {
    "zh-CN": { "name": "示例扩展", "description": "第三方账号与用量扩展" },
    "en": { "name": "Example Extension", "description": "Third-party account and usage extension" }
  },
  "providers": {
    "acme-cloud": {
      "name": "Acme Cloud",
      "locales": {
        "zh-CN": { "name": "Acme 云服务", "description": "支持 OAuth 与实时配额" }
      },
      "logo": "/v0/resource/plugins/acme-plugin/assets/logo.png",
      "logoDark": "/v0/resource/plugins/acme-plugin/assets/logo-dark.png",
      "oauth": {
        "flow": "device",
        "region": "Global",
        "supportsCallback": true,
        "description": {
          "en": "Sign in via Acme device verification code.",
          "zh-CN": "通过 Acme 设备码完成授权登录。"
        },
        "callbackHint": {
          "en": "Paste the full localhost redirect URL if remote callback fails.",
          "zh-CN": "远程回调无法自动完成时，请粘贴完整回调 URL。"
        },
        "callbackPlaceholder": "http://localhost:3000/callback?code=...&state=..."
      }
    }
  },
  "drawerTabs": [
    {
      "id": "quota-detail",
      "target": "account-detail",
      "providers": ["acme-cloud"],
      "label": { "en": "Acme Quota", "zh-CN": "Acme 配额" },
      "entry": "/v0/resource/plugins/acme-plugin/tabs/quota.html",
      "order": 10
    }
  ]
}
```

| 字段路径 | 类型 / 约束 | 说明 |
| --- | --- | --- |
| `schemaVersion` | 固定数字 `1` | 唯一受支持的 Manifest 版本；其他值或非数字一律失败关闭（丢弃整份清单） |
| `ui.nativeKit` | `boolean`（可选） | 为 `true` 时宿主向文档注入原生视觉套件并启用透明画布；设为 `false` 时压制套件激活 |
| `ui.shell` | `"contained"` \| `"full-bleed"`（可选） | `contained` 为插件整页自动增加与原生页面一致的内边距（桌面 `20px` / 移动 `12px`）；默认 `full-bleed` |
| `locales` | `Record<lang, { name?, description? }>` | 插件级多语言回退名称（`64` 字符）与说明（`240` 字符），最多保留 32 个合法语言标签 |
| `providers.<providerKey>` | 对象映射 | `<providerKey>` 会做小写与 `_`→`-` 规范化，并严格与插件服务端归属列表求交集 |
| `providers.<key>.name` / `locales` | 字符串 / 多语言映射 | Provider 展示名称，优先级：`provider.locales[lang]` > `provider.name` > `oauth_provider_entries[].name` > `manifest.locales` > 插件标题 |
| `providers.<key>.logo` / `logoDark` | 插件自有图片路径或内嵌位图 | 仅接受 `/v0/resource/plugins/<pluginId>/...` 或 `<= 64 KiB` 的 base64 `png`/`jpeg`/`webp`；严禁 `data:image/svg+xml` 与外链 |
| `providers.<key>.oauth.flow` | `"browser"` \| `"device"` | 控制统一 OAuth 网格与弹窗流程标识（默认 `"browser"`） |
| `providers.<key>.oauth.supportsCallback` | `boolean` | 是否在 OAuth 弹窗中展示远程回调 URL 粘贴步骤（默认 `true`） |
| `providers.<key>.oauth.region` | `string`（最长 `32`） | 展示在统一 OAuth 卡片副标题中，如 `Device code · CN` |
| `providers.<key>.oauth.description` | `string` \| `Record<string, string>` | 弹窗说明文案（最长 `240` 字符） |
| `providers.<key>.oauth.callbackHint` / `callbackPlaceholder` | `string` \| 多语言映射 | 远程回调步骤的提示与输入框占位符（清单上限 `240` 字符；`callbackPlaceholder` 在 OAuth 弹窗中渲染截断至 `160` 字符） |
| `drawerTabs` | 数组（每个插件最多保留 `3` 个） | 账号详情抽屉扩展标签列表；超额项将被忽略 |
| `drawerTabs[].id` | `^[a-z0-9][a-z0-9-]{0,47}$` | 同插件内必须唯一；对应内部 tab 标识 `plugin:<pluginId>:<tabId>` |
| `drawerTabs[].target` | 固定 `"account-detail"` | 当前仅支持账号详情抽屉；其他目标值会被过滤 |
| `drawerTabs[].providers` | `string[]`（可选） | 省略或空数组时自动绑定该插件的全部服务端自有 Provider；非空时与服务端归属集求交集 |
| `drawerTabs[].label` | `string` \| `Record<string, string>`（必填） | 标签页显示标题（最长 `32` 字符）；按当前语言回退 |
| `drawerTabs[].entry` | `"/v0/resource/plugins/<pluginId>/..."` | 严格绑定当前 `pluginId`（区分大小写），禁止查询参数、`#`、`..`、`\` 与末尾 `/` |
| `drawerTabs[].order` | `number`（可选，默认 `0`） | 排序权重；数值越小越靠前，同权重按 `tabId` ASCII 码点升序排列 |

### 服务端推导归属与内置保留键

为防止第三方插件劫持官方通道或其他插件的账号、图标与重认证入口，CPAMP 在浏览器端严格复现 CPA 的归属仲裁规则：

1. **参与资格**：仅 `effective_enabled !== false`、`fused !== true` 且 `plugin.id` 合法的插件参与计算。
2. **服务端归属交集**：插件可认领的 Provider 集合完全由 CPA `/v8/management/plugins` 服务端元数据推导：`oauth_provider` ∪ `oauth_providers[]` ∪ `oauth_provider_entries[].identifier` ∪ `quota_provider` ∪ `credential_provider(s)`。Manifest `providers` 与 `drawerTabs[].providers` 中超出该集合的任意键均被静默丢弃。
3. **内置 Provider 与别名保留集**：以下 `23` 个内置键及其下划线变体（如 `anti_gravity`、`gemini_cli`、`kimi_ai`、`x_ai`、`openai_compatibility`）**永久保留**，第三方插件无法将其用于品牌覆盖、OAuth 卡片、重认证或抽屉标签：
   `codex`、`anthropic`、`claude`、`antigravity`、`anti-gravity`、`gemini`、`gemini-cli`、`aistudio`、`vertex`、`qwen`、`iflow`、`kimi`、`kimi-ai`、`xai`、`x-ai`、`grok`、`devin`、`meta`、`muse`、`siwc`、`openai`、`openai-compatibility`、`unknown`。
4. **确定性仲裁与平局决胜**：当多个启用插件同时声明同一外部 Provider 时，优先选择**有限 `priority` 数值更高**者（未配置或非有限值默认视为 `0`，与 CPA `internal/pluginhost/snapshot.go` 一致）；`priority` 相同时按 `plugin.id` 的 **ASCII 码点升序（`<`）** 决胜（例如 `'Z-plugin' < 'a-b' < 'a-plugin' < 'a_b'`）。

## Opt-In 原生视觉套件与启动模板

### 启用与退出方式

- **启用方式（任选其一）**：
  - 在插件 HTML 根节点添加 `<html data-cpamp-ui="native">`（可同时加 `data-cpamp-shell="contained"`）；
  - 或在扩展 Manifest 中声明 `"ui": { "nativeKit": true, "shell": "contained" }`。
- **退出覆盖**：
  - 在插件 `<head>` 中加入 `<meta name="cpamp-native-ui" content="off">` 可强制关闭原生视觉套件，即使 Manifest 中设为 `true` 也会退回常规样式；
  - 若插件自行管理暗黑/浅色主题属性，可设置 `<html data-cpamp-theme="self">`，宿主将不再覆写 `data-theme`、`theme-dark`/`theme-light` 或 `color-scheme`，但仍注入 CSS 变量。

### 层叠优先级与透明画布机制

- 启用 `nativeKit` 后，iframe 容器切换为 `background: transparent` 并同步设置 `style="color-scheme: light|dark"`，使原生页面与抽屉能够自然透出宿主 `.app-background` 环境渐变；未声明接入的既有 CPAMC 插件则继续保持实心不透明 `--app-surface-strong`（浅色 `#ffffff` / 深色 `#1b1f2a`），避免暗色模式下透明背景导致文字对比度失真。
- 宿主注入的 `<style id="cpamp-plugin-host-style">` 与 `<style id="cpamp-plugin-native-ui">` **全部包裹在 `@layer cpamp-base { ... }` 中**，并保持在 `<head>` 最前端（后者紧随前者之后）。按照 CSS Cascade 规则，插件自身的无层（unlayered）样式以及 Tailwind v4 `@layer utilities` 的优先级始终高于 `@layer cpamp-base`，不会产生样式抢占。
- 当宿主将“视觉特效”切换为减弱（`data-visual-effects="reduced"`）时，宿主变量会自动关闭玻璃模糊（`--glass-backdrop-filter: none`）并将卡片背景回退为 `--app-surface-strong`。

### 最小可复制 HTML/JS 启动模板

插件页只需极少量标记与监听器，即可复用宿主字体、圆角、毛玻璃卡片、按钮、徽章与实时上下文协议：

```html
<!doctype html>
<html lang="zh-CN" data-cpamp-ui="native" data-cpamp-shell="contained">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Acme Extension</title>
  </head>
  <body>
    <main class="cpamp-page">
      <section class="cpamp-card">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;">
          <h2 id="title" style="margin:0;font-size:16px;">Acme Extension</h2>
          <span id="status-badge" class="cpamp-badge cpamp-badge-success">Ready</span>
        </div>
        <p id="summary" style="margin:12px 0;color:var(--text-secondary);">Waiting for host context...</p>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button id="refresh-btn" type="button" class="cpamp-btn cpamp-btn-primary">Refresh Account</button>
          <button id="quota-btn" type="button" class="cpamp-btn cpamp-btn-secondary">Open Quota Tab</button>
        </div>
      </section>
    </main>

    <script>
      (() => {
        const HOST_ORIGIN = window.location.origin;
        let hostContext = null;

        function renderContext(ctx) {
          hostContext = ctx;
          const badge = document.getElementById('status-badge');
          const summary = document.getElementById('summary');
          if (ctx.account) {
            summary.textContent = `${ctx.account.accountLabel} (${ctx.account.provider}) · locale=${ctx.locale} · theme=${ctx.theme}`;
            badge.textContent = ctx.account.disabled ? 'Disabled' : (ctx.account.status || 'Active');
          } else {
            summary.textContent = `Plugin page mode · locale=${ctx.locale} · theme=${ctx.theme}`;
          }
        }

        window.addEventListener('message', (event) => {
          if (event.origin !== HOST_ORIGIN || event.source !== window.parent) return;
          const data = event.data;
          if (!data || typeof data !== 'object') return;

          if (data.type === 'cpamp:plugin-host-context' && data.version === 1) {
            renderContext(data);
          } else if (data.type === 'cpamp:plugin-theme' && data.version === 1 && data.variables) {
            for (const [key, value] of Object.entries(data.variables)) {
              document.documentElement.style.setProperty(key, value);
            }
          } else if (data.type === 'cpamp:plugin-locale' && data.version === 1) {
            document.documentElement.lang = data.locale;
            document.documentElement.dir = data.dir || 'ltr';
          }
        });

        function postDrawerAction(payload) {
          if (!hostContext || !hostContext.channelToken || !hostContext.account) return;
          window.parent.postMessage(
            {
              type: 'cpamp:plugin-action',
              channelToken: hostContext.channelToken,
              selectionKey: hostContext.account.selectionKey,
              ...payload,
            },
            HOST_ORIGIN
          );
        }

        document.getElementById('refresh-btn').addEventListener('click', () => {
          postDrawerAction({ action: 'refresh-account' });
        });
        document.getElementById('quota-btn').addEventListener('click', () => {
          postDrawerAction({ action: 'open-tab', tab: 'quota' });
        });

        window.parent.postMessage({ type: 'cpamp:plugin-ready' }, HOST_ORIGIN);
      })();
    </script>
  </body>
</html>
```

## `account-detail` 抽屉标签协议与安全门禁

### 挂载时机与上下文脱敏

- **懒加载**：只有当用户在账号详情抽屉选中某个 `plugin:<pluginId>:<tabId>` 标签时，Console 才会挂载对应 iframe（初始默认高度 `360px`）。
- **加载后强校验**：iframe `onLoad` 触发且正式校验当前 `iframe.contentWindow.location.pathname` 属于 `/v0/resource/plugins/<pluginId>/...` 后，宿主才会注入样式、生成 `channelToken` 并下发 `cpamp:plugin-host-context`；`about:blank`、外部地址或跨插件路径会立刻失败关闭并断开桥接器。
- **非敏感上下文载荷**：`cpamp:plugin-host-context` 中的 `account` 字段仅包含操作与展示所需的非敏感元数据（`selectionKey` 为宿主不透明复合键 `fileName + "\u0000" + authIndex`，插件在动作消息中原样回传即可），**绝不包含**凭证 JSON、OAuth `access_token`/`refresh_token`、API Key 或管理员/CPA Management Key：

```json
{
  "selectionKey": "acme-1.json\u0000auth-1",
  "fileName": "acme-1.json",
  "authIndex": "auth-1",
  "provider": "acme-cloud",
  "accountLabel": "user@example.com",
  "status": "active",
  "disabled": false,
  "runtimeOnly": false,
  "quotaProvider": "acme-cloud",
  "quotaPluginId": "acme-plugin"
}
```

### 通道令牌轮换与自适应高度

- **每文档轮换 `channelToken`**：每次同源文档加载或点击重试时，宿主都会通过 `crypto.getRandomValues` 重新生成随机 `channelToken`；旧文档或重载前的令牌立即作废，无法重放。
- **自适应高度 `[120, 4000]` px**：宿主在 `onLoad` 后绑定 `ResizeObserver` 监听 `documentElement` 与 `body` 的 `scrollHeight`（默认 `100ms + rAF` 防抖），同时也接收经过来源与 `channelToken` 校验的 `{ type: "cpamp:plugin-resize", channelToken, height }` 消息，并将最终高度钳制在 `[120, 4000]` 像素区间。

### `cpamp:plugin-action` 四重门禁与动作白名单

宿主对每一条 `cpamp:plugin-action` 消息按顺序执行 **4 道强制门禁**，任意一项不匹配即静默丢弃：

1. **门禁 1（Origin）**：`event.origin` 必须严格等于 Console 当前 `window.location.origin`（永不使用 `'*'`）。
2. **门禁 2（Source）**：`event.source` 必须严格等于当前挂载的 `iframe.contentWindow`。
3. **门禁 3（令牌与账号绑定）**：非空 `channelToken` 必须等于当前文档令牌，且 `selectionKey` 必须为严格相等的非空字符串。
4. **门禁 4（实时归属路径）**：即时读取 `iframe` 当前同源 `pathname` 并校验其仍属于 `/v0/resource/plugins/<pluginId>/...`；若读路径异常（如被导航至跨域或不可读文档）则失败关闭。

允许的动作仅限以下 **4 项白名单**：

| `action` | 载荷参数 | 冷却时间 | 行为与附加门禁 |
| --- | --- | --- | --- |
| `refresh-account` | 无额外参数 | `1500 ms` | 刷新当前选中账号凭证列表；若该账号支持配额刷新则同步触发配额查询 |
| `notify` | `tone`: `"info"` \| `"success"` \| `"warning"` \| `"error"`；`message`: `string` | `2000 ms` | 对 `message` 执行单遍纯文本脱敏并截断至 `200` 字符后弹出全局通知 |
| `open-tab` | `tab`: `"overview"` \| `"quota"` \| `"models"` \| `"config"` \| `"diagnostics"` | `500 ms` | 仅允许跳转原生抽屉标签，并复核目标插件当前仍拥有该账号；切换配置标签时走未保存确认 |
| `start-reauth` | 无额外参数 | `2000 ms` | 禁止 `runtimeOnly` 账号；校验脏配置放弃确认 `confirmConfigurationDiscard()`，并在弹窗确认前后双重校验连接指纹、插件实例与所有权 |

## 统一 OAuth 登录网格与安全重认证

- **统一网格呈现**：插件 OAuth 入口不再单独拆分到独立区块，而是与内置提供商并排显示在同一个“OAuth 与设备码登录”网格中，并在标题旁附加扩展图标徽章。
- **元数据映射与暗色图标**：当扩展 Manifest（或 CPA `oauth_provider_entries`）提供 `flow`、`region`、`logoDark`、`description`、`callbackHint`、`callbackPlaceholder` 时，卡片副标题会渲染流程类型与区域（例如 `设备码 · Global` / `浏览器 OAuth · Global`），暗色主题自动切换 `logoDark`，弹窗复用对应文案与远程回调占位符。
- **实例身份作用域防串台**：每次插件 OAuth 尝试绑定完整的实例身份 `pluginId + runtimeGeneration + artifactSha256`。一旦插件在认证期间被停用、熔断、升级、卸载、吊销，或优先级仲裁导致该 Provider 易主，Console 会立即中止轮询、重置本地尝试状态并自动关闭过期弹窗。
- **单次验证 Re-auth**：从账号工作区发起重认证时，会生成绑定当前连接指纹与目标 `oauthProvider` 的 `sessionStorage` 一次性会话；`/oauth?accountReauth=...#oauth-provider-<id>` 仅在核验该会话未完成且双字段匹配后才展示横幅并自动拉起弹窗。若同一 Provider 存在多插件冲突或同一插件暴露多个 OAuth 入口，系统会跳转到 `/oauth` 并提示用户手动选择，绝不猜测目标入口。

## Plugin Host Bridge 与管理接口接入（Full Web & 直连 CPA 兼容）

> **可用性基线声明**：**Plugin Host Bridge v1**（`window.parent.__CPAMP_PLUGIN_HOST__`、`getBridgeContext()`、`request()`）与 `/v8/management/plugin-routes/*` 的 **`2 MiB`** JSON 请求体上限已在 **`v2.0.0-rc.1`** 发布（此前的 `v2.0.0-beta.1`–`beta.7` 不含此能力）；而 **L1 自动声明路由转发（静态早启动路由 shim）、`host.refreshBridge()` 以及 Fresh 生效时的 `404` 统一** 目前位于 CPAMP **`dev`** 分支，面向即将发布的 **`v2.0.0-rc.2`**。既有 CPAMC 插件可直接使用 Panel Lite（由 CPA `:8317` 直接托管）；在 Full Web 模式下，插件声明在 `management_routes` 中的插件自有 `/v0/management/<subpath>` 路由会由静态早启动路由 shim 自动经 Plugin Host Bridge v1 转发，其余管理调用（内置 `/v0/management/*` 端点、`target: "config"`、条件配置、抽屉与原生套件等）按本节显式接入。

### 为什么 Full Web 通过 Host Bridge 发起管理调用

- **公开入口拒绝直调 `/v8/management/*`**：当 **Fresh / Full Web 路由生效时**，CPAMP Full Web 的公开 Ingress 在 **Embedded 与 External 两种模式下**对无前缀根路径 `/v8/management/*` 与 `/v0/management/*` 一律 fail-closed 返回 **`404`**（不再在 External 模式下返回 `503`，即便在共用前缀模式下也不对外放行）。已认证管理调用全部收敛在 `/<control-prefix>/api/v2/cpamp/v8/management/*`。
- **默认无持久化明文密钥且纯 Bearer 鉴权**：Full Web 默认 **`rememberPassword = false`**，管理员密钥仅驻留宿主内存而**不会**持久化写入 `localStorage['cli-proxy-auth']`（即使勾选记住密码，`cli-proxy-auth` 中保存的也是混淆后的 Console 存储而非原始 CPA Management Key）；同时 Go Manager 服务端仅认 `Authorization: Bearer <adminKey>` 请求头，不依赖浏览器 Cookie 鉴权（除非运维显式开启同源前置认证 Cookie）。
- **宿主代发零密钥泄漏**：插件调用 `window.parent.__CPAMP_PLUGIN_HOST__.request(window, req)` 或 `postMessage` `cpamp:plugin-request` 后，由宿主在父窗口内存完成严格校验的原生 `fetch()` 并注入 `Authorization` 头，插件页无需也无法接触管理员密钥或 CPA 管理密钥。

### Tier 1 自动声明路由转发（L1）与实测边界

在 Full Web 模式下，Manager 为同源插件 HTML 文档注入静态早启动脚本 `<script data-cpamp-plugin-route-shim="1">`：该 shim 仅在 `bridge.mode === 'full-web'` 且 `bridge.pluginRouteBase !== null` 时生效，对 `window.fetch` 与 `XMLHttpRequest` 中命中 `bridge.managementRoutes`（与 CPA `GET /v8/management/plugins` 的 `management_routes` 完全匹配）的同源 `/v0/management/<subpath>` 请求，自动改为经 Plugin Host Bridge v1（`target: "route"`）转发到 `/v8/management/plugin-routes/<id>/*`；其头白名单与 `Host Bridge` 一致，`Authorization`、`Cookie` 与 `X-CPA-Plugin-*` 不会被插件侧透传，`GET`/`HEAD` 遇到 `409 plugin_generation_mismatch` 时经 `refreshBridge` 一次性刷新并在 `status === "updated"` 时重试一次（写请求不重试）。`panel-lite` 或未暴露 scoped 插件路由能力（`pluginRouteBase === null`）时 shim 原样直通。

实测边界（3 条）：

1. **自带登录/密钥表单的插件**：若插件在发送请求前先读取插件私有存储（如自建登录状态），仍需要触发一次提交（任意非空占位值即可触发经桥接的路由请求），除非更新到 Tier 2 `Host Bridge v1`；CPAMP 不会写入或伪造插件私有凭证。
2. **内置 CPA `/v0/management/*` 端点**：不属于插件声明 `management_routes` 的内置 CPA 端点（例如 provider 配置读取或 `/v0/management/auth-files`）在 Full Web 下**不会**被自动转发。另需注意 CPA 的官方时间表：**CLIProxyAPI 计划于 2027-01-01 00:00 UTC 退役内置 `/v0/management/*` 端点**（迁移到 `/v8/management/*`），插件自定义管理端点与插件资源路径不受影响。
3. **流式、二进制与能力缺失**：`Host Bridge v1`（`request` 与 L1 声明路由的 `fetch()` 转发）只承载 **UTF-8 文本/JSON 载荷**；对二进制或流式响应（`text/event-stream`、`image/*`、`application/octet-stream`、`application/pdf`、`application/zip` 以及非 UTF-8 响应体），它会按 fail-closed 拒绝并返回 `unsupported_response_content_type` / `invalid_response_encoding`，不会将其透传到根路径 `/v0/management/*`，也不会静默破坏字节。因此流式（`EventSource` / WebSocket）与二进制传输（如 multipart 上传/下载、文件下载）不适用于 `Host Bridge v1`；这类场景以及未暴露 scoped 插件路由能力的连接需要按部署形态选择回退方式。

> **Embedded CPA 说明**：内置 CPA 部署不对外暴露 `:8317/management.html`，因此不存在 Panel Lite 或外部 CPA 原生面板回退；对内置 CPA 的 Full Web 用户，接入 `Plugin Host Bridge v1` 并向 [`cpamp-hq/plugins-store`](https://github.com/cpamp-hq/plugins-store) 提交适配条目是主路径（例如社区适配插件 `cpamp-workbuddy`）。仅在外部 CPA 部署下，才可回退到外部 CPA 原生的 `/management.html`（或 Panel Lite）。

当未声明的管理路由返回 `404`、二进制/SSE 响应被拒绝，或连接未暴露 scoped 插件路由能力时，CPAMP 会在插件页内按需显示可关闭的提示横幅；正常与已适配插件不显示该横幅。

### 同步门面 `window.parent.__CPAMP_PLUGIN_HOST__`（`version: 1`）

宿主在挂载插件 `<iframe>` 前即通过不可写、不可枚举的冻结全局对象安装 `window.__CPAMP_PLUGIN_HOST__`（`version: 1`），插件在内联 `<script>` 启动期（`window.onload` 触发前 **`0 ms`**）即可直接同步探测并调用：

- **`getBridgeContext(window)`**：返回深冻结的 `PluginHostBridgeContext`（`headers` 使用无原型冻结对象）。若调用方窗口未注册、已卸载、跨域、属于多层嵌套子孙窗口（`callerWindow.parent !== window`）、文档路径漂移出 `/v0/resource/plugins/<pluginId>/...`，或宿主已登出 / 目录吊销 / 插件被禁用或熔断，立即 fail-closed 返回 `null`。
- **`refreshBridge(window, options?): Promise<{ status, retryAfterMs?, bridge }>`**：按需触发一次合并目录刷新（`usePluginCatalogStore.refreshCatalogCoalesced()`）并返回刷新后的桥接上下文。调用方经 `resolveLiveRegisteredCaller(callerWindow)` 校验：未授权/未注册返回冻结的 `{ status: 'unavailable', bridge: null }`，已吊销返回 `{ status: 'revoked', bridge: null }`；每个 iframe 施加 **`3000 ms`** 冷却窗口，冷却期内返回 `{ status: 'throttled', retryAfterMs }` 且不重打上游目录接口；刷新后重新解析 `getLivePluginHostBridgeContextForWindow(callerWin)` 并校验同一文档 / 同一注册代际 / 未被取代；当桥接语义键变化，或 `typeof observedGeneration === 'number' && nextBridge && nextBridge.runtimeGeneration !== observedGeneration` 时返回 `status: 'updated'`。

`refreshBridge` 返回结构与状态：

| `refreshBridge` 返回字段 / 状态 | 类型 | 说明 |
| --- | --- | --- |
| `status` | `'updated'` \| `'unchanged'` \| `'throttled'` \| `'revoked'` \| `'unavailable'` \| `'failed'` \| `'superseded'` | 刷新终态；`throttled` 附带 `retryAfterMs`，`revoked` / `unavailable` 返回 `bridge: null`（`superseded` 在由 iframe 导航 / 注册代际变化 / 文档替换引起时 `bridge` 也为 `null`） |
| `retryAfterMs` | `number`（可选） | 命中每 iframe `3000 ms` 冷却窗口时距可再次刷新的剩余毫秒数 |
| `bridge` | `PluginHostBridgeContext` \| `null` | 刷新后重新解析的实时桥接上下文；`revoked`、`unavailable` 恒为 `null`，当 `superseded` 由 iframe 导航 / 注册代际变化 / 文档替换引起时同样为 `null` |
| `options.observedGeneration` | `number`（可选） | 调用方已知的 `runtimeGeneration`；与刷新后的 `nextBridge.runtimeGeneration` 不一致时视为 `'updated'` |

`PluginHostBridgeContext` 字段如下：

| `PluginHostBridgeContext` 字段 | 类型 | 说明 |
| --- | --- | --- |
| `version` | `1` | Bridge 协议版本（固定为 `1`） |
| `mode` | `"full-web"` \| `"panel-lite"` | Full Web 托管/外部模式为 `"full-web"`；同源轻量面板为 `"panel-lite"` |
| `pluginId` | `string` | 当前生效的插件 ID |
| `managementBase` | `string` | Full Web 为 `/<control-prefix>/api/v2/cpamp/v8/management`；同源轻量面板为 `/v8/management` |
| `pluginConfigUrl` | `string` | `${managementBase}/config/plugins/configs/${encodeURIComponent(pluginId)}` |
| `pluginRouteBase` | `string` \| `null` | 存在正整数 `runtimeGeneration` 时为 `${managementBase}/plugin-routes/${encodeURIComponent(pluginId)}`，否则 `null` |
| `runtimeGeneration` | `number` \| `null` | 正安全整数运行时世代号（CPA `< v8.1.29` 或缺失时为 `null`） |
| `artifactSha256` | `string` \| `null` | 64 位小写十六进制构建产物摘要，缺失或非法时为 `null` |
| `headers` | `Readonly<Record<string, string>>` | 包含 `X-CPA-Plugin-Generation` 与可选 `X-CPA-Plugin-SHA256`（仅在产物摘要已上报时附带；`runtimeGeneration === null` 时为空对象）；**绝不含** `Authorization`、管理密钥、Token 或 Cookie |
| `managementRoutes` | `ReadonlyArray<{ method: string; path: string }>` | 规范化后的插件声明路由白名单（大写 HTTP 方法 + `/v0/management/<subpath>`） |
| `credentials` | `"same-origin"` \| `"omit"` | 默认 `"omit"`；仅当显式启用同源 Edge Auth Cookie 开关时为 `"same-origin"` |
| `capabilities` | `readonly ("config" \| "plugin-routes" \| "host-request")[]` | 具备正整数 `runtimeGeneration` 时包含 `"plugin-routes"`，否则仅包含 `["config", "host-request"]` |
| `bridgeRevision` | `number` | 桥接语义上下文每次发生变化时单调递增的修订号 |

- **`request(window, req): Promise<PluginHostBridgeResponse>`**：

| 请求类别 / 约束面 | 契约详情 |
| --- | --- |
| `target: "config"` | `method` 允许 `"GET"` \| `"PUT"` \| `"PATCH"` \| `"DELETE"`（默认 `"GET"`，不开放 `HEAD`）；目标锁定 `bridge.pluginConfigUrl` |
| `target: "route"` | `method` 允许 `"GET"` \| `"HEAD"` \| `"POST"` \| `"PUT"` \| `"PATCH"` \| `"DELETE"`（默认 `"GET"`）；`path` 规范化为 `/v0/management/<subpath>` 并校验 `(method, fullPath)` 存在于 `bridge.managementRoutes`；支持内联 `?query` 与结构化 `query`（`string` 或 `Record<string, string \| readonly string[]>`，数组生成重复查询参数）；要求 `pluginRouteBase !== null`（否则抛 `plugin_routes_unavailable`）并自动注入 `X-CPA-Plugin-Generation` 与可选 `X-CPA-Plugin-SHA256`（仅在产物摘要已上报时附带） |
| 调用方校验与白名单请求头 | `req`、`req.headers` 与对象形式 `req.query` 必须为纯对象（拒绝 `Headers` / `URLSearchParams` / `Map` / `Set` / 自定义原型）；允许的请求头严格限于 **`Accept`**、**`Content-Type`**、**`If-Match`**、**`If-None-Match`**（拒绝 `Authorization`、`Cookie`、`X-CPA-Plugin-*`、CRLF 与重复大小写键）；`body` 必须为 `string`（`GET`/`HEAD` 禁带 `body`），且仅承载 UTF-8 文本/JSON 载荷，UTF-8 字节长度 **`<= 2 MiB`**（`2,097,152` 字节） |
| 传输上限与安全响应头 | 响应体硬上限 **`4 MiB`**（`4,194,304` 字节，前置 `Content-Length` 检查 + 流式截断并立即取消 stream）；有限超时默认 **`30,000 ms`**（可配 `100`–`60,000 ms`，覆盖响应头与流式读取全过程）；禁止重定向（`redirect: "error"`，`redirect_blocked`），但允许非重定向 **`304 Not Modified`**（空 `body`）；安全响应头白名单仅透出 **`etag`**、**`content-type`**、**`cache-control`**、**`retry-after`**、**`x-cpa-version`** |
| 冻结响应结构 | 返回冻结对象 `{ ok, status, statusText, etag, contentType, headers, body, errorCode }`；非 `2xx` JSON 响应会按 `code` → 字符串 `error` → `error.code` 提取 `errorCode`（其余返回 `null`） |
| 启动期与中止生命周期 | 在同一文档首次触发 iframe `load` 之前发起的启动期请求**会跨过首次 `load` 正常完成**；若后续发生真实文档替换/重载、`pagehide`、登出或作用域变更、插件禁用/熔断/吊销、调用方 `signal` 中止，或 `target: "route"` 在途期间 `(runtimeGeneration, artifactSha256)` 变更（`runtime_changed`）/ 声明路由移除（`route_revoked`），宿主立即中止底层 `fetch()` 并清理所有监听器 |

### 异步 `postMessage` 协议（`version: 1`）

对于习惯消息总线或跨异步帧边界调用的场景，宿主同时提供严格同源（`event.origin === window.location.origin`）且校验 `event.source` 的版本化协议（`version: 1`）：

- **`cpamp:plugin-host-context`（Host → Plugin）**：新增 `bridge: PluginHostBridgeContext | null` 字段；在 `account-detail` 抽屉中附带非空 `channelToken`（普通菜单页为 `null`）。
- **`cpamp:plugin-ready`（Plugin → Host）**：插件发送 `{ type: "cpamp:plugin-ready" }` 后，宿主立即重推一次最新 `cpamp:plugin-host-context`（包含抽屉标签当前 `channelToken`），确保晚于 `iframe` `load` 事件才完成脚本初始化的页面也能即时拿到上下文。
- **`cpamp:plugin-request` / `cpamp:plugin-request-result`（双向）**：
  - 插件发送 `{ type: "cpamp:plugin-request", version: 1, requestId, channelToken?, request }`；宿主校验后调用统一传输层并回复 `{ type: "cpamp:plugin-request-result", version: 1, requestId, channelToken?, ok: true, response }` 或 `{ ..., ok: false, error: { code, message } }`。
  - `requestId` 必须为长度 `1`–`128` 的非空可打印 ASCII（`0x20`–`0x7e`，禁止前后空白与控制字符）；在 `account-detail` 抽屉标签中**必须**携带当前文档 `channelToken`，宿主在回包中原样回显；若在途期间文档实例变更或 `channelToken` 轮换，过期回包会被静默丢弃。
- **`cpamp:plugin-refresh-bridge` / `cpamp:plugin-refresh-bridge-result`（双向）**：
  - 插件发送 `{ type: "cpamp:plugin-refresh-bridge", version: 1, requestId, channelToken?, observedGeneration? }` 触发宿主合并目录刷新（`refreshCatalogCoalesced`）；宿主先检查吊销/不可用状态，随后实施每 iframe **`3,000 ms`（3 秒）冷却窗口**，并在返回 `"updated"` 或 `"revoked"` 时强制广播最新 `cpamp:plugin-host-context`。
  - 宿主回复 `{ type: "cpamp:plugin-refresh-bridge-result", version: 1, requestId, channelToken?, status, retryAfterMs?, bridge }`，其中 `status` 涵盖以下 **7 个终态**：
    - `"updated"`：桥接语义已更新或 `bridge.runtimeGeneration !== observedGeneration`；
    - `"unchanged"`：目录刷新成功且桥接语义未变化；
    - `"throttled"`：命中 `3,000 ms` 冷却期（附带 `retryAfterMs`，期间不重打上游目录接口）；
    - `"superseded"`：被更新一轮强制刷新、目录失效或连接作用域切换取代；
    - `"revoked"`：管理会话或目录访问已被吊销（`bridge: null`）；
    - `"unavailable"`：插件宿主能力不可用或插件全局开关已关闭（`bridge: null`）；
    - `"failed"`：目录刷新请求失败（保留当前 `bridge` 快照）。
- **同产物抽屉实例保留（Same-Artifact Retention）**：在 `account-detail` 抽屉中，当 `runtimeGeneration` 升级而 `artifactSha256` 保持不变（且插件仍启用、未熔断并保留 Manifest 路由）时，`AccountPluginTab` 不会销毁重建 iframe，而是保留当前文档与 `channelToken` 并投递 `cpamp:plugin-refresh-bridge-result`；一旦 `artifactSha256` 变更（或缺失）或插件被禁用/熔断/吊销，抽屉会立即卸载旧文档、中止在途请求并在重载后轮换全新 `channelToken`。

### Go Manager 代理体上限与分级边界

| 接口范围 | Go Manager 代理限制与响应码 |
| --- | --- |
| `/v8/management/plugin-routes/*`（Scoped 插件路由） | JSON 请求体上限 **`2 MiB`**（`2,097,152` 字节，含分块与已知长度流，超限 **`413`**；不支持的 `Content-Encoding` 返回 **`415`**；对 `<= 2 MiB` 的 JSON 执行 `management_origin` 重写）；剥离 `Set-Cookie`/`Set-Cookie2` 与 trailers，隔离 `401`/`403` 防止 External 凭证误锁 |
| `/v0/management/*`（传统插件管理路由） | 请求体上限保持 **`256 KiB`**（`262,144` 字节） |
| `GET /v8/management/plugin-routes/<id>/cpamp-ext/<id>/manifest` | 响应上限 **`64 KiB`**（`65,536` 字节）、超时 **`3s`**、强制上游 `Accept-Encoding: identity` |
| 公开 Ingress `/v8/management/*` 与 `/v0/management/*` | 当 Fresh / Full Web 路由生效时，Embedded 与 External 模式均 fail-closed 返回 **`404`**（External 模式下不再返回 `503`；绝不在公开入口放行） |

### 状态码处置矩阵（`400` / `404` / `409`）与条件配置（`ETag` / `If-Match`）

对照 CPA `v8.1.29`（`plugins.go` 与 `config_v8.go`）及 Manager External 网关行为，插件应按 HTTP 状态码与 `response.errorCode` 分流处理：

- **`400 Bad Request`（请求头校验失败）**：`missing_plugin_generation`、`invalid_plugin_generation`、`invalid_plugin_sha256` 均属于 `400`（而非 `409`）。遇到时应发送 `cpamp:plugin-refresh-bridge` 由宿主补齐合法的 `X-CPA-Plugin-Generation`，以及（当产物摘要已上报时）可选的 `X-CPA-Plugin-SHA256`（若 `pluginRouteBase === null` 则视为不可用）；**切勿**在插件侧伪造请求头。
- **`404 Not Found`（插件停用或路由未注册）**：在 CPA `v8.1.29` 中，插件被禁用、缺少运行实例或命中未声明路由路径/方法时统一返回 **`404`（`plugin_route_not_found`）**，不存在 `plugin_disabled` 或 `plugin_not_ready` 错误码；请立即停止重试并呈现不可用状态。

**`409 Conflict` 7 类处置表**：

| 分类 | 典型 `errorCode` | 推荐处置 |
| --- | --- | --- |
| 1. 代际错配 | `plugin_generation_mismatch` | 发送 `cpamp:plugin-refresh-bridge`（或调用 `host.refreshBridge(window, { observedGeneration })`）后，仅当结果 `status === "updated"` 时**重试 1 次**原请求；L1 自动转发 shim 对 `GET`/`HEAD` 已自动执行此一次性刷新重试，写请求不重试 |
| 2. 产物错配 | `plugin_artifact_mismatch` | 触发 `cpamp:plugin-refresh-bridge`；若产物摘要已变化，应重同步状态或重载界面，切勿用旧前提盲目重试 |
| 3. 路由归属错配 | `plugin_route_owner_mismatch` | 请求路径归属与调用方插件身份不匹配；核对插件自身 `pluginId` 与桥接上下文，**不要**重试 |
| 4. 插件已熔断 | `plugin_fused` | 立即停止重试并向用户展示插件已熔断 / 停用提示 |
| 5. 配置并发落盘冲突 | `config_changed` | 未带 `If-Match` 写入 `target: "config"` 时发生并发修改；先重新 `GET` 最新配置与 `etag`，合并后再带 `If-Match` 重写 |
| 6. 插件业务 `409` | `sync_in_progress`、`revision_conflict` 等 | 按业务冲突提示、退避或重读最新状态处理；**不得**循环刷新桥接 |
| 7. External 预检拒绝 | `external_management_key_rejected` 等 | 直接提示用户当前上游 External CPA 连接异常；**不得**循环刷新桥接 |

- **条件请求与并发控制（`ETag` / `If-Match` / `If-None-Match`）**：
  - `target: "config"`（CPA `v8.1.29` `ConfigV8`）：`GET` 返回强引号 `response.etag`；`PUT`、`PATCH`、`DELETE` 携带强 `If-Match` 校验并发修改（过期返回 **`412 precondition_failed`**；未带 `If-Match` 并发改写返回 **`409 config_changed`**）。遇 `412` 或 `409 config_changed` 时，应先重新 `GET` 最新配置与 `etag`，合并变更后再附带 `If-Match` 提交；
  - `ConfigV8` `GET` 不评估 `If-None-Match`；而 **`If-None-Match` → `304 Not Modified`**（空响应体、`host.request()` 允许作为非重定向返回）适用于实现了条件轮询的自定义 `target: "route"` 处理器。

### 直连 CPA 与 Full Web 双模式兼容适配器（可复制片段）

以下无依赖适配器同时兼容 **CPAMP Full Web / 同源 Panel Lite（Host Bridge v1）** 与 **直连 CPA 独立打开** 两种场景，并兼顾独立菜单页与 `account-detail` 抽屉标签：

- **初始化握手**：在 `window.parent !== window` 时主动发送 `{ type: "cpamp:plugin-ready" }`，确保晚于 `iframe` `load` 才完成初始化的抽屉插件也能即时收到含 `channelToken` 的 `cpamp:plugin-host-context`。
- **独立直连 CPA 鉴权与版本说明**：当页面未处于宿主桥接环境（独立打开直连 CPA）时，**必须**通过 `options.getDirectHeaders` 注入直连鉴权头（注意不同 CPA/CPAMC 版本下 `localStorage['cli-proxy-auth']` 可能是明文 JSON，也可能是 `enc::v1::` / `enc::v2::` 混淆格式，建议通过插件自身认证上下文获取明文 Bearer Key）。此外，直连回退配置路径 `/v8/management/config/plugins/configs/<pluginId>` 面向 `CPA >= v8`（更早版本对应 `/v0/management/plugins/<id>/config`）。

```js
export function createPluginManagementClient(pluginId, options = {}) {
  let channelToken = null;
  let seq = 0;

  if (typeof window !== 'undefined') {
    if (typeof window.addEventListener === 'function') {
      window.addEventListener('message', (event) => {
        if (event.origin !== window.location.origin || event.source !== window.parent) return;
        const data = event.data;
        if (data && data.type === 'cpamp:plugin-host-context' && data.version === 1) {
          channelToken = typeof data.channelToken === 'string' && data.channelToken ? data.channelToken : null;
        }
      });
    }
    if (window.parent && window.parent !== window) {
      try {
        window.parent.postMessage({ type: 'cpamp:plugin-ready' }, window.location.origin);
      } catch {}
    }
  }

  function isPlainObject(value) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
    const proto = Object.getPrototypeOf(value);
    return proto === Object.prototype || proto === null;
  }

  function mergeHeaders(base, overrides, rejectDuplicateOverrides = false) {
    if (overrides !== undefined && !isPlainObject(overrides)) {
      throw Object.assign(new Error('headers must be a plain object'), { code: 'invalid_headers' });
    }
    const seenOverrideKeys = new Set();
    if (overrides) {
      for (const key of Object.keys(overrides)) {
        const lower = key.toLowerCase();
        if (rejectDuplicateOverrides && seenOverrideKeys.has(lower)) {
          throw Object.assign(new Error(`Duplicate header casing: ${key}`), { code: 'duplicate_header' });
        }
        seenOverrideKeys.add(lower);
      }
    }
    const merged = {};
    if (base !== undefined) {
      if (!isPlainObject(base)) {
        throw Object.assign(new Error('headers must be a plain object'), { code: 'invalid_headers' });
      }
      for (const [key, val] of Object.entries(base)) {
        if (!seenOverrideKeys.has(key.toLowerCase())) merged[key] = val;
      }
    }
    return overrides ? Object.assign(merged, overrides) : merged;
  }

  function detectHostFacade() {
    try {
      const parentWin = window.parent;
      if (!parentWin || parentWin === window) return null;
      const host = parentWin.__CPAMP_PLUGIN_HOST__;
      return host && host.version === 1 ? host : null;
    } catch {
      return null;
    }
  }

  function refreshBridge(observedGeneration, timeoutMs = 5000) {
    const requestId = `req-${++seq}-${Date.now().toString(36)}`;
    return new Promise((resolve, reject) => {
      const timer = window.setTimeout(() => {
        window.removeEventListener('message', onMessage);
        reject(Object.assign(new Error('Bridge refresh timed out'), { code: 'refresh_timeout' }));
      }, timeoutMs);
      function onMessage(event) {
        if (event.origin !== window.location.origin || event.source !== window.parent) return;
        const data = event.data;
        if (
          !data ||
          data.type !== 'cpamp:plugin-refresh-bridge-result' ||
          data.version !== 1 ||
          data.requestId !== requestId ||
          (channelToken && data.channelToken !== channelToken)
        ) {
          return;
        }
        window.clearTimeout(timer);
        window.removeEventListener('message', onMessage);
        resolve(data);
      }
      window.addEventListener('message', onMessage);
      try {
        window.parent.postMessage(
          {
            type: 'cpamp:plugin-refresh-bridge',
            version: 1,
            requestId,
            ...(channelToken ? { channelToken } : {}),
            ...(Number.isSafeInteger(observedGeneration) && observedGeneration > 0
              ? { observedGeneration }
              : {}),
          },
          window.location.origin
        );
      } catch (err) {
        window.clearTimeout(timer);
        window.removeEventListener('message', onMessage);
        reject(err);
      }
    });
  }

  function buildDirectUrl(req) {
    if (req.target === 'config') {
      return `/v8/management/config/plugins/configs/${encodeURIComponent(pluginId)}`;
    }
    const rawPath = String(req.path || '');
    if (!rawPath || rawPath.includes('#')) {
      throw Object.assign(new Error('Invalid route path'), { code: 'invalid_route_target' });
    }
    const qIndex = rawPath.indexOf('?');
    const pathOnly = (qIndex >= 0 ? rawPath.slice(0, qIndex) : rawPath).replace(/^\/+/, '');
    if (!pathOnly || pathOnly === 'v0/management') {
      throw Object.assign(new Error('Invalid route path'), { code: 'invalid_route_target' });
    }
    const canonicalPath = pathOnly.startsWith('v0/management/') ? `/${pathOnly}` : `/v0/management/${pathOnly}`;
    const inlineQuery = qIndex >= 0 ? rawPath.slice(qIndex + 1) : '';
    const extraParams = new URLSearchParams();
    if (req.query !== undefined) {
      if (typeof req.query === 'string') {
        if (req.query.includes('#')) {
          throw Object.assign(new Error('Invalid query string'), { code: 'invalid_route_target' });
        }
        for (const [k, v] of new URLSearchParams(req.query.replace(/^\?/, ''))) extraParams.append(k, v);
      } else if (isPlainObject(req.query)) {
        for (const [k, v] of Object.entries(req.query)) {
          if (typeof v === 'string') {
            extraParams.append(k, v);
          } else if (Array.isArray(v)) {
            for (const item of v) {
              if (typeof item !== 'string') {
                throw Object.assign(new Error('Query array values must be strings'), { code: 'invalid_route_target' });
              }
              extraParams.append(k, item);
            }
          } else {
            throw Object.assign(new Error('Query values must be strings or string[]'), { code: 'invalid_route_target' });
          }
        }
      } else {
        throw Object.assign(new Error('query must be a string or plain object'), { code: 'invalid_route_target' });
      }
    }
    const extraQs = extraParams.toString();
    const qs = inlineQuery && extraQs ? `${inlineQuery}&${extraQs}` : inlineQuery || extraQs;
    return qs ? `${canonicalPath}?${qs}` : canonicalPath;
  }

  async function directRequest(req) {
    if (!isPlainObject(req)) {
      throw Object.assign(new Error('Request must be a plain object'), { code: 'invalid_request' });
    }
    const method = (req.method || 'GET').toUpperCase();
    if ((method === 'GET' || method === 'HEAD') && req.body !== undefined) {
      throw Object.assign(new Error(`${method} requests must not include a body`), { code: 'invalid_body' });
    }
    if (req.body !== undefined && typeof req.body !== 'string') {
      throw Object.assign(new Error('Request body must be a string'), { code: 'invalid_body' });
    }
    if (
      req.timeoutMs !== undefined &&
      (typeof req.timeoutMs !== 'number' || !Number.isFinite(req.timeoutMs) || req.timeoutMs <= 0)
    ) {
      throw Object.assign(new Error('timeoutMs must be a positive finite number'), { code: 'invalid_timeout' });
    }
    const timeoutMs =
      req.timeoutMs === undefined ? 30000 : Math.min(60000, Math.max(100, Math.trunc(req.timeoutMs)));
    const extra = typeof options.getDirectHeaders === 'function' ? options.getDirectHeaders() : undefined;
    const headers = mergeHeaders(extra, req.headers, true);
    const controller = new AbortController();
    let timedOut = false;
    const onCallerAbort = () => controller.abort();
    if (req.signal) {
      if (req.signal.aborted) {
        throw Object.assign(new Error('Request aborted'), { code: 'request_aborted' });
      }
      req.signal.addEventListener('abort', onCallerAbort, { once: true });
    }
    const timer = window.setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, timeoutMs);
    let res;
    let body;
    try {
      res = await fetch(buildDirectUrl(req), {
        method,
        headers,
        ...(req.body !== undefined ? { body: req.body } : {}),
        redirect: 'error',
        cache: 'no-store',
        signal: controller.signal,
      });
      body = res.status === 204 || res.status === 304 || method === 'HEAD' ? '' : await res.text();
    } catch (err) {
      if (timedOut) throw Object.assign(new Error('Request timed out'), { code: 'request_timeout' });
      if (req.signal?.aborted) throw Object.assign(new Error('Request aborted'), { code: 'request_aborted' });
      throw err;
    } finally {
      window.clearTimeout(timer);
      req.signal?.removeEventListener('abort', onCallerAbort);
    }
    const contentType = res.headers.get('content-type');
    let errorCode = null;
    if (!res.ok && contentType && contentType.toLowerCase().includes('json') && body.trim()) {
      try {
        const parsed = JSON.parse(body);
        errorCode = parsed?.code || (typeof parsed?.error === 'string' ? parsed.error : parsed?.error?.code) || null;
      } catch {}
    }
    return {
      ok: res.ok,
      status: res.status,
      statusText: res.statusText,
      etag: res.headers.get('etag'),
      contentType,
      headers: Object.fromEntries(
        ['etag', 'content-type', 'cache-control', 'retry-after', 'x-cpa-version']
          .map((name) => [name, res.headers.get(name)])
          .filter(([, val]) => val !== null)
      ),
      body,
      errorCode,
    };
  }

  async function send(req) {
    const host = detectHostFacade();
    if (!host) return directRequest(req);
    const ctx = host.getBridgeContext(window);
    if (!ctx) {
      throw Object.assign(new Error('Plugin host bridge is unavailable or revoked'), { code: 'bridge_unavailable' });
    }
    const first = await host.request(window, req);
    if (first.status === 409 && first.errorCode === 'plugin_generation_mismatch') {
      try {
        const refreshed = await refreshBridge(ctx.runtimeGeneration);
        if (refreshed.status === 'updated') {
          return host.request(window, req);
        }
      } catch {
        return first;
      }
    }
    return first;
  }

  return {
    send,
    refreshBridge,
    getConfig: (headers) => send({ target: 'config', method: 'GET', headers }),
    putConfig: (value, ifMatch, headers) =>
      send({
        target: 'config',
        method: 'PUT',
        headers: mergeHeaders(
          { 'Content-Type': 'application/json', ...(ifMatch ? { 'If-Match': ifMatch } : {}) },
          headers
        ),
        body: typeof value === 'string' ? value : JSON.stringify(value),
      }),
    callRoute: ({ method = 'GET', path, query, headers, body, signal, timeoutMs }) =>
      send({ target: 'route', method, path, query, headers, body, signal, timeoutMs }),
  };
}
```

在插件初始化时即可按以下方式创建客户端（接入 Host Bridge v1 时无需任何认证参数，直连 CPA 独立打开时通过 `getDirectHeaders` 提供鉴权头），随后统一调用 `client.getConfig()`、`client.putConfig()` 与 `client.callRoute({ path: '/v0/management/plugins/<pluginId>/catalog' })`：

```js
const client = createPluginManagementClient('model-router', {
  getDirectHeaders: () => ({ Authorization: 'Bearer ' + directKey }),
});
```

## 部署形态与兼容性矩阵

| 部署形态与 CPA 版本 | 插件兼容级别 | `/v8/management/plugin-routes/*` 与 Host Bridge 行为 |
| --- | --- | --- |
| **Full Web 托管运行时**（`CPA >= v8.1.29`） | **完整 Tier 1（含 L1 自动声明路由转发）+ Tier 2** | 经 Manager 安全代理完整支持 Manifest 发现、`account-detail` 抽屉、品牌覆盖、统一 OAuth 与 `/v8/management/plugin-routes/*`（`2 MiB` JSON 请求体上限）；插件声明的 `management_routes` 经静态早启动路由 shim 自动转发；`window.parent.__CPAMP_PLUGIN_HOST__`（`mode: "full-web"`）在 `rememberPassword = false` 下完整开放 `config` + `plugin-routes` + `host-request` |
| **Full Web External 模式**（`CPA >= v8.1.29`） | **完整 Tier 1（含 L1 自动声明路由转发）+ Tier 2** | 支持完整扩展与 Host Bridge（`mode: "full-web"`）；Go 代理隔离插件 `401`/`403` 与 External 凭证锁死状态，已在途前被拒绝的 External 连接本地直接返回 `409 external_management_key_rejected`；Fresh / Full Web 路由生效时，公开 Ingress 对无前缀根路径 `/v0/management/*` 与 `/v8/management/*` 返回 `404`（不再返回 `503`） |
| **Full Web 模式**（`CPA < v8.1.29`） | **仅 Tier 1（无自动路由转发）** | 不发起 manifest 请求；Host Bridge 将 `pluginRouteBase` / `runtimeGeneration` 置为 `null`（`capabilities: ["config", "host-request"]`），`target: "config"` 仍可代发，`target: "route"` 抛出 `plugin_routes_unavailable`；静态早启动 shim 因 `pluginRouteBase === null` 原样直通，插件声明的 `/v0/management/<subpath>` 不会被自动转发 |
| **过渡轻量面板 `management.html`**（直连 `CPA >= v8.1.29`） | **Tier 1 + Tier 2（仅直连同源 CPA）** | 同源直连 CPA 时 Host Bridge 以 `mode: "panel-lite"`（`managementBase: "/v8/management"`）开放，`managementTarget` 放行 `/v8/management/plugin-routes/<id>/cpamp-ext/<id>/manifest`；`panel-lite` 直接同源访问 CPA `/v0/management/*`；跨源 `apiBase` fail-closed（`getBridgeContext` 返回 `null`）；置于公开 CPAMP Ingress 之后时 `/v8/management/*` 返回 `404` 并优雅降级为 Tier 1 |

## Scheme 1 信任边界与插件作者安全清单

- **同源运行模型与凭据隔离**：与官方 CPAMC 一致，已启用插件页面运行在 Console 同源下（无 `sandbox` 属性），因此管理员只应启用受信任来源的插件；但在 CPAMP Full Web 中默认启用 **`rememberPassword = false`**（管理员密钥仅存于宿主内存，**不会**写入 `localStorage['cli-proxy-auth']`）；当 Fresh / Full Web 路由生效时，公开 Ingress 对无前缀根路径 `/v0/management/*` 与 `/v8/management/*` 返回 `404`。插件声明的 `management_routes` 在 Full Web 下由静态早启动路由 shim 自动经 `Host Bridge` 代发；`window.parent.__CPAMP_PLUGIN_HOST__.request()` 与 `cpamp:plugin-request` 仅中介 `target: "config"` 及插件已声明的 `target: "route"` 调用，不属于 `management_routes` 的内置 CPA 端点不会被 `Host Bridge v1` 转发（请改用 Panel Lite，由 CPA `:8317` 直接托管，或外部 CPA 原生的 `/management.html`），也不得尝试读取 `localStorage['cli-proxy-auth']` 或直接探测根路径 `/v8/management/*`。
- **Gate A 非沙箱防线仍然生效**：
  - 静态资源响应保留白名单响应头并强制附带 `X-Frame-Options: SAMEORIGIN`、`X-Content-Type-Options: nosniff`、`Referrer-Policy: no-referrer`；
  - 剥离 `Set-Cookie`、`Set-Cookie2`、`Content-Security-Policy`、`Service-Worker-Allowed`、`Access-Control-*` 与上游 `Cookie`/`Referer`；
  - 校验 Fetch Metadata（`Sec-Fetch-Site` / `Sec-Fetch-Dest`）、规范化路径并限制 `Location` 重定向在应答插件自身前缀内，`OPTIONS /v0/resource/plugins/*` 返回 `405` 且无 CORS 头。
- **作者自查清单**：
  1. **严格归属路径**：所有 `menus[].path` 与 `drawerTabs[].entry` 必须使用区分大小写的 `/v0/resource/plugins/<pluginId>/...`，不得包含 `..`、点段（`/./`、`/.`）、`%` 编码、`?`、`#`、`\`、`//`、末尾 `/` 或跨插件前缀。
  2. **图片资源合规**：`logo` 与 `logoDark` 只能使用所属插件路径下的位图/SVG，或不超过 `64 KiB` 的 `data:image/png|jpeg|webp;base64,...`；**切勿**使用 `data:image/svg+xml` 或外部 CDN 链接。
  3. **纯文本元数据**：Manifest 与 `plugin.register` 返回的 `name`、`description`、`label`、`region`、提示文本均应为纯文本；宿主会通过单遍解码与控制符/BiDi 字符清洗渲染，不要依赖 HTML 标签或嵌套实体。
  4. **密钥配置卫生**：凡名称匹配 `secret`、`token`、`password`、`api_key`、`access_key`、`private_key`、`cookie`、`jwt`、`bearer`、`credential`、`dsn` 等模式的 `string` 类型配置字段，CPAMP 配置抽屉会自动按密码框（`type="password"` 与 `autoComplete="new-password"`）遮蔽并提供显式显示开关；若字段仅为 URL、Header 名或 ID 标识，建议以 `_url`、`_header`、`_id` 结尾以免误遮蔽，并避免在插件前端页面向 `localStorage` 写入长期明文密钥。
  5. **零越权探测与桥接合规**：不要尝试调用 `/v8/management/config/management`、提取宿主保存的 CPA 管理密钥或读取 `localStorage['cli-proxy-auth']`；不要向 `host.request()` 传入 `Authorization`、`Cookie` 或 `X-CPA-Plugin-*` 请求头，也不要伪造 `X-CPA-Plugin-SHA256`（该头仅在产物摘要已上报时由宿主可选附带）。

## 上架 CPAMP 插件商店与申请「CPAMP 已适配」标签

CPAMP 维护独立的轻量插件索引与适配认证仓库 [`cpamp-hq/plugins-store`](https://github.com/cpamp-hq/plugins-store)（仅保存 JSON 索引，二进制产物与 `checksums.txt` 仍保留在插件作者自己的 GitHub Releases）：

| 索引文件 | 订阅 URL | 用途 |
| --- | --- | --- |
| `registry.json`（聚合源） | `https://raw.githubusercontent.com/cpamp-hq/plugins-store/main/registry.json` | 由 CI 合并 `official.json` + `community.json` 生成的 CPA `schema_version: 2` 标准插件源（官方条目永远置顶） |
| `official.json` | `https://raw.githubusercontent.com/cpamp-hq/plugins-store/main/official.json` | 仅限 `cpamp-hq` 组织维护的官方插件 |
| `community.json` | `https://raw.githubusercontent.com/cpamp-hq/plugins-store/main/community.json` | 社区提交的未上架上游官方商店的插件 |
| `adapted.json` | `https://raw.githubusercontent.com/cpamp-hq/plugins-store/main/adapted.json` | 跨源 **「CPAMP 原生适配 / 已适配」** 认证清单（`schema_version: 1`），按 `(id, repository)` 锚定 |

- **已在 `router-for-me/CLIProxyAPI-Plugins-Store` 上架的插件**：**请勿**在 `community.json` 中重复提交相同 `id`（避免 CPA 默认源与自定义源出现双卡片及更新源锁死），只需提交 PR 更新 `adapted.json` 即可申请适配认证。
- **未上架上游官方源的社区插件**：Fork 仓库并在 `community.json` 添加条目（不要手工编辑 `registry.json`，请运行 `go run ./scripts/generate.go && go test -v ./...` 校验），若已完成 CPAMP 适配可同步提交 `adapted.json`。
- **`adapted.json` 认证档位**：
  - `tier: "native"`：至少实现 `manifest-v1`、`host-bridge-v1` 或 `native-kit` 之一，PR 需附源码实现位置与在 CPAMP `v2.0.0-rc.1+` / CPA `v8.1.29+` 上的实测截图或 Manifest 输出；
  - `tier: "compatible"`：已完成 Tier 1 同源 Full Web 兼容验证（`capabilities: ["same-origin-verified"]`）。
- **控制台呈现规则**：Manager 会按 `(id, repository)` 精确匹配 `adapted.json`（不采信任意插件源 `tags` 中的文本），在插件商店卡片展示「CPAMP 原生适配 / 已适配」徽章与筛选；插件安装启用后，已安装页也会直接依据运行态 `cpamp-ext/<id>/manifest`（`schemaVersion: 1`）实时亮出原生适配及能力标签。
- **人工审查与供应链边界**：所有 PR 均需通过自动化 CI 校验与维护者人工审查；收录与适配认证仅代表入库时形式合规与适配验证，不构成对第三方插件后续自行发布版本的持续安全担保。

## 相关文档

- [CPA 插件管理与插件商店](../manual/plugins.md)
- [OAuth 登录](../manual/oauth.md)
- [凭证管理与账号状态](../manual/accounts.md)
- [版本说明](../reference/releases.md)
