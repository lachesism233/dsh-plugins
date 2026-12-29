# Hindsight 记忆（Hindsight memory）

**给 DeepSeek Harness（DSH）Web / Desktop 用的 Hindsight 只读记忆工作台。** 如果 Hindsight 已经在替你记住会话、提交与导入资料（由 `@vectorize-io/hindsight-coding-agents` 等上游负责），这个插件把那些记忆变成可以自己翻看的东西：一页概览、一棵 Pages 树、一个原始记忆搜索框、一张文档与操作清单，以及一个可以追问“为什么”的深度回忆输入框。

它在侧边栏注册入口 **「Hindsight 记忆」**（英文界面为 **Hindsight memory**）；插件行 id 为 `hindsight-workbench`，包名为 `@local/dsh-hindsight-workbench`。

> **只读，且只经由 Host 取数。** 浏览器页面只访问 DSH 同源、需会话认证的 `/dsh-hindsight-workbench/*` 路由；真正调用 Hindsight HTTP API v1 的是 Host。API Token 只在 Host 读取和使用，不会下发到浏览器，也不会写进日志或错误消息。插件不写入、不纠正、不删除任何 Hindsight 数据，也不改动上游的自动召回、写回与注入。

| 一览 | 说明 |
| --- | --- |
| 入口 | 侧边栏「Hindsight 记忆」（英文界面 “Hindsight memory”） |
| 五个页签 | 概览 / Pages / 记忆 / 文档 / 深度回忆（最后一个页签是深度回忆 reflect） |
| 数据来源 | Host 读取 `~/.hindsight/coding-agent.json`（或 `HINDSIGHT_CONFIG`）并调用 Hindsight HTTP API v1 |
| 浏览器侧 | 只请求 DSH 同源会话认证路由 `/dsh-hindsight-workbench/*`，不接触 Token |
| 写操作 | 无（没有写入、纠正、删除、重建 Pages 或编辑银行配置的入口） |
| 界面语言 | 中文 / English；插件管理页标题与说明提供 8 种语言 |
| 运行环境 | DSH Web `0.4.0-rc.2` 及 `0.4.x`（`engines.dsh: ^0.4.0-rc.2`）；一个可达的 Hindsight 服务与有效配置 |
| 依赖与构建 | 无第三方运行时依赖、无构建步骤 |

## 在哪里看到它

- **侧边栏**：`Hindsight 记忆`。打开后是独立工作台，不会改变当前会话；窗口较窄时侧边栏会自动收起，展开即可看到。
- **页面顶部**：眉题 `HINDSIGHT · 长期记忆`、标题与说明、`只读` 标记（英文界面为 `Read-only`），以及最近一次成功读取的时间（`更新于 {time}`）。`刷新` 按钮始终显示在页头右侧：正在读取配置时禁用并显示 `刷新中…`。点击它总会重新读取配置摘要（`context`）与银行列表；如果当前在 概览 / Pages / 文档，还会重取当前页签的数据（Pages 连同当前打开的正文）；在 记忆 / 深度回忆 只重读配置与银行列表，**不会重跑** recall / reflect，也不会清空输入与已有结果。
- **工作区与银行选择**：在页签上方。工作区下拉来自 DSH 的 `useWorkspaces`（显示标题与路径）；银行下拉的默认项是 `跟随工作区 · {bank}`，其余选项为 Hindsight 返回的全部银行（`名称 · bank id`，名称与 id 相同时只显示 id）。切换工作区会清空手动选择、回到“跟随工作区”；手动选中的银行如果在刷新后不在银行列表里，也会自动回到“跟随工作区”。
- **状态条**：显示 Hindsight 服务地址、`Token 已配置 / Token 未配置`、配置文件路径（找不到文件时显示 `未找到配置文件`，此时使用环境变量中的连接设置）。若工作区被配置停用（`disabled`、`optInPaths`、`requireGitRepo`），或缺少 Token，会显示对应的提示条；除缺少 Token 外，面板仍会列出银行并允许手动选择任意银行。配置产生的通用 warning（例如 `apiUrl` 中的 userinfo / query / fragment 被移除、自托管缺少 `apiUrl` 时回退到云端默认地址）会作为「配置提示」显示，不回显原始 URL。
- **无 Token 或无银行时**：页头 `刷新` 仍可使用，内容区显示「还没有可浏览的银行」、提示「请检查 Hindsight 配置、Token 与服务状态后点击刷新重试。」与 `重试` 按钮。补齐 Token 或修正配置后点 `刷新`（或 `重试`）即可原地恢复，无需刷新整个页面。
- **插件管理页**：标题与说明已本地化为中文、英文、德文、西班牙文、法文、日文、葡萄牙文和俄文。本插件不声明 `meta.detail`，详情页回退显示本 README；不附带预览图或 `docs/DETAIL.md`。

如果侧边栏一时没有这一行，请到 **插件** 页面确认 `@local/dsh-hindsight-workbench` 已启用并刷新页面。

## 功能：五个页签

### 概览

- **四张数字卡**：
  - `记忆节点`：节点总数，并注明其中观察（`total_observations`）多少条；
  - `文档`：会话与导入资料写入的文档数；
  - `Pages`：从记忆中整理出的页面数，由 Pages 树计数得出；Pages 树请求失败时显示 `—` 与 `暂不可用`；
  - `待处理操作`：待处理操作数，并注明失败多少条。
- **节点构成**：按事实类型（观察 / 经历 / 世界知识 / 观点；未知类型原样显示）画横向占比条，没有统计时给出空态。
- **从哪里开始**：说明与两个快捷按钮——`搜索原始记忆`（跳到「记忆」）与 `浏览 Pages`（跳到「Pages」）。
- **银行状态**：银行 ID、服务地址、最后写入时间、最后整合时间、待整合数量、整合失败数量，以及 `解析方式 · …` 标签（`mapPathToBank 命中` / `静态 bankId` / `模板解析` / `未解析`；手动选择银行时显示 `解析方式 · 手动选择`，不再使用工作区的解析来源）。
- 这是默认页签；首屏只请求配置上下文、银行列表，以及当前页签的轻量数据（概览统计 + Pages 树计数）。

