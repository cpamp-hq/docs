---
title: 第三方插件开发与开放接入
description: 基于 CPA v8.1.29 与 CPAMP v2 的第三方插件双层开放接入规范：同源 CPAMC 零改造兼容、Extension Manifest v1、原生视觉套件（@layer cpamp-base）、account-detail 抽屉扩展标签、统一 OAuth 登录网格与安全检查清单。
---

# 第三方插件开发与开放接入

CPAMP v2 为 CPA 第三方插件提供**双层开放接入模型**：既保证遵循官方 CPAMC（`router-for-me/Cli-Proxy-API-Management-Center`）约定的既有插件开箱即用，也为希望深度融入 CPAMP 视觉与账号工作区的插件提供声明式增强协议。

> **开发前置基线**：扩展 Manifest 与管理路由发现要求运行在 **CPA `>= v8.1.29`** 与 **`pluginabi` `schema_version >= 6`**（该版本起插件管理 JSON 响应保留原始文本而非强制 HTML 转义；多提供商 OAuth 标识符与条目标签需 `schema_version >= 10`）。

## 双层开放接入模型

| 能力维度 | Tier 1：零改造 CPAMC 兼容 | Tier 2：CPAMP 原生开放接入扩展（Manifest v1） |
| --- | --- | --- |
| 运行载体 | 站点根路径 `/v0/resource/plugins/<pluginId>/*` 同源 iframe | 同源 iframe + 可选 `GET /v0/management/cpamp-ext/<pluginId>/manifest` |
| 默认画布背景 | 实心不透明 `--app-surface-strong`（浅色 `#ffffff` / 深色 `#1b1f2a`） | 可选透明 iframe + 匹配 `color-scheme`，透出宿主 `.app-background` 渐变 |
| 宿主主题与上下文 | 自动注入 `@layer cpamp-base` CSS 变量、`data-cpamp-plugin-host`、`cpamp:plugin-theme` / `cpamp:plugin-locale` / `cpamp:plugin-host-context` | 额外启用原生视觉套件（`#cpamp-plugin-native-ui`，同样置于 `@layer cpamp-base`） |
| 网络探测开销 | 未声明 manifest 路由时 **0 次额外探测**（无 404 噪音） | 仅在插件显式声明 manifest 路由时拉取一次（含 Generation/SHA 缓存） |
| 全局品牌与图标 | 使用插件 metadata 名称、图标及默认 OAuth 条目 | 支持多语言名称/描述与暗色图标 `logoDark`（图标与名称同步至账号过滤标签、列表行、抽屉头与 OAuth 卡片；监控中心消费本地化名称） |
| OAuth 网格集成 | 自动接入统一 OAuth 与设备码网格（默认浏览器流程） | 声明 `flow`（`browser` / `device`）、`supportsCallback`、`region`、多语言提示与占位符 |
| 账号详情抽屉扩展 | 仅展示内置概览、配额、模型、配置、诊断标签 | 支持按插件自有 Provider 挂载最多 3 个 `account-detail` 懒加载扩展标签与受控 IPC 动作 |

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
| 请求头与缓存 | 携带 `Accept: application/json`、`X-CPA-Plugin-Generation: <runtime_generation>` 与可选 64 位小写/大写十六进制 `X-CPA-Plugin-SHA256`；禁止重定向（`redirect: "error"`），`cache: "no-store"`；Console 按 `(pluginId, runtimeGeneration, artifactSha256)` 缓存已验证结果 |
| 超时与大小上限 | 前后端均强制 **3 秒（3000 ms）超时** 与 **64 KiB（65536 字节）硬上限**；Go Manager 代理向上游发送 `Accept-Encoding: identity`，若上游返回 `gzip`/`br` 等非 `identity` 压缩编码直接 `502` 失败关闭 |
| 响应类型与 JSON 边界 | 响应必须为严格 `application/json`（禁止 `text/html`、`application/octet-stream` 或缺失）；前端解析器强制深度 `<= 12`、总键数 `<= 512`、总节点数 `<= 2048`，并剥离 `__proto__`、`constructor`、`prototype` 等原型污染键 |
| `409` 代际错配重试 | 当上游返回 `409` 且 JSON `error`/`code` 为 `plugin_generation_mismatch` 或 `plugin_artifact_mismatch` 时，Console 自动清除缓存并刷新目录重试 **1 次** |
| Go 代理安全隔离 | Manager 对所有 `/v8/management/plugin-routes/*` 响应剥离 `Set-Cookie` / `Set-Cookie2`（含 chunked trailers）；`2xx` 响应不会重置 `callerAuthGuard`；External 模式下先执行既有拒绝预检（已拒绝连接返回 `409`），随后释放全局凭证锁且插件返回的 `401`/`403` **不会**锁死 External 凭证 |
| 客户端吊销隔离 | 当 `/plugins` 返回 `401`/`403`/`404` 或并发 manifest 请求返回 `401`/`403` 时，Console 立即原子清空已缓存目录与 manifest、中止同批请求、取消进行中的插件 OAuth 流程并关闭过期配置抽屉 |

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

