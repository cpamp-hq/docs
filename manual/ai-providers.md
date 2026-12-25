---
title: AI 提供商管理
description: 在 CPAMP 中管理 Gemini、Codex、Claude、Vertex、xAI 和 OpenAI-compatible Provider，配置优先级、权重、模型、代理、Header 与密钥测试。
---

# AI 提供商管理

AI 提供商页面决定 CPA 如何把客户端请求路由到上游模型服务。这里配置的是 CPA Provider，不是 CPAMP 管理员登录，也不是 CPA Management Key。

打开 [AI Providers Demo](https://cpamp-demo.seakee.dev/v2/ai-providers) 可以查看虚构配置，不会连接真实 Provider。

## 最常用流程

1. 点击新增并选择 Provider 类型。
2. 填写 Base URL 和凭证，或选择对应的 OAuth / 认证文件。
3. 填写要让客户端使用的模型名或别名。
4. 保存后执行页面提供的模型或密钥测试。
5. 发送一条低成本真实请求，并到[请求监控](./monitoring.md)确认结果。

## 支持的配置类型

- Gemini / AI Studio
- Codex API Key
- Claude API Key
- Vertex
- xAI API Key
- OpenAI-compatible
- CPA 当前版本暴露的其他兼容配置

不同类型的字段不完全相同，但都围绕 Base URL、凭证、模型、Header、代理、优先级、权重和启用状态。

## 新增或编辑 Provider

1. 选择 Provider 类型。
2. 填写 Base URL 和 API Key，或选择对应 OAuth/Auth File 工作流。
3. 设置清晰的名称；需要关联认证文件时保持账号标识 `auth_index` 稳定。
4. 配置模型列表、别名、排除规则或 Provider 特定选项。
5. 保存后执行低成本密钥测试或真实请求。
6. 到[请求监控](./monitoring.md)确认请求命中了预期 Provider、模型和账号。

OpenAI-compatible 上游可以不填写 API Key。已从 CPA 读取的无密钥条目会原样保留；清空原本非空的密钥则会移除该条目，即使它仍带有代理或权重（包括 `0`），也不会自动改为无密钥条目。若要新增带代理或权重的无密钥条目，请新增一行并保持密钥为空；完全空白的新增行不会保存。混合列表中删除、清空或重排条目时，其余条目的连接池等配置仍归属于原条目。

## 从代理目录快速选择（实验）

如果 Full Web 控制台提供「代理目录」实验，请在**实验室 → 实验室设置**开启，然后在**实验室 → 代理目录**新增常用代理。可以粘贴完整 URL，也可以分项填写；支持 `http`、`https`、`socks5` 和 `socks5h`，均需指定端口。

填写网关、Claude、Codex、Gemini、Vertex、OpenAI-compatible 或凭证的代理字段时，可以手动输入、从目录选择，或选择 `direct` 强制直连。提供商和凭证的代理字段也可清空以跟随全局代理。目录会加密保存代理的用户名和密码；含内联凭据的条目只能选入提供商和凭证配置，不能选入全局网关。

选择条目只把当前值填入编辑表单，仍需保存该表单。修改、停用或删除条目，以及关闭实验，都不会影响已保存的配置。目录中的手动连通性测试只检查公开代理端点的握手，不访问业务目标，也不代表上游模型可用。

![示例：全局网关的代理快选中，含凭据的目录项不可选](../images/proxy-directory-gateway-picker.png)

![示例：桌面浅色主题中的代理目录管理页](../images/proxy-directory-light.png)

## xAI API Key

当前面板支持管理 CPA `xai-api-key` 配置，包括：

- API Key、Base URL、代理和自定义 Header。
- 模型列表、别名、前缀和排除模型。
- Provider 优先级、权重和启用状态。
- 通过 Provider 测试入口验证密钥和模型访问。

xAI API Key 与 xAI/Grok OAuth 凭证不是同一种凭证。OAuth 登录、billing 证据和账号巡检请分别查看 [OAuth 登录](./oauth.md)、[凭证管理](./accounts.md) 和[账号巡检](./codex-inspection.md)。

## 优先级、权重与并发保存

Provider 表格支持直接调整优先级。数值只影响 CPA 当前支持的路由排序，不代表健康状态或成本优先级。

使用 `weighted-round-robin` 时，CPA 会先选择当前最高且可用的优先级层级，再按照该层级内各凭证的权重分配请求；低优先级凭证不会因为权重更高而跨层参与。未填写权重时默认为 `1`，最大值为 `1,000,000`，非正数表示在加权轮询下排除该凭证。清空输入会移除显式权重并恢复默认值。

权重只有在配置中心启用加权轮询、且 CPA 版本支持 weighted routing 时才生效。旧版 CPA 可能忽略或拒绝新策略与权重字段。

保存时 CPAMP 会尽量复用精确的单项更新接口并刷新配置缓存。若配置在其他浏览器或进程中同时修改，保存前重新加载页面，避免用旧快照覆盖新配置。

## 模型与密钥测试

- 模型获取会使用当前 Provider 的 Base URL、API Key、Header 和代理配置。
- 拉取上游 `/models` 成功且返回非空列表时，面板会列出已配置但未出现在本次上游返回清单中的模型；可单独勾选或全选后一键从草稿中移除这些失效模型（其余模型的别名与模态配置将完整保留），核对后点击保存生效（若上游未声明列表完整性，请先确认模型确实已下线后再清理）。
- OpenAI-compatible、Codex、Claude 和 xAI 等配置可以根据页面能力执行密钥或模型测试。
- 测试成功只证明当前测试请求成功，不代表所有模型、地区、账号状态和长期配额都可用。
- 测试失败时完整错误只应在已认证的本地面板中查看，不要把 API Key 或原始凭证贴到 Issue。

## 保存后验证

1. 发一条低成本真实请求。
2. 在请求监控确认 Provider、模型、账号和状态码。
3. 如果成本为空，检查[模型价格](./model-prices.md)。
4. 如果像认证或额度问题，检查[凭证管理](./accounts.md)和[账号处理队列](./account-actions.md)。
5. 如果页面没有请求事件，先排查采集链路，而不是反复修改 Provider。

## 配置边界

- Provider 配置决定 CPA 如何请求上游，不决定 CPAMP 的登录方式。
- 模型别名、Provider 模型名和价格表名称可能不同，需要分别维护。
- 不要把 CPA Management Key、CPAMP Admin Key 和普通模型 API Key 混用。
- Provider 能力取决于当前 CPA 版本；旧版本可能忽略或拒绝新字段。