### Pages

- **左侧列表**：默认读取 Pages 树并平铺为带缩进的列表（自动选中第一个 Page 并加载正文）。提交搜索会清空旧选中与旧正文，改为显示搜索结果（名称与片段）和 `共 N 条结果`；搜索成功且有结果时自动选中第一条并加载正文，搜索中 / 无结果 / 失败时右侧显示 `选择左侧的 Page 阅读`，不会保留旧 Page。`清空搜索` 回到 Pages 树并自动选中第一页。没有 Pages 时显示空态，并引导去「记忆」页签搜索原始记忆。
- **右侧阅读器**：显示标题、描述、标签，以及 `复制正文` 按钮；正文用轻量 Markdown 渲染，**会剥离 YAML frontmatter**。支持标题、段落、粗体、行内代码、围栏代码块、引用、有序 / 无序列表、分隔线、表格和 `http(s)` 链接（新标签页打开）；`[[page:<id>]]` 会渲染为 `Page · <id>` 按钮（带 `aria-label`「打开 Page {id}」），点击后在面板内加载并跳转到对应 Page。它不是完整的 Markdown 实现，复杂语法可能原样显示。
- **安全**：渲染完全由 React 元素拼装，不使用 `dangerouslySetInnerHTML` 或 `innerHTML`；外链带 `rel="noopener noreferrer"`。
- **刷新与窄屏**：点 `刷新` 会同时重新读取当前打开的 Page 正文；页宽 ≤ 900px 时列表与阅读器改为单列，点击列表项会把阅读器滚入视野；≤ 560px 时不再隐藏「创建 / 更新」时间列，表格改为横向滚动以保留全部列。
- 读取 Page、搜索 Pages 时都有加载态与错误态（可 `重试`）；切换工作区或银行会清空搜索词、选中页与已读正文。

### 记忆

- 直接搜索银行的**原始记忆**（Hindsight `memories/recall`）：输入问题或关键词后点 `搜索记忆`，也可以点 `试试：` 后面的示例词立即检索。
- **不会自动运行**：只有提交表单或点击示例才会发出 recall 请求；进入页签、换银行、点 `刷新` 都不会自动召回，点 `刷新` 也不会清空输入与已有结果。
- 检索中显示 `正在检索记忆…` 与 `取消` 按钮，并提示“检索可能较慢，可以随时取消”；点击 `取消` 会中止浏览器请求（Host 也会在连接关闭时中止对 Hindsight 的调用），并提示 `已取消检索，可以修改关键词后重新搜索。`（不是回到初始空态）。
- 有结果时结果头显示 `{n} 条记忆 · 检索词：{query}`，回显本次执行的检索词。每条结果显示事实类型标签（观察 / 经历 / 世界知识 / 观点）、相关度、提及时间、正文与标签。相关度优先取 `scores.final`，其次 `scores.reranker`，再次 `scores.semantic`（保留两位小数）；三者都没有时不显示相关度，不再把 `scores` 里的其他数值（如 BM25 的 `keyword`）当作相关度。
- 没有结果、请求失败（错误卡按钮为 `重新检索`）都有对应状态；`重新检索` 会重跑上一次查询。
- 切换银行或工作区会中止进行中的检索，并清空结果与输入框。

### 文档

- **文档**：列出 Hindsight 中的文档（会话、提交记录与导入资料写入的文档），只有四列——`文档 ID`、`标签`、`创建`、`事实`（事实数）；卡片计数为 `{n} 份文档`。**只显示元数据，不显示原文**，Host 也不向页面转发文档正文。
- **最近操作**：列出最近的操作记录，卡片计数为 `最近 {n} 条操作`，表格列为 `操作`、`状态`、`更新`、`错误`。`操作` 列以操作类型为主视觉（如 `retain`、`consolidation`、`refresh_mental_model`），操作 id 以次级等宽小字放在下一行；错误为空时显示次级灰色的 `—`（不再用错误红）。
- 两个列表各自分页：文档先取 30 条、操作先取 20 条；满足条件时显示 `加载更多` 与 `已显示 {shown} / {total}`，最多加载到 100 条；加载更多请求进行中按钮禁用并显示 `加载中…`。加载中、空列表与错误（可 `重试`）分别有独立状态。

### 深度回忆

- 对整座银行的记忆做一次**深度回忆**（Hindsight `memories/reflect`）：在文本框中输入需要推理的问题，点 `开始深度回忆`。
- **不会自动运行**，而且比 recall 慢得多：运行中显示 `正在综合记忆…`、已等待秒数与 `取消` 按钮，文本框同时禁用；提示可能耗时数十秒，离开页面或点 `取消` 都会中止请求。`取消` 后显示 `已取消深度回忆，可以修改问题后重新尝试。`（不是回到初始空态），可修改问题后重新提交。
- 完成后回答区先显示 `问题 · {question}` 回显所执行的问题，再显示 `回答`（可 `复制回答`）与 `依据`（`based_on` 的格式化 JSON；没有附带来源时会明确说明）。若 Hindsight 表示记忆中没有足够依据（`abstained`），会显示说明横幅；`abstained` 且没有正文时只显示该横幅，不再显示空的 `回答 —`。
- 失败时显示错误卡，重试按钮为 `重新回忆`；点 `刷新` 只重读配置与银行列表，不会重跑深度回忆，也不清空输入与已有结果；切换银行或工作区会中止请求并清空输入与结果。

### 可访问性与窄屏

- 页签使用 `role="tablist"` / `role="tab"` / `role="tabpanel"`，带 `aria-selected`、`aria-controls`、`aria-labelledby` 与 roving tabindex：Tab 只停在当前页签，左右方向键切换相邻页签，`Home` / `End` 跳到首尾。切换页签（包括概览的 `搜索原始记忆` / `浏览 Pages` 按钮与空态里的跳转按钮）后，焦点交给激活的页签。
- `复制正文` / `复制回答` 的反馈文案（如 `已复制`）位于 `role="status"`、`aria-live="polite"` 区域，读屏会播报复制结果。
- 窄屏：≤ 900px 时 Pages 改为单列，点击列表项会把阅读器滚入视野；≤ 560px 时表格横向滚动，保留全部列；`prefers-reduced-motion` 下关闭动画与平滑滚动。

