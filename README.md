# dsh-plugins

[![visitors](https://visitor-badge.laobi.icu/badge?page_id=lachesism233.dsh-plugins)](https://github.com/lachesism233/dsh-plugins)


Lachesism233 的 DeepSeek Harness（DSH）插件合集。每个子目录都是一个可独立安装的 bundle。

| 插件 | 包名 | 版本 | 说明 |
| --- | --- | --- | --- |
| [`dsh-usage-cost`](./dsh-usage-cost/README.md) | `@local/dsh-usage-cost` | 0.13.0 | 本地用量与费用账本（适配 DSH 0.4.0）：DeepSeek 模型按精确模型名匹配官方牌价（缓存 6 小时）；其他模型按“提供方 + 模型名”匹配 models.dev 公共目录（缓存 24 小时），并以**实时 USD/CNY 汇率**折算人民币估算（汇率与牌价并行刷新，缓存 6 小时、失败重试，无缓存时回退 7.2）；支持滚动近 24 小时范围与稳定时钟对齐分桶；趋势图自动细分到分钟 / 小时 / 天 / 周，支持柱状 / 平滑折线与键盘导航；看板记住上次范围与指标 / 图形选择；侧边栏角标使用精简快照并可自定义。 |
| [`dsh-hindsight-workbench`](./dsh-hindsight-workbench/README.md) | `@local/dsh-hindsight-workbench` | 0.2.0 | 已有 Hindsight 记忆的只读观测台：侧边栏「Hindsight 记忆」打开概览（节点 / 关联 / 文档 / Pages、类型构成、近 7 天新增、最近记忆、所有记忆库与 5 秒实时刷新）、记忆（浏览 / 搜索 / 显式语义回忆）、Pages（待刷新状态、Markdown 阅读）、文档（元数据与搜索）和提问（显式 reflect）；自动按工作区解析记忆库并可手动切换。界面跟随 DSH 主题，不单独复刻目标站皮肤；Host 读取 `~/.hindsight/coding-agent.json` 并经同源会话认证路由代理 Hindsight HTTP API v1，Token 不出 Host；不写入、不改变上游自动召回 / 写回 / 注入。 |

## 插件简介：dsh-usage-cost

- **侧边栏入口与可自定义角标**：`用量与费用` 入口打开看板；行尾角标默认显示 `全部 · ¥…`，看板右上角 **自定义角标** 可切换 `费用 / Token`、`今天 / 近 24 小时 / 近 7 天 / 近 30 天 / 全部 / 自定义日期`，范围标签始终随数值显示；设置保存在浏览器 `localStorage`。
- **详细看板**：可按今天 / 近 24 小时 / 近 7 天 / 近 30 天 / 全部切换，并记住上次选择的范围、趋势 / 构成指标和柱状 / 平滑折线图形。趋势图根据可用宽度自适应选择时间粒度（分钟 / 小时 / 天 / 周，不使用月 / 年桶；空间越大越细）。查看总览 KPI、花费趋势（费用 / Token）、费用与 Token 构成、模型 / 工作区 / 会话来源拆解、星期 × 小时热力图，以及可搜索、排序、筛选、展开的会话明细。
- **数据与隐私**：用量只读本机 `$DSH_HOME/sessions` 会话日志；Host 只注册经 DSH 会话认证的只读本地快照端点；不需要 API key、不发送遥测。对外请求只有 Host 抓取 [DeepSeek 官方牌价页](https://api-docs.deepseek.com/zh-cn/quick_start/pricing)（缓存 6 小时）、[models.dev 模型目录](https://models.dev/api.json)（缓存 24 小时）和 [USD/CNY 实时汇率](https://open.er-api.com/v6/latest/USD)（主源失败时尝试 [frankfurter.dev](https://api.frankfurter.dev/v1/latest?base=USD&symbols=CNY)，缓存 6 小时）；点「刷新」会同时重抓。
- **费用口径**：DeepSeek 模型优先按精确模型名匹配从 [DeepSeek 模型 & 价格](https://api-docs.deepseek.com/zh-cn/quick_start/pricing) 抓取到的官方牌价，再按事件发生时的北京时间峰谷时段逐次估算。其他模型按模型路由的「提供方 + 模型名」匹配 models.dev 公共目录（美元 / 百万 tokens，含上下文阶梯价），再按实时 USD/CNY 汇率折算为人民币估算；汇率与牌价并行刷新，无可用汇率时回退 1 USD = 7.2 CNY，设置 `DSH_USAGE_USD_CNY` 可固定覆盖。两个来源都匹配不到的模型标记为未定价，不套用其他模型价格。**所有费用均为估算，不是实际账单**；详细口径与限制见 [插件说明](./dsh-usage-cost/README.md)。
- **不接管输入框**：插件不占用 `conversation.composer.dock`，输入框下方仍是 DSH 内置用量显示。

## 插件简介：dsh-hindsight-workbench

- **只读记忆观测台**：本机若已安装 `@vectorize-io/hindsight-coding-agents`（或其他写入 Hindsight 的客户端），侧边栏会出现 **「Hindsight 记忆」**（英文界面为 `Hindsight memory`），打开后是仿目标站信息结构的五个视图：**概览 / 记忆 / Pages / 文档 / 提问**。它只展示已有记忆，不提供写入、纠正、删除、重建 Pages 或编辑银行配置的入口，也不改动上游的自动召回、写回与注入。界面跟随 DSH 主题与配色，**不照搬目标站的纸墨皮肤，也没有独立换肤按钮**。
- **概览**：显示当前记忆库、上次写入 / 整理时间、记忆节点 / 关联 / 文档 / Pages 数字与待处理 / 失败操作等标签；`构成与活跃` 展示事实类型和关联类型的占比条，以及近 7 天新增的堆叠柱状图和每日明细表；下方是最近 6 条可展开记忆和所有记忆库列表（点击切换）。概览在实时开关打开且页面可见时每 5 秒刷新一次；图表与最近记忆超过 30 秒会重新读取。
- **记忆、Pages 与文档**：记忆页有 `浏览 / 语义回忆` 两种模式：浏览模式服务端搜索并每次加载 60 条，可加载更多；语义回忆只在提交时调用 `memories/recall`，不自动运行，显示相关度分数。Pages 从树平铺成列表，带 `待刷新` 标记，阅读器安全渲染 Markdown（剥离 frontmatter，`[[page:<id>]]` / `[[<id>]]` 可跳转），并可展开 `生成提示词`。文档列表只显示上下文、标签、时间、字符数、记忆数与 ID，不显示原文，支持搜索与每次 25 条的分页；不再显示操作记录列表。
- **提问**：显式提交后调用 `memories/reflect`，支持等待秒数、取消、Markdown 回答、`记忆里没有依据` 标记，以及按世界 / 经历 / 观察分组的依据；提问页不显示刷新按钮。
- **数据与隐私**：Host 每次请求重新读取 Hindsight 配置（默认 `~/.hindsight/coding-agent.json`，可用 `HINDSIGHT_CONFIG` 指定），并只调用 Hindsight HTTP API v1 的只读查询端点（另用 `/health`、`/version` 展示状态）；API Token 只留在 Host，不会下发到浏览器、日志或错误消息。页面只访问 DSH 同源会话认证路由 `/dsh-hindsight-workbench/*`，不直连 Hindsight、无遥测、无第三方资源。详细规则、限制与路由清单见 [插件说明](./dsh-hindsight-workbench/README.md)。
- **环境要求**：DSH Web 0.4.0-rc.2（`engines.dsh: ^0.4.0-rc.2`），一个可达的 Hindsight 服务及可用配置；无第三方运行时依赖、无构建步骤。

## 安装插件

插件以 **bundle** 形式安装进当前 profile，通过 `plugin_manager` 的 `install_bundle` 或 DSH 的 **插件 → 添加插件**。

### 方式一：从本仓库的 Git 地址安装

需要带上 **commit** 和 `path:`。把 `<commit>` 换成 `git rev-parse HEAD` 的完整哈希（也可以在本仓库 Commits 页面复制；初始版本的哈希见仓库首次提交）：

```text
plugin_manager(
  action: "install_bundle",
  target: "git+https://github.com/lachesism233/dsh-plugins.git#<commit>&path:/dsh-usage-cost"
)
```

### 方式二：先 clone，再按目录安装

```bash
git clone https://github.com/lachesism233/dsh-plugins.git
```

```text
plugin_manager(
  action: "install_bundle",
  target: "<克隆目录的绝对路径>/dsh-usage-cost"
)
```

也可以在 DSH 的 **插件 → 添加插件** 中选择克隆目录里的 `dsh-usage-cost` 文件夹。目录安装是 link 安装：该目录不要删除或移动，否则插件失效。

安装后刷新 DSH 页面，侧边栏会出现「用量与费用」。首次使用若未显示，请在 **插件** 页面确认 `@local/dsh-usage-cost` 已启用。

`dsh-hindsight-workbench` 的安装方式相同：把上面示例里的 `dsh-usage-cost` 换成 `dsh-hindsight-workbench`（包名 `@local/dsh-hindsight-workbench`），安装后侧边栏会出现「Hindsight 记忆」；它使用已有的 Hindsight 配置，不需要在插件里另配 Token。

### 卸载或停用

在 **插件** 页面停用 / 移除 `@local/dsh-usage-cost`；或：

```text
plugin_manager(action: "remove_bundle", target: "@local/dsh-usage-cost")
```

停用或移除后，侧边栏入口、角标和看板消失；输入框下方仍保持 DSH 内置用量显示。

`dsh-hindsight-workbench` 在 **插件** 页面停用 / 移除 `@local/dsh-hindsight-workbench`，或 `plugin_manager(action: "remove_bundle", target: "@local/dsh-hindsight-workbench")`；停用后不影响 Hindsight 里的数据、配置或上游插件。

## 要求

- DSH Web（桌面版或 `dsh web`）。`dsh-usage-cost` 在 DSH `0.4.0-rc.1` 上开发与验证，`engines.dsh` 为 `^0.4.0-rc.1`；`dsh-hindsight-workbench` 在 DSH `0.4.0-rc.2` 上开发与验证，`engines.dsh` 为 `^0.4.0-rc.2`（两者均覆盖后续 `0.4.x`）；跨 DSH 大版本可能不兼容，升级 DSH 后请回归一次。
- 无第三方运行时依赖、无构建步骤：`index.js`、`ledger.js`、`pricing.js` 与预构建的 `client.js` 就是运行产物。
- 只读取当前 Host 可见的本机会话日志；不需要任何凭据。网络请求只在首次或缓存过期后发生：从 `api-docs.deepseek.com` 获取官方牌价（缓存 6 小时）、从 `models.dev/api.json` 获取非 DeepSeek 模型目录（缓存 24 小时，约 7 MB 原始 JSON）、从 `open.er-api.com` 获取实时 USD/CNY 汇率（主源失败时尝试 `api.frankfurter.dev`，缓存 6 小时）；离线时可使用尚未过期的缓存，缓存失效时如实显示对应模型未定价 / 牌价不可用，汇率无缓存时以 7.2 回退估算并标注。
- `dsh-hindsight-workbench` 需要既有 Hindsight 服务与配置（自托管 / 云端 / daemon）；它不安装、不启动 Hindsight，本身也不发起除配置好的 Hindsight 服务以外的网络请求。

## 目录约定

```text
dsh-plugins/
├── README.md
├── LICENSE
├── .gitignore
├── dsh-usage-cost/               # 一个可独立安装的 bundle
    ├── package.json              # dsh.bundle.patch + dsh.client
    ├── cordis.patch.yml          # 插入 profile 的 Loader 行
    ├── index.js                  # Host half（ESM）
    ├── pricing.js                # 官方牌价、models.dev 目录与 USD/CNY 实时汇率抓取、缓存、回退与元数据
    ├── ledger.js                 # 纯函数账本 / 计费 / 聚合
    ├── client.js                 # Client half（window.__ModuleLoader__ 工厂）
    ├── locale/*.json             # Plugin Manager 展示文案（8 种语言）
    ├── icon.svg                  # 插件图标
    ├── README.md                 # 插件说明、口径、限制
    └── tests/                    # 本地测试（不进入 bundle 运行时）
└── dsh-hindsight-workbench/      # 只读 Hindsight 记忆观测台（另一个可独立安装的 bundle）
    ├── package.json              # dsh.bundle.patch + dsh.client
    ├── cordis.patch.yml          # 插入 profile 的 Loader 行
    ├── index.js                  # Host half：同源路由、参数校验、响应裁剪与错误映射
    ├── hindsight.js              # Hindsight 配置 / bank 解析 + 只读 HTTP 客户端
    ├── client.js                 # Client half（侧边栏入口 + 概览 / 记忆 / Pages / 文档 / 提问）
    ├── locale/*.json             # Plugin Manager 展示文案（8 种语言）
    ├── icon.svg                  # 插件图标
    ├── README.md                 # 插件说明、配置、限制与路由清单
    └── tests/                    # Host / Client / 配置解析测试（不进入 bundle 运行时）
```

## 开发与测试

```powershell
cd dsh-usage-cost\tests
npm install
npm test
```

测试包含官方牌价解析与缓存/过期/重试用例（`pricing-test.mjs`，本地 fixture + 假 fetch，不联网）、纯函数与合成事件用例，以及读取本机真实 `$DSH_HOME/sessions` 的本地集成用例（`ledger-test.mjs`、`client-test.mjs`）；后者需要本机有 DSH 会话数据。测试不会把会话内容写入仓库。测试依赖 React、ReactDOM、jsdom 只安装在 `dsh-usage-cost/tests/`，不会进入插件运行时。

`dsh-hindsight-workbench` 的测试同样使用 Node 内置 test runner，另需在 `dsh-hindsight-workbench/tests/` 安装测试专用依赖（React / ReactDOM / jsdom）：

```powershell
cd dsh-hindsight-workbench\tests
npm install
npm test
```

当前 67 项测试（`hindsight.test.mjs` 31 项 + `host.test.mjs` 22 项 + `client.test.mjs` 14 项）覆盖配置分层、token 回退与 linked worktree 的 bank 解析、Hindsight HTTP 客户端（含 `health` / `version` / `timeseries` / `memoriesList`、超时 / 取消 / 脱敏 / 重定向禁止）、Host 同源路由与错误映射，以及用 jsdom + React 渲染真实 `client.js` 的观测台界面流程。详见 [插件 README 的开发与测试](./dsh-hindsight-workbench/README.md#开发与测试)。

## 许可

[MIT](./LICENSE) © 2026 Lachesism233。可自由使用、修改、再分发，保留版权与许可声明即可。
