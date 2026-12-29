window.__ModuleLoader__.load({
  id: '@local/dsh-hindsight-workbench',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useState, useEffect, useRef, useMemo } = React

    const NS = 'hindsightWorkbench'
    const PANEL_ID = 'hindsight-workbench'
    const API = '/dsh-hindsight-workbench'
    const TABS = ['overview', 'pages', 'memories', 'documents', 'reflect']
    const STORAGE = {
      workspace: 'dsh.hindsightWorkbench.workspace.v1',
      bank: 'dsh.hindsightWorkbench.bank.v1',
      tab: 'dsh.hindsightWorkbench.tab.v1',
    }
    const EMPTY = []

    const zh = {
      panel: 'Hindsight 记忆',
      eyebrow: 'HINDSIGHT · 长期记忆',
      title: 'Hindsight 记忆',
      subtitle: '查看这个工作区记住了什么，以及这些记忆从哪里来。',
      readonly: '只读',
      refresh: '刷新',
      refreshing: '刷新中…',
      updatedAt: '更新于 {time}',
      workspace: '工作区',
      bank: '银行',
      autoBank: '跟随工作区 · {bank}',
      autoBankEmpty: '跟随工作区',
      noWorkspace: '没有可用工作区',
      config: '配置',
      server: '服务',
      tokenOn: 'Token 已配置',
      tokenOff: 'Token 未配置',
      configMissing: '未找到配置文件',
      loadingTitle: '正在读取 Hindsight 记忆…',
      loadingHint: '首屏只请求轻量统计与 Pages 树；搜索和深度回忆不会自动运行。',
      errorTitle: '暂时读不到 Hindsight',
      errorBody: '请确认 Hindsight 服务可达、配置有效。错误：{message}',
      retry: '重试',
      'tab.overview': '概览',
      'tab.pages': 'Pages',
      'tab.memories': '记忆',
      'tab.documents': '文档',
      'tab.reflect': '深度回忆',
      'banner.disabled.disabled': 'Hindsight 在此工作区已停用；仍可在上方手动选择银行浏览。',
      'banner.disabled.opt-in-only': '此工作区不在 optInPaths 中；自动记忆未启用，仍可手动选择银行浏览。',
      'banner.disabled.not-git-repo': '此工作区不是 Git 仓库（requireGitRepo）；自动记忆未启用，仍可手动选择银行浏览。',
      'banner.disabled.missing-token': '尚未配置 Hindsight API Token，暂时无法读取银行与记忆。请检查 ~/.hindsight/coding-agent.json 或环境变量。',
      'banner.disabled.generic': 'Hindsight 在此工作区未启用自动记忆。',
      'banner.configMissing': '未找到 Hindsight 配置文件，当前使用环境变量中的连接设置。',
      'banner.warnings': '配置提示：{message}',
      noBankTitle: '还没有可浏览的银行',
      noBankBody: '请检查 Hindsight 配置、Token 与服务状态后点击刷新重试。',
      'overview.nodes': '记忆节点',
      'overview.nodesNote': '其中观察 {n} 条',
      'overview.documents': '文档',
      'overview.documentsNote': '会话与导入资料',
      'overview.pages': 'Pages',
      'overview.pagesNote': '从记忆中整理出的页面',
      'overview.pendingOps': '待处理操作',
      'overview.failedOpsNote': '失败 {n} 条',
      'overview.notAvailable': '暂不可用',
      'overview.factTypes': '节点构成',
      'overview.factTypesEmpty': '这个银行还没有节点统计。',
      'overview.quickTitle': '从哪里开始',
      'overview.quickBody': '这个面板只读展示已有 Hindsight 记忆；自动召回、注入与写回仍由已安装的 hindsight-coding-agents 负责。想看整理过的页面去 Pages，想直接找原始记忆去「记忆」。',
      'overview.openMemories': '搜索原始记忆',
      'overview.openPages': '浏览 Pages',
      'overview.statusTitle': '银行状态',
      'overview.bankField': '银行 ID',
      'overview.server': '服务地址',
      'overview.lastWrite': '最后写入',
      'overview.lastConsolidated': '最后整合',
      'overview.pendingConsolidation': '待整合',
      'overview.failedConsolidation': '整合失败',
      'overview.bankSource': '解析方式',
      'bankSource.mapPathToBank': 'mapPathToBank 命中',
      'bankSource.bankId': '静态 bankId',
      'bankSource.template': '模板解析',
      'bankSource.none': '未解析',
      'bankSource.manual': '手动选择',
      'factType.observation': '观察',
      'factType.experience': '经历',
      'factType.world': '世界知识',
      'factType.opinion': '观点',
      'factType.unknown': '其他',
      'pages.title': 'Pages',
      'pages.subtitle': '从记忆中整理出的页面：搜索、打开，沿着引用继续读。',
      'pages.searchPlaceholder': '搜索 Pages…',
      'pages.search': '搜索',
      'pages.clear': '清空搜索',
      'pages.openPageAria': '打开 Page {id}',
      'pages.all': '全部 Pages',
      'pages.emptyTitle': '还没有 Pages',
      'pages.emptyBody': '这个银行还没有生成 Pages。可以去「记忆」页签直接搜索原始记忆，或让 Agent 使用 hindsight_reflect 等上游能力。',
      'pages.noResultsTitle': '没有匹配的 Pages',
      'pages.noResultsBody': '换一个关键词试试。',
      'pages.selectTitle': '选择左侧的 Page 阅读',
      'pages.selectBody': '页面正文里的 [[page:<id>]] 引用可以点击跳转。',
      'pages.loading': '正在读取 Page…',
      'pages.searching': '正在搜索 Pages…',
      'pages.searchTotal': '共 {n} 条结果',
      'pages.openMemory': '去搜索原始记忆',
      'pages.copy': '复制正文',
      'pages.copied': '已复制',
      'pages.readerError': '这个 Page 暂时读不到。',
      'memories.title': '记忆',
      'memories.subtitle': '直接搜索银行的原始记忆。它不是 Pages，可能更零碎，但通常更新。',
      'memories.placeholder': '输入问题或关键词，例如：DSH 插件的配置方式',
      'memories.search': '搜索记忆',
      'memories.searching': '正在检索记忆…',
      'memories.cancel': '取消',
      'memories.emptyTitle': '输入一个问题开始检索',
      'memories.emptyBody': 'Hindsight 会按语义和全文相关度返回事实与观察，可能需要几秒钟。',
      'memories.slow': '检索可能较慢，可以随时取消。',
      'memories.results': '{n} 条记忆',
      'memories.queryLabel': '检索词：{query}',
      'memories.cancelled': '已取消检索，可以修改关键词后重新搜索。',
      'memories.noResultsTitle': '没有找到相关记忆',
      'memories.noResultsBody': '换一种问法，或确认当前银行是否正确。',
      'memories.retry': '重新检索',
      'memories.score': '相关度 {score}',
      'memories.try': '试试：',
      'memories.suggestion1': '这个仓库的主要组件',
      'memories.suggestion2': 'DSH 插件的配置方式',
      'documents.title': '文档',
      'documents.subtitle': '会话、提交记录与导入资料写入 Hindsight 的文档；只显示元数据，不显示原文。',
      'documents.docs': '文档',
      'documents.ops': '最近操作',
      'documents.emptyDocs': '这个银行还没有文档。',
      'documents.emptyOps': '没有操作记录。',
      'documents.id': '文档 ID',
      'documents.tags': '标签',
      'documents.created': '创建',
      'documents.updated': '更新',
      'documents.facts': '事实',
      'documents.status': '状态',
      'documents.type': '类型',
      'documents.operation': '操作',
      'documents.docsCount': '{n} 份文档',
      'documents.opsCount': '最近 {n} 条操作',
      'documents.loadingMore': '加载中…',
      'documents.error': '错误',
      'documents.loadMore': '加载更多',
      'documents.showing': '已显示 {shown} / {total}',
      'documents.noMore': '没有更多了',
      'reflect.title': '深度回忆',
      'reflect.subtitle': '让 Hindsight 对整座记忆做一次综合推理。它会消耗更多时间，只在需要 WHY 的时候用。',
      'reflect.placeholder': '例如：为什么这个插件要只读？过去做过什么决定？',
      'reflect.run': '开始深度回忆',
      'reflect.running': '正在综合记忆…',
      'reflect.cancel': '取消',
      'reflect.emptyTitle': '提一个需要推理的问题',
      'reflect.emptyBody': '回答会综合整个银行的记忆；比 Pages 搜索慢很多，但更适合解释原因和精确取值。',
      'reflect.slow': '可能耗时数十秒；离开页面或点取消会中止请求。',
      'reflect.elapsed': '已等待 {n} 秒',
      'reflect.questionLabel': '问题',
      'reflect.cancelled': '已取消深度回忆，可以修改问题后重新尝试。',
      'reflect.answer': '回答',
      'reflect.sources': '依据',
      'reflect.noSources': '这次回答没有附带来源。',
      'reflect.abstained': 'Hindsight 表示记忆中没有足够依据，未作回答。',
      'reflect.retry': '重新回忆',
      'reflect.copy': '复制回答',
      'copy': '复制',
      'copied': '已复制',
      'error.config-missing': '没有找到 Hindsight 配置。请先安装/配置 hindsight-coding-agents，或设置 HINDSIGHT_CONFIG。',
      'error.missing-token': '缺少 Hindsight API Token。请检查 ~/.hindsight/coding-agent.json 或环境变量。',
      'error.config-invalid': 'Hindsight 配置文件无法解析。',
      'error.timeout': 'Hindsight 超时了。',
      'error.network': '无法连接 Hindsight 服务。',
      'error.auth': 'Hindsight 拒绝了凭据，请检查 API Token。',
      'error.not-found': '请求的 Hindsight 资源不存在。',
      'error.upstream-error': 'Hindsight 返回了错误。',
      'error.invalid-response': 'Hindsight 返回了无法识别的数据。',
      'error.bad-request': '请求参数不完整。',
      'error.unknown': '未知错误',
      footerNote: '只读面板：不会写入、修改或删除 Hindsight 记忆；所有请求经 DSH Host 代理，Token 不会进入浏览器。',
    }

    const en = {
      panel: 'Hindsight memory',
      eyebrow: 'HINDSIGHT · LONG-TERM MEMORY',
      title: 'Hindsight memory',
      subtitle: 'See what this workspace remembers, and where each memory came from.',
      readonly: 'Read-only',
      refresh: 'Refresh',
      refreshing: 'Refreshing…',
      updatedAt: 'Updated {time}',
      workspace: 'Workspace',
      bank: 'Bank',
      autoBank: 'Follow workspace · {bank}',
      autoBankEmpty: 'Follow workspace',
      noWorkspace: 'No workspace available',
      config: 'Config',
      server: 'Server',
      tokenOn: 'Token configured',
      tokenOff: 'Token missing',
      configMissing: 'Config file not found',
      loadingTitle: 'Reading Hindsight memory…',
      loadingHint: 'The first view only requests light stats and the Pages tree; search and reflect never run automatically.',
      errorTitle: 'Hindsight is unavailable right now',
      errorBody: 'Check that the Hindsight server is reachable and configured. Error: {message}',
      retry: 'Retry',
      'tab.overview': 'Overview',
      'tab.pages': 'Pages',
      'tab.memories': 'Memories',
      'tab.documents': 'Documents',
      'tab.reflect': 'Reflect',
      'banner.disabled.disabled': 'Hindsight is disabled for this workspace; you can still pick a bank manually above.',
      'banner.disabled.opt-in-only': 'This workspace is not in optInPaths; automatic memory is off, but you can still browse any bank above.',
      'banner.disabled.not-git-repo': 'This workspace is not a git repository (requireGitRepo); automatic memory is off, but you can still browse any bank above.',
      'banner.disabled.missing-token': 'No Hindsight API token is configured, so banks and memories cannot be read yet. Check ~/.hindsight/coding-agent.json or environment variables.',
      'banner.disabled.generic': 'Automatic Hindsight memory is off for this workspace.',
      'banner.configMissing': 'No Hindsight config file was found; connection settings come from environment variables.',
      'banner.warnings': 'Config note: {message}',
      noBankTitle: 'No bank to browse yet',
      noBankBody: 'Check the Hindsight configuration, token and server state, or refresh to try again.',
      'overview.nodes': 'Memory nodes',
      'overview.nodesNote': '{n} observations',
      'overview.documents': 'Documents',
      'overview.documentsNote': 'Conversations and imports',
      'overview.pages': 'Pages',
      'overview.pagesNote': 'Curated pages generated from memory',
      'overview.pendingOps': 'Pending operations',
      'overview.failedOpsNote': '{n} failed',
      'overview.notAvailable': 'Unavailable',
      'overview.factTypes': 'Node composition',
      'overview.factTypesEmpty': 'No node statistics for this bank yet.',
      'overview.quickTitle': 'Where to start',
      'overview.quickBody': 'This panel is a read-only view over existing Hindsight memory. Automatic recall, injection and write-back stay with the installed hindsight-coding-agents integration. Open Pages for curated pages, or Memories to search raw memory.',
      'overview.openMemories': 'Search raw memories',
      'overview.openPages': 'Browse Pages',
      'overview.statusTitle': 'Bank status',
      'overview.bankField': 'Bank ID',
      'overview.server': 'Server',
      'overview.lastWrite': 'Last write',
      'overview.lastConsolidated': 'Last consolidation',
      'overview.pendingConsolidation': 'Pending consolidation',
      'overview.failedConsolidation': 'Failed consolidation',
      'overview.bankSource': 'Resolved by',
      'bankSource.mapPathToBank': 'mapPathToBank match',
      'bankSource.bankId': 'Static bankId',
      'bankSource.template': 'Template',
      'bankSource.none': 'Not resolved',
      'bankSource.manual': 'Manual',
      'factType.observation': 'Observation',
      'factType.experience': 'Experience',
      'factType.world': 'World knowledge',
      'factType.opinion': 'Opinion',
      'factType.unknown': 'Other',
      'pages.title': 'Pages',
      'pages.subtitle': 'Pages curated from memory: search, open, and follow page references.',
      'pages.searchPlaceholder': 'Search Pages…',
      'pages.search': 'Search',
      'pages.clear': 'Clear search',
      'pages.openPageAria': 'Open page {id}',
      'pages.all': 'All Pages',
      'pages.emptyTitle': 'No Pages yet',
      'pages.emptyBody': 'This bank has not generated Pages. Search raw memory on the Memories tab, or let the agent use hindsight_reflect and other upstream capabilities.',
      'pages.noResultsTitle': 'No matching Pages',
      'pages.noResultsBody': 'Try another keyword.',
      'pages.selectTitle': 'Choose a page on the left to read',
      'pages.selectBody': 'References written as [[page:<id>]] in a page body can be opened directly.',
      'pages.loading': 'Reading page…',
      'pages.searching': 'Searching Pages…',
      'pages.searchTotal': '{n} results',
      'pages.openMemory': 'Search raw memories',
      'pages.copy': 'Copy page',
      'pages.copied': 'Copied',
      'pages.readerError': 'This page could not be read.',
      'memories.title': 'Memories',
      'memories.subtitle': 'Search the bank’s raw memory directly. It is not Pages: more granular, usually fresher.',
      'memories.placeholder': 'Ask a question or enter keywords, e.g. DSH plugin configuration',
      'memories.search': 'Search memories',
      'memories.searching': 'Searching memories…',
      'memories.cancel': 'Cancel',
      'memories.emptyTitle': 'Ask a question to start searching',
      'memories.emptyBody': 'Hindsight returns facts and observations ranked by semantic and full-text relevance. It may take a few seconds.',
      'memories.slow': 'Search can be slow; cancel at any time.',
      'memories.results': '{n} memories',
      'memories.queryLabel': 'Query: {query}',
      'memories.cancelled': 'Search cancelled. Edit the query and search again.',
      'memories.noResultsTitle': 'No related memory found',
      'memories.noResultsBody': 'Try another phrasing or check the current bank.',
      'memories.retry': 'Search again',
      'memories.score': 'Relevance {score}',
      'memories.try': 'Try:',
      'memories.suggestion1': 'Main components of this repository',
      'memories.suggestion2': 'How DSH plugins are configured',
      'documents.title': 'Documents',
      'documents.subtitle': 'Documents written into Hindsight from conversations, commits and imports; metadata only, never the original text.',
      'documents.docs': 'Documents',
      'documents.ops': 'Recent operations',
      'documents.emptyDocs': 'This bank has no documents yet.',
      'documents.emptyOps': 'No operation records.',
      'documents.id': 'Document ID',
      'documents.tags': 'Tags',
      'documents.created': 'Created',
      'documents.updated': 'Updated',
      'documents.facts': 'Facts',
      'documents.status': 'Status',
      'documents.type': 'Type',
      'documents.operation': 'Operation',
      'documents.docsCount': '{n} documents',
      'documents.opsCount': 'Recent operations: {n}',
      'documents.loadingMore': 'Loading…',
      'documents.error': 'Error',
      'documents.loadMore': 'Load more',
      'documents.showing': 'Showing {shown} of {total}',
      'documents.noMore': 'No more items',
      'reflect.title': 'Reflect',
      'reflect.subtitle': 'Ask Hindsight to reason over the whole bank. It costs more time, so use it when you need the WHY.',
      'reflect.placeholder': 'e.g. Why is this plugin read-only? What did we decide before?',
      'reflect.run': 'Start reflecting',
      'reflect.running': 'Reasoning over memory…',
      'reflect.cancel': 'Cancel',
      'reflect.emptyTitle': 'Ask a question that needs reasoning',
      'reflect.emptyBody': 'The answer synthesises memory across the whole bank. Much slower than Pages search, and better for reasons and exact values.',
      'reflect.slow': 'May take tens of seconds; leaving the page or cancelling aborts the request.',
      'reflect.elapsed': 'Waiting {n}s',
      'reflect.questionLabel': 'Question',
      'reflect.cancelled': 'Reflect cancelled. Edit the question and try again.',
      'reflect.answer': 'Answer',
      'reflect.sources': 'Based on',
      'reflect.noSources': 'This answer did not include sources.',
      'reflect.abstained': 'Hindsight says memory does not have enough evidence to answer.',
      'reflect.retry': 'Ask again',
      'reflect.copy': 'Copy answer',
      'copy': 'Copy',
      'copied': 'Copied',
      'error.config-missing': 'No Hindsight configuration was found. Install/configure hindsight-coding-agents, or set HINDSIGHT_CONFIG.',
      'error.missing-token': 'No Hindsight API token is available. Check ~/.hindsight/coding-agent.json or environment variables.',
      'error.config-invalid': 'The Hindsight configuration file could not be parsed.',
      'error.timeout': 'Hindsight timed out.',
      'error.network': 'Could not reach the Hindsight server.',
      'error.auth': 'Hindsight rejected the credentials. Check the API token.',
      'error.not-found': 'The requested Hindsight resource was not found.',
      'error.upstream-error': 'Hindsight returned an error.',
      'error.invalid-response': 'Hindsight returned data that could not be read.',
      'error.bad-request': 'The request is missing required parameters.',
      'error.unknown': 'Unknown error',
      footerNote: 'Read-only panel: nothing is written, changed or deleted in Hindsight. Requests go through the DSH host proxy; the token never reaches the browser.',
    }

    const dictionaries = { zh, en }

    function makeTranslator(t) {
      if (typeof t === 'function') return t
      return (key, params) => {
        let value = en[key] !== undefined ? en[key] : zh[key] !== undefined ? zh[key] : key
        if (params) {
          for (const [name, replacement] of Object.entries(params)) {
            value = value.split('{' + name + '}').join(String(replacement))
          }
        }
        return value
      }
    }

    function cx() {
      return Array.prototype.slice.call(arguments).filter(Boolean).join(' ')
    }

    function safeGet(key) {
      try {
        return window.localStorage.getItem(key)
      } catch {
        return null
      }
    }

    function safeSet(key, value) {
      try {
        window.localStorage.setItem(key, value)
      } catch {}
    }

    function safeRemove(key) {
      try {
        window.localStorage.removeItem(key)
      } catch {}
    }

    function formatInt(value) {
      if (typeof value !== 'number' || !Number.isFinite(value)) return '—'
      return value.toLocaleString()
    }

    function formatTime(value) {
      if (value === null || value === undefined || value === '') return '—'
      const date = value instanceof Date ? value : new Date(value)
      if (Number.isNaN(date.getTime())) return '—'
      try {
        return date.toLocaleString()
      } catch {
        return date.toISOString()
      }
    }

    function errorKey(code) {
      if (code === 'bad-request' || code === 'invalid-json' || code === 'payload-too-large' || code === 'method-not-allowed') {
        return 'error.bad-request'
      }
      return code ? 'error.' + code : ''
    }

    const KNOWN_ERROR_KEYS = new Set([
      'error.config-missing', 'error.missing-token', 'error.config-invalid', 'error.timeout',
      'error.network', 'error.auth', 'error.not-found', 'error.upstream-error',
      'error.invalid-response', 'error.bad-request',
    ])

    function friendlyError(t, error) {
      const code = error && typeof error === 'object' ? error.code : null
      const key = errorKey(code)
      if (key && KNOWN_ERROR_KEYS.has(key)) return t(key)
      const message = error && typeof error === 'object' && typeof error.message === 'string' ? error.message : ''
      return message || t('error.unknown')
    }

    class ApiError extends Error {
      constructor(code, message, status) {
        super(message)
        this.name = 'ApiError'
        this.code = code
        this.status = status
      }
    }

    async function parseResponse(response) {
      let data = null
      try {
        data = await response.json()
      } catch {}
      if (!response.ok || !data || data.ok !== true) {
        const info = data && typeof data === 'object' && data.error && typeof data.error === 'object' ? data.error : {}
        throw new ApiError(info.code || 'error', info.message || ('HTTP ' + response.status), response.status)
      }
      return data
    }

    function queryString(params) {
      const q = new URLSearchParams()
      if (params) {
        for (const [key, value] of Object.entries(params)) {
          if (value !== undefined && value !== null && value !== '') q.set(key, String(value))
        }
      }
      const text = q.toString()
      return text ? '?' + text : ''
    }

    async function apiGet(path, params, signal) {
      const response = await fetch(API + path + queryString(params), {
        method: 'GET',
        credentials: 'same-origin',
        cache: 'no-store',
        headers: { Accept: 'application/json' },
        signal,
      })
      return parseResponse(response)
    }

    async function apiPost(path, body, signal) {
      const response = await fetch(API + path, {
        method: 'POST',
        credentials: 'same-origin',
        cache: 'no-store',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify(body || {}),
        signal,
      })
      return parseResponse(response)
    }

    function useResource(loader, deps, enabled = true, keepPrevious = true) {
      const [state, setState] = useState({ status: enabled ? 'loading' : 'idle', data: null, error: null })
      const [nonce, setNonce] = useState(0)
      useEffect(() => {
        if (!enabled) {
          setState({ status: 'idle', data: null, error: null })
          return undefined
        }
        const controller = new AbortController()
        let alive = true
        setState((previous) => ({
          status: keepPrevious && previous.data ? 'refreshing' : 'loading',
          data: keepPrevious ? previous.data : null,
          error: null,
        }))
        Promise.resolve()
          .then(() => loader(controller.signal))
          .then((data) => {
            if (!alive) return
            setState({ status: 'ready', data, error: null })
          })
          .catch((error) => {
            if (!alive || (error && error.name === 'AbortError') || (error && error.code === 'aborted')) return
            setState((previous) => ({
              status: keepPrevious && previous.data ? 'stale' : 'error',
              data: keepPrevious ? previous.data : null,
              error,
            }))
          })
        return () => {
          alive = false
          controller.abort()
        }
      }, [...deps, nonce, enabled])
      return {
        ...state,
        retry: () => setNonce((value) => value + 1),
      }
    }

    // ---------- small presentational pieces ----------

    function PanelIcon(props) {
      const size = typeof props.size === 'number' ? props.size : 18
      return h('svg', {
        width: size, height: size, viewBox: '0 0 24 24', fill: 'none',
        'aria-hidden': true, focusable: 'false', style: { display: 'block' },
      },
      h('rect', { x: 3.4, y: 3.4, width: 17.2, height: 17.2, rx: 5, stroke: 'currentColor', strokeWidth: 1.4 }),
      h('circle', { cx: 8.4, cy: 12, r: 1.55, fill: 'currentColor' }),
      h('circle', { cx: 15.6, cy: 8.4, r: 1.55, fill: 'currentColor' }),
      h('circle', { cx: 15.6, cy: 15.6, r: 1.55, fill: 'currentColor' }),
      h('path', { d: 'M9.8 11.5 14.2 9.2M9.8 12.7l4.2 2.2', stroke: 'currentColor', strokeWidth: 1.2, strokeLinecap: 'round' }))
    }

    function RefreshIcon() {
      return h('svg', {
        width: 14, height: 14, viewBox: '0 0 16 16', fill: 'none',
        'aria-hidden': true, style: { display: 'block' },
      },
      h('path', {
        d: 'M13 8a5 5 0 1 1-1.46-3.54M13 3.2V6.5H9.7',
        stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round', strokeLinejoin: 'round',
      }))
    }

    function Spinner() {
      return h('span', { className: 'hw-spinner', 'aria-hidden': true })
    }

    function Tag(props) {
      return h('span', { className: cx('hw-tag', props.tone ? 'hw-tag-' + props.tone : '') }, props.children)
    }

    function Banner(props) {
      return h('div', { className: cx('hw-banner', props.tone === 'info' ? 'hw-banner-info' : 'hw-banner-warn'), role: 'status' }, props.children)
    }

    function EmptyBlock(props) {
      return h('div', { className: 'hw-empty' },
        h('div', { className: 'hw-empty-title' }, props.title),
        props.body ? h('div', { className: 'hw-empty-body' }, props.body) : null,
        props.action ? h('button', { type: 'button', className: 'hw-btn hw-btn-small', onClick: props.action.onClick }, props.action.label) : null)
    }

    function LoadingCard(props) {
      return h('div', { className: 'hw-card hw-state-card', role: 'status' },
        h(Spinner),
        h('div', null,
          h('div', { className: 'hw-state-title' }, props.title),
          props.hint ? h('div', { className: 'hw-state-text' }, props.hint) : null))
    }

    function ErrorCard(props) {
      const t = props.t
      return h('div', { className: 'hw-card hw-state-card hw-state-error', role: 'alert' },
        h('div', { className: 'hw-error-mark', 'aria-hidden': true }, '!'),
        h('div', { className: 'hw-state-copy' },
          h('div', { className: 'hw-state-title' }, props.title || t('errorTitle')),
          h('div', { className: 'hw-state-text' }, props.body || friendlyError(t, props.error))),
        props.onRetry ? h('button', { type: 'button', className: 'hw-btn hw-btn-small', onClick: props.onRetry }, props.retryLabel || t('retry')) : null)
    }

    function InlineError(props) {
      return h('div', { className: 'hw-inline-error', role: 'alert' },
        h('span', null, props.text || friendlyError(props.t, props.error)),
        props.onRetry ? h('button', { type: 'button', className: 'hw-btn hw-btn-small', onClick: props.onRetry }, props.t('retry')) : null)
    }

    function CopyButton(props) {
      const t = props.t
      const [copied, setCopied] = useState(false)
      const timer = useRef(null)
      useEffect(() => () => {
        if (timer.current) clearTimeout(timer.current)
      }, [])
      useEffect(() => {
        setCopied(false)
      }, [props.text])
      const onCopy = async () => {
        try {
          if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
            await navigator.clipboard.writeText(String(props.text || ''))
            setCopied(true)
            if (timer.current) clearTimeout(timer.current)
            timer.current = setTimeout(() => setCopied(false), 1800)
          }
        } catch {}
      }
      return h('button', {
        type: 'button', className: 'hw-btn hw-btn-small', onClick: onCopy,
        disabled: !props.text,
      }, h('span', { role: 'status', 'aria-live': 'polite' }, copied ? (props.copiedLabel || t('copied')) : (props.label || t('copy'))))
    }

    function KpiCard(props) {
      return h('div', { className: 'hw-card hw-kpi' },
        h('div', { className: 'hw-kpi-label' }, props.label),
        h('div', { className: 'hw-kpi-value' }, props.value),
        h('div', { className: 'hw-kpi-note' }, props.note))
    }

    function Fact(props) {
      return h('div', { className: 'hw-fact' },
        h('dt', null, props.label),
        h('dd', { title: typeof props.value === 'string' ? props.value : undefined }, props.value))
    }

    function factTypeLabel(t, type) {
      if (typeof type !== 'string' || !type) return ''
      const known = ['observation', 'experience', 'world', 'opinion']
      if (known.includes(type)) return t('factType.' + type)
      return type
    }

    // ---------- minimal safe Markdown renderer for Hindsight pages ----------

    function stripFrontmatter(source) {
      let text = typeof source === 'string' ? source : ''
      text = text.replace(/\r\n/g, '\n')
      if (text.startsWith('---\n')) {
        const end = text.indexOf('\n---', 4)
        if (end >= 0) {
          const after = text.indexOf('\n', end + 4)
          text = after >= 0 ? text.slice(after + 1) : ''
        }
      }
      return text.trim()
    }

    function renderInline(text, onOpenPage, keyBase, t) {
      const value = typeof text === 'string' ? text : ''
      const nodes = []
      const pattern = /`([^`\n]+)`|\*\*([^*\n]+)\*\*|\[\[page:([^\]\n]+)\]\]|\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)/g
      let last = 0
      let match
      let index = 0
      while ((match = pattern.exec(value)) !== null) {
        if (match.index > last) nodes.push(value.slice(last, match.index))
        if (match[1] !== undefined) {
          nodes.push(h('code', { key: keyBase + 'c' + index, className: 'hw-inline-code' }, match[1]))
        } else if (match[2] !== undefined) {
          nodes.push(h('strong', { key: keyBase + 'b' + index }, renderInline(match[2], onOpenPage, keyBase + 'b' + index + '.', t)))
        } else if (match[3] !== undefined) {
          const pageId = match[3].trim()
          const short = pageId.length > 22 ? pageId.slice(0, 20) + '…' : pageId
          nodes.push(h('button', {
            key: keyBase + 'p' + index, type: 'button', className: 'hw-page-ref',
            title: '[[page:' + pageId + ']]',
            'aria-label': t ? t('pages.openPageAria', { id: pageId }) : ('Open page ' + pageId),
            onClick: () => { if (typeof onOpenPage === 'function') onOpenPage(pageId) },
          }, 'Page · ' + short))
        } else if (match[4] !== undefined) {
          nodes.push(h('a', { key: keyBase + 'a' + index, href: match[5], target: '_blank', rel: 'noopener noreferrer' }, match[4]))
        }
        last = pattern.lastIndex
        index += 1
      }
      if (last < value.length) nodes.push(value.slice(last))
      return nodes
    }

    function Markdown(props) {
      const text = stripFrontmatter(props.source)
      if (!text) return h('div', { className: 'hw-md-empty' }, '—')
      const onOpenPage = props.onOpenPage
      const t = props.t
      const inline = (value, keyBase) => renderInline(value, onOpenPage, keyBase, t)
      const lines = text.split('\n')
      const blocks = []
      let i = 0
      const push = (element) => {
        blocks.push(element)
      }
      const isBlockStart = (line) => /^\s*$/.test(line)
        || /^```/.test(line)
        || /^#{1,6}\s+/.test(line)
        || /^\s*>/.test(line)
        || /^\s*[-*+]\s+/.test(line)
        || /^\s*\d+[.)]\s+/.test(line)
        || /^(\s*[-*_]){3,}\s*$/.test(line)
        || /^\s*\|.*\|\s*$/.test(line)
      while (i < lines.length) {
        const line = lines[i]
        if (/^\s*$/.test(line)) {
          i += 1
          continue
        }
        const fence = /^```(.*)$/.exec(line)
        if (fence) {
          i += 1
          const codeLines = []
          while (i < lines.length && !/^```\s*$/.test(lines[i])) {
            codeLines.push(lines[i])
            i += 1
          }
          if (i < lines.length) i += 1
          push(h('pre', { key: 'b' + blocks.length, className: 'hw-md-pre' }, h('code', null, codeLines.join('\n'))))
          continue
        }
        const heading = /^(#{1,6})\s+(.*)$/.exec(line)
        if (heading) {
          const level = Math.min(4, Math.max(2, heading[1].length + 1))
          push(h('h' + level, { key: 'b' + blocks.length, className: 'hw-md-h hw-md-h' + level },
            inline(heading[2], 'h' + i)))
          i += 1
          continue
        }
        if (/^(\s*[-*_]){3,}\s*$/.test(line)) {
          push(h('hr', { key: 'b' + blocks.length, className: 'hw-md-hr' }))
          i += 1
          continue
        }
        if (/^\s*>/.test(line)) {
          const quoteLines = []
          while (i < lines.length && /^\s*>/.test(lines[i])) {
            quoteLines.push(lines[i].replace(/^\s*>\s?/, ''))
            i += 1
          }
          push(h('blockquote', { key: 'b' + blocks.length, className: 'hw-md-quote' },
            quoteLines.map((entry, qi) => h('p', { key: qi }, inline(entry, 'q' + i + '.' + qi)))))
          continue
        }
        if (/^\s*[-*+]\s+/.test(line)) {
          const items = []
          while (i < lines.length && /^\s*[-*+]\s+/.test(lines[i])) {
            items.push(lines[i].replace(/^\s*[-*+]\s+/, ''))
            i += 1
          }
          push(h('ul', { key: 'b' + blocks.length, className: 'hw-md-list' },
            items.map((item, ii) => h('li', { key: ii }, inline(item, 'u' + i + '.' + ii)))))
          continue
        }
        if (/^\s*\d+[.)]\s+/.test(line)) {
          const items = []
          while (i < lines.length && /^\s*\d+[.)]\s+/.test(lines[i])) {
            items.push(lines[i].replace(/^\s*\d+[.)]\s+/, ''))
            i += 1
          }
          push(h('ol', { key: 'b' + blocks.length, className: 'hw-md-list' },
            items.map((item, ii) => h('li', { key: ii }, inline(item, 'o' + i + '.' + ii)))))
          continue
        }
        if (/^\s*\|.*\|\s*$/.test(line)) {
          const tableLines = []
          while (i < lines.length && /^\s*\|.*\|\s*$/.test(lines[i])) {
            tableLines.push(lines[i])
            i += 1
          }
          const rows = tableLines
            .map((entry) => entry.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((cell) => cell.trim()))
            .filter((row) => !row.every((cell) => /^:?-+:?$/.test(cell)))
          if (rows.length > 0) {
            const head = rows[0]
            const rest = rows.slice(1)
            push(h('div', { key: 'b' + blocks.length, className: 'hw-md-table-wrap' },
              h('table', { className: 'hw-md-table' },
                h('thead', null, h('tr', null, head.map((cell, ci) => h('th', { key: ci }, inline(cell, 'th' + i + '.' + ci))))),
                rest.length ? h('tbody', null, rest.map((row, ri) => h('tr', { key: ri },
                  row.map((cell, ci) => h('td', { key: ci }, inline(cell, 'td' + i + '.' + ri + '.' + ci)))))) : null)))
          }
          continue
        }
        const paraLines = []
        while (i < lines.length && !isBlockStart(lines[i]) && !/^(\s*[-*_]){3,}\s*$/.test(lines[i])) {
          paraLines.push(lines[i])
          i += 1
        }
        if (paraLines.length === 0) {
          paraLines.push(lines[i])
          i += 1
        }
        push(h('p', { key: 'b' + blocks.length, className: 'hw-md-p' },
          inline(paraLines.join(' '), 'p' + i)))
      }
      return h('div', { className: 'hw-md' }, blocks)
    }

    function flattenTree(nodes, depth = 0, out = [], guard = { left: 1500 }) {
      if (!Array.isArray(nodes) || depth > 8) return out
      for (const node of nodes) {
        if (!node || typeof node !== 'object' || guard.left <= 0) continue
        guard.left -= 1
        out.push({ id: node.id, name: node.name, description: node.description, tags: node.tags || [], depth })
        if (Array.isArray(node.children) && node.children.length) flattenTree(node.children, depth + 1, out, guard)
      }
      return out
    }

    function scoreValue(scores) {
      if (typeof scores === 'number' && Number.isFinite(scores)) return scores
      if (scores && typeof scores === 'object') {
        for (const key of ['final', 'reranker', 'semantic']) {
          const value = scores[key]
          if (typeof value === 'number' && Number.isFinite(value)) return value
        }
      }
      return null
    }

    // ---------- tabs ----------

    function OverviewTab(props) {
      const { t, bank, workspace, refreshTick, onUpdated, goTab, context, bankSourceLabel } = props
      const resource = useResource(
        (signal) => apiGet('/overview', { bank, workspace }, signal),
        [bank, workspace, refreshTick],
        Boolean(bank),
      )
      useEffect(() => {
        if (resource.status === 'ready' && resource.data && typeof onUpdated === 'function') onUpdated(resource.data.fetchedAt || Date.now())
      }, [resource.status, resource.data])
      if (resource.status === 'loading' && !resource.data) {
        return h(LoadingCard, { t, title: t('loadingTitle'), hint: t('loadingHint') })
      }
      if (!resource.data) return h(ErrorCard, { t, error: resource.error, onRetry: resource.retry })
      const data = resource.data
      const stats = data.stats || {}
      const entries = Object.entries(stats.nodesByFactType || {})
        .filter(([, value]) => typeof value === 'number' && value > 0)
        .sort((a, b) => b[1] - a[1])
      const maxType = entries.reduce((max, [, value]) => Math.max(max, value), 0) || 1
      const pagesValue = data.pagesCount === null || data.pagesCount === undefined ? '—' : formatInt(data.pagesCount)
      return h(React.Fragment, null,
        resource.error ? h(Banner, { tone: 'warn' }, t('errorBody', { message: friendlyError(t, resource.error) })) : null,
        h('div', { className: 'hw-kpi-grid' },
          h(KpiCard, {
            label: t('overview.nodes'),
            value: formatInt(stats.totalNodes),
            note: t('overview.nodesNote', { n: formatInt(stats.totalObservations) }),
          }),
          h(KpiCard, {
            label: t('overview.documents'),
            value: formatInt(stats.totalDocuments),
            note: t('overview.documentsNote'),
          }),
          h(KpiCard, {
            label: t('overview.pages'),
            value: pagesValue,
            note: data.pagesAvailable ? t('overview.pagesNote') : t('overview.notAvailable'),
          }),
          h(KpiCard, {
            label: t('overview.pendingOps'),
            value: formatInt(stats.pendingOperations),
            note: t('overview.failedOpsNote', { n: formatInt(stats.failedOperations) }),
          })),
        h('div', { className: 'hw-grid-two' },
          h('section', { className: 'hw-card' },
            h('div', { className: 'hw-card-title' }, t('overview.factTypes')),
            entries.length === 0
              ? h(EmptyBlock, { title: t('overview.factTypesEmpty') })
              : h('div', { className: 'hw-bars' }, entries.map(([key, value]) => h('div', { key, className: 'hw-bar-row' },
                h('div', { className: 'hw-bar-head' },
                  h('span', { className: 'hw-bar-name' }, factTypeLabel(t, key) || key),
                  h('span', { className: 'hw-bar-count' }, formatInt(value))),
                h('div', { className: 'hw-bar-track' },
                  h('div', { className: 'hw-bar-fill', style: { width: Math.max(4, Math.round(value / maxType * 100)) + '%' } })))))),
          h('section', { className: 'hw-card' },
            h('div', { className: 'hw-card-title' }, t('overview.quickTitle')),
            h('p', { className: 'hw-card-text' }, t('overview.quickBody')),
            h('div', { className: 'hw-inline-actions' },
              h('button', { type: 'button', className: 'hw-btn', onClick: () => goTab('memories') }, t('overview.openMemories')),
              h('button', { type: 'button', className: 'hw-btn', onClick: () => goTab('pages') }, t('overview.openPages'))))),
        h('section', { className: 'hw-card' },
          h('div', { className: 'hw-card-head' },
            h('div', { className: 'hw-card-title' }, t('overview.statusTitle')),
            h('span', { className: 'hw-tag hw-tag-brand' }, t('overview.bankSource') + ' · ' + (bankSourceLabel || t('bankSource.none')))),
          h('dl', { className: 'hw-facts' },
            h(Fact, { label: t('overview.bankField'), value: bank }),
            h(Fact, { label: t('overview.server'), value: (context && context.apiUrl) || '—' }),
            h(Fact, { label: t('overview.lastWrite'), value: formatTime(stats.lastMemoryWriteAt) }),
            h(Fact, { label: t('overview.lastConsolidated'), value: formatTime(stats.lastConsolidatedAt) }),
            h(Fact, { label: t('overview.pendingConsolidation'), value: formatInt(stats.pendingConsolidation) }),
            h(Fact, { label: t('overview.failedConsolidation'), value: formatInt(stats.failedConsolidation) }))))
    }

    function PagesTab(props) {
      const { t, bank, workspace, refreshTick, onUpdated, goTab } = props
      const [query, setQuery] = useState('')
      const [activeQuery, setActiveQuery] = useState('')
      const [selectedId, setSelectedId] = useState('')
      const autoSelectRef = useRef(false)
      const readerRef = useRef(null)

      useEffect(() => {
        setQuery('')
        setActiveQuery('')
        setSelectedId('')
        autoSelectRef.current = false
      }, [bank, workspace])

      const list = useResource(
        (signal) => activeQuery
          ? apiGet('/pages/search', { bank, workspace, q: activeQuery, limit: 30 }, signal)
          : apiGet('/pages/tree', { bank, workspace }, signal),
        [bank, workspace, activeQuery, refreshTick],
        Boolean(bank),
        false,
      )
      const page = useResource(
        (signal) => selectedId
          ? apiGet('/pages/page', { bank, workspace, id: selectedId }, signal)
          : Promise.resolve(null),
        [bank, workspace, selectedId, refreshTick],
        Boolean(bank) && Boolean(selectedId),
        false,
      )

      const treeFlat = useMemo(() => flattenTree(list.data && list.data.roots ? list.data.roots : []), [list.data])
      const searchResults = list.data && Array.isArray(list.data.results) ? list.data.results : []

      useEffect(() => {
        if (list.status !== 'ready' || !list.data) return
        if (activeQuery) {
          if (!Array.isArray(list.data.results) || list.data.query !== activeQuery) return
          const results = list.data.results
          if (autoSelectRef.current) {
            autoSelectRef.current = false
            if (results.length > 0) setSelectedId(results[0].id)
          }
        } else if (Array.isArray(list.data.roots) && !selectedId) {
          const flat = flattenTree(list.data.roots || [])
          if (flat.length > 0) setSelectedId(flat[0].id)
        }
      }, [activeQuery, list.status, list.data, selectedId])

      useEffect(() => {
        if (page.status === 'ready' && page.data && typeof onUpdated === 'function') onUpdated(Date.now())
      }, [page.status, page.data])

      const submit = (event) => {
        if (event && typeof event.preventDefault === 'function') event.preventDefault()
        const next = query.trim()
        if (!next) {
          setActiveQuery('')
          setSelectedId('')
          autoSelectRef.current = true
          return
        }
        setActiveQuery(next)
        setSelectedId('')
        autoSelectRef.current = true
      }
      const clearSearch = () => {
        setQuery('')
        setActiveQuery('')
        setSelectedId('')
        autoSelectRef.current = true
      }
      const openPage = (pageId) => {
        if (typeof pageId === 'string' && pageId) setSelectedId(pageId)
      }
      const revealPage = (pageId) => {
        openPage(pageId)
        if (typeof window !== 'undefined' && window.innerWidth <= 900) {
          const node = readerRef.current
          if (node && typeof node.scrollIntoView === 'function') {
            try { node.scrollIntoView({ behavior: 'smooth', block: 'start' }) } catch {}
          }
        }
      }

      let listContent
      if (list.status === 'loading' && !list.data) {
        listContent = h('div', { className: 'hw-loading-row' }, h(Spinner), h('span', null, activeQuery ? t('pages.searching') : t('pages.loading')))
      } else if (!list.data && list.error) {
        listContent = h(InlineError, { t, error: list.error, onRetry: list.retry })
      } else if (activeQuery) {
        listContent = searchResults.length === 0
          ? h(EmptyBlock, { title: t('pages.noResultsTitle'), body: t('pages.noResultsBody') })
          : h('div', { className: 'hw-list' }, searchResults.map((row) => h('button', {
            key: row.id, type: 'button',
            className: cx('hw-list-item', selectedId === row.id && 'is-active'),
            onClick: () => revealPage(row.id),
            title: row.snippet || row.name,
          },
          h('div', { className: 'hw-list-name' }, row.name || row.id),
          row.snippet ? h('div', { className: 'hw-list-sub' }, row.snippet) : null)))
      } else if (treeFlat.length === 0) {
        listContent = h(EmptyBlock, {
          title: t('pages.emptyTitle'), body: t('pages.emptyBody'),
          action: { label: t('pages.openMemory'), onClick: () => goTab('memories') },
        })
      } else {
        listContent = h('div', { className: 'hw-list' }, treeFlat.map((node) => h('button', {
          key: node.id, type: 'button',
          className: cx('hw-list-item', selectedId === node.id && 'is-active'),
          style: { paddingLeft: (10 + node.depth * 14) + 'px' },
          onClick: () => revealPage(node.id),
          title: node.description || node.name,
        },
        h('div', { className: 'hw-list-name' }, node.name || node.id),
        node.description ? h('div', { className: 'hw-list-sub' }, node.description) : null)))
      }

      let readerContent
      if (!selectedId) {
        readerContent = h(EmptyBlock, { title: t('pages.selectTitle'), body: t('pages.selectBody') })
      } else if (page.status === 'loading' && !page.data) {
        readerContent = h('div', { className: 'hw-loading-row' }, h(Spinner), h('span', null, t('pages.loading')))
      } else if (!page.data && page.error) {
        readerContent = h(ErrorCard, { t, title: t('pages.readerError'), error: page.error, onRetry: page.retry })
      } else if (page.data && page.data.page) {
        const detail = page.data.page
        readerContent = h(React.Fragment, null,
          page.error ? h(Banner, { tone: 'warn' }, t('errorBody', { message: friendlyError(t, page.error) })) : null,
          h('div', { className: 'hw-reader-head' },
            h('div', { className: 'hw-reader-heading' },
              h('h2', { className: 'hw-reader-title' }, detail.name || detail.id),
              detail.description ? h('p', { className: 'hw-reader-desc' }, detail.description) : null,
              detail.tags && detail.tags.length
                ? h('div', { className: 'hw-tags' }, detail.tags.map((tag, index) => h(Tag, { key: tag + index }, tag)))
                : null),
            h(CopyButton, { t, text: detail.markdown, label: t('pages.copy'), copiedLabel: t('pages.copied') })),
          h(Markdown, { t, source: detail.markdown, onOpenPage: openPage }))
      } else {
        readerContent = h(EmptyBlock, { title: t('pages.selectTitle'), body: t('pages.selectBody') })
      }

      const listTitle = activeQuery
        ? t('pages.searchTotal', { n: formatInt(list.data && list.data.total !== null && list.data.total !== undefined ? list.data.total : searchResults.length) })
        : t('pages.all')

      return h('div', { className: 'hw-tab-body', 'data-hw-pages': '' },
        h('section', { className: 'hw-card' },
          h('div', { className: 'hw-card-head' },
            h('div', null,
              h('div', { className: 'hw-card-title' }, t('pages.title')),
              h('p', { className: 'hw-card-sub' }, t('pages.subtitle')))),
          h('form', { className: 'hw-search-row', onSubmit: submit },
            h('input', {
              className: 'hw-input', type: 'search', value: query,
              placeholder: t('pages.searchPlaceholder'), 'aria-label': t('pages.searchPlaceholder'),
              onChange: (event) => setQuery(event.target.value),
            }),
            h('button', { type: 'submit', className: 'hw-btn hw-btn-primary' }, t('pages.search')),
            activeQuery ? h('button', { type: 'button', className: 'hw-btn', onClick: clearSearch }, t('pages.clear')) : null)),
        h('div', { className: 'hw-pages-layout' },
          h('section', { className: 'hw-card hw-pages-list-card' },
            h('div', { className: 'hw-list-title' }, listTitle),
            list.error && list.data ? h(InlineError, { t, error: list.error, onRetry: list.retry }) : null,
            h('div', { className: 'hw-list-scroll', 'data-hw-page-list': '' }, listContent)),
          h('section', { className: 'hw-card hw-reader', 'data-hw-page-reader': '', ref: readerRef, tabIndex: -1 }, readerContent)))
    }

    function MemoriesTab(props) {
      const { t, bank, workspace, onUpdated } = props
      const [query, setQuery] = useState('')
      const [loading, setLoading] = useState(false)
      const [error, setError] = useState(null)
      const [result, setResult] = useState(null)
      const [cancelled, setCancelled] = useState(false)
      const [lastQuery, setLastQuery] = useState('')
      const controllerRef = useRef(null)

      const cancel = () => {
        if (controllerRef.current) controllerRef.current.abort()
        controllerRef.current = null
        setLoading(false)
        setCancelled(true)
      }

      const run = (value) => {
        const text = String(value || '').trim()
        if (!text) return
        if (controllerRef.current) controllerRef.current.abort()
        const controller = new AbortController()
        controllerRef.current = controller
        setLoading(true)
        setError(null)
        setResult(null)
        setCancelled(false)
        setLastQuery(text)
        apiPost('/memories/recall', { bank, query: text, workspace }, controller.signal)
          .then((data) => {
            if (controllerRef.current !== controller) return
            setLoading(false)
            setResult({ query: text, results: Array.isArray(data.results) ? data.results : [] })
            if (typeof onUpdated === 'function') onUpdated(Date.now())
          })
          .catch((err) => {
            if (controllerRef.current !== controller || controller.signal.aborted) return
            setLoading(false)
            setError(err)
          })
      }

      useEffect(() => () => {
        if (controllerRef.current) controllerRef.current.abort()
      }, [])

      useEffect(() => {
        if (controllerRef.current) controllerRef.current.abort()
        controllerRef.current = null
        setLoading(false)
        setError(null)
        setResult(null)
        setCancelled(false)
        setLastQuery('')
        setQuery('')
      }, [bank, workspace])

      const submit = (event) => {
        if (event && typeof event.preventDefault === 'function') event.preventDefault()
        run(query)
      }

      const hasResult = Boolean(result)
      const showEmpty = !loading && !error && !hasResult && !cancelled

      return h('div', { className: 'hw-tab-body', 'data-hw-memories': '' },
        h('section', { className: 'hw-card' },
          h('div', { className: 'hw-card-head' },
            h('div', null,
              h('div', { className: 'hw-card-title' }, t('memories.title')),
              h('p', { className: 'hw-card-sub' }, t('memories.subtitle')))),
          h('form', { className: 'hw-search-row', onSubmit: submit },
            h('input', {
              className: 'hw-input', type: 'search', value: query,
              placeholder: t('memories.placeholder'), 'aria-label': t('memories.placeholder'),
              onChange: (event) => setQuery(event.target.value),
            }),
            h('button', { type: 'submit', className: 'hw-btn hw-btn-primary', disabled: loading || !query.trim() }, loading ? t('memories.searching') : t('memories.search')),
            loading ? h('button', { type: 'button', className: 'hw-btn', onClick: cancel }, t('memories.cancel')) : null),
          showEmpty
            ? h('div', { className: 'hw-memory-intro' },
              h(EmptyBlock, { title: t('memories.emptyTitle'), body: t('memories.emptyBody') }),
              h('div', { className: 'hw-suggestions' },
                h('span', { className: 'hw-suggestions-label' }, t('memories.try')),
                h('button', { type: 'button', className: 'hw-chip-btn', onClick: () => { setQuery(t('memories.suggestion1')); run(t('memories.suggestion1')) } }, t('memories.suggestion1')),
                h('button', { type: 'button', className: 'hw-chip-btn', onClick: () => { setQuery(t('memories.suggestion2')); run(t('memories.suggestion2')) } }, t('memories.suggestion2'))))
            : null,
          loading
            ? h('div', { className: 'hw-state-card hw-state-inline', role: 'status' },
              h(Spinner),
              h('div', { className: 'hw-state-copy' },
                h('div', { className: 'hw-state-title' }, t('memories.searching')),
                h('div', { className: 'hw-state-text' }, t('memories.slow'))))
            : null,
          cancelled && !loading && !error && !hasResult
            ? h(Banner, { tone: 'info' }, t('memories.cancelled'))
            : null,
          error ? h(ErrorCard, { t, error, onRetry: () => run(lastQuery || query), retryLabel: t('memories.retry') }) : null,
          hasResult
            ? (result.results.length === 0
              ? h(EmptyBlock, { title: t('memories.noResultsTitle'), body: t('memories.noResultsBody') })
              : h('div', { className: 'hw-results' },
                h('div', { className: 'hw-results-head' }, t('memories.results', { n: formatInt(result.results.length) }) + ' · ' + t('memories.queryLabel', { query: result.query })),
                result.results.map((item, index) => {
                  const score = scoreValue(item.scores)
                  const type = factTypeLabel(t, item.type || '')
                  return h('article', { className: 'hw-memory', key: item.id || ('m' + index) },
                    h('div', { className: 'hw-memory-head' },
                      type ? h(Tag, { tone: 'brand' }, type) : null,
                      score !== null ? h('span', { className: 'hw-memory-meta' }, t('memories.score', { score: score.toFixed(2) })) : null,
                      item.mentionedAt ? h('span', { className: 'hw-memory-meta' }, formatTime(item.mentionedAt)) : null),
                    h('div', { className: 'hw-memory-text' }, item.text || ''),
                    item.tags && item.tags.length
                      ? h('div', { className: 'hw-tags' }, item.tags.map((tag, ti) => h(Tag, { key: tag + ti }, tag)))
                      : null)
                })))
            : null))
    }

    function DocumentsTab(props) {
      const { t, bank, workspace, refreshTick, onUpdated } = props
      const [docLimit, setDocLimit] = useState(30)
      const [opsLimit, setOpsLimit] = useState(20)

      useEffect(() => {
        setDocLimit(30)
        setOpsLimit(20)
      }, [bank, workspace])

      const docs = useResource(
        (signal) => apiGet('/documents', { bank, workspace, limit: docLimit, offset: 0 }, signal),
        [bank, workspace, docLimit, refreshTick],
        Boolean(bank),
      )
      const ops = useResource(
        (signal) => apiGet('/operations', { bank, workspace, limit: opsLimit, offset: 0 }, signal),
        [bank, workspace, opsLimit, refreshTick],
        Boolean(bank),
      )

      useEffect(() => {
        if ((docs.status === 'ready' || ops.status === 'ready') && typeof onUpdated === 'function') onUpdated(Date.now())
      }, [docs.status, ops.status])

      const docItems = docs.data && Array.isArray(docs.data.items) ? docs.data.items : []
      const docTotal = docs.data && typeof docs.data.total === 'number' ? docs.data.total : null
      const opItems = ops.data && Array.isArray(ops.data.operations) ? ops.data.operations : []
      const opTotal = ops.data && typeof ops.data.total === 'number' ? ops.data.total : null

      const docsCanMore = docs.data && docItems.length >= docLimit && docLimit < 100 && (docTotal === null || docItems.length < docTotal)
      const opsCanMore = ops.data && opItems.length >= opsLimit && opsLimit < 100 && (opTotal === null || opItems.length < opTotal)

      const statusTone = (status) => {
        if (status === 'completed' || status === 'success' || status === 'done') return 'ok'
        if (status === 'failed' || status === 'error') return 'error'
        if (status) return 'warn'
        return ''
      }

      let docsBody
      if (docs.status === 'loading' && !docs.data) {
        docsBody = h('div', { className: 'hw-loading-row' }, h(Spinner), h('span', null, t('loadingTitle')))
      } else if (!docs.data && docs.error) {
        docsBody = h(ErrorCard, { t, error: docs.error, onRetry: docs.retry })
      } else if (docItems.length === 0) {
        docsBody = h(EmptyBlock, { title: t('documents.emptyDocs') })
      } else {
        docsBody = h(React.Fragment, null,
          docs.error ? h(InlineError, { t, error: docs.error, onRetry: docs.retry }) : null,
          h('div', { className: 'hw-table-wrap' },
            h('table', { className: 'hw-table' },
              h('thead', null, h('tr', null,
                h('th', null, t('documents.id')),
                h('th', null, t('documents.tags')),
                h('th', null, t('documents.created')),
                h('th', null, t('documents.facts')))),
              h('tbody', null, docItems.map((doc) => h('tr', { key: doc.id },
                h('td', { className: 'hw-mono hw-cell-id', title: doc.id }, doc.id),
                h('td', null, h('div', { className: 'hw-tags' }, (doc.tags || []).map((tag, index) => h(Tag, { key: tag + index }, tag)))),
                h('td', { className: 'hw-nowrap' }, formatTime(doc.createdAt)),
                h('td', { className: 'hw-num' }, formatInt(doc.factCount))))))))
      }

      let opsBody
      if (ops.status === 'loading' && !ops.data) {
        opsBody = h('div', { className: 'hw-loading-row' }, h(Spinner), h('span', null, t('loadingTitle')))
      } else if (!ops.data && ops.error) {
        opsBody = h(ErrorCard, { t, error: ops.error, onRetry: ops.retry })
      } else if (opItems.length === 0) {
        opsBody = h(EmptyBlock, { title: t('documents.emptyOps') })
      } else {
        opsBody = h(React.Fragment, null,
          ops.error ? h(InlineError, { t, error: ops.error, onRetry: ops.retry }) : null,
          h('div', { className: 'hw-table-wrap' },
            h('table', { className: 'hw-table' },
              h('thead', null, h('tr', null,
                h('th', null, t('documents.operation')),
                h('th', null, t('documents.status')),
                h('th', null, t('documents.updated')),
                h('th', null, t('documents.error')))),
              h('tbody', null, opItems.map((op, index) => h('tr', { key: op.id || ('op' + index) },
                h('td', null,
                  h('div', { className: 'hw-op-type-main', title: op.type || undefined }, op.type || '—'),
                  op.id ? h('div', { className: 'hw-op-type hw-mono', title: op.id }, op.id) : null),
                h('td', null, op.status ? h(Tag, { tone: statusTone(op.status) }, op.status) : '—'),
                h('td', { className: 'hw-nowrap' }, formatTime(op.updatedAt || op.createdAt)),
                h('td', { className: op.errorMessage ? 'hw-op-error' : 'hw-op-muted' }, op.errorMessage || '—')))))))
      }

      const docsFooter = docsCanMore
        ? h('div', { className: 'hw-card-foot' },
          h('span', { className: 'hw-foot-note' }, t('documents.showing', { shown: formatInt(docItems.length), total: docTotal === null ? '—' : formatInt(docTotal) })),
          h('button', {
            type: 'button', className: 'hw-btn hw-btn-small',
            disabled: docs.status === 'refreshing',
            'aria-busy': docs.status === 'refreshing' ? 'true' : undefined,
            onClick: () => setDocLimit((value) => Math.min(100, value + 30)),
          }, docs.status === 'refreshing' ? t('documents.loadingMore') : t('documents.loadMore')))
        : null
      const opsFooter = opsCanMore
        ? h('div', { className: 'hw-card-foot' },
          h('span', { className: 'hw-foot-note' }, t('documents.showing', { shown: formatInt(opItems.length), total: opTotal === null ? '—' : formatInt(opTotal) })),
          h('button', {
            type: 'button', className: 'hw-btn hw-btn-small',
            disabled: ops.status === 'refreshing',
            'aria-busy': ops.status === 'refreshing' ? 'true' : undefined,
            onClick: () => setOpsLimit((value) => Math.min(100, value + 20)),
          }, ops.status === 'refreshing' ? t('documents.loadingMore') : t('documents.loadMore')))
        : null

      return h('div', { className: 'hw-tab-body', 'data-hw-documents': '' },
        h('section', { className: 'hw-card' },
          h('div', { className: 'hw-card-head' },
            h('div', null,
              h('div', { className: 'hw-card-title' }, t('documents.docs')),
              h('p', { className: 'hw-card-sub' }, t('documents.subtitle'))),
            docs.data && docs.data.total !== null && docs.data.total !== undefined
              ? h('span', { className: 'hw-tag' }, t('documents.docsCount', { n: formatInt(docs.data.total) }))
              : null),
          docsBody,
          docsFooter),
        h('section', { className: 'hw-card' },
          h('div', { className: 'hw-card-head' },
            h('div', null,
              h('div', { className: 'hw-card-title' }, t('documents.ops')),
              opTotal !== null ? h('p', { className: 'hw-card-sub' }, t('documents.opsCount', { n: formatInt(opTotal) })) : null)),
          opsBody,
          opsFooter))
    }

    function ReflectTab(props) {
      const { t, bank, workspace, onUpdated } = props
      const [question, setQuestion] = useState('')
      const [lastQuestion, setLastQuestion] = useState('')
      const [loading, setLoading] = useState(false)
      const [elapsed, setElapsed] = useState(0)
      const [error, setError] = useState(null)
      const [result, setResult] = useState(null)
      const [cancelled, setCancelled] = useState(false)
      const controllerRef = useRef(null)

      useEffect(() => () => {
        if (controllerRef.current) controllerRef.current.abort()
      }, [])

      useEffect(() => {
        if (controllerRef.current) controllerRef.current.abort()
        controllerRef.current = null
        setLoading(false)
        setError(null)
        setResult(null)
        setCancelled(false)
        setQuestion('')
        setLastQuestion('')
      }, [bank, workspace])

      useEffect(() => {
        if (!loading) {
          setElapsed(0)
          return undefined
        }
        const started = Date.now()
        const timer = setInterval(() => {
          setElapsed(Math.floor((Date.now() - started) / 1000))
        }, 1000)
        return () => clearInterval(timer)
      }, [loading])

      const cancel = () => {
        if (controllerRef.current) controllerRef.current.abort()
        controllerRef.current = null
        setLoading(false)
        setCancelled(true)
      }

      const run = (value) => {
        const text = String(value || '').trim()
        if (!text) return
        if (controllerRef.current) controllerRef.current.abort()
        const controller = new AbortController()
        controllerRef.current = controller
        setLoading(true)
        setError(null)
        setResult(null)
        setCancelled(false)
        setLastQuestion(text)
        apiPost('/memories/reflect', { bank, query: text, workspace }, controller.signal)
          .then((data) => {
            if (controllerRef.current !== controller) return
            setLoading(false)
            setResult({ question: text, answer: data.answer || { text: '', abstained: false, basedOn: null } })
            if (typeof onUpdated === 'function') onUpdated(Date.now())
          })
          .catch((err) => {
            if (controllerRef.current !== controller || controller.signal.aborted) return
            setLoading(false)
            setError(err)
          })
      }

      const submit = (event) => {
        if (event && typeof event.preventDefault === 'function') event.preventDefault()
        run(question)
      }

      const answer = result && result.answer ? result.answer : null
      const hasSources = answer && answer.basedOn !== null && answer.basedOn !== undefined && !(Array.isArray(answer.basedOn) && answer.basedOn.length === 0)

      return h('div', { className: 'hw-tab-body', 'data-hw-reflect': '' },
        h('section', { className: 'hw-card' },
          h('div', { className: 'hw-card-head' },
            h('div', null,
              h('div', { className: 'hw-card-title' }, t('reflect.title')),
              h('p', { className: 'hw-card-sub' }, t('reflect.subtitle')))),
          h('form', { className: 'hw-reflect-form', onSubmit: submit },
            h('textarea', {
              className: 'hw-textarea', value: question, rows: 3,
              placeholder: t('reflect.placeholder'), 'aria-label': t('reflect.questionLabel'),
              disabled: loading,
              onChange: (event) => setQuestion(event.target.value),
            }),
            h('div', { className: 'hw-reflect-actions' },
              h('span', { className: 'hw-foot-note' }, t('reflect.slow')),
              h('button', { type: 'submit', className: 'hw-btn hw-btn-primary', disabled: loading || !question.trim() }, loading ? t('reflect.running') : t('reflect.run')),
              loading ? h('button', { type: 'button', className: 'hw-btn', onClick: cancel }, t('reflect.cancel')) : null)),
          loading
            ? h('div', { className: 'hw-state-card hw-state-inline', role: 'status' },
              h(Spinner),
              h('div', { className: 'hw-state-copy' },
                h('div', { className: 'hw-state-title' }, t('reflect.running')),
                h('div', { className: 'hw-state-text' }, t('reflect.elapsed', { n: elapsed }) + ' · ' + t('reflect.slow'))))
            : null,
          cancelled && !loading && !error && !answer
            ? h(Banner, { tone: 'info' }, t('reflect.cancelled'))
            : null,
          error ? h(ErrorCard, { t, error, onRetry: () => run(lastQuestion || question), retryLabel: t('reflect.retry') }) : null,
          !loading && !error && !answer && !cancelled
            ? h(EmptyBlock, { title: t('reflect.emptyTitle'), body: t('reflect.emptyBody') })
            : null,
          answer
            ? h('div', { className: 'hw-answer' },
              answer.abstained ? h(Banner, { tone: 'info' }, t('reflect.abstained')) : null,
              h('div', { className: 'hw-answer-question' }, t('reflect.questionLabel') + ' · ' + result.question),
              (!answer.abstained || (typeof answer.text === 'string' && answer.text.trim() !== ''))
                ? h(React.Fragment, null,
                  h('div', { className: 'hw-answer-head' },
                    h('div', { className: 'hw-answer-title' }, t('reflect.answer')),
                    h(CopyButton, { t, text: answer.text, label: t('reflect.copy') })),
                  h('div', { className: 'hw-answer-text' }, answer.text || '—'),
                  h('div', { className: 'hw-answer-sources' },
                    h('div', { className: 'hw-answer-title' }, t('reflect.sources')),
                    hasSources
                      ? h('pre', { className: 'hw-based-on' }, JSON.stringify(answer.basedOn, null, 2))
                      : h('div', { className: 'hw-foot-note' }, t('reflect.noSources'))))
                : null)
            : null))
    }

    // ---------- panel root ----------

    const useNoWorkspaces = (selector) => selector({ items: EMPTY, state: 'idle', phase: 'idle', error: null })

    function Workbench(props) {
      const t = makeTranslator(props.t)
      const useWorkspaces = typeof props.useWorkspaces === 'function' ? props.useWorkspaces : useNoWorkspaces
      const workspaceItems = useWorkspaces((snapshot) => snapshot && Array.isArray(snapshot.items) ? snapshot.items : EMPTY) || EMPTY

      const [tab, setTab] = useState(() => {
        const saved = safeGet(STORAGE.tab)
        return TABS.includes(saved) ? saved : 'overview'
      })
      const [workspaceId, setWorkspaceId] = useState(() => safeGet(STORAGE.workspace) || '')
      const [manualBank, setManualBank] = useState(() => safeGet(STORAGE.bank) || '')
      const [refreshTick, setRefreshTick] = useState(0)
      const [context, setContext] = useState(null)
      const [contextLoading, setContextLoading] = useState(true)
      const [contextError, setContextError] = useState(null)
      const [banks, setBanks] = useState([])
      const [banksError, setBanksError] = useState(null)
      const [banksLoading, setBanksLoading] = useState(false)
      const [updatedAt, setUpdatedAt] = useState(null)
      const tabRefs = useRef({})

      const selectedWorkspace = workspaceItems.find((item) => item && item.workspaceId === workspaceId) || null
      const workspacePath = selectedWorkspace && typeof selectedWorkspace.path === 'string' ? selectedWorkspace.path : ''

      useEffect(() => {
        if (workspaceItems.length === 0) return
        if (workspaceId && workspaceItems.some((item) => item && item.workspaceId === workspaceId)) return
        const saved = safeGet(STORAGE.workspace)
        const next = workspaceItems.find((item) => item && item.workspaceId === saved) || workspaceItems[0]
        if (next) {
          setWorkspaceId(next.workspaceId)
          safeSet(STORAGE.workspace, next.workspaceId)
        }
      }, [workspaceItems, workspaceId])

      useEffect(() => {
        let alive = true
        const controller = new AbortController()
        setContextLoading(true)
        setContextError(null)
        apiGet('/context', { workspace: workspacePath }, controller.signal)
          .then((data) => {
            if (!alive) return
            setContext(data.context || null)
            setContextLoading(false)
          })
          .catch((error) => {
            if (!alive || controller.signal.aborted) return
            setContextError(error)
            setContextLoading(false)
          })
        return () => {
          alive = false
          controller.abort()
        }
      }, [workspacePath, refreshTick])

      useEffect(() => {
        if (!context || context.disabledReason === 'missing-token') {
          setBanks([])
          setBanksError(null)
          setBanksLoading(false)
          return undefined
        }
        let alive = true
        const controller = new AbortController()
        setBanksLoading(true)
        apiGet('/banks', { workspace: workspacePath }, controller.signal)
          .then((data) => {
            if (!alive) return
            setBanks(Array.isArray(data.banks) ? data.banks : [])
            setBanksError(null)
            setBanksLoading(false)
          })
          .catch((error) => {
            if (!alive || controller.signal.aborted) return
            setBanksError(error)
            setBanksLoading(false)
          })
        return () => {
          alive = false
          controller.abort()
        }
      }, [context, workspacePath, refreshTick])

      useEffect(() => {
        if (!manualBank || banksLoading) return
        if (banks.length > 0 && !banks.some((bank) => bank.bankId === manualBank)) {
          setManualBank('')
          safeRemove(STORAGE.bank)
        }
      }, [banks, banksLoading, manualBank])

      const resolvedBank = context && typeof context.bankId === 'string' ? context.bankId : ''
      const firstBank = banks.length > 0 && banks[0] && typeof banks[0].bankId === 'string' ? banks[0].bankId : ''
      const autoBank = resolvedBank || firstBank
      const activeBank = context && context.disabledReason === 'missing-token' ? '' : (manualBank || autoBank)

      const chooseWorkspace = (nextId) => {
        setWorkspaceId(nextId)
        safeSet(STORAGE.workspace, nextId)
        setManualBank('')
        safeRemove(STORAGE.bank)
        setUpdatedAt(null)
        setContext(null)
        setContextError(null)
        setContextLoading(true)
        setBanks([])
        setBanksError(null)
        setBanksLoading(false)
      }
      const chooseBank = (nextId) => {
        setManualBank(nextId)
        if (nextId) safeSet(STORAGE.bank, nextId)
        else safeRemove(STORAGE.bank)
        setUpdatedAt(null)
      }
      const chooseTab = (next) => {
        if (!TABS.includes(next)) return
        if (next !== tab) setUpdatedAt(null)
        setTab(next)
        safeSet(STORAGE.tab, next)
        setTimeout(() => {
          const node = tabRefs.current[next]
          if (node && typeof node.focus === 'function') {
            try { node.focus() } catch {}
          }
        }, 0)
      }
      const refresh = () => setRefreshTick((value) => value + 1)
      const onTabKeyDown = (event) => {
        const key = event && event.key
        if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(key)) return
        if (typeof event.preventDefault === 'function') event.preventDefault()
        const index = TABS.indexOf(tab)
        let nextIndex
        if (key === 'Home') nextIndex = 0
        else if (key === 'End') nextIndex = TABS.length - 1
        else if (key === 'ArrowRight') nextIndex = (index + 1) % TABS.length
        else nextIndex = (index - 1 + TABS.length) % TABS.length
        chooseTab(TABS[nextIndex])
      }

      const disabledReason = context && context.disabledReason ? context.disabledReason : null
      const bannerKey = disabledReason ? 'banner.disabled.' + disabledReason : ''
      const disabledText = disabledReason
        ? (dictionaries.zh[bannerKey] !== undefined || dictionaries.en[bannerKey] !== undefined ? t(bannerKey) : t('banner.disabled.generic'))
        : ''
      const warnings = context && Array.isArray(context.warnings) ? context.warnings.filter((item) => typeof item === 'string' && item) : []

      let body
      if (contextLoading && !context) {
        body = h(LoadingCard, { t, title: t('loadingTitle'), hint: t('loadingHint') })
      } else if (!context && contextError) {
        body = h(ErrorCard, { t, error: contextError, onRetry: refresh })
      } else if (contextError) {
        body = h(ErrorCard, { t, error: contextError, onRetry: refresh })
      } else if (!activeBank) {
        body = h('div', { className: 'hw-card' },
          h(EmptyBlock, {
            title: t('noBankTitle'), body: t('noBankBody'),
            action: { label: t('retry'), onClick: refresh },
          }))
      } else {
        const bankSourceLabel = manualBank
          ? t('bankSource.manual')
          : t('bankSource.' + ((context && context.bankSource) || 'none'))
        const common = {
          t, bank: activeBank, workspace: workspacePath, refreshTick,
          onUpdated: setUpdatedAt, goTab: chooseTab, context, bankSourceLabel,
        }
        const tabKey = activeBank + '|' + workspacePath
        if (tab === 'pages') body = h(PagesTab, { ...common, key: tabKey })
        else if (tab === 'memories') body = h(MemoriesTab, { ...common, key: tabKey })
        else if (tab === 'documents') body = h(DocumentsTab, { ...common, key: tabKey })
        else if (tab === 'reflect') body = h(ReflectTab, { ...common, key: tabKey })
        else body = h(OverviewTab, { ...common, key: tabKey })
      }

      const workspaceOptions = workspaceItems.length > 0
        ? workspaceItems.map((item) => h('option', { key: item.workspaceId, value: item.workspaceId, title: item.path }, (item.title || item.path) + ' — ' + item.path))
        : [h('option', { key: 'none', value: '' }, t('noWorkspace'))]
      const bankOptions = [
        h('option', { key: 'auto', value: '' }, autoBank ? t('autoBank', { bank: autoBank }) : t('autoBankEmpty')),
        ...banks.map((bank) => h('option', { key: bank.bankId, value: bank.bankId, title: bank.bankId }, bank.name && bank.name !== bank.bankId ? bank.name + ' · ' + bank.bankId : bank.bankId)),
      ]

      return h('div', { className: 'hw-page', 'data-hw-panel': '' },
        h('style', null, CSS),
        h('div', { className: 'hw-scroll' },
          h('div', { className: 'hw-content' },
            h('header', { className: 'hw-header' },
              h('div', { className: 'hw-heading' },
                h('div', { className: 'hw-eyebrow' },
                  h('span', { className: 'hw-eyebrow-dot', 'aria-hidden': true }),
                  t('eyebrow')),
                h('h1', { className: 'hw-title' }, t('title')),
                h('p', { className: 'hw-subtitle' }, t('subtitle'))),
              h('div', { className: 'hw-header-actions' },
                h('span', { className: 'hw-readonly-chip' },
                  h('span', { className: 'hw-readonly-dot', 'aria-hidden': true }),
                  t('readonly')),
                updatedAt ? h('span', { className: 'hw-updated' }, t('updatedAt', { time: formatTime(updatedAt) })) : null,
                h('button', {
                  type: 'button', className: 'hw-btn', onClick: refresh, title: t('refresh'),
                  disabled: contextLoading,
                  'aria-busy': contextLoading ? 'true' : undefined,
                },
                contextLoading ? h(Spinner) : h(RefreshIcon),
                contextLoading ? t('refreshing') : t('refresh')))),
            disabledText ? h(Banner, { tone: 'warn' }, disabledText) : null,
            context && !context.configExists && context.tokenConfigured ? h(Banner, { tone: 'info' }, t('banner.configMissing')) : null,
            warnings.length > 0 ? h(Banner, { tone: 'info' }, t('banner.warnings', { message: warnings.join(' · ') })) : null,
            banksError ? h(Banner, { tone: 'warn' }, t('errorBody', { message: friendlyError(t, banksError) })) : null,
            h('section', { className: 'hw-controls' },
              h('label', { className: 'hw-field' },
                h('span', { className: 'hw-field-label' }, t('workspace')),
                h('select', {
                  className: 'hw-select', value: workspaceId || '', disabled: workspaceItems.length === 0,
                  onChange: (event) => chooseWorkspace(event.target.value),
                }, workspaceOptions)),
              h('label', { className: 'hw-field hw-field-grow' },
                h('span', { className: 'hw-field-label' }, t('bank')),
                h('select', {
                  className: 'hw-select', value: manualBank, disabled: banks.length === 0,
                  onChange: (event) => chooseBank(event.target.value),
                  'data-hw-bank-select': '',
                }, bankOptions)),
              h('div', { className: 'hw-controls-meta' },
                context ? h('span', { className: 'hw-meta-chip', title: (context.apiUrl || '') }, t('server') + ' · ' + (context.apiUrl || '—')) : null,
                context ? h('span', { className: 'hw-meta-chip' }, context.tokenConfigured ? t('tokenOn') : t('tokenOff')) : null,
                context ? h('span', { className: 'hw-meta-chip hw-meta-path', title: context.configPath || '' },
                  context.configExists ? t('config') + ' · ' + (context.configPath || '') : t('configMissing')) : null)),
            h('div', { className: 'hw-tabs', role: 'tablist', 'aria-label': t('title'), onKeyDown: onTabKeyDown },
              TABS.map((id) => h('button', {
                key: id, type: 'button', role: 'tab',
                id: 'hw-tab-' + id,
                'aria-selected': tab === id ? 'true' : 'false',
                'aria-controls': 'hw-tabpanel-' + id,
                tabIndex: tab === id ? 0 : -1,
                ref: (node) => { tabRefs.current[id] = node },
                className: cx('hw-tab', tab === id && 'is-active'),
                'data-hw-tab': id,
                onClick: () => chooseTab(id),
              }, t('tab.' + id)))),
            h('div', {
              className: 'hw-tabpanel', role: 'tabpanel',
              id: 'hw-tabpanel-' + tab, 'aria-labelledby': 'hw-tab-' + tab, tabIndex: -1,
            }, body),
            h('footer', { className: 'hw-footer' }, t('footerNote')))))
    }

    function apply(ctx) {
      const t = ctx.locale.bind(NS)
      ctx.effect(() => ctx.locale.register(NS, dictionaries), 'hindsight-workbench: dictionaries')
      ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
        name: 'sidebar.panellist',
        id: PANEL_ID,
        order: 30,
        label: () => t('panel'),
        locale: NS,
      }, PanelIcon))
      ctx.slots.inject('main', () => ctx.slots.register({
        name: 'main',
        key: PANEL_ID,
        locale: NS,
      }, Workbench))
    }

    const CSS = `
.hw-page {
  --hw-text-tertiary: var(--dsw-alias-label-tertiary, var(--dsw-alias-label-secondary));
  --hw-radius: var(--dsw-radius-xl, 16px);
  display: flex; flex-direction: column; width: 100%; height: 100%; min-width: 0; min-height: 0;
  color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-base);
  font-family: inherit; font-size: 14px; line-height: 1.55; text-align: left;
}
.hw-scroll { flex: 1; min-height: 0; overflow: auto; }
.hw-content {
  display: flex; flex-direction: column; gap: 14px; box-sizing: border-box;
  width: 100%; max-width: calc(1120px + 2 * clamp(24px, 4vw, 48px)); min-height: 100%;
  margin: 0 auto; padding: 0 clamp(24px, 4vw, 48px) 44px;
}
.hw-page *, .hw-page *::before, .hw-page *::after { box-sizing: border-box; }
.hw-page button, .hw-page input, .hw-page select, .hw-page textarea { font-family: inherit; }
.hw-page button { -webkit-tap-highlight-color: transparent; }
.hw-page button:focus-visible, .hw-page input:focus-visible, .hw-page select:focus-visible,
.hw-page textarea:focus-visible, .hw-page a:focus-visible {
  outline: 2px solid color-mix(in srgb, var(--dsw-alias-brand-primary) 72%, transparent); outline-offset: 2px;
}
.hw-page ::selection { background: color-mix(in srgb, var(--dsw-alias-brand-primary) 25%, transparent); }

.hw-header { display: flex; flex-wrap: wrap; align-items: flex-end; justify-content: space-between; gap: 14px; padding-top: 28px; }
html[data-platform='darwin'] .hw-header { padding-top: calc(28px + var(--dsh-frame-top-clearance, 0px)); }
.hw-heading { min-width: 0; flex: 1 1 320px; }
.hw-eyebrow { display: flex; align-items: center; gap: 8px; color: var(--dsw-alias-brand-primary); font-size: 12px; line-height: 18px; font-weight: 600; letter-spacing: .08em; }
.hw-eyebrow-dot { width: 6px; height: 6px; border-radius: 50%; background: var(--dsw-alias-brand-primary); box-shadow: 0 0 0 4px color-mix(in srgb, var(--dsw-alias-brand-primary) 16%, transparent); }
.hw-title { margin: 6px 0 4px; font-size: 28px; line-height: 1.24; letter-spacing: -.02em; font-weight: 600; }
.hw-subtitle { margin: 0; color: var(--dsw-alias-label-secondary); font-size: 13px; line-height: 20px; }
.hw-header-actions { display: flex; align-items: center; justify-content: flex-end; flex-wrap: wrap; gap: 10px; margin-left: auto; padding-bottom: 2px; }
.hw-updated { color: var(--hw-text-tertiary); font-size: 12px; line-height: 18px; font-variant-numeric: tabular-nums; white-space: nowrap; }
.hw-readonly-chip { display: inline-flex; align-items: center; gap: 6px; height: 24px; padding: 0 9px; border-radius: 999px; background: color-mix(in srgb, var(--dsw-alias-brand-primary) 10%, transparent); color: var(--dsw-alias-brand-primary); font-size: 11px; line-height: 16px; font-weight: 600; letter-spacing: .02em; white-space: nowrap; }
.hw-readonly-dot { width: 6px; height: 6px; border-radius: 50%; background: currentColor; }

.hw-btn { display: inline-flex; align-items: center; justify-content: center; gap: 6px; height: 32px; padding: 0 12px; border: 1px solid var(--dsw-alias-border-l1); border-radius: var(--dsw-radius-md, 8px); background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-primary); font-size: 13px; line-height: 20px; font-weight: 500; white-space: nowrap; cursor: pointer; transition: background .15s ease, border-color .15s ease, opacity .15s ease; }
.hw-btn:hover:not(:disabled) { background: color-mix(in srgb, var(--dsw-alias-label-primary) 5%, var(--dsw-alias-bg-layer-1)); border-color: var(--dsw-alias-border-l2); }
.hw-btn:disabled { opacity: .55; cursor: default; }
.hw-btn-primary { background: var(--dsw-alias-brand-primary); border-color: transparent; color: var(--dsw-alias-bg-base); }
.hw-btn-primary:hover:not(:disabled) { background: color-mix(in srgb, var(--dsw-alias-brand-primary) 86%, var(--dsw-alias-label-primary)); border-color: transparent; }
.hw-btn-small { height: 28px; padding: 0 10px; font-size: 12px; }
.hw-btn .hw-spinner { width: 13px; height: 13px; border-width: 1.5px; }
.hw-spinner { display: inline-block; flex: none; width: 18px; height: 18px; border-radius: 50%; border: 2px solid color-mix(in srgb, var(--dsw-alias-label-primary) 14%, transparent); border-top-color: var(--dsw-alias-brand-primary); animation: hw-spin .9s linear infinite; }
@keyframes hw-spin { to { transform: rotate(360deg); } }

.hw-card { display: flex; flex-direction: column; gap: 12px; min-width: 0; padding: 18px; border: 1px solid var(--dsw-alias-border-l1); border-radius: var(--hw-radius); background: var(--dsw-alias-bg-layer-1); }
.hw-card-head { display: flex; align-items: flex-start; justify-content: space-between; flex-wrap: wrap; gap: 8px 12px; }
.hw-card-title { color: var(--dsw-alias-label-primary); font-size: 14px; line-height: 21px; font-weight: 600; }
.hw-card-sub { margin: 3px 0 0; color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 18px; }
.hw-card-text { margin: 0; color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 19px; }
.hw-card-foot { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px 12px; padding-top: 2px; }
.hw-foot-note { color: var(--hw-text-tertiary); font-size: 11px; line-height: 17px; }
.hw-inline-actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 2px; }
.hw-tab-body { display: flex; flex-direction: column; gap: 14px; min-width: 0; }
.hw-tabpanel { display: flex; flex-direction: column; gap: 14px; min-width: 0; }

.hw-controls { display: flex; flex-wrap: wrap; align-items: flex-end; gap: 12px 16px; padding: 14px 16px; border: 1px solid var(--dsw-alias-border-l1); border-radius: var(--hw-radius); background: var(--dsw-alias-bg-layer-1); }
.hw-field { display: flex; flex-direction: column; gap: 5px; min-width: 0; flex: 0 1 240px; }
.hw-field-grow { flex: 1 1 260px; }
.hw-field-label { color: var(--hw-text-tertiary); font-size: 11px; line-height: 16px; font-weight: 600; letter-spacing: .02em; }
.hw-select { width: 100%; height: 32px; padding: 0 10px; border: 1px solid var(--dsw-alias-border-l1); border-radius: var(--dsw-radius-md, 8px); background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-primary); font-size: 12px; line-height: 18px; text-overflow: ellipsis; }
.hw-select:disabled { opacity: .6; }
.hw-controls-meta { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 8px; flex: 1 1 100%; min-width: 0; }
.hw-meta-chip { display: inline-flex; align-items: center; max-width: 100%; height: 22px; padding: 0 8px; border-radius: 999px; background: color-mix(in srgb, var(--dsw-alias-label-primary) 5%, transparent); color: var(--hw-text-tertiary); font-size: 11px; line-height: 16px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.hw-meta-path { min-width: 0; max-width: 100%; }

.hw-tabs { display: inline-flex; flex-wrap: wrap; align-self: flex-start; gap: 2px; padding: 4px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 10px; background: var(--dsw-alias-bg-layer-1); max-width: 100%; }
.hw-tab { height: 30px; padding: 0 12px; border: 0; border-radius: 7px; background: transparent; color: var(--dsw-alias-label-secondary); font-size: 13px; line-height: 20px; font-weight: 500; white-space: nowrap; cursor: pointer; transition: background .15s ease, color .15s ease; }
.hw-tab:hover { background: color-mix(in srgb, var(--dsw-alias-label-primary) 5%, transparent); color: var(--dsw-alias-label-primary); }
.hw-tab.is-active { background: color-mix(in srgb, var(--dsw-alias-brand-primary) 12%, transparent); color: var(--dsw-alias-brand-primary); }

.hw-banner { display: flex; align-items: flex-start; gap: 8px; padding: 10px 12px; border: 1px solid color-mix(in srgb, var(--dsw-alias-state-warn-primary) 28%, var(--dsw-alias-border-l1)); border-radius: var(--dsw-radius-md, 8px); background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 8%, var(--dsw-alias-bg-layer-1)); color: var(--dsw-alias-label-primary); font-size: 12px; line-height: 18px; overflow-wrap: anywhere; }
.hw-banner-info { border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 26%, var(--dsw-alias-border-l1)); background: color-mix(in srgb, var(--dsw-alias-brand-primary) 7%, var(--dsw-alias-bg-layer-1)); }

.hw-kpi-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; }
.hw-kpi { gap: 4px; padding: 16px 18px; }
.hw-kpi-label { color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 18px; }
.hw-kpi-value { color: var(--dsw-alias-label-primary); font-size: 26px; line-height: 32px; font-weight: 600; letter-spacing: -.02em; font-variant-numeric: tabular-nums; }
.hw-kpi-note { color: var(--hw-text-tertiary); font-size: 11px; line-height: 17px; }
.hw-grid-two { display: grid; grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr); gap: 12px; align-items: stretch; }

.hw-bars { display: flex; flex-direction: column; gap: 11px; }
.hw-bar-head { display: flex; align-items: baseline; justify-content: space-between; gap: 10px; margin-bottom: 4px; color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 18px; }
.hw-bar-name { color: var(--dsw-alias-label-primary); font-weight: 500; }
.hw-bar-count { font-variant-numeric: tabular-nums; color: var(--hw-text-tertiary); }
.hw-bar-track { height: 7px; overflow: hidden; border-radius: 999px; background: color-mix(in srgb, var(--dsw-alias-label-primary) 7%, transparent); }
.hw-bar-fill { height: 100%; border-radius: inherit; background: var(--dsw-alias-brand-primary); }

.hw-facts { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px 20px; margin: 0; }
.hw-fact { min-width: 0; }
.hw-fact dt { color: var(--hw-text-tertiary); font-size: 11px; line-height: 16px; }
.hw-fact dd { margin: 2px 0 0; color: var(--dsw-alias-label-primary); font-size: 12px; line-height: 18px; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }

.hw-state-card { flex-direction: row; align-items: center; gap: 12px; padding: 18px; }
.hw-state-inline { border: 0; background: color-mix(in srgb, var(--dsw-alias-label-primary) 3%, transparent); }
.hw-state-error { border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 28%, var(--dsw-alias-border-l1)); }
.hw-state-copy { flex: 1; min-width: 0; }
.hw-state-title { color: var(--dsw-alias-label-primary); font-size: 13px; line-height: 20px; font-weight: 600; }
.hw-state-text { margin-top: 2px; color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 18px; overflow-wrap: anywhere; }
.hw-error-mark { flex: none; display: inline-flex; align-items: center; justify-content: center; width: 24px; height: 24px; border-radius: 50%; background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 15%, transparent); color: var(--dsw-alias-state-error-primary); font-size: 13px; line-height: 20px; font-weight: 700; }
.hw-inline-error { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px 12px; padding: 8px 10px; border-radius: var(--dsw-radius-md, 8px); background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 9%, transparent); color: var(--dsw-alias-state-error-primary); font-size: 12px; line-height: 18px; }
.hw-empty { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 5px; padding: 26px 14px; text-align: center; }
.hw-empty-title { color: var(--dsw-alias-label-primary); font-size: 13px; line-height: 20px; font-weight: 600; }
.hw-empty-body { max-width: 56ch; color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 19px; }
.hw-empty .hw-btn { margin-top: 6px; }
.hw-loading-row { display: flex; align-items: center; gap: 8px; padding: 18px 6px; color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 18px; }

.hw-tags { display: flex; flex-wrap: wrap; gap: 5px; min-width: 0; }
.hw-tag { display: inline-flex; align-items: center; height: 20px; padding: 0 7px; border-radius: 999px; background: color-mix(in srgb, var(--dsw-alias-label-primary) 6%, transparent); color: var(--dsw-alias-label-secondary); font-size: 11px; line-height: 16px; font-weight: 500; white-space: nowrap; max-width: 100%; overflow: hidden; text-overflow: ellipsis; }
.hw-tag-brand { background: color-mix(in srgb, var(--dsw-alias-brand-primary) 11%, transparent); color: var(--dsw-alias-brand-primary); }
.hw-tag-ok { background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 12%, transparent); color: var(--dsw-alias-state-success-primary); }
.hw-tag-warn { background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 14%, transparent); color: var(--dsw-alias-state-warn-primary); }
.hw-tag-error { background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 12%, transparent); color: var(--dsw-alias-state-error-primary); }

.hw-search-row { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; }
.hw-input { flex: 1 1 240px; min-width: 0; height: 34px; padding: 0 12px; border: 1px solid var(--dsw-alias-border-l1); border-radius: var(--dsw-radius-md, 8px); background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-primary); font-size: 13px; line-height: 20px; }
.hw-input::placeholder, .hw-textarea::placeholder { color: var(--hw-text-tertiary); }
.hw-textarea { width: 100%; min-height: 80px; padding: 9px 12px; border: 1px solid var(--dsw-alias-border-l1); border-radius: var(--dsw-radius-md, 8px); background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-primary); font-size: 13px; line-height: 20px; resize: vertical; }
.hw-textarea:disabled { opacity: .65; }
.hw-reflect-form { display: flex; flex-direction: column; gap: 8px; }
.hw-reflect-actions { display: flex; align-items: center; flex-wrap: wrap; justify-content: flex-end; gap: 8px 10px; }
.hw-reflect-actions .hw-foot-note { margin-right: auto; }

.hw-pages-layout { display: grid; grid-template-columns: minmax(220px, 300px) minmax(0, 1fr); gap: 12px; align-items: start; }
.hw-pages-list-card { padding: 14px; gap: 8px; }
.hw-list-title { color: var(--dsw-alias-label-secondary); font-size: 11px; line-height: 16px; font-weight: 600; letter-spacing: .02em; padding: 2px 4px 0; }
.hw-list-scroll { max-height: 64vh; overflow: auto; }
.hw-list { display: flex; flex-direction: column; gap: 2px; }
.hw-list-item { display: flex; flex-direction: column; gap: 2px; align-items: stretch; width: 100%; padding: 7px 10px; border: 1px solid transparent; border-radius: var(--dsw-radius-md, 8px); background: transparent; color: var(--dsw-alias-label-primary); text-align: left; cursor: pointer; }
.hw-list-item:hover { background: color-mix(in srgb, var(--dsw-alias-label-primary) 4%, transparent); }
.hw-list-item.is-active { border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 30%, transparent); background: color-mix(in srgb, var(--dsw-alias-brand-primary) 9%, transparent); }
.hw-list-name { font-size: 13px; line-height: 19px; font-weight: 500; overflow-wrap: anywhere; }
.hw-list-sub { color: var(--hw-text-tertiary); font-size: 11px; line-height: 16px; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; overflow-wrap: anywhere; }
.hw-reader { min-width: 0; }
.hw-reader-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; padding-bottom: 12px; border-bottom: 1px solid var(--dsw-alias-border-l1); }
.hw-reader-heading { min-width: 0; }
.hw-reader-title { margin: 0; font-size: 20px; line-height: 1.3; letter-spacing: -.01em; font-weight: 600; overflow-wrap: anywhere; }
.hw-reader-desc { margin: 5px 0 8px; color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 18px; overflow-wrap: anywhere; }

.hw-md { min-width: 0; color: var(--dsw-alias-label-primary); font-size: 13px; line-height: 1.7; overflow-wrap: anywhere; }
.hw-md-h { margin: 16px 0 7px; font-weight: 600; line-height: 1.35; letter-spacing: -.01em; }
.hw-md-h2 { font-size: 18px; }
.hw-md-h3 { font-size: 15px; }
.hw-md-h4 { font-size: 13px; }
.hw-md-p { margin: 0 0 10px; }
.hw-md-list { margin: 0 0 10px; padding-left: 20px; }
.hw-md-list li { margin: 2px 0; }
.hw-md-quote { margin: 0 0 10px; padding: 2px 0 2px 12px; border-left: 3px solid color-mix(in srgb, var(--dsw-alias-brand-primary) 40%, transparent); color: var(--dsw-alias-label-secondary); }
.hw-md-quote p { margin: 3px 0; }
.hw-md-hr { border: 0; border-top: 1px solid var(--dsw-alias-border-l1); margin: 14px 0; }
.hw-md-pre { margin: 0 0 11px; padding: 11px 12px; overflow: auto; border-radius: var(--dsw-radius-md, 8px); background: color-mix(in srgb, var(--dsw-alias-label-primary) 5%, transparent); font-size: 12px; line-height: 1.6; }
.hw-md code, .hw-inline-code { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace; font-size: 12px; }
.hw-inline-code { padding: 1px 5px; border-radius: 4px; background: color-mix(in srgb, var(--dsw-alias-label-primary) 6%, transparent); }
.hw-md a { color: var(--dsw-alias-brand-primary); text-decoration: underline; text-underline-offset: 2px; overflow-wrap: anywhere; }
.hw-pages-reader, .hw-reader .hw-md { padding-top: 4px; }
.hw-page-ref { display: inline-flex; align-items: center; gap: 3px; height: 22px; padding: 0 8px; margin: 0 2px; border: 1px solid color-mix(in srgb, var(--dsw-alias-brand-primary) 26%, transparent); border-radius: 999px; background: color-mix(in srgb, var(--dsw-alias-brand-primary) 8%, transparent); color: var(--dsw-alias-brand-primary); font-size: 11px; line-height: 16px; font-weight: 500; cursor: pointer; vertical-align: baseline; }
.hw-page-ref:hover { background: color-mix(in srgb, var(--dsw-alias-brand-primary) 14%, transparent); }
.hw-md-table-wrap { margin: 0 0 11px; overflow-x: auto; }
.hw-md-table { width: 100%; border-collapse: collapse; font-size: 12px; }
.hw-md-table th, .hw-md-table td { padding: 6px 10px 6px 0; border-bottom: 1px solid var(--dsw-alias-border-l1); text-align: left; vertical-align: top; }
.hw-md-table th { color: var(--dsw-alias-label-secondary); font-weight: 600; }
.hw-md-empty { color: var(--hw-text-tertiary); font-size: 12px; padding: 8px 0; }

.hw-results { display: flex; flex-direction: column; gap: 10px; }
.hw-results-head { color: var(--dsw-alias-label-secondary); font-size: 11px; line-height: 16px; font-weight: 600; letter-spacing: .02em; }
.hw-memory { display: flex; flex-direction: column; gap: 6px; padding: 12px 14px; border: 1px solid var(--dsw-alias-border-l1); border-radius: var(--dsw-radius-md, 8px); background: var(--dsw-alias-bg-base); }
.hw-memory-head { display: flex; align-items: center; flex-wrap: wrap; gap: 6px 10px; }
.hw-memory-meta { color: var(--hw-text-tertiary); font-size: 11px; line-height: 16px; font-variant-numeric: tabular-nums; }
.hw-memory-text { color: var(--dsw-alias-label-primary); font-size: 13px; line-height: 1.65; white-space: pre-wrap; overflow-wrap: anywhere; }
.hw-memory-intro { display: flex; flex-direction: column; gap: 4px; }
.hw-suggestions { display: flex; align-items: center; flex-wrap: wrap; gap: 6px 8px; justify-content: center; }
.hw-suggestions-label { color: var(--hw-text-tertiary); font-size: 11px; line-height: 16px; }
.hw-chip-btn { height: 26px; padding: 0 10px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 999px; background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 18px; cursor: pointer; }
.hw-chip-btn:hover { color: var(--dsw-alias-label-primary); border-color: var(--dsw-alias-border-l2); }

.hw-table-wrap { overflow-x: auto; }
.hw-table { width: 100%; border-collapse: collapse; font-size: 12px; line-height: 18px; }
.hw-table th { padding: 0 12px 7px 0; border-bottom: 1px solid var(--dsw-alias-border-l1); color: var(--hw-text-tertiary); font-size: 11px; line-height: 16px; font-weight: 500; text-align: left; white-space: nowrap; }
.hw-table td { padding: 9px 12px 9px 0; border-bottom: 1px solid var(--dsw-alias-border-l1); color: var(--dsw-alias-label-secondary); vertical-align: top; }
.hw-table tr:last-child td { border-bottom: 0; }
.hw-mono { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace; font-size: 11px; line-height: 17px; }
.hw-cell-id { color: var(--dsw-alias-label-primary); max-width: 320px; overflow-wrap: anywhere; }
.hw-nowrap { white-space: nowrap; font-variant-numeric: tabular-nums; }
.hw-num { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
.hw-op-type-main { color: var(--dsw-alias-label-primary); font-size: 12px; line-height: 18px; font-weight: 500; overflow-wrap: anywhere; }
.hw-op-type { margin-top: 2px; color: var(--hw-text-tertiary); font-size: 11px; line-height: 16px; overflow-wrap: anywhere; }
.hw-op-error { color: var(--dsw-alias-state-error-primary); max-width: 280px; overflow-wrap: anywhere; }
.hw-op-muted { color: var(--hw-text-tertiary); max-width: 280px; overflow-wrap: anywhere; }

.hw-answer { display: flex; flex-direction: column; gap: 8px; padding-top: 2px; }
.hw-answer-question { color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 18px; overflow-wrap: anywhere; }
.hw-answer-head { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px; }
.hw-answer-title { color: var(--dsw-alias-label-secondary); font-size: 11px; line-height: 16px; font-weight: 600; letter-spacing: .02em; }
.hw-answer-text { color: var(--dsw-alias-label-primary); font-size: 14px; line-height: 1.7; white-space: pre-wrap; overflow-wrap: anywhere; }
.hw-answer-sources { display: flex; flex-direction: column; gap: 5px; padding-top: 4px; border-top: 1px solid var(--dsw-alias-border-l1); }
.hw-based-on { margin: 0; max-height: 240px; overflow: auto; padding: 10px 12px; border-radius: var(--dsw-radius-md, 8px); background: color-mix(in srgb, var(--dsw-alias-label-primary) 5%, transparent); color: var(--dsw-alias-label-secondary); font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace; font-size: 11px; line-height: 1.55; white-space: pre-wrap; overflow-wrap: anywhere; }

.hw-footer { padding: 2px 2px 12px; color: var(--hw-text-tertiary); font-size: 11px; line-height: 17px; }

@media (max-width: 900px) {
  .hw-kpi-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .hw-grid-two { grid-template-columns: minmax(0, 1fr); }
  .hw-pages-layout { grid-template-columns: minmax(0, 1fr); }
  .hw-list-scroll { max-height: 260px; }
  .hw-facts { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
@media (max-width: 560px) {
  .hw-content { padding-inline: 18px; gap: 12px; }
  .hw-header { padding-top: 20px; }
  .hw-title { font-size: 24px; }
  .hw-kpi-grid { grid-template-columns: minmax(0, 1fr); }
  .hw-facts { grid-template-columns: minmax(0, 1fr); }
  .hw-field, .hw-field-grow { flex: 1 1 100%; }
  .hw-controls { padding: 12px; }
  .hw-tabs { width: 100%; }
  .hw-tab { flex: 1 1 auto; padding: 0 9px; }
  .hw-card { padding: 14px; }
  .hw-reflect-actions .hw-foot-note { flex: 1 1 100%; }
  .hw-reader-head { flex-direction: column; }
  .hw-reader-head .hw-btn { align-self: flex-start; }
}
@media (prefers-reduced-motion: reduce) {
  .hw-page *, .hw-page *::before, .hw-page *::after { animation-duration: .001ms !important; animation-iteration-count: 1 !important; transition-duration: .001ms !important; scroll-behavior: auto !important; }
}
`

    return { inject: ['slots', 'locale'], apply }
  },
})