## 只读与隐私边界

- **只读**：插件没有写入、纠正、删除、重建 Pages、编辑银行配置的入口，也不管理或删除银行；Host 只发送下文清单中列出的查询请求（包括 recall 与 reflect）。
- **不接管上游**：自动召回、写回与注入仍由 `@vectorize-io/hindsight-coding-agents` 按它自己的配置负责；本插件不修改它，也不要求它必须已安装——只要 Hindsight 服务可达且配置能被解析，就能浏览。
- **Token 不出 Host**：Token 只从 Hindsight 配置与相关环境变量读取（分层顺序见「配置说明」），只用于 Host → Hindsight 的 `Authorization: Bearer …` 请求头。最终 `apiUrl` 里的 userinfo、query、fragment 会在 Host 端移除；`/context` 返回给浏览器的 `apiUrl` 还会再脱敏一次（移除 userinfo / query / fragment），浏览器拿到的上下文只包含 `tokenConfigured: true/false` 与不含 Token、不含 URL 凭据的摘要；Host 在写回错误消息前会把 Token 字面值与 `Bearer …` 替换为 `[redacted]`。
- **同源路由**：`/dsh-hindsight-workbench/*` 注册为 DSH Web 的精确同源路由，受 DSH 会话认证保护；页面的 `fetch` 都带 `credentials: 'same-origin'` 与 `cache: 'no-store'`，不直连 Hindsight。
- **不跟随重定向**：Host → Hindsight 的所有 HTTP 请求都设置 `redirect: 'error'`；收到重定向时按网络错误处理，避免 `Authorization` 与 `apiHeaders` 被转发到重定向目标。
- **无遥测、无第三方资源**：不加载外部脚本、字体、图片或统计；样式内联在 `client.js` 中。
- **无 HTML 注入**：没有 `dangerouslySetInnerHTML` 或 `innerHTML`；Page 的 Markdown 由 React 元素渲染。
- **浏览器本地偏好**：只用 `localStorage` 记住所选工作区、手动选择的银行与上次页签（键 `dsh.hindsightWorkbench.workspace.v1`、`dsh.hindsightWorkbench.bank.v1`、`dsh.hindsightWorkbench.tab.v1`）；不保存记忆内容、查询、回答或 Token。清除站点数据即回到默认（第一个工作区、跟随工作区、概览）。
- **Host 不落盘**：插件不写数据库、不缓存 Hindsight 响应；`复制正文` / `复制回答` 只在你点击时调用系统剪贴板。

## 架构与数据流

```text
┌──────────────────────────── DSH Web（浏览器）────────────────────────────┐
│ 侧边栏「Hindsight 记忆」→ client.js：概览 / Pages / 记忆 / 文档/深度回忆 │
│  · 只用 fetch(credentials: 'same-origin') 请求同源路由，不读取 Token     │
│  · localStorage 仅存：所选工作区、手动银行、上次页签                     │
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
 （或 HINDSIGHT_CONFIG，及环境变量后备）   /v1/default/banks/… 查询接口
```

一次首屏的请求顺序：

1. `GET /dsh-hindsight-workbench/context?workspace=<path>` → 配置 / 连接 / 银行解析摘要（不含 Token）；
2. `GET /dsh-hindsight-workbench/banks?workspace=<path>` → 银行列表与 `resolvedBankId`；
3. 当前页签：默认「概览」调用 `overview`（`stats` 与 `pages/tree` 并发）；Pages 调用 `pages/tree`（或搜索时调用 `pages/search`）；文档调用 `documents` 与 `operations`。

`记忆` 与 `深度回忆` 页签不会自动发请求：只有在提交问题时才 `POST …/memories/recall` 或 `POST …/memories/reflect`。切换页签、切换工作区 / 银行或点击 `刷新` 时，进行中的页面请求会随 `AbortController` 中止。`刷新` 总会重读 `context` 与 `banks`；当前在 概览 / Pages / 文档 时还会重取当前页签的数据（Pages 含当前打开的正文）；在 记忆 / 深度回忆 时不会重跑 recall / reflect，也不清空输入与已有结果。

## 数据来源与 bank 解析

- **服务端数据**：全部来自 Hindsight HTTP API v1（见「Host 路由与 Hindsight API 清单」）；插件不自带任何记忆数据，也不在本地建索引。
- **工作区**：页面从 DSH 的 `useWorkspaces` 读取工作区列表（`workspaceId`、`title`、`path`），把所选工作区的 `path` 作为 `workspace` 参数发给 Host。手动选择银行时，数据请求使用你选的 `bank`，`workspace` 仍会传给 Host 供配置覆盖与解析上下文。
- **自动解析顺序**（Hindsight 文档规则的可靠子集）：
  1. `mapPathToBank`：最长路径前缀命中时直接使用映射的银行；命中映射同时视为 opt-in，且不要求 Git 仓库。默认（`resolveWorktrees: true`）会先按主 checkout 根目录匹配，未命中再按 linked worktree 自身路径匹配（见下）。
  2. 未命中时按 `dynamicBankId` 决定用模板还是静态 `bankId`：
     - `dynamicBankId: true`：有工作区时用 `bankIdTemplate` 生成银行 id（即使同时写了 `bankId`）；没有工作区时退回静态 `bankId`（如有）。
     - `dynamicBankId: false`：只用静态 `bankId`。
     - 未设置：没有静态 `bankId` 且在工作区中时用 `bankIdTemplate`（默认 `coding-agent::{gitProject}`）；否则用静态 `bankId`。
  3. 既没有可用的工作区也没有静态 `bankId`（或 `dynamicBankId: false` 且没有 `bankId`）时未解析：`bankSource: 'none'`、`bankId: null`；页面会把银行下拉退回列表中的第一个银行（`跟随工作区 · {bank}` 显示该银行）。

  `bankSource` 的取值与界面标签对应为 `mapPathToBank`（mapPathToBank 命中）、`bankId`（静态 bankId）、`template`（模板解析）、`none`（未解析）。