## 部署形态与兼容性矩阵

| 部署形态与 CPA 版本 | 插件兼容级别 | `/v8/management/plugin-routes/*` Manifest 拉取说明 |
| --- | --- | --- |
| **Full Web 托管运行时**（`CPA >= v8.1.29`） | **完整 Tier 1 + Tier 2** | 经 Manager 安全代理完整支持 Manifest 发现、`account-detail` 抽屉、品牌覆盖与统一 OAuth |
| **Full Web External 模式**（`CPA >= v8.1.29`） | **完整 Tier 1 + Tier 2** | 支持完整扩展能力；且 Go 代理将插件路由返回的 `401`/`403` 与 External 保存凭证锁死状态完全隔离 |
| **Full Web 模式**（`CPA < v8.1.29`） | **仅 Tier 1** | CPA 未暴露 `management_routes`，不会发起 manifest 请求；既有同源 CPAMC 页面与传统 OAuth 优雅降级正常运行 |
| **过渡轻量面板 `management.html`**（直连 `CPA >= v8.1.29`） | **Tier 1 + Tier 2（仅直连 CPA）** | 直连 CPA 时 `managementTarget` 放行 `/v8/management/plugin-routes/<id>/cpamp-ext/<id>/manifest`；若置于公开 CPAMP Ingress 之后，Ingress 对 `/v8/management/*` 返回 `404`，自动优雅降级为 Tier 1 |

## Scheme 1 信任边界与插件作者安全清单

- **同源信任模型，而非不透明沙箱**：与官方 CPAMC 一致，已启用插件页面直接运行在 Console 同源下（无 `sandbox` 属性），可读取 `localStorage['cli-proxy-auth']` 与同源接口。插件作者必须遵守 Console 侧安全约束，且站点管理员只应启用受信任来源的插件。
- **Gate A 非沙箱防线仍然生效**：
  - 静态资源响应保留白名单响应头并强制附带 `X-Frame-Options: SAMEORIGIN`、`X-Content-Type-Options: nosniff`、`Referrer-Policy: no-referrer`；
  - 剥离 `Set-Cookie`、`Set-Cookie2`、`Content-Security-Policy`、`Service-Worker-Allowed`、`Access-Control-*` 与上游 `Cookie`/`Referer`；
  - 校验 Fetch Metadata（`Sec-Fetch-Site` / `Sec-Fetch-Dest`）、规范化路径并限制 `Location` 重定向在应答插件自身前缀内，`OPTIONS /v0/resource/plugins/*` 返回 `405` 且无 CORS 头。
- **作者自查清单**：
  1. **严格归属路径**：所有 `menus[].path` 与 `drawerTabs[].entry` 必须使用区分大小写的 `/v0/resource/plugins/<pluginId>/...`，不得包含 `..`、点段（`/./`、`/.`）、`%` 编码、`?`、`#`、`\`、`//`、末尾 `/` 或跨插件前缀。
  2. **图片资源合规**：`logo` 与 `logoDark` 只能使用所属插件路径下的位图/SVG，或不超过 `64 KiB` 的 `data:image/png|jpeg|webp;base64,...`；**切勿**使用 `data:image/svg+xml` 或外部 CDN 链接。
  3. **纯文本元数据**：Manifest 与 `plugin.register` 返回的 `name`、`description`、`label`、`region`、提示文本均应为纯文本；宿主会通过单遍解码与控制符/BiDi 字符清洗渲染，不要依赖 HTML 标签或嵌套实体。
  4. **密钥配置卫生**：凡名称匹配 `secret`、`token`、`password`、`api_key`、`access_key`、`private_key`、`cookie`、`jwt`、`bearer`、`credential`、`dsn` 等模式的 `string` 类型配置字段，CPAMP 配置抽屉会自动按密码框（`type="password"` 与 `autoComplete="new-password"`）遮蔽并提供显式显示开关；若字段仅为 URL、Header 名或 ID 标识，建议以 `_url`、`_header`、`_id` 结尾以免误遮蔽，并避免在插件前端页面向 `localStorage` 写入长期明文密钥。
  5. **零越权探测**：不要尝试通过插件前端调用 `/v8/management/config/management` 或读取宿主保存的 CPA 管理密钥；跨插件管理路由调用会被 CPA 与 Manager 拦截。

## 相关文档

- [CPA 插件管理与插件商店](../manual/plugins.md)
- [OAuth 登录](../manual/oauth.md)
- [凭证管理与账号状态](../manual/accounts.md)
- [版本说明](../reference/releases.md)
