# 网关管理与配置中心

在 Full Web 完整模式中，`/config` 是 **网关管理（Gateway）** 工作区，专门负责管理 CPA 的 `config.yaml`、路由容错、载荷规则与全局插件运行开关；CPA 连接绑定、请求监控开关、采集参数、数据保留和账号处理策略位于 [系统配置（`/system`）](./system.md)。添加模型服务请去 [AI 提供商](./ai-providers.md)，添加账号请去 [OAuth 登录](./oauth.md)或[凭证管理](./accounts.md)。

打开[网关配置演示](https://cpamp-demo.seakee.dev/gateway)可以查看虚构的 CPA 网关设置、路由策略和插件运行开关，不会修改真实配置。

| 你想做什么                                  | 使用哪个入口                                     |
| ------------------------------------------- | ------------------------------------------------ |
| 修改常见 CPA 网关设置（7 个可视化分组）     | Full Web `/config` → 可视化配置                  |
| 查看或编辑非敏感 `config.yaml` 源码         | Full Web `/config` → YAML 源码                   |
| 查看各字段归属与全局 `plugins.enabled` 开关 | Full Web `/config` → 配置归属 / 插件运行开关     |
| 绑定 CPA、开启请求监控、调整采集与保留策略  | Full Web [系统配置（`/system`）](./system.md)；Panel Lite `/config` → Manager Server 配置 |

## Full Web 网关管理（`/config`）

Full Web 下的 `/config` 围绕 CPA 网关配置提供三类核心视图：

- **可视化配置（7 个标签页）**：按功能分为 **常用**、**路由容错**、**连接服务**、**客户端适配**、**上游行为**、**Payload 配置** 与 **多媒体**，按分组校验并增量提交，减少手写 YAML 出错。
- **YAML 源码（Source）**：面向非敏感范围的 `config.yaml` 源码编辑，支持差异预览与受保护路径守卫（私有模式为只读），适合同时核对或调整多段字段。
- **配置归属（Configuration ownership）与插件运行开关**：明确列出由 API 密钥、AI 提供商、凭证管理、插件与系统配置等其他工作区托管的字段（避免在本页重复修改），并在默认托管安装中提供全局 `plugins.enabled` 运行开关。

编辑源码前请确认缩进、数组和字符串引号正确；保存后如果运行值未立刻变化，请核对 CPA 是否支持热重载或在 [运行状态（`/system/runtime`）](./runtime-status.md) 确认网关状态。

## 轻量面板（Panel Lite）的 `/config`

Panel Lite（由 CPA `:8317/management.html` 托管）的 `/config` 保留经典可视化配置与源文件编辑；只有当 Panel Lite 连接到 Manager Server 时才会额外展示 **Manager Server 配置** 标签页（完整模式下这些能力已归口到 [系统配置（`/system`）](./system.md)）。在线演示只显示虚构数据，不能用于配置真实 CPA 或验证真实运行状态。

在 Manager Server 侧（Full Web `/system` 或 Panel Lite Manager Server 标签页）大多数用户只需确认三个核心项：

- **CPA 地址**：Manager Server 访问 CPA 的地址。容器部署时通常是 Docker 网络里的服务名，不一定是浏览器访问地址。
- **CPA Management Key**：只用于 CPAMP 调用 CPA 管理接口，不是客户端请求模型时使用的 API Key。
- **请求监控**：开启后会启用 CPA 用量统计，并启动 CPAMP 采集器。

保存后回到仪表盘确认 CPA 已连接，再发送一条真实请求检查请求监控。

::: details 高级采集设置

- **采集模式**：自动、RESP 或 HTTP。RESP 需要直连 CPA API 端口，不能走普通 HTTP 反向代理。
- **托管（Embedded）模式**：强制使用 RESP `subscribe` 推送采集（订阅后通过独立连接回放积压队列），`pollIntervalMs`、`popSide`、`tlsSkipVerify` 等轮询专用字段在界面中隐藏/锁定，也不能通过 API 切走 `subscribe`；此时采集延迟不受这些字段影响。
- **外部（External）模式**：默认 `auto` 优先 `subscribe`，遇到仅支持 HTTP 的反向代理等结构性不兼容或瞬时错误时回退 HTTP 轮询，并按指数退避（`1m -> 30m`）自动探测恢复 `subscribe`；显式选择 `http` 则保持 HTTP 轮询。
- **轮询间隔、批量大小、查询上限**：影响采集延迟和单次读取量。不要把轮询间隔设置得比 CPA 队列保留时间还长。
- **配置来源**：环境变量、SQLite 或未保存。环境变量优先级最高，面板保存不能覆盖环境变量。

没有明确网络限制时保持自动模式和默认数值。只有监控为空或特殊代理环境才需要修改这些字段。底层传输细节与环境变量见[配置与数据目录](../operations/configuration.md#采集配置)。

:::

## 网关配置页的保存语义

网关配置页只编辑 CPA 自己的 `config.yaml`，写法固定为“按分组保存”：

- 每个分组一次保存：只把你改过的字段放进同一个 PATCH，未改动的字段不会被重写。
- “使用默认值”不是写入某个默认数字，而是删除该键，由 CPA 自己决定默认行为。
- 载荷规则族（缺失时填充、强制覆盖、删除参数）整族一次写入，编辑器里同一模型内重复的路径会被拒绝。
- 保存前会自动重新读取一次配置：如果同一分组在你编辑期间被别人改动，页面报告冲突并保留你的草稿，让你先比对再保存。
- 网络中断或 5xx 属于“结果未知”。未知结果只能通过回读原操作确认，系统不会自动重发写入。
- 页面分别显示“已保存”和“是否已生效”。CPA 异步重载配置，生效需要回读确认。

“代理地址”支持标准 `http`、`https`、`socks5`、`socks5h` 协议（含内联用户名和密码，如 `http://user:pass@host:port`），在只读摘要与日志中自动脱敏凭证；其余取值范围的校验由 CPA 完成，页面只做类型与产品规则检查。

归属只读区列出由 API 密钥、提供商、账号、日志、系统等其它工作区管理的配置项；这些字段不要在本页重复编辑。Client API Key 的创建、激活核对、多密钥管理、接入地址核验与恢复请前往控制台的 **API 密钥（API Keys）** 工作区（规则见[客户端接入](../gateway/clients.md)）；控制入口前缀与 Managed 推理前缀在安装、升级或一次性补全提交后固化保存，普通更新会保留既有前缀，本页与环境变量均不提供通用修改入口。

在默认托管安装中，全局插件运行开关（`plugins.enabled`）也归口在网关配置页统一管理，遵循相同的基线校验保存、读回确认与“已保存 / 运行值”分离展示规则；该开关控制的是以 CPA 宿主权限运行的插件二进制，已启用的插件页面与 Console 同源（Full Web 默认 `rememberPassword = false`，仅将管理员密钥保存在内存中，只有用户主动勾选记住登录后才会写入 `localStorage['cli-proxy-auth']`，且浏览器永不接触明文 CPA Management Key），因此仍只应启用可信插件。插件安装与单插件启停见[插件管理](./plugins.md)。

## 加权轮询路由

需要让同一优先级内的多份凭证按比例承接请求时，在可视化配置中把路由策略设为“加权轮询”，对应的源文件配置是：

```yaml
routing:
  strategy: weighted-round-robin
```

CPA 会先筛选当前最高且可用的 `priority` 层级，再在该层级内按凭证 `weight` 执行加权轮询。未设置 `weight` 时默认为 `1`；权重必须是整数，最大为 `1,000,000`；非正数会让该凭证在加权轮询策略下不参与分配。清空 CPAMP 中的权重输入会移除显式 `weight`，恢复默认值 `1`。

此策略和权重字段需要 CPA 本身支持 weighted routing。旧版 CPA 可能忽略或拒绝这些配置；升级到包含该能力的 CPA 构建后，再到 [AI 提供商](./ai-providers.md)或[凭证管理](./accounts.md)设置各凭证权重。验证比例时应使用多个独立请求；启用会话亲和性后，同一会话可能持续绑定既有凭证。

## 保存后怎么验证

1. 回到仪表盘确认连接和采集器状态。
2. 进入 [AI 提供商](./ai-providers.md) 确认提供商配置仍然存在。
3. 发一条低成本请求。
4. 到 [请求监控](./monitoring.md) 看是否出现请求事件。
5. 如果改动涉及用量统计，到 [用量分析](./usage-analytics.md) 检查统计是否更新。

## 常见误区

- CPAMP 管理员密钥、CPA Management Key、客户端 API Key 和提供商 API Key 是四类不同密钥。
- 关闭 CPAMP 请求监控采集器，不等于清空 CPA 用量队列。
- 模型价格只影响 CPAMP 成本估算，不会改变提供商实际计费。
- 环境变量来源的配置要改部署环境并重启，不能只在面板里保存。