### `bankIdTemplate` 占位符

| 占位符 | 取值 |
| --- | --- |
| `{gitProject}` | worktree 感知的 Git 项目名：`git rev-parse --git-common-dir` 的公共目录 basename；若 basename 为 `.git` 则取其父目录 basename；非 Git 仓库或 git 不可用时回退工作区目录 basename |
| `{project}` | 工作区目录 basename |
| `{harness}` | 固定为 `dsh` |
| `{gitOwner}`、`{gitRepoFullName}`、`{repoUrl}` | 从 `git config --get remote.origin.url` 解析（去掉凭据 / query / fragment）：`{gitOwner}` 是仓库路径第一段，`{gitRepoFullName}` 是 `owner/repo`（去掉末尾 `.git`），`{repoUrl}` 是清洗后的 URL（保留 `.git`）；没有 origin 时为 `unknown` |
| `{channel}`、`{user}` | 分别来自环境变量 `HINDSIGHT_CHANNEL_ID`、`HINDSIGHT_USER_ID`，缺省为 `unknown` |

未知占位符替换为 `unknown`；替换进银行 id 时值中的 `/` 会变成 `:`。无论 `resolveWorktrees` 如何设置，`{gitProject}` 都按 worktree 感知取主仓名。

### linked worktree 与 `resolveWorktrees`

- `resolveWorktrees` 是布尔配置（顶层或 `harnesses.dsh`，环境变量 `HINDSIGHT_RESOLVE_WORKTREES`），默认 `true`。
- 为 `true` 时，`mapPathToBank`、`paths.<路径前缀>` 与 `requireGitRepo` 的“已映射”判断会先按主 checkout 根目录匹配，未命中再尝试 linked worktree 自身路径；`optInPaths` 在主 checkout 根或 worktree 自身路径任一命中即视为已启用。为 `false` 时只按 worktree 自身的 workspace 路径匹配。
- Host 在需要生成模板占位符、判断 linked worktree 继承 / `resolveWorktrees`、或判断 `requireGitRepo` 时，才会按需对工作区执行只读 Git 命令（`git rev-parse --git-common-dir`、`git config --get remote.origin.url`，每条 4 秒超时）；不联网，也不修改仓库。

### 银行列表、重命名与手动切换

- 银行列表来自 Hindsight 的 `GET /v1/default/banks`。下拉默认项 `跟随工作区 · {bank}` 显示 Host 解析出的银行（没有解析结果时退回列表第一个）；其余选项可手动选择任意银行，选择会保存到浏览器 `localStorage`，刷新页面后仍保留。
- `banks.<resolvedBankId>` 段按“解析出、重命名之前”的银行 id 选择一次：支持 `bank`（把银行 id 直接替换为该字面目标，只跳一次，目标名自身的 `banks` 段不会再被读取）、`disabled`，以及连接字段 `serverMode`、`apiUrl`、`apiPort`、`apiToken`、`apiTokenEnv`、`apiHeaders`。连接字段在命中的 `paths` 之后、重命名之前应用，因此同银行的连接设置优先于 `paths`。
- 手动切换始终可用，作为自动解析规则未覆盖场景的兜底。
- 编写时的一个例子：工作区 `dsh-plugins` 对应的银行 `coding-agent::dsh-plugins` 约有 261 个节点、2 份会话文档、0 个 Pages（之后会随记忆写入增长）；`coding-agent::default-workspace` 才有 Pages。因此当前工作区看到「还没有 Pages」是正常的——可以切换到有 Pages 的银行，或到「记忆」页签直接搜索原始记忆。

## 配置说明

**不需要在本插件里另配 Token。** Host 每次请求都会重新读取 Hindsight 自己的配置；修改配置文件后回到工作台点 `刷新` 或切换工作区即可生效（切换页签不会重读配置），无需重装或重启 DSH。

### 配置文件位置

- 默认：`~/.hindsight/coding-agent.json`（Windows 下即 `C:\Users\<用户名>\.hindsight\coding-agent.json`）。
- 可用环境变量 `HINDSIGHT_CONFIG` 指定其他路径（支持 `~/` 开头）。
- 文件不存在时：`configExists: false`，继续使用默认值与环境变量，状态条提示“未找到配置文件”。
- 文件不是合法 JSON 时：返回 `config-invalid`，页面提示“Hindsight 配置文件无法解析。”，不会调用 Hindsight。
- `apiUrl` 非法（无法解析或不是 `http:` / `https:`）时：返回 `config-invalid`，不会回显原始 URL / 凭据，也不会调用 Hindsight。

### 分层与优先级

后列覆盖前列：**内置默认值 < 环境变量后备 < 配置文件顶层 < `harnesses.dsh`**。环境变量只在配置文件（及各层）没有显式设置对应字段时生效。在此之上，命中的 `paths.<路径前缀>` 与 `banks.<resolvedBankId>` 再按顺序覆盖**连接字段**（`serverMode`、`apiUrl`、`apiToken`、`apiPort`、`apiTokenEnv`、`apiHeaders`）：

- `paths.<路径前缀>`：按工作区路径前缀匹配（`resolveWorktrees: true` 时同样先主 checkout 根、后 worktree 自身路径），最长路径前缀胜出（`~` 会展开；Windows 下忽略大小写）；其中若写了银行解析字段会被忽略。
- `banks.<resolvedBankId>`：按解析出、重命名之前的银行 id 选中一次，在 `paths` 之后、重命名之前应用；支持上述连接字段及 `bank`、`disabled` 两个银行规则字段。
- `harnesses.dsh` 可放置同一套字段，作为 DSH 专属的覆盖层；顶层与 `harnesses.dsh` 中的 `apiHeaders`、`paths`、`banks`、`mapPathToBank` 会合并（后者覆盖同键；`paths` 同一路径前缀下按字段合并）。

