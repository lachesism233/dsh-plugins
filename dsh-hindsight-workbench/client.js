window.__ModuleLoader__.load({
  id: '@local/dsh-hindsight-workbench',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useState, useEffect, useRef, useMemo } = React
    const Fragment = React.Fragment

    const NS = 'hindsightWorkbench'
    const PANEL_ID = 'hindsight-workbench'
    const API = '/dsh-hindsight-workbench'
    const VIEWS = ['overview', 'memories', 'pages', 'docs', 'ask']
    const NAV = [
      { id: 'overview', icon: 'overview', label: 'nav.overview' },
      { id: 'memories', icon: 'memories', label: 'nav.memories' },
      { id: 'pages', icon: 'pages', label: 'nav.pages' },
      { id: 'docs', icon: 'docs', label: 'nav.docs' },
      { id: 'ask', icon: 'ask', label: 'nav.ask' },
    ]
    const STORAGE = {
      workspace: 'dsh.hindsightWorkbench.workspace.v1',
      bank: 'dsh.hindsightWorkbench.bank.v1',
      tab: 'dsh.hindsightWorkbench.tab.v1',
      live: 'dsh.hindsightWorkbench.live.v1',
    }
    const EMPTY = []
    const AUX_TTL_MS = 30000
    const LIVE_INTERVAL_MS = 5000

    const zh = {
      panel: 'Hindsight 记忆',
      brandTag: '记忆观测台',
      'nav.overview': '概览',
      'nav.memories': '记忆',
      'nav.pages': 'Pages',
      'nav.docs': '文档',
      'nav.ask': '提问',
      'nav.aria': '主导航',
      'crumb.overview': 'Hindsight · 记忆观测台',
      'crumb.bank': '记忆库 · {bank}',
      'crumb.pages': 'Pages · {name}',
      'bank.label': '记忆库',
      'bank.placeholder': '记忆库',
      'bank.aria': '切换记忆库',
      'bank.option': '{bank} · {n} 节点',
      'unit.nodes': '{n} 节点',
      'live.on': '实时 · 5s',
      'live.off': '已暂停',
      'live.title': '自动刷新开关（概览页）',
      refresh: '刷新',
      'workspace.label': '工作区',
      'status.connecting': '正在连接…',
      'status.healthy': '服务健康',
      'status.unhealthy': '服务异常',
      'status.connected': '已连接',
      'status.failed': '连接失败 · {message}',
      retry: '重试',
      'banner.disabled.disabled': 'Hindsight 在此工作区已停用；仍可在上方切换记忆库浏览。',
      'banner.disabled.opt-in-only': '此工作区不在 optInPaths 中，自动记忆未启用；仍可在上方切换记忆库浏览。',
      'banner.disabled.not-git-repo': '此工作区不是 Git 仓库（requireGitRepo），自动记忆未启用；仍可在上方切换记忆库浏览。',
      'banner.disabled.missing-token': '尚未配置 Hindsight API Token，暂时无法读取记忆库与记忆。请检查 ~/.hindsight/coding-agent.json 或环境变量。',
      'banner.disabled.generic': 'Hindsight 在此工作区未启用自动记忆。',
      'banner.configMissing': '未找到 Hindsight 配置文件，当前使用环境变量中的连接设置。',
      'banner.warnings': '配置提示：{message}',
      'missingToken.title': '无法读取 Hindsight 记忆',
      'missingToken.body': '尚未配置 Hindsight API Token。请检查 ~/.hindsight/coding-agent.json 或环境变量，然后点击重试。',
      'time.justNow': '刚刚',
      'time.minutes': '{n} 分钟前',
      'time.hours': '{n} 小时前',
      'time.yesterday': '昨天 {time}',
      'time.days': '{n} 天前',
      'fact.world': '世界',
      'fact.experience': '经历',
      'fact.observation': '观察',
      'fact.unknown': '记忆',
      'link.temporal': '时间',
      'link.entity': '实体',
      'link.semantic': '语义',
      'link.caused_by': '因果',
      'overview.eyebrow': 'Hindsight · 记忆观测台',
      'overview.title': '概览',
      'overview.lede': '长期记忆服务的全景：规模、活跃度，以及每个记忆库的构成。',
      'overview.currentBank': '当前记忆库',
      'overview.lastWrite': '上次写入 {time}',
      'overview.lastConsolidated': '上次整理 {time}',
      'overview.stat.nodes': '记忆节点',
      'overview.stat.links': '关联',
      'overview.stat.docs': '文档',
      'overview.stat.pages': 'Pages',
      'overview.flag.pendingOps': '待处理操作 {n}',
      'overview.flag.failedOps': '失败操作 {n}',
      'overview.flag.pendingConsolidation': '待整理',
      'overview.flag.failedConsolidation': '整理失败',
      'overview.flag.clean': '队列干净',
      'overview.section.activity': '构成与活跃',
      'overview.composition.memoryTypes': '记忆类型',
      'overview.composition.nodeCount': '{n} 节点',
      'overview.composition.linkTypes': '关联类型',
      'overview.chart.title': '近 7 天新增',
      'overview.chart.stackNote': '按类型堆叠',
      'overview.chart.total': '7 天共 {n} 条',
      'overview.chart.emptyTitle': '暂无数据',
      'overview.chart.emptyBody': '还没有可绘制的统计。',
      'overview.chart.aria': '近 7 天新增记忆（共 {n} 条），按类型堆叠',
      'overview.chart.daily': '每日明细',
      'overview.chart.date': '日期',
      'overview.chart.totalCol': '合计',
      'overview.chart.today': '今天',
      'overview.recent': '最近记忆',
      'overview.all': '全部 →',
      'overview.allBanks': '所有记忆库',
      'overview.banksCount': '{n} 个',
      'overview.bankDocs': '文档 {n}',
      'overview.bankPages': 'Pages {n}',
      'overview.noBanksTitle': '还没有记忆库',
      'overview.noBanksBody': '先往 Hindsight 里写入一条记忆，这里就有数据了。',
      'overview.noRecent': '还没有记忆条目',
      'overview.loadFailed': '加载失败：{message}',
      'overview.refreshFailed': '刷新失败（下面显示的是上一份数据）：{message}',
      'overview.timeseriesFailed': '统计加载失败：{message}',
      'overview.recentFailed': '最近记忆加载失败：{message}',
      'overview.updatedAt': '更新于 {time}',
      'overview.version': '版本 v{version}',
      'overview.versionUnknown': '版本 —',
      'memories.title': '记忆',
      'memories.lede': '浏览这个记忆库里的记忆条目，或用语义回忆按相关度检索。',
      'memories.searchPlaceholder': '搜索记忆内容…',
      'memories.recallPlaceholder': '用一句话描述你想回忆什么…',
      'memories.searchAria': '搜索记忆',
      'memories.modeBrowse': '浏览',
      'memories.modeRecall': '语义回忆',
      'memories.modeAria': '搜索方式',
      'memories.recallButton': '回忆',
      'memories.loading': '加载中…',
      'memories.loadFailed': '加载失败',
      'memories.listFailed': '记忆列表加载失败：{message}',
      'memories.recallFailed': '语义回忆失败：{message}',
      'memories.recallWaiting': '正在按语义回忆…',
      'memories.recallIdle': '语义回忆 · 按相关度返回',
      'memories.recallResult': '语义回忆 “{q}” · 找到 {n} 条',
      'memories.recallLoadingLine': '语义回忆中…',
      'memories.recallEmptyTitle': '输入一句话，把相关记忆回忆出来',
      'memories.recallEmptyBody': '语义回忆会按相关度排序返回这个记忆库里的条目。',
      'memories.recallNoResultsTitle': '没有相关记忆',
      'memories.recallNoResultsBody': '换一种说法试试。',
      'memories.recallHint': '先输入要回忆的内容',
      'memories.emptyTitle': '还没有记忆',
      'memories.emptyBody': '一旦有对话写入，这里就会出现条目。',
      'memories.emptyLine': '这个记忆库还没有记忆',
      'memories.noMatchTitle': '没找到 “{q}”',
      'memories.noMatchBody': '换个关键词，或切到「语义回忆」。',
      'memories.noMatchLine': '没有匹配的记忆',
      'memories.count': '共 {n} 条',
      'memories.searchCount': '搜索 “{q}” · {n} 条',
      'memories.loadMore': '加载更多',
      'memories.loadingMore': '加载中…',
      'memories.loadMoreFailed': '加载更多失败：{message}',
      'memory.noText': '（无文本）',
      'memory.id': '记忆 ID',
      'memory.mentionedAt': '提及时间',
      'memory.occurredAt': '发生时间',
      'memory.context': '上下文',
      'memory.document': '文档',
      'memory.tags': '标签',
      'memory.proof': '印证',
      'memory.source': '来源',
      'memory.proofCount': '印证 ×{n}',
      'memory.relevance': '相关度 {score}',
      'memory.sourceValue': '{n} 条 · {ids}',
      'pages.title': 'Pages',
      'pages.lede': '由记忆建模（mental model）定期从全库记忆里提炼出的整页摘要。',
      'pages.stale': '待刷新',
      'pages.updated': '更新 {time}',
      'pages.summary': '页摘要',
      'pages.fresh': '最新',
      'pages.newMemories': '有新记忆 · 待刷新',
      'pages.byModel': '由模型从记忆提炼',
      'pages.prompt': '生成提示词',
      'pages.emptyTitle': '这个记忆库还没有 Pages',
      'pages.emptyBody': 'Pages 由记忆建模（mental model）定期把全库记忆提炼成整页摘要；这个库还没有配置任何页面。',
      'pages.treeFailed': 'Pages 加载失败：{message}',
      'pages.pageFailed': '页面加载失败：{message}',
      'pages.updatedLine': '更新 {time} · {rel}',
      'pages.targetMissing': '未找到 Page “{id}”（可能已删除或不在当前记忆库）。',
      'docs.title': '文档',
      'docs.lede': '每次 retain 写入的原始文档，以及它们被拆成了多少条记忆。',
      'docs.searchPlaceholder': '搜索文档…',
      'docs.searchAria': '搜索文档',
      'docs.loading': '加载中…',
      'docs.loadFailed': '加载失败',
      'docs.listFailed': '文档加载失败：{message}',
      'docs.emptyTitle': '还没有文档',
      'docs.emptyBody': '每次写入（retain）都会产生一份原始文档。',
      'docs.emptyLine': '这个记忆库还没有文档',
      'docs.noMatchTitle': '没找到 “{q}”',
      'docs.noMatchBody': '换个关键词试试。',
      'docs.noMatchLine': '没有匹配的文档',
      'docs.count': '{n} 份',
      'docs.searchCount': '搜索 “{q}” · {n} 份',
      'docs.memories': '{n} 条记忆',
      'docs.chars': '{n} 字符',
      'docs.noContext': '（无上下文）',
      'docs.loadMore': '加载更多',
      'docs.loadingMore': '加载中…',
      'docs.loadMoreFailed': '加载更多失败：{message}',
      'ask.title': '提问',
      'ask.lede': '让模型把这个记忆库通读一遍再回答。通常要 15–60 秒，最长 300 秒。',
      'ask.placeholder': '比如：我最近在忙什么？',
      'ask.aria': '问题',
      'ask.submit': '提问',
      'ask.submitting': '提问中…',
      'ask.hint': '回答只依据这个记忆库里的记忆；没有依据时会直接说不知道。',
      'ask.suggest1': '我最近在忙什么？',
      'ask.suggest2': '有哪些没做完的事？',
      'ask.suggest3': '我的偏好和约定有哪些？',
      'ask.waiting': '正在翻阅记忆…',
      'ask.cancel': '取消',
      'ask.cancelled': '已取消这次提问。',
      'ask.abstained': '记忆里没有依据',
      'ask.basis': '依据',
      'ask.statusBusy': '正在翻阅记忆…',
      'ask.statusDone': '回答已生成',
      'bankSource.mapPathToBank': 'mapPathToBank 命中',
      'bankSource.bankId': '静态 bankId',
      'bankSource.template': '模板解析',
      'bankSource.none': '未解析',
      'bankSource.manual': '手动选择',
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
    }

    const en = {
      panel: 'Hindsight memory',
      brandTag: 'Memory observatory',
      'nav.overview': 'Overview',
      'nav.memories': 'Memories',
      'nav.pages': 'Pages',
      'nav.docs': 'Documents',
      'nav.ask': 'Ask',
      'nav.aria': 'Primary navigation',
      'crumb.overview': 'Hindsight · Memory observatory',
      'crumb.bank': 'Bank · {bank}',
      'crumb.pages': 'Pages · {name}',
      'bank.label': 'Memory bank',
      'bank.placeholder': 'Memory bank',
      'bank.aria': 'Switch memory bank',
      'bank.option': '{bank} · {n} nodes',
      'unit.nodes': '{n} nodes',
      'live.on': 'Live · 5s',
      'live.off': 'Paused',
      'live.title': 'Auto-refresh (overview only)',
      refresh: 'Refresh',
      'workspace.label': 'Workspace',
      'status.connecting': 'Connecting…',
      'status.healthy': 'Service healthy',
      'status.unhealthy': 'Service unhealthy',
      'status.connected': 'Connected',
      'status.failed': 'Connection failed · {message}',
      retry: 'Retry',
      'banner.disabled.disabled': 'Hindsight is disabled for this workspace; you can still pick a bank above.',
      'banner.disabled.opt-in-only': 'This workspace is not in optInPaths; automatic memory is off, but you can still browse any bank above.',
      'banner.disabled.not-git-repo': 'This workspace is not a git repository (requireGitRepo); automatic memory is off, but you can still browse any bank above.',
      'banner.disabled.missing-token': 'No Hindsight API token is configured, so banks and memories cannot be read yet. Check ~/.hindsight/coding-agent.json or environment variables.',
      'banner.disabled.generic': 'Automatic Hindsight memory is off for this workspace.',
      'banner.configMissing': 'No Hindsight config file was found; connection settings come from environment variables.',
      'banner.warnings': 'Config note: {message}',
      'missingToken.title': 'Cannot read Hindsight memory',
      'missingToken.body': 'No Hindsight API token is configured. Check ~/.hindsight/coding-agent.json or environment variables, then retry.',
      'time.justNow': 'just now',
      'time.minutes': '{n}m ago',
      'time.hours': '{n}h ago',
      'time.yesterday': 'yesterday {time}',
      'time.days': '{n}d ago',
      'fact.world': 'World',
      'fact.experience': 'Experience',
      'fact.observation': 'Observation',
      'fact.unknown': 'Memory',
      'link.temporal': 'Temporal',
      'link.entity': 'Entity',
      'link.semantic': 'Semantic',
      'link.caused_by': 'Causal',
      'overview.eyebrow': 'Hindsight · Memory observatory',
      'overview.title': 'Overview',
      'overview.lede': 'A full view of long-term memory: scale, activity, and the composition of each bank.',
      'overview.currentBank': 'Current bank',
      'overview.lastWrite': 'Last write {time}',
      'overview.lastConsolidated': 'Last consolidated {time}',
      'overview.stat.nodes': 'Memory nodes',
      'overview.stat.links': 'Links',
      'overview.stat.docs': 'Documents',
      'overview.stat.pages': 'Pages',
      'overview.flag.pendingOps': 'Pending operations {n}',
      'overview.flag.failedOps': 'Failed operations {n}',
      'overview.flag.pendingConsolidation': 'Pending consolidation',
      'overview.flag.failedConsolidation': 'Consolidation failed',
      'overview.flag.clean': 'Queue clean',
      'overview.section.activity': 'Composition & activity',
      'overview.composition.memoryTypes': 'Memory types',
      'overview.composition.nodeCount': '{n} nodes',
      'overview.composition.linkTypes': 'Link types',
      'overview.chart.title': 'Added in last 7 days',
      'overview.chart.stackNote': 'Stacked by type',
      'overview.chart.total': '{n} in 7 days',
      'overview.chart.emptyTitle': 'No data yet',
      'overview.chart.emptyBody': 'There are no statistics to plot yet.',
      'overview.chart.aria': 'New memories in the last 7 days (total {n}), stacked by type',
      'overview.chart.daily': 'Daily breakdown',
      'overview.chart.date': 'Date',
      'overview.chart.totalCol': 'Total',
      'overview.chart.today': 'Today',
      'overview.recent': 'Recent memories',
      'overview.all': 'All →',
      'overview.allBanks': 'All memory banks',
      'overview.banksCount': '{n}',
      'overview.bankDocs': 'Docs {n}',
      'overview.bankPages': 'Pages {n}',
      'overview.noBanksTitle': 'No memory bank yet',
      'overview.noBanksBody': 'Write a memory into Hindsight and it will show up here.',
      'overview.noRecent': 'No memory entries yet',
      'overview.loadFailed': 'Load failed: {message}',
      'overview.refreshFailed': 'Refresh failed (showing the previous data): {message}',
      'overview.timeseriesFailed': 'Statistics failed to load: {message}',
      'overview.recentFailed': 'Recent memories failed to load: {message}',
      'overview.updatedAt': 'Updated {time}',
      'overview.version': 'Version v{version}',
      'overview.versionUnknown': 'Version —',
      'memories.title': 'Memories',
      'memories.lede': 'Browse the entries in this memory bank, or recall them by meaning.',
      'memories.searchPlaceholder': 'Search memory content…',
      'memories.recallPlaceholder': 'Describe what you want to recall…',
      'memories.searchAria': 'Search memories',
      'memories.modeBrowse': 'Browse',
      'memories.modeRecall': 'Semantic recall',
      'memories.modeAria': 'Search mode',
      'memories.recallButton': 'Recall',
      'memories.loading': 'Loading…',
      'memories.loadFailed': 'Load failed',
      'memories.listFailed': 'Memory list failed to load: {message}',
      'memories.recallFailed': 'Semantic recall failed: {message}',
      'memories.recallWaiting': 'Recalling by meaning…',
      'memories.recallIdle': 'Semantic recall · returned by relevance',
      'memories.recallResult': 'Semantic recall “{q}” · {n} found',
      'memories.recallLoadingLine': 'Recalling by meaning…',
      'memories.recallEmptyTitle': 'Describe a memory to recall it',
      'memories.recallEmptyBody': 'Semantic recall returns entries from this bank ranked by relevance.',
      'memories.recallNoResultsTitle': 'No related memories',
      'memories.recallNoResultsBody': 'Try saying it another way.',
      'memories.recallHint': 'Enter something to recall first',
      'memories.emptyTitle': 'No memories yet',
      'memories.emptyBody': 'Entries will appear here as soon as a conversation is written in.',
      'memories.emptyLine': 'This bank has no memories yet',
      'memories.noMatchTitle': 'Nothing matched “{q}”',
      'memories.noMatchBody': 'Try another keyword, or switch to “Semantic recall”.',
      'memories.noMatchLine': 'No matching memories',
      'memories.count': '{n} entries',
      'memories.searchCount': 'Search “{q}” · {n} entries',
      'memories.loadMore': 'Load more',
      'memories.loadingMore': 'Loading…',
      'memories.loadMoreFailed': 'Load more failed: {message}',
      'memory.noText': '(no text)',
      'memory.id': 'Memory ID',
      'memory.mentionedAt': 'Mentioned',
      'memory.occurredAt': 'Occurred',
      'memory.context': 'Context',
      'memory.document': 'Document',
      'memory.tags': 'Tags',
      'memory.proof': 'Proof',
      'memory.source': 'Source',
      'memory.proofCount': 'Proof ×{n}',
      'memory.relevance': 'Relevance {score}',
      'memory.sourceValue': '{n} source(s) · {ids}',
      'pages.title': 'Pages',
      'pages.lede': 'Full-page summaries periodically distilled from memory across the bank by mental models.',
      'pages.stale': 'Stale',
      'pages.updated': 'Updated {time}',
      'pages.summary': 'Page summary',
      'pages.fresh': 'Up to date',
      'pages.newMemories': 'New memories · refresh pending',
      'pages.byModel': 'Distilled from memory by a model',
      'pages.prompt': 'Generation prompt',
      'pages.emptyTitle': 'This bank has no Pages yet',
      'pages.emptyBody': 'Pages are periodically distilled from memory across the bank by mental models; no page has been configured in this bank yet.',
      'pages.treeFailed': 'Pages failed to load: {message}',
      'pages.pageFailed': 'Page failed to load: {message}',
      'pages.updatedLine': 'Updated {time} · {rel}',
      'pages.targetMissing': 'Page “{id}” was not found (it may have been deleted or belong to another bank).',
      'docs.title': 'Documents',
      'docs.lede': 'Raw documents written by retain, and how many memories each one became.',
      'docs.searchPlaceholder': 'Search documents…',
      'docs.searchAria': 'Search documents',
      'docs.loading': 'Loading…',
      'docs.loadFailed': 'Load failed',
      'docs.listFailed': 'Documents failed to load: {message}',
      'docs.emptyTitle': 'No documents yet',
      'docs.emptyBody': 'Every retain writes a raw document.',
      'docs.emptyLine': 'This bank has no documents yet',
      'docs.noMatchTitle': 'Nothing matched “{q}”',
      'docs.noMatchBody': 'Try another keyword.',
      'docs.noMatchLine': 'No matching documents',
      'docs.count': '{n} documents',
      'docs.searchCount': 'Search “{q}” · {n} documents',
      'docs.memories': '{n} memories',
      'docs.chars': '{n} chars',
      'docs.noContext': '(no context)',
      'docs.loadMore': 'Load more',
      'docs.loadingMore': 'Loading…',
      'docs.loadMoreFailed': 'Load more failed: {message}',
      'ask.title': 'Ask',
      'ask.lede': 'Let the model read through this memory bank before answering. Usually 15–60 seconds, up to 300 seconds.',
      'ask.placeholder': 'For example: what have I been working on?',
      'ask.aria': 'Question',
      'ask.submit': 'Ask',
      'ask.submitting': 'Asking…',
      'ask.hint': 'Answers rely only on memories in this bank; if evidence is missing, it will say so.',
      'ask.suggest1': 'What have I been working on?',
      'ask.suggest2': 'What is still unfinished?',
      'ask.suggest3': 'What are my preferences and conventions?',
      'ask.waiting': 'Reading memory…',
      'ask.cancel': 'Cancel',
      'ask.cancelled': 'This question was cancelled.',
      'ask.abstained': 'No supporting memory',
      'ask.basis': 'Based on',
      'ask.statusBusy': 'Reading memory…',
      'ask.statusDone': 'Answer ready',
      'bankSource.mapPathToBank': 'mapPathToBank match',
      'bankSource.bankId': 'Static bankId',
      'bankSource.template': 'Template',
      'bankSource.none': 'Not resolved',
      'bankSource.manual': 'Manual',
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
      try { return window.localStorage.getItem(key) } catch { return null }
    }
    function safeSet(key, value) {
      try { window.localStorage.setItem(key, value) } catch {}
    }
    function safeRemove(key) {
      try { window.localStorage.removeItem(key) } catch {}
    }

    function pad2(n) {
      return (n < 10 ? '0' : '') + n
    }

    function parseISO(value) {
      if (value === null || value === undefined || value === '') return null
      if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value
      if (typeof value === 'number') {
        const fromNumber = new Date(value)
        return Number.isNaN(fromNumber.getTime()) ? null : fromNumber
      }
      const text = String(value).trim().replace(/(\.\d{3})\d+/, '$1').replace(' ', 'T')
      const date = new Date(text)
      return Number.isNaN(date.getTime()) ? null : date
    }

    function fmtShort(value) {
      const d = parseISO(value)
      if (!d) return '—'
      return pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()) + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes())
    }

    function relTime(value, t) {
      const d = parseISO(value)
      if (!d) return '—'
      const diff = (Date.now() - d.getTime()) / 1000
      if (diff < 0) return fmtShort(value)
      if (diff < 45) return t('time.justNow')
      if (diff < 3600) return t('time.minutes', { n: Math.max(1, Math.round(diff / 60)) })
      if (diff < 86400) return t('time.hours', { n: Math.round(diff / 3600) })
      if (diff < 86400 * 2) return t('time.yesterday', { time: pad2(d.getHours()) + ':' + pad2(d.getMinutes()) })
      if (diff < 86400 * 7) return t('time.days', { n: Math.round(diff / 86400) })
      return pad2(d.getMonth() + 1) + '-' + pad2(d.getDate())
    }

    const intl = new Intl.NumberFormat('en-US')
    function fmtInt(n) {
      return intl.format(Number(n) || 0)
    }

    function isSameDay(a, b) {
      return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate()
    }

    function isAbort(error) {
      return Boolean(error && (error.name === 'AbortError' || error.code === 'aborted'))
    }

    function factTypeInfo(type, t) {
      if (type === 'world' || type === 'experience' || type === 'observation') {
        return { key: type, name: t('fact.' + type), cls: 'hd-' + type }
      }
      return { key: type || 'unknown', name: type ? String(type) : t('fact.unknown'), cls: 'hd-observation' }
    }

    function scoreOf(m) {
      if (!m || !m.scores || typeof m.scores !== 'object') return null
      const value = m.scores.final
      return typeof value === 'number' && Number.isFinite(value) ? value : null
    }

    /* ── icons ─────────────────────────────────────────────────── */
    const ICON_DEFS = {
      overview: [
        ['rect', { x: 3, y: 3, width: 7, height: 7, rx: 1 }],
        ['rect', { x: 14, y: 3, width: 7, height: 7, rx: 1 }],
        ['rect', { x: 14, y: 14, width: 7, height: 7, rx: 1 }],
        ['rect', { x: 3, y: 14, width: 7, height: 7, rx: 1 }],
      ],
      memories: [
        ['path', { d: 'M2 4h6a4 4 0 0 1 4 4v13a3 3 0 0 0-3-3H2z' }],
        ['path', { d: 'M22 4h-6a4 4 0 0 0-4 4v13a3 3 0 0 0 3-3h7z' }],
      ],
      pages: [
        ['path', { d: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z' }],
        ['polyline', { points: '14 2 14 8 20 8' }],
        ['line', { x1: 8, y1: 13, x2: 16, y2: 13 }],
        ['line', { x1: 8, y1: 17, x2: 14, y2: 17 }],
      ],
      docs: [
        ['path', { d: 'M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z' }],
      ],
      ask: [
        ['path', { d: 'M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z' }],
      ],
      search: [
        ['circle', { cx: 11, cy: 11, r: 8 }],
        ['line', { x1: 21, y1: 21, x2: 16.65, y2: 16.65 }],
      ],
      refresh: [
        ['polyline', { points: '23 4 23 10 17 10' }],
        ['polyline', { points: '1 20 1 14 7 14' }],
        ['path', { d: 'M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15' }],
      ],
    }

    function Icon(props) {
      const size = props.size || 18
      const defs = ICON_DEFS[props.name] || []
      return h('svg', {
        viewBox: '0 0 24 24', width: size, height: size, fill: 'none', stroke: 'currentColor',
        strokeWidth: 1.7, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true,
      }, defs.map((def, index) => h(def[0], { key: index, ...def[1] })))
    }

    function BrandMark() {
      return h('svg', { className: 'hd-brand-mark', viewBox: '0 0 32 32', fill: 'none', 'aria-hidden': true },
        h('circle', { cx: 16, cy: 16, r: 13, stroke: 'currentColor', strokeWidth: 1.7 }),
        h('path', { d: 'M16 3a13 13 0 0 1 0 26z', fill: 'currentColor' }))
    }

    /* ── API helpers ───────────────────────────────────────────── */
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
      try { data = await response.json() } catch {}
      if (!response.ok || !data || data.ok !== true) {
        const info = data && typeof data === 'object' && data.error && typeof data.error === 'object' ? data.error : {}
        throw new ApiError(info.code || 'error', info.message || ('HTTP ' + response.status), response.status)
      }
      return data
    }

    function queryString(params) {
      const query = new URLSearchParams()
      if (params) {
        for (const [key, value] of Object.entries(params)) {
          if (value !== undefined && value !== null && value !== '') query.set(key, String(value))
        }
      }
      const text = query.toString()
      return text ? '?' + text : ''
    }

    async function apiGet(path, params, signal) {
      let response
      try {
        response = await fetch(API + path + queryString(params), {
          method: 'GET', credentials: 'same-origin', cache: 'no-store',
          headers: { Accept: 'application/json' }, signal,
        })
      } catch (error) {
        if (isAbort(error)) throw error
        throw new ApiError('network', error && error.message ? error.message : 'network', 0)
      }
      return parseResponse(response)
    }

    async function apiPost(path, body, signal) {
      let response
      try {
        response = await fetch(API + path, {
          method: 'POST', credentials: 'same-origin', cache: 'no-store',
          headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
          body: JSON.stringify(body || {}), signal,
        })
      } catch (error) {
        if (isAbort(error)) throw error
        throw new ApiError('network', error && error.message ? error.message : 'network', 0)
      }
      return parseResponse(response)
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

    function shortText(value, max) {
      const text = String(value || '')
      return text.length > max ? text.slice(0, max) : text
    }

    /* ── safe markdown rendering (React elements only) ─────────── */
    function safeUrl(value) {
      if (typeof value !== 'string' || !value) return null
      try {
        const base = typeof window !== 'undefined' && window.location ? window.location.href : 'http://localhost/'
        const url = new URL(value, base)
        if (url.protocol === 'http:' || url.protocol === 'https:' || url.protocol === 'mailto:') return url.href
      } catch {}
      return null
    }

    function renderInline(text, opts, baseKey) {
      const source = String(text === null || text === undefined ? '' : text)
      const out = []
      let buffer = ''
      let i = 0
      let n = 0
      const key = (suffix) => baseKey + '-' + (n++) + suffix
      const flush = () => {
        if (buffer) { out.push(buffer); buffer = '' }
      }
      while (i < source.length) {
        const ch = source[i]
        if (ch === '`') {
          const j = source.indexOf('`', i + 1)
          if (j > i) {
            flush()
            out.push(h('code', { key: key('c') }, source.slice(i + 1, j)))
            i = j + 1
            continue
          }
        }
        if (ch === '*' && source[i + 1] === '*') {
          const j = source.indexOf('**', i + 2)
          if (j > i + 2) {
            flush()
            out.push(h('strong', { key: key('b') }, renderInline(source.slice(i + 2, j), opts, key('bi'))))
            i = j + 2
            continue
          }
        }
        if (ch === '*') {
          const j = source.indexOf('*', i + 1)
          if (j > i + 1) {
            flush()
            out.push(h('em', { key: key('i') }, renderInline(source.slice(i + 1, j), opts, key('ii'))))
            i = j + 1
            continue
          }
        }
        if (ch === '[' && source[i + 1] === '[') {
          const j = source.indexOf(']]', i + 2)
          if (j > i + 2) {
            let id = source.slice(i + 2, j).trim()
            if (id.startsWith('page:')) id = id.slice(5).trim()
            flush()
            if (id && opts && typeof opts.onOpenPage === 'function') {
              out.push(h('button', {
                key: key('w'), type: 'button', className: 'hd-wikilink', title: id,
                onClick: () => opts.onOpenPage(id),
              }, '↗ ' + id.slice(0, 18)))
            } else {
              out.push(h('span', { key: key('w'), className: 'hd-wikilink', title: id }, '↗ ' + id.slice(0, 18)))
            }
            i = j + 2
            continue
          }
        }
        if (ch === '[') {
          const match = /^\[([^\]\n]+)\]\(([^\s)]+)\)/.exec(source.slice(i))
          if (match) {
            const safe = safeUrl(match[2])
            if (safe) {
              flush()
              out.push(h('a', {
                key: key('a'), href: safe, target: '_blank', rel: 'noopener noreferrer',
              }, match[1]))
              i += match[0].length
              continue
            }
          }
        }
        buffer += ch
        i += 1
      }
      flush()
      return out
    }

    function splitRow(line) {
      let s = line.trim()
      if (s.startsWith('|')) s = s.slice(1)
      if (s.endsWith('|')) s = s.slice(0, -1)
      return s.split('|').map((cell) => cell.trim())
    }

    function renderMarkdown(markdown, opts, baseKey) {
      const lines = String(markdown === null || markdown === undefined ? '' : markdown).replace(/\r\n?/g, '\n').split('\n')
      if (lines[0] === '---') {
        let end = 1
        while (end < lines.length && lines[end] !== '---') end++
        if (end < lines.length) lines.splice(0, end + 1)
      }
      const blocks = []
      let i = 0
      let paragraph = []
      let listType = null
      let listItems = []
      const blockKey = () => baseKey + '-b' + blocks.length
      const flushParagraph = () => {
        if (!paragraph.length) return
        blocks.push(h('p', { key: blockKey() }, renderInline(paragraph.join(' '), opts, blockKey() + 'p')))
        paragraph = []
      }
      const flushList = () => {
        if (!listType) return
        const items = listItems.map((item, index) => h('li', { key: index }, renderInline(item, opts, blockKey() + 'li' + index)))
        blocks.push(h(listType, { key: blockKey() }, items))
        listType = null
        listItems = []
      }
      const ensureList = (ordered) => {
        if (listType && listType === (ordered ? 'ol' : 'ul')) return
        flushParagraph()
        flushList()
        listType = ordered ? 'ol' : 'ul'
      }
      while (i < lines.length) {
        const rawLine = lines[i]
        const line = rawLine.replace(/\s+$/, '')
        if (!line.trim()) {
          flushParagraph()
          flushList()
          i += 1
          continue
        }
        if (line.startsWith('```')) {
          flushParagraph()
          flushList()
          const code = []
          i += 1
          while (i < lines.length && !lines[i].startsWith('```')) { code.push(lines[i]); i += 1 }
          i += 1
          blocks.push(h('pre', { key: blockKey() }, h('code', null, code.join('\n'))))
          continue
        }
        const heading = /^(#{1,4})\s+(.*)$/.exec(line)
        if (heading) {
          flushParagraph()
          flushList()
          const level = Math.min(4, heading[1].length + 1)
          blocks.push(h('h' + level, { key: blockKey() }, renderInline(heading[2], opts, blockKey() + 'h')))
          i += 1
          continue
        }
        if (/^(---+|\*\*\*+|___+)$/.test(line.trim())) {
          flushParagraph()
          flushList()
          blocks.push(h('hr', { key: blockKey() }))
          i += 1
          continue
        }
        if (line.startsWith('>')) {
          flushParagraph()
          flushList()
          const quoteLines = []
          while (i < lines.length && lines[i].startsWith('>')) {
            quoteLines.push(lines[i].replace(/^>\s?/, ''))
            i += 1
          }
          const quoteParas = quoteLines.filter((entry) => entry.trim()).map((entry, index) => h('p', { key: index }, renderInline(entry, opts, blockKey() + 'q' + index)))
          blocks.push(h('blockquote', { key: blockKey() }, quoteParas))
          continue
        }
        if (line.startsWith('|') && i + 1 < lines.length && /^\s*\|?\s*:?-{2,}/.test(lines[i + 1])) {
          flushParagraph()
          flushList()
          const header = splitRow(line)
          i += 2
          const rows = []
          while (i < lines.length && lines[i].trim().startsWith('|')) {
            rows.push(splitRow(lines[i]))
            i += 1
          }
          blocks.push(h('table', { key: blockKey() },
            h('thead', null, h('tr', null, header.map((cell, index) => h('th', { key: index }, renderInline(cell, opts, blockKey() + 'th' + index))))),
            h('tbody', null, rows.map((row, rowIndex) => h('tr', { key: rowIndex }, row.map((cell, cellIndex) => h('td', { key: cellIndex }, renderInline(cell, opts, blockKey() + 'td' + rowIndex + '-' + cellIndex))))))))
          continue
        }
        let listMatch = /^[-*]\s+(.*)$/.exec(line)
        if (listMatch) {
          ensureList(false)
          listItems.push(listMatch[1])
          i += 1
          continue
        }
        listMatch = /^\d+[.)]\s+(.*)$/.exec(line)
        if (listMatch) {
          ensureList(true)
          listItems.push(listMatch[1])
          i += 1
          continue
        }
        flushList()
        paragraph.push(line.trim())
        i += 1
      }
      flushParagraph()
      flushList()
      return blocks
    }

    /* ── shared components ─────────────────────────────────────── */
    function Banner(props) {
      return h('div', { className: 'hd-banner' + (props.tone === 'info' ? ' hd-banner-info' : ''), role: 'status' }, props.children)
    }

    function ErrorBar(props) {
      return h('div', { className: 'hd-errbar', role: 'alert' },
        props.message,
        props.onRetry
          ? h('div', { style: { marginTop: '6px' } },
            h('button', { type: 'button', className: 'hd-btn', onClick: props.onRetry }, props.retryLabel || '重试'))
          : null)
    }

    function SkeletonLines(props) {
      const count = props.count || 3
      const widths = ['hd-w80', 'hd-w60', 'hd-w40']
      return Array.from({ length: count }, (_, index) => h('span', {
        key: index, className: 'hd-sk ' + widths[index % 3],
      }))
    }

    function EmptyBlock(props) {
      return h('div', { className: 'hd-empty' },
        h('p', { className: 'hd-et' }, props.title),
        props.body ? h('p', { className: 'hd-es' }, props.body) : null,
        props.action ? h('button', { type: 'button', className: 'hd-btn', onClick: props.action.onClick }, props.action.label) : null)
    }

    function ViewHeader(props) {
      return h('header', { className: 'hd-viewhead' },
        props.eyebrow ? h('p', { className: 'hd-eyebrow' }, props.eyebrow) : null,
        h('h1', { className: 'hd-h1' }, props.title),
        props.lede ? h('p', { className: 'hd-lede' }, props.lede) : null)
    }

    const VIEW_HEAD = {
      overview: ['overview.title', 'overview.lede', 'overview.eyebrow'],
      memories: ['memories.title', 'memories.lede', null],
      pages: ['pages.title', 'pages.lede', null],
      docs: ['docs.title', 'docs.lede', null],
      ask: ['ask.title', 'ask.lede', null],
    }

    function viewHeaderFor(t, view) {
      const keys = VIEW_HEAD[view] || VIEW_HEAD.overview
      return h(ViewHeader, {
        eyebrow: keys[2] ? t(keys[2]) : null,
        title: t(keys[0]),
        lede: t(keys[1]),
      })
    }

    function PendingView(props) {
      return h('div', null, viewHeaderFor(props.t, props.view),
        h('div', null, h('span', { className: 'hd-sk hd-big' }), h(SkeletonLines, { count: 4 })))
    }

    function UnavailableView(props) {
      return h('div', null, viewHeaderFor(props.t, props.view),
        h(EmptyBlock, {
          title: props.title || props.t('overview.noBanksTitle'),
          body: props.body || props.t('overview.noBanksBody'),
          action: props.onRetry ? { label: props.retryLabel || props.t('retry'), onClick: props.onRetry } : undefined,
        }))
    }

    function MemoryItem(props) {
      const m = props.m || {}
      const t = props.t
      const info = factTypeInfo(m.type, t)
      const timestamp = m.mentionedAt || m.date || m.occurredStart
      const entities = Array.isArray(m.entities) ? m.entities.filter((item) => typeof item === 'string') : []
      const tags = Array.isArray(m.tags) ? m.tags.filter((item) => typeof item === 'string') : []
      const sources = Array.isArray(m.sourceMemoryIds) ? m.sourceMemoryIds.filter((item) => typeof item === 'string') : []
      const proof = typeof m.proofCount === 'number' && Number.isFinite(m.proofCount) ? m.proofCount : 0
      const score = typeof props.score === 'number' && Number.isFinite(props.score) ? props.score : null
      const meta = [
        h('span', { key: 'type', className: 'hd-ft ' + info.cls }, info.name),
        h('span', { key: 'time' }, relTime(timestamp, t)),
      ]
      if (score !== null) meta.push(h('span', { key: 'score', className: 'hd-score' }, t('memory.relevance', { score: score.toFixed(2) })))
      if (proof > 1) meta.push(h('span', { key: 'proof' }, t('memory.proofCount', { n: proof })))
      if (entities.length) meta.push(h('span', { key: 'entities', className: 'hd-ents' }, entities.slice(0, 5).join(' · ')))
      const detailRows = []
      detailRows.push(h('div', { className: 'hd-kv', key: 'id' },
        h('span', { className: 'hd-k' }, t('memory.id')),
        h('span', { className: 'hd-v' }, h('span', { className: 'hd-mono' }, m.id || '—'))))
      if (timestamp) {
        detailRows.push(h('div', { className: 'hd-kv', key: 'mentioned' },
          h('span', { className: 'hd-k' }, t('memory.mentionedAt')),
          h('span', { className: 'hd-v' }, fmtShort(timestamp) + ' · ' + relTime(timestamp, t))))
      }
      if (m.occurredStart) {
        detailRows.push(h('div', { className: 'hd-kv', key: 'occurred' },
          h('span', { className: 'hd-k' }, t('memory.occurredAt')),
          h('span', { className: 'hd-v' }, fmtShort(m.occurredStart) + (m.occurredEnd ? ' → ' + fmtShort(m.occurredEnd) : ''))))
      }
      if (m.context) {
        detailRows.push(h('div', { className: 'hd-kv', key: 'context' },
          h('span', { className: 'hd-k' }, t('memory.context')),
          h('span', { className: 'hd-v' }, m.context)))
      }
      if (m.documentId) {
        detailRows.push(h('div', { className: 'hd-kv', key: 'document' },
          h('span', { className: 'hd-k' }, t('memory.document')),
          h('span', { className: 'hd-v' }, h('span', { className: 'hd-mono' }, m.documentId))))
      }
      if (tags.length) {
        detailRows.push(h('div', { className: 'hd-kv', key: 'tags' },
          h('span', { className: 'hd-k' }, t('memory.tags')),
          h('span', { className: 'hd-v' }, tags.join(' · '))))
      }
      if (proof) {
        detailRows.push(h('div', { className: 'hd-kv', key: 'proof' },
          h('span', { className: 'hd-k' }, t('memory.proof')),
          h('span', { className: 'hd-v' }, String(proof))))
      }
      if (sources.length) {
        detailRows.push(h('div', { className: 'hd-kv', key: 'source' },
          h('span', { className: 'hd-k' }, t('memory.source')),
          h('span', { className: 'hd-v' }, t('memory.sourceValue', { n: sources.length, ids: sources.slice(0, 2).join(' , ') }))))
      }
      return h('details', { className: 'hd-mem', 'data-mid': m.id || '' },
        h('summary', null,
          h('span', { className: 'hd-mtext' }, renderInline(String(m.text || t('memory.noText')), { onOpenPage: props.onOpenPage }, 'mi-' + (m.id || 'x'))),
          h('span', { className: 'hd-mmeta' }, meta)),
        h('div', { className: 'hd-mdetail' }, detailRows))
    }

    /* ── overview ──────────────────────────────────────────────── */
    function bankNameNodes(bankId) {
      const text = String(bankId || '')
      const index = text.indexOf('::')
      if (index < 0) return [text]
      return [h('span', { className: 'hd-prefix', key: 'prefix' }, text.slice(0, index + 2)), text.slice(index + 2)]
    }

    function DistBlock(props) {
      const { entries, dist, t } = props
      const total = entries.reduce((sum, entry) => sum + (Number(dist[entry.key]) || 0), 0)
      const segments = total > 0
        ? entries.filter((entry) => (Number(dist[entry.key]) || 0) > 0).map((entry) => {
          const value = Number(dist[entry.key]) || 0
          return h('span', { key: entry.key, className: entry.cls, style: { width: (value * 100 / total).toFixed(2) + '%' } })
        })
        : []
      const rows = entries.map((entry) => {
        const value = Number(dist[entry.key]) || 0
        const pct = total > 0 ? Math.round(value * 100 / total) : 0
        return h('div', { className: 'hd-drow', key: entry.key },
          h('div', { className: 'hd-nm' }, h('span', { className: 'hd-sw ' + entry.cls }), entry.name),
          h('span', { className: 'hd-ct' }, fmtInt(value)),
          h('span', { className: 'hd-pc' }, pct + '%'))
      })
      return {
        bar: h('div', { className: 'hd-distbar', 'aria-hidden': true }, segments),
        rows,
      }
    }

    function buildChart(tsData, t) {
      const buckets = (tsData && Array.isArray(tsData.buckets)) ? tsData.buckets : []
      if (!buckets.length) return h(EmptyBlock, { title: t('overview.chart.emptyTitle'), body: t('overview.chart.emptyBody') })
      const now = new Date()
      const cols = []
      let max = 0
      for (const bucket of buckets) {
        const world = Number(bucket.world) || 0
        const experience = Number(bucket.experience) || 0
        const observation = Number(bucket.observation) || 0
        max = Math.max(max, world + experience + observation)
      }
      if (max <= 0) max = 1
      let totalAll = 0
      for (const bucket of buckets) {
        const world = Number(bucket.world) || 0
        const experience = Number(bucket.experience) || 0
        const observation = Number(bucket.observation) || 0
        const total = world + experience + observation
        totalAll += total
        const date = parseISO(bucket.time)
        let label = date ? pad2(date.getMonth() + 1) + '/' + pad2(date.getDate()) : '—'
        if (date && isSameDay(date, now)) label = t('overview.chart.today')
        const segments = []
        if (total > 0) {
          for (const [count, cls] of [[world, 'hd-w'], [experience, 'hd-e'], [observation, 'hd-o']]) {
            if (count > 0) segments.push(h('span', { key: cls, className: 'hd-c-seg ' + cls, style: { height: (count * 100 / max).toFixed(2) + '%' } }))
          }
        }
        const stack = h('div', { className: 'hd-c-stack' + (total === 0 ? ' hd-zero' : '') }, segments)
        cols.push(h('div', {
          className: 'hd-c-col', key: bucket.time || cols.length,
          title: label + ' · ' + t('fact.world') + ' ' + world + ' · ' + t('fact.experience') + ' ' + experience + ' · ' + t('fact.observation') + ' ' + observation + '（' + total + '）',
        },
        h('div', { className: 'hd-c-total' }, total ? String(total) : ''),
        stack,
        h('div', { className: 'hd-c-date' }, label)))
      }
      const rows = buckets.map((bucket, index) => {
        const world = Number(bucket.world) || 0
        const experience = Number(bucket.experience) || 0
        const observation = Number(bucket.observation) || 0
        const date = parseISO(bucket.time)
        const label = date ? pad2(date.getMonth() + 1) + '/' + pad2(date.getDate()) : '—'
        return h('tr', { key: bucket.time || index },
          h('td', null, label), h('td', null, String(world)), h('td', null, String(experience)),
          h('td', null, String(observation)), h('td', null, String(world + experience + observation)))
      })
      return h('div', null,
        h('div', { className: 'hd-chart', role: 'img', 'aria-label': t('overview.chart.aria', { n: fmtInt(totalAll) }) }, cols),
        h('div', { className: 'hd-legend' },
          h('span', { className: 'hd-lg hd-w' }, h('i'), t('fact.world')),
          h('span', { className: 'hd-lg hd-e' }, h('i'), t('fact.experience')),
          h('span', { className: 'hd-lg hd-o' }, h('i'), t('fact.observation'))),
        h('details', { className: 'hd-chartdata' },
          h('summary', null, t('overview.chart.daily')),
          h('table', null,
            h('thead', null, h('tr', null,
              h('th', null, t('overview.chart.date')), h('th', null, t('fact.world')),
              h('th', null, t('fact.experience')), h('th', null, t('fact.observation')), h('th', null, t('overview.chart.totalCol')))),
            h('tbody', null, rows))))
    }

    function OverviewView(props) {
      const { t, overview, bank, bankEntry, error, ts, recent } = props
      const onRetry = props.onRetry || (() => {})
      const onRetryAux = props.onRetryAux || (() => {})
      const head = h(ViewHeader, { eyebrow: t('overview.eyebrow'), title: t('overview.title'), lede: t('overview.lede') })
      if (!overview) {
        return h(Fragment, null, head,
          error
            ? h(ErrorBar, { message: t('overview.loadFailed', { message: friendlyError(t, error) }), onRetry, retryLabel: t('retry') })
            : props.missingToken
              ? h(EmptyBlock, {
                title: t('missingToken.title'), body: t('missingToken.body'),
                action: { label: t('retry'), onClick: onRetry },
              })
              : props.loading
                ? h('div', null, h('span', { className: 'hd-sk hd-big' }), h(SkeletonLines, { count: 3 }), h(SkeletonLines, { count: 4 }))
                : h(EmptyBlock, { title: t('overview.noBanksTitle'), body: t('overview.noBanksBody') }))
      }
      if (!Array.isArray(overview.banks) || overview.banks.length === 0) {
        return h(Fragment, null, head,
          h(EmptyBlock, { title: t('overview.noBanksTitle'), body: t('overview.noBanksBody') }))
      }
      if (!bankEntry) {
        return h(Fragment, null, head,
          h('div', null, h('span', { className: 'hd-sk hd-big' }), h(SkeletonLines, { count: 5 })))
      }
      const st = bankEntry.stats || {}
      const flags = []
      if (st.pendingOperations) flags.push(h('span', { className: 'hd-chip hd-chip-warn', key: 'pending-ops' }, t('overview.flag.pendingOps', { n: st.pendingOperations })))
      if (st.failedOperations) flags.push(h('span', { className: 'hd-chip hd-chip-bad', key: 'failed-ops' }, t('overview.flag.failedOps', { n: st.failedOperations })))
      if (st.pendingConsolidation) flags.push(h('span', { className: 'hd-chip hd-chip-warn', key: 'pending-consolidation' }, t('overview.flag.pendingConsolidation')))
      if (st.failedConsolidation) flags.push(h('span', { className: 'hd-chip hd-chip-bad', key: 'failed-consolidation' }, t('overview.flag.failedConsolidation')))
      if (!flags.length) flags.push(h('span', { className: 'hd-chip hd-chip-ok', key: 'clean' }, t('overview.flag.clean')))

      const factEntries = [
        { key: 'world', name: t('fact.world'), cls: 'hd-w' },
        { key: 'experience', name: t('fact.experience'), cls: 'hd-e' },
        { key: 'observation', name: t('fact.observation'), cls: 'hd-o' },
      ]
      const linkEntries = [
        { key: 'temporal', name: t('link.temporal'), cls: 'hd-w' },
        { key: 'entity', name: t('link.entity'), cls: 'hd-o' },
        { key: 'semantic', name: t('link.semantic'), cls: 'hd-e' },
        { key: 'caused_by', name: t('link.caused_by'), cls: 'hd-p' },
      ]
      const factDist = DistBlock({ entries: factEntries, dist: st.nodesByFactType || {}, t })
      const linkDist = DistBlock({ entries: linkEntries, dist: st.linksByLinkType || {}, t })

      const hero = h('section', { className: 'hd-hero' },
        h('p', { className: 'hd-eyebrow' }, t('overview.currentBank')),
        h('div', { className: 'hd-hero-row' },
          h('h2', { className: 'hd-bankname' }, bankNameNodes(bankEntry.bankId)),
          h('div', { className: 'hd-hero-side' },
            t('overview.lastWrite', { time: relTime(st.lastMemoryWriteAt || bankEntry.lastWriteAt, t) }),
            h('br'),
            t('overview.lastConsolidated', { time: relTime(st.lastConsolidatedAt, t) }))),
        h('div', { className: 'hd-hero-stats' },
          h('div', { className: 'hd-hstat' }, h('span', { className: 'hd-num' }, fmtInt(st.totalNodes || 0)), h('span', { className: 'hd-lbl' }, t('overview.stat.nodes'))),
          h('div', { className: 'hd-hstat' }, h('span', { className: 'hd-num' }, fmtInt(st.totalLinks || 0)), h('span', { className: 'hd-lbl' }, t('overview.stat.links'))),
          h('div', { className: 'hd-hstat' }, h('span', { className: 'hd-num' }, fmtInt(st.totalDocuments || 0)), h('span', { className: 'hd-lbl' }, t('overview.stat.docs'))),
          h('div', { className: 'hd-hstat' }, h('span', { className: 'hd-num' }, bankEntry.pagesCount === null || bankEntry.pagesCount === undefined ? '—' : fmtInt(bankEntry.pagesCount)), h('span', { className: 'hd-lbl' }, t('overview.stat.pages')))),
        h('div', { className: 'hd-hero-flags' }, flags))

      const compositionCard = h('div', { className: 'hd-card' },
        h('div', { className: 'hd-cardhead' },
          h('span', { className: 'hd-ct' }, t('overview.composition.memoryTypes')),
          h('span', { className: 'hd-ct' }, t('overview.composition.nodeCount', { n: fmtInt(st.totalNodes || 0) }))),
        factDist.bar,
        h('div', { style: { marginTop: '10px' } }, factDist.rows),
        h('div', { className: 'hd-distlabel' }, t('overview.composition.linkTypes')),
        linkDist.bar,
        h('div', { style: { marginTop: '10px' } }, linkDist.rows))

      const tsReady = ts && ts.bank === bank && !!ts.data
      const tsFailed = ts && ts.bank === bank && !!ts.error
      const tsTotal = tsReady && Array.isArray(ts.data.buckets)
        ? ts.data.buckets.reduce((sum, item) => sum + (Number(item.world) || 0) + (Number(item.experience) || 0) + (Number(item.observation) || 0), 0)
        : null
      const chartCard = h('div', { className: 'hd-card' },
        h('div', { className: 'hd-cardhead' },
          h('span', { className: 'hd-ct' }, t('overview.chart.title')),
          h('span', { className: 'hd-ct' }, tsTotal === null ? t('overview.chart.stackNote') : t('overview.chart.total', { n: fmtInt(tsTotal) }))),
        tsReady
          ? buildChart(ts.data, t)
          : tsFailed
            ? h(ErrorBar, {
              message: t('overview.timeseriesFailed', { message: friendlyError(t, ts.error) }),
              onRetry: () => onRetryAux(), retryLabel: t('retry'),
            })
            : h('div', null, h('span', { className: 'hd-sk', style: { height: '150px' } })))

      let recentBlock
      if (recent && recent.bank === bank && recent.error) {
        recentBlock = h(ErrorBar, {
          message: t('overview.recentFailed', { message: friendlyError(t, recent.error) }),
          onRetry: () => onRetryAux(), retryLabel: t('retry'),
        })
      } else if (recent && recent.bank === bank && recent.data) {
        const recentItems = Array.isArray(recent.data.items) ? recent.data.items : []
        recentBlock = recentItems.length
          ? h('div', { className: 'hd-memlist' }, recentItems.map((item, index) => h(MemoryItem, {
            key: item.id || ('recent-' + index), m: item, t, onOpenPage: props.onOpenPage,
          })))
          : h(EmptyBlock, { title: t('overview.noRecent') })
      } else {
        recentBlock = h('div', null, h(SkeletonLines, { count: 5 }))
      }

      const maxNodes = Math.max(1, ...overview.banks.map((item) => Number(item.stats && item.stats.totalNodes) || 0))
      const bankRows = overview.banks.map((item) => {
        const bs = item.stats || {}
        const count = Number(bs.totalNodes) || 0
        return h('button', {
          key: item.bankId, type: 'button', className: 'hd-bankrow',
          'data-fkey': 'bank:' + item.bankId,
          'aria-current': item.bankId === bankEntry.bankId ? 'true' : undefined,
          onClick: () => props.onSelectBank(item.bankId),
        },
        h('div', { className: 'hd-brow' },
          h('span', { className: 'hd-bn' }, bankNameNodes(item.bankId)),
          h('span', { className: 'hd-bc' }, fmtInt(count))),
        h('div', { className: 'hd-bmeta' },
          h('span', null, t('overview.bankDocs', { n: fmtInt(bs.totalDocuments || 0) })),
          h('span', null, t('overview.bankPages', { n: item.pagesCount === null || item.pagesCount === undefined ? '—' : fmtInt(item.pagesCount) }))),
        h('div', { className: 'hd-bbar' }, h('i', { style: { width: Math.max(2, count * 100 / maxNodes).toFixed(1) + '%' } })))
      })

      const health = overview.health && overview.health.status === 'healthy'
        ? t('status.healthy')
        : overview.health
          ? t('status.unhealthy')
          : t('status.connected')
      const version = overview.version ? t('overview.version', { version: overview.version }) : t('overview.versionUnknown')

      return h(Fragment, null,
        head,
        error ? h(ErrorBar, { message: t('overview.refreshFailed', { message: friendlyError(t, error) }), onRetry, retryLabel: t('retry') }) : null,
        hero,
        h('section', { className: 'hd-section' },
          h('div', { className: 'hd-sectionhead' }, h('h2', null, t('overview.section.activity'))),
          h('div', { className: 'hd-cols' }, compositionCard, chartCard)),
        h('section', { className: 'hd-section' },
          h('div', { className: 'hd-cols' },
            h('div', null,
              h('div', { className: 'hd-sectionhead' },
                h('h2', null, t('overview.recent')),
                h('button', { type: 'button', className: 'hd-hintlink', onClick: props.onOpenAll }, t('overview.all'))),
              recentBlock),
            h('div', null,
              h('div', { className: 'hd-sectionhead' },
                h('h2', null, t('overview.allBanks')),
                h('span', { className: 'hd-hint' }, t('overview.banksCount', { n: overview.banks.length }))),
              h('div', null, bankRows)))),
        h('div', { className: 'hd-sysfoot' },
          h('span', null, t('overview.updatedAt', { time: fmtShort(overview.generatedAt) })),
          h('span', { className: 'hd-sep' }, '·'),
          h('span', null, health),
          h('span', { className: 'hd-sep' }, '·'),
          h('span', null, version)))
    }

    /* ── memories ──────────────────────────────────────────────── */
    function MemoriesView(props) {
      const { t, bank, workspace, refreshSignal } = props
      const [mode, setModeState] = useState('list')
      const [input, setInput] = useState('')
      const [query, setQuery] = useState('')
      const [items, setItems] = useState([])
      const [total, setTotal] = useState(null)
      const [listLoading, setListLoading] = useState(false)
      const [listError, setListError] = useState(null)
      const [listLoaded, setListLoaded] = useState(false)
      const [composing, setComposing] = useState(false)
      const [recallQ, setRecallQ] = useState('')
      const [recallLoading, setRecallLoading] = useState(false)
      const [recallResult, setRecallResult] = useState(null)
      const [recallError, setRecallError] = useState(null)
      const [recallHint, setRecallHint] = useState(false)
      const listSeqRef = useRef(0)
      const listCtrlRef = useRef(null)
      const listLoadingRef = useRef(false)
      const recallSeqRef = useRef(0)
      const recallCtrlRef = useRef(null)
      const seenRefreshRef = useRef(refreshSignal)

      function fetchList(q, offset, append) {
        if (append && listLoadingRef.current) return
        const seq = ++listSeqRef.current
        if (listCtrlRef.current) {
          try { listCtrlRef.current.abort() } catch {}
        }
        const ctrl = new AbortController()
        listCtrlRef.current = ctrl
        listLoadingRef.current = true
        setListLoading(true)
        setListError(null)
        if (!append) {
          setItems([])
          setTotal(null)
          setListLoaded(false)
        }
        apiGet('/memories', { bank, workspace, limit: 60, offset, q: q || undefined }, ctrl.signal)
          .then((data) => {
            if (seq !== listSeqRef.current) return
            const incoming = Array.isArray(data.items) ? data.items : []
            setItems((previous) => append ? previous.concat(incoming) : incoming)
            const totalValue = data.total !== null && data.total !== undefined ? data.total : null
            setTotal(totalValue !== null ? totalValue : (append ? items.length + incoming.length : incoming.length))
            setListLoaded(true)
            setListLoading(false)
            listLoadingRef.current = false
          })
          .catch((error) => {
            if (seq !== listSeqRef.current || isAbort(error)) return
            setListError(error)
            setListLoaded(true)
            setListLoading(false)
            listLoadingRef.current = false
          })
      }

      function runRecall(q) {
        const text = String(q === null || q === undefined ? '' : q).trim()
        if (!text) {
          setRecallHint(true)
          setRecallError(null)
          return
        }
        const seq = ++recallSeqRef.current
        if (recallCtrlRef.current) {
          try { recallCtrlRef.current.abort() } catch {}
        }
        const ctrl = new AbortController()
        recallCtrlRef.current = ctrl
        setRecallHint(false)
        setRecallLoading(true)
        setRecallError(null)
        setRecallResult(null)
        setRecallQ(text)
        apiPost('/memories/recall', { bank, query: text, workspace, maxTokens: 2000 }, ctrl.signal)
          .then((data) => {
            if (seq !== recallSeqRef.current) return
            setRecallResult(data || { results: [] })
            setRecallLoading(false)
          })
          .catch((error) => {
            if (seq !== recallSeqRef.current || isAbort(error)) return
            setRecallError(error)
            setRecallLoading(false)
          })
      }

      useEffect(() => {
        if (mode !== 'list') return undefined
        setItems([])
        setTotal(null)
        setListError(null)
        setListLoaded(false)
        fetchList(query, 0, false)
        return () => {
          listSeqRef.current += 1
          if (listCtrlRef.current) {
            try { listCtrlRef.current.abort() } catch {}
          }
          listLoadingRef.current = false
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, [bank, workspace, query, refreshSignal, mode])

      useEffect(() => {
        if (mode !== 'list' || composing) return undefined
        const next = input.trim()
        if (next === query) return undefined
        const id = setTimeout(() => setQuery(next), 450)
        return () => clearTimeout(id)
      }, [input, mode, composing, query])

      useEffect(() => {
        if (refreshSignal === seenRefreshRef.current) return
        seenRefreshRef.current = refreshSignal
        if (mode === 'recall' && recallQ) runRecall(recallQ)
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, [refreshSignal])

      useEffect(() => () => {
        recallSeqRef.current += 1
        if (recallCtrlRef.current) {
          try { recallCtrlRef.current.abort() } catch {}
        }
      }, [])

      const setMode = (next) => {
        if (next === mode) return
        if (next !== 'recall') {
          if (recallCtrlRef.current) {
            try { recallCtrlRef.current.abort() } catch {}
            recallCtrlRef.current = null
          }
          if (recallLoading) {
            recallSeqRef.current += 1
            setRecallLoading(false)
            setRecallResult(null)
            setRecallQ('')
            setRecallError(null)
          }
        }
        setModeState(next)
        setRecallHint(false)
        if (next === 'list') {
          const nextQuery = input.trim()
          if (nextQuery !== query) setQuery(nextQuery)
        }
      }

      const onSubmit = (event) => {
        if (event && typeof event.preventDefault === 'function') event.preventDefault()
        const q = input.trim()
        if (mode === 'recall') {
          runRecall(q)
          return
        }
        if (q === query) fetchList(q, 0, false)
        else setQuery(q)
      }

      const onInputChange = (event) => {
        const value = event.target.value
        setInput(value)
        if (mode === 'recall') setRecallHint(false)
      }

      const lineText = mode === 'recall'
        ? (recallLoading ? t('memories.recallLoadingLine')
          : recallResult ? t('memories.recallResult', { q: recallQ, n: (recallResult.results || []).length })
            : t('memories.recallIdle'))
        : (listLoading && !items.length ? t('memories.loading')
          : listError && !items.length ? t('memories.loadFailed')
            : !items.length ? (query ? t('memories.noMatchLine') : t('memories.emptyLine'))
              : (query ? t('memories.searchCount', { q: query, n: fmtInt(total !== null ? total : items.length) }) : t('memories.count', { n: fmtInt(total !== null ? total : items.length) })))

      let body
      if (mode === 'recall') {
        if (recallLoading) {
          body = h('div', { className: 'hd-askwait' }, h('span', { className: 'hd-spinner', 'aria-hidden': true }), t('memories.recallWaiting'))
        } else if (recallError) {
          body = h(ErrorBar, {
            message: t('memories.recallFailed', { message: friendlyError(t, recallError) }),
            onRetry: () => runRecall(recallQ), retryLabel: t('retry'),
          })
        } else if (recallHint) {
          body = h(EmptyBlock, { title: t('memories.recallHint') })
        } else if (recallResult) {
          const results = Array.isArray(recallResult.results) ? recallResult.results : []
          body = results.length
            ? h('div', { className: 'hd-memlist' }, results.map((item, index) => h(MemoryItem, {
              key: item.id || ('recall-' + index), m: item, t, score: scoreOf(item), onOpenPage: props.onOpenPage,
            })))
            : h(EmptyBlock, { title: t('memories.recallNoResultsTitle'), body: t('memories.recallNoResultsBody') })
        } else {
          body = h(EmptyBlock, { title: t('memories.recallEmptyTitle'), body: t('memories.recallEmptyBody') })
        }
      } else if (listLoading && !items.length) {
        body = h('div', null, h(SkeletonLines, { count: 6 }))
      } else if (listError && !items.length) {
        body = h(ErrorBar, {
          message: t('memories.listFailed', { message: friendlyError(t, listError) }),
          onRetry: () => fetchList(query, 0, false), retryLabel: t('retry'),
        })
      } else if (!items.length) {
        body = h(EmptyBlock, {
          title: query ? t('memories.noMatchTitle', { q: query }) : t('memories.emptyTitle'),
          body: query ? t('memories.noMatchBody') : t('memories.emptyBody'),
        })
      } else {
        body = h('div', { className: 'hd-memlist' }, items.map((item, index) => h(MemoryItem, {
          key: item.id || ('memory-' + index), m: item, t, onOpenPage: props.onOpenPage,
        })))
      }

      let more = null
      if (mode === 'list') {
        const hasMore = total !== null && items.length < total
        if (listError && items.length && !listLoading) {
          more = h(Fragment, null,
            h('p', { className: 'hd-resultline' }, t('memories.loadMoreFailed', { message: friendlyError(t, listError) })),
            h('button', { type: 'button', className: 'hd-btn', onClick: () => fetchList(query, items.length, true) }, t('retry')))
        } else if (hasMore && !listLoading) {
          more = h('button', { type: 'button', className: 'hd-btn', onClick: () => fetchList(query, items.length, true) }, t('memories.loadMore'))
        } else if (listLoading && items.length) {
          more = h('span', { className: 'hd-hint hd-small' }, t('memories.loadingMore'))
        }
      }

      return h(Fragment, null,
        h(ViewHeader, { title: t('memories.title'), lede: t('memories.lede') }),
        h('div', { className: 'hd-toolbar' },
          h('form', { className: 'hd-searchbox', onSubmit },
            h(Icon, { name: 'search', size: 15 }),
            h('input', {
              type: 'search', placeholder: mode === 'recall' ? t('memories.recallPlaceholder') : t('memories.searchPlaceholder'),
              'aria-label': t('memories.searchAria'), autoComplete: 'off', enterKeyHint: 'search',
              value: input, onChange: onInputChange,
              onCompositionStart: () => setComposing(true),
              onCompositionEnd: () => setComposing(false),
            }),
            mode === 'recall' ? h('button', { type: 'submit', className: 'hd-btn' }, t('memories.recallButton')) : null),
          h('div', { className: 'hd-seg', role: 'group', 'aria-label': t('memories.modeAria') },
            h('button', { type: 'button', className: 'hd-segbtn', 'aria-pressed': mode === 'list' ? 'true' : 'false', onClick: () => setMode('list') }, t('memories.modeBrowse')),
            h('button', { type: 'button', className: 'hd-segbtn', 'aria-pressed': mode === 'recall' ? 'true' : 'false', onClick: () => setMode('recall') }, t('memories.modeRecall')))),
        h('p', { className: 'hd-resultline', role: 'status', 'aria-live': 'polite' }, lineText),
        h('div', { 'aria-busy': (mode === 'recall' ? recallLoading : listLoading) ? 'true' : 'false' }, body),
        h('div', { className: 'hd-more' }, more))
    }

    /* ── pages ─────────────────────────────────────────────────── */
    function flattenPages(tree) {
      const out = []
      const walk = (nodes, depth) => {
        for (const node of nodes || []) {
          if (!node || typeof node !== 'object') continue
          if (node.kind === 'page' || node.id) out.push({ node, depth })
          if (Array.isArray(node.children)) walk(node.children, depth + 1)
        }
      }
      walk(tree, 0)
      return out
    }

    function PagesView(props) {
      const { t, bank, workspace, refreshSignal, pageTarget } = props
      const [tree, setTree] = useState({ loading: true, data: null, error: null })
      const [detail, setDetail] = useState({ id: null, loading: false, data: null, error: null })
      const [selectedId, setSelectedId] = useState(() => pageTarget && pageTarget.id ? pageTarget.id : null)
      const [missingTargetId, setMissingTargetId] = useState(null)
      const [treeTick, setTreeTick] = useState(0)
      const [detailTick, setDetailTick] = useState(0)

      useEffect(() => {
        let cancelled = false
        const ctrl = new AbortController()
        setTree({ loading: true, data: null, error: null })
        setMissingTargetId(null)
        apiGet('/pages/tree', { bank, workspace }, ctrl.signal)
          .then((data) => {
            if (cancelled) return
            setTree({ loading: false, data: Array.isArray(data.roots) ? data.roots : [], error: null })
          })
          .catch((error) => {
            if (cancelled || isAbort(error)) return
            setTree({ loading: false, data: null, error })
          })
        return () => { cancelled = true; ctrl.abort() }
      }, [bank, workspace, refreshSignal, treeTick])

      const flat = useMemo(() => flattenPages(tree.data), [tree.data])

      useEffect(() => {
        if (!pageTarget || !pageTarget.id || !tree.data) return
        if (flat.some((entry) => entry.node.id === pageTarget.id)) {
          setSelectedId(pageTarget.id)
          setMissingTargetId(null)
        } else {
          setMissingTargetId(pageTarget.id)
        }
        if (typeof props.onTargetHandled === 'function') props.onTargetHandled()
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, [pageTarget, flat, tree.data])

      const activeId = selectedId && flat.some((entry) => entry.node.id === selectedId)
        ? selectedId
        : (flat.length ? flat[0].node.id : null)
      const activeEntry = activeId ? flat.find((entry) => entry.node.id === activeId) : null
      const activeNode = activeEntry ? activeEntry.node : null

      useEffect(() => {
        if (props.onCrumb) props.onCrumb(activeNode ? (activeNode.name || activeId) : null)
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, [activeId, activeNode])

      useEffect(() => {
        if (!activeId) {
          setDetail({ id: null, loading: false, data: null, error: null })
          return undefined
        }
        let cancelled = false
        const ctrl = new AbortController()
        setDetail({ id: activeId, loading: true, data: null, error: null })
        apiGet('/pages/page', { bank, workspace, id: activeId }, ctrl.signal)
          .then((data) => {
            if (cancelled) return
            setDetail({ id: activeId, loading: false, data: data.page || null, error: null })
          })
          .catch((error) => {
            if (cancelled || isAbort(error)) return
            setDetail({ id: activeId, loading: false, data: null, error })
          })
        return () => { cancelled = true; ctrl.abort() }
      }, [activeId, bank, workspace, refreshSignal, detailTick])

      const head = h(ViewHeader, { title: t('pages.title'), lede: t('pages.lede') })
      if (tree.error) {
        return h(Fragment, null, head,
          h(ErrorBar, { message: t('pages.treeFailed', { message: friendlyError(t, tree.error) }), onRetry: () => setTreeTick((v) => v + 1), retryLabel: t('retry') }))
      }
      if (!tree.data) {
        return h(Fragment, null, head, h('div', null, h(SkeletonLines, { count: 3 })))
      }
      if (!flat.length) {
        return h(Fragment, null, head, h(EmptyBlock, { title: t('pages.emptyTitle'), body: t('pages.emptyBody') }))
      }

      const list = h('div', { className: 'hd-pagelist' }, flat.map((entry) => {
        const node = entry.node
        return h('button', {
          type: 'button', key: node.id || (node.name + ':' + entry.depth),
          className: 'hd-pagelink',
          'aria-current': node.id === activeId ? 'true' : undefined,
          style: entry.depth ? { paddingLeft: (entry.depth * 14 + 2) + 'px' } : null,
          onClick: () => { setSelectedId(node.id); setMissingTargetId(null) },
        },
        h('div', { className: 'hd-pn' },
          node.isStale ? h('span', { className: 'hd-stale-dot', 'aria-hidden': true }) : null,
          node.name || node.id,
          node.isStale ? h('span', { className: 'hd-stale-tag' }, t('pages.stale')) : null),
        h('div', { className: 'hd-pm' }, t('pages.updated', { time: relTime(node.timestamp, t) })))
      }))

      let readerContent
      if (detail.loading && (!detail.data || detail.id !== activeId)) {
        readerContent = h('div', null, h('span', { className: 'hd-sk hd-big' }), h(SkeletonLines, { count: 5 }))
      } else if (detail.error && detail.id === activeId) {
        readerContent = h(ErrorBar, {
          message: t('pages.pageFailed', { message: friendlyError(t, detail.error) }),
          onRetry: () => setDetailTick((v) => v + 1), retryLabel: t('retry'),
        })
      } else if (detail.data && detail.id === activeId) {
        const page = detail.data
        const stale = Boolean(activeNode && activeNode.isStale)
        const stamp = page.timestamp || (activeNode && activeNode.timestamp) || null
        readerContent = [
          h('header', { className: 'hd-pagehead', key: 'head' },
            h('p', { className: 'hd-eyebrow' }, t('pages.summary')),
            h('h1', { className: 'hd-h1' }, page.name || (activeNode && activeNode.name) || activeId),
            h('div', { className: 'hd-pmeta' },
              h('span', null, t('pages.updatedLine', { time: fmtShort(stamp), rel: relTime(stamp, t) })),
              stale
                ? h('span', { className: 'hd-chip hd-chip-warn' }, t('pages.newMemories'))
                : h('span', { className: 'hd-chip hd-chip-ok' }, t('pages.fresh')),
              h('span', null, t('pages.byModel')))),
          h('article', { className: 'hd-prose', key: 'body' }, renderMarkdown(page.body || page.markdown || '', { onOpenPage: props.onOpenPage }, 'page-' + activeId)),
          page.description
            ? h('details', { className: 'hd-pagedesc', key: 'desc' },
              h('summary', null, t('pages.prompt')),
              h('p', null, page.description))
            : null,
        ]
      } else {
        readerContent = h('div', null, h('span', { className: 'hd-sk hd-big' }), h(SkeletonLines, { count: 5 }))
      }
      const reader = h('div', { className: 'hd-pageread' }, readerContent)

      return h(Fragment, null, head,
        missingTargetId ? h('div', { className: 'hd-errbar', role: 'alert' }, t('pages.targetMissing', { id: missingTargetId })) : null,
        h('div', { className: 'hd-pages-grid' }, list, reader))
    }

    /* ── documents ─────────────────────────────────────────────── */
    function docTime(doc) {
      const date = parseISO(doc.updatedAt || doc.createdAt)
      return date ? date.getTime() : 0
    }

    function DocsView(props) {
      const { t, bank, workspace, refreshSignal } = props
      const [input, setInput] = useState('')
      const [query, setQuery] = useState('')
      const [composing, setComposing] = useState(false)
      const [items, setItems] = useState([])
      const [total, setTotal] = useState(null)
      const [done, setDone] = useState(false)
      const [loading, setLoading] = useState(false)
      const [error, setError] = useState(null)
      const [loaded, setLoaded] = useState(false)
      const itemsRef = useRef([])
      const doneRef = useRef(false)
      const loadingRef = useRef(false)
      const seqRef = useRef(0)
      const ctrlRef = useRef(null)

      function fetchDocs(reset, q) {
        if (!bank) return
        if (!reset && (loadingRef.current || doneRef.current)) return
        const seq = ++seqRef.current
        if (reset && ctrlRef.current) {
          try { ctrlRef.current.abort() } catch {}
        }
        const ctrl = new AbortController()
        ctrlRef.current = ctrl
        const offset = reset ? 0 : itemsRef.current.length
        loadingRef.current = true
        setLoading(true)
        if (reset) {
          setError(null)
          setLoaded(false)
        }
        apiGet('/documents', { bank, workspace, limit: 25, offset, q: q || undefined }, ctrl.signal)
          .then((data) => {
            if (seq !== seqRef.current) return
            const incoming = Array.isArray(data.items) ? data.items : []
            const base = reset ? [] : itemsRef.current
            const seen = new Set()
            const merged = []
            for (const item of base.concat(incoming)) {
              if (!item || seen.has(item.id)) continue
              seen.add(item.id)
              merged.push(item)
            }
            merged.sort((a, b) => docTime(b) - docTime(a))
            itemsRef.current = merged
            setItems(merged)
            const totalValue = data.total !== null && data.total !== undefined ? data.total : merged.length
            setTotal(totalValue)
            const doneValue = incoming.length === 0 || merged.length >= totalValue
            doneRef.current = doneValue
            setDone(doneValue)
            setError(null)
            setLoaded(true)
            setLoading(false)
            loadingRef.current = false
          })
          .catch((err) => {
            if (seq !== seqRef.current || isAbort(err)) return
            setError(err)
            setLoaded(true)
            setLoading(false)
            loadingRef.current = false
          })
      }

      useEffect(() => {
        itemsRef.current = []
        doneRef.current = false
        setItems([])
        setTotal(null)
        setDone(false)
        setError(null)
        setLoaded(false)
        fetchDocs(true, query)
        return () => {
          seqRef.current += 1
          if (ctrlRef.current) {
            try { ctrlRef.current.abort() } catch {}
          }
          loadingRef.current = false
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, [bank, workspace, query, refreshSignal])

      useEffect(() => {
        if (composing) return undefined
        const next = input.trim()
        if (next === query) return undefined
        const id = setTimeout(() => setQuery(next), 450)
        return () => clearTimeout(id)
      }, [input, query, composing])

      const onSubmit = (event) => {
        if (event && typeof event.preventDefault === 'function') event.preventDefault()
        const q = input.trim()
        if (q === query) fetchDocs(true, q)
        else setQuery(q)
      }

      const lineText = loading && !items.length ? t('docs.loading')
        : error && !items.length ? t('docs.loadFailed')
          : !items.length ? (query ? t('docs.noMatchLine') : t('docs.emptyLine'))
            : (query ? t('docs.searchCount', { q: query, n: fmtInt(total !== null ? total : items.length) }) : t('docs.count', { n: fmtInt(total !== null ? total : items.length) }))

      let body
      if (loading && !items.length) {
        body = h('div', null, h(SkeletonLines, { count: 5 }))
      } else if (error && !items.length) {
        body = h(ErrorBar, {
          message: t('docs.listFailed', { message: friendlyError(t, error) }),
          onRetry: () => fetchDocs(true, query), retryLabel: t('retry'),
        })
      } else if (!items.length) {
        body = h(EmptyBlock, {
          title: query ? t('docs.noMatchTitle', { q: query }) : t('docs.emptyTitle'),
          body: query ? t('docs.noMatchBody') : t('docs.emptyBody'),
        })
      } else {
        body = items.map((doc) => h('div', { className: 'hd-docrow', key: doc.id },
          h('p', { className: 'hd-docctx' }, doc.context || t('docs.noContext')),
          h('div', { className: 'hd-docmeta' },
            h('span', { className: 'hd-docmem' }, t('docs.memories', { n: fmtInt(doc.factCount || 0) })),
            h('span', null, fmtShort(doc.updatedAt || doc.createdAt)),
            h('span', null, t('docs.chars', { n: fmtInt(doc.textLength || 0) })),
            h('span', { className: 'hd-docid', title: doc.id }, doc.id))))
      }

      let more = null
      if (error && items.length && !loading) {
        more = h(Fragment, null,
          h('p', { className: 'hd-resultline' }, t('docs.loadMoreFailed', { message: friendlyError(t, error) })),
          h('button', { type: 'button', className: 'hd-btn', onClick: () => fetchDocs(false, query) }, t('retry')))
      } else if (!done && !loading && loaded) {
        more = h('button', { type: 'button', className: 'hd-btn', onClick: () => fetchDocs(false, query) }, t('docs.loadMore'))
      } else if (loading && items.length) {
        more = h('span', { className: 'hd-hint hd-small' }, t('docs.loadingMore'))
      }

      return h(Fragment, null,
        h(ViewHeader, { title: t('docs.title'), lede: t('docs.lede') }),
        h('div', { className: 'hd-toolbar' },
          h('form', { className: 'hd-searchbox', onSubmit },
            h(Icon, { name: 'search', size: 15 }),
            h('input', {
              type: 'search', placeholder: t('docs.searchPlaceholder'), 'aria-label': t('docs.searchAria'),
              autoComplete: 'off', enterKeyHint: 'search', value: input,
              onChange: (event) => setInput(event.target.value),
              onCompositionStart: () => setComposing(true),
              onCompositionEnd: () => setComposing(false),
            }))),
        h('p', { className: 'hd-resultline', role: 'status', 'aria-live': 'polite' }, lineText),
        h('div', { 'aria-busy': loading ? 'true' : 'false' }, body),
        h('div', { className: 'hd-more' }, more))
    }

    /* ── ask (reflect) ─────────────────────────────────────────── */
    const ASK_SUGGEST = ['ask.suggest1', 'ask.suggest2', 'ask.suggest3']

    function AskView(props) {
      const { t, bank, workspace } = props
      const [question, setQuestion] = useState('')
      const [busy, setBusy] = useState(false)
      const [elapsed, setElapsed] = useState(0)
      const [result, setResult] = useState(null)
      const [error, setError] = useState(null)
      const [cancelled, setCancelled] = useState(false)
      const ctrlRef = useRef(null)
      const timerRef = useRef(null)
      const seqRef = useRef(0)
      const textareaRef = useRef(null)
      const startedRef = useRef(0)

      function stopTimer() {
        if (timerRef.current) {
          clearInterval(timerRef.current)
          timerRef.current = null
        }
      }

      function startAsk(value) {
        const query = String(value === null || value === undefined ? '' : value).trim()
        if (!query) {
          if (textareaRef.current && typeof textareaRef.current.focus === 'function') textareaRef.current.focus()
          return
        }
        if (ctrlRef.current) {
          try { ctrlRef.current.abort() } catch {}
        }
        stopTimer()
        const seq = ++seqRef.current
        const ctrl = new AbortController()
        ctrlRef.current = ctrl
        startedRef.current = Date.now()
        setBusy(true)
        setElapsed(0)
        setResult(null)
        setError(null)
        setCancelled(false)
        timerRef.current = setInterval(() => {
          if (seq !== seqRef.current) return
          setElapsed(Math.floor((Date.now() - startedRef.current) / 1000))
        }, 1000)
        apiPost('/memories/reflect', { bank, query, workspace }, ctrl.signal)
          .then((res) => {
            if (seq !== seqRef.current) return
            stopTimer()
            setResult({ answer: res.answer || {}, question: query })
            setBusy(false)
          })
          .catch((err) => {
            if (seq !== seqRef.current) return
            stopTimer()
            setBusy(false)
            if (isAbort(err)) {
              setCancelled(true)
              setError(null)
            } else {
              setError(err)
            }
          })
      }

      useEffect(() => () => {
        seqRef.current += 1
        stopTimer()
        if (ctrlRef.current) {
          try { ctrlRef.current.abort() } catch {}
        }
      }, [])

      const onSubmit = (event) => {
        if (event && typeof event.preventDefault === 'function') event.preventDefault()
        if (busy) return
        startAsk(question)
      }

      const answer = result ? result.answer || {} : null
      let output = null
      if (busy) {
        output = h('div', { className: 'hd-askwait' },
          h('span', { className: 'hd-spinner', 'aria-hidden': true }),
          t('ask.waiting') + ' ',
          h('span', { id: 'hd-ask-elapsed' }, elapsed + 's'),
          h('button', {
            type: 'button', className: 'hd-btn hd-btn-ghost', style: { marginLeft: '6px' },
            onClick: () => { if (ctrlRef.current) { try { ctrlRef.current.abort() } catch {} } },
          }, t('ask.cancel')))
      } else if (error) {
        output = h(ErrorBar, { message: friendlyError(t, error) })
      } else if (cancelled && !result) {
        output = h('p', { className: 'hd-resultline' }, t('ask.cancelled'))
      } else if (answer) {
        const basis = answer.basedOn && typeof answer.basedOn === 'object' && !Array.isArray(answer.basedOn) ? answer.basedOn : null
        const groups = basis
          ? ['world', 'experience', 'observation'].filter((key) => Array.isArray(basis[key]) && basis[key].length)
          : []
        const text = typeof answer.text === 'string' ? answer.text : ''
        output = h('div', { className: 'hd-answer' },
          h('div', { className: 'hd-ahead' },
            h('span', { className: 'hd-q' }, '“' + (result.question || '') + '”'),
            answer.abstained ? h('span', { className: 'hd-chip hd-chip-warn' }, t('ask.abstained')) : null),
          text ? h('article', { className: 'hd-prose' }, renderMarkdown(text, { onOpenPage: props.onOpenPage }, 'answer')) : null,
          groups.length
            ? h('div', { className: 'hd-basis' },
              h('div', { className: 'hd-bt' }, t('ask.basis')),
              groups.map((key) => h(Fragment, { key },
                h('div', { className: 'hd-distlabel' }, t('fact.' + key) + ' · ' + basis[key].length),
                h('div', { className: 'hd-memlist' }, basis[key].slice(0, 12).map((entry, index) => {
                  const content = typeof entry === 'string' ? entry : (entry && (entry.text || entry.content)) || JSON.stringify(entry)
                  return h('div', { className: 'hd-mem hd-basisitem', key: (entry && entry.id) || (key + '-' + index) },
                    h('p', { className: 'hd-mtext' }, renderInline(String(content), { onOpenPage: props.onOpenPage }, 'basis-' + key + '-' + index)))
                })))))
            : null)
      }

      return h(Fragment, null,
        h(ViewHeader, { title: t('ask.title'), lede: t('ask.lede') }),
        h('form', { className: 'hd-askform', onSubmit },
          h('textarea', {
            id: 'hd-ask-q', ref: textareaRef, placeholder: t('ask.placeholder'), 'aria-label': t('ask.aria'),
            spellCheck: false, value: question, disabled: busy,
            onChange: (event) => setQuestion(event.target.value),
          }),
          h('div', { className: 'hd-askrow' },
            h('span', { className: 'hd-hint' }, t('ask.hint')),
            h('button', { type: 'submit', className: 'hd-btn hd-primary', disabled: busy }, busy ? t('ask.submitting') : t('ask.submit')))),
        h('div', { className: 'hd-sugg' }, ASK_SUGGEST.map((key, index) => h('button', {
          key, type: 'button', className: 'hd-suggbtn', disabled: busy,
          onClick: () => {
            setQuestion(t(key))
            if (textareaRef.current && typeof textareaRef.current.focus === 'function') textareaRef.current.focus()
          },
        }, t(key)))),
        h('p', { className: 'hd-sr-only', role: 'status', 'aria-live': 'polite' }, busy ? t('ask.statusBusy') : (result ? t('ask.statusDone') : '')),
        h('div', { id: 'hd-ask-out' }, output))
    }

    /* ── root / shell ──────────────────────────────────────────── */
    const useNoWorkspaces = (selector) => selector({ items: EMPTY, state: 'idle', phase: 'idle', error: null })
    const EMPTY_SESSIONS = {}
    const useNoSessions = (selector) => selector({ byId: EMPTY_SESSIONS })

    function viewedSessionId(byId) {
      let session = null
      for (const row of Object.values(byId || {})) {
        if (row && row.retainedBy && Number(row.retainedBy.mainView) > 0) {
          session = row
          break
        }
      }
      const seen = new Set()
      while (session && (session.origin === 'subagent' || session.origin === 'side') && session.parentId && !seen.has(session.id)) {
        seen.add(session.id)
        session = byId[session.parentId] || null
      }
      return session && typeof session.id === 'string' ? session.id : ''
    }

    function workspaceIdForSession(workspaceItems, sessionId) {
      if (!sessionId) return ''
      const owner = workspaceItems.find((item) => item && Array.isArray(item.sessionIds) && item.sessionIds.includes(sessionId))
      return owner ? owner.workspaceId : ''
    }

    function emptyAuxState() {
      return { bank: null, data: null, error: null, loading: false, at: 0 }
    }

    function resolveActiveBank(data, manualBank) {
      const banks = data && Array.isArray(data.banks) ? data.banks : []
      if (!banks.length) return ''
      if (manualBank && banks.some((bank) => bank.bankId === manualBank)) return manualBank
      const resolved = data && typeof data.resolvedBankId === 'string' ? data.resolvedBankId : ''
      if (resolved && banks.some((bank) => bank.bankId === resolved)) return resolved
      return banks[0].bankId || ''
    }

    function Workbench(props) {
      const t = makeTranslator(props.t)
      const useWorkspaces = typeof props.useWorkspaces === 'function' ? props.useWorkspaces : useNoWorkspaces
      const workspaceItems = useWorkspaces((snapshot) => snapshot && Array.isArray(snapshot.items) ? snapshot.items : EMPTY) || EMPTY
      const useSessions = typeof props.useSessions === 'function' ? props.useSessions : useNoSessions
      const sessionsById = useSessions((snapshot) => snapshot && snapshot.byId ? snapshot.byId : EMPTY_SESSIONS) || EMPTY_SESSIONS
      const activeSessionWorkspaceId = workspaceIdForSession(workspaceItems, viewedSessionId(sessionsById))

      const initialWorkspace = (() => {
        const saved = safeGet(STORAGE.workspace) || ''
        if (activeSessionWorkspaceId && workspaceItems.some((item) => item && item.workspaceId === activeSessionWorkspaceId)) {
          return activeSessionWorkspaceId
        }
        if (saved && workspaceItems.some((item) => item && item.workspaceId === saved)) return saved
        const first = workspaceItems.find((item) => item && item.workspaceId)
        return first ? first.workspaceId : saved
      })()

      const [view, setView] = useState(() => {
        const saved = safeGet(STORAGE.tab)
        return VIEWS.includes(saved) ? saved : 'overview'
      })
      const [workspaceId, setWorkspaceId] = useState(initialWorkspace)
      const [manualBank, setManualBank] = useState(() => safeGet(STORAGE.bank) || '')
      const [live, setLive] = useState(() => safeGet(STORAGE.live) !== '0')

      const [context, setContext] = useState(null)
      const [contextLoading, setContextLoading] = useState(true)
      const [contextError, setContextError] = useState(null)
      const [overview, setOverview] = useState(null)
      const [overviewLoading, setOverviewLoading] = useState(false)
      const [overviewError, setOverviewError] = useState(null)
      const [refreshing, setRefreshing] = useState(false)
      const [reloadKey, setReloadKey] = useState(0)
      const [viewRefresh, setViewRefresh] = useState(0)
      const [auxCheck, setAuxCheck] = useState(0)
      const [pageTarget, setPageTarget] = useState(null)
      const [pageCrumb, setPageCrumb] = useState(null)
      const [tsState, setTsState] = useState(() => emptyAuxState())
      const [recentState, setRecentState] = useState(() => emptyAuxState())

      const selectedWorkspace = workspaceItems.find((item) => item && item.workspaceId === workspaceId) || null
      const workspacePath = selectedWorkspace && typeof selectedWorkspace.path === 'string' ? selectedWorkspace.path : ''

      const appRef = useRef(null)
      const mainRef = useRef(null)
      const workspaceTouchedRef = useRef(false)
      const overviewSeqRef = useRef(0)
      const inflightRef = useRef({ context: false, overview: false })
      const refreshingRef = useRef(false)
      const forceAuxRef = useRef(false)
      const tsRef = useRef({ bank: null, loading: false, at: 0, data: null, error: null, seq: 0, ctrl: null })
      const recentRef = useRef({ bank: null, loading: false, at: 0, data: null, error: null, seq: 0, ctrl: null })
      const viewRef = useRef(view)
      const workspacePathRef = useRef(workspacePath)
      const contextRef = useRef(context)
      const manualBankRef = useRef(manualBank)
      viewRef.current = view
      workspacePathRef.current = workspacePath
      contextRef.current = context
      manualBankRef.current = manualBank

      const overviewBanks = overview && Array.isArray(overview.banks) ? overview.banks : EMPTY
      const resolvedBank = context && typeof context.bankId === 'string' ? context.bankId : ''
      const activeBank = (() => {
        if (!overviewBanks.length) return ''
        if (manualBank && overviewBanks.some((bank) => bank.bankId === manualBank)) return manualBank
        if (resolvedBank && overviewBanks.some((bank) => bank.bankId === resolvedBank)) return resolvedBank
        return overviewBanks[0].bankId || ''
      })()
      const activeEntry = activeBank ? overviewBanks.find((bank) => bank.bankId === activeBank) || null : null

      function stopAuxRequests() {
        if (tsRef.current.ctrl) {
          try { tsRef.current.ctrl.abort() } catch {}
        }
        if (recentRef.current.ctrl) {
          try { recentRef.current.ctrl.abort() } catch {}
        }
        tsRef.current = {
          bank: null, loading: false, at: 0, data: null, error: null,
          seq: tsRef.current.seq + 1, ctrl: null,
        }
        recentRef.current = {
          bank: null, loading: false, at: 0, data: null, error: null,
          seq: recentRef.current.seq + 1, ctrl: null,
        }
      }

      function resetWorkspaceTransient() {
        setManualBank('')
        safeRemove(STORAGE.bank)
        setContext(null)
        setContextError(null)
        setOverview(null)
        setOverviewError(null)
        setPageCrumb(null)
        setPageTarget(null)
        stopAuxRequests()
        setTsState(emptyAuxState())
        setRecentState(emptyAuxState())
        setRefreshing(false)
        refreshingRef.current = false
        forceAuxRef.current = false
      }

      function applyWorkspace(nextId, manual) {
        if (!nextId || nextId === workspaceId) return
        if (manual) workspaceTouchedRef.current = true
        setWorkspaceId(nextId)
        safeSet(STORAGE.workspace, nextId)
        resetWorkspaceTransient()
        setReloadKey((value) => value + 1)
      }

      function chooseView(next) {
        if (!VIEWS.includes(next) || next === view) return
        setPageTarget(null)
        setView(next)
        safeSet(STORAGE.tab, next)
        if (next !== 'pages') setPageCrumb(null)
      }

      function chooseBank(nextId) {
        if (!nextId || nextId === activeBank) return
        setManualBank(nextId)
        safeSet(STORAGE.bank, nextId)
      }

      function refresh() {
        if (refreshingRef.current) return
        refreshingRef.current = true
        setRefreshing(true)
        forceAuxRef.current = viewRef.current === 'overview'
        setReloadKey((value) => value + 1)
        setViewRefresh((value) => value + 1)
      }

      function openPage(id) {
        if (!id) return
        setPageTarget({ id, nonce: Date.now() + Math.random() })
        setPageCrumb(null)
        setView('pages')
        safeSet(STORAGE.tab, 'pages')
      }

      function toggleLive() {
        const next = !live
        setLive(next)
        safeSet(STORAGE.live, next ? '1' : '0')
      }

      function startTsFetch(bankId, prev) {
        const seq = tsRef.current.seq + 1
        if (tsRef.current.ctrl) {
          try { tsRef.current.ctrl.abort() } catch {}
        }
        const ctrl = new AbortController()
        const current = {
          bank: bankId, loading: true,
          at: prev && prev.bank === bankId ? prev.at : 0,
          data: prev && prev.bank === bankId ? prev.data : null,
          error: null, seq, ctrl,
        }
        tsRef.current = current
        setTsState({ bank: current.bank, loading: true, at: current.at, data: current.data, error: null })
        apiGet('/timeseries', { bank: bankId, workspace: workspacePathRef.current, period: '7d' }, ctrl.signal)
          .then((data) => {
            if (seq !== tsRef.current.seq) return
            const done = { bank: bankId, loading: false, at: Date.now(), data, error: null, seq, ctrl: null }
            tsRef.current = done
            setTsState(done)
          })
          .catch((error) => {
            if (seq !== tsRef.current.seq || isAbort(error)) return
            const done = { bank: bankId, loading: false, at: Date.now(), data: null, error, seq, ctrl: null }
            tsRef.current = done
            setTsState(done)
          })
      }

      function startRecentFetch(bankId, prev) {
        const seq = recentRef.current.seq + 1
        if (recentRef.current.ctrl) {
          try { recentRef.current.ctrl.abort() } catch {}
        }
        const ctrl = new AbortController()
        const current = {
          bank: bankId, loading: true,
          at: prev && prev.bank === bankId ? prev.at : 0,
          data: prev && prev.bank === bankId ? prev.data : null,
          error: null, seq, ctrl,
        }
        recentRef.current = current
        setRecentState({ bank: current.bank, loading: true, at: current.at, data: current.data, error: null })
        apiGet('/memories', { bank: bankId, workspace: workspacePathRef.current, limit: 6, offset: 0 }, ctrl.signal)
          .then((data) => {
            if (seq !== recentRef.current.seq) return
            const done = { bank: bankId, loading: false, at: Date.now(), data, error: null, seq, ctrl: null }
            recentRef.current = done
            setRecentState(done)
          })
          .catch((error) => {
            if (seq !== recentRef.current.seq || isAbort(error)) return
            const done = { bank: bankId, loading: false, at: Date.now(), data: null, error, seq, ctrl: null }
            recentRef.current = done
            setRecentState(done)
          })
      }

      function ensureAuxForBank(bankId, options) {
        if (!bankId) return
        const force = Boolean((options && options.force) || forceAuxRef.current)
        const now = Date.now()
        let ts = tsRef.current
        if (ts.bank !== bankId) {
          if (ts.ctrl) {
            try { ts.ctrl.abort() } catch {}
          }
          ts = { bank: bankId, loading: false, at: 0, data: null, error: null, seq: ts.seq, ctrl: null }
          tsRef.current = ts
          setTsState({ bank: bankId, loading: false, at: 0, data: null, error: null })
        }
        if (force && ts.loading) {
          if (ts.ctrl) {
            try { ts.ctrl.abort() } catch {}
          }
          ts = { ...ts, loading: false, ctrl: null }
          tsRef.current = ts
        }
        if (!ts.loading && (force || !ts.at || now - ts.at >= AUX_TTL_MS)) startTsFetch(bankId, tsRef.current)
        let recent = recentRef.current
        if (recent.bank !== bankId) {
          if (recent.ctrl) {
            try { recent.ctrl.abort() } catch {}
          }
          recent = { bank: bankId, loading: false, at: 0, data: null, error: null, seq: recent.seq, ctrl: null }
          recentRef.current = recent
          setRecentState({ bank: bankId, loading: false, at: 0, data: null, error: null })
        }
        if (force && recent.loading) {
          if (recent.ctrl) {
            try { recent.ctrl.abort() } catch {}
          }
          recent = { ...recent, loading: false, ctrl: null }
          recentRef.current = recent
        }
        if (!recent.loading && (force || !recent.at || now - recent.at >= AUX_TTL_MS)) startRecentFetch(bankId, recentRef.current)
        forceAuxRef.current = false
      }

      /* follow the viewed DSH session's workspace until the user picks one manually */
      useEffect(() => {
        if (workspaceItems.length === 0) return
        const exists = (id) => Boolean(id) && workspaceItems.some((item) => item && item.workspaceId === id)
        let nextId = ''
        if (activeSessionWorkspaceId && !workspaceTouchedRef.current) {
          if (workspaceId !== activeSessionWorkspaceId) nextId = activeSessionWorkspaceId
        } else if (!exists(workspaceId)) {
          const saved = safeGet(STORAGE.workspace)
          const next = workspaceItems.find((item) => item && item.workspaceId === saved) || workspaceItems.find((item) => item && item.workspaceId)
          if (next) nextId = next.workspaceId
        }
        if (nextId && nextId !== workspaceId) applyWorkspace(nextId, false)
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, [workspaceItems, workspaceId, activeSessionWorkspaceId])

      /* drop a stale manual bank selection */
      useEffect(() => {
        if (!manualBank || !overview || !overviewBanks.length) return
        if (!overviewBanks.some((bank) => bank.bankId === manualBank)) {
          setManualBank('')
          safeRemove(STORAGE.bank)
        }
      }, [overview, overviewBanks, manualBank])

      /* load context, then overview, whenever workspace changes or refresh is requested */
      useEffect(() => {
        let cancelled = false
        const ctrl = new AbortController()
        const seq = ++overviewSeqRef.current
        inflightRef.current.context = true
        inflightRef.current.overview = false
        setContextLoading(true)
        setContextError(null)
        setOverviewLoading(true)
        setOverviewError(null)
        ;(async () => {
          let ctx
          try {
            const cdata = await apiGet('/context', { workspace: workspacePath }, ctrl.signal)
            if (cancelled) return
            ctx = cdata && cdata.context ? cdata.context : null
            setContext(ctx)
            contextRef.current = ctx
          } catch (error) {
            if (cancelled || isAbort(error)) return
            setContextError(error)
            setContextLoading(false)
            setOverviewLoading(false)
            setRefreshing(false)
            refreshingRef.current = false
            inflightRef.current.context = false
            return
          }
          setContextLoading(false)
          inflightRef.current.context = false
          if (!ctx || ctx.disabledReason === 'missing-token') {
            setOverview(null)
            setOverviewLoading(false)
            setRefreshing(false)
            refreshingRef.current = false
            return
          }
          inflightRef.current.overview = true
          try {
            const odata = await apiGet('/overview', { workspace: workspacePath }, ctrl.signal)
            if (cancelled || seq !== overviewSeqRef.current) return
            setOverview(odata)
            if (odata && Array.isArray(odata.banks) && manualBankRef.current && !odata.banks.some((bank) => bank.bankId === manualBankRef.current)) {
              setManualBank('')
              safeRemove(STORAGE.bank)
            }
            setOverviewError(null)
            setAuxCheck((value) => value + 1)
          } catch (error) {
            if (cancelled || isAbort(error)) return
            setOverviewError(error)
          } finally {
            if (!cancelled) {
              setOverviewLoading(false)
              setRefreshing(false)
              refreshingRef.current = false
              inflightRef.current.overview = false
            }
          }
        })()
        return () => {
          cancelled = true
          ctrl.abort()
          inflightRef.current.context = false
          inflightRef.current.overview = false
        }
      }, [reloadKey, workspacePath])

      /* timeseries + recent memories for the active bank; TTL refreshed by live polls */
      useEffect(() => {
        if (view !== 'overview' || !activeBank) return
        ensureAuxForBank(activeBank)
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, [view, activeBank, viewRefresh, workspacePath, auxCheck])

      /* 5-second live refresh, overview view only */
      useEffect(() => {
        if (!live || view !== 'overview') return undefined
        let busy = false
        const id = setInterval(async () => {
          if (busy) return
          try {
            if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return
          } catch {}
          if (inflightRef.current.context || inflightRef.current.overview || refreshingRef.current) return
          const ctx = contextRef.current
          if (!ctx || ctx.disabledReason === 'missing-token') return
          const ws = workspacePathRef.current
          const seq = ++overviewSeqRef.current
          busy = true
          try {
            const data = await apiGet('/overview', { workspace: ws })
            if (seq !== overviewSeqRef.current || workspacePathRef.current !== ws) return
            setOverview(data)
            setOverviewError(null)
            setAuxCheck((value) => value + 1)
          } catch (error) {
            if (!isAbort(error)) setOverviewError(error)
          } finally {
            busy = false
          }
        }, LIVE_INTERVAL_MS)
        return () => clearInterval(id)
      }, [live, view, workspacePath])

      /* reset scroll on view change */
      useEffect(() => {
        if (mainRef.current) mainRef.current.scrollTop = 0
        if (appRef.current) appRef.current.scrollTop = 0
      }, [view])

      /* abort in-flight aux requests on unmount */
      useEffect(() => () => {
        overviewSeqRef.current += 1
        stopAuxRequests()
      }, [])

      const spinning = refreshing
      const topError = contextError || overviewError
      const statusError = contextError || (!overview ? overviewError : null)
      const healthOk = overview && overview.health && overview.health.status === 'healthy'
      let sysText
      if (statusError) sysText = t('status.failed', { message: shortText(friendlyError(t, statusError), 60) })
      else if (overview) {
        const label = overview.health
          ? (healthOk ? t('status.healthy') : t('status.unhealthy'))
          : t('status.connected')
        sysText = label + (overview.version ? ' · v' + overview.version : '')
      } else sysText = t('status.connecting')
      const statusBad = Boolean(statusError) || (overview && overview.health && !healthOk)

      let crumb = view === 'overview'
        ? t('crumb.overview')
        : t('crumb.bank', { bank: activeBank || '—' })
      if (view === 'pages' && pageCrumb) crumb = t('crumb.pages', { name: pageCrumb })

      const tokenMissing = Boolean(context && context.disabledReason === 'missing-token')
      const notices = []
      if (context && context.disabled && !tokenMissing) {
        const key = context.disabledReason ? 'banner.disabled.' + context.disabledReason : ''
        const known = key && (zh[key] !== undefined || en[key] !== undefined)
        notices.push(h(Banner, { key: 'disabled', tone: 'warn' }, known ? t(key) : t('banner.disabled.generic')))
      }
      if (context && !context.configExists && context.tokenConfigured) {
        notices.push(h(Banner, { key: 'config-missing', tone: 'info' }, t('banner.configMissing')))
      }
      const warnings = context && Array.isArray(context.warnings)
        ? context.warnings.filter((item) => typeof item === 'string' && item)
        : []
      if (warnings.length) {
        notices.push(h(Banner, { key: 'warnings', tone: 'info' }, t('banner.warnings', { message: warnings.join(' · ') })))
      }
      if (view !== 'overview' && contextError) {
        notices.push(h(ErrorBar, {
          key: 'ctx-error', message: t('overview.loadFailed', { message: friendlyError(t, contextError) }),
          onRetry: refresh, retryLabel: t('retry'),
        }))
      } else if (view !== 'overview' && overviewError) {
        notices.push(h(ErrorBar, {
          key: 'ov-error', message: t('overview.loadFailed', { message: friendlyError(t, overviewError) }),
          onRetry: refresh, retryLabel: t('retry'),
        }))
      }

      const common = {
        t, bank: activeBank, workspace: workspacePath, refreshSignal: viewRefresh, onOpenPage: openPage,
      }
      let content
      if (view === 'overview') {
        content = h(OverviewView, {
          t, overview, bank: activeBank, bankEntry: activeEntry,
          error: topError,
          loading: contextLoading || overviewLoading,
          missingToken: tokenMissing,
          ts: tsState, recent: recentState,
          onRetry: refresh,
          onRetryAux: () => ensureAuxForBank(activeBank, { force: true }),
          onOpenAll: () => chooseView('memories'),
          onSelectBank: chooseBank,
          onOpenPage: openPage,
        })
      } else if (!activeBank) {
        const waiting = (contextLoading || (overviewLoading && !overview)) && !contextError && !overviewError
        content = waiting
          ? h(PendingView, { t, view })
          : tokenMissing
            ? h(UnavailableView, {
              t, view,
              title: t('missingToken.title'), body: t('missingToken.body'),
              onRetry: refresh, retryLabel: t('retry'),
            })
            : h(UnavailableView, { t, view })
      } else if (view === 'memories') {
        content = h(MemoriesView, { key: activeBank + '|' + workspaceId + '|' + workspacePath, ...common })
      } else if (view === 'pages') {
        content = h(PagesView, {
          key: activeBank + '|' + workspaceId + '|' + workspacePath, ...common,
          pageTarget, onCrumb: setPageCrumb,
          onTargetHandled: () => setPageTarget(null),
        })
      } else if (view === 'docs') {
        content = h(DocsView, { key: activeBank + '|' + workspaceId + '|' + workspacePath, ...common })
      } else {
        content = h(AskView, { key: activeBank + '|' + workspaceId + '|' + workspacePath, ...common })
      }

      const bankOptions = overviewBanks.length
        ? overviewBanks.map((bank) => h('option', { key: bank.bankId, value: bank.bankId, title: bank.bankId },
          t('bank.option', { bank: bank.bankId, n: fmtInt(bank.stats && bank.stats.totalNodes) })))
        : [h('option', { key: 'none', value: '' }, t('bank.placeholder'))]
      const workspaceOptions = workspaceItems.filter((item) => item && item.workspaceId).map((item) => h('option', {
        key: item.workspaceId, value: item.workspaceId, title: item.path || '',
      }, item.title || item.path || item.workspaceId))
      return h('div', { className: 'hd-frame' },
        h('div', { className: 'hd-app', ref: appRef },
          h('style', null, CSS),
          h('aside', { className: 'hd-side' },
            h('button', { type: 'button', className: 'hd-brand', onClick: () => chooseView('overview'), title: t('crumb.overview') },
              h(BrandMark),
              h('span', null,
                h('span', { className: 'hd-brand-name' }, 'Hindsight'),
                h('span', { className: 'hd-brand-tag' }, t('brandTag')))),
            h('nav', { className: 'hd-nav', 'aria-label': t('nav.aria') },
              NAV.map((item) => h('button', {
                key: item.id, type: 'button', className: 'hd-navlink',
                'aria-current': view === item.id ? 'page' : undefined,
                'data-nav': item.id,
                onClick: () => chooseView(item.id),
              }, h(Icon, { name: item.icon, size: 17 }), h('span', null, t(item.label))))),
            h('div', { className: 'hd-sidefoot' },
              workspaceOptions.length
                ? h('div', { className: 'hd-wsblock' },
                  h('label', { className: 'hd-ws-label', htmlFor: 'hd-ws-select' }, t('workspace.label')),
                  h('div', { className: 'hd-selectwrap' },
                    h('select', {
                      id: 'hd-ws-select', className: 'hd-wsselect', value: workspaceId,
                      title: selectedWorkspace && selectedWorkspace.path ? selectedWorkspace.path : t('workspace.label'),
                      'aria-label': t('workspace.label'),
                      onChange: (event) => applyWorkspace(event.target.value, true),
                    }, workspaceOptions)))
                : null,
              h('div', { className: 'hd-sysline' },
                h('span', { className: 'hd-dot' + (statusBad ? ' hd-dot-bad' : '') }),
                h('span', null, sysText)))),
          h('div', { className: 'hd-main', ref: mainRef },
            h('header', { className: 'hd-topbar' },
              h('div', { className: 'hd-tb-left' },
                h('div', { className: 'hd-crumb' }, crumb),
                h('div', { className: 'hd-bankwrap' },
                  h('label', { className: 'hd-sr-only', htmlFor: 'hd-bank-select' }, t('bank.label')),
                  h('div', { className: 'hd-selectwrap' },
                    h('select', {
                      id: 'hd-bank-select', className: 'hd-bankselect', value: activeBank,
                      title: t('bank.aria'), 'aria-label': t('bank.label'),
                      disabled: overviewBanks.length === 0,
                      onChange: (event) => chooseBank(event.target.value),
                    }, bankOptions)))),
              h('div', { className: 'hd-actions' },
                view === 'overview'
                  ? h('button', {
                    type: 'button', className: 'hd-livebtn', 'aria-pressed': live ? 'true' : 'false',
                    title: t('live.title'), onClick: toggleLive,
                  }, h('span', { className: 'hd-pulse' }), h('span', null, live ? t('live.on') : t('live.off')))
                  : null,
                view !== 'ask'
                  ? h('button', {
                    type: 'button', className: 'hd-iconbtn', title: t('refresh'), 'aria-label': t('refresh'),
                    'aria-busy': spinning ? 'true' : undefined, disabled: spinning, onClick: refresh,
                  }, h(Icon, { name: 'refresh', size: 16 }))
                  : null)),
            h('main', { className: 'hd-view' },
              notices.length ? h('div', { className: 'hd-notices' }, notices) : null,
              h('div', { className: 'hd-viewinner', key: view }, content))),
          h('nav', { className: 'hd-bottomnav', 'aria-label': t('nav.aria') },
            NAV.map((item) => h('button', {
              key: item.id, type: 'button', className: 'hd-bnlink',
              'aria-current': view === item.id ? 'page' : undefined,
              onClick: () => chooseView(item.id),
            }, h(Icon, { name: item.icon, size: 20 }), h('span', null, t(item.label)))))))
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

    function PanelIcon() {
      return h('svg', { viewBox: '0 0 32 32', width: 18, height: 18, fill: 'none', 'aria-hidden': true },
        h('circle', { cx: 16, cy: 16, r: 13, stroke: 'currentColor', strokeWidth: 2 }),
        h('path', { d: 'M16 3a13 13 0 0 1 0 26z', fill: 'currentColor' }))
    }

    const CSS = `
.hd-frame { width:100%; height:100%; min-width:0; min-height:0; container-type:inline-size; container-name:hd; }
.hd-app {
  --mono: ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, "Liberation Mono", monospace;
  --bg:var(--dsw-alias-bg-base); --bg-2:var(--dsw-alias-bg-layer-1);
  --ink:var(--dsw-alias-label-primary); --ink-2:var(--dsw-alias-label-secondary);
  --muted:var(--dsw-alias-label-tertiary, var(--dsw-alias-label-secondary));
  --line:var(--dsw-alias-border-l1); --line-2:var(--dsw-alias-border-l1);
  --accent:var(--dsw-alias-brand-primary); --accent-ink:var(--dsw-alias-bg-base);
  --hover:color-mix(in srgb, var(--dsw-alias-label-primary) 6%, transparent);
  --glass:color-mix(in srgb, var(--dsw-alias-bg-base) 86%, transparent);
  --code-bg:color-mix(in srgb, var(--dsw-alias-label-primary) 7%, transparent);
  --ok:var(--dsw-alias-state-success-primary, #426b47);
  --warn:var(--dsw-alias-state-warn-primary, #8a5c1f);
  --type-world:var(--dsw-alias-state-warn-primary, #9a7b3f); --type-world-bg:color-mix(in srgb, var(--type-world) 14%, transparent);
  --type-exp:var(--dsw-alias-state-error-primary, #c15a3d); --type-exp-bg:color-mix(in srgb, var(--type-exp) 14%, transparent);
  --type-obs:var(--dsw-alias-brand-primary, #2f7a83); --type-obs-bg:color-mix(in srgb, var(--type-obs) 13%, transparent);
  --type-caused:var(--dsw-alias-label-tertiary, var(--dsw-alias-label-secondary, #7a6592));
  position:relative; isolation:isolate; display:grid; grid-template-columns:236px minmax(0,1fr); grid-template-rows:minmax(0,1fr);
  width:100%; height:100%; min-width:0; min-height:0; overflow:hidden; background:var(--bg); color:var(--ink);
  font-family:inherit; font-size:14px; line-height:1.58; text-align:left;
  -webkit-font-smoothing:antialiased; -moz-osx-font-smoothing:grayscale;
}
.hd-app *, .hd-app *::before, .hd-app *::after { box-sizing:border-box; }
.hd-app ::selection { background:var(--accent); color:var(--accent-ink); }
.hd-app button, .hd-app select, .hd-app input, .hd-app textarea { font:inherit; color:inherit; }
.hd-app button { cursor:pointer; -webkit-tap-highlight-color:transparent; }
.hd-app :focus-visible { outline:2px solid var(--accent); outline-offset:2px; border-radius:4px; }
.hd-app svg { display:block; }
.hd-sr-only { position:absolute; width:1px; height:1px; padding:0; margin:-1px; overflow:hidden; clip:rect(0 0 0 0); white-space:nowrap; border:0; }
.hd-side {
  position:relative; z-index:1; height:100%; overflow-y:auto; display:flex; flex-direction:column;
  padding:26px 18px 20px; border-right:1px solid var(--line-2);
}
.hd-brand {
  display:flex; align-items:center; gap:11px; padding:2px 6px; text-decoration:none; color:inherit;
  border:0; background:transparent; text-align:left; width:100%;
}
.hd-brand:hover { text-decoration:none; }
.hd-brand-mark { width:30px; height:30px; flex:none; color:var(--accent); }
.hd-brand-name { display:block; font-family:inherit; font-size:19px; font-weight:600; letter-spacing:.01em; line-height:1.1; }
.hd-brand-tag { display:block; font-size:9.5px; letter-spacing:.24em; color:var(--muted); margin-top:4px; }
.hd-nav { display:flex; flex-direction:column; gap:2px; margin-top:30px; }
.hd-navlink {
  display:flex; align-items:center; gap:10px; width:100%; padding:9px 10px; border:0; border-radius:8px;
  background:transparent; color:var(--ink-2); font-size:14px; text-align:left; position:relative; text-decoration:none;
  transition:background .18s ease, color .18s ease;
}
.hd-navlink svg { width:17px; height:17px; flex:none; opacity:.72; }
.hd-navlink:hover { background:var(--hover); color:var(--ink); }
.hd-navlink[aria-current="page"] { color:var(--ink); background:var(--hover); font-weight:600; }
.hd-navlink[aria-current="page"]::before {
  content:""; position:absolute; left:-6px; top:50%; width:2px; height:16px; transform:translateY(-50%);
  background:var(--accent); border-radius:2px;
}
.hd-sidefoot { margin-top:auto; display:flex; flex-direction:column; gap:13px; padding:0 6px; }
.hd-wsblock { display:flex; flex-direction:column; gap:4px; }
.hd-ws-label { font-size:10px; letter-spacing:.14em; color:var(--muted); line-height:1.3; }
.hd-selectwrap { position:relative; min-width:0; }
.hd-selectwrap::after {
  content:""; position:absolute; right:11px; top:50%; width:6px; height:6px;
  border-right:1.5px solid var(--muted); border-bottom:1.5px solid var(--muted);
  transform:translateY(-72%) rotate(45deg); pointer-events:none;
}
.hd-bankselect {
  width:100%; appearance:none; -webkit-appearance:none; background:var(--bg-2);
  border:1px solid var(--line); border-radius:9px; padding:8px 28px 8px 10px;
  font-size:13px; line-height:1.45; color:var(--ink); cursor:pointer; text-overflow:ellipsis;
}
.hd-bankselect:hover { border-color:var(--muted); }
.hd-bankselect:disabled { opacity:.6; cursor:default; }
.hd-wsselect {
  width:100%; appearance:none; -webkit-appearance:none; background:var(--bg-2);
  border:1px solid var(--line-2); border-radius:7px; padding:6px 24px 6px 8px;
  font-size:11.5px; line-height:1.45; color:var(--ink-2); cursor:pointer; text-overflow:ellipsis;
}
.hd-wsselect:hover { border-color:var(--muted); color:var(--ink); }
.hd-sysline { font-size:11px; color:var(--muted); line-height:1.55; overflow-wrap:anywhere; }
.hd-dot { display:inline-block; width:6px; height:6px; border-radius:50%; background:var(--ok); margin-right:5px; vertical-align:1px; }
.hd-dot.hd-dot-bad { background:var(--accent); }
.hd-main { position:relative; z-index:1; min-width:0; min-height:0; overflow-y:auto; display:flex; flex-direction:column; }
.hd-topbar {
  position:sticky; top:0; z-index:8; display:flex; align-items:center; justify-content:space-between;
  gap:12px; padding:10px clamp(16px,4vw,48px); min-height:48px;
  background:var(--glass); backdrop-filter:blur(14px); -webkit-backdrop-filter:blur(14px);
  border-bottom:1px solid var(--line-2);
}
.hd-tb-left { display:flex; align-items:center; gap:14px; min-width:0; flex:1 1 auto; }
.hd-crumb { font-size:12px; color:var(--muted); white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
.hd-bankwrap { flex:0 1 310px; min-width:0; }
.hd-actions { display:flex; align-items:center; gap:4px; flex:none; }
.hd-iconbtn {
  display:inline-flex; align-items:center; justify-content:center; width:32px; height:32px;
  border-radius:50%; border:1px solid transparent; background:transparent; color:var(--ink-2);
  transition:background .18s ease, color .18s ease;
}
.hd-iconbtn:hover:not(:disabled) { background:var(--hover); color:var(--ink); }
.hd-iconbtn svg { width:16px; height:16px; }
.hd-iconbtn:disabled { cursor:default; }
.hd-iconbtn[aria-busy="true"] { opacity:.55; }
.hd-iconbtn[aria-busy="true"] svg { animation:hd-spin 1s linear infinite; }
.hd-livebtn {
  display:inline-flex; align-items:center; gap:6px; padding:4px 11px; border-radius:999px;
  border:1px solid var(--line); background:transparent; color:var(--ink-2);
  font-size:11.5px; letter-spacing:.02em; transition:all .18s ease;
}
.hd-livebtn .hd-pulse { width:6px; height:6px; border-radius:50%; background:var(--ok); }
.hd-livebtn[aria-pressed="false"] { color:var(--muted); border-style:dashed; }
.hd-livebtn[aria-pressed="false"] .hd-pulse { background:var(--muted); }
.hd-livebtn:hover { border-color:var(--muted); color:var(--ink); }
.hd-view {
  width:100%; max-width:1140px; margin:0 auto; flex:1 0 auto;
  padding:26px clamp(16px,4vw,48px) 120px;
}
.hd-viewinner { animation:hd-viewin .36s cubic-bezier(.2,.72,.25,1) both; }
@keyframes hd-viewin { from { opacity:0; transform:translateY(7px); } to { opacity:1; transform:none; } }
.hd-bottomnav { display:none; }
.hd-notices { display:flex; flex-direction:column; gap:8px; margin-bottom:14px; }
.hd-eyebrow { font-size:10.5px; letter-spacing:.2em; color:var(--muted); text-transform:uppercase; margin:0 0 7px; }
.hd-h1 { font-family:inherit; font-weight:600; font-size:clamp(30px,4.2vw,42px); line-height:1.14; letter-spacing:-.01em; margin:0; }
.hd-lede { color:var(--ink-2); font-size:14px; margin:9px 0 0; max-width:72ch; }
.hd-viewhead { margin:6px 0 30px; }
.hd-muted { color:var(--muted); }
.hd-mono { font-family:var(--mono); font-size:.92em; }
.hd-num { font-variant-numeric:tabular-nums; }
.hd-small { font-size:12px; }
.hd-hero { padding:2px 0 26px; border-bottom:1px solid var(--line); }
.hd-hero-row { display:flex; align-items:flex-end; justify-content:space-between; gap:16px; flex-wrap:wrap; }
.hd-bankname { font-family:inherit; font-weight:600; font-size:clamp(34px,4.6vw,52px); line-height:1.1; letter-spacing:-.01em; margin:0; word-break:break-word; }
.hd-bankname .hd-prefix { color:var(--muted); font-size:.62em; font-weight:400; }
.hd-hero-side { color:var(--muted); font-size:12px; line-height:1.6; text-align:right; }
.hd-hero-stats { display:flex; flex-wrap:wrap; gap:clamp(18px,3.4vw,42px); margin-top:20px; }
.hd-hstat { min-width:64px; }
.hd-hstat .hd-num { display:block; font-family:inherit; font-size:clamp(26px,3.1vw,34px); line-height:1; letter-spacing:-.01em; }
.hd-hstat .hd-lbl { display:block; font-size:10.5px; letter-spacing:.14em; color:var(--muted); margin-top:5px; }
.hd-hero-flags { display:flex; gap:8px; flex-wrap:wrap; margin-top:16px; }
.hd-section { margin-top:30px; }
.hd-sectionhead { display:flex; align-items:baseline; justify-content:space-between; gap:12px; margin-bottom:12px; }
.hd-sectionhead h2 { font-family:inherit; font-weight:600; font-size:18px; margin:0; letter-spacing:.01em; }
.hd-hint { font-size:11.5px; color:var(--muted); text-decoration:none; }
.hd-hintlink { border:0; background:transparent; padding:0; font-size:11.5px; color:var(--muted); text-decoration:none; cursor:pointer; }
.hd-hintlink:hover { color:var(--accent); }
.hd-cols { display:grid; grid-template-columns:1fr 1fr; gap:26px; }
.hd-card { border:1px solid var(--line-2); border-radius:14px; background:var(--bg-2); padding:18px 20px; min-width:0; }
.hd-cardhead { display:flex; align-items:baseline; justify-content:space-between; gap:10px; margin-bottom:12px; }
.hd-cardhead .hd-ct { font-size:12px; color:var(--muted); }
.hd-ft {
  display:inline-flex; align-items:center; font-size:11px; line-height:1.7; padding:0 7px;
  border-radius:999px; letter-spacing:.05em; white-space:nowrap;
}
.hd-ft.hd-world { color:var(--type-world); background:var(--type-world-bg); }
.hd-ft.hd-experience { color:var(--type-exp); background:var(--type-exp-bg); }
.hd-ft.hd-observation { color:var(--type-obs); background:var(--type-obs-bg); }
.hd-chip {
  display:inline-flex; align-items:center; gap:5px; padding:2px 9px; font-size:11px;
  border:1px solid var(--line); border-radius:999px; color:var(--ink-2); background:transparent; white-space:nowrap;
}
.hd-chip.hd-chip-warn { color:var(--warn); border-color:var(--warn); }
.hd-chip.hd-chip-bad { color:var(--accent); border-color:var(--accent); }
.hd-chip.hd-chip-ok { color:var(--ok); border-color:var(--ok); }
.hd-distbar { display:flex; height:9px; border-radius:3px; overflow:hidden; background:var(--hover); gap:2px; }
.hd-distbar span { display:block; height:100%; min-width:2px; }
.hd-distbar span.hd-w { background:var(--type-world); }
.hd-distbar span.hd-e { background:var(--type-exp); }
.hd-distbar span.hd-o { background:var(--type-obs); }
.hd-distbar span.hd-c { background:var(--accent); }
.hd-distbar span.hd-p { background:var(--type-caused); }
.hd-drow { display:grid; grid-template-columns:minmax(0,1fr) auto 5ch; column-gap:10px; align-items:baseline; font-size:12.5px; padding:5px 0; }
.hd-drow + .hd-drow { border-top:1px solid var(--line-2); }
.hd-drow .hd-nm { display:flex; align-items:center; gap:7px; color:var(--ink-2); min-width:0; }
.hd-drow .hd-sw { width:7px; height:7px; border-radius:2px; flex:none; }
.hd-drow .hd-ct { color:var(--ink-2); font-variant-numeric:tabular-nums; }
.hd-drow .hd-pc { color:var(--muted); text-align:right; font-variant-numeric:tabular-nums; }
.hd-sw.hd-w { background:var(--type-world); }
.hd-sw.hd-e { background:var(--type-exp); }
.hd-sw.hd-o { background:var(--type-obs); }
.hd-sw.hd-c { background:var(--accent); }
.hd-sw.hd-p { background:var(--type-caused); }
.hd-distlabel { font-size:10.5px; letter-spacing:.14em; color:var(--muted); margin:14px 0 8px; }
.hd-chart { display:flex; gap:8px; height:178px; align-items:stretch; }
.hd-c-col { flex:1; display:flex; flex-direction:column; min-width:0; }
.hd-c-total { font-size:10px; color:var(--muted); text-align:center; margin-bottom:4px; font-variant-numeric:tabular-nums; height:14px; }
.hd-c-stack { flex:1; display:flex; flex-direction:column-reverse; border-radius:4px 4px 2px 2px; overflow:hidden; }
.hd-c-stack.hd-zero { flex:0 0 2px; background:var(--line); opacity:.65; border-radius:2px; margin-top:auto; }
.hd-c-seg { display:block; width:100%; }
.hd-c-seg.hd-o { background:var(--type-obs); }
.hd-c-seg.hd-e { background:var(--type-exp); }
.hd-c-seg.hd-w { background:var(--type-world); }
.hd-c-date { font-size:10.5px; color:var(--muted); text-align:center; margin-top:6px; font-variant-numeric:tabular-nums; white-space:nowrap; }
.hd-legend { display:flex; flex-wrap:wrap; gap:14px; margin-top:12px; font-size:11.5px; color:var(--ink-2); }
.hd-legend .hd-lg { display:inline-flex; align-items:center; gap:6px; }
.hd-legend .hd-lg i { width:8px; height:8px; border-radius:2px; flex:none; }
.hd-legend .hd-lg.hd-o i { background:var(--type-obs); }
.hd-legend .hd-lg.hd-e i { background:var(--type-exp); }
.hd-legend .hd-lg.hd-w i { background:var(--type-world); }
.hd-chartdata { margin-top:10px; font-size:12px; color:var(--muted); }
.hd-chartdata summary { cursor:pointer; font-size:11.5px; }
.hd-chartdata table { margin-top:8px; border-collapse:collapse; width:100%; }
.hd-chartdata th, .hd-chartdata td { padding:3px 8px; text-align:right; border-bottom:1px solid var(--line-2); font-variant-numeric:tabular-nums; }
.hd-chartdata th:first-child, .hd-chartdata td:first-child { text-align:left; }
.hd-memlist { display:flex; flex-direction:column; }
.hd-mem { border-top:1px solid var(--line-2); padding:12px 0; }
.hd-mem:first-child { border-top:0; }
.hd-mem summary { list-style:none; cursor:pointer; display:block; position:relative; padding-right:22px; }
.hd-mem summary::-webkit-details-marker { display:none; }
.hd-mem summary::after { content:"+"; position:absolute; right:0; top:-1px; width:16px; text-align:center; color:var(--muted); font-family:var(--mono); font-size:14px; line-height:1.5; }
.hd-mem[open] summary::after { content:"–"; }
.hd-mem summary:hover .hd-mtext { color:var(--ink); }
.hd-mtext { margin:0; font-size:14.5px; line-height:1.66; color:var(--ink); transition:color .18s ease; overflow-wrap:anywhere; }
.hd-mem summary .hd-mtext { display:block; }
.hd-mem:not([open]) summary .hd-mtext { display:-webkit-box; -webkit-line-clamp:3; -webkit-box-orient:vertical; overflow:hidden; }
.hd-mtext code, .hd-prose code { font-family:var(--mono); font-size:.88em; background:var(--code-bg); padding:.05em .3em; border-radius:4px; }
.hd-mmeta { display:flex; align-items:center; flex-wrap:wrap; gap:4px 10px; margin-top:6px; font-size:11.5px; color:var(--muted); }
.hd-mmeta .hd-ents { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; max-width:34ch; }
.hd-mdetail { margin:10px 0 2px; padding:10px 12px 10px 14px; border-left:2px solid var(--line); font-size:12px; color:var(--ink-2); display:grid; gap:5px; }
.hd-kv { display:grid; grid-template-columns:78px minmax(0,1fr); gap:8px; line-height:1.55; }
.hd-kv .hd-k { color:var(--muted); }
.hd-kv .hd-v { overflow-wrap:anywhere; }
.hd-score { font-family:var(--mono); font-size:10.5px; color:var(--type-obs); background:var(--type-obs-bg); padding:0 6px; border-radius:4px; }
.hd-toolbar { display:flex; align-items:center; gap:10px; flex-wrap:wrap; margin-bottom:14px; }
.hd-searchbox { position:relative; flex:1 1 260px; min-width:0; display:flex; align-items:center; gap:8px; }
.hd-searchbox .hd-btn { flex:none; padding:7px 14px; }
.hd-searchbox > svg { position:absolute; left:11px; top:50%; width:15px; height:15px; transform:translateY(-50%); color:var(--muted); pointer-events:none; }
.hd-searchbox input {
  flex:1 1 auto; min-width:0; width:auto; padding:9px 12px 9px 34px; border-radius:10px; border:1px solid var(--line);
  background:var(--bg-2); font-size:13.5px; color:var(--ink); -webkit-appearance:none; appearance:none;
}
.hd-searchbox input::placeholder { color:var(--muted); }
.hd-searchbox input:focus-visible { border-color:var(--accent); outline:2px solid var(--accent); outline-offset:1px; }
.hd-seg { display:inline-flex; gap:16px; align-items:center; }
.hd-segbtn { border:0; background:transparent; padding:6px 0; font-size:13px; color:var(--muted); border-bottom:2px solid transparent; border-radius:0; }
.hd-segbtn[aria-pressed="true"] { color:var(--ink); border-bottom-color:var(--accent); font-weight:600; }
.hd-segbtn:hover { color:var(--ink); }
.hd-resultline { font-size:12px; color:var(--muted); margin:0 0 8px; }
.hd-more { display:flex; flex-direction:column; align-items:center; justify-content:center; gap:8px; margin-top:16px; }
.hd-btn {
  display:inline-flex; align-items:center; justify-content:center; gap:6px; padding:7px 16px; border-radius:999px;
  border:1px solid var(--line); background:var(--bg-2); color:var(--ink-2); font-size:12.5px; transition:all .18s ease;
}
.hd-btn:hover:not(:disabled) { border-color:var(--muted); color:var(--ink); }
.hd-btn:disabled { opacity:.45; cursor:default; }
.hd-btn.hd-primary { background:var(--accent); border-color:var(--accent); color:var(--accent-ink); }
.hd-btn.hd-primary:hover { filter:brightness(1.06); color:var(--accent-ink); }
.hd-btn.hd-btn-ghost { background:transparent; }
.hd-pages-grid { display:grid; grid-template-columns:250px minmax(0,1fr); gap:36px; align-items:start; }
.hd-pagelist { position:sticky; top:66px; border-top:1px solid var(--line-2); }
.hd-pagelink {
  display:block; width:100%; text-align:left; padding:11px 2px; border:0; border-bottom:1px solid var(--line-2);
  background:transparent; color:inherit; text-decoration:none;
}
.hd-pagelink:hover { text-decoration:none; }
.hd-pagelink .hd-pn { display:flex; align-items:center; gap:6px; font-size:13.5px; color:var(--ink-2); line-height:1.45; }
.hd-pagelink:hover .hd-pn { color:var(--ink); }
.hd-pagelink .hd-pm { font-size:10.5px; color:var(--muted); margin-top:3px; display:flex; gap:8px; align-items:center; }
.hd-pagelink[aria-current="true"] .hd-pn { color:var(--accent); font-weight:600; }
.hd-pagelink[aria-current="true"] { background:linear-gradient(90deg, var(--hover), transparent); }
.hd-stale-dot { display:inline-block; width:5px; height:5px; border-radius:50%; background:var(--warn); flex:none; }
.hd-stale-tag { font-size:10px; color:var(--warn); border:1px solid var(--warn); border-radius:999px; padding:0 5px; line-height:1.5; white-space:nowrap; }
.hd-pagehead { padding-bottom:18px; border-bottom:1px solid var(--line); margin-bottom:6px; }
.hd-pagehead .hd-h1 { font-size:clamp(26px,3.4vw,36px); }
.hd-pagehead .hd-pmeta { display:flex; gap:10px; flex-wrap:wrap; align-items:center; margin-top:10px; font-size:11.5px; color:var(--muted); }
.hd-pageread { min-width:0; }
.hd-pagedesc { margin-top:28px; font-size:12px; color:var(--muted); max-width:74ch; }
.hd-pagedesc summary { cursor:pointer; font-size:11px; letter-spacing:.12em; color:var(--muted); }
.hd-pagedesc p { margin:.5em 0 0; line-height:1.65; }
.hd-prose { max-width:66ch; font-size:15px; line-height:1.8; overflow-wrap:anywhere; }
.hd-prose > :first-child { margin-top:1.1em; }
.hd-prose h2 { font-family:inherit; font-size:22px; line-height:1.3; font-weight:600; margin:1.9em 0 .55em; letter-spacing:.01em; }
.hd-prose h3 { font-family:inherit; font-size:18px; line-height:1.35; font-weight:600; margin:1.5em 0 .45em; }
.hd-prose h4 { font-size:15px; font-weight:600; margin:1.3em 0 .4em; }
.hd-prose p { margin:.75em 0; }
.hd-prose ul, .hd-prose ol { margin:.75em 0; padding-left:1.35em; }
.hd-prose li { margin:.3em 0; }
.hd-prose li > p { margin:.2em 0; }
.hd-prose code { font-family:var(--mono); font-size:.86em; background:var(--code-bg); padding:.1em .36em; border-radius:4px; overflow-wrap:anywhere; }
.hd-prose pre { background:var(--code-bg); border:1px solid var(--line-2); border-radius:8px; padding:12px 14px; overflow:auto; font-size:12.5px; line-height:1.6; }
.hd-prose pre code { background:transparent; padding:0; }
.hd-prose blockquote { margin:1em 0; padding:.15em 0 .15em 14px; border-left:2px solid var(--accent); color:var(--ink-2); }
.hd-prose blockquote p { margin:.35em 0; }
.hd-prose a, .hd-wikilink { color:var(--accent); text-decoration:underline; text-underline-offset:2px; }
.hd-wikilink { display:inline; border:0; background:transparent; padding:0; font:inherit; cursor:pointer; }
.hd-prose hr { border:0; border-top:1px solid var(--line); margin:1.8em 0; }
.hd-prose strong { font-weight:650; }
.hd-prose table { border-collapse:collapse; font-size:12.5px; margin:1em 0; display:block; overflow-x:auto; }
.hd-prose th, .hd-prose td { border:1px solid var(--line); padding:5px 9px; text-align:left; vertical-align:top; }
.hd-prose th { background:var(--code-bg); font-weight:600; }
.hd-docrow { padding:13px 0; border-top:1px solid var(--line-2); }
.hd-docrow:first-child { border-top:0; }
.hd-docctx { margin:0; font-size:14px; color:var(--ink); line-height:1.6; display:-webkit-box; -webkit-line-clamp:2; -webkit-box-orient:vertical; overflow:hidden; overflow-wrap:anywhere; }
.hd-docmeta { font-size:11.5px; color:var(--muted); margin-top:6px; display:flex; gap:6px 12px; flex-wrap:wrap; align-items:baseline; }
.hd-docmeta .hd-docmem { color:var(--ink-2); font-weight:600; }
.hd-docid { font-family:var(--mono); font-size:10.5px; color:var(--muted); opacity:.85; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; max-width:26ch; }
.hd-askform { display:flex; flex-direction:column; gap:10px; }
.hd-askform textarea {
  width:100%; min-height:98px; resize:vertical; padding:14px 16px; border:1px solid var(--line);
  border-radius:14px; background:var(--bg-2); font-size:14.5px; line-height:1.65; color:var(--ink);
}
.hd-askform textarea:focus-visible { outline:2px solid var(--accent); outline-offset:1px; border-color:var(--accent); }
.hd-askform textarea:disabled { opacity:.65; cursor:default; }
.hd-askrow { display:flex; align-items:center; justify-content:space-between; gap:12px; flex-wrap:wrap; }
.hd-askrow .hd-hint { font-size:11.5px; color:var(--muted); flex:1 1 200px; }
.hd-sugg { display:flex; flex-wrap:wrap; gap:8px; margin-top:16px; }
.hd-suggbtn { border:1px solid var(--line); background:transparent; border-radius:999px; padding:5px 12px; font-size:12px; color:var(--ink-2); transition:all .18s ease; }
.hd-suggbtn:hover:not(:disabled) { border-color:var(--muted); color:var(--ink); }
.hd-suggbtn:disabled { opacity:.5; cursor:default; }
.hd-askwait { display:flex; align-items:center; gap:10px; margin-top:20px; color:var(--ink-2); font-size:13px; }
.hd-spinner { width:14px; height:14px; border-radius:50%; border:2px solid var(--line); border-top-color:var(--accent); animation:hd-spin 1s linear infinite; display:inline-block; flex:none; }
@keyframes hd-spin { to { transform:rotate(360deg); } }
.hd-answer { margin-top:24px; padding-top:20px; border-top:1px solid var(--line); }
.hd-answer .hd-ahead { display:flex; align-items:center; gap:10px; margin-bottom:8px; font-size:11.5px; color:var(--muted); }
.hd-answer .hd-ahead .hd-q { color:var(--ink-2); font-size:13px; }
.hd-basis { margin-top:22px; }
.hd-basis .hd-bt { font-size:11px; letter-spacing:.14em; color:var(--muted); margin-bottom:6px; }
.hd-basisitem { padding:10px 0; }
.hd-empty { padding:38px 0 30px; text-align:center; color:var(--muted); }
.hd-empty .hd-et { font-family:inherit; font-size:19px; color:var(--ink-2); margin:0 0 5px; }
.hd-empty .hd-es { font-size:12.5px; max-width:44ch; margin:0 auto; }
.hd-empty .hd-btn { margin-top:10px; }
.hd-errbar { margin:10px 0 18px; padding:11px 14px; border-radius:10px; border:1px solid var(--line); background:var(--bg-2); color:var(--accent); font-size:12.5px; line-height:1.6; white-space:pre-wrap; overflow-wrap:anywhere; }
.hd-notices .hd-errbar { margin:0; }
.hd-banner { display:flex; align-items:flex-start; gap:8px; padding:9px 12px; border:1px solid color-mix(in srgb, var(--warn) 32%, var(--line)); border-radius:10px; background:var(--bg-2); color:var(--ink-2); font-size:12px; line-height:1.6; overflow-wrap:anywhere; }
.hd-banner.hd-banner-info { border-color:color-mix(in srgb, var(--accent) 26%, var(--line)); }
.hd-sk { display:block; height:14px; border-radius:6px; background:var(--line-2); margin:8px 0; animation:hd-pulse 1.5s ease-in-out infinite; }
@keyframes hd-pulse { 0%,100% { opacity:.58; } 50% { opacity:.28; } }
.hd-sk.hd-w40 { width:40%; } .hd-sk.hd-w60 { width:60%; } .hd-sk.hd-w80 { width:80%; }
.hd-sk.hd-big { height:34px; width:50%; }
.hd-sysfoot { margin-top:34px; padding-top:14px; border-top:1px solid var(--line-2); font-size:11px; color:var(--muted); display:flex; gap:6px 16px; flex-wrap:wrap; }
.hd-sysfoot .hd-sep { opacity:.5; }
.hd-bankrow { display:block; width:100%; text-align:left; border:0; background:transparent; padding:10px 0; border-top:1px solid var(--line-2); color:inherit; }
.hd-bankrow:first-child { border-top:0; }
.hd-bankrow:hover .hd-bn { color:var(--accent); }
.hd-bankrow .hd-brow { display:flex; align-items:baseline; gap:10px; }
.hd-bankrow .hd-bn { font-size:13.5px; color:var(--ink); min-width:0; flex:1; overflow-wrap:anywhere; transition:color .18s ease; }
.hd-bankrow .hd-bn .hd-prefix { color:var(--muted); font-size:.92em; }
.hd-bankrow .hd-bc { font-family:inherit; font-size:16px; font-variant-numeric:tabular-nums; }
.hd-bankrow .hd-bmeta { font-size:10.5px; color:var(--muted); margin-top:2px; display:flex; gap:8px; }
.hd-bankrow .hd-bbar { height:4px; border-radius:2px; background:var(--hover); margin-top:6px; overflow:hidden; }
.hd-bankrow .hd-bbar i { display:block; height:100%; background:var(--accent); opacity:.55; }
.hd-bankrow[aria-current="true"] .hd-bn { font-weight:600; }
@container hd (max-width: 1040px) {
  .hd-app .hd-cols { grid-template-columns:1fr; gap:22px; }
}
@container hd (max-width: 900px) {
  .hd-app .hd-pages-grid { grid-template-columns:1fr; gap:18px; }
  .hd-app .hd-pagelist { position:static; order:-1; display:flex; overflow-x:auto; border-top:0; border-bottom:1px solid var(--line-2); -webkit-overflow-scrolling:touch; }
  .hd-app .hd-pagelink { flex:none; width:auto; border-bottom:0; padding:9px 12px; white-space:nowrap; }
  .hd-app .hd-pagelink .hd-pm { display:none; }
}
@container hd (max-width: 860px) {
  .hd-app { display:block; overflow-y:auto; }
  .hd-app .hd-side {
    position:static; height:auto; flex-direction:row; align-items:center; gap:12px;
    padding:11px 16px; border-right:0; border-bottom:1px solid var(--line-2);
  }
  .hd-app .hd-brand { width:auto; padding:0; }
  .hd-app .hd-brand-mark { width:26px; height:26px; }
  .hd-app .hd-brand-name { font-size:17px; }
  .hd-app .hd-brand-tag { display:none; }
  .hd-app .hd-nav { display:none; }
  .hd-app .hd-sidefoot { margin:0 0 0 auto; flex-direction:row; align-items:center; padding:0; max-width:52vw; }
  .hd-app .hd-wsblock { display:flex; flex:0 1 auto; min-width:0; max-width:48vw; }
  .hd-app .hd-ws-label, .hd-app .hd-sysline { display:none; }
  .hd-app .hd-wsselect { font-size:13px; padding:6px 24px 6px 9px; }
  .hd-app .hd-crumb { display:none; }
  .hd-app .hd-tb-left { gap:8px; }
  .hd-app .hd-bankwrap { flex:1 1 auto; }
  .hd-app .hd-topbar { padding:8px 16px; min-height:42px; }
  .hd-app .hd-iconbtn { width:40px; height:40px; }
  .hd-app .hd-actions { gap:2px; }
  .hd-app .hd-segbtn { padding:10px 0; }
  .hd-app .hd-suggbtn { padding:9px 13px; }
  .hd-app .hd-btn { min-height:40px; }
  .hd-app .hd-searchbox input, .hd-app .hd-askform textarea { font-size:16px; }
  .hd-app .hd-main { overflow:visible; height:auto; }
  .hd-app .hd-view { padding:18px 16px calc(96px + env(safe-area-inset-bottom)); }
  .hd-app .hd-bottomnav {
    display:grid; grid-template-columns:repeat(5,1fr); position:sticky; bottom:0; z-index:30;
    background:var(--glass); backdrop-filter:blur(16px); -webkit-backdrop-filter:blur(16px);
    border-top:1px solid var(--line-2); padding:5px 4px calc(5px + env(safe-area-inset-bottom));
  }
  .hd-app .hd-bnlink { display:flex; flex-direction:column; align-items:center; justify-content:center; gap:3px; padding:4px 0; border:0; background:transparent; color:var(--muted); font-size:11px; letter-spacing:.02em; }
  .hd-app .hd-bnlink svg { width:20px; height:20px; opacity:.8; }
  .hd-app .hd-bnlink[aria-current="page"] { color:var(--accent); }
  .hd-app .hd-hero-side { text-align:left; }
  .hd-app .hd-chart { height:150px; }
  .hd-app .hd-drow { grid-template-columns:minmax(0,1fr) auto 4.5ch; }
}
@container hd (max-width: 520px) {
  .hd-app .hd-hstat .hd-num { font-size:26px; }
  .hd-app .hd-hero-stats { gap:18px; }
  .hd-app .hd-viewhead { margin-bottom:22px; }
  .hd-app .hd-c-date { font-size:9.5px; }
}
@media (prefers-reduced-motion: reduce) {
  .hd-app *, .hd-app *::before, .hd-app *::after { animation-duration:.001ms !important; animation-iteration-count:1 !important; transition-duration:.001ms !important; scroll-behavior:auto !important; }
}
`

    return { inject: ['slots', 'locale'], apply }
  },
})
