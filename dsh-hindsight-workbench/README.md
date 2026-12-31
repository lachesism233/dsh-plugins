# Hindsight 记忆（Hindsight memory）

**给 DeepSeek Harness（DSH）Web / Desktop 用的 Hindsight 只读记忆观测台。** 如果 Hindsight 已经在替你记住会话、提交与导入资料，这个插件把这些记忆变成可以翻看、检索和追问的界面：一页概览、一套记忆浏览与语义回忆、一棵 Pages 阅读器、一张文档清单，以及一个显式提问（reflect）入口。

功能与信息结构参考 [hindsight.fnmdp.asia](https://hindsight.fnmdp.asia/) 的记忆观测台；**界面不照搬目标站的纸墨皮肤**，而是跟随 DSH 自带主题与配色。它在侧边栏注册入口 **「Hindsight 记忆」**（英文为 **Hindsight memory**）；插件行 id 为 `hindsight-workbench`，包名为 `@local/dsh-hindsight-workbench`。

> **只读，且只经由 Host 取数。** 浏览器页面只访问 DSH 同源、需会话认证的 `/dsh-hindsight-workbench/*` 路由；真正调用 Hindsight HTTP API v1 的是 Host。API Token 只在 Host 读取和使用，不会下发到浏览器，也不会写进日志或错误消息。插件不写入、不纠正、不删除任何 Hindsight 数据，也不改动上游的自动召回、写回与注入。

| 一览 | 说明 |
| --- | --- |
| 入口 | 侧边栏「Hindsight 记忆」（英文 “Hindsight memory”） |
| 五个视图 | 概览 / 记忆 / Pages / 文档 / 提问 |
| 数据来源 | Host 读取 `~/.hindsight/coding-agent.json`（或 `HINDSIGHT_CONFIG`）并调用 Hindsight HTTP API v1 |
| 浏览器侧 | 只请求 DSH 同源会话认证路由 `/dsh-hindsight-workbench/*`，不接触 Token |
| 写操作 | 无（没有写入、纠正、删除、重建 Pages 或编辑银行配置的入口） |
| 主题 | 跟随 DSH 主题变量（`--dsw-alias-*`）；不提供独立换肤按钮 |
| 界面语言 | 中文 / English；插件管理页标题与说明提供 8 种语言 |
| 运行环境 | DSH Web `0.4.0-rc.2` 及 `0.4.x`（`engines.dsh: ^0.4.0-rc.2`）；一个可达的 Hindsight 服务与有效配置 |
| 依赖与构建 | 无第三方运行时依赖、无构建步骤 |

## 界面与交互

- **整体布局**：左侧是观测台自己的导航栏（品牌、概览 / 记忆 / Pages / 文档 / 提问、带可见 `工作区` 标签的选择器、服务健康状态），右侧是带顶栏的滚动内容区。窄宽度时导航变为底部五项导航，工作区选择保留在顶部品牌条右侧。
- **顶栏**：面包屑、记忆库下拉框（`记忆库 · 节点数`，列出 Hindsight 返回的全部记忆库）、`实时 · 5s` 开关（仅概览显示）、`刷新`（提问页隐藏）。没有独立的主题切换按钮。
- **工作区与记忆库**：带可见 `工作区` 标签的选择器位于左下角（窄宽度时收进顶部品牌条右侧），默认跟随当前正在查看的 DSH 会话所属工作区（通过 `useSessions` 的 `retainedBy.mainView` 与 `useWorkspaces` 的 `sessionIds` 匹配）；无法识别时回退到已保存或第一个工作区。手动选择工作区后，当前面板实例内不再自动跟随；重新打开面板会再次尝试跟随当前会话。记忆库默认按 Hindsight 的工作区解析规则自动选择。可以在顶栏手动切换任意记忆库；切换工作区会清除手动选择并回到“跟随工作区”。选择保存在浏览器 `localStorage`。
- **实时刷新**：仅当当前页签是概览、页面可见、实时开关打开时，每 5 秒重新读取 `/overview`；关闭后显示 `已暂停`，偏好保存在 `localStorage`。近 7 天图表与最近记忆在切换银行、进入概览、手动刷新时读取，实时轮询中超过 30 秒会再取一次。
- **手动刷新**：重新读取上下文、概览和当前页签的数据（记忆列表；语义回忆模式下只重跑上一次已提交的问题；Pages 树与当前页正文；文档列表）；提问页不显示刷新。记忆 / 提问输入框里未提交的内容不会被清空，语义回忆刷新也不会读取未提交的新输入。
- **配置提示**：工作区被配置停用（`disabled`、`optInPaths`、`requireGitRepo`）或存在配置 warnings 时以提示条显示，仍可列出并手动选择记忆库。缺少 Token 时不显示空库误导，改为在各视图内容区显示 `无法读取 Hindsight 记忆` 的说明（含配置位置）和 `重试` 按钮，提问页也可直接重试；配置错误同样有可重试状态。

## 五个视图

### 概览

- **当前记忆库**：展示带 `::` 前缀弱化的库名、上次写入与上次整理相对时间、四个数字（`记忆节点`、`关联`、`文档`、`Pages`），以及 `待处理操作`、`失败操作`、`待整理`、`整理失败` 状态标签；队列没有异常时显示 `队列干净`。
- **构成与活跃**：
  - `记忆类型`：世界 / 经历 / 观察的占比条、数量与百分比；
  - `关联类型`：时间 / 实体 / 语义 / 因果的占比条、数量与百分比；
  - `近 7 天新增`：按世界 / 经历 / 观察堆叠的柱状图、`7 天共 N 条`、图例，以及可展开的 `每日明细` 表格（日期、世界、经历、观察、合计）。
- **最近记忆**：当前记忆库最近 6 条记忆，可直接展开查看详情；`全部 →` 跳到「记忆」。
- **所有记忆库**：列出全部记忆库的节点数、文档数、Pages 数与相对节点数占比条；点击任一行即可切换当前记忆库。
- **状态脚注**：`更新于` 时间、服务健康状态（有 `/health` 时）、版本（有 `/version` 时）。服务端内存 RSS 等宿主机指标不在 Hindsight API 里，本插件不采集也不展示。
- 首屏无数据时显示骨架屏；失败时显示 `加载失败：…` 与重试；有旧数据时刷新失败保留旧数据并提示 `刷新失败（下面显示的是上一份数据）：…`。

### 记忆

- 顶部是搜索框和 `浏览 / 语义回忆` 两种模式。输入框的占位文案随模式变化（`搜索记忆内容…` / `用一句话描述你想回忆什么…`）。
- **浏览模式**：
  - 服务端搜索 + 分页，每页 60 条；输入停顿 450ms 后自动搜索（支持中文输入法组合输入，组合期间不触发）；
  - 结果行显示 `共 N 条` 或 `搜索 “关键词” · N 条`；有更多时显示 `加载更多`，直到达到总数；
  - 无结果、空库、加载失败、加载更多失败都有对应状态和重试；
  - 该模式没有单独的“搜索”按钮，回车提交。
- **语义回忆模式**：
  - **不会自动运行**：切到该模式或换银行都不会自动请求；只有提交表单才发起新的回忆并调用 `POST /dsh-hindsight-workbench/memories/recall`（`max_tokens: 2000`）。已提交过问题时，点 `刷新` 只重跑上一次提交的问题，不会读取输入框中尚未提交的新内容；尚未提交过则不请求；
  - 空问题提交只提示 `先输入要回忆的内容`；提交后显示转圈的 `正在按语义回忆…`，结果行显示 `语义回忆 “问题” · 找到 N 条`；
  - 每条结果显示事实类型、时间与相关度（只取 `scores.final`，保留两位小数；缺失时不显示）；没有 `加载更多`；
  - 该模式没有取消按钮；等待中切回「浏览」、离开当前记忆库、切换工作区或卸载视图会中止请求并清除未完成的回忆；已完成的回忆结果在模式切换间保留。失败显示 `语义回忆失败：…` 和 `重试`。
- **记忆条目（两种模式共用）**：
  - 摘要显示正文（轻量行内 Markdown：行内代码、强调、http(s)/mailto 链接、`[[page:<id>]]` 引用）与元信息：事实类型、相对时间、`印证 ×N`（N>1）、最多 5 个实体；
  - 点击展开详情：`记忆 ID`、`提及时间`、`发生时间`（含结束时间时显示 `→`）、`上下文`、`文档`、`标签`、`印证`、`来源`（数量和前两个来源 ID）；
  - 进入详情不会额外发请求，数据来自列表 / 回忆响应。

### Pages

- 由记忆建模（mental model）生成的整页摘要。左侧把 Pages 树按深度缩进平铺成列表，默认选中第一页；每个节点显示更新时间，`is_stale` 为真时显示小圆点与 `待刷新` 标签。
- 右侧阅读器显示：`页摘要` 眉题、标题、`更新 MM-DD HH:mm · 相对时间`、`有新记忆 · 待刷新` 或 `最新` 标签、`由模型从记忆提炼`，然后是安全渲染的 Markdown 正文；页面有 `description` 时在底部提供可展开的 `生成提示词`。
- Markdown 支持：行内代码、粗体 / 斜体、围栏代码块、`#`–`####` 标题（映射为 h2–h4）、引用、有序 / 无序列表、分隔线、表格、`http(s)` / `mailto` 链接；正文开头的 YAML frontmatter 会被剥离。`[[page:<id>]]` 与 `[[<id>]]` 会渲染为可点击引用，点击后在 Pages 内打开对应页面。
- 引用指向当前 Pages 树中不存在的页面时，列表与当前页保留，并在上方提示 `未找到 Page “<id>”（可能已删除或不在当前记忆库）。`；通过导航重新进入 Pages 时默认选中第一页，不会复用上一次已消费的引用目标。
- 渲染完全由 React 元素拼装，不使用 `dangerouslySetInnerHTML`；原始 HTML（例如 `<img onerror=…>`）只作为文字显示，非 `http(s)/mailto` 链接（特别是 `javascript:`）不会转成可点击链接；外部链接带 `target="_blank"` 与 `rel="noopener noreferrer"`。
- 本版本按目标站移除了旧的 Pages 搜索框；Pages 只从树平铺列表选择。空 Pages、加载失败（可重试）、页面详情失败（可重试）都有独立状态。

### 文档

- 列出每次 retain 写入的原始文档元数据，**不显示原文**（Host 也不转发 `original_text`）：
  - 主行显示 `retain_params.context`，为空时显示 `（无上下文）`；
  - 元信息显示 `N 条记忆`、更新 / 创建时间、`N 字符`、文档 ID。
- 搜索支持服务端 `q`（450ms 防抖，支持中文输入法组合输入）；回车立即搜索。
- 每页 25 条，有更多时显示 `加载更多`；空库、无匹配、加载失败、加载更多失败有对应状态。没有操作记录列表。

### 提问（深度回忆）

- 对当前记忆库做一次显式 reflect。标题下提示通常 15–60 秒、最长 300 秒（Host 默认超时 300 秒）。
- 文本框下方是说明与 `提问` 按钮；三个示例问题（`我最近在忙什么？`、`有哪些没做完的事？`、`我的偏好和约定有哪些？`）只会填入输入框并聚焦，不会自动提交。
- **不会自动运行**；只有提交表单才调用 `POST /dsh-hindsight-workbench/memories/reflect`。运行中显示 `正在翻阅记忆…`、已等待秒数和 `取消`，同时禁用文本框、三个示例与提交按钮（按钮显示 `提问中…`），避免等待期间改写问题造成混淆；`取消` 会中止请求并恢复可编辑，显示 `已取消这次提问。`，修改问题后可再次提交。
- 完成后显示：所问问题（`“问题”`）、可选 `记忆里没有依据` 标签、安全渲染的 Markdown 回答，以及 `依据`：按世界 / 经历 / 观察分组，显示组名与数量，并逐条列出前 12 条文本（经验为空的分组不显示）。
- 失败时显示错误条，可修改问题后重提；`刷新` 在提问页隐藏。

## 只读与隐私边界

- **只读**：Host 只向上游发送下文清单中的查询请求（包含 recall 与 reflect），没有写入、纠正、删除、重建 Pages、编辑银行配置的入口。
- **不接管上游**：自动召回、写回与注入仍由 `@vectorize-io/hindsight-coding-agents` 等上游按自己的配置负责；本插件不修改它们，也不要求它们必须已安装。
- **Token 不出 Host**：Token 只从 Hindsight 配置与相关环境变量读取，只用于 Host → Hindsight 的 `Authorization: Bearer …`。最终 `apiUrl` 的 userinfo、query、fragment 会在 Host 移除；`/context` 返回的 `apiUrl` 还会再次脱敏；浏览器只拿到 `tokenConfigured: true/false`。Host 写回错误消息前会把 Token 字面值与 `Bearer …` 替换为 `[redacted]`。
- **同源路由**：`/dsh-hindsight-workbench/*` 是 DSH Web 的精确同源路由，受 DSH 会话认证保护；页面所有 `fetch` 都带 `credentials: 'same-origin'` 与 `cache: 'no-store'`。
- **不跟随重定向**：Host → Hindsight 的所有请求都设置 `redirect: 'error'`，避免凭据被转发到重定向目标。
- **无遥测、无第三方资源**：不加载外部脚本、字体、图片或统计；样式全部在 `client.js` 内，使用 DSH 主题 token。
- **无 HTML 注入**：没有 `dangerouslySetInnerHTML` 或 `innerHTML`；Pages、记忆与回答的 Markdown 由 React 元素渲染。
- **浏览器本地偏好**：`localStorage` 只存所选工作区、手动选择的记忆库、上次视图和实时开关（键 `dsh.hindsightWorkbench.workspace.v1`、`dsh.hindsightWorkbench.bank.v1`、`dsh.hindsightWorkbench.tab.v1`、`dsh.hindsightWorkbench.live.v1`）；不保存记忆内容、查询、回答、主题或 Token。
- **Host 不落盘**：不写数据库、不缓存 Hindsight 响应。

## 架构与数据流

```text
┌──────────────────────────── DSH Web（浏览器）────────────────────────────┐
│ 侧边栏「Hindsight 记忆」→ client.js：概览 / 记忆 / Pages / 文档 / 提问   │
│  · 只用 fetch(credentials: 'same-origin') 请求同源路由，不读取 Token     │
│  · 主题样式只引用 --dsw-alias-* 等 DSH 主题变量                            │
│  · localStorage 仅存：所选工作区、手动记忆库、上次视图、实时开关          │
└──────────────────────────────────┬───────────────────────────────────────┘
                                   │ GET/POST /dsh-hindsight-workbench/*
                                   │ （DSH 会话认证；JSON：{ok:true,…} / {ok:false,error}）
                                   ▼
┌──────────────────────────── DSH Host（插件）─────────────────────────────┐
│ index.js      校验方法 / 参数、裁剪返回字段、映射错误码、处理超时与取消   │
│ hindsight.js  每个请求重新读取配置、解析工作区与银行、附带 Authorization  │
└───────────────┬────────────────────────────────────┬─────────────────────┘
                │ 读取（每个请求）                     │ HTTPS + Bearer Token
                ▼                                    ▼
 ~/.hindsight/coding-agent.json          Hindsight 服务（自托管 / 云端 / daemon）
 （或 HINDSIGHT_CONFIG，及环境变量后备）   /v1/default/banks/… 与 /health、/version
```

一次概览首屏：

1. `GET /dsh-hindsight-workbench/context?workspace=<path>` → 配置 / 连接 / 银行解析摘要（不含 Token）；
2. `GET /dsh-hindsight-workbench/overview?workspace=<path>` → Host 并发获取记忆库列表、每个库的 `stats` 与 Pages 树计数，以及 `/health`、`/version`；
3. 当前库的 `GET /timeseries?period=7d` 与 `GET /memories?limit=6&offset=0`。

## 数据来源与 bank 解析

- **服务端数据**：全部来自 Hindsight HTTP API v1（见下方清单）；插件不自带记忆数据，也不在本地建索引。
- **工作区**：页面从 DSH 的 `useWorkspaces` 读取工作区列表（`workspaceId`、`title`、`path`），把所选工作区 `path` 作为 `workspace` 参数发给 Host。
- **自动解析顺序**：
  1. `mapPathToBank` 最长路径前缀命中（`resolveWorktrees: true` 时先按主 checkout 根，再按 linked worktree 自身路径；命中映射视为 opt-in，且不要求 Git 仓库）；
  2. 未命中时，`dynamicBankId: true` 有工作区时强制用 `bankIdTemplate`；`dynamicBankId: false` 只用静态 `bankId`；未设置时没有静态 `bankId` 就用模板（默认 `coding-agent::{gitProject}`），否则用静态 `bankId`；
  3. 都没有时未解析，页面回退到列表第一个记忆库。
- `bankSource` 取值：`mapPathToBank`、`bankId`、`template`、`none`。

### `bankIdTemplate` 占位符

| 占位符 | 取值 |
| --- | --- |
| `{gitProject}` | worktree 感知的 Git 项目名：`git rev-parse --git-common-dir` 公共目录 basename；若为 `.git` 取父目录 basename；非 Git 或 git 不可用时回退工作区目录 basename |
| `{project}` | 工作区目录 basename |
| `{harness}` | 固定为 `dsh` |
| `{gitOwner}`、`{gitRepoFullName}`、`{repoUrl}` | 从 `git config --get remote.origin.url` 解析（去掉凭据 / query / fragment）；没有 origin 时为 `unknown` |
| `{channel}`、`{user}` | 环境变量 `HINDSIGHT_CHANNEL_ID`、`HINDSIGHT_USER_ID`，缺省 `unknown` |

未知占位符替换为 `unknown`；替换进银行 id 时值中的 `/` 变为 `:`。

### linked worktree 与 `resolveWorktrees`

- `resolveWorktrees` 为布尔配置（顶层或 `harnesses.dsh`，环境变量 `HINDSIGHT_RESOLVE_WORKTREES`），默认 `true`。
- 为 `true` 时，`mapPathToBank`、`paths.<路径前缀>` 与 `requireGitRepo` 的“已映射”判断先按主 checkout 根目录匹配，未命中再尝试 linked worktree 自身路径；`optInPaths` 任一命中即启用。为 `false` 时只按 worktree 自身路径匹配。
- Host 在需要生成模板占位符、判断 linked worktree 继承 / `resolveWorktrees`、或判断 `requireGitRepo` 时，才会按需执行只读 Git 命令（`git rev-parse --git-common-dir`、`git config --get remote.origin.url`，每条 4 秒超时）；不联网，不修改仓库。

## 配置说明

**不需要在本插件里另配 Token。** Host 每次请求都会重新读取 Hindsight 配置；修改配置文件后回到工作台点 `刷新` 或切换工作区即可生效，无需重装或重启 DSH。

### 配置文件位置

- 默认：`~/.hindsight/coding-agent.json`（Windows 下即 `C:\Users\<用户名>\.hindsight\coding-agent.json`）。
- 环境变量 `HINDSIGHT_CONFIG` 可指定其他路径（支持 `~/` 开头）。
- 文件不存在时 `configExists: false`，继续使用默认值与环境变量；文件不是合法 JSON 或 `apiUrl` 非法时返回 `config-invalid`，不会调用 Hindsight，也不会回显原始 URL / 凭据。

### 分层与优先级

后列覆盖前列：**内置默认值 < 环境变量后备 < 配置文件顶层 < `harnesses.dsh`**。环境变量只在配置文件（及各层）没有显式设置对应字段时生效。在此之上，命中的 `paths.<路径前缀>` 与 `banks.<resolvedBankId>` 再按顺序覆盖**连接字段**（`serverMode`、`apiUrl`、`apiToken`、`apiPort`、`apiTokenEnv`、`apiHeaders`）：

- `paths.<路径前缀>`：按工作区路径前缀匹配，最长前缀胜出（`~` 展开；Windows 下忽略大小写）；其中银行解析字段会被忽略。
- `banks.<resolvedBankId>`：按解析出、重命名之前的银行 id 选中一次，在 `paths` 之后、重命名之前应用；支持连接字段以及 `bank`（字面重命名，只跳一次）、`disabled` 两个银行规则字段。
- 顶层与 `harnesses.dsh` 中的 `apiHeaders`、`paths`、`banks`、`mapPathToBank` 会合并（后者覆盖同键；`paths` 同路径前缀按字段合并）。

Token 单独按层从低到高解析：环境层基础（`HINDSIGHT_API_TOKEN_ENV` 指向的变量，其次 `HINDSIGHT_API_TOKEN`）→ 顶层 → `harnesses.dsh` → 命中的 `paths` → 命中的 `banks`。每层先看 `apiToken`，再看该层 `apiTokenEnv` 指向的变量；某层 `apiTokenEnv` 变量缺失或为空时保留之前已解析出的 Token。有 Token 就发送 `Authorization: Bearer …` 并覆盖 `apiHeaders` 里的同名头；`cloud` 模式最终没有 Token 时 `disabledReason` 为 `missing-token`，`self-hosted` / `daemon` 允许无 Token。

### 常用字段

| 字段 | 说明 |
| --- | --- |
| `serverMode` | `cloud`（默认）/ `self-hosted` / `daemon` |
| `apiUrl` | Hindsight 服务地址。`cloud` 缺省 `https://api.hindsight.ai`；`daemon` 未显式设置时为 `http://127.0.0.1:<apiPort>`；只允许 `http:` / `https:`，最终 URL 会移除 userinfo、query、fragment（并给出不含原始 URL 的通用 warning） |
| `apiPort` | `daemon` 模式本地端口，默认 `9077` |
| `apiToken` | API Token（明文只留在 Host 与配置文件里） |
| `apiTokenEnv` | 保存 Token 的环境变量名；变量缺失 / 为空时保留上一层 Token |
| `apiHeaders` | 追加给 Hindsight 请求的额外请求头（只取字符串值）；Token 存在时 `Authorization` 由 Host 覆盖 |
| `bankId` | 静态银行 id |
| `dynamicBankId` | 是否强制用模板生成银行 id（见上） |
| `bankIdTemplate` | 银行 id 模板，默认 `coding-agent::{gitProject}` |
| `mapPathToBank` | 工作区路径前缀 → 银行 id 的映射，最长前缀命中 |
| `optInOnly`、`optInPaths` | 自动记忆启用范围（`optInPaths` 也可由 `HINDSIGHT_OPT_IN_PATHS` 逗号分隔提供） |
| `requireGitRepo` | 要求 Git 仓库才视为启用；只有 Git 明确回答“not a git repository”（或没有工作区）才禁用为 `not-git-repo`，git 探测失败不禁用 |
| `resolveWorktrees` | 布尔值，默认 `true`（见上） |
| `disabled` | 停用该工作区 / 该银行的自动记忆（不影响浏览与手动选择银行） |
| `paths`、`banks`、`harnesses.dsh` | 按路径 / 银行 / DSH 专属层覆盖连接与规则（见上） |

`apiHeadersCommand` 等高级字段不生效（不执行命令）。

### 停用原因（`disabledReason`）

| 值 | 含义 |
| --- | --- |
| `disabled` | 显式配置了 `disabled` |
| `opt-in-only` | 工作区不在 `optInPaths` 中且未被 `mapPathToBank` 命中 |
| `not-git-repo` | 配置了 `requireGitRepo`，且 Git 明确回答不是仓库（或没有工作区），且未被映射 |
| `missing-token` | `cloud` 模式缺少 Token |

优先级为 `disabled` → `opt-in-only` → `not-git-repo` → `missing-token`。除 `missing-token` 外，这些停用不会阻止浏览与手动选择银行。

### 环境变量后备

配置文件 / 层中未显式设置时读取：`HINDSIGHT_API_URL`、`HINDSIGHT_SERVER_MODE`、`HINDSIGHT_API_PORT`、`HINDSIGHT_BANK_ID`、`HINDSIGHT_DYNAMIC_BANK_ID`、`HINDSIGHT_BANK_ID_TEMPLATE`、`HINDSIGHT_OPT_IN_ONLY`、`HINDSIGHT_OPT_IN_PATHS`、`HINDSIGHT_REQUIRE_GIT_REPO`、`HINDSIGHT_DISABLED`、`HINDSIGHT_RESOLVE_WORKTREES`；模板占位符另读 `HINDSIGHT_CHANNEL_ID`、`HINDSIGHT_USER_ID`。

### 示例配置（自托管）

```json
{
  "serverMode": "self-hosted",
  "apiUrl": "https://hindsight.example.com",
  "apiTokenEnv": "HINDSIGHT_API_TOKEN",
  "bankIdTemplate": "coding-agent::{gitProject}"
}
```

### 超时与插件行配置

Host 默认超时：`overview` 30 秒；`timeseries`、`memories`、`pages`、`documents` 各 20 秒；`recall` 120 秒；`reflect` 300 秒。超时统一映射为 HTTP `504` 与 `timeout` 错误码。需要调整时，可在插件行 `hindsight-workbench` 的 `config` 中写入对应毫秒正整数：`overviewTimeoutMs`、`timeseriesTimeoutMs`、`memoriesTimeoutMs`、`pagesTimeoutMs`、`recallTimeoutMs`、`reflectTimeoutMs`、`documentsTimeoutMs`。

## Host 路由与 Hindsight API 清单

### Host 同源路由（前缀 `/dsh-hindsight-workbench`）

由 `index.js` 通过 `ctx.webServer.register({ kind: 'exact', path, handler })` 注册，受 DSH 会话认证保护。成功响应统一为 `{ "ok": true, … }`，失败为 `{ "ok": false, "error": { "code", "message" } }`；所有响应带 `Cache-Control: no-store` 与 `X-Content-Type-Options: nosniff`。

| 方法 | 路径 | 参数 | 用途与主要返回字段 |
| --- | --- | --- | --- |
| GET | `/context` | `workspace?` | 配置 / 连接 / 银行解析摘要：`context.{ configPath, configExists, workspace, serverMode, apiUrl, tokenConfigured, bankId, bankSource, disabled, disabledReason, warnings }`（不含 Token；`apiUrl` 已脱敏） |
| GET | `/overview` | `workspace?` | 全局概览：`banks[]`（`bankId`、`name`、`factCount`、`lastDocumentAt`、`lastWriteAt`、`stats`、`pagesCount`）、`totals.{ banks, nodes, links, documents, pages }`、`health: { status } \| null`、`version: string \| null`、`resolvedBankId`、`resolvedDisabled`、`resolvedDisabledReason`、`generatedAt`。`stats` 字段为 camelCase：`bankId`、`totalNodes`、`totalLinks`、`totalDocuments`、`totalObservations`、`nodesByFactType`、`linksByLinkType`、`pendingOperations`、`failedOperations`、`operationsByStatus`、`lastConsolidatedAt`、`lastMemoryWriteAt`、`pendingConsolidation`、`failedConsolidation`、`pausedMentalModels`。单个库的 `stats` / Pages 树失败或 `/health`、`/version` 失败不会让整个概览失败（失败的 `stats` 回退到列表里的 `fact_count`，`pagesCount` 为 `null`） |
| GET | `/timeseries` | `bank`、`workspace?`、`period?` | `period` 允许 `1h` / `12h` / `1d` / `7d` / `30d` / `90d`，默认 `7d`；返回 `bank`、`period`、`buckets[]`（`time`、`world`、`experience`、`observation`） |
| GET | `/memories` | `bank`、`workspace?`、`limit?`、`offset?`、`q?` | `total`、`limit`、`offset`、`items[]`；`limit` 1–100 默认 60，`offset` 0–100000，`q` 最长 200 字符。条目投影字段：`id`、`type`、`text`（≤8000）、`tags`、`scores`、`context`、`documentId`、`mentionedAt`、`date`、`occurredStart`、`occurredEnd`、`entities[]`、`proofCount`、`sourceMemoryIds[]`、`state` |
| POST | `/memories/recall` | JSON 体 `{ bank, query, workspace?, maxTokens? }` | `results[]`（与 `/memories` 条目同形，最多 80 条）；`query` 最长 2000 字符，`maxTokens` 100–4000 默认 1000 |
| POST | `/memories/reflect` | JSON 体 `{ bank, query, workspace? }` | `answer: { text, abstained, basedOn }`；`query` 最长 2000 字符。`basedOn` 为 `{ world: [], experience: [], observation: [] }` 或 `null`（Host 把上游 `based_on.memories` 按事实类型分组，并丢弃内部 `trace`） |
| GET | `/pages/tree` | `bank`、`workspace?` | `roots[]`，节点字段 `id`、`kind`、`name`、`description`（≤4000）、`tags`、`mentalModelId`、`timestamp`、`isStale`、`lastRefreshFailedAt`、`childCount`、`children`（深度 ≤ 8、总计 ≤ 1000 个节点） |
| GET | `/pages/page` | `bank`、`workspace?`、`id` | `page.{ id, name, type, description(≤4000), tags, timestamp, body(≤600000), markdown(≤600000) }` |
| GET | `/documents` | `bank`、`workspace?`、`limit?`、`offset?`、`q?` | `total`、`limit`、`offset`、`items[]`（`id`、`context` ≤1000、`tags`、`createdAt`、`updatedAt`、`textLength`、`factCount`）；`limit` 1–100 默认 25，`offset` 0–100000，`q` 最长 200 字符。不转发 `original_text` / 文档正文 |

`bank` 必填且最长 200 字符，`bank` 与 `page id` 不允许 `.` / `..` 或包含控制字符；`workspace` 最长 4096 字符且不允许 NUL / 控制字符（超限或非法返回 `400 bad-request`，不截断）。POST 体上限 64 KiB，超出返回 `413 payload-too-large`。错误映射：

| HTTP | `error.code` | 触发条件 |
| --- | --- | --- |
| 400 | `bad-request` / `invalid-json` | 缺少或非法参数、请求体不是合法 JSON 对象等 |
| 404 | `not-found` | 未知路由，或 Hindsight 返回 404 |
| 405 | `method-not-allowed` | 方法不匹配（响应带 `Allow`） |
| 413 | `payload-too-large` | POST 体超过 64 KiB |
| 500 | `config-invalid` / `error` | 配置无法解析 / 其他宿主端错误 |
| 502 | `network` / `invalid-response` / `auth` / `upstream-error` | 无法连接 / 上游数据不可识别 / 上游 401 或 403 / 其他上游错误 |
| 503 | `missing-token` | 需要 Token 但未配置 |
| 504 | `timeout` | 上游超时 |

浏览器关闭连接（切页、切库、取消提问等）时，Host 会中止对 Hindsight 的进行中请求；错误消息中的 Token 字面量与 `Bearer …` 会在返回前替换为 `[redacted]`。

### 调用的 Hindsight HTTP API v1

基址为解析后的 `apiUrl`（只允许 `http:` / `https:`，移除 userinfo、query、fragment，去掉末尾斜杠后拼接路径，可带合法子路径）。银行 id 与 page id 都做 URL 编码；有 Token 时带 `Authorization: Bearer <token>`；所有请求都带 `redirect: 'error'`。

| 方法 | Hindsight 路径 | 说明 |
| --- | --- | --- |
| GET | `/health` | 服务健康状态（概览使用；失败不致命） |
| GET | `/version` | 版本信息（概览使用；失败不致命） |
| GET | `/v1/default/banks` | 银行列表 |
| GET | `/v1/default/banks/{bank}/stats` | 统计（节点、关联、文档、操作、整合等） |
| GET | `/v1/default/banks/{bank}/stats/memories-timeseries?period=7d&time_field=created_at` | 近 7 天新增趋势 |
| GET | `/v1/default/banks/{bank}/memories/list?limit=&offset=&q=` | 记忆浏览与服务端搜索 |
| POST | `/v1/default/banks/{bank}/memories/recall` | 请求体 `{ "query": …, "max_tokens": … }` |
| POST | `/v1/default/banks/{bank}/reflect` | 请求体 `{ "query": …, "include": { "facts": {} } }`（让上游返回 `based_on` 依据） |
| GET | `/v1/default/banks/{bank}/pages/tree` | Pages 树（含 `is_stale` 等元数据） |
| GET | `/v1/default/banks/{bank}/pages/{pageId}` | Page 正文与生成提示词 |
| GET | `/v1/default/banks/{bank}/documents?limit=&offset=&q=` | 文档元数据列表 |

## 已知限制

- **只读**：不提供写入、纠正、删除、重建 Pages、编辑银行配置或新建 / 删除银行。
- **主题跟随 DSH**：不复制目标站点的纸墨皮肤，也不提供独立换肤按钮；目标站主题色仅通过 DSH 主题 token 继承。
- **不显示宿主机内存**：目标站概览会显示 Hindsight 进程的 RSS / 可用内存；这些不在 Hindsight API 中，本插件不采集、不展示。
- **没有全局「全部记忆库」聚合**：顶栏下拉框列出全部银行并切换当前库，但统计、趋势、记忆、Pages、文档和提问始终针对当前银行；不提供跨库 recall / reflect。
- **Pages 没有搜索**：按目标站当前版本移除了旧的 Pages 搜索框；Pages 只能从树平铺后的列表选择，引用跳转可按 id 打开已列出的页面。
- **没有操作记录列表**：目标站与旧版工作台的「操作」清单已移除；概览只显示待处理 / 失败操作数量。
- **没有独立轮询的跨页刷新**：只有概览在实时开关打开且页面可见时每 5 秒轮询；其他视图在进入、切换银行、切换工作区或点 `刷新` 时读取。
- **速度取决于上游**：概览需要并发读取每个银行的统计与 Pages 树；银行很多时首屏会变慢。recall 与 reflect 只在显式提交时运行，慢时可离开页面 / 切库中止（提问页还可点 `取消`）。
- **字段以服务端为准**：不同 Hindsight 版本返回的字段可能不同；Host 做容错裁剪，缺失数值按 0、缺失时间按 `null` 处理，界面以 `—` 或空态显示。
- **反射依据分组**：Host 将 `based_on.memories` 按 `type` 分为世界 / 经历 / 观察；未知类型归入观察。`mental_models`、`directives` 等其他依据不展示。
- **版本假设**：按 Hindsight `v1.4.1` 的实际响应验证；更老版本若没有 `/stats/memories-timeseries` 或 `/pages/tree` 的 `is_stale`，对应卡片会显示统计加载失败 / 按“最新”处理。
- **Markdown 为轻量实现**：不是完整 CommonMark；原始 HTML 不解析，只有 `http(s)` / `mailto` 链接可点击，`[[id]]` / `[[page:id]]` 可跳转。
- **文档不显示原文**：只显示上下文、标签、时间、字符数、记忆数与 ID。
- **验证范围**：在 DSH Web `0.4.0-rc.2` + Hindsight `v1.4.1` 自托管上验证；云端、daemon 及其他版本按同一 API 契约工作，但未逐一验证；DSH 跨大版本可能不兼容。

## 安装与卸载

### 前置要求

- DSH Web（桌面版或 `dsh web`）`0.4.0-rc.2`，支持 `0.4.x`；`engines.dsh` 为 `^0.4.0-rc.2`。
- 一个可达的 Hindsight 服务（自托管、云端或 daemon）与 Hindsight 配置或环境变量。本插件不安装、不启动、不管理 Hindsight。
- 可选：已安装并启用 `@vectorize-io/hindsight-coding-agents`，这样才有持续写入的记忆可看。

### 安装

本插件位于仓库的 `dsh-hindsight-workbench/` 子目录，是可独立安装的 DSH bundle。本版本为 `0.2.0`。

1. 由有权限的 Agent 调用：

   ```text
   plugin_manager(
     action: "install_bundle",
     target: "<本仓库绝对路径>/dsh-hindsight-workbench"
   )
   ```

   例如 `C:\Users\<用户名>\Documents\deepseek-harness\dsh-plugins\dsh-hindsight-workbench`。

2. 或在 DSH 的 **插件** 页面 → **添加插件** → 选择 `dsh-hindsight-workbench` 文件夹。本地目录安装后不要移动或删除该文件夹，否则插件失效。
3. 安装后刷新 DSH 页面，侧边栏会出现 **「Hindsight 记忆」**；如未出现，请在 **插件** 页面确认插件行 `hindsight-workbench` / `@local/dsh-hindsight-workbench` 已启用。本插件没有构建步骤，不需要在插件目录里执行 `npm install`。

### 卸载或停用

在 **插件** 页面停用 / 移除 `@local/dsh-hindsight-workbench`，或：

```text
plugin_manager(action: "remove_bundle", target: "@local/dsh-hindsight-workbench")
```

停用或移除后，侧边栏入口与观测台消失，不影响 Hindsight 里的数据、配置文件，也不影响上游 `@vectorize-io/hindsight-coding-agents` 的自动记忆。

## 开发与测试

### 文件

| 文件 | 作用 |
| --- | --- |
| `package.json` | bundle / client 清单、导出、`files`、`engines.dsh`、版本 `0.2.0` |
| `cordis.patch.yml` | 向 profile 插入 `hindsight-workbench` 行 |
| `index.js` | Host 插件：在 DSH Web 注册 9 条精确路由，校验参数、裁剪 / 映射响应字段、统一错误码与超时 |
| `hindsight.js` | 读取 Hindsight 配置、解析工作区与银行、调用 Hindsight HTTP API v1 的客户端（含 `health`、`version`、`timeseries`、`memoriesList`） |
| `client.js` | 预构建的 Client 模块：观测台五个视图、中英文文案、轻量 Markdown 渲染、跟随 DSH 主题的样式 |
| `locale/*.json` | 插件管理页标题与说明（8 种语言） |
| `icon.svg` | 原创图标：星点知识卡片 |
| `README.md` | 本文档 |
| `LICENSE` | MIT 许可证副本（与仓库根 `LICENSE` 一致） |
| `tests/` | Node 内置测试（`node --test`，不进入插件运行时） |

### 运行测试

没有第三方运行时依赖；测试使用 Node 内置 test runner，需要 Node ≥ 20。`client.test.mjs` 需要 `tests/package.json` 里的测试专用依赖（`jsdom`、`react`、`react-dom`），它们只安装在 `tests/` 下、不会进入插件运行时：

```powershell
cd dsh-hindsight-workbench\tests
npm install
npm test
```

也可以直接运行：

```powershell
cd dsh-hindsight-workbench\tests
node --test hindsight.test.mjs host.test.mjs client.test.mjs
```

测试使用注入的假 `fetch`、假 Git、假配置与临时目录，不访问真实 Hindsight 服务，也不会读取或写入真实的 Hindsight 配置与 Token。当前共 **67 项**：

- `tests/hindsight.test.mjs`（31 项）：配置路径与分层、环境变量后备、Token 分层回退、`serverMode` / `apiUrl` 脱敏与校验、`resolveWorktrees` 与 linked worktree 继承、`requireGitRepo` 三态、bank 解析（`mapPathToBank`、`dynamicBankId`、`banks` 重命名 / 停用 / 连接覆盖、模板占位符、Git 探测）、停用原因，以及 Hindsight HTTP 客户端的方法 / URL / 请求体 / 请求头 / `redirect: 'error'` / 超时 / 取消 / 错误脱敏；新增 `health`、`version`、`timeseries`、`memoriesList`。
- `tests/host.test.mjs`（22 项）：9 条 Host 路由的投影与校验，包括概览聚合与降级（单库 stats / Pages / health / version 失败）、趋势 period 与桶裁剪、记忆列表的实体 / 来源 / 分数投影与 q 截断、recall 的 POST-only / 请求体 / maxTokens 夹取 / 去除 trace、reflect 的 `based_on` 分组与去 trace、Pages 的 stale / 提示词 / 正文、文档只返回元数据、未知路由与 405、非法标识 / workspace、非法 JSON 与 413、缺少 Token、上游错误映射、Token 脱敏、workspace 透传、配置错误映射与 `apiUrl` 脱敏。
- `tests/client.test.mjs`（14 项）：用 jsdom + React 渲染真实 `client.js`，覆盖模块元数据 / 槽位 / 字典与 DSH 主题 token、概览五块内容与切库、5 秒实时轮询与暂停、手动刷新、记忆分页 / 展开 / 防抖搜索 / 空态、语义回忆显式触发 / 等待态 / 分数、Pages 的 stale / 提示词 / Markdown 安全渲染 / wikilink / 切页 / 重试 / 空态、文档分页 / 元数据 / 搜索、提问的示例填充 / reflect / 依据分组 / 取消 / 超时错误、缺少 Token 恢复与配置提示、上下文错误重试、工作区解析与记忆库偏好持久化、跟随当前 DSH 会话工作区与手动覆盖。

## 许可

MIT © 2026 Lachesism233。见 [LICENSE](./LICENSE)（与仓库根 `LICENSE` 相同）。可自由使用、修改、再分发，保留版权与许可声明即可。