Token 单独按层从低到高解析：环境层基础（`HINDSIGHT_API_TOKEN_ENV` 指向的变量，其次 `HINDSIGHT_API_TOKEN`）→ 顶层 → `harnesses.dsh` → 命中的 `paths` → 命中的 `banks`。每层先看 `apiToken`，再看该层的 `apiTokenEnv` 指向的环境变量；某层写了 `apiTokenEnv` 但变量缺失或为空时**保留之前已解析出的 Token**，不会清空。只要存在 Token 就随请求发送 `Authorization: Bearer …`（并覆盖 `apiHeaders` 里的同名头）；`cloud` 模式最终没有 Token 时 `disabledReason` 为 `missing-token`，`self-hosted` / `daemon` 允许无 Token。

### 常用字段

| 字段 | 说明 |
| --- | --- |
| `serverMode` | `cloud`（默认）/ `self-hosted` / `daemon` |
| `apiUrl` | Hindsight 服务地址。`cloud` 缺省 `https://api.hindsight.ai`；`self-hosted` 使用它（缺失时回退默认地址并给出 warning）；`daemon` 优先使用显式 `apiUrl`，否则用 `http://127.0.0.1:<apiPort>`。最终生效值只允许 `http:` / `https:`（非法协议或无法解析 → `config-invalid`，不回显 URL / 凭据）；最终 URL 会移除 userinfo、query、fragment（并给出不含原始 URL 的通用 warning）、去掉末尾斜杠，保留合法子路径 |
| `apiPort` | `daemon` 模式的本地端口，默认 `9077` |
| `apiToken` | API Token（明文只留在 Host 与配置文件里）。按层解析：同层 `apiToken` 优先于 `apiTokenEnv`；完整分层顺序见上 |
| `apiTokenEnv` | 保存 Token 的环境变量名。当层写了它但变量缺失或为空时，保留之前已解析出的 Token；最底层可用 `HINDSIGHT_API_TOKEN_ENV` 指定变量，再回退 `HINDSIGHT_API_TOKEN` |
| `apiHeaders` | 追加给 Hindsight 请求的额外请求头（只取字符串值）；合并顺序：顶层 → `harnesses.dsh` → 命中的 `paths` → 命中的 `banks`。Token 存在时 `Authorization` 由 Host 覆盖，不能被它改写 |
| `bankId` | 静态银行 id（`mapPathToBank` 未命中时使用） |
| `dynamicBankId` | 布尔开关：`true` 在有工作区时强制优先用 `bankIdTemplate`（即使同时写了 `bankId`）；`false` 只用静态 `bankId`；未设置时，没有 `bankId` 就用模板，否则用静态 `bankId`（`mapPathToBank` 命中始终优先） |
| `bankIdTemplate` | 银行 id 模板，默认 `coding-agent::{gitProject}` |
| `mapPathToBank` | 工作区路径前缀 → 银行 id 的映射，最长前缀命中；`resolveWorktrees: true` 时先按主 checkout 根、未命中再按 worktree 自身路径匹配 |
| `optInOnly`、`optInPaths` | 自动记忆的启用范围：只对列出 / 命中的工作区视为启用（`resolveWorktrees: true` 时同样匹配主 checkout 根与 worktree 自身路径；显式 `bankId` 不算 opt-in） |
| `requireGitRepo` | 要求是 Git 仓库才视为启用：只有 Git 明确回答“not a git repository”（或没有工作区）才禁用为 `not-git-repo`；git 未安装、超时、权限等探测失败不禁用 |
| `resolveWorktrees` | 布尔值，默认 `true`；环境变量 `HINDSIGHT_RESOLVE_WORKTREES`。为 `true` 时 linked worktree 的 `mapPathToBank`、`paths.<prefix>` 与 `requireGitRepo` 的“已映射”判断先按主 checkout 根匹配、未命中再尝试 worktree 自身路径，`optInPaths` 任一目录命中即启用；为 `false` 时只按 worktree 自身路径（`{gitProject}` 始终仍按 worktree 感知取主仓名） |
| `disabled` | 显式停用该工作区 / 该银行的自动记忆（不影响浏览与手动选择银行） |
| `paths` | 按工作区路径前缀覆盖连接字段（见上；最长前缀胜出，忽略银行解析字段） |
| `banks` | `<bankId>.bank` 重命名银行（字面目标、单跳）、`<bankId>.disabled` 停用银行；也支持 `serverMode`、`apiUrl`、`apiPort`、`apiToken`、`apiTokenEnv`、`apiHeaders` 连接覆盖（在 `paths` 之后、重命名之前应用） |
| `harnesses.dsh` | DSH 专属覆盖层 |

`apiHeadersCommand` 与部分高级字段**不生效**（不会执行 `apiHeadersCommand` 去获取请求头，也不执行取 header 的命令）。

### 停用原因（`disabledReason`）

| 值 | 含义 |
| --- | --- |
| `disabled` | 显式配置了 `disabled` |
| `opt-in-only` | 工作区不在 `optInPaths` 中且未被 `mapPathToBank` 命中（显式 `bankId` 不算 opt-in；路径匹配按 `resolveWorktrees` 规则） |
| `not-git-repo` | 配置了 `requireGitRepo`，且 Git 明确回答不是仓库（或没有工作区），且未被 `mapPathToBank` 映射；git 探测失败（未安装 / 超时 / 权限等）不会触发此禁用 |
| `missing-token` | `cloud` 模式缺少 Token |

`disabledReason` 的优先级为 `disabled` → `opt-in-only` → `not-git-repo` → `missing-token`；这些停用都不会阻止计算 `bankId`。除 `missing-token` 外，面板仍会列出银行并允许手动选择任意银行浏览。

### 环境变量后备

文件或层中未显式设置对应字段时读取：`HINDSIGHT_API_URL`、`HINDSIGHT_SERVER_MODE`、`HINDSIGHT_API_PORT`、`HINDSIGHT_BANK_ID`、`HINDSIGHT_DYNAMIC_BANK_ID`、`HINDSIGHT_BANK_ID_TEMPLATE`、`HINDSIGHT_OPT_IN_ONLY`、`HINDSIGHT_OPT_IN_PATHS`（逗号分隔）、`HINDSIGHT_REQUIRE_GIT_REPO`、`HINDSIGHT_DISABLED`、`HINDSIGHT_RESOLVE_WORKTREES`。Token 的环境层后备为 `HINDSIGHT_API_TOKEN_ENV` 指向的变量，其次 `HINDSIGHT_API_TOKEN`（逐层解析与回退规则见上）。模板占位符另外读取 `HINDSIGHT_CHANNEL_ID` 与 `HINDSIGHT_USER_ID`。

