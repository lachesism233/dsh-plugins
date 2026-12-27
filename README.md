# dsh-plugins

[![visitors](https://visitor-badge.laobi.icu/badge?page_id=lachesism233.dsh-plugins)](https://github.com/lachesism233/dsh-plugins)


Lachesism233 的 DeepSeek Harness（DSH）插件合集。每个子目录都是一个可独立安装的 bundle。

| 插件 | 包名 | 版本 | 说明 |
| --- | --- | --- | --- |
| [`dsh-usage-cost`](./dsh-usage-cost/README.md) | `@local/dsh-usage-cost` | 0.13.0 | 本地用量与费用账本（适配 DSH 0.4.0）：DeepSeek 模型按精确模型名匹配官方牌价（缓存 6 小时）；其他模型按“提供方 + 模型名”匹配 models.dev 公共目录（缓存 24 小时），并以**实时 USD/CNY 汇率**折算人民币估算（汇率与牌价并行刷新，缓存 6 小时、失败重试，无缓存时回退 7.2）；支持滚动近 24 小时范围与稳定时钟对齐分桶；趋势图自动细分到分钟 / 小时 / 天 / 周，支持柱状 / 平滑折线与键盘导航；看板记住上次范围与指标 / 图形选择；侧边栏角标使用精简快照并可自定义。 |

## 插件简介：dsh-usage-cost

- **侧边栏入口与可自定义角标**：`用量与费用` 入口打开看板；行尾角标默认显示 `全部 · ¥…`，看板右上角 **自定义角标** 可切换 `费用 / Token`、`今天 / 近 24 小时 / 近 7 天 / 近 30 天 / 全部 / 自定义日期`，范围标签始终随数值显示；设置保存在浏览器 `localStorage`。
- **详细看板**：可按今天 / 近 24 小时 / 近 7 天 / 近 30 天 / 全部切换，并记住上次选择的范围、趋势 / 构成指标和柱状 / 平滑折线图形。趋势图根据可用宽度自适应选择时间粒度（分钟 / 小时 / 天 / 周，不使用月 / 年桶；空间越大越细）。查看总览 KPI、花费趋势（费用 / Token）、费用与 Token 构成、模型 / 工作区 / 会话来源拆解、星期 × 小时热力图，以及可搜索、排序、筛选、展开的会话明细。
- **数据与隐私**：用量只读本机 `$DSH_HOME/sessions` 会话日志；Host 只注册经 DSH 会话认证的只读本地快照端点；不需要 API key、不发送遥测。对外请求只有 Host 抓取 [DeepSeek 官方牌价页](https://api-docs.deepseek.com/zh-cn/quick_start/pricing)（缓存 6 小时）、[models.dev 模型目录](https://models.dev/api.json)（缓存 24 小时）和 [USD/CNY 实时汇率](https://open.er-api.com/v6/latest/USD)（主源失败时尝试 [frankfurter.dev](https://api.frankfurter.dev/v1/latest?base=USD&symbols=CNY)，缓存 6 小时）；点「刷新」会同时重抓。
- **费用口径**：DeepSeek 模型优先按精确模型名匹配从 [DeepSeek 模型 & 价格](https://api-docs.deepseek.com/zh-cn/quick_start/pricing) 抓取到的官方牌价，再按事件发生时的北京时间峰谷时段逐次估算。其他模型按模型路由的「提供方 + 模型名」匹配 models.dev 公共目录（美元 / 百万 tokens，含上下文阶梯价），再按实时 USD/CNY 汇率折算为人民币估算；汇率与牌价并行刷新，无可用汇率时回退 1 USD = 7.2 CNY，设置 `DSH_USAGE_USD_CNY` 可固定覆盖。两个来源都匹配不到的模型标记为未定价，不套用其他模型价格。**所有费用均为估算，不是实际账单**；详细口径与限制见 [插件说明](./dsh-usage-cost/README.md)。
- **不接管输入框**：插件不占用 `conversation.composer.dock`，输入框下方仍是 DSH 内置用量显示。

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

### 卸载或停用

在 **插件** 页面停用 / 移除 `@local/dsh-usage-cost`；或：

```text
plugin_manager(action: "remove_bundle", target: "@local/dsh-usage-cost")
```

停用或移除后，侧边栏入口、角标和看板消失；输入框下方仍保持 DSH 内置用量显示。

## 要求

- DSH Web（桌面版或 `dsh web`）。当前版本在 DSH `0.4.0-rc.1` 上开发与验证，`engines.dsh` 为 `^0.4.0-rc.1`（覆盖 `0.4.0` 及后续 `0.4.x`）；跨 DSH 大版本可能不兼容，升级 DSH 后请回归一次。
- 无第三方运行时依赖、无构建步骤：`index.js`、`ledger.js`、`pricing.js` 与预构建的 `client.js` 就是运行产物。
- 只读取当前 Host 可见的本机会话日志；不需要任何凭据。网络请求只在首次或缓存过期后发生：从 `api-docs.deepseek.com` 获取官方牌价（缓存 6 小时）、从 `models.dev/api.json` 获取非 DeepSeek 模型目录（缓存 24 小时，约 7 MB 原始 JSON）、从 `open.er-api.com` 获取实时 USD/CNY 汇率（主源失败时尝试 `api.frankfurter.dev`，缓存 6 小时）；离线时可使用尚未过期的缓存，缓存失效时如实显示对应模型未定价 / 牌价不可用，汇率无缓存时以 7.2 回退估算并标注。

## 目录约定

```text
dsh-plugins/
├── README.md
├── LICENSE
├── .gitignore
└── dsh-usage-cost/               # 一个可独立安装的 bundle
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
```

## 开发与测试

```powershell
cd dsh-usage-cost\tests
npm install
npm test
```

测试包含官方牌价解析与缓存/过期/重试用例（`pricing-test.mjs`，本地 fixture + 假 fetch，不联网）、纯函数与合成事件用例，以及读取本机真实 `$DSH_HOME/sessions` 的本地集成用例（`ledger-test.mjs`、`client-test.mjs`）；后者需要本机有 DSH 会话数据。测试不会把会话内容写入仓库。测试依赖 React、ReactDOM、jsdom 只安装在 `dsh-usage-cost/tests/`，不会进入插件运行时。

## 许可

[MIT](./LICENSE) © 2026 Lachesism233。可自由使用、修改、再分发，保留版权与许可声明即可。