### 示例配置（自托管）

把地址与 Token 换成你自己的值（下面的地址与 Token 都是占位示例）：

```json
{
  "serverMode": "self-hosted",
  "apiUrl": "https://hindsight.example.com",
  "apiTokenEnv": "HINDSIGHT_API_TOKEN",
  "bankIdTemplate": "coding-agent::{gitProject}"
}
```

也可以只通过环境变量提供连接信息：

```powershell
$env:HINDSIGHT_API_URL = "https://hindsight.example.com"
$env:HINDSIGHT_API_TOKEN = "<你的 Hindsight API Token>"
```

### 超时与可选的插件行配置

Host 对普通查询（`banks` / `overview` / `pages` / `documents` / `operations`）默认超时 20 秒，`recall` 45 秒，`reflect` 70 秒；超时统一映射为 HTTP `504` 与 `timeout` 错误码。需要调整时，可在插件行 `hindsight-workbench` 的 `config` 中按需写入 `banksTimeoutMs`、`overviewTimeoutMs`、`pagesTimeoutMs`、`recallTimeoutMs`、`reflectTimeoutMs`、`documentsTimeoutMs`、`operationsTimeoutMs`（毫秒，正整数）。

## Host 路由与 Hindsight API 清单

### Host 同源路由（前缀 `/dsh-hindsight-workbench`）

由 `index.js` 通过 `ctx.webServer.register({ kind: 'exact', path, handler })` 注册，受 DSH 会话认证保护。成功响应统一为 `{ "ok": true, … }`，失败为 `{ "ok": false, "error": { "code", "message" } }`；所有响应带 `Cache-Control: no-store` 与 `X-Content-Type-Options: nosniff`。

| 方法 | 路径 | 参数 | 用途与主要返回字段 |
| --- | --- | --- | --- |
| GET | `/context` | `workspace?` | 配置 / 连接 / 银行解析摘要：`context.{ configPath, configExists, workspace, serverMode, apiUrl, tokenConfigured, bankId, bankSource, disabled, disabledReason, warnings }`（不含 Token；`apiUrl` 已由 Host 再次脱敏，移除 userinfo / query / fragment） |
| GET | `/banks` | `workspace?` | `banks[]`（`bankId`、`name`、`factCount`、`lastDocumentAt`、`lastWriteAt`）、`resolvedBankId`、`resolvedDisabled`、`resolvedDisabledReason`、`configExists` |
| GET | `/overview` | `bank`、`workspace?` | `stats`（`totalNodes`、`totalDocuments`、`totalObservations`、`nodesByFactType`、`pendingOperations`、`failedOperations`、`operationsByStatus`、`lastConsolidatedAt`、`lastMemoryWriteAt`、`pendingConsolidation`、`failedConsolidation`、`pausedMentalModels` 等）、`pagesCount`、`pagesAvailable`、`fetchedAt`；`stats` 与 `pages/tree` 并发，Pages 树失败时 `pagesCount` 为 `null` |
| GET | `/pages/tree` | `bank`、`workspace?` | `roots[]`，每个节点含 `id`、`kind`、`name`、`description`、`tags`、`childCount`、`children`（深度 ≤ 8、总计 ≤ 1000 个节点） |
| GET | `/pages/search` | `bank`、`workspace?`、`q`、`limit?` | `total`、`results[]`（`id`、`name`、`mentalModelId`、`sourceQuery`、`snippet`、`scores`、`updatedAt`）；`q` 最长 200 字符，`limit` 1–50，默认 20 |
| GET | `/pages/page` | `bank`、`workspace?`、`id` | `page`（`id`、`name`、`type`、`description`、`tags`、`timestamp`、`markdown`）；`markdown` 最多 600000 字符 |
| POST | `/memories/recall` | JSON 体 `{ bank, query, workspace?, maxTokens? }` | `results[]`（`id`、`type`、`text`、`tags`、`scores`、`context`、`documentId`、`mentionedAt`）；`query` 最长 2000 字符，`maxTokens` 取 100–4000，默认 1000，最多返回 80 条 |
| POST | `/memories/reflect` | JSON 体 `{ bank, query, workspace? }` | `answer: { text, abstained, basedOn }`；`query` 最长 2000 字符 |
| GET | `/documents` | `bank`、`workspace?`、`limit?`、`offset?`、`q?` | `total`、`limit`、`offset`、`items[]`（`id`、`tags`、`createdAt`、`updatedAt`、`factCount`）；`limit` 1–100，默认 30，`offset` 0–100000，`q` 最长 200 字符 |
| GET | `/operations` | `bank`、`workspace?`、`limit?`、`offset?` | `total`、`limit`、`offset`、`operations[]`（`id`、`status`、`type`、`createdAt`、`updatedAt`、`errorMessage`、`progress`）；`limit` 1–100，默认 20 |

`bank` 必填且最长 200 字符，`bank` 与 `page id` 不允许是 `.` / `..` 或包含控制字符；`workspace` 最长 4096 字符且不允许 NUL / 控制字符（超限或非法返回 `400 bad-request`，不做截断）。POST 体上限 64 KiB：声明的 `Content-Length` 或实际读取超过上限都会提前返回 `413 payload-too-large`。错误映射：

| HTTP | `error.code` | 触发条件 |
| --- | --- | --- |
| 400 | `bad-request` / `invalid-json` | 缺少或非法参数（含非法 workspace、`.` / `..` / 控制字符的 bank 或 page id）/ 请求体不是合法 JSON 对象 |
| 404 | `not-found` | 未知路由，或 Hindsight 返回 404 |
| 405 | `method-not-allowed` | 方法不匹配（响应带 `Allow`） |
| 413 | `payload-too-large` | POST 体超过 64 KiB（声明的 `Content-Length` 或实际读取超限，提前返回） |
| 500 | `config-invalid` / `error` | 配置无法解析（JSON 无效、`apiUrl` 无法解析或不是 `http(s)` 等）/ 其他宿主端错误 |
| 502 | `network` / `invalid-response` / `auth` / `upstream-error` | 无法连接 Hindsight / 上游返回无法识别的数据 / 上游 401 或 403 / 其他上游错误 |
| 503 | `missing-token` | 需要 Token 但未配置 |
| 504 | `timeout` | 上游超时 |

浏览器关闭连接（例如点了 `取消` 或离开页面）时，Host 会中止对 Hindsight 的进行中请求；错误消息中的 Token 字面量与 `Bearer …` 会在返回前被替换为 `[redacted]`。

### 调用的 Hindsight HTTP API v1

基址为解析后的 `apiUrl`：只允许 `http:` / `https:`，userinfo、query、fragment 已被移除，去掉末尾斜杠后直接拼接路径，因此可以带合法子路径（如 `https://hindsight.example.com/prefix`）；`daemon` 模式未显式设置 `apiUrl` 时为 `http://127.0.0.1:<apiPort>`。银行 id 与 page id 都做 URL 编码；Token 存在时随请求发送 `Authorization: Bearer <token>`，且不会被 `apiHeaders` 覆盖。所有请求都带 `redirect: 'error'`，不跟随重定向；收到重定向按网络错误处理（Host 返回 `502 network`）。

| 方法 | Hindsight 路径 | 说明 |
| --- | --- | --- |
| GET | `/v1/default/banks` | 银行列表 |
| GET | `/v1/default/banks/{bank}/stats` | 统计（节点、文档、操作、整合等） |
| GET | `/v1/default/banks/{bank}/pages/tree` | Pages 树 |
| GET | `/v1/default/banks/{bank}/pages/search?q=&limit=` | Pages 搜索 |
| GET | `/v1/default/banks/{bank}/pages/{pageId}` | Page 正文（`markdown` / `body`） |
| POST | `/v1/default/banks/{bank}/memories/recall` | 请求体 `{ "query": …, "max_tokens": … }` |
| POST | `/v1/default/banks/{bank}/reflect` | 请求体 `{ "query": … }` |
| GET | `/v1/default/banks/{bank}/documents?limit=&offset=&q=` | 文档元数据列表 |
| GET | `/v1/default/banks/{bank}/operations?limit=&offset=` | 操作列表 |

## 已知限制

- **只读**：不提供写入、纠正、删除、重建 Pages、编辑银行配置，也不提供银行的新建、管理与删除。
- **没有历史活动日志时间线**：「文档」页签里的「最近操作」只是 Hindsight `operations` 接口的分页列表，不是按时间回放的活动日志。
- **速度取决于上游**：Pages 树 / 搜索、recall、reflect 的耗时都取决于 Hindsight 服务，服务偶尔会慢或超时。recall 与 reflect 只在显式触发时运行，慢时可在界面点 `取消`；Host 默认超时为普通查询 20 秒、recall 45 秒、reflect 70 秒。
- **字段以服务端为准**：不同 Hindsight 版本返回的字段可能不同；Host 对统计、Page、文档与操作的字段做了容错裁剪（缺失的数值按 0、时间按 `null` 处理），服务端没有提供的字段在界面上不显示或以 `—` 表示。
- **bank 解析是文档规则的可靠子集**：`apiHeadersCommand` 与部分高级字段不生效；自动解析不出的情况可以用手动选择银行兜底，手动切换任意银行始终可用。linked worktree 需要按主仓路径匹配时请保留默认的 `resolveWorktrees: true`，或直接手动选择银行。
- **验证范围有限**：只验证过 DSH Web `0.4.0-rc.2` + Hindsight `v1.4.1` 自托管。云端、daemon 与其他 Hindsight 版本按同一 API 契约工作，但未逐一验证；DSH 跨大版本可能不兼容。
- **界面语言**：工作台界面文案为中文与 English；其余界面语言回退英文（插件管理页的标题与说明提供 8 种语言）。
- **Markdown 是轻量渲染**：不是完整的 Markdown 解析器；frontmatter 会被剥离，只有 `[[page:<id>]]` 引用可点击跳转，外链仅支持 `http(s)`。
- **文档不显示原文**：文档列表只显示 ID、标签、时间与事实数，不能打开文档正文预览。
- **Pages 数量依赖 Pages 树**：Pages 树请求失败不会让概览整体失败，但 Pages 数字会显示 `—` / `暂不可用`。
- **没有自动轮询**：`概览`、`Pages`、`文档` 在切到对应页签、切换工作区 / 银行或点击 `刷新` 时读取（`刷新` 总会重读配置与银行列表，并重取前三个页签的当前数据，包括 Pages 当前正文）；`记忆` 与 `深度回忆` 只在提交时请求，`刷新` 不会重跑它们，也不清空输入与结果。需要最新数据时请点 `刷新`。
- **不跟随重定向**：Hindsight 若返回 3xx 重定向，插件按网络错误处理（`502 network`），不会把 `Authorization` 或 `apiHeaders` 带到重定向目标。
- **需要 DSH 会话认证**：路由沿用 DSH Web 的会话认证，不提供额外鉴权或跨源访问；任何能使用该 DSH Web 会话的人都能通过工作台读取这些记忆。API Token 本身始终留在 Host，不会出现在浏览器里。

## 安装与卸载

### 前置要求

- DSH Web（桌面版或 `dsh web`）`0.4.0-rc.2`，支持 `0.4.x`；`engines.dsh` 为 `^0.4.0-rc.2`。
- 一个可达的 Hindsight 服务（自托管、云端或 daemon）以及 Hindsight 的配置文件或环境变量（见「配置说明」）。本插件不安装、不启动也不管理 Hindsight 服务；建议先确认原有 Hindsight 客户端可以正常访问。
- 可选：已安装并启用 `@vectorize-io/hindsight-coding-agents`，这样才有持续的自动记忆可看。即使没有安装它，只要有服务与配置也可以浏览。

### 安装

本插件位于仓库的 `dsh-hindsight-workbench/` 子目录，是可独立安装的 DSH bundle。

1. 由有权限的 Agent 调用 `plugin_manager`：

   ```text
   plugin_manager(
     action: "install_bundle",
     target: "<本仓库绝对路径>/dsh-hindsight-workbench"
   )
   ```

   例如 `C:\Users\<用户名>\Documents\deepseek-harness\dsh-plugins\dsh-hindsight-workbench`（把 `<用户名>` 换成实际用户名）。

2. 或在 DSH 的 **插件** 页面 → **添加插件** → 选择 `dsh-hindsight-workbench` 文件夹。本地目录以 link 方式安装，**安装后不要移动或删除该文件夹**，否则插件失效。
3. 安装后刷新 DSH 页面，侧边栏会出现 **「Hindsight 记忆」**；如未出现，请在 **插件** 页面确认插件行 `hindsight-workbench` / `@local/dsh-hindsight-workbench` 已启用并再次刷新。本插件没有构建步骤，不需要在插件目录里执行 `npm install`。

### 卸载或停用

- 在 **插件** 页面停用或移除 `@local/dsh-hindsight-workbench`；或：

  ```text
  plugin_manager(action: "remove_bundle", target: "@local/dsh-hindsight-workbench")
  ```

- 停用或移除后，侧边栏入口与工作台消失，不影响 Hindsight 里的数据、配置文件，也不影响上游 `@vectorize-io/hindsight-coding-agents` 的自动记忆。link 安装卸载后不会删除本仓库目录。

## 开发与测试

### 文件

| 文件 | 作用 |
| --- | --- |
| `package.json` | bundle / client 清单、导出、`files`、`engines.dsh` |
| `cordis.patch.yml` | 向 profile 插入 `hindsight-workbench` 行 |
| `index.js` | Host 插件：在 DSH Web 注册 10 条精确路由，校验参数、裁剪 / 映射响应字段、统一错误码与超时 |
| `hindsight.js` | 读取 Hindsight 配置、解析工作区与银行、调用 Hindsight HTTP API v1 的客户端 |
| `client.js` | 预构建的 Client 模块：侧边栏入口与五个页签的 React 界面、中英文文案、轻量 Markdown 渲染 |
| `locale/*.json` | 插件管理页标题与说明（8 种语言） |
| `icon.svg` | 原创图标：星点知识卡片 |
| `README.md` | 本文档 |
| `LICENSE` | MIT 许可证副本（与仓库根 `LICENSE` 一致） |
| `tests/` | Node 内置测试（`node --test`，不进入插件运行时） |

### 运行测试

没有第三方运行时依赖；测试使用 Node 内置 test runner，需要 Node ≥ 20（本机可用 `C:\Users\huang\Documents\deepseek-harness\rea-portable\node\node-v24.24.0-win-x64\node.exe`）。`client.test.mjs` 需要 `tests/package.json` 里的测试专用依赖（`jsdom`、`react`、`react-dom`），它们只安装在 `tests/` 下、不会进入插件运行时：

```powershell
cd dsh-hindsight-workbench\tests
npm install
npm test
```

也可以从插件目录用 Node 直接运行（同样需要先安装 `tests/` 的依赖才能跑 `client.test.mjs`）：

```powershell
cd dsh-hindsight-workbench
node --test tests/hindsight.test.mjs tests/host.test.mjs tests/client.test.mjs
```

使用本机固定 Node 的写法（在 `tests/` 目录里 `npm test` 会用 PATH 上的 `node`；下面的方式不依赖 PATH）：

```powershell
cd dsh-hindsight-workbench
& "C:\Users\huang\Documents\deepseek-harness\rea-portable\node\node-v24.24.0-win-x64\node.exe" --test tests/hindsight.test.mjs tests/host.test.mjs tests/client.test.mjs
```

- `tests/hindsight.test.mjs`（30 项）：配置路径与分层（默认值 < 环境变量 < 顶层 < `harnesses.dsh`）、环境变量后备、Token 分层回退（`apiTokenEnv` 指向的变量缺失或为空时保留上一层 Token）、`serverMode` / `apiUrl` 脱敏与校验、`resolveWorktrees` 与 linked worktree 继承、`requireGitRepo` 三态、bank 解析（`mapPathToBank` 最长前缀、`dynamicBankId`、`banks` 重命名 / 停用 / 连接覆盖、`bankIdTemplate` 占位符、Git 探测与回退）、`paths` 覆盖、停用原因，以及 Hindsight HTTP 客户端的方法 / URL / 请求体 / 请求头、`redirect: 'error'`、超时、取消与错误脱敏。
- `tests/host.test.mjs`（19 项）：Host 同源路由、响应字段裁剪（文档只出元数据）、recall 仅 POST 且校验请求体、Pages 树失败时概览仍成功、缺少 Token、上游 auth / timeout 错误映射、未知路由 / 错误方法 / 非法 JSON、`/context` 对 `apiUrl` 再次脱敏、错误消息不泄露 Token，以及 400（非法 workspace、`.` / `..` / 控制字符标识与路径段）、413（声明或实际超限的请求体）等校验。
- `tests/client.test.mjs`（7 项）：用 jsdom + React 渲染真实 `client.js`，验证模块元数据 / 槽位注册 / 中英文文案、概览加载、Pages 树与 Markdown 安全渲染及 `[[page:<id>]]` 跳转、Pages 搜索与阅读器同步、recall 显式触发 / 取消 / 错误态、文档与深度回忆的按需加载、刷新行为、手动切换银行与 `localStorage`、缺少 Token 时原地刷新恢复、切换银行请求失败时不保留旧统计。
- 测试使用注入的假 `fetch`、假 Git、假配置与临时目录，不访问真实 Hindsight 服务，也不会读取或写入真实的 Hindsight 配置与 Token。在本机 Node `v24.24.0` 上，以上三项共 56 项测试全部通过；`tests/package.json` 的 `npm test` 脚本依次覆盖这三个测试文件。

## 许可

MIT © 2026 Lachesism233。见 [LICENSE](./LICENSE)（与仓库根 `LICENSE` 相同）。可自由使用、修改、再分发，保留版权与许可声明即可。
