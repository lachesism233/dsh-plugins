window.__ModuleLoader__.load({
  id: '@local/dsh-usage-cost',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useState, useEffect, useMemo, useRef } = React

    const NS = 'localUsageCost'
    const PANEL_ID = 'usage-cost'
    const SNAPSHOT_URL = '/dsh-local-usage/snapshot'
    const RANGES = ['today', '24h', '7d', '30d', 'all']
    const REFRESH_MS = 15000
    const WEEKDAY_KEYS = ['weekday.0', 'weekday.1', 'weekday.2', 'weekday.3', 'weekday.4', 'weekday.5', 'weekday.6']
    const ORIGIN_KEYS = { user: 'origin.user', subagent: 'origin.subagent', side: 'origin.side', rewind: 'origin.rewind' }

    const zh = {
      panel: '用量与费用',
      eyebrow: '本机用量账本',
      title: '用量与费用',
      subtitle: '把每一次模型调用的 token 和估算花费，摊开来看。',
      'range.aria': '统计范围',
      'range.today': '今天',
      'range.24h': '近 24 小时',
      'range.all': '全部',
      'range.30d': '近 30 天',
      'range.7d': '近 7 天',
      'range.summary': '{start} → {end} · 北京时间',
      'range.summary24': '{start} → {end} · 滚动 24 小时 · 北京时间',
      refresh: '刷新',
      refreshing: '正在同步…',
      updated: '更新于 {time}',
      autoRefresh: '每 15 秒自动同步',
      stale: '刷新失败，显示的是 {time} 的读数。',
      incomplete: '有 {n} 个会话未能读取，当前合计可能偏小。',
      loadingTitle: '正在翻开账本…',
      loadingHint: '首次扫描会读完本地会话日志；之后的更新会实时追加。',
      errorTitle: '暂时读不到本地用量',
      errorBody: '本机用量端点没有返回数据，会话日志没有被修改。',
      retry: '重试',
      emptyTitle: '这段时间还没有用量记录',
      emptyBody: '换一个时间范围，或者先和 DSH 聊两句。',
      estimateTag: '估算',
      estimateNote: '按公开牌价与模型目录价回溯估算，不是实际账单',
      'cost.label': '估算总费用',
      'cost.avgDay': '活跃日均花费 {value}（{n} 个有用量日）',
      'cost.avgSession': '平均每会话 {value}',
      'token.label': 'Token 总量',
      'token.exact': '精确 {n} tokens',
      'token.split': '未缓存输入 {input} · 输出 {output}',
      'cache.label': '缓存命中率',
      'cache.note': '缓存读取 {read} / 输入合计 {prompt}',
      'cache.saved': '缓存命中省下 {value}',
      'calls.label': '会话与调用',
      'calls.note': '{turns} 轮 · {requests} 次模型调用',
      'calls.subagent': '子代理 {sessions} 个 · 花费占 {pct}',
      'insight.avgCall': '平均每次调用',
      'insight.avgCallSub': '全部模型调用',
      'insight.avgSession': '平均每会话',
      'insight.avgSessionSub': '按有用量会话',
      'insight.peakShare': '高峰时段花费',
      'insight.peakShareSub': '占全部估算费用',
      'insight.peakSlot': '最烧钱时段',
      'insight.peakSlotSub': '按北京时间归桶',
      'chart.title': '花费趋势',
      'chart.sub': '按北京时间自然日汇总；悬停查看单日明细',
      'chart.subGrain': '按北京时间每 {grain}汇总；悬停查看该时段明细',
      'chart.bars': '柱状',
      'chart.line': '折线',
      'chart.typeAria': '图表类型',
      'chart.metricAria': '趋势指标',
      'chart.cost': '费用',
      'chart.tokens': 'Token',
      'chart.peak': '峰值',
      'chart.pinned': '已固定',
      'chart.readout': '{date} {weekday} · 费用 {cost} · {tokens} tok · {requests} 次调用 · {sessions} 个会话',
      'chart.aria': '每日{metric}柱状图，共 {n} 天',
      'chart.ariaDay': '{metric}{kind}，按北京时间自然日汇总，共 {n} 天',
      'chart.ariaGrain': '{metric} {kind}，按北京时间每 {grain} 汇总，共 {n} 个时段',
      'chart.kindBar': '柱状图',
      'chart.kindLine': '折线图',
      'chart.barAria': '{date}：费用 {cost}，{tokens} tokens，{requests} 次调用',
      'chart.avgDay': '自然日日均 {value} · {days} 天（含无用量日）',
      'chart.peakDay': '单日最高 {date} · {value}',
      'chart.avgBucket': '时段均 {value} · {n} 个时段（含无用量时段）',
      'chart.peakBucket': '峰值时段 {label} · {value}',
      'grain.minutes': '{n} 分钟',
      'grain.hours': '{n} 小时',
      'grain.days': '{n} 天',
      'grain.day': '自然日',
      'grain.week': '周',
      'chart.empty': '当前范围没有可绘制的数据',
      'mix.title': '构成拆解',
      'mix.sub': '钱花在哪儿，token 又花在哪儿',
      'mix.metricAria': '构成指标',
      'mix.cost': '费用构成',
      'mix.tokens': 'Token 构成',
      'mix.totalCost': '估算费用',
      'mix.totalTokens': 'Token 总量',
      'mix.share': '占 {pct}',
      'mix.aria': '{metric}环形图：{summary}',
      'mix.saved': '缓存命中相当于省下 {value}',
      'mix.savedNote': '同样输入若全部未命中，会多花这么多（少花 {pct}）',
      'mix.noSaved': '当前范围内没有缓存命中',
      'mix.hitNote': '缓存命中率 {pct}',
      'mix.reasoning': '其中推理 token {n}，已包含在输出中，不重复计费',
      'mix.empty': '暂无可拆解的用量',
      'bucket.input': '未缓存输入',
      'bucket.cacheRead': '缓存读取',
      'bucket.cacheWrite': '缓存写入',
      'bucket.output': '输出',
      'models.title': '模型开销',
      'models.sub': '按服务商与精确模型名归组',
      'models.sessions': '{n} 个会话',
      'models.requests': '{n} 次调用',
      'models.share': '占 {pct}',
      'models.unpriced': '未定价',
      'models.mixedCount': '共 {n} 个模型',
      'models.clickHint': '点击模型行，可在下方会话明细中筛选',
      'models.empty': '暂无模型记录',
      'models.unknown': '未知模型',
      'models.unknownProvider': '未知服务商',
      'origin.title': '会话来源',
      'origin.user': '主会话',
      'origin.subagent': '子代理',
      'origin.side': '旁支会话',
      'origin.rewind': '回溯',
      'origin.other': '其他',
      'origin.aria': '会话来源的费用占比',
      'ws.title': '工作区排行',
      'ws.sub': '按会话的工作目录归组',
      'ws.none': '未记录工作区',
      'ws.clickHint': '点击工作区行，可在下方会话明细中筛选',
      'ws.empty': '暂无工作区记录',
      'heat.title': '调用节律',
      'heat.sub': '星期 × 小时 · 北京时间 · 颜色越深，估算花费越高',
      'heat.busiest': '最密集：{day} {hour} · {cost}',
      'heat.cell': '{day} {hour} · {cost} · {tokens} tok · {requests} 次调用',
      'heat.empty': '暂无时段数据',
      'heat.aria': '按星期和小时的估算费用热力图',
      'heat.less': '少',
      'heat.more': '多',
      'weekday.0': '周一',
      'weekday.1': '周二',
      'weekday.2': '周三',
      'weekday.3': '周四',
      'weekday.4': '周五',
      'weekday.5': '周六',
      'weekday.6': '周日',
      'table.title': '会话明细',
      'table.sub': '默认按估算费用从高到低；点标题展开完整分项',
      'table.search': '搜索标题、模型、工作区或会话 ID',
      'table.clearSearch': '清除搜索',
      'table.filter': '筛选',
      'table.removeFilter': '移除筛选',
      'table.filterModel': '模型',
      'table.filterWorkspace': '工作区',
      'table.results': '显示 {shown} / {total} 个会话',
      'table.session': '会话',
      'table.model': '模型',
      'table.cost': '估算费用',
      'table.tokens': 'Token',
      'table.calls': '调用',
      'table.last': '最近用量',
      'table.untitled': '未命名会话',
      'table.sortBy': '按{label}排序',
      'table.noMatch': '没有符合条件的会话',
      'table.noMatchHint': '换个关键词，或者清除筛选条件再试。',
      'table.clearAll': '清除搜索与筛选',
      'table.expand': '展开会话分项',
      'table.collapse': '收起会话分项',
      'table.turns': '{n} 轮',
      'unit.sessions': '会话',
      'unit.calls': '次调用',
      'table.tokensTitle': '精确 {total} tokens；未缓存输入 {input}，缓存读取 {read}，输出 {output}',
      'detail.tokensTitle': 'Token 与费用分项',
      'detail.factsTitle': '会话档案',
      'detail.source': '来源',
      'detail.model': '模型',
      'detail.provider': '服务商',
      'detail.workspace': '工作区',
      'detail.created': '创建时间',
      'detail.firstUsage': '首次用量',
      'detail.lastUsage': '最近用量',
      'detail.id': '会话 ID',
      'detail.inherited': '已排除从父会话继承的历史用量，避免重复计费；继承的标题与模型上下文仍然保留',
      'detail.unpriced': '其中 {n} 次调用未匹配到可用牌价，费用未计入。',
      'detail.cacheHit': '缓存命中率 {pct}',
      'detail.activeDays': '活跃 {n} 天',
      'detail.open': '打开会话',
      'detail.openHint': '离开账本，打开这条会话的对话',
      'detail.total': '合计',
      'method.summary': '数据口径、牌价、模型目录与已知限制',
      'method.sourceTitle': '数据从哪来',
      'method.sourceBody': '只读取本机会话日志（包含主会话、子代理与其他来源）。Host 启动或插件加载时扫描一次；当前进程的会话通过持久事件实时追加。点击「刷新」会重新读取全部会话的 live-preferred 快照并补放扫描期间的实时事件，因此也能纳入其他进程的改动、已关闭会话的变化和已删除的会话。',
      'method.tokenTitle': 'Token 怎么算',
      'method.tokenBody': '与内置 tokenUsage 投影一致：取 assistant/message 的最终上报 usage；同一 (turn, step) 的采样互相替换，llm/retry-started 之后的重试另计。未缓存输入、缓存读取、缓存写入、输出互不重叠；reasoningTokens 已包含在输出中，不重复计费。同一 (turn, step) 的重复结算若四个桶完全相同，保留首次结算的时间与路线，不重算费用；缺少有效时间戳的用量样本不计入。',
      'method.costTitle': '费用怎么算',
      'method.costBody': '优先按模型名精确匹配 DeepSeek 官方牌价表（人民币 / 百万 tokens，抓取并缓存 6 小时），再按事件发生时的北京时间时段逐次估算：工作日 9–12、14–18 点为高峰，其余时间、周末与法定节假日为空闲。官方表未匹配的模型按「提供方 + 模型名」匹配 models.dev 公共目录（美元 / 百万 tokens，支持按上下文阶梯价），再按实时 USD→CNY 汇率折算成人民币估算（与官方牌价、目录一并抓取并缓存；默认回退 1 USD = {fallback} CNY，可用环境变量 DSH_USAGE_USD_CNY 固定覆盖）。阶梯阈值按单次样本的未缓存输入 + 缓存读取 + 缓存写入 Token 合计判断，严格大于阈值时启用。官方与目录均未匹配的模型标记为未定价且不计入费用，不套用其他模型价格。分叉会话从父会话继承的历史前缀不计费，但保留标题与模型上下文。这不是实际账单：通过 opencode-go 等渠道、订阅、折扣或不同缓存计费口径运行时，实际扣费可能不同。',
      'method.limitTitle': '已知限制',
      'method.limitBody': '只统计当前 Host 观察到的会话日志：已删除的会话不参与，其他机器或其他 DSH_HOME 的会话不在范围内。2026 年法定节假日已内置；之后年份仅按周一至周五规则计算。DeepSeek 官方牌价与实时汇率每 6 小时过期并重抓，models.dev 目录每 24 小时重抓；过期或刷新失败时沿用上次成功缓存并标记过期，首次无缓存且抓取失败时对应模型显示为未定价（费用显示 — 或 ≥），汇率无缓存时回退 7.2。实时汇率来自公开接口（主源 open.er-api.com，失败时尝试 frankfurter.dev 的 ECB 参考汇率），并非银行成交价；接口更新频率、汇率波动、渠道折扣或计费方式变化都会造成偏差。models.dev 价格是第三方公共目录的美元标价。历史费用按当前牌价、目录与汇率重算，不代表历史实际扣款。时间戳晚于当前时间的用量样本暂不计入，待时间到达后自然出现。',
      'method.priceTitle': 'DeepSeek 官方牌价（CNY / 百万 tokens；空闲 / 高峰）',
      'method.catalogTitle': '其他模型目录（models.dev）',
      'method.catalogSummary': '非 DeepSeek 模型按“提供方 + 模型名”匹配 models.dev 公共目录（当前 {models} 个已定价模型，{providers} 个提供方）；目录以美元 / 百万 tokens 标价，并按 1 USD = {rate} CNY 折算为人民币估算。',
      'method.catalogFresh': '目录抓取于 {time}（北京时间），缓存至 {expires}；来源：{url}。',
      'method.catalogStale': '目录缓存已过期且刷新失败，沿用 {time} 抓取的目录价。',
      'method.catalogRefreshError': '目录最近一次刷新失败，继续使用 {time} 抓取的目录价。',
      'method.catalogUnavailable': '目录尚不可用；非 DeepSeek 模型暂按未定价处理，可点「刷新」重试。',
      'method.fxTitle': '美元 → 人民币汇率（USD/CNY）',
      'method.fxFresh': '实时汇率：1 USD = {rate} CNY（来源：{source}；数据时间 {observed}，抓取于 {time}；缓存至 {expires}，有效期 6 小时）。刷新按钮会与牌价 / 目录同时强制重抓。',
      'method.fxRefreshError': '汇率最近一次刷新失败，继续使用 {time} 抓取的 1 USD = {rate} CNY（来源：{source}）。',
      'method.fxStale': '汇率缓存已过期且刷新失败，沿用 {time} 抓取的 1 USD = {rate} CNY（来源：{source}）；自动重试间隔 2 分钟。',
      'method.fxFallback': '尚未取得实时汇率，暂按 1 USD = {rate} CNY 回退估算；下次成功刷新后自动重算。',
      'method.fxOverride': '当前使用手动固定汇率 1 USD = {rate} CNY（来源：{source}）；显式覆盖时不会请求实时汇率接口。',
      'method.model': '模型',
      'method.version': '版本',
      'method.hit': '缓存命中',
      'method.miss': '缓存未命中',
      'method.output': '输出',
      'method.checked': '抓取于 {time}（北京时间）· 缓存至 {expires} · 有效期 6 小时；来源：DeepSeek API 文档「模型 & 价格」。',
      'method.unavailable': '当前没有可用的 DeepSeek 官方牌价；依赖它的模型费用显示为 — 或 ≥，Token 统计不受影响；其他模型仍按目录价估算。',
      'method.refreshError': '上次牌价刷新失败，继续使用 {time} 抓取的缓存价。',
      'method.stale': '牌价缓存已过期且刷新失败，沿用 {time} 抓取的牌价。',
      'method.footer': '除抓取 DeepSeek 官方牌价与 models.dev 模型目录外，用量计算都在本机完成；不发送遥测。',
      'pricing.unpriced': '有 {n} 次调用（{tokens} tok）未匹配到可用牌价，费用仅合计已定价部分。',
      'pricing.stale': '官方牌价刷新失败，沿用 {time} 抓取的缓存价（已过期）；费用可能不是最新。',
      'pricing.refreshFailed': '官方牌价刷新失败，继续使用 {time} 抓取的缓存价。',
      'pricing.unavailable': 'DeepSeek 官方牌价暂不可用；依赖它的模型费用无法计算，其他模型仍按模型目录价估算，Token 统计不受影响。',
      'sidebar.trigger': '自定义角标',
      'sidebar.triggerAria': '{label}：{state}',
      'sidebar.heading': '侧边栏角标',
      'sidebar.metricLabel': '显示指标',
      'sidebar.rangeLabel': '统计范围',
      'sidebar.rangeCustom': '自定义',
      'sidebar.rangeToday': '今天',
      'sidebar.range24': '近24小时',
      'sidebar.rangeAll': '全部',
      'sidebar.range30': '近30天',
      'sidebar.range7': '近7天',
      'sidebar.from': '开始日期',
      'sidebar.to': '结束日期',
      'sidebar.preview': '角标预览',
      'sidebar.note': '只改变侧边栏入口的角标：显示指标、统计范围与自定义日期。看板自己的时间范围仍由上方工具栏单独控制。',
      'sidebar.customizeHint': '点击侧边栏的「用量与费用」打开看板；在右上角「自定义角标」中可设置角标的指标与时间范围。',
      'sidebar.customIncomplete': '请选择完整的开始日期和结束日期。',
      'sidebar.customOrder': '开始日期不能晚于结束日期。',
      'sidebar.customOutside': '自定义日期需在已有记录范围内：{start} 至 {end}。',
      'sidebar.customNoData': '当前还没有可选的用量记录。',
      'sidebar.customOutsideSaved': '自定义范围超出已有记录（{start} 至 {end}），角标暂显示 —。',
      'sidebar.rangeLine': '范围：{range}（{start} → {end}，北京时间）',
      'sidebar.tokensValue': 'Token 用量：{compact}（精确 {exact} tokens）',
      'sidebar.costValue': '估算费用：{value}',
      'sidebar.estimate': '按公开牌价与模型目录价估算，不是实际账单',
      'sidebar.incomplete': '有 {n} 个会话未能读取，角标数值可能偏小。',
      'sidebar.unpricedAll': '所选范围的调用均未匹配到可用牌价，费用暂不可用。',
      'sidebar.unpricedPartial': '其中 {n} 次调用未匹配到可用牌价，费用仅合计已定价部分。',
      'sidebar.pricingStale': '官方牌价缓存已过期且刷新失败，费用按上次抓取的牌价估算。',
      'sidebar.pricingRefreshFailed': '官方牌价刷新失败，费用按当前缓存牌价估算。',
      'sidebar.pricingUnavailable': 'DeepSeek 官方牌价暂不可用，相关模型费用无法计算。',
      'sidebar.stale': '刷新失败，显示的是上次读取的角标；数据可能已过期。',
    }

    const en = {
      panel: 'Usage & cost',
      eyebrow: 'Local usage ledger',
      title: 'Usage & cost',
      subtitle: "Every model call's tokens and estimated spend, laid out in the open.",
      'range.aria': 'Time range',
      'range.today': 'Today',
      'range.24h': 'Last 24 hours',
      'range.all': 'All time',
      'range.30d': 'Last 30 days',
      'range.7d': 'Last 7 days',
      'range.summary': '{start} → {end} · Beijing time',
      'range.summary24': '{start} → {end} · rolling 24 hours · Beijing time',
      refresh: 'Refresh',
      refreshing: 'Syncing…',
      updated: 'Updated {time}',
      autoRefresh: 'Auto-syncs every 15s',
      stale: 'Refresh failed — showing the reading from {time}.',
      incomplete: '{n} session(s) could not be read; the totals may be low.',
      loadingTitle: 'Opening the ledger…',
      loadingHint: 'The first scan reads local session logs; later updates are appended live.',
      errorTitle: 'Local usage is unavailable',
      errorBody: 'The local usage endpoint returned no data. Your session logs were not modified.',
      retry: 'Try again',
      emptyTitle: 'No usage in this period',
      emptyBody: 'Try another time range, or start a conversation with DSH first.',
      estimateTag: 'Estimate',
      estimateNote: 'Estimated retroactively from public list prices and the model catalog — not an actual bill',
      'cost.label': 'Estimated total cost',
      'cost.avgDay': '{value} per active day ({n} active days)',
      'cost.avgSession': '{value} per session',
      'token.label': 'Total tokens',
      'token.exact': 'Exact: {n} tokens',
      'token.split': 'Uncached input {input} · output {output}',
      'cache.label': 'Cache hit rate',
      'cache.note': 'Cache reads {read} / {prompt} prompt tokens',
      'cache.saved': 'Cache hits saved {value}',
      'calls.label': 'Sessions & calls',
      'calls.note': '{turns} turns · {requests} model calls',
      'calls.subagent': '{sessions} subagent session(s) · {pct} of spend',
      'insight.avgCall': 'Average per call',
      'insight.avgCallSub': 'Across all model calls',
      'insight.avgSession': 'Average per session',
      'insight.avgSessionSub': 'Across sessions with usage',
      'insight.peakShare': 'Peak-hour spend',
      'insight.peakShareSub': 'of estimated cost',
      'insight.peakSlot': 'Costliest slot',
      'insight.peakSlotSub': 'Beijing-time buckets',
      'chart.title': 'Spend trend',
      'chart.sub': 'Daily totals in Beijing time; hover for a day’s details',
      'chart.subGrain': 'Buckets of {grain} in Beijing time; hover for details',
      'chart.bars': 'Bars',
      'chart.line': 'Line',
      'chart.typeAria': 'Chart type',
      'chart.metricAria': 'Trend metric',
      'chart.cost': 'Cost',
      'chart.tokens': 'Tokens',
      'chart.peak': 'Peak',
      'chart.pinned': 'Pinned',
      'chart.readout': '{date} {weekday} · cost {cost} · {tokens} tok · {requests} calls · {sessions} sessions',
      'chart.aria': 'Daily {metric} bar chart, {n} days',
      'chart.ariaDay': '{metric} {kind}, daily Beijing time, {n} days',
      'chart.barAria': '{date}: cost {cost}, {tokens} tokens, {requests} calls',
      'chart.avgDay': 'Calendar-day average {value} · {days} days (incl. zero days)',
      'chart.peakDay': 'Best day {date} · {value}',
      'chart.ariaGrain': '{metric} {kind} in Beijing time, {grain} buckets, {n} buckets total',
      'chart.kindBar': 'bar chart',
      'chart.kindLine': 'line chart',
      'chart.avgBucket': 'Bucket average {value} · {n} buckets (incl. zero buckets)',
      'chart.peakBucket': 'Peak bucket {label} · {value}',
      'grain.minutes': '{n} min',
      'grain.hours': '{n}h',
      'grain.days': '{n} days',
      'grain.day': 'day',
      'grain.week': '1 week',
      'chart.empty': 'Nothing to plot in this range',
      'mix.title': 'Where it goes',
      'mix.sub': 'Where the money went, and where the tokens went',
      'mix.metricAria': 'Composition metric',
      'mix.cost': 'Cost mix',
      'mix.tokens': 'Token mix',
      'mix.totalCost': 'Estimated cost',
      'mix.totalTokens': 'Total tokens',
      'mix.share': '{pct} of total',
      'mix.aria': '{metric} donut: {summary}',
      'mix.saved': 'Cache hits saved {value}',
      'mix.savedNote': 'What those tokens would have added at the full miss price ({pct} saved)',
      'mix.noSaved': 'No cache hits in this range',
      'mix.hitNote': '{pct} cache hit rate',
      'mix.reasoning': '{n} reasoning tokens are included inside output and are not counted twice',
      'mix.empty': 'No usage to break down',
      'bucket.input': 'Uncached input',
      'bucket.cacheRead': 'Cache read',
      'bucket.cacheWrite': 'Cache write',
      'bucket.output': 'Output',
      'models.title': 'Spend by model',
      'models.sub': 'Grouped by provider and exact model name',
      'models.sessions': '{n} sessions',
      'models.requests': '{n} calls',
      'models.share': '{pct} of spend',
      'models.unpriced': 'Unpriced',
      'models.mixedCount': '{n} models used',
      'models.clickHint': 'Click a model row to filter the session ledger below',
      'models.empty': 'No model usage yet',
      'models.unknown': 'Unknown model',
      'models.unknownProvider': 'Unknown provider',
      'origin.title': 'Session origin',
      'origin.user': 'Main sessions',
      'origin.subagent': 'Subagents',
      'origin.side': 'Side sessions',
      'origin.rewind': 'Rewind',
      'origin.other': 'Other',
      'origin.aria': 'Spend by session origin',
      'ws.title': 'Spend by workspace',
      'ws.sub': 'Sessions grouped by working directory',
      'ws.none': 'No workspace recorded',
      'ws.clickHint': 'Click a workspace row to filter the session ledger below',
      'ws.empty': 'No workspace usage yet',
      'heat.title': 'Usage rhythm',
      'heat.sub': 'Weekday × hour · Beijing time · deeper colour means more spend',
      'heat.busiest': 'Busiest: {day} {hour} · {cost}',
      'heat.cell': '{day} {hour} · {cost} · {tokens} tok · {requests} calls',
      'heat.empty': 'No hourly data yet',
      'heat.aria': 'Estimated spend heatmap by weekday and hour',
      'heat.less': 'Less',
      'heat.more': 'More',
      'weekday.0': 'Mon',
      'weekday.1': 'Tue',
      'weekday.2': 'Wed',
      'weekday.3': 'Thu',
      'weekday.4': 'Fri',
      'weekday.5': 'Sat',
      'weekday.6': 'Sun',
      'table.title': 'Session ledger',
      'table.sub': 'Highest estimated cost first; open a title for the full breakdown',
      'table.search': 'Search titles, models, workspaces, or session IDs',
      'table.clearSearch': 'Clear search',
      'table.filter': 'Filter',
      'table.removeFilter': 'Remove filter',
      'table.filterModel': 'Model',
      'table.filterWorkspace': 'Workspace',
      'table.results': 'Showing {shown} of {total} sessions',
      'table.session': 'Session',
      'table.model': 'Model',
      'table.cost': 'Est. cost',
      'table.tokens': 'Tokens',
      'table.calls': 'Calls',
      'table.last': 'Last usage',
      'table.untitled': 'Untitled session',
      'table.sortBy': 'Sort by {label}',
      'table.noMatch': 'No sessions match',
      'table.noMatchHint': 'Try another keyword, or clear the filters and search.',
      'table.clearAll': 'Clear search and filters',
      'table.expand': 'Show session breakdown',
      'table.collapse': 'Hide session breakdown',
      'table.turns': '{n} turns',
      'unit.sessions': 'sessions',
      'unit.calls': 'calls',
      'table.tokensTitle': 'Exact {total} tokens; uncached input {input}, cache read {read}, output {output}',
      'detail.tokensTitle': 'Tokens and cost',
      'detail.factsTitle': 'Session facts',
      'detail.source': 'Origin',
      'detail.model': 'Model',
      'detail.provider': 'Provider',
      'detail.workspace': 'Workspace',
      'detail.created': 'Created',
      'detail.firstUsage': 'First usage',
      'detail.lastUsage': 'Last usage',
      'detail.id': 'Session ID',
      'detail.inherited': 'Inherited parent usage was excluded from billing; the inherited title and model context were kept',
      'detail.unpriced': '{n} call(s) had no matching available rate and are excluded from cost.',
      'detail.cacheHit': '{pct} cache hit rate',
      'detail.activeDays': '{n} active days',
      'detail.open': 'Open session',
      'detail.openHint': 'Leave the ledger and open this conversation',
      'detail.total': 'Total',
      'method.summary': 'Method, pricing, model catalog, and known limits',
      'method.sourceTitle': 'Where the data comes from',
      'method.sourceBody': 'Reads only local session logs (main sessions, subagents, and other origins). The Host scans once at startup or plugin load; sessions in this process append through durable events. “Refresh” re-reads every session’s live-preferred snapshot and replays realtime events that arrived during the scan, so it also reconciles other-process changes, closed sessions, and deletions.',
      'method.tokenTitle': 'How tokens are counted',
      'method.tokenBody': 'Matches the shipped tokenUsage projection: the final reported usage of assistant/message wins; samples for the same (turn, step) replace one another, while a retry after llm/retry-started is counted separately. Uncached input, cache read, cache write, and output are disjoint buckets; reasoningTokens sit inside output and are not counted twice. A repeated settlement with the same four buckets keeps the first timestamp, route and cost; samples without a valid timestamp are not counted.',
      'method.costTitle': 'How cost is estimated',
      'method.costBody': 'Samples are first matched by exact model name to the official DeepSeek rate table (CNY per million tokens, fetched and cached for 6 hours) and priced for their Beijing-time window: weekdays 09:00–12:00 and 14:00–18:00 are peak; all other hours, weekends, and statutory holidays are off-peak. Models without an official DeepSeek match are looked up by “provider + model” in the public models.dev catalog (USD per million tokens, including context-tier pricing) and converted at the live USD→CNY exchange rate for an RMB estimate (fetched and cached alongside official rates and the catalog; falls back to 1 USD = {fallback} CNY, while DSH_USAGE_USD_CNY pins a fixed override). A context tier applies when the sample’s uncached input + cache read + cache write tokens strictly exceed its threshold. Models absent from both sources are marked unpriced and excluded from cost instead of borrowing another model’s rates. A forked session’s inherited parent prefix is not billed again, while its inherited title and model context are kept. This is not an actual bill: third-party routes such as opencode-go, subscriptions, discounts, or different cache billing rules may charge differently.',
      'method.limitTitle': 'Known limits',
      'method.limitBody': 'Only logs observable by this Host are counted: deleted sessions do not participate, and other machines or DSH_HOME locations are out of scope. Statutory holidays for 2026 are built in; later years follow the Monday–Friday rule only. DeepSeek official rates and the live exchange rate expire and are re-fetched every 6 hours; the models.dev catalog is refreshed every 24 hours. On expiry or failed refresh the last successful cache is kept and marked stale; with no cache and a failed fetch the affected models are unpriced (cost shows — or ≥), and the exchange rate falls back to 7.2 when unavailable. The live rate comes from public endpoints (primary open.er-api.com, with frankfurter.dev ECB reference rates as fallback) and is not a bank transaction rate; provider update cadence, FX moves, channel discounts, or billing-rule differences can cause drift. models.dev prices are third-party public USD list prices. Historical usage is repriced at current rates, catalog prices, and the current exchange rate, not at what was actually charged in the past. Usage samples timestamped after the current time are excluded until that time arrives.',
      'method.priceTitle': 'DeepSeek official rates (CNY / 1M tokens; off-peak / peak)',
      'method.catalogTitle': 'Other model catalog (models.dev)',
      'method.catalogSummary': 'Non-DeepSeek models are matched by “provider + model” in the public models.dev catalog ({models} priced models across {providers} providers); catalog prices are USD per million tokens and converted at 1 USD = {rate} CNY for an RMB estimate.',
      'method.catalogFresh': 'Catalog fetched {time} (Beijing), cached until {expires}; source: {url}.',
      'method.catalogStale': 'The catalog cache expired and refresh failed; using catalog prices fetched {time}.',
      'method.catalogRefreshError': 'The last catalog refresh failed; still using catalog prices fetched {time}.',
      'method.catalogUnavailable': 'The catalog is not available yet; non-DeepSeek models are treated as unpriced until the next successful refresh.',
      'method.fxTitle': 'US dollar → Chinese yuan exchange rate (USD/CNY)',
      'method.fxFresh': 'Live rate: 1 USD = {rate} CNY (source: {source}; data time {observed}, fetched {time}; cached until {expires}, 6-hour TTL). Refresh re-fetches the rate together with prices and the catalog.',
      'method.fxRefreshError': 'The last exchange-rate refresh failed; still using 1 USD = {rate} CNY fetched {time} (source: {source}).',
      'method.fxStale': 'The exchange-rate cache expired and refresh failed; using 1 USD = {rate} CNY fetched {time} (source: {source}); automatic retry is 2 minutes.',
      'method.fxFallback': 'No live exchange rate is available yet; estimating with the fallback 1 USD = {rate} CNY until the next successful refresh.',
      'method.fxOverride': 'A fixed manual exchange rate is active: 1 USD = {rate} CNY (source: {source}); live FX endpoints are not requested while an explicit override is set.',
      'method.model': 'Model',
      'method.version': 'Version',
      'method.hit': 'Cache hit',
      'method.miss': 'Cache miss',
      'method.output': 'Output',
      'method.checked': 'Fetched {time} (Beijing) · cached until {expires} · 6-hour TTL; source: DeepSeek API Docs, Models & pricing.',
      'method.unavailable': 'No official DeepSeek rates are available right now; models that depend on them show — or ≥ for cost, token counts are unaffected, and other models still use catalog prices.',
      'method.refreshError': 'The last rate refresh failed; still using rates fetched {time}.',
      'method.stale': 'The rate cache expired and refresh failed; using rates fetched {time}.',
      'method.footer': 'Apart from fetching DeepSeek’s official rates and the models.dev catalog, everything is computed locally; no telemetry is sent.',
      'pricing.unpriced': '{n} call(s) ({tokens} tok) have no matching available rate; cost includes priced calls only.',
      'pricing.stale': 'Official rate refresh failed; using expired cached rates fetched {time}. Cost may be out of date.',
      'pricing.refreshFailed': 'Official rate refresh failed; still using cached rates fetched {time}.',
      'pricing.unavailable': 'DeepSeek official rates are unavailable, so cost cannot be estimated for models that depend on them; other models still use catalog prices, and token counts are unaffected.',
      'sidebar.trigger': 'Customize badge',
      'sidebar.triggerAria': '{label}: {state}',
      'sidebar.heading': 'Sidebar badge',
      'sidebar.metricLabel': 'Metric',
      'sidebar.rangeLabel': 'Period',
      'sidebar.rangeCustom': 'Custom',
      'sidebar.rangeToday': 'Today',
      'sidebar.range24': '24h',
      'sidebar.rangeAll': 'All',
      'sidebar.range30': '30d',
      'sidebar.range7': '7d',
      'sidebar.from': 'Start date',
      'sidebar.to': 'End date',
      'sidebar.preview': 'Badge preview',
      'sidebar.note': 'Changes only the sidebar badge: metric, period and custom dates. The dashboard period stays controlled separately by the toolbar above.',
      'sidebar.customizeHint': 'Open Usage & cost from the sidebar; change the badge metric and period under “Customize badge” at the top right.',
      'sidebar.customIncomplete': 'Choose both a start date and an end date.',
      'sidebar.customOrder': 'The start date must not be after the end date.',
      'sidebar.customOutside': 'Custom dates must stay within the recorded range: {start} – {end}.',
      'sidebar.customNoData': 'There is no recorded usage to select yet.',
      'sidebar.customOutsideSaved': 'The custom range is outside recorded coverage ({start} – {end}); the badge shows —.',
      'sidebar.rangeLine': 'Period: {range} ({start} → {end}, Beijing time)',
      'sidebar.tokensValue': 'Token usage: {compact} ({exact} exact tokens)',
      'sidebar.costValue': 'Estimated cost: {value}',
      'sidebar.estimate': 'Estimated from public list prices and catalog rates; not an actual bill',
      'sidebar.incomplete': '{n} session(s) could not be read; the badge value may be low.',
      'sidebar.unpricedAll': 'No call in this period has a matching available rate, so cost is unavailable.',
      'sidebar.unpricedPartial': '{n} call(s) have no matching available rate; cost covers priced calls only.',
      'sidebar.pricingStale': 'The official rate cache expired and refresh failed; cost uses the last fetched rates.',
      'sidebar.pricingRefreshFailed': 'Official rate refresh failed; cost uses the cached rates.',
      'sidebar.pricingUnavailable': 'DeepSeek official rates are unavailable, so cost cannot be estimated for models that depend on them.',
      'sidebar.stale': 'Refresh failed; showing the last badge reading. Data may be stale.',
    }

    const dictionaries = { zh, en }
    const EMPTY_STATE = { snap: null, status: 'idle', refreshing: false, error: null }

    function cx() {
      return Array.prototype.slice.call(arguments).filter(Boolean).join(' ')
    }

    function makeTranslator(t) {
      if (typeof t === 'function') return t
      return (key, params) => {
        let value = (en[key] !== undefined ? en[key] : zh[key] !== undefined ? zh[key] : key)
        if (params) for (const [name, replacement] of Object.entries(params)) value = value.split('{' + name + '}').join(String(replacement))
        return value
      }
    }

    function pad2(value) {
      return String(value).padStart(2, '0')
    }

    function formatCompactTokens(value) {
      const n = Number(value)
      if (!Number.isFinite(n) || n <= 0) return '0'
      if (n < 1000) return String(Math.round(n))
      if (n < 999950) return (n / 1e3).toFixed(1) + 'K'
      if (n < 999950000) return (n / 1e6).toFixed(2) + 'M'
      return (n / 1e9).toFixed(2) + 'B'
    }

    function formatExact(value) {
      const n = Number(value)
      if (!Number.isFinite(n)) return '0'
      try {
        return Math.round(n).toLocaleString('en-US')
      } catch {
        return String(Math.round(n))
      }
    }

    function formatCost(costNano) {
      const n = Number(costNano)
      if (!Number.isFinite(n)) return '—'
      const value = n / 1e9
      const abs = Math.abs(value)
      if (abs === 0) return '¥0.00'
      if (abs < 0.00001) return '<¥0.00001'
      if (abs < 0.001) return '¥' + abs.toFixed(5)
      if (abs < 0.01) return '¥' + abs.toFixed(4)
      if (abs < 1) return '¥' + abs.toFixed(3)
      try {
        return '¥' + abs.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
      } catch {
        return '¥' + abs.toFixed(2)
      }
    }

    function costText(costNano, requests, unpricedRequests) {
      const total = Number(requests) || 0
      const unpriced = Number(unpricedRequests) || 0
      if (total > 0 && unpriced >= total) return '—'
      return (unpriced > 0 ? '≥ ' : '') + formatCost(costNano)
    }

    function entryCostText(entry) {
      return entry ? costText(entry.costNano, entry.requests, entry.unpricedRequests) : formatCost(0)
    }

    function formatShare(part, total, digits) {
      const p = Number(part)
      const t = Number(total)
      if (!(t > 0) || !Number.isFinite(p)) return '—'
      const pct = Math.max(0, p) / t * 100
      if (pct > 0 && pct < 0.05) return '<0.1%'
      return pct.toFixed(digits === undefined ? 1 : digits) + '%'
    }

    function formatRate(value) {
      const n = Number(value)
      if (!Number.isFinite(n)) return '—'
      return String(n)
    }

    function promptTokensOf(tokens) {
      return (tokens.uncachedInputTokens || 0) + (tokens.cacheReadTokens || 0) + (tokens.cacheWriteTokens || 0)
    }

    function cacheHitPct(tokens) {
      if (!tokens) return null
      const prompt = promptTokensOf(tokens)
      if (prompt <= 0) return null
      return formatShare(tokens.cacheReadTokens || 0, prompt, 1)
    }

    function totalOf(tokens) {
      if (!tokens) return 0
      return (tokens.uncachedInputTokens || 0) + (tokens.cacheReadTokens || 0)
        + (tokens.cacheWriteTokens || 0) + (tokens.outputTokens || 0)
    }

    function plus8(ms) {
      return new Date(Number(ms) + 8 * 60 * 60 * 1000)
    }

    function formatClock(ms) {
      if (!Number.isFinite(Number(ms))) return '—'
      const d = plus8(ms)
      return pad2(d.getUTCHours()) + ':' + pad2(d.getUTCMinutes()) + ':' + pad2(d.getUTCSeconds())
    }

    function formatDateTime(ms) {
      if (!Number.isFinite(Number(ms))) return '—'
      const d = plus8(ms)
      return d.toISOString().slice(0, 10) + ' ' + pad2(d.getUTCHours()) + ':' + pad2(d.getUTCMinutes())
    }

    function formatShortDateTime(ms) {
      if (!Number.isFinite(Number(ms))) return '—'
      const d = plus8(ms)
      return d.toISOString().slice(5, 10) + ' ' + pad2(d.getUTCHours()) + ':' + pad2(d.getUTCMinutes())
    }

    function shortDay(date) {
      return typeof date === 'string' ? date.slice(5) : '—'
    }

    function weekdayOfDate(date) {
      if (typeof date !== 'string') return 0
      return (new Date(date + 'T00:00:00Z').getUTCDay() + 6) % 7
    }

    function weekdayOfMs(ms) {
      if (!Number.isFinite(Number(ms))) return 0
      return (plus8(ms).getUTCDay() + 6) % 7
    }

    const TREND_GRAINS = [5, 10, 15, 30, 60, 120, 180, 240, 360, 480, 720, 1440, 2880, 4320, 10080]
    const TREND_MIN_SLOT_PX = 10
    const TREND_Y_AXIS_PX = 54
    const TREND_FALLBACK_WIDTH = 960
    const MINUTE_MS = 60 * 1000
    const DAY_MS = 24 * 60 * 60 * 1000

    function beijingDayStartMs(date) {
      const [year, month, day] = String(date || '').split('-').map(Number)
      return Date.UTC(year, month - 1, day) - 8 * 60 * 60 * 1000
    }

    function beijingDateOfMs(ms) {
      return plus8(ms).toISOString().slice(0, 10)
    }

    function beijingClockOfMs(ms) {
      const d = plus8(ms)
      return pad2(d.getUTCHours()) + ':' + pad2(d.getUTCMinutes())
    }

    function trendRangeBounds(snap) {
      const range = snap && snap.range ? snap.range : null
      if (range && range.id === '24h' && Number.isFinite(Number(range.startAt)) && Number.isFinite(Number(range.endAt))) {
        const startMs = Number(range.startAt)
        const endMs = Number(range.endAt)
        return { startMs, endMs, spanMinutes: Math.max(1, Math.round((endMs - startMs) / MINUTE_MS)), rolling: true }
      }
      const startMs = beijingDayStartMs(snap && snap.range ? snap.range.startDate : '')
      const endMs = beijingDayStartMs(snap && snap.range ? snap.range.endDate : '') + DAY_MS
      return { startMs, endMs, spanMinutes: Math.max(1, Math.round((endMs - startMs) / MINUTE_MS)), rolling: false }
    }

    function trendGridForGrain(snap, grainMinutes) {
      const bounds = trendRangeBounds(snap)
      const grainMs = grainMinutes * MINUTE_MS
      let gridStart = bounds.startMs
      if (bounds.rolling) {
        const dayAnchor = beijingDayStartMs(snap.range.startDate)
        gridStart = dayAnchor + Math.floor((bounds.startMs - dayAnchor) / grainMs) * grainMs
      }
      const count = Math.max(1, Math.ceil((bounds.endMs - gridStart) / grainMs))
      return { gridStart, count, bounds }
    }

    function chooseTrendGrain(snap, contentWidth) {
      const width = Number.isFinite(Number(contentWidth)) && Number(contentWidth) > 0
        ? Number(contentWidth)
        : TREND_FALLBACK_WIDTH
      const plotWidth = Math.max(120, width - TREND_Y_AXIS_PX)
      const maxBuckets = Math.max(1, Math.floor(plotWidth / TREND_MIN_SLOT_PX))
      const hasMinutes = Boolean(snap && snap.range && (snap.range.id === 'today' || snap.range.id === '24h') && Array.isArray(snap.minutes))
      const candidates = TREND_GRAINS.filter((grain) => grain >= 60 || hasMinutes)
      for (const grain of candidates) {
        if (trendGridForGrain(snap, grain).count <= maxBuckets) return grain
      }
      return candidates[candidates.length - 1]
    }

    function trendGrainLabel(t, minutes) {
      if (minutes === 1440) return t('grain.day')
      if (minutes === 10080) return t('grain.week')
      if (minutes < 60) return t('grain.minutes', { n: String(minutes) })
      if (minutes < 1440) return t('grain.hours', { n: String(minutes / 60) })
      return t('grain.days', { n: String(minutes / 1440) })
    }

    function buildTrendPoints(snap, grainMinutes) {
      const grainMs = grainMinutes * MINUTE_MS
      const rolling24h = Boolean(snap.range && snap.range.id === '24h')
      const { gridStart, count, bounds } = trendGridForGrain(snap, grainMinutes)
      const points = []
      for (let index = 0; index < count; index++) {
        // Rolling 24h buckets stay aligned to Beijing clock boundaries; their
        // first/last bucket may only carry data inside the actual window.
        const start = gridStart + index * grainMs
        const end = rolling24h ? start + grainMs : Math.min(start + grainMs, bounds.endMs)
        const date = beijingDateOfMs(start)
        const endDate = beijingDateOfMs(end - 1)
        const multiDay = grainMinutes > 1440
        let xLabel
        let displayLabel
        if (grainMinutes === 1440) {
          xLabel = shortDay(date)
          displayLabel = shortDay(date)
        } else if (multiDay) {
          xLabel = shortDay(date)
          displayLabel = date === endDate ? shortDay(date) : shortDay(date) + '–' + shortDay(endDate)
        } else {
          const startClock = beijingClockOfMs(start)
          const endDay = beijingDateOfMs(end)
          const endsAtMidnight = beijingClockOfMs(end) === '00:00'
          const endClock = endsAtMidnight ? '24:00' : beijingClockOfMs(end)
          displayLabel = endDay === date || endsAtMidnight
            ? startClock + '–' + endClock
            : startClock + '–' + shortDay(endDay) + ' ' + endClock
          xLabel = snap.range.id === 'today' ? beijingClockOfMs(start) : shortDay(date) + ' ' + beijingClockOfMs(start)
        }
        points.push({
          index,
          key: 't' + start,
          startMs: start,
          endMs: end,
          date,
          endDate,
          xLabel,
          displayLabel,
          ariaDate: grainMinutes === 1440
            ? date
            : multiDay
              ? (date === endDate ? date : date + '–' + endDate)
              : date + ' ' + displayLabel,
          costNano: 0,
          tokens: 0,
          requests: 0,
          savedNano: 0,
          unpricedRequests: 0,
          unpricedTokens: 0,
          sessions: grainMinutes === 1440 && !rolling24h ? 0 : null,
        })
      }

      const add = (point, entry) => {
        point.costNano += entry.costNano || 0
        point.tokens += entry.tokens || 0
        point.requests += entry.requests || 0
        point.savedNano += entry.savedNano || 0
        point.unpricedRequests += entry.unpricedRequests || 0
        point.unpricedTokens += entry.unpricedTokens || 0
      }

      if (grainMinutes >= 1440 && !rolling24h) {
        for (const day of snap.days || []) {
          const index = Math.floor((beijingDayStartMs(day.date) - gridStart) / grainMs)
          if (index < 0 || index >= count) continue
          add(points[index], day)
          if (grainMinutes === 1440) points[index].sessions += day.sessions || 0
        }
      } else {
        const source = (rolling24h || grainMinutes < 60) ? (snap.minutes || []) : (snap.hours || [])
        for (const entry of source) {
          if (!entry || !Number.isFinite(entry.time)) continue
          const index = Math.floor((entry.time - gridStart) / grainMs)
          if (index < 0 || index >= count) continue
          add(points[index], entry)
        }
      }
      return points
    }

    function smoothTrendPaths(coords) {
      if (coords.length === 0) return { line: '', area: '' }
      const first = coords[0]
      const last = coords[coords.length - 1]
      if (coords.length === 1) {
        const x = first.x.toFixed(3)
        const y = first.y.toFixed(3)
        return {
          line: 'M ' + x + ' ' + y,
          area: 'M ' + x + ' 100 L ' + x + ' ' + y + ' L ' + x + ' 100 Z',
        }
      }
      const n = coords.length
      const h = []
      const delta = []
      for (let i = 0; i < n - 1; i++) {
        h[i] = coords[i + 1].x - coords[i].x
        delta[i] = (coords[i + 1].y - coords[i].y) / h[i]
      }
      const tangent = new Array(n).fill(0)
      if (n === 2) {
        tangent[0] = delta[0]
        tangent[1] = delta[0]
      } else {
        for (let i = 1; i < n - 1; i++) {
          if (delta[i - 1] * delta[i] <= 0) {
            tangent[i] = 0
          } else {
            const w1 = 2 * h[i] + h[i - 1]
            const w2 = h[i] + 2 * h[i - 1]
            tangent[i] = (w1 + w2) / (w1 / delta[i - 1] + w2 / delta[i])
          }
        }
        const edge = (h0, h1, m0, m1) => {
          if (m0 === 0) return 0
          let d = ((2 * h0 + h1) * m0 - h0 * m1) / (h0 + h1)
          if (d * m0 <= 0) d = 0
          else if (m0 * m1 <= 0 && Math.abs(d) > 3 * Math.abs(m0)) d = 3 * m0
          return d
        }
        tangent[0] = edge(h[0], h[1], delta[0], delta[1])
        tangent[n - 1] = edge(h[n - 2], h[n - 3], delta[n - 2], delta[n - 3])
      }
      const fmt = (value) => value.toFixed(3)
      let line = 'M ' + fmt(first.x) + ' ' + fmt(first.y)
      for (let i = 0; i < n - 1; i++) {
        const a = coords[i]
        const b = coords[i + 1]
        const c1x = a.x + h[i] / 3
        const c1y = a.y + tangent[i] * h[i] / 3
        const c2x = b.x - h[i] / 3
        const c2y = b.y - tangent[i + 1] * h[i] / 3
        line += ' C ' + fmt(c1x) + ' ' + fmt(c1y) + ' ' + fmt(c2x) + ' ' + fmt(c2y) + ' ' + fmt(b.x) + ' ' + fmt(b.y)
      }
      const area = line + ' L ' + fmt(last.x) + ' 100 L ' + fmt(first.x) + ' 100 Z'
      return { line, area }
    }

    function originLabel(t, origin) {
      const key = ORIGIN_KEYS[origin]
      return key ? t(key) : t('origin.other')
    }

    function workspaceLabel(t, session) {
      if (!session.cwd) return t('ws.none')
      const parts = String(session.cwd).split(/[\\/]+/).filter(Boolean)
      return parts.length ? parts[parts.length - 1] : String(session.cwd)
    }

    function bucketRows(tokens, costByBucket) {
      const c = costByBucket || {}
      return [
        { key: 'input', labelKey: 'bucket.input', tokens: tokens.uncachedInputTokens || 0, costNano: c.inputNano || 0 },
        { key: 'cacheRead', labelKey: 'bucket.cacheRead', tokens: tokens.cacheReadTokens || 0, costNano: c.cacheReadNano || 0 },
        { key: 'cacheWrite', labelKey: 'bucket.cacheWrite', tokens: tokens.cacheWriteTokens || 0, costNano: c.cacheWriteNano || 0 },
        { key: 'output', labelKey: 'bucket.output', tokens: tokens.outputTokens || 0, costNano: c.outputNano || 0 },
      ].filter((row) => row.tokens > 0 || row.costNano > 0)
    }

    function originColorClass(origin) {
      if (origin === 'user') return 'luc-origin-user'
      if (origin === 'subagent') return 'luc-origin-subagent'
      if (origin === 'side') return 'luc-origin-side'
      if (origin === 'rewind') return 'luc-origin-rewind'
      return 'luc-origin-other'
    }

    function topHeatCell(snap) {
      let top = -1
      let bestCost = 0
      let bestRequests = 0
      const costs = snap.heatmap.costNano
      const requests = snap.heatmap.requests
      for (let i = 0; i < costs.length; i++) {
        if (costs[i] > bestCost || (costs[i] === bestCost && requests[i] > bestRequests)) {
          top = i
          bestCost = costs[i]
          bestRequests = requests[i]
        }
      }
      if (top < 0 || bestCost <= 0) return null
      return {
        index: top,
        weekday: Math.floor(top / 24),
        hour: top % 24,
        costNano: bestCost,
        tokens: snap.heatmap.tokens[top],
        requests: requests[top],
      }
    }

    function createUsageStore(options = {}) {
      const view = options.view === 'badge' ? 'badge' : ''
      const states = {}
      for (const range of RANGES) states[range] = { ...EMPTY_STATE }
      const tickets = {}
      const inflight = {}
      const wanted = new Set()
      const watchers = new Map()
      const listeners = new Map()
      const doc = typeof document !== 'undefined' ? document : null
      let timer = null
      let visibilityAttached = false
      let disposed = false

      function get(range) {
        return states[range] || states.all
      }

      function emit(range) {
        const targets = listeners.get(range)
        if (!targets) return
        for (const listener of Array.from(targets)) {
          try { listener() } catch {}
        }
      }

      function set(range, patch) {
        states[range] = { ...states[range], ...patch }
        emit(range)
      }

      function onVisibility() {
        if (disposed) return
        if (!doc || doc.visibilityState === 'visible') {
          for (const range of wanted) void load(range)
        }
      }

      function tick() {
        if (disposed) return
        if (doc && doc.visibilityState === 'hidden') return
        for (const range of wanted) void load(range)
      }

      function startPolling() {
        if (timer === null && typeof setInterval === 'function') timer = setInterval(tick, REFRESH_MS)
        if (!visibilityAttached && doc && typeof doc.addEventListener === 'function') {
          doc.addEventListener('visibilitychange', onVisibility)
          visibilityAttached = true
        }
      }

      function stopPolling() {
        if (timer !== null) { clearInterval(timer); timer = null }
        if (visibilityAttached && doc && typeof doc.removeEventListener === 'function') {
          doc.removeEventListener('visibilitychange', onVisibility)
          visibilityAttached = false
        }
      }

      function load(range, options) {
        if (disposed) return Promise.resolve()
        if (!states[range]) range = 'all'
        const opts = options || {}
        if (inflight[range] && !opts.force) return inflight[range]
        const ticket = (tickets[range] || 0) + 1
        tickets[range] = ticket
        const existing = states[range]
        if (!existing.snap) set(range, { status: 'loading', refreshing: false, error: null })
        else if (opts.force) set(range, { status: 'ready', refreshing: true, error: null })
        const task = Promise.resolve().then(async () => {
          try {
            const query = new URLSearchParams({ range })
            if (view) query.set('view', view)
            if (opts.refresh) query.set('refresh', '1')
            const response = await fetch(SNAPSHOT_URL + '?' + query.toString(), {
              method: 'GET',
              credentials: 'same-origin',
              cache: 'no-store',
              headers: { Accept: 'application/json' },
            })
            if (!response.ok) throw new Error('HTTP ' + response.status)
            const data = await response.json()
            if (!data || data.ok !== true) throw new Error('invalid snapshot')
            if (disposed || ticket !== tickets[range]) return
            set(range, { snap: data, status: 'ready', refreshing: false, error: null })
          } catch (error) {
            if (disposed || ticket !== tickets[range]) return
            const previous = states[range]
            set(range, {
              status: previous.snap ? 'stale' : 'failed',
              refreshing: false,
              error: error && error.message ? error.message : String(error),
            })
          } finally {
            if (inflight[range] === task) delete inflight[range]
          }
        })
        inflight[range] = task
        return task
      }

      function refresh(options) {
        const opts = options || {}
        const ranges = wanted.size > 0 ? Array.from(wanted) : ['all']
        return Promise.all(ranges.map((range) => load(range, { force: true, refresh: opts.rescan === true })))
      }

      function subscribe(listener, range) {
        if (!states[range]) range = 'all'
        let targets = listeners.get(range)
        if (!targets) {
          targets = new Set()
          listeners.set(range, targets)
        }
        targets.add(listener)
        startPolling()
        return () => {
          targets.delete(listener)
          if (targets.size === 0) listeners.delete(range)
          if (listeners.size === 0) stopPolling()
        }
      }

      // Only ranges with a mounted consumer belong in the poll / manual-refresh set.
      function retain(range) {
        if (!states[range]) range = 'all'
        watchers.set(range, (watchers.get(range) || 0) + 1)
        wanted.add(range)
        let released = false
        return () => {
          if (released) return
          released = true
          const remaining = (watchers.get(range) || 1) - 1
          if (remaining > 0) watchers.set(range, remaining)
          else { watchers.delete(range); wanted.delete(range) }
        }
      }

      function dispose() {
        disposed = true
        stopPolling()
        listeners.clear()
        watchers.clear()
        wanted.clear()
        for (const range of RANGES) {
          tickets[range] = (tickets[range] || 0) + 1
          delete inflight[range]
        }
      }

      return { get, load, refresh, subscribe, retain, dispose }
    }

    function useUsageSnapshot(store, range, enabled = true) {
      const [entry, setEntry] = useState(() => ({
        range,
        ...(store && typeof store.get === 'function' ? store.get(range) : EMPTY_STATE),
      }))
      useEffect(() => {
        if (!store || !enabled) return undefined
        let active = true
        const sync = () => {
          if (!active) return
          const current = store.get(range)
          setEntry((previous) => {
            if (previous.range === range
              && previous.snap === current.snap
              && previous.status === current.status
              && previous.refreshing === current.refreshing
              && previous.error === current.error) return previous
            return { range, ...current }
          })
        }
        const release = typeof store.retain === 'function' ? store.retain(range) : () => {}
        const unsubscribe = store.subscribe(sync, range)
        sync()
        const current = store.get(range)
        if (!current.snap || current.status !== 'ready'
          || Date.now() - current.snap.generatedAt >= REFRESH_MS) void store.load(range)
        return () => {
          active = false
          unsubscribe()
          release()
        }
      }, [store, range, enabled])
      if (entry.range === range) return entry
      return { range, ...(store && typeof store.get === 'function' ? store.get(range) : EMPTY_STATE) }
    }

    function PanelIcon(props) {
      const size = typeof props.size === 'number' ? props.size : 18
      return h('svg', {
        width: size, height: size, viewBox: '0 0 20 20', fill: 'none',
        'aria-hidden': true, focusable: 'false', style: { display: 'block' },
      },
      h('circle', { cx: 10, cy: 10, r: 7.1, stroke: 'currentColor', strokeWidth: 1.35 }),
      h('path', {
        d: 'M6.8 12.8V10.7M10 12.8V7.4M13.2 12.8V9.2',
        stroke: 'currentColor', strokeWidth: 1.7, strokeLinecap: 'round',
      }))
    }

    function UsageCostIcon() {
      return h('svg', {
        viewBox: '0 0 16 16', width: 14, height: 14, fill: 'none',
        'aria-hidden': true, style: { width: '14px', height: '14px', flex: 'none', display: 'block' },
      },
      h('circle', { cx: 8, cy: 8, r: 6.25, stroke: 'currentColor', strokeWidth: 1.2 }),
      h('path', {
        d: 'M5.2 10.5V8.6M8 10.5V5.6M10.8 10.5V7.2',
        stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round',
      }))
    }

    function RefreshIcon() {
      return h('svg', {
        width: 14, height: 14, viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': true,
        style: { display: 'block' },
      },
      h('path', {
        d: 'M13 8a5 5 0 1 1-1.46-3.54M13 3.2V6.5H9.7',
        stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round', strokeLinejoin: 'round',
      }))
    }

    function SearchIcon() {
      return h('svg', {
        width: 14, height: 14, viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': true,
        style: { display: 'block' },
      },
      h('circle', { cx: 7, cy: 7, r: 4.4, stroke: 'currentColor', strokeWidth: 1.4 }),
      h('path', { d: 'M10.4 10.4L13.5 13.5', stroke: 'currentColor', strokeWidth: 1.4, strokeLinecap: 'round' }))
    }

    function ChevronIcon(props) {
      return h('svg', {
        width: 12, height: 12, viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': true,
        className: cx('luc-chevron', props.open && 'luc-chevron-open'),
        style: { display: 'block', flex: 'none' },
      },
      h('path', {
        d: 'M6 3.5L10.5 8 6 12.5', stroke: 'currentColor', strokeWidth: 1.6,
        strokeLinecap: 'round', strokeLinejoin: 'round',
      }))
    }

    function ArrowUpRightIcon() {
      return h('svg', {
        width: 12, height: 12, viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': true,
        style: { display: 'block', flex: 'none' },
      },
      h('path', {
        d: 'M4.5 11.5L11.5 4.5M6 4.5H11.5V10',
        stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round', strokeLinejoin: 'round',
      }))
    }

    const DISPLAY_PREFS_KEY = 'dsh.localUsageCost.sidebarDisplay.v1'
    const DEFAULT_DISPLAY_PREFS = Object.freeze({ metric: 'cost', range: 'all', from: '', to: '' })
    const DISPLAY_RANGES = ['all', '30d', '7d', '24h', 'today', 'custom']
    const DASHBOARD_RANGE_KEY = 'dsh.localUsageCost.dashboardRange.v1'
    const DASHBOARD_TREND_METRIC_KEY = 'dsh.localUsageCost.dashboardTrendMetric.v1'
    const DASHBOARD_COMPOSITION_METRIC_KEY = 'dsh.localUsageCost.dashboardCompositionMetric.v1'
    const DASHBOARD_CHART_TYPE_KEY = 'dsh.localUsageCost.dashboardChartType.v1'
    const DASHBOARD_METRIC_VALUES = ['cost', 'tokens']
    const DASHBOARD_CHART_TYPES = ['bar', 'line']

    function localStorageScope() {
      try {
        const scope = typeof window !== 'undefined' ? window : globalThis
        return scope && scope.localStorage ? scope.localStorage : null
      } catch {
        return null
      }
    }

    function loadDashboardRange() {
      try {
        const saved = localStorageScope()?.getItem(DASHBOARD_RANGE_KEY)
        return RANGES.includes(saved) ? saved : 'all'
      } catch {
        return 'all'
      }
    }

    function saveDashboardRange(range) {
      if (!RANGES.includes(range)) return
      try {
        localStorageScope()?.setItem(DASHBOARD_RANGE_KEY, range)
      } catch {}
    }

    function loadStoredChoice(key, allowed, fallback) {
      try {
        const saved = localStorageScope()?.getItem(key)
        return allowed.includes(saved) ? saved : fallback
      } catch {
        return fallback
      }
    }

    function saveStoredChoice(key, allowed, value) {
      if (!allowed.includes(value)) return
      try {
        localStorageScope()?.setItem(key, value)
      } catch {}
    }

    function isIsoDate(value) {
      if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
      const parsed = new Date(value + 'T00:00:00Z')
      return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value
    }

    function shiftIsoDate(date, delta) {
      if (!isIsoDate(date)) return date
      const [year, month, day] = date.split('-').map(Number)
      return new Date(Date.UTC(year, month - 1, day + delta)).toISOString().slice(0, 10)
    }

    function compactRangeDates(from, to) {
      const sameYear = from.slice(0, 4) === to.slice(0, 4)
      const one = (date) => sameYear ? date.slice(5).replace('-', '/') : date.replace(/-/g, '/')
      return from === to ? one(from) : one(from) + '–' + one(to)
    }

    function normalizeDisplayPrefs(raw) {
      const out = { ...DEFAULT_DISPLAY_PREFS }
      if (!raw || typeof raw !== 'object') return out
      out.metric = raw.metric === 'tokens' ? 'tokens' : 'cost'
      out.range = DISPLAY_RANGES.includes(raw.range) ? raw.range : 'all'
      out.from = isIsoDate(raw.from) ? raw.from : ''
      out.to = isIsoDate(raw.to) ? raw.to : ''
      if (out.range === 'custom' && (!out.from || !out.to || out.from > out.to)) {
        return { ...DEFAULT_DISPLAY_PREFS }
      }
      return out
    }

    function createDisplayPrefsStore() {
      const storage = localStorageScope()
      let state = { ...DEFAULT_DISPLAY_PREFS }
      try {
        if (storage && typeof storage.getItem === 'function') {
          const raw = storage.getItem(DISPLAY_PREFS_KEY)
          if (raw) state = normalizeDisplayPrefs(JSON.parse(raw))
        }
      } catch {}
      const listeners = new Set()
      function emit() {
        for (const listener of Array.from(listeners)) {
          try { listener() } catch {}
        }
      }
      function get() { return state }
      function subscribe(listener) {
        listeners.add(listener)
        return () => { listeners.delete(listener) }
      }
      function set(patch) {
        const next = normalizeDisplayPrefs({ ...state, ...patch })
        if (next.metric === state.metric && next.range === state.range
          && next.from === state.from && next.to === state.to) return
        state = next
        try {
          if (storage && typeof storage.setItem === 'function') {
            storage.setItem(DISPLAY_PREFS_KEY, JSON.stringify(state))
          }
        } catch {}
        emit()
      }
      return { get, subscribe, set }
    }

    function useDisplayPrefs(prefs) {
      const [state, setState] = useState(() => prefs && typeof prefs.get === 'function'
        ? prefs.get()
        : DEFAULT_DISPLAY_PREFS)
      useEffect(() => {
        if (!prefs) return undefined
        let active = true
        const sync = () => { if (active) setState(prefs.get()) }
        const unsubscribe = prefs.subscribe(sync)
        sync()
        return () => { active = false; unsubscribe() }
      }, [prefs])
      return state
    }

    function sidebarRangeName(t, prefs) {
      if (prefs.range === 'custom') return t('sidebar.rangeCustom')
      return t('range.' + prefs.range)
    }

    function sidebarRangeShort(t, prefs) {
      if (prefs.range === 'all') return t('sidebar.rangeAll')
      if (prefs.range === 'today') return t('sidebar.rangeToday')
      if (prefs.range === '24h') return t('sidebar.range24')
      if (prefs.range === '30d') return t('sidebar.range30')
      if (prefs.range === '7d') return t('sidebar.range7')
      if (isIsoDate(prefs.from) && isIsoDate(prefs.to) && prefs.from <= prefs.to) {
        return compactRangeDates(prefs.from, prefs.to)
      }
      return t('sidebar.rangeAll')
    }

    function sidebarWindow(snap, prefs) {
      if (!snap || !snap.range) return { startDate: '', endDate: '' }
      const endDate = snap.range.endDate
      if (prefs.range === 'today') return { startDate: endDate, endDate }
      if (prefs.range === '7d') return { startDate: shiftIsoDate(endDate, -6), endDate }
      if (prefs.range === '30d') return { startDate: shiftIsoDate(endDate, -29), endDate }
      if (prefs.range === 'custom' && isIsoDate(prefs.from) && isIsoDate(prefs.to)) {
        return { startDate: prefs.from, endDate: prefs.to }
      }
      return { startDate: snap.range.startDate || endDate, endDate }
    }

    // Date span actually covered by the all-range day ledger, or null when there are no days.
    function sidebarCoverage(snap) {
      if (!snap || !snap.range || !Array.isArray(snap.days) || snap.days.length === 0) return null
      const { startDate, endDate } = snap.range
      if (!isIsoDate(startDate) || !isIsoDate(endDate)) return null
      return { startDate, endDate }
    }

    function summarizeSidebar(snap, prefs) {
      if (!snap) return null
      if (prefs.range === '24h') {
        if (!snap.range || snap.range.id !== '24h') {
          return {
            costNano: 0, totalTokens: 0, requests: 0, unpricedRequests: 0, unpricedTokens: 0,
            startDate: '', endDate: '', startAt: null, endAt: null, unavailable: true, coverage: null,
          }
        }
        return {
          costNano: snap.stats.costNano,
          totalTokens: snap.stats.tokens.totalTokens,
          requests: snap.stats.requests,
          unpricedRequests: snap.stats.unpricedRequests,
          unpricedTokens: snap.stats.unpricedTokens,
          startDate: snap.range.startDate,
          endDate: snap.range.endDate,
          startAt: snap.range.startAt,
          endAt: snap.range.endAt,
          unavailable: false,
          coverage: sidebarCoverage(snap),
        }
      }
      const window = sidebarWindow(snap, prefs)
      const coverage = sidebarCoverage(snap)
      // A custom range is an explicit claim over those dates; never pass off a
      // partial or zero sum as the complete total when it falls outside coverage.
      if (prefs.range === 'custom' && (!coverage
        || window.startDate < coverage.startDate || window.endDate > coverage.endDate)) {
        return {
          costNano: 0, totalTokens: 0, startDate: window.startDate, endDate: window.endDate,
          requests: 0, unpricedRequests: 0, unpricedTokens: 0,
          unavailable: true, coverage,
        }
      }
      let costNano = 0
      let totalTokens = 0
      let requests = 0
      let unpricedRequests = 0
      let unpricedTokens = 0
      if (Array.isArray(snap.days)) {
        for (const day of snap.days) {
          if (day.date >= window.startDate && day.date <= window.endDate) {
            costNano += day.costNano || 0
            totalTokens += day.tokens || 0
            requests += day.requests || 0
            unpricedRequests += day.unpricedRequests || 0
            unpricedTokens += day.unpricedTokens || 0
          }
        }
      }
      return {
        costNano, totalTokens, requests, unpricedRequests, unpricedTokens,
        startDate: window.startDate, endDate: window.endDate, unavailable: false, coverage,
      }
    }

    function sidebarBadgeDisplay(snap, prefs, t, options = {}) {
      const stale = Boolean(options.stale)
      const stateStatus = options.stateStatus || 'idle'
      const rangeShort = sidebarRangeShort(t, prefs)
      const summary = snap ? summarizeSidebar(snap, prefs) : null
      const noReadable = Boolean(snap && (
        (snap.incomplete && snap.stats.sessions === 0)
        || (prefs.range === '24h' && summary && summary.unavailable)
      ))
      const customUnavailable = prefs.range === 'custom' && Boolean(summary && summary.unavailable)
      const pricing = snap && snap.pricing ? snap.pricing : null
      const requests = summary ? summary.requests : 0
      const unpricedRequests = summary ? summary.unpricedRequests : 0
      const pricingUnavailable = prefs.metric === 'cost' && Boolean(pricing && pricing.status === 'unavailable')
        && requests > 0 && unpricedRequests >= requests
      const allUnpriced = prefs.metric === 'cost' && requests > 0 && unpricedRequests >= requests
      const someUnpriced = prefs.metric === 'cost' && unpricedRequests > 0 && !allUnpriced

      let valueText = '…'
      let prefix = ''
      if (snap) {
        if (noReadable || customUnavailable || pricingUnavailable || allUnpriced) {
          valueText = '—'
        } else if (prefs.metric === 'tokens') {
          valueText = formatCompactTokens(summary ? summary.totalTokens : 0) + ' tok'
          if (snap.incomplete) prefix = '≥ '
        } else {
          valueText = formatCost(summary ? summary.costNano : 0)
          if (snap.incomplete || someUnpriced) prefix = '≥ '
        }
      } else if (stateStatus === 'failed') {
        valueText = '—'
      }

      let title = t('panel')
      if (summary && snap) {
        const rangeStart = prefs.range === '24h' && summary.startAt !== null && summary.startAt !== undefined
          ? formatShortDateTime(summary.startAt)
          : summary.startDate
        const rangeEnd = prefs.range === '24h' && summary.endAt !== null && summary.endAt !== undefined
          ? formatShortDateTime(summary.endAt)
          : summary.endDate
        title += '\n' + t('sidebar.rangeLine', {
          range: sidebarRangeName(t, prefs), start: rangeStart, end: rangeEnd,
        })
      }
      if (snap && summary && customUnavailable && !noReadable) {
        const coverage = summary.coverage
        title += '\n' + t('sidebar.customOutsideSaved', {
          start: coverage ? coverage.startDate : '—', end: coverage ? coverage.endDate : '—',
        })
      } else if (snap && summary && !noReadable) {
        if (prefs.metric === 'tokens') {
          title += '\n' + t('sidebar.tokensValue', {
            compact: formatCompactTokens(summary.totalTokens), exact: formatExact(summary.totalTokens),
          })
          title += '\n' + t('sidebar.estimate')
        } else if (pricingUnavailable) {
          title += '\n' + t('sidebar.pricingUnavailable')
        } else if (allUnpriced) {
          title += '\n' + t('sidebar.unpricedAll')
        } else {
          title += '\n' + t('sidebar.costValue', { value: formatCost(summary.costNano) })
          title += '\n' + t('sidebar.estimate')
          if (someUnpriced) {
            title += '\n' + t('sidebar.unpricedPartial', { n: String(unpricedRequests) })
          }
        }
        if (snap.incomplete) {
          title += '\n' + t('sidebar.incomplete', { n: String(Math.max(1, snap.failedSessions || 0)) })
        }
        if (prefs.metric === 'cost' && pricing && !pricingUnavailable) {
          if (pricing.status === 'stale') title += '\n' + t('sidebar.pricingStale')
          else if (pricing.refreshError) title += '\n' + t('sidebar.pricingRefreshFailed')
        }
      } else if (!snap && stateStatus === 'failed') {
        title += '\n' + t('errorTitle')
      }
      if (stale) title += '\n' + t('sidebar.stale')
      title += '\n' + t('sidebar.customizeHint')

      return {
        rangeShort, summary, stale, noReadable, customUnavailable, pricingUnavailable,
        allUnpriced, someUnpriced, valueText, prefix, title,
        visibleValue: prefix + valueText,
        previewText: (stale ? '! ' : '') + rangeShort + ' · ' + prefix + valueText,
      }
    }

    function SlidersIcon() {
      return h('svg', {
        width: 14, height: 14, viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': true,
        style: { display: 'block', flex: 'none' },
      },
      h('path', { d: 'M2.2 4.2h11.6M2.2 8h11.6M2.2 11.8h11.6', stroke: 'currentColor', strokeWidth: 1.3, strokeLinecap: 'round' }),
      h('circle', { cx: 5.3, cy: 4.2, r: 1.5, fill: 'var(--dsw-alias-bg-layer-1)', stroke: 'currentColor', strokeWidth: 1.3 }),
      h('circle', { cx: 10.7, cy: 8, r: 1.5, fill: 'var(--dsw-alias-bg-layer-1)', stroke: 'currentColor', strokeWidth: 1.3 }),
      h('circle', { cx: 7, cy: 11.8, r: 1.5, fill: 'var(--dsw-alias-bg-layer-1)', stroke: 'currentColor', strokeWidth: 1.3 }))
    }

    function SidebarTrailing(props) {
      const t = makeTranslator(props.t)
      const prefs = useDisplayPrefs(props.prefs)
      const active24h = prefs.range === '24h'
      const allState = useUsageSnapshot(props.store, 'all', !active24h)
      const dayState = useUsageSnapshot(props.store, '24h', active24h)
      if (!props.wide) return null
      const state = active24h ? dayState : allState
      const snap = state.snap
      const stale = state.status === 'stale' && Boolean(snap)
      const badge = sidebarBadgeDisplay(snap, prefs, t, { stale, stateStatus: state.status })

      return h('span', {
        title: badge.title,
        role: 'img',
        'aria-label': badge.title,
        style: {
          fontSize: '11px', lineHeight: '16px', fontWeight: 500, whiteSpace: 'nowrap',
          color: 'var(--dsw-alias-label-tertiary, var(--dsw-alias-label-secondary))',
          fontVariantNumeric: 'tabular-nums',
        },
        'data-luc-sidebar-cost': '',
        'data-luc-sidebar-stale': stale ? '' : undefined,
        'data-luc-sidebar-metric': prefs.metric,
        'data-luc-sidebar-range': prefs.range,
      },
      stale
        ? h('span', { style: { color: 'var(--dsw-alias-state-warn-primary)', fontWeight: 700, marginRight: '3px' } }, '! ')
        : null,
      h('span', { style: { opacity: .82 } }, badge.rangeShort),
      ' · ',
      h('span', { style: { fontWeight: 600, color: 'var(--dsw-alias-label-secondary)' } }, badge.visibleValue))
    }

    function SidebarDisplaySettings(props) {
      const t = makeTranslator(props.t)
      const prefsState = useDisplayPrefs(props.prefs)
      const active24h = prefsState.range === '24h'
      const historyState = useUsageSnapshot(props.store, 'all')
      const dayState = useUsageSnapshot(props.store, '24h', active24h)
      const historySnap = historyState.snap
      const snap = active24h ? dayState.snap : historySnap
      const activeState = active24h ? dayState : historyState
      const detailsRef = useRef(null)
      const [from, setFrom] = useState(() => prefsState.from || (historySnap && historySnap.range ? historySnap.range.startDate : ''))
      const [to, setTo] = useState(() => prefsState.to || (historySnap && historySnap.range ? historySnap.range.endDate : ''))
      const [error, setError] = useState('')

      useEffect(() => {
        if (prefsState.range === 'custom') {
          setFrom(prefsState.from)
          setTo(prefsState.to)
          setError('')
        }
      }, [prefsState.range, prefsState.from, prefsState.to])

      useEffect(() => {
        const details = detailsRef.current
        if (!details) return undefined
        const onPointerDown = (event) => {
          if (details.open && !details.contains(event.target)) details.open = false
        }
        const onKeyDown = (event) => {
          if (event.key !== 'Escape' || !details.open) return
          details.open = false
          const trigger = details.querySelector('summary')
          if (trigger && typeof trigger.focus === 'function') trigger.focus()
        }
        document.addEventListener('pointerdown', onPointerDown)
        document.addEventListener('keydown', onKeyDown)
        return () => {
          document.removeEventListener('pointerdown', onPointerDown)
          document.removeEventListener('keydown', onKeyDown)
        }
      }, [])

      function chooseMetric(id) {
        props.prefs.set({ metric: id })
      }

      function chooseRange(id) {
        setError('')
        if (id !== 'custom') {
          props.prefs.set({ range: id })
          return
        }
        let nextFrom = from
        let nextTo = to
        if (!isIsoDate(nextFrom) || !isIsoDate(nextTo)) {
          nextFrom = historySnap && historySnap.range ? historySnap.range.startDate : ''
          nextTo = historySnap && historySnap.range ? historySnap.range.endDate : ''
        }
        if (!isIsoDate(nextFrom) || !isIsoDate(nextTo)) {
          setError(t('sidebar.customIncomplete'))
          return
        }
        if (nextFrom > nextTo) {
          nextFrom = historySnap && historySnap.range ? historySnap.range.startDate : nextFrom
          nextTo = historySnap && historySnap.range ? historySnap.range.endDate : nextTo
        }
        const coverage = sidebarCoverage(historySnap)
        if (!coverage) {
          setError(t('sidebar.customNoData'))
          return
        }
        if (nextFrom < coverage.startDate || nextTo > coverage.endDate) {
          nextFrom = coverage.startDate
          nextTo = coverage.endDate
        }
        setFrom(nextFrom)
        setTo(nextTo)
        props.prefs.set({ range: 'custom', from: nextFrom, to: nextTo })
      }

      function applyDates(nextFrom, nextTo) {
        if (!isIsoDate(nextFrom) || !isIsoDate(nextTo)) {
          setError(t('sidebar.customIncomplete'))
          return
        }
        if (nextFrom > nextTo) {
          setError(t('sidebar.customOrder'))
          return
        }
        const coverage = sidebarCoverage(historySnap)
        if (!coverage) {
          setError(t('sidebar.customNoData'))
          return
        }
        if (nextFrom < coverage.startDate || nextTo > coverage.endDate) {
          setError(t('sidebar.customOutside', { start: coverage.startDate, end: coverage.endDate }))
          return
        }
        setError('')
        props.prefs.set({ range: 'custom', from: nextFrom, to: nextTo })
      }

      function changeFrom(value) {
        setFrom(value)
        applyDates(value, to)
      }

      function changeTo(value) {
        setTo(value)
        applyDates(from, value)
      }

      const rangeShort = sidebarRangeShort(t, prefsState)
      const metricShort = prefsState.metric === 'tokens' ? t('chart.tokens') : t('chart.cost')
      const coverage = sidebarCoverage(historySnap)
      const stale = activeState.status === 'stale' && Boolean(snap)
      const badge = sidebarBadgeDisplay(snap, prefsState, t, { stale, stateStatus: activeState.status })
      const summary = badge.summary
      const customUnavailable = badge.customUnavailable
      const savedOutsideError = customUnavailable
        ? (coverage
          ? t('sidebar.customOutsideSaved', { start: coverage.startDate, end: coverage.endDate })
          : t('sidebar.customNoData'))
        : ''
      const resolvedError = error || savedOutsideError
      const previewText = badge.previewText

      const dateField = (label, value, onChange) => h('label', { className: 'luc-display-date' },
        h('span', { className: 'luc-display-date-label' }, label),
        h('input', {
          className: 'luc-display-date-input', type: 'date', value,
          min: coverage ? coverage.startDate : undefined,
          max: coverage ? coverage.endDate : undefined,
          onChange: (event) => onChange(event.target.value),
          'aria-label': label,
          'aria-invalid': resolvedError ? 'true' : undefined,
          'aria-describedby': resolvedError ? 'luc-display-date-error' : undefined,
        }))

      return h('details', { className: 'luc-display-settings', ref: detailsRef },
        h('summary', {
          className: 'luc-display-trigger', title: t('sidebar.customizeHint'),
          'aria-label': t('sidebar.triggerAria', {
            label: t('sidebar.trigger'), state: rangeShort + ' · ' + metricShort,
          }),
        },
          h(SlidersIcon),
          h('span', { className: 'luc-display-trigger-label' }, t('sidebar.trigger')),
          h('span', { className: 'luc-display-trigger-value' }, rangeShort + ' · ' + metricShort)),
        h('div', { className: 'luc-display-popover' },
          h('div', { className: 'luc-display-heading' }, t('sidebar.heading')),
          h('div', { className: 'luc-display-row' },
            h('span', { className: 'luc-display-label' }, t('sidebar.metricLabel')),
            h(Segmented, {
              small: true, ariaLabel: t('sidebar.metricLabel'), value: prefsState.metric, onChange: chooseMetric,
              options: [{ id: 'cost', label: t('chart.cost') }, { id: 'tokens', label: t('chart.tokens') }],
            })),
          h('div', { className: 'luc-display-row' },
            h('span', { className: 'luc-display-label' }, t('sidebar.rangeLabel')),
            h(Segmented, {
              small: true, wrap: true, ariaLabel: t('sidebar.rangeLabel'), value: prefsState.range, onChange: chooseRange,
              options: [
                { id: 'today', label: t('range.today') },
                { id: '24h', label: t('range.24h') },
                { id: '7d', label: t('range.7d') },
                { id: '30d', label: t('range.30d') },
                { id: 'all', label: t('range.all') },
                { id: 'custom', label: t('sidebar.rangeCustom') },
              ],
            })),
          prefsState.range === 'custom'
            ? h('div', { className: 'luc-display-dates' },
              dateField(t('sidebar.from'), from, changeFrom),
              dateField(t('sidebar.to'), to, changeTo))
            : null,
          resolvedError ? h('div', { className: 'luc-display-error', id: 'luc-display-date-error', role: 'alert' }, resolvedError) : null,
          h('div', { className: 'luc-display-preview' },
            h('span', { className: 'luc-display-preview-label' }, t('sidebar.preview')),
            h('span', { className: 'luc-display-preview-value', 'data-luc-display-preview': '' }, previewText)),
          h('div', { className: 'luc-display-note' }, t('sidebar.note'))))
    }

    function CardHead(props) {
      return h('div', { className: 'luc-card-head' },
        h('div', { className: 'luc-card-head-text' },
          h('h2', { className: 'luc-card-title', id: props.id }, props.title),
          props.sub ? h('p', { className: 'luc-card-sub' }, props.sub) : null),
        props.side ? h('div', { className: 'luc-card-head-side' }, props.side) : null)
    }

    function Segmented(props) {
      return h('div', {
        className: cx('luc-seg', props.small && 'luc-seg-sm', props.wrap && 'luc-seg-wrap'),
        role: 'group',
        'aria-label': props.ariaLabel,
      }, props.options.map((option) => h('button', {
        key: option.id,
        type: 'button',
        className: 'luc-seg-btn',
        'aria-pressed': props.value === option.id ? 'true' : 'false',
        onClick: () => props.onChange(option.id),
      }, option.label)))
    }

    function WarningBanner(props) {
      return h('div', { className: cx('luc-banner', props.tone === 'error' ? 'luc-banner-error' : 'luc-banner-warn'), role: 'status' },
        h('span', { className: 'luc-banner-dot', 'aria-hidden': true }),
        h('span', null, props.text))
    }

    function EmptyBlock(props) {
      return h('div', { className: 'luc-empty-block' },
        h('div', { className: 'luc-empty-mark', 'aria-hidden': true }, h(UsageCostIcon)),
        h('div', { className: 'luc-empty-title' }, props.title),
        props.body ? h('div', { className: 'luc-empty-text' }, props.body) : null)
    }

    function LoadingCard(props) {
      return h('div', { className: 'luc-card luc-state-card', 'aria-busy': 'true' },
        h('span', { className: 'luc-spinner luc-state-spinner', 'aria-hidden': true }),
        h('div', null,
          h('div', { className: 'luc-state-title' }, props.t('loadingTitle')),
          h('div', { className: 'luc-state-text' }, props.t('loadingHint'))))
    }

    function ErrorCard(props) {
      return h('div', { className: 'luc-card luc-state-card luc-state-error', role: 'alert' },
        h('div', { className: 'luc-error-mark', 'aria-hidden': true }, '!'),
        h('div', { className: 'luc-state-copy' },
          h('div', { className: 'luc-state-title' }, props.t('errorTitle')),
          h('div', { className: 'luc-state-text' }, props.t('errorBody'))),
        h('button', { type: 'button', className: 'luc-btn luc-btn-primary', onClick: props.onRetry }, props.t('retry')))
    }

    function DashboardHeader(props) {
      const t = props.t
      const { state, onRefresh, store, prefs } = props
      const snap = state.snap
      const busy = Boolean(state.refreshing) || (!snap && (state.status === 'loading' || state.status === 'idle'))
      const degraded = state.status === 'stale' || state.status === 'failed'
      let syncedText = ''
      if (busy) syncedText = t('refreshing')
      else if (snap) syncedText = t('updated', { time: formatClock(snap.generatedAt) })
      const synced = h('div', { className: 'luc-synced' },
        h('span', { className: cx('luc-synced-dot', (busy || degraded) && 'luc-synced-dot-busy'), 'aria-hidden': true }),
        h('span', null, syncedText))
      const refreshButton = h('button', {
        type: 'button', className: 'luc-btn luc-refresh', onClick: onRefresh, disabled: busy,
        'aria-label': t('refresh'), title: t('refresh'),
      },
      h('span', { className: cx('luc-refresh-icon', busy && 'luc-spin'), 'aria-hidden': true }, h(RefreshIcon)),
      h('span', { className: 'luc-refresh-label' }, busy ? t('refreshing') : t('refresh')))
      return h('header', { className: 'luc-header' },
        h('div', { className: 'luc-heading' },
          h('div', { className: 'luc-eyebrow' }, h('span', { className: 'luc-eyebrow-dot', 'aria-hidden': true }), t('eyebrow')),
          h('h1', { className: 'luc-title' }, t('title')),
          h('p', { className: 'luc-subtitle' }, t('subtitle'))),
        h('div', { className: 'luc-header-actions' },
          synced,
          refreshButton,
          h(SidebarDisplaySettings, { t, store, prefs })))
    }

    function DashboardToolbar(props) {
      const t = props.t
      const snap = props.snap
      return h('div', { className: 'luc-toolbar' },
        h(Segmented, {
          ariaLabel: t('range.aria'),
          value: props.range,
          onChange: props.onRange,
          wrap: true,
          options: RANGES.map((id) => ({ id, label: t('range.' + id) })),
        }),
        h('div', { className: 'luc-toolbar-meta' },
          snap && snap.range
            ? h('span', { className: 'luc-toolbar-range' },
              snap.range.id === '24h'
                ? t('range.summary24', { start: formatShortDateTime(snap.range.startAt), end: formatShortDateTime(snap.range.endAt) })
                : t('range.summary', { start: snap.range.startDate, end: snap.range.endDate }))
            : null,
          h('span', { className: 'luc-toolbar-dot', 'aria-hidden': true }),
          h('span', { className: 'luc-toolbar-auto' }, t('autoRefresh'))))
    }

    function HeroSection(props) {
      const { snap, t } = props
      const stats = snap.stats
      const tokens = stats.tokens
      const prompt = promptTokensOf(tokens)
      const hit = cacheHitPct(tokens)
      const subagent = (snap.origins || []).find((entry) => entry.origin === 'subagent')
      const subPct = subagent ? formatShare(subagent.costNano, stats.costNano, 1) : null
      const dayCount = Math.max(1, stats.activeDays || 1)
      return h('section', { className: 'luc-hero-grid', 'aria-label': t('eyebrow') },
        h('article', { className: 'luc-card luc-hero-cost' },
          h('div', { className: 'luc-hero-top' },
            h('span', { className: 'luc-kpi-label' }, t('cost.label')),
            h('span', { className: 'luc-badge-est' }, t('estimateTag'))),
          h('div', { className: 'luc-hero-value' }, costText(stats.costNano, stats.requests, stats.unpricedRequests)),
          h('div', { className: 'luc-hero-note' }, t('estimateNote')),
          h('div', { className: 'luc-hero-meta' },
            h('span', null, t('cost.avgDay', { value: costText(stats.costNano / dayCount, stats.requests, stats.unpricedRequests), n: String(stats.activeDays) })),
            h('span', { className: 'luc-meta-sep', 'aria-hidden': true }),
            h('span', null, t('cost.avgSession', { value: costText(stats.costNano / Math.max(1, stats.sessions), stats.requests, stats.unpricedRequests) })))),
        h('article', { className: 'luc-card luc-kpi' },
          h('span', { className: 'luc-kpi-label' }, t('token.label')),
          h('div', { className: 'luc-kpi-value' }, formatCompactTokens(tokens.totalTokens)),
          h('div', { className: 'luc-kpi-note' }, t('token.exact', { n: formatExact(tokens.totalTokens) })),
          h('div', { className: 'luc-kpi-extra' }, t('token.split', {
            input: formatCompactTokens(tokens.uncachedInputTokens),
            output: formatCompactTokens(tokens.outputTokens),
          }))),
        h('article', { className: 'luc-card luc-kpi' },
          h('span', { className: 'luc-kpi-label' }, t('cache.label')),
          h('div', { className: 'luc-kpi-value' }, hit === null ? '—' : hit),
          h('div', { className: 'luc-kpi-note' }, t('cache.note', {
            read: formatCompactTokens(tokens.cacheReadTokens),
            prompt: formatCompactTokens(prompt),
          })),
          h('div', { className: 'luc-kpi-extra luc-kpi-extra-good' }, t('cache.saved', { value: costText(stats.savedNano, stats.requests, stats.unpricedRequests) }))),
        h('article', { className: 'luc-card luc-kpi' },
          h('span', { className: 'luc-kpi-label' }, t('calls.label')),
          h('div', { className: 'luc-kpi-value' }, String(stats.sessions)),
          h('div', { className: 'luc-kpi-note' }, t('calls.note', { turns: formatExact(stats.turns), requests: formatExact(stats.requests) })),
          h('div', { className: 'luc-kpi-extra' }, subagent
            ? t('calls.subagent', { sessions: String(subagent.sessions), pct: subPct })
            : t('detail.activeDays', { n: String(stats.activeDays) }))))
    }

    function InsightStrip(props) {
      const { snap, t } = props
      const stats = snap.stats
      const top = topHeatCell(snap)
      const peakPct = formatShare(stats.peakCostNano, stats.costNano, 1)
      const items = [
        { label: t('insight.avgCall'), value: costText(stats.costNano / Math.max(1, stats.requests), stats.requests, stats.unpricedRequests), sub: t('insight.avgCallSub') },
        { label: t('insight.avgSession'), value: costText(stats.costNano / Math.max(1, stats.sessions), stats.requests, stats.unpricedRequests), sub: t('insight.avgSessionSub') },
        { label: t('insight.peakShare'), value: peakPct, sub: t('insight.peakShareSub') },
        top
          ? { label: t('insight.peakSlot'), value: t(WEEKDAY_KEYS[top.weekday]) + ' ' + pad2(top.hour) + ':00', sub: formatCost(top.costNano) + ' · ' + t('insight.peakSlotSub') }
          : { label: t('insight.peakSlot'), value: '—', sub: t('insight.peakSlotSub') },
      ]
      return h('section', { className: 'luc-insights', 'aria-label': t('eyebrow') }, items.map((item) => h('div', { className: 'luc-insight', key: item.label },
        h('div', { className: 'luc-insight-label' }, item.label),
        h('div', { className: 'luc-insight-value' }, item.value),
        h('div', { className: 'luc-insight-sub' }, item.sub))))
    }

    function TrendCard(props) {
      const { snap, t, metric, chartType, onMetric, onChartType } = props
      const chartRef = useRef(null)
      const widthRef = useRef(TREND_FALLBACK_WIDTH)
      const snapRef = useRef(snap)
      snapRef.current = snap
      const [, setLayoutTrigger] = useState(0)
      const [hoverKey, setHoverKey] = useState(null)
      const [pinnedKey, setPinnedKey] = useState(null)
      const [focusKey, setFocusKey] = useState(null)

      useEffect(() => {
        const el = chartRef.current
        if (!el) return undefined
        const update = (value) => {
          const width = Number(value)
          if (!Number.isFinite(width) || width <= 0 || width === widthRef.current) return
          const previous = widthRef.current
          const currentSnap = snapRef.current
          const prevGrain = chooseTrendGrain(currentSnap, previous)
          const nextGrain = chooseTrendGrain(currentSnap, width)
          const overflow = (grain, w) => trendGridForGrain(currentSnap, grain).count * TREND_MIN_SLOT_PX
            > Math.max(120, w - TREND_Y_AXIS_PX) + 0.5
          widthRef.current = width
          if (prevGrain !== nextGrain || overflow(prevGrain, previous) !== overflow(prevGrain, width)) {
            setLayoutTrigger((valueTick) => valueTick + 1)
          }
        }
        const RO = typeof window !== 'undefined' && typeof window.ResizeObserver === 'function'
          ? window.ResizeObserver
          : (typeof ResizeObserver === 'function' ? ResizeObserver : null)
        let observer = null
        let onResize = null
        if (RO) {
          observer = new RO((entries) => {
            for (const entry of entries) {
              if (entry && entry.contentRect && Number.isFinite(entry.contentRect.width)) update(entry.contentRect.width)
            }
          })
          observer.observe(el)
        } else if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
          onResize = () => {
            const rect = el.getBoundingClientRect ? el.getBoundingClientRect() : null
            if (rect && rect.width > 0) update(rect.width)
          }
          window.addEventListener('resize', onResize)
          onResize()
        }
        return () => {
          if (observer) observer.disconnect()
          if (onResize) window.removeEventListener('resize', onResize)
        }
      }, [])

      const chartWidth = widthRef.current
      const grainMinutes = chooseTrendGrain(snap, chartWidth)
      const grainLabel = trendGrainLabel(t, grainMinutes)
      const points = useMemo(() => buildTrendPoints(snap, grainMinutes), [snap, grainMinutes])
      const rangeId = snap.range ? snap.range.id : ''
      useEffect(() => {
        setHoverKey(null)
        setPinnedKey(null)
        setFocusKey(null)
      }, [grainMinutes, rangeId])

      const isDayGrain = grainMinutes === 1440
      const valueOf = (point) => metric === 'cost' ? point.costNano : point.tokens
      const values = points.map(valueOf)
      const max = Math.max(1, ...values)
      const totalMetric = metric === 'cost' ? snap.stats.costNano : snap.stats.tokens.totalTokens
      let peak = null
      for (const point of points) {
        if (peak === null || valueOf(point) > valueOf(peak)) peak = point
      }
      const peakAmount = peak === null ? 0 : valueOf(peak)
      const hovered = hoverKey === null ? null : points.find((point) => point.key === hoverKey) || null
      const pinned = pinnedKey === null ? null : points.find((point) => point.key === pinnedKey) || null
      const rovingPoint = (focusKey === null ? null : points.find((point) => point.key === focusKey)) || peak || points[0] || null
      const rovingKey = rovingPoint ? rovingPoint.key : null
      const readoutPoint = hovered || pinned || peak || (points.length > 0 ? points[points.length - 1] : null)
      const ticks = [1, 0.75, 0.5, 0.25, 0]
      const step = Math.max(1, Math.ceil(points.length / 8))
      const metricLabel = metric === 'cost' ? t('chart.cost') : t('chart.tokens')
      const kindLabel = chartType === 'line' ? t('chart.kindLine') : t('chart.kindBar')
      const formatTick = (ratio) => {
        const raw = max * ratio
        if (metric === 'cost') {
          const yuan = raw / 1e9
          if (yuan === 0) return '¥0'
          if (max / 1e9 < 2) return '¥' + yuan.toFixed(2)
          if (max / 1e9 < 20) return '¥' + yuan.toFixed(1)
          return '¥' + Math.round(yuan).toLocaleString('en-US')
        }
        return formatCompactTokens(raw)
      }
      const avg = points.length > 0 ? totalMetric / points.length : 0
      const metricText = (value) => metric === 'cost' ? formatCost(value) : formatCompactTokens(value) + ' tok'

      const head = h(CardHead, {
        id: 'luc-trend-title', title: t('chart.title'),
        sub: isDayGrain ? t('chart.sub') : t('chart.subGrain', { grain: grainLabel }),
        side: h('div', { className: 'luc-trend-controls' },
          h(Segmented, {
            small: true, ariaLabel: t('chart.metricAria'), value: metric, onChange: onMetric,
            options: [{ id: 'cost', label: t('chart.cost') }, { id: 'tokens', label: t('chart.tokens') }],
          }),
          h(Segmented, {
            small: true, ariaLabel: t('chart.typeAria'), value: chartType, onChange: onChartType,
            options: [{ id: 'bar', label: t('chart.bars') }, { id: 'line', label: t('chart.line') }],
          })),
      })
      const sectionProps = {
        className: 'luc-card luc-trend-card', ref: chartRef,
        'data-grain': String(grainMinutes), 'data-chart-type': chartType,
        'aria-labelledby': 'luc-trend-title',
      }

      if (!points.length || peak === null || peakAmount <= 0) {
        return h('section', sectionProps, head, h(EmptyBlock, { title: t('chart.empty') }))
      }

      let readoutPrefix = ''
      if (!hovered) {
        if (pinned) readoutPrefix = t('chart.pinned') + ' · '
        else if (peak && readoutPoint && readoutPoint.key === peak.key) readoutPrefix = t('chart.peak') + ' · '
      }
      const readoutDate = isDayGrain
        ? readoutPoint.date + ' ' + t(WEEKDAY_KEYS[weekdayOfDate(readoutPoint.date)])
        : readoutPoint.date + ' ' + t(WEEKDAY_KEYS[weekdayOfDate(readoutPoint.date)]) + ' · ' + readoutPoint.displayLabel

      const readout = readoutPoint
        ? h('div', { className: 'luc-readout-main' },
          h('span', { className: 'luc-readout-date' }, readoutPrefix, readoutDate),
          h('span', { className: 'luc-readout-items' },
            h('span', { className: 'luc-readout-item' }, h('strong', null, entryCostText(readoutPoint)), ' ', t('chart.cost')),
            h('span', { className: 'luc-readout-item' }, h('strong', null, formatCompactTokens(readoutPoint.tokens)), ' tok'),
            h('span', { className: 'luc-readout-item' }, h('strong', null, formatExact(readoutPoint.requests)), ' ', t('unit.calls')),
            typeof readoutPoint.sessions === 'number'
              ? h('span', { className: 'luc-readout-item' }, h('strong', null, formatExact(readoutPoint.sessions)), ' ', t('unit.sessions'))
              : null))
        : null

      const yAxis = h('div', { className: 'luc-chart-yaxis', 'aria-hidden': true },
        ticks.map((ratio) => h('span', {
          key: ratio, className: 'luc-chart-ytick', style: { bottom: (ratio * 100) + '%' },
        }, formatTick(ratio))))

      const gridlines = h('div', { className: 'luc-chart-gridlines', 'aria-hidden': true },
        ticks.map((ratio) => h('span', {
          key: ratio, className: 'luc-gridline', style: { bottom: (ratio * 100) + '%' },
        })))

      const ratios = points.map((point) => Math.max(0, Math.min(1, valueOf(point) / max)))
      let lineLayer = null
      if (chartType === 'line') {
        const coords = points.map((point, index) => {
          const x = ((index + 0.5) / points.length) * 1000
          const y = 100 - ratios[index] * 100
          return { point, x, y, ratio: ratios[index] }
        })
        const { line: linePath, area: areaPath } = smoothTrendPaths(coords)
        lineLayer = h('div', { className: 'luc-line-layer', 'aria-hidden': true },
          h('svg', { className: 'luc-line-svg', viewBox: '0 0 1000 100', preserveAspectRatio: 'none', focusable: 'false' },
            h('path', { className: cx('luc-line-area', metric === 'tokens' && 'luc-line-area-token'), d: areaPath }),
            h('path', {
              className: cx('luc-line-stroke', metric === 'tokens' && 'luc-line-token'),
              d: linePath, vectorEffect: 'non-scaling-stroke',
            })),
          h('div', { className: 'luc-line-dots' }, coords.map((coord) => h('span', {
            key: coord.point.key,
            className: cx('luc-line-dot', metric === 'tokens' && 'luc-line-dot-token',
              readoutPoint && coord.point.key === readoutPoint.key && 'luc-line-dot-active'),
            style: { left: ((coord.point.index + 0.5) / points.length * 100) + '%', bottom: (coord.ratio * 100) + '%' },
          }))))
      }

      const bars = points.map((point, index) => {
        const value = valueOf(point)
        const pct = ratios[index] * 100
        const highlighted = readoutPoint && point.key === readoutPoint.key
        const isPinned = pinned !== null && pinned.key === point.key
        const aria = t('chart.barAria', {
          date: point.ariaDate, cost: entryCostText(point),
          tokens: formatExact(point.tokens), requests: String(point.requests),
        })
        const togglePin = () => {
          setPinnedKey((previous) => previous === point.key ? null : point.key)
        }
        const showLabel = index === 0 || index === points.length - 1 || (index % step === 0 && points.length - 1 - index >= step)
        return h('div', {
          key: point.key,
          'data-start': String(point.startMs),
          'data-date': grainMinutes >= 1440 ? point.date : undefined,
          'data-chart-index': String(index),
          className: cx('luc-bar-col', highlighted && 'luc-bar-col-active'),
          role: 'button',
          tabIndex: point.key === rovingKey ? 0 : -1,
          'aria-pressed': isPinned ? 'true' : 'false',
          'aria-label': aria,
          title: aria,
          onMouseEnter: () => setHoverKey(point.key),
          onMouseLeave: () => setHoverKey(null),
          onFocus: () => { setFocusKey(point.key); setHoverKey(point.key) },
          onBlur: () => setHoverKey(null),
          onClick: () => { setFocusKey(point.key); togglePin() },
          onKeyDown: (event) => {
            let nextIndex = null
            if (event.key === 'ArrowRight' || event.key === 'ArrowDown') nextIndex = Math.min(points.length - 1, index + 1)
            else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') nextIndex = Math.max(0, index - 1)
            else if (event.key === 'Home') nextIndex = 0
            else if (event.key === 'End') nextIndex = points.length - 1
            if (nextIndex !== null) {
              event.preventDefault()
              const parent = event.currentTarget.parentElement
              const target = parent ? parent.querySelector('[data-chart-index="' + nextIndex + '"]') : null
              if (target && typeof target.focus === 'function') target.focus()
              return
            }
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault()
              togglePin()
            }
          },
        },
        chartType === 'bar'
          ? h('div', { className: 'luc-bar-track' },
            h('div', {
              className: cx('luc-bar', metric === 'tokens' && 'luc-bar-token', pct === 0 && 'luc-bar-zero'),
              style: { height: pct + '%' },
              'aria-hidden': true,
            }))
          : null,
        showLabel
          ? h('span', {
            className: cx('luc-bar-label', index === 0 && 'luc-bar-label-first', index === points.length - 1 && 'luc-bar-label-last'),
          }, point.xLabel)
          : null)
      })

      const ariaLabel = isDayGrain
        ? t('chart.ariaDay', { metric: metricLabel, kind: kindLabel, n: String(points.length) })
        : t('chart.ariaGrain', { metric: metricLabel, kind: kindLabel, grain: grainLabel, n: String(points.length) })
      const plot = h('div', {
        className: 'luc-chart-plot', role: 'group', 'aria-label': ariaLabel,
      },
      yAxis,
      h('div', { className: 'luc-chart-area' },
        gridlines,
        lineLayer,
        h('div', {
          className: cx('luc-bars', chartType === 'line' && 'luc-bars-line'),
          style: { gridTemplateColumns: 'repeat(' + points.length + ', minmax(0, 1fr))' },
        }, bars)))

      const plotWidth = Math.max(120, chartWidth - TREND_Y_AXIS_PX)
      const overflows = points.length * TREND_MIN_SLOT_PX > plotWidth + 0.5
      const innerStyle = overflows ? { minWidth: (TREND_Y_AXIS_PX + points.length * TREND_MIN_SLOT_PX) + 'px' } : undefined
      const scroller = h('div', { className: 'luc-chart-scroller' },
        h('div', { className: 'luc-chart-inner', style: innerStyle }, plot))

      const avgText = metric === 'cost'
        ? costText(avg, snap.stats.requests, snap.stats.unpricedRequests)
        : metricText(avg)
      const peakText = metric === 'cost' ? entryCostText(peak) : metricText(peakAmount)
      const footer = isDayGrain
        ? h('div', { className: 'luc-chart-footer' },
          h('span', null, t('chart.avgDay', { value: avgText, days: String(points.length) })),
          h('span', { className: 'luc-chart-footer-sep', 'aria-hidden': true }),
          h('span', null, t('chart.peakDay', { date: peak.date, value: peakText })))
        : h('div', { className: 'luc-chart-footer' },
          h('span', null, t('chart.avgBucket', { value: avgText, n: String(points.length) })),
          h('span', { className: 'luc-chart-footer-sep', 'aria-hidden': true }),
          h('span', null, t('chart.peakBucket', { label: peak.displayLabel, value: peakText })))

      return h('section', sectionProps,
        head,
        h('div', { className: 'luc-chart-readout' }, readout),
        scroller,
        footer)
    }


    function CompositionCard(props) {
      const { snap, t, metric, onMetric } = props
      const stats = snap.stats
      const tokens = stats.tokens
      const rows = bucketRows(tokens, stats.costByBucket)
      const totalValue = metric === 'cost' ? stats.costNano : tokens.totalTokens
      const C = 2 * Math.PI * 42
      const gap = rows.filter((row) => (metric === 'cost' ? row.costNano : row.tokens) > 0).length > 1 ? 1.8 : 0
      let offset = 0
      const segments = rows.map((row) => {
        const value = metric === 'cost' ? row.costNano : row.tokens
        const length = totalValue > 0 ? value / totalValue * C : 0
        const segment = { ...row, length, offset }
        offset += length
        return segment
      }).filter((row) => row.length > 0)
      const hit = cacheHitPct(tokens)
      const savedPct = formatShare(stats.savedNano, stats.costNano + stats.savedNano, 1)
      const summary = segments.map((row) => t(row.labelKey) + ' ' + formatShare(metric === 'cost' ? row.costNano : row.tokens, totalValue, 1)).join(' · ')
      const centerValue = metric === 'cost'
        ? costText(stats.costNano, stats.requests, stats.unpricedRequests)
        : formatCompactTokens(tokens.totalTokens)
      const centerLabel = metric === 'cost' ? t('mix.totalCost') : t('mix.totalTokens')
      return h('section', { className: 'luc-card luc-mix-card', 'aria-labelledby': 'luc-mix-title' },
        h(CardHead, {
          id: 'luc-mix-title', title: t('mix.title'), sub: t('mix.sub'),
          side: h(Segmented, {
            small: true, ariaLabel: t('mix.metricAria'), value: metric, onChange: onMetric,
            options: [{ id: 'cost', label: t('mix.cost') }, { id: 'tokens', label: t('mix.tokens') }],
          }),
        }),
        rows.length === 0
          ? h(EmptyBlock, { title: t('mix.empty') })
          : h('div', null,
            h('div', { className: 'luc-mix-body' },
              h('div', {
                className: 'luc-donut', role: 'img',
                'aria-label': t('mix.aria', { metric: metric === 'cost' ? t('mix.cost') : t('mix.tokens'), summary }),
              },
              h('svg', { viewBox: '0 0 100 100', className: 'luc-donut-svg', 'aria-hidden': true },
                h('circle', { cx: 50, cy: 50, r: 42, fill: 'none', strokeWidth: 11, className: 'luc-donut-track' }),
                segments.map((segment) => h('circle', {
                  key: segment.key, cx: 50, cy: 50, r: 42, fill: 'none', strokeWidth: 11,
                  className: 'luc-donut-seg luc-stroke-' + segment.key,
                  strokeDasharray: Math.max(0.5, segment.length - gap) + ' ' + C,
                  strokeDashoffset: -segment.offset,
                  transform: 'rotate(-90 50 50)',
                }))),
              h('div', { className: 'luc-donut-center' },
                h('span', { className: 'luc-donut-value' }, centerValue),
                h('span', { className: 'luc-donut-label' }, centerLabel))),
              h('div', { className: 'luc-legend' }, rows.map((row) => {
                const value = metric === 'cost' ? row.costNano : row.tokens
                return h('div', { className: 'luc-legend-row', key: row.key },
                  h('div', { className: 'luc-legend-top' },
                    h('span', { className: 'luc-legend-label' }, h('i', { className: 'luc-dot luc-dot-' + row.key, 'aria-hidden': true }), t(row.labelKey)),
                    h('span', { className: 'luc-legend-pct' }, formatShare(value, totalValue, 1))),
                  h('div', { className: 'luc-legend-values' },
                    h('span', null, formatCompactTokens(row.tokens) + ' tok'),
                    h('span', null, formatCost(row.costNano))))
              }))),
            h('div', { className: 'luc-callout' },
              h('span', { className: 'luc-callout-mark', 'aria-hidden': true }, '↘'),
              h('div', { className: 'luc-callout-text' },
                h('div', { className: 'luc-callout-strong' }, t('mix.saved', { value: formatCost(stats.savedNano) }),
                  hit !== null ? h('span', { className: 'luc-callout-chip' }, t('mix.hitNote', { pct: hit })) : null),
                h('div', null, stats.savedNano > 0 ? t('mix.savedNote', { pct: savedPct }) : t('mix.noSaved')),
                tokens.reasoningTokens > 0 ? h('div', { className: 'luc-callout-fine' }, t('mix.reasoning', { n: formatExact(tokens.reasoningTokens) })) : null)))
      )
    }

    function ModelsCard(props) {
      const { snap, t, filter, onFilter } = props
      const models = snap.models || []
      const total = snap.stats.costNano
      const origins = snap.origins || []

      const list = models.length === 0
        ? h(EmptyBlock, { title: t('models.empty') })
        : h('div', { className: 'luc-rank-list' }, models.map((model) => {
          const active = Boolean(filter && filter.kind === 'model' && filter.key === model.key)
          const name = model.model || t('models.unknown')
          const provider = model.provider || t('models.unknownProvider')
          const pct = model.unpricedRequests > 0 && model.unpricedRequests >= model.requests
            ? '—'
            : formatShare(model.costNano, total, 1)
          const width = model.costNano > 0 && total > 0 ? (model.costNano / total * 100) + '%' : '0%'
          return h('button', {
            type: 'button', key: model.key,
            className: 'luc-rank-row', 'aria-pressed': active ? 'true' : 'false',
            title: t('models.clickHint'),
            onClick: () => onFilter({ kind: 'model', key: model.key, label: provider + ' / ' + name }),
          },
          h('span', { className: 'luc-rank-top' },
            h('span', { className: 'luc-rank-name' }, name),
            h('span', { className: 'luc-rank-cost' }, entryCostText(model))),
          h('span', { className: 'luc-rank-meta' },
            h('span', { className: 'luc-provider-chip' }, provider),
            h('span', {
              className: 'luc-family-chip', title: model.pricingVersion || undefined,
            }, model.pricingModel || t('models.unpriced')),
            h('span', null, t('models.sessions', { n: String(model.sessions) })),
            h('span', null, t('models.requests', { n: formatExact(model.requests) })),
            h('span', { className: 'luc-rank-share' }, pct)),
          h('span', { className: 'luc-rank-bar', 'aria-hidden': true },
            h('span', { className: 'luc-rank-fill', style: { width } })))
        }))

      let originBlock = null
      if (origins.length > 0) {
        const originSummary = origins.map((origin) => {
          return originLabel(t, origin.origin) + ' ' + entryCostText(origin) + ' (' + formatShare(origin.costNano, total, 1) + ')'
        }).join(' · ')
        const stack = h('div', {
          className: 'luc-stack', role: 'img', 'aria-label': t('origin.aria') + ' ' + originSummary,
        }, origins.map((origin) => h('span', {
          key: origin.origin,
          className: cx('luc-stack-seg', originColorClass(origin.origin)),
          style: { width: (origin.costNano > 0 && total > 0 ? origin.costNano / total * 100 : 0) + '%' },
          title: originLabel(t, origin.origin) + ' · ' + entryCostText(origin) + ' · ' + formatShare(origin.costNano, total, 1),
        })))
        const legend = h('div', { className: 'luc-origin-legend' }, origins.map((origin) => h('div', {
          className: 'luc-origin-item', key: origin.origin,
        },
        h('i', { className: cx('luc-dot', originColorClass(origin.origin)), 'aria-hidden': true }),
        h('span', { className: 'luc-origin-name' }, originLabel(t, origin.origin)),
        h('span', { className: 'luc-origin-cost' }, entryCostText(origin)),
        h('span', { className: 'luc-origin-share' }, formatShare(origin.costNano, total, 1)),
        h('span', { className: 'luc-origin-count' }, t('models.sessions', { n: String(origin.sessions) })))))
        originBlock = h('div', { className: 'luc-origin-block' },
          h('h3', { className: 'luc-origin-heading' }, t('origin.title')),
          stack,
          legend)
      }

      return h('section', { className: 'luc-card luc-rank-card', 'aria-labelledby': 'luc-models-title' },
        h(CardHead, { id: 'luc-models-title', title: t('models.title'), sub: t('models.sub') }),
        list,
        h('p', { className: 'luc-hint' }, t('models.clickHint')),
        originBlock)
    }

    function WorkspacesCard(props) {
      const { snap, t, filter, onFilter } = props
      const workspaces = snap.workspaces || []
      const total = snap.stats.costNano

      const list = workspaces.length === 0
        ? h(EmptyBlock, { title: t('ws.empty') })
        : h('div', { className: 'luc-rank-list' }, workspaces.map((ws) => {
          const active = Boolean(filter && filter.kind === 'workspace' && filter.key === ws.key)
          const name = ws.name || t('ws.none')
          const pct = formatShare(ws.costNano, total, 1)
          const width = ws.costNano > 0 && total > 0 ? (ws.costNano / total * 100) + '%' : '0%'
          return h('button', {
            type: 'button', key: ws.key || '__none__',
            className: 'luc-rank-row', 'aria-pressed': active ? 'true' : 'false',
            title: ws.cwd || t('ws.none'),
            onClick: () => onFilter({ kind: 'workspace', key: ws.key, label: name }),
          },
          h('span', { className: 'luc-rank-top' },
            h('span', { className: 'luc-rank-name' }, name),
            h('span', { className: 'luc-rank-cost' }, entryCostText(ws))),
          h('span', { className: 'luc-rank-meta' },
            h('span', { className: 'luc-rank-path', title: ws.cwd || '' }, ws.cwd || t('ws.none')),
            h('span', null, t('models.sessions', { n: String(ws.sessions) })),
            h('span', null, t('models.requests', { n: formatExact(ws.requests) })),
            h('span', { className: 'luc-rank-share' }, pct)),
          h('span', { className: 'luc-rank-bar', 'aria-hidden': true },
            h('span', { className: 'luc-rank-fill', style: { width } })))
        }))

      return h('section', { className: 'luc-card luc-rank-card', 'aria-labelledby': 'luc-ws-title' },
        h(CardHead, { id: 'luc-ws-title', title: t('ws.title'), sub: t('ws.sub') }),
        list,
        h('p', { className: 'luc-hint' }, t('ws.clickHint')))
    }

    function RhythmCard(props) {
      const { snap, t } = props
      const [hover, setHover] = useState(-1)
      const top = topHeatCell(snap)
      const [focusIndex, setFocusIndex] = useState(() => top ? top.index : 0)
      const max = Math.max(1, ...snap.heatmap.costNano)
      const active = hover >= 0 ? {
        index: hover,
        weekday: Math.floor(hover / 24),
        hour: hover % 24,
        costNano: snap.heatmap.costNano[hover],
        tokens: snap.heatmap.tokens[hover],
        requests: snap.heatmap.requests[hover],
      } : top
      const readout = active
        ? t('heat.cell', {
          day: t(WEEKDAY_KEYS[active.weekday]), hour: pad2(active.hour) + ':00',
          cost: formatCost(active.costNano), tokens: formatCompactTokens(active.tokens), requests: formatExact(active.requests),
        })
        : t('heat.empty')

      const head = h(CardHead, {
        id: 'luc-heat-title', title: t('heat.title'), sub: t('heat.sub'),
        side: h('div', { className: 'luc-heat-readout' }, readout),
      })

      if (top === null) {
        return h('section', { className: 'luc-card luc-heat-card', 'aria-labelledby': 'luc-heat-title' },
          head,
          h(EmptyBlock, { title: t('heat.empty') }))
      }

      const hourLabels = Array.from({ length: 24 }, (_, hour) => h('span', {
        key: 'h' + hour, className: 'luc-heat-hour', 'aria-hidden': true,
      }, pad2(hour)))

      const dayCells = WEEKDAY_KEYS.flatMap((dayKey, weekday) => {
        const cells = Array.from({ length: 24 }, (_, hour) => {
          const index = weekday * 24 + hour
          const cost = snap.heatmap.costNano[index]
          const tokens = snap.heatmap.tokens[index]
          const requests = snap.heatmap.requests[index]
          const strength = cost > 0 ? Math.sqrt(cost / max) : 0
          const mix = Math.round(14 + strength * 78)
          const label = t('heat.cell', {
            day: t(dayKey), hour: pad2(hour) + ':00', cost: formatCost(cost),
            tokens: formatCompactTokens(tokens), requests: formatExact(requests),
          })
          return h('span', {
            key: 'cell-' + index,
            className: cx('luc-heat-cell', requests > 0 && 'luc-heat-cell-filled'),
            style: cost > 0 ? { backgroundColor: 'color-mix(in srgb, var(--dsw-alias-brand-primary) ' + mix + '%, transparent)' } : undefined,
            title: label,
            'aria-label': label,
            role: 'img',
            tabIndex: index === focusIndex ? 0 : -1,
            'data-heat-index': index,
            onMouseEnter: () => setHover(index),
            onFocus: () => { setFocusIndex(index); setHover(index) },
            onClick: () => { setFocusIndex(index); setHover(index) },
            onKeyDown: (event) => {
              let next = null
              if (event.key === 'ArrowRight') next = weekday * 24 + Math.min(23, hour + 1)
              else if (event.key === 'ArrowLeft') next = weekday * 24 + Math.max(0, hour - 1)
              else if (event.key === 'ArrowDown') next = ((weekday + 1) % 7) * 24 + hour
              else if (event.key === 'ArrowUp') next = ((weekday + 6) % 7) * 24 + hour
              else if (event.key === 'Home') next = weekday * 24
              else if (event.key === 'End') next = weekday * 24 + 23
              if (next === null) return
              event.preventDefault()
              const target = event.currentTarget.parentElement
                ? event.currentTarget.parentElement.querySelector('[data-heat-index="' + next + '"]')
                : null
              if (target && typeof target.focus === 'function') target.focus()
            },
          })
        })
        return [h('span', { key: 'day-' + weekday, className: 'luc-heat-day' }, t(dayKey)), ...cells]
      })

      const grid = h('div', {
        className: 'luc-heat-grid', role: 'group', 'aria-label': t('heat.aria'),
        onMouseLeave: () => setHover(-1),
        onBlur: (event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) setHover(-1)
        },
      },
      h('span', { className: 'luc-heat-corner', 'aria-hidden': true }),
      hourLabels,
      dayCells)

      const footer = h('div', { className: 'luc-heat-foot' },
        h('span', { className: 'luc-heat-legend-label' }, t('heat.less')),
        h('span', { className: 'luc-heat-gradient', 'aria-hidden': true }),
        h('span', { className: 'luc-heat-legend-label' }, t('heat.more')),
        h('span', { className: 'luc-heat-foot-note' }, t('heat.sub')))

      return h('section', { className: 'luc-card luc-heat-card', 'aria-labelledby': 'luc-heat-title' },
        head,
        h('div', { className: 'luc-heat-scroll' }, grid),
        footer)
    }

    const SESSION_COLUMNS = [
      { key: 'title', labelKey: 'table.session', dir: 'asc' },
      { key: 'model', labelKey: 'table.model', dir: 'asc' },
      { key: 'costNano', labelKey: 'table.cost', dir: 'desc' },
      { key: 'totalTokens', labelKey: 'table.tokens', dir: 'desc' },
      { key: 'requests', labelKey: 'table.calls', dir: 'desc' },
      { key: 'lastAt', labelKey: 'table.last', dir: 'desc' },
    ]

    function compareSessions(a, b, sort) {
      let av
      let bv
      if (sort.key === 'title') {
        av = (a.title || '').toLowerCase()
        bv = (b.title || '').toLowerCase()
      } else if (sort.key === 'model') {
        av = ((a.provider || '') + ' ' + (a.model || '')).toLowerCase()
        bv = ((b.provider || '') + ' ' + (b.model || '')).toLowerCase()
      } else if (sort.key === 'totalTokens') {
        av = a.tokens.totalTokens
        bv = b.tokens.totalTokens
      } else if (sort.key === 'lastAt') {
        av = a.lastAt || 0
        bv = b.lastAt || 0
      } else {
        av = a[sort.key] || 0
        bv = b[sort.key] || 0
      }
      let result = typeof av === 'string' ? av.localeCompare(bv) : av - bv
      if (sort.dir === 'desc') result = -result
      if (result === 0) result = (b.costNano || 0) - (a.costNano || 0)
      return result
    }

    function SessionDetail(props) {
      const { session: s, t, openSession } = props
      const rows = bucketRows(s.tokens, s.costByBucket)
      const hit = cacheHitPct(s.tokens)
      const usedModels = Array.isArray(s.models) && s.models.length > 0
        ? s.models
        : [{ provider: s.provider, model: s.model }]
      const uniqueModels = [...new Set(usedModels.map((entry) => entry.model || t('models.unknown')))]
      const uniqueProviders = [...new Set(usedModels.map((entry) => entry.provider || t('models.unknownProvider')))]
      const facts = [
        ['detail.source', originLabel(t, s.origin)],
        ['detail.model', uniqueModels.join(' / ')],
        ['detail.provider', uniqueProviders.join(' / ')],
        ['detail.workspace', s.cwd || t('ws.none')],
        ['detail.created', formatDateTime(s.createdAt)],
        ['detail.firstUsage', formatDateTime(s.firstAt)],
        ['detail.lastUsage', formatDateTime(s.lastAt)],
        ['detail.id', s.id],
      ]
      return h('div', { className: 'luc-detail' },
        h('div', { className: 'luc-detail-col' },
          h('h3', { className: 'luc-detail-h' }, t('detail.tokensTitle')),
          hit !== null ? h('span', { className: 'luc-detail-chip' }, t('detail.cacheHit', { pct: hit })) : null,
          h('div', { className: 'luc-detail-rows' },
            rows.map((row) => h('div', { className: 'luc-detail-line', key: row.key },
              h('span', { className: 'luc-detail-label' }, h('i', { className: 'luc-dot luc-dot-' + row.key, 'aria-hidden': true }), t(row.labelKey)),
              h('span', { className: 'luc-detail-amount' }, formatExact(row.tokens), h('span', { className: 'luc-detail-unit' }, ' tok')),
              h('span', { className: 'luc-detail-cost' }, formatCost(row.costNano)))),
            h('div', { className: 'luc-detail-line luc-detail-total' },
              h('span', { className: 'luc-detail-label' }, t('detail.total')),
              h('span', { className: 'luc-detail-amount' }, formatExact(s.tokens.totalTokens), h('span', { className: 'luc-detail-unit' }, ' tok')),
              h('span', { className: 'luc-detail-cost' }, entryCostText(s)))),
          s.tokens.reasoningTokens > 0
            ? h('div', { className: 'luc-detail-note' }, t('mix.reasoning', { n: formatExact(s.tokens.reasoningTokens) }))
            : null,
          s.inheritedExcluded
            ? h('div', { className: 'luc-detail-note' }, t('detail.inherited'))
            : null,
          s.unpricedRequests > 0
            ? h('div', { className: 'luc-detail-note' }, t('detail.unpriced', { n: formatExact(s.unpricedRequests) }))
            : null),
        h('div', { className: 'luc-detail-col' },
          h('h3', { className: 'luc-detail-h' }, t('detail.factsTitle')),
          h('dl', { className: 'luc-facts' }, facts.map(([key, value]) => h('div', { className: 'luc-fact', key },
            h('dt', null, t(key)),
            h('dd', { className: cx((key === 'detail.id' || key === 'detail.workspace') && 'luc-break') }, value)))),
          h('div', { className: 'luc-detail-actions' },
            h('span', { className: 'luc-detail-note' }, t('detail.activeDays', { n: String(s.activeDays) }) + ' · ' + t('table.turns', { n: formatExact(s.turns) }) + ' · ' + t('models.requests', { n: formatExact(s.requests) })),
            openSession && s.id
              ? h('button', {
                type: 'button', className: 'luc-btn luc-btn-primary luc-open-session',
                onClick: () => openSession(s.id), title: t('detail.openHint'),
              }, t('detail.open'), h(ArrowUpRightIcon))
              : null)))
    }

    function SessionTable(props) {
      const { snap, t, query, onQuery, filter, onFilter, sort, onSort, expandedId, onExpand, openSession, tableRef } = props
      const all = snap.sessions || []
      const q = query.trim().toLowerCase()
      const rows = useMemo(() => {
        let list = all
        if (filter) {
          if (filter.kind === 'model') list = list.filter((s) => Array.isArray(s.modelKeys) ? s.modelKeys.includes(filter.key) : s.modelKey === filter.key)
          else if (filter.kind === 'workspace') list = list.filter((s) => (s.cwd || '') === filter.key)
        }
        if (q) {
          list = list.filter((s) => {
            const allModels = Array.isArray(s.models)
              ? s.models.map((entry) => (entry.model || '') + ' ' + (entry.provider || '')).join('\n')
              : ''
            const haystack = [s.title, s.id, s.model, s.provider, allModels, s.cwd, workspaceLabel(t, s)].join('\n').toLowerCase()
            return haystack.includes(q)
          })
        }
        return list.slice().sort((a, b) => compareSessions(a, b, sort))
      }, [all, q, filter, sort, t])

      useEffect(() => {
        if (expandedId !== null && !rows.some((row) => row.id === expandedId)) onExpand(null)
      }, [rows, expandedId, onExpand])

      const hasFilters = Boolean(filter) || query.trim() !== ''
      function clearAll() {
        onQuery('')
        onFilter(null)
      }

      return h('section', { className: 'luc-card luc-table-card', ref: tableRef, 'aria-labelledby': 'luc-sessions-title' },
        h(CardHead, { id: 'luc-sessions-title', title: t('table.title'), sub: t('table.sub') }),
        h('div', { className: 'luc-table-tools' },
          h('div', { className: 'luc-search', role: 'search' },
            h('span', { className: 'luc-search-icon', 'aria-hidden': true }, h(SearchIcon)),
            h('input', {
              className: 'luc-search-input', type: 'search', value: query,
              placeholder: t('table.search'), 'aria-label': t('table.search'),
              onChange: (event) => onQuery(event.target.value),
              spellCheck: false, autoComplete: 'off',
            }),
            query
              ? h('button', { type: 'button', className: 'luc-search-clear', onClick: () => onQuery(''), 'aria-label': t('table.clearSearch'), title: t('table.clearSearch') }, '×')
              : null),
          filter
            ? h('span', { className: 'luc-filter-chip' },
              h('span', { className: 'luc-filter-kind' }, t(filter.kind === 'model' ? 'table.filterModel' : 'table.filterWorkspace')),
              h('span', { className: 'luc-filter-name', title: filter.label }, filter.label),
              h('button', {
                type: 'button', className: 'luc-filter-x', onClick: () => onFilter(null),
                'aria-label': t('table.removeFilter'), title: t('table.removeFilter'),
              }, '×'))
            : null,
          h('span', { className: 'luc-table-result' }, t('table.results', { shown: String(rows.length), total: String(all.length) }))),
        h('div', { className: 'luc-table-scroll' },
          h('table', { className: 'luc-table' },
            h('thead', null, h('tr', null, SESSION_COLUMNS.map((column) => {
              const active = sort.key === column.key
              return h('th', {
                key: column.key,
                scope: 'col',
                className: cx('luc-th', 'luc-th-' + column.key),
                'aria-sort': active ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none',
              }, h('button', {
                type: 'button', className: cx('luc-sort-btn', active && 'luc-sort-active'),
                onClick: () => onSort(column),
                'aria-label': t('table.sortBy', { label: t(column.labelKey) }),
                title: t('table.sortBy', { label: t(column.labelKey) }),
              }, t(column.labelKey), h('span', { className: 'luc-sort-arrow', 'aria-hidden': true }, active ? (sort.dir === 'asc' ? '↑' : '↓') : '↕')))
            }))),
            h('tbody', null,
              rows.length === 0
                ? h('tr', null, h('td', { colSpan: SESSION_COLUMNS.length, className: 'luc-table-empty' },
                  h('div', { className: 'luc-table-empty-title' }, t('table.noMatch')),
                  h('div', { className: 'luc-table-empty-text' }, t('table.noMatchHint')),
                  hasFilters ? h('button', { type: 'button', className: 'luc-btn', onClick: clearAll }, t('table.clearAll')) : null))
                : rows.flatMap((s, index) => {
                  const expanded = expandedId === s.id
                  const title = s.title || t('table.untitled')
                  const detailId = 'luc-session-detail-' + index
                  const share = s.unpricedRequests > 0 && s.unpricedRequests >= s.requests
                    ? '—'
                    : formatShare(s.costNano, snap.stats.costNano, 1)
                  const tokensTitle = t('table.tokensTitle', {
                    total: formatExact(s.tokens.totalTokens), input: formatExact(s.tokens.uncachedInputTokens),
                    read: formatExact(s.tokens.cacheReadTokens), output: formatExact(s.tokens.outputTokens),
                  })
                  const sModels = Array.isArray(s.models) && s.models.length > 0
                    ? s.models
                    : [{ key: s.modelKey, provider: s.provider, model: s.model }]
                  const mixedCount = sModels.length
                  const modelTitle = sModels.map((entry) => (entry.provider || t('models.unknownProvider')) + ' / ' + (entry.model || t('models.unknown'))).join('\n')
                  return [
                    h('tr', { key: s.id, className: cx('luc-table-row', expanded && 'luc-table-row-open') },
                      h('td', { className: 'luc-td luc-td-title' },
                        h('button', {
                          type: 'button', className: 'luc-session-toggle', onClick: () => onExpand(expanded ? null : s.id),
                          'aria-expanded': expanded ? 'true' : 'false', 'aria-controls': expanded ? detailId : undefined,
                          'aria-label': (expanded ? t('table.collapse') : t('table.expand')) + ': ' + title,
                        },
                        h('span', { className: 'luc-session-toggle-mark', 'aria-hidden': true }, h(ChevronIcon, { open: expanded })),
                        h('span', { className: 'luc-session-main' },
                          h('span', { className: 'luc-session-title-text', title }, title),
                          h('span', { className: 'luc-session-sub' },
                            s.origin !== 'user' ? h('span', { className: cx('luc-badge-origin', 'luc-origin-badge-' + s.origin) }, originLabel(t, s.origin)) : null,
                            h('span', { className: 'luc-session-ws', title: s.cwd || '' }, workspaceLabel(t, s)),
                            h('span', { className: 'luc-dot-sep', 'aria-hidden': true }, '·'),
                            h('span', { className: 'luc-session-id', title: s.id }, '#' + s.id.slice(-8)))))),
                      h('td', { className: 'luc-td luc-td-model' },
                        h('span', { className: 'luc-model-text', title: modelTitle }, s.model || t('models.unknown')),
                        h('span', { className: 'luc-cell-sub' }, mixedCount > 1 ? t('models.mixedCount', { n: String(mixedCount) }) : (s.provider || t('models.unknownProvider')))),
                      h('td', { className: 'luc-td luc-td-cost' },
                        h('span', { className: 'luc-cost-cell' }, entryCostText(s)),
                        h('span', { className: 'luc-cell-sub' }, share)),
                      h('td', { className: 'luc-td luc-td-tokens', title: tokensTitle },
                        h('span', { className: 'luc-token-cell' }, formatCompactTokens(s.tokens.totalTokens)),
                        h('span', { className: 'luc-cell-sub' }, t('table.tokens'))),
                      h('td', { className: 'luc-td luc-td-calls' },
                        h('span', { className: 'luc-call-cell' }, formatExact(s.requests)),
                        h('span', { className: 'luc-cell-sub' }, t('table.turns', { n: formatExact(s.turns) }))),
                      h('td', { className: 'luc-td luc-td-last', title: formatDateTime(s.lastAt) },
                        h('span', { className: 'luc-last-cell' }, formatShortDateTime(s.lastAt)),
                        h('span', { className: 'luc-cell-sub' }, t('detail.activeDays', { n: String(s.activeDays) })))),
                    expanded
                      ? h('tr', { key: s.id + '-detail', className: 'luc-detail-row' },
                        h('td', { colSpan: SESSION_COLUMNS.length, id: detailId },
                          h(SessionDetail, { session: s, t, openSession })))
                      : null,
                  ]
                })))))
    }

    function MethodCard(props) {
      const { snap, t } = props
      const pricing = snap && snap.pricing ? snap.pricing : null
      if (!pricing) return null
      const models = Array.isArray(pricing.models) ? pricing.models : []
      const catalog = pricing.catalog && typeof pricing.catalog === 'object' ? pricing.catalog : null
      const fx = pricing.fx && typeof pricing.fx === 'object' ? pricing.fx : null
      const fxRate = fx && Number.isFinite(fx.rate) && fx.rate > 0 ? fx.rate : null
      const catalogRate = fxRate ?? (catalog && Number.isFinite(catalog.usdCnyRate) && catalog.usdCnyRate > 0 ? catalog.usdCnyRate : 7.2)
      const statusNote = pricing.status === 'unavailable'
        ? t('method.unavailable')
        : pricing.status === 'stale'
          ? t('method.stale', { time: formatDateTime(pricing.fetchedAt) })
          : pricing.refreshError
            ? t('method.refreshError', { time: formatDateTime(pricing.fetchedAt) })
            : null
      let catalogNote = ''
      if (catalog) {
        if (catalog.status === 'unavailable') catalogNote = t('method.catalogUnavailable')
        else if (catalog.status === 'stale') catalogNote = t('method.catalogStale', { time: formatDateTime(catalog.fetchedAt) })
        else if (catalog.refreshError) catalogNote = t('method.catalogRefreshError', { time: formatDateTime(catalog.fetchedAt) })
        else catalogNote = t('method.catalogFresh', {
          time: formatDateTime(catalog.fetchedAt), expires: formatDateTime(catalog.expiresAt), url: catalog.sourceUrl || 'models.dev',
        })
      }
      let fxNote = ''
      if (fx) {
        const rate = String(fxRate ?? 7.2)
        const source = fx.source || '—'
        if (fx.status === 'override') {
          fxNote = t('method.fxOverride', {
            rate, source: fx.source === 'env' ? 'DSH_USAGE_USD_CNY' : fx.source === 'config' ? 'config' : source,
          })
        } else if (fx.status === 'fallback' || fxRate === null) {
          fxNote = t('method.fxFallback', { rate })
        } else if (fx.status === 'stale') {
          fxNote = t('method.fxStale', { time: formatDateTime(fx.fetchedAt), rate, source })
        } else if (fx.refreshError) {
          fxNote = t('method.fxRefreshError', { time: formatDateTime(fx.fetchedAt), rate, source })
        } else {
          fxNote = t('method.fxFresh', {
            rate, source, observed: formatDateTime(fx.observedAt || fx.fetchedAt),
            time: formatDateTime(fx.fetchedAt), expires: formatDateTime(fx.expiresAt),
          })
        }
      }
      return h('details', { className: 'luc-card luc-method' },
        h('summary', { className: 'luc-method-summary' },
          h('span', { className: 'luc-method-summary-text' }, h('span', { className: 'luc-method-chev', 'aria-hidden': true }, '›'), t('method.summary')),
          h('span', { className: 'luc-method-verified' }, 'CNY · ' + (pricing.checkedAt || '—'))),
        h('div', { className: 'luc-method-body' },
          h('div', { className: 'luc-method-grid' },
            h('section', null, h('h3', { className: 'luc-method-h' }, t('method.sourceTitle')), h('p', { className: 'luc-method-p' }, t('method.sourceBody'))),
            h('section', null, h('h3', { className: 'luc-method-h' }, t('method.tokenTitle')), h('p', { className: 'luc-method-p' }, t('method.tokenBody'))),
            h('section', null, h('h3', { className: 'luc-method-h' }, t('method.costTitle')), h('p', { className: 'luc-method-p' }, t('method.costBody', { fallback: '7.2' }))),
            h('section', null, h('h3', { className: 'luc-method-h' }, t('method.limitTitle')), h('p', { className: 'luc-method-p' }, t('method.limitBody')))),
          h('div', { className: 'luc-price-wrap' },
            h('h3', { className: 'luc-method-h' }, t('method.priceTitle')),
            statusNote ? h('p', { className: 'luc-method-p luc-pricing-status' }, statusNote) : null,
            models.length > 0
              ? h('table', { className: 'luc-price-table' },
                h('thead', null, h('tr', null,
                  h('th', { scope: 'col' }, t('method.model')),
                  h('th', { scope: 'col' }, t('method.hit')),
                  h('th', { scope: 'col' }, t('method.miss')),
                  h('th', { scope: 'col' }, t('method.output')))),
                h('tbody', null, models.map((entry) => {
                  const rate = entry.rates || {}
                  const cell = (pair) => (Array.isArray(pair) ? formatRate(pair[0]) + ' / ' + formatRate(pair[1]) : '—')
                  return h('tr', { key: entry.id },
                    h('th', { scope: 'row' },
                      h('div', null, entry.id),
                      entry.version ? h('div', { className: 'luc-price-version' }, entry.version) : null),
                    h('td', null, cell(rate.hit)),
                    h('td', null, cell(rate.miss)),
                    h('td', null, cell(rate.out)))
                })))
              : null,
            catalog
              ? h('div', { className: 'luc-method-catalog', 'data-luc-catalog': catalog.status || '' },
                h('h3', { className: 'luc-method-h' }, t('method.catalogTitle')),
                h('p', { className: 'luc-method-p' }, t('method.catalogSummary', {
                  models: String(catalog.pricedModels || 0), providers: String(catalog.providerCount || 0), rate: String(catalogRate),
                })),
                h('p', { className: 'luc-method-p luc-pricing-status' }, catalogNote))
              : null,
            fx
              ? h('div', { className: 'luc-method-fx', 'data-luc-fx': fx.status || '' },
                h('h3', { className: 'luc-method-h' }, t('method.fxTitle')),
                h('p', { className: 'luc-method-p luc-pricing-status' }, fxNote))
              : null),
          h('div', { className: 'luc-method-foot' },
            pricing.fetchedAt && pricing.expiresAt
              ? h('span', null, t('method.checked', { time: formatDateTime(pricing.fetchedAt), expires: formatDateTime(pricing.expiresAt) }))
              : h('span', null, t('method.unavailable')),
            h('span', null, t('method.footer')))))
    }

    function UsageDashboard(props) {
      const t = makeTranslator(props.t)
      const { store, badgeStore, openSession, prefs } = props
      const [range, setRangeState] = useState(() => loadDashboardRange())
      const state = useUsageSnapshot(store, range)
      const snap = state.snap
      const [query, setQuery] = useState('')
      const [filter, setFilter] = useState(null)
      const [sort, setSort] = useState({ key: 'costNano', dir: 'desc' })
      const [expandedId, setExpandedId] = useState(null)
      const [trendMetric, setTrendMetricState] = useState(() => loadStoredChoice(DASHBOARD_TREND_METRIC_KEY, DASHBOARD_METRIC_VALUES, 'cost'))
      const [compositionMetric, setCompositionMetricState] = useState(() => loadStoredChoice(DASHBOARD_COMPOSITION_METRIC_KEY, DASHBOARD_METRIC_VALUES, 'cost'))
      const [chartType, setChartTypeState] = useState(() => loadStoredChoice(DASHBOARD_CHART_TYPE_KEY, DASHBOARD_CHART_TYPES, 'bar'))
      const tableRef = useRef(null)

      function setRange(next) {
        if (!RANGES.includes(next)) return
        setRangeState(next)
        saveDashboardRange(next)
      }

      function setTrendMetric(next) {
        if (!DASHBOARD_METRIC_VALUES.includes(next)) return
        setTrendMetricState(next)
        saveStoredChoice(DASHBOARD_TREND_METRIC_KEY, DASHBOARD_METRIC_VALUES, next)
      }

      function setCompositionMetric(next) {
        if (!DASHBOARD_METRIC_VALUES.includes(next)) return
        setCompositionMetricState(next)
        saveStoredChoice(DASHBOARD_COMPOSITION_METRIC_KEY, DASHBOARD_METRIC_VALUES, next)
      }

      function setChartType(next) {
        if (!DASHBOARD_CHART_TYPES.includes(next)) return
        setChartTypeState(next)
        saveStoredChoice(DASHBOARD_CHART_TYPE_KEY, DASHBOARD_CHART_TYPES, next)
      }

      useEffect(() => {
        setFilter(null)
        setExpandedId(null)
      }, [range])

      function onRefresh() {
        if (store && typeof store.refresh === 'function') void store.refresh({ rescan: true })
        if (badgeStore && typeof badgeStore.refresh === 'function') void badgeStore.refresh({ rescan: true })
      }

      function onFilter(next) {
        setFilter((previous) => {
          const same = previous && next && previous.kind === next.kind && previous.key === next.key
          return same ? null : next
        })
        setExpandedId(null)
        if (tableRef.current && typeof tableRef.current.scrollIntoView === 'function') {
          tableRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' })
        }
      }

      function onSort(column) {
        setSort((previous) => previous.key === column.key
          ? { key: column.key, dir: previous.dir === 'asc' ? 'desc' : 'asc' }
          : { key: column.key, dir: column.dir })
      }

      const noUsableSnapshot = Boolean(snap) && snap.incomplete && snap.stats.sessions === 0
      const isEmpty = Boolean(snap) && snap.stats.requests === 0 && !noUsableSnapshot
      const statusText = state.status === 'stale' && snap
        ? t('stale', { time: formatClock(snap.generatedAt) })
        : null
      const warnings = []
      if (snap && snap.incomplete && !noUsableSnapshot) {
        warnings.push({ tone: 'warn', text: t('incomplete', { n: String(Math.max(1, snap.failedSessions || 0)) }) })
      }
      if (snap && snap.stats.unpricedRequests > 0) {
        warnings.push({ tone: 'warn', text: t('pricing.unpriced', {
          n: formatExact(snap.stats.unpricedRequests),
          tokens: formatCompactTokens(snap.stats.unpricedTokens),
        }) })
      }
      if (snap && snap.pricing) {
        const fetched = formatDateTime(snap.pricing.fetchedAt)
        if (snap.pricing.status === 'unavailable') {
          warnings.push({ tone: 'warn', text: t('pricing.unavailable') })
        } else if (snap.pricing.status === 'stale') {
          warnings.push({ tone: 'warn', text: t('pricing.stale', { time: fetched }) })
        } else if (snap.pricing.refreshError) {
          warnings.push({ tone: 'warn', text: t('pricing.refreshFailed', { time: fetched }) })
        }
      }
      if (statusText) warnings.push({ tone: 'warn', text: statusText })

      return h('div', { className: 'luc-page', 'data-luc-dashboard': '' },
        h('style', null, CSS),
        h('div', { className: 'luc-scroll' },
          h('div', { className: 'luc-content' },
            h(DashboardHeader, { t, state, onRefresh, store: badgeStore || store, prefs }),
            h(DashboardToolbar, { t, snap, range, onRange: setRange }),
            warnings.map((warning) => h(WarningBanner, { key: warning.text, tone: warning.tone, text: warning.text })),
            !snap
              ? (state.status === 'failed'
                ? h(ErrorCard, { t, onRetry: onRefresh })
                : h(LoadingCard, { t }))
              : noUsableSnapshot
                ? h(ErrorCard, { t, onRetry: onRefresh })
                : h(React.Fragment, null,
                  isEmpty
                    ? h('div', { className: 'luc-card luc-empty-card' }, h(EmptyBlock, { title: t('emptyTitle'), body: t('emptyBody') }))
                    : h(React.Fragment, null,
                      h(HeroSection, { snap, t }),
                      h(InsightStrip, { snap, t }),
                      h('div', { className: 'luc-grid-main' },
                        h(TrendCard, {
                          snap, t, metric: trendMetric, chartType,
                          onMetric: setTrendMetric, onChartType: setChartType,
                        }),
                        h(CompositionCard, {
                          snap, t, metric: compositionMetric, onMetric: setCompositionMetric,
                        })),
                      h('div', { className: 'luc-grid-two' },
                        h(ModelsCard, { snap, t, filter, onFilter }),
                        h(WorkspacesCard, { snap, t, filter, onFilter })),
                      h(RhythmCard, { snap, t }),
                      h(SessionTable, {
                        snap, t, query, onQuery: setQuery, filter, onFilter, sort, onSort,
                        expandedId, onExpand: setExpandedId, openSession, tableRef,
                      })),
                  h(MethodCard, { snap, t })))))
    }

    const CSS = `
.luc-page {
  --luc-c-input: var(--dsw-alias-brand-primary);
  --luc-c-cacheRead: var(--dsw-alias-state-success-primary);
  --luc-c-cacheWrite: var(--dsw-alias-state-error-primary);
  --luc-c-output: var(--dsw-alias-state-warn-primary);
  --luc-text-tertiary: var(--dsw-alias-label-tertiary, var(--dsw-alias-label-secondary));
  --luc-radius: var(--dsw-radius-xl, 16px);
  --luc-card-pad: 20px;
  display: flex; flex-direction: column; width: 100%; height: 100%; min-width: 0; min-height: 0;
  color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-base);
  font-family: inherit; font-size: 14px; line-height: 1.55; text-align: left;
}
.luc-scroll { flex: 1; min-height: 0; overflow: auto; scrollbar-gutter: stable; }
.luc-content {
  display: flex; flex-direction: column; gap: 16px; box-sizing: border-box;
  width: 100%; max-width: calc(1120px + 2 * clamp(24px, 4vw, 48px)); min-height: 100%;
  margin: 0 auto; padding: 0 clamp(24px, 4vw, 48px) 56px;
}
.luc-page *, .luc-page *::before, .luc-page *::after { box-sizing: border-box; }
.luc-page button, .luc-page input { font-family: inherit; }
.luc-page button { -webkit-tap-highlight-color: transparent; }
.luc-page button:focus-visible, .luc-page input:focus-visible, .luc-page summary:focus-visible,
.luc-bar-col:focus-visible, .luc-heat-cell:focus-visible {
  outline: 2px solid color-mix(in srgb, var(--dsw-alias-brand-primary) 72%, transparent); outline-offset: 2px;
}
.luc-page ::selection { background: color-mix(in srgb, var(--dsw-alias-brand-primary) 25%, transparent); }

.luc-header { display: flex; flex-wrap: wrap; align-items: flex-end; justify-content: space-between; gap: 16px; padding-top: 28px; }
html[data-platform='darwin'] .luc-header { padding-top: calc(28px + var(--dsh-frame-top-clearance, 0px)); }
.luc-heading { min-width: 0; flex: 1 1 380px; }
.luc-eyebrow { display: flex; align-items: center; gap: 8px; color: var(--dsw-alias-brand-primary); font-size: 12px; line-height: 18px; font-weight: 600; letter-spacing: .08em; }
.luc-eyebrow-dot { width: 6px; height: 6px; border-radius: 50%; background: var(--dsw-alias-brand-primary); box-shadow: 0 0 0 4px color-mix(in srgb, var(--dsw-alias-brand-primary) 16%, transparent); }
.luc-title { margin: 6px 0 4px; font-size: 28px; line-height: 1.24; letter-spacing: -.02em; font-weight: 600; }
.luc-subtitle { margin: 0; color: var(--dsw-alias-label-secondary); font-size: 13px; line-height: 20px; }
.luc-header-actions { display: flex; align-items: center; justify-content: flex-end; flex-wrap: wrap; gap: 10px; margin-left: auto; padding-bottom: 2px; }
.luc-synced { display: inline-flex; align-items: center; gap: 7px; color: var(--luc-text-tertiary); font-size: 12px; line-height: 18px; font-variant-numeric: tabular-nums; white-space: nowrap; }
.luc-synced-dot { width: 6px; height: 6px; border-radius: 50%; background: var(--dsw-alias-state-success-primary); box-shadow: 0 0 0 3px color-mix(in srgb, var(--dsw-alias-state-success-primary) 16%, transparent); }
.luc-synced-dot-busy { background: var(--dsw-alias-state-warn-primary); box-shadow: 0 0 0 3px color-mix(in srgb, var(--dsw-alias-state-warn-primary) 16%, transparent); }

.luc-btn { display: inline-flex; align-items: center; justify-content: center; gap: 6px; height: 32px; padding: 0 12px; border: 1px solid var(--dsw-alias-border-l1); border-radius: var(--dsw-radius-md, 8px); background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-primary); font-size: 13px; line-height: 20px; font-weight: 500; white-space: nowrap; cursor: pointer; transition: background .15s ease, border-color .15s ease, opacity .15s ease; }
.luc-btn:hover:not(:disabled) { background: color-mix(in srgb, var(--dsw-alias-label-primary) 5%, var(--dsw-alias-bg-layer-1)); border-color: var(--dsw-alias-border-l2); }
.luc-btn:disabled { opacity: .6; cursor: default; }
.luc-btn-primary { background: var(--dsw-alias-brand-primary); border-color: transparent; color: var(--dsw-alias-bg-base); }
.luc-btn-primary:hover:not(:disabled) { background: color-mix(in srgb, var(--dsw-alias-brand-primary) 86%, var(--dsw-alias-label-primary)); border-color: transparent; }
.luc-spin { animation: luc-spin 1s linear infinite; }
@keyframes luc-spin { to { transform: rotate(360deg); } }
.luc-refresh-label { font-variant-numeric: tabular-nums; }

/* Sidebar badge settings */
.luc-display-settings { position: relative; }
.luc-display-trigger { display: inline-flex; align-items: center; gap: 6px; height: 32px; padding: 0 10px; border: 1px solid var(--dsw-alias-border-l1); border-radius: var(--dsw-radius-md, 8px); background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-primary); font-size: 13px; line-height: 20px; font-weight: 500; white-space: nowrap; cursor: pointer; list-style: none; user-select: none; transition: background .15s ease, border-color .15s ease; }
.luc-display-trigger::-webkit-details-marker { display: none; }
.luc-display-trigger:hover { background: color-mix(in srgb, var(--dsw-alias-label-primary) 5%, var(--dsw-alias-bg-layer-1)); border-color: var(--dsw-alias-border-l2); }
.luc-display-settings[open] .luc-display-trigger { border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 46%, var(--dsw-alias-border-l1)); background: color-mix(in srgb, var(--dsw-alias-brand-primary) 8%, var(--dsw-alias-bg-layer-1)); }
.luc-display-trigger-value { display: inline-flex; align-items: center; height: 20px; padding: 0 6px; border-radius: 999px; background: color-mix(in srgb, var(--dsw-alias-label-primary) 7%, transparent); color: var(--dsw-alias-label-secondary); font-size: 11px; line-height: 16px; font-weight: 500; font-variant-numeric: tabular-nums; white-space: nowrap; }
.luc-display-settings:not([open]) .luc-display-popover { display: none; }
.luc-display-popover { position: absolute; top: calc(100% + 8px); right: 0; z-index: 40; display: flex; flex-direction: column; gap: 12px; width: min(360px, calc(100vw - 36px)); padding: 16px; border: 1px solid var(--dsw-alias-border-l2); border-radius: var(--luc-radius); background: var(--dsw-alias-bg-overlay); color: var(--dsw-alias-label-primary); box-shadow: 0 14px 36px color-mix(in srgb, var(--dsw-alias-label-primary) 16%, transparent); box-sizing: border-box; text-align: left; white-space: normal; font-size: 12px; line-height: 18px; font-weight: 400; }
.luc-display-heading { font-size: 13px; line-height: 20px; font-weight: 600; }
.luc-display-row { display: flex; flex-direction: column; gap: 6px; min-width: 0; }
.luc-display-label { color: var(--luc-text-tertiary); font-size: 11px; line-height: 16px; font-weight: 600; letter-spacing: .02em; }
.luc-display-dates { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 8px; }
.luc-display-date { display: flex; flex-direction: column; gap: 3px; min-width: 0; color: var(--luc-text-tertiary); font-size: 10px; line-height: 15px; }
.luc-display-date-label { color: var(--luc-text-tertiary); }
.luc-display-date-input { width: 100%; height: 30px; padding: 0 7px; border: 1px solid var(--dsw-alias-border-l1); border-radius: var(--dsw-radius-sm, 6px); background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-primary); font-family: inherit; font-size: 11px; line-height: 18px; font-variant-numeric: tabular-nums; }
.luc-display-error { color: var(--dsw-alias-state-error-primary); font-size: 11px; line-height: 16px; }
.luc-display-preview { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 4px 10px; padding: 8px 10px; border: 1px solid var(--dsw-alias-border-l1); border-radius: var(--dsw-radius-md, 8px); background: color-mix(in srgb, var(--dsw-alias-label-primary) 4%, transparent); font-size: 11px; line-height: 17px; }
.luc-display-preview-label { color: var(--luc-text-tertiary); }
.luc-display-preview-value { color: var(--dsw-alias-label-primary); font-size: 12px; line-height: 18px; font-weight: 600; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
.luc-display-note { color: var(--luc-text-tertiary); font-size: 11px; line-height: 17px; }

.luc-toolbar { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px 16px; }
.luc-toolbar-meta { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; color: var(--luc-text-tertiary); font-size: 12px; line-height: 18px; }
.luc-toolbar-range { font-variant-numeric: tabular-nums; }
.luc-toolbar-dot { width: 3px; height: 3px; border-radius: 50%; background: currentColor; opacity: .65; }
.luc-seg { display: inline-flex; align-items: center; gap: 2px; padding: 3px; border: 1px solid var(--dsw-alias-border-l1); border-radius: var(--dsw-radius-md, 8px); background: color-mix(in srgb, var(--dsw-alias-label-primary) 4%, transparent); }
.luc-seg-btn { height: 28px; padding: 0 12px; border: 0; border-radius: var(--dsw-radius-sm, 6px); background: transparent; color: var(--dsw-alias-label-secondary); font-size: 13px; line-height: 20px; font-weight: 500; white-space: nowrap; cursor: pointer; transition: background .15s ease, color .15s ease, box-shadow .15s ease; }
.luc-seg-btn:hover { color: var(--dsw-alias-label-primary); }
.luc-seg-btn[aria-pressed='true'] { background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-primary); font-weight: 600; box-shadow: 0 1px 3px color-mix(in srgb, var(--dsw-alias-label-primary) 13%, transparent); }
.luc-seg-sm { padding: 2px; border-radius: var(--dsw-radius-sm, 6px); }
.luc-seg-sm .luc-seg-btn { height: 24px; padding: 0 9px; font-size: 12px; line-height: 18px; }
.luc-seg-wrap { display: flex; flex-wrap: wrap; max-width: 100%; }

.luc-banner { display: flex; align-items: flex-start; gap: 8px; padding: 9px 12px; border-radius: var(--dsw-radius-md, 8px); border: 1px solid color-mix(in srgb, var(--dsw-alias-state-warn-primary) 32%, var(--dsw-alias-border-l1)); background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 10%, var(--dsw-alias-bg-layer-1)); color: var(--dsw-alias-label-primary); font-size: 12px; line-height: 18px; }
.luc-banner-dot { flex: none; width: 7px; height: 7px; margin-top: 5px; border-radius: 50%; background: var(--dsw-alias-state-warn-primary); }
.luc-banner-error { border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 32%, var(--dsw-alias-border-l1)); background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 8%, var(--dsw-alias-bg-layer-1)); }

.luc-card { min-width: 0; padding: var(--luc-card-pad); border: 1px solid var(--dsw-alias-border-l1); border-radius: var(--luc-radius); background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-primary); }
.luc-card-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; margin-bottom: 16px; }
.luc-card-head-text { min-width: 0; }
.luc-card-title { margin: 0; font-size: 15px; line-height: 22px; font-weight: 600; letter-spacing: -.005em; }
.luc-card-sub { margin: 3px 0 0; color: var(--luc-text-tertiary); font-size: 12px; line-height: 18px; }
.luc-card-head-side { flex: none; display: flex; align-items: center; gap: 8px; }

.luc-hero-grid { display: grid; grid-template-columns: minmax(0, 1.5fr) repeat(3, minmax(0, 1fr)); gap: 14px; }
.luc-kpi { display: flex; flex-direction: column; gap: 5px; min-height: 146px; padding: 18px 18px 16px; }
.luc-kpi-label { display: block; color: var(--luc-text-tertiary); font-size: 12px; line-height: 18px; font-weight: 500; }
.luc-kpi-value { margin-top: 1px; font-size: 30px; line-height: 36px; font-weight: 600; letter-spacing: -.025em; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
.luc-hero-cost {
  position: relative; overflow: hidden; display: flex; flex-direction: column; gap: 5px; min-height: 146px;
  border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 30%, var(--dsw-alias-border-l1));
  background:
    radial-gradient(120% 130% at 100% 0%, color-mix(in srgb, var(--dsw-alias-brand-primary) 22%, transparent) 0%, transparent 58%),
    linear-gradient(145deg, var(--dsw-alias-bg-layer-1), color-mix(in srgb, var(--dsw-alias-brand-primary) 7%, var(--dsw-alias-bg-layer-1)));
}
.luc-hero-cost::after { content: ''; position: absolute; right: -36px; bottom: -58px; width: 168px; height: 168px; border-radius: 50%; border: 24px solid color-mix(in srgb, var(--dsw-alias-brand-primary) 8%, transparent); pointer-events: none; }
.luc-hero-top { display: flex; align-items: center; justify-content: space-between; gap: 10px; position: relative; z-index: 1; }
.luc-badge-est { display: inline-flex; align-items: center; height: 20px; padding: 0 7px; border-radius: 999px; border: 1px solid color-mix(in srgb, var(--dsw-alias-brand-primary) 28%, transparent); background: color-mix(in srgb, var(--dsw-alias-brand-primary) 10%, transparent); color: var(--dsw-alias-brand-primary); font-size: 11px; line-height: 16px; font-weight: 600; white-space: nowrap; }
.luc-hero-value { position: relative; z-index: 1; font-size: 42px; line-height: 1.12; font-weight: 600; letter-spacing: -.035em; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
.luc-hero-note { position: relative; z-index: 1; color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 18px; }
.luc-hero-meta { position: relative; z-index: 1; display: flex; flex-wrap: wrap; align-items: center; gap: 6px 10px; margin-top: auto; padding-top: 6px; color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 18px; font-variant-numeric: tabular-nums; }
.luc-meta-sep { width: 1px; height: 11px; background: var(--dsw-alias-border-l2); }
.luc-kpi-note { color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 18px; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
.luc-kpi-extra { margin-top: auto; padding-top: 4px; color: var(--luc-text-tertiary); font-size: 11px; line-height: 16px; font-variant-numeric: tabular-nums; }
.luc-kpi-extra-good { color: var(--dsw-alias-state-success-primary); }

.luc-insights { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 0; border: 1px solid var(--dsw-alias-border-l1); border-radius: var(--luc-radius); background: color-mix(in srgb, var(--dsw-alias-bg-layer-1) 78%, transparent); overflow: hidden; }
.luc-insight { min-width: 0; padding: 12px 18px; border-left: 1px solid var(--dsw-alias-border-l1); }
.luc-insight:first-child { border-left: 0; }
.luc-insight-label { color: var(--luc-text-tertiary); font-size: 11px; line-height: 16px; }
.luc-insight-value { margin-top: 1px; font-size: 18px; line-height: 25px; font-weight: 600; letter-spacing: -.01em; font-variant-numeric: tabular-nums; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.luc-insight-sub { margin-top: 1px; color: var(--dsw-alias-label-secondary); font-size: 11px; line-height: 16px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

.luc-grid-main { display: grid; grid-template-columns: minmax(0, 1.62fr) minmax(0, 1fr); gap: 14px; align-items: stretch; }
.luc-grid-two { display: grid; grid-template-columns: minmax(0, 0.92fr) minmax(0, 1.08fr); gap: 14px; align-items: stretch; }
.luc-trend-card, .luc-mix-card, .luc-rank-card, .luc-heat-card { display: flex; flex-direction: column; }

/* Trend chart */
.luc-chart-readout { min-height: 28px; margin: -4px 0 6px; padding: 4px 9px; border-radius: var(--dsw-radius-sm, 6px); background: color-mix(in srgb, var(--dsw-alias-label-primary) 4%, transparent); color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 20px; font-variant-numeric: tabular-nums; overflow: hidden; }
.luc-readout-main { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 12px; }
.luc-readout-date { color: var(--dsw-alias-label-primary); font-weight: 600; white-space: nowrap; }
.luc-readout-items { display: flex; flex-wrap: wrap; align-items: baseline; gap: 2px 12px; }
.luc-readout-item { white-space: nowrap; }
.luc-readout-item strong { color: var(--dsw-alias-label-primary); font-weight: 600; }
.luc-chart-scroller { overflow-x: auto; overflow-y: hidden; padding-bottom: 2px; }
.luc-chart-inner { padding-top: 6px; }
.luc-chart-plot { display: flex; height: 184px; margin-top: 4px; }
.luc-chart-yaxis { position: relative; flex: none; width: 46px; margin-right: 8px; color: var(--luc-text-tertiary); font-size: 11px; line-height: 14px; font-variant-numeric: tabular-nums; }
.luc-chart-ytick { position: absolute; right: 0; transform: translateY(50%); white-space: nowrap; }
.luc-chart-area { position: relative; flex: 1; min-width: 0; border-bottom: 1px solid var(--dsw-alias-border-l2); }
.luc-chart-gridlines { position: absolute; inset: 0; pointer-events: none; }
.luc-gridline { position: absolute; left: 0; right: 0; height: 1px; background: color-mix(in srgb, var(--dsw-alias-label-primary) 6%, transparent); transform: translateY(50%); }
.luc-bars { position: absolute; inset: 0; display: grid; align-items: stretch; gap: 2px; z-index: 1; }
.luc-bar-col { position: relative; display: flex; align-items: stretch; justify-content: center; min-width: 0; border-radius: 4px 4px 0 0; cursor: pointer; }
.luc-bar-col-active { background: color-mix(in srgb, var(--dsw-alias-brand-primary) 6%, transparent); }
.luc-bar-track { display: flex; align-items: flex-end; justify-content: center; width: 100%; height: 100%; padding: 0 1px; }
.luc-bar { display: block; width: 100%; max-width: 28px; min-height: 0; border-radius: 4px 4px 0 0; background: linear-gradient(to top, color-mix(in srgb, var(--dsw-alias-brand-primary) 72%, var(--dsw-alias-bg-layer-1)), var(--dsw-alias-brand-primary)); transition: opacity .15s ease, filter .15s ease; opacity: .82; }
.luc-bar-token { background: linear-gradient(to top, color-mix(in srgb, var(--dsw-alias-state-success-primary) 66%, var(--dsw-alias-bg-layer-1)), var(--dsw-alias-state-success-primary)); }
.luc-bar-col:hover .luc-bar, .luc-bar-col-active .luc-bar { opacity: 1; filter: saturate(1.08); }
.luc-bar-zero { height: 0 !important; }
.luc-trend-controls { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 6px; }
.luc-trend-card .luc-card-head { flex-wrap: wrap; }
.luc-line-layer { position: absolute; inset: 0; z-index: 0; pointer-events: none; }
.luc-line-svg { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; }
.luc-line-stroke { fill: none; stroke: var(--dsw-alias-brand-primary); stroke-width: 2px; stroke-linejoin: round; stroke-linecap: round; }
.luc-line-token { stroke: var(--dsw-alias-state-success-primary); }
.luc-line-area { fill: color-mix(in srgb, var(--dsw-alias-brand-primary) 10%, transparent); }
.luc-line-area-token { fill: color-mix(in srgb, var(--dsw-alias-state-success-primary) 10%, transparent); }
.luc-line-dots { position: absolute; inset: 0; z-index: 1; }
.luc-line-dot { position: absolute; width: 4px; height: 4px; border-radius: 50%; background: var(--dsw-alias-brand-primary); opacity: .55; transform: translate(-50%, 50%); box-shadow: 0 0 0 1px var(--dsw-alias-bg-layer-1); }
.luc-line-dot-token { background: var(--dsw-alias-state-success-primary); }
.luc-line-dot-active { width: 7px; height: 7px; opacity: 1; }
.luc-bars-line { z-index: 2; }
.luc-bar-label { position: absolute; top: calc(100% + 6px); left: 50%; transform: translateX(-50%); color: var(--luc-text-tertiary); font-size: 10px; line-height: 14px; font-variant-numeric: tabular-nums; white-space: nowrap; pointer-events: none; }
.luc-bar-label-first { left: 0; transform: none; }
.luc-bar-label-last { left: auto; right: 0; transform: none; }
.luc-chart-inner { padding-bottom: 26px; }
.luc-chart-footer { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 10px; margin-top: 4px; padding-top: 11px; border-top: 1px solid var(--dsw-alias-border-l1); color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 18px; font-variant-numeric: tabular-nums; }
.luc-chart-footer-sep { width: 3px; height: 3px; border-radius: 50%; background: currentColor; opacity: .55; }

/* Composition */
.luc-mix-body { display: flex; align-items: center; gap: 16px; flex: 1; min-width: 0; }
.luc-donut { position: relative; flex: none; width: 136px; height: 136px; }
.luc-donut-svg { display: block; width: 100%; height: 100%; overflow: visible; }
.luc-donut-track { stroke: color-mix(in srgb, var(--dsw-alias-label-primary) 8%, transparent); }
.luc-donut-seg { transition: stroke-dasharray .3s ease; }
.luc-stroke-input { stroke: var(--luc-c-input); }
.luc-stroke-cacheRead { stroke: var(--luc-c-cacheRead); }
.luc-stroke-cacheWrite { stroke: var(--luc-c-cacheWrite); }
.luc-stroke-output { stroke: var(--luc-c-output); }
.luc-donut-center { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 1px; padding: 24px; text-align: center; pointer-events: none; }
.luc-donut-value { font-size: 21px; line-height: 25px; font-weight: 600; letter-spacing: -.02em; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
.luc-donut-label { color: var(--luc-text-tertiary); font-size: 10px; line-height: 14px; white-space: nowrap; }
.luc-legend { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 9px; }
.luc-legend-row { min-width: 0; }
.luc-legend-top { display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: 12px; line-height: 17px; }
.luc-legend-label { display: inline-flex; align-items: center; gap: 6px; min-width: 0; color: var(--dsw-alias-label-primary); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.luc-legend-pct { color: var(--dsw-alias-label-secondary); font-size: 11px; font-weight: 600; font-variant-numeric: tabular-nums; white-space: nowrap; }
.luc-legend-values { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-top: 1px; color: var(--luc-text-tertiary); font-size: 11px; line-height: 16px; font-variant-numeric: tabular-nums; }
.luc-dot { display: inline-block; flex: none; width: 7px; height: 7px; border-radius: 50%; }
.luc-dot-input { background: var(--luc-c-input); }
.luc-dot-cacheRead { background: var(--luc-c-cacheRead); }
.luc-dot-cacheWrite { background: var(--luc-c-cacheWrite); }
.luc-dot-output { background: var(--luc-c-output); }
.luc-callout { display: flex; align-items: flex-start; gap: 9px; margin-top: 16px; padding: 10px 12px; border: 1px solid color-mix(in srgb, var(--dsw-alias-state-success-primary) 24%, var(--dsw-alias-border-l1)); border-radius: var(--dsw-radius-md, 8px); background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 7%, transparent); }
.luc-callout-mark { flex: none; display: inline-flex; align-items: center; justify-content: center; width: 20px; height: 20px; border-radius: 50%; background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 18%, transparent); color: var(--dsw-alias-state-success-primary); font-size: 13px; line-height: 20px; font-weight: 700; }
.luc-callout-text { min-width: 0; color: var(--dsw-alias-label-secondary); font-size: 11px; line-height: 17px; }
.luc-callout-strong { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; color: var(--dsw-alias-label-primary); font-size: 12px; font-weight: 600; }
.luc-callout-chip { display: inline-flex; align-items: center; height: 18px; padding: 0 6px; border-radius: 999px; background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 14%, transparent); color: var(--dsw-alias-state-success-primary); font-size: 10px; line-height: 16px; font-weight: 600; white-space: nowrap; }
.luc-callout-fine { margin-top: 3px; color: var(--luc-text-tertiary); }

/* Rank cards */
.luc-rank-list { display: flex; flex-direction: column; gap: 3px; }
.luc-rank-row { display: block; width: calc(100% + 12px); margin: 0 -6px; padding: 9px 6px 10px; border: 1px solid transparent; border-radius: var(--dsw-radius-md, 8px); background: transparent; color: inherit; text-align: left; cursor: pointer; transition: background .15s ease, border-color .15s ease; }
.luc-rank-row:hover { background: color-mix(in srgb, var(--dsw-alias-label-primary) 4%, transparent); }
.luc-rank-row[aria-pressed='true'] { background: color-mix(in srgb, var(--dsw-alias-brand-primary) 9%, transparent); border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 33%, transparent); }
.luc-rank-top { display: flex; align-items: baseline; justify-content: space-between; gap: 10px; min-width: 0; }
.luc-rank-name { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--dsw-alias-label-primary); font-size: 13px; line-height: 20px; font-weight: 600; }
.luc-rank-cost { flex: none; color: var(--dsw-alias-label-primary); font-size: 13px; line-height: 20px; font-weight: 600; font-variant-numeric: tabular-nums; white-space: nowrap; }
.luc-rank-meta { display: flex; flex-wrap: wrap; align-items: center; gap: 3px 8px; margin-top: 3px; color: var(--luc-text-tertiary); font-size: 11px; line-height: 16px; font-variant-numeric: tabular-nums; }
.luc-rank-path { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.luc-rank-share { margin-left: auto; color: var(--dsw-alias-label-secondary); font-weight: 500; white-space: nowrap; }
.luc-provider-chip, .luc-family-chip { display: inline-flex; align-items: center; height: 17px; padding: 0 5px; border-radius: 4px; font-size: 10px; line-height: 15px; font-weight: 500; white-space: nowrap; }
.luc-provider-chip { background: color-mix(in srgb, var(--dsw-alias-label-primary) 7%, transparent); color: var(--dsw-alias-label-secondary); }
.luc-family-chip { background: color-mix(in srgb, var(--dsw-alias-brand-primary) 10%, transparent); color: var(--dsw-alias-brand-primary); }
.luc-rank-bar { display: block; height: 3px; margin-top: 7px; border-radius: 999px; background: color-mix(in srgb, var(--dsw-alias-label-primary) 6%, transparent); overflow: hidden; }
.luc-rank-fill { display: block; height: 100%; min-width: 2px; border-radius: inherit; background: linear-gradient(90deg, color-mix(in srgb, var(--dsw-alias-brand-primary) 55%, transparent), var(--dsw-alias-brand-primary)); }
.luc-hint { margin: 10px 0 0; color: var(--luc-text-tertiary); font-size: 11px; line-height: 16px; }
.luc-origin-block { margin-top: 14px; padding-top: 13px; border-top: 1px solid var(--dsw-alias-border-l1); }
.luc-origin-heading { margin: 0 0 8px; color: var(--dsw-alias-label-primary); font-size: 13px; line-height: 20px; font-weight: 600; }
.luc-stack { display: flex; gap: 2px; width: 100%; height: 8px; border-radius: 999px; overflow: hidden; background: color-mix(in srgb, var(--dsw-alias-label-primary) 6%, transparent); }
.luc-stack-seg { display: block; height: 100%; min-width: 0; transition: width .3s ease; }
.luc-origin-user { background: var(--dsw-alias-brand-primary); }
.luc-origin-subagent { background: var(--dsw-alias-state-warn-primary); }
.luc-origin-side { background: var(--dsw-alias-state-success-primary); }
.luc-origin-rewind { background: var(--dsw-alias-state-error-primary); }
.luc-origin-other { background: var(--dsw-alias-label-secondary); }
.luc-origin-legend { display: flex; flex-wrap: wrap; gap: 5px 14px; margin-top: 8px; }
.luc-origin-item { display: inline-flex; flex-wrap: wrap; align-items: center; gap: 2px 5px; min-width: 0; color: var(--luc-text-tertiary); font-size: 11px; line-height: 16px; font-variant-numeric: tabular-nums; }
.luc-origin-name { color: var(--dsw-alias-label-secondary); }
.luc-origin-cost { color: var(--dsw-alias-label-primary); font-weight: 600; }
.luc-origin-share { color: var(--dsw-alias-label-secondary); }
.luc-origin-count { white-space: nowrap; }

/* Heatmap */
.luc-heat-readout { max-width: 360px; color: var(--dsw-alias-label-secondary); font-size: 11px; line-height: 16px; text-align: right; font-variant-numeric: tabular-nums; }
.luc-heat-scroll { overflow-x: auto; padding-bottom: 3px; }
.luc-heat-grid { display: grid; grid-template-columns: 42px repeat(24, minmax(14px, 1fr)); gap: 4px; align-items: center; min-width: 650px; }
.luc-heat-corner { display: block; }
.luc-heat-hour { color: var(--luc-text-tertiary); font-size: 10px; line-height: 14px; text-align: center; font-variant-numeric: tabular-nums; white-space: nowrap; }
.luc-heat-day { color: var(--dsw-alias-label-secondary); font-size: 11px; line-height: 20px; white-space: nowrap; }
.luc-heat-cell { display: block; height: 22px; border-radius: 4px; background: color-mix(in srgb, var(--dsw-alias-label-primary) 4.5%, transparent); cursor: default; transition: transform .12s ease, box-shadow .12s ease; }
.luc-heat-cell-filled { box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--dsw-alias-brand-primary) 16%, transparent); }
.luc-heat-cell:hover, .luc-heat-cell:focus-visible { box-shadow: inset 0 0 0 2px var(--dsw-alias-label-primary); transform: scale(1.08); position: relative; z-index: 1; }
.luc-heat-foot { display: flex; align-items: center; flex-wrap: wrap; gap: 6px 8px; margin-top: 12px; color: var(--luc-text-tertiary); font-size: 11px; line-height: 16px; }
.luc-heat-gradient { width: 78px; height: 7px; border-radius: 999px; background: linear-gradient(90deg, color-mix(in srgb, var(--dsw-alias-brand-primary) 13%, transparent), var(--dsw-alias-brand-primary)); }
.luc-heat-foot-note { margin-left: auto; }

/* Sessions */
.luc-table-card { scroll-margin-top: 20px; }
.luc-table-tools { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 10px; margin-bottom: 12px; }
.luc-search { position: relative; display: flex; align-items: center; flex: 1 1 260px; max-width: 380px; min-width: 0; }
.luc-search-icon { position: absolute; left: 10px; top: 50%; transform: translateY(-50%); display: flex; color: var(--luc-text-tertiary); pointer-events: none; }
.luc-search-input { width: 100%; height: 32px; padding: 0 30px 0 30px; border: 1px solid var(--dsw-alias-border-l1); border-radius: var(--dsw-radius-md, 8px); background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-primary); font-size: 12px; line-height: 18px; outline: none; transition: border-color .15s ease, box-shadow .15s ease; appearance: none; }
.luc-search-input::placeholder { color: var(--luc-text-tertiary); }
.luc-search-input:focus { border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 56%, var(--dsw-alias-border-l2)); box-shadow: 0 0 0 3px color-mix(in srgb, var(--dsw-alias-brand-primary) 12%, transparent); }
.luc-search-input::-webkit-search-cancel-button { display: none; }
.luc-search-clear { position: absolute; right: 6px; top: 50%; transform: translateY(-50%); width: 22px; height: 22px; padding: 0; border: 0; border-radius: 5px; background: transparent; color: var(--luc-text-tertiary); font-size: 16px; line-height: 20px; cursor: pointer; }
.luc-search-clear:hover { background: color-mix(in srgb, var(--dsw-alias-label-primary) 7%, transparent); color: var(--dsw-alias-label-primary); }
.luc-filter-chip { display: inline-flex; align-items: center; gap: 5px; min-width: 0; max-width: 100%; height: 28px; padding: 0 2px 0 8px; border: 1px solid color-mix(in srgb, var(--dsw-alias-brand-primary) 28%, var(--dsw-alias-border-l1)); border-radius: var(--dsw-radius-sm, 6px); background: color-mix(in srgb, var(--dsw-alias-brand-primary) 8%, transparent); font-size: 11px; line-height: 16px; }
.luc-filter-kind { color: var(--luc-text-tertiary); white-space: nowrap; }
.luc-filter-name { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--dsw-alias-label-primary); font-weight: 600; }
.luc-filter-x { flex: none; width: 22px; height: 22px; padding: 0; border: 0; border-radius: 4px; background: transparent; color: var(--dsw-alias-label-secondary); font-size: 15px; line-height: 20px; cursor: pointer; }
.luc-filter-x:hover { background: color-mix(in srgb, var(--dsw-alias-label-primary) 8%, transparent); color: var(--dsw-alias-label-primary); }
.luc-table-result { margin-left: auto; color: var(--luc-text-tertiary); font-size: 11px; line-height: 16px; font-variant-numeric: tabular-nums; white-space: nowrap; }
.luc-table-scroll { overflow-x: auto; margin: 0 -4px; padding: 0 4px 2px; }
.luc-table { width: 100%; min-width: 850px; border-collapse: collapse; table-layout: fixed; font-size: 12px; line-height: 18px; }
.luc-th { padding: 0 8px 8px; border-bottom: 1px solid var(--dsw-alias-border-l2); color: var(--luc-text-tertiary); text-align: left; font-size: 11px; line-height: 16px; font-weight: 500; white-space: nowrap; }
.luc-th-title { width: 33%; }
.luc-th-model { width: 17%; }
.luc-th-cost { width: 12%; text-align: right; }
.luc-th-totalTokens { width: 12%; text-align: right; }
.luc-th-requests { width: 10%; text-align: right; }
.luc-th-lastAt { width: 14%; text-align: right; }
.luc-th-cost .luc-sort-btn, .luc-th-totalTokens .luc-sort-btn, .luc-th-requests .luc-sort-btn, .luc-th-lastAt .luc-sort-btn { flex-direction: row-reverse; margin-left: auto; }
.luc-sort-btn { display: inline-flex; align-items: center; gap: 4px; padding: 2px 0; border: 0; border-radius: 4px; background: transparent; color: inherit; font-size: inherit; line-height: inherit; font-weight: inherit; cursor: pointer; white-space: nowrap; }
.luc-sort-btn:hover, .luc-sort-active { color: var(--dsw-alias-label-primary); }
.luc-sort-arrow { font-size: 10px; line-height: 12px; opacity: .55; }
.luc-sort-active .luc-sort-arrow { opacity: 1; color: var(--dsw-alias-brand-primary); }
.luc-table-row { border-bottom: 1px solid var(--dsw-alias-border-l1); transition: background .12s ease; }
.luc-table-row:hover { background: color-mix(in srgb, var(--dsw-alias-label-primary) 3%, transparent); }
.luc-table-row-open { background: color-mix(in srgb, var(--dsw-alias-brand-primary) 4.5%, transparent); }
.luc-td { padding: 10px 8px; vertical-align: middle; color: var(--dsw-alias-label-primary); }
.luc-td-title { padding-left: 2px; }
.luc-td-cost, .luc-td-tokens, .luc-td-calls, .luc-td-last { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
.luc-session-toggle { display: flex; align-items: flex-start; gap: 5px; width: 100%; min-width: 0; padding: 0; border: 0; border-radius: 5px; background: transparent; color: inherit; text-align: left; cursor: pointer; }
.luc-session-toggle-mark { display: inline-flex; align-items: center; justify-content: center; flex: none; width: 16px; height: 20px; color: var(--luc-text-tertiary); transition: color .15s ease; }
.luc-session-toggle:hover .luc-session-toggle-mark { color: var(--dsw-alias-brand-primary); }
.luc-session-toggle:hover .luc-session-title-text { color: var(--dsw-alias-brand-primary); }
.luc-chevron { transition: transform .15s ease; }
.luc-chevron-open { transform: rotate(90deg); }
.luc-session-main { display: flex; flex-direction: column; gap: 2px; min-width: 0; flex: 1; }
.luc-session-title-text { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--dsw-alias-label-primary); font-size: 13px; line-height: 20px; font-weight: 500; }
.luc-session-sub { display: flex; align-items: center; gap: 5px; min-width: 0; color: var(--luc-text-tertiary); font-size: 11px; line-height: 16px; }
.luc-session-ws { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.luc-dot-sep { flex: none; opacity: .65; }
.luc-session-id { flex: none; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 10px; opacity: .85; }
.luc-badge-origin { display: inline-flex; align-items: center; height: 16px; padding: 0 5px; border-radius: 4px; background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 14%, transparent); color: var(--dsw-alias-state-warn-primary); font-size: 10px; line-height: 14px; font-weight: 600; white-space: nowrap; }
.luc-origin-badge-side { background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 14%, transparent); color: var(--dsw-alias-state-success-primary); }
.luc-origin-badge-rewind { background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 12%, transparent); color: var(--dsw-alias-state-error-primary); }
.luc-model-text { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 12px; line-height: 18px; }
.luc-cell-sub { display: block; margin-top: 1px; color: var(--luc-text-tertiary); font-size: 10px; line-height: 15px; }
.luc-cost-cell, .luc-token-cell, .luc-call-cell, .luc-last-cell { display: block; font-size: 12px; line-height: 18px; font-weight: 500; }
.luc-td-cost .luc-cost-cell { font-weight: 600; }
.luc-td-model, .luc-td-last { overflow: hidden; }
.luc-td-last .luc-last-cell { overflow: hidden; text-overflow: ellipsis; }
.luc-table-empty { padding: 32px 12px 26px; text-align: center; color: var(--luc-text-tertiary); }
.luc-table-empty-title { color: var(--dsw-alias-label-primary); font-size: 14px; font-weight: 600; }
.luc-table-empty-text { margin: 4px 0 12px; font-size: 12px; }
.luc-detail-row { border-bottom: 1px solid var(--dsw-alias-border-l2); background: color-mix(in srgb, var(--dsw-alias-bg-layer-2) 72%, transparent); }
.luc-detail-row > td { padding: 0; }
.luc-detail { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.08fr); gap: 24px; padding: 18px 18px 20px 28px; border-left: 2px solid var(--dsw-alias-brand-primary); }
.luc-detail-col { min-width: 0; }
.luc-detail-h { display: inline; margin: 0 8px 0 0; color: var(--dsw-alias-label-primary); font-size: 12px; line-height: 18px; font-weight: 600; }
.luc-detail-chip { display: inline-flex; align-items: center; height: 19px; padding: 0 6px; margin-bottom: 8px; border-radius: 999px; background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 12%, transparent); color: var(--dsw-alias-state-success-primary); font-size: 10px; line-height: 16px; font-weight: 500; white-space: nowrap; }
.luc-detail-rows { margin-top: 9px; }
.luc-detail-line { display: grid; grid-template-columns: minmax(0, 1fr) auto 72px; align-items: baseline; gap: 10px; padding: 4px 0; color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 18px; font-variant-numeric: tabular-nums; }
.luc-detail-label { display: inline-flex; align-items: center; gap: 6px; min-width: 0; white-space: nowrap; }
.luc-detail-amount { color: var(--dsw-alias-label-primary); font-weight: 500; white-space: nowrap; }
.luc-detail-unit { color: var(--luc-text-tertiary); font-size: 10px; font-weight: 400; }
.luc-detail-cost { color: var(--luc-text-tertiary); text-align: right; white-space: nowrap; }
.luc-detail-total { margin-top: 4px; padding-top: 7px; border-top: 1px solid var(--dsw-alias-border-l2); color: var(--dsw-alias-label-primary); font-weight: 600; }
.luc-detail-total .luc-detail-label { color: var(--dsw-alias-label-primary); }
.luc-detail-note { margin-top: 6px; color: var(--luc-text-tertiary); font-size: 11px; line-height: 16px; }
.luc-facts { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px 18px; margin: 10px 0 0; }
.luc-fact { min-width: 0; }
.luc-fact dt { color: var(--luc-text-tertiary); font-size: 10px; line-height: 15px; }
.luc-fact dd { margin: 1px 0 0; color: var(--dsw-alias-label-primary); font-size: 12px; line-height: 18px; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
.luc-break { overflow-wrap: anywhere; word-break: break-word; }
.luc-detail-actions { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px 12px; margin-top: 13px; }
.luc-detail-actions .luc-detail-note { margin-top: 0; }
.luc-open-session { height: 28px; padding: 0 10px; font-size: 12px; }

/* Empty / loading / error */
.luc-empty-block { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px; padding: 24px 12px; text-align: center; }
.luc-empty-mark { display: flex; align-items: center; justify-content: center; width: 34px; height: 34px; margin-bottom: 2px; border-radius: 50%; background: color-mix(in srgb, var(--dsw-alias-label-primary) 6%, transparent); color: var(--luc-text-tertiary); }
.luc-empty-title { color: var(--dsw-alias-label-primary); font-size: 13px; line-height: 20px; font-weight: 600; }
.luc-empty-text { color: var(--luc-text-tertiary); font-size: 12px; line-height: 18px; }
.luc-empty-card { padding: 24px; }
.luc-state-card { display: flex; align-items: center; gap: 14px; min-height: 104px; padding: 24px 22px; }
.luc-state-spinner { flex: none; width: 22px; height: 22px; border-radius: 50%; border: 2px solid color-mix(in srgb, var(--dsw-alias-label-primary) 12%, transparent); border-top-color: var(--dsw-alias-brand-primary); animation: luc-spin .9s linear infinite; }
.luc-state-title { color: var(--dsw-alias-label-primary); font-size: 14px; line-height: 21px; font-weight: 600; }
.luc-state-text { margin-top: 3px; color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 18px; }
.luc-state-error { border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 28%, var(--dsw-alias-border-l1)); }
.luc-error-mark { flex: none; display: flex; align-items: center; justify-content: center; width: 24px; height: 24px; border-radius: 50%; background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 15%, transparent); color: var(--dsw-alias-state-error-primary); font-size: 14px; line-height: 20px; font-weight: 700; }
.luc-state-copy { flex: 1; min-width: 0; }

/* Method */
.luc-method { padding: 0; overflow: hidden; }
.luc-method-summary { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 14px var(--luc-card-pad); cursor: pointer; list-style: none; color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 18px; user-select: none; }
.luc-method-summary::-webkit-details-marker { display: none; }
.luc-method-summary:hover { background: color-mix(in srgb, var(--dsw-alias-label-primary) 3%, transparent); }
.luc-method-summary-text { display: inline-flex; align-items: center; gap: 8px; min-width: 0; }
.luc-method-chev { display: inline-block; color: var(--luc-text-tertiary); font-size: 17px; line-height: 16px; transition: transform .15s ease; }
.luc-method[open] .luc-method-chev { transform: rotate(90deg); }
.luc-method-verified { flex: none; color: var(--luc-text-tertiary); font-size: 11px; font-variant-numeric: tabular-nums; }
.luc-method-body { padding: 0 var(--luc-card-pad) var(--luc-card-pad); border-top: 1px solid var(--dsw-alias-border-l1); }
.luc-method-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 18px 30px; padding: 16px 0; }
.luc-method-h { margin: 0 0 4px; color: var(--dsw-alias-label-primary); font-size: 12px; line-height: 18px; font-weight: 600; }
.luc-method-p { margin: 0; color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 19px; }
.luc-price-wrap { padding-top: 14px; border-top: 1px solid var(--dsw-alias-border-l1); }
.luc-price-table { width: 100%; max-width: 640px; margin-top: 8px; border-collapse: collapse; font-size: 12px; line-height: 18px; font-variant-numeric: tabular-nums; }
.luc-price-table th, .luc-price-table td { padding: 6px 12px 6px 0; border-bottom: 1px solid var(--dsw-alias-border-l1); text-align: left; white-space: nowrap; }
.luc-price-table th { color: var(--luc-text-tertiary); font-size: 11px; font-weight: 500; }
.luc-method-catalog { margin-top: 12px; padding-top: 10px; border-top: 1px solid var(--dsw-alias-border-l1); }
.luc-method-fx { margin-top: 12px; padding-top: 10px; border-top: 1px solid var(--dsw-alias-border-l1); }
.luc-price-table tbody th { color: var(--dsw-alias-label-primary); font-weight: 600; }
.luc-price-table tbody th { white-space: normal; }
.luc-price-version { color: var(--luc-text-tertiary); font-size: 10px; line-height: 14px; font-weight: 400; }
.luc-price-table td { color: var(--dsw-alias-label-secondary); }
.luc-pricing-status { margin: 6px 0 0; color: var(--dsw-alias-state-warn-primary); }
.luc-method-foot { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 6px 20px; margin-top: 14px; color: var(--luc-text-tertiary); font-size: 11px; line-height: 17px; }

/* Responsive */
@media (max-width: 1040px) {
  .luc-hero-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .luc-hero-cost { grid-column: span 2; }
  .luc-insights { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .luc-insight:nth-child(3) { border-left: 0; }
  .luc-insight:nth-child(n+3) { border-top: 1px solid var(--dsw-alias-border-l1); }
  .luc-grid-main, .luc-grid-two { grid-template-columns: minmax(0, 1fr); }
  .luc-mix-body { justify-content: center; }
  .luc-donut { width: 152px; height: 152px; }
  .luc-legend { max-width: 320px; }
}
@media (max-width: 720px) {
  .luc-content { padding-inline: 20px; padding-bottom: 40px; gap: 14px; }
  .luc-page { --luc-card-pad: 16px; }
  .luc-title { font-size: 24px; }
  .luc-header { padding-top: 22px; }
  .luc-hero-grid { grid-template-columns: minmax(0, 1fr); }
  .luc-hero-cost { grid-column: auto; }
  .luc-hero-value { font-size: 38px; }
  .luc-kpi { min-height: 124px; }
  .luc-insights { grid-template-columns: minmax(0, 1fr); }
  .luc-insight { border-left: 0; }
  .luc-insight + .luc-insight { border-top: 1px solid var(--dsw-alias-border-l1); }
  .luc-card-head { flex-wrap: wrap; }
  .luc-mix-body { flex-direction: column; align-items: stretch; gap: 14px; }
  .luc-donut { align-self: center; }
  .luc-legend { max-width: none; width: 100%; }
  .luc-chart-readout { white-space: normal; }
  .luc-detail { grid-template-columns: minmax(0, 1fr); gap: 18px; padding: 16px 14px 18px 18px; }
  /* Pin expanded details to the scrollport on narrow screens. */
  .luc-detail { position: sticky; left: 0; width: calc(100vw - 88px); max-width: 100%; }
  .luc-method-grid { grid-template-columns: minmax(0, 1fr); gap: 14px; }
  .luc-table-result { width: 100%; margin-left: 0; }
  .luc-heat-readout { text-align: left; max-width: none; }
  .luc-heat-foot-note { display: none; }
  .luc-refresh-label { display: none; }
  .luc-display-trigger-label { display: none; }
}
@media (max-width: 520px) {
  .luc-display-popover { position: fixed; top: 80px; left: 12px; right: 12px; width: auto; max-width: none; }
}
@media (prefers-reduced-motion: reduce) {
  .luc-page *, .luc-page *::before, .luc-page *::after { animation-duration: .001ms !important; animation-iteration-count: 1 !important; transition-duration: .001ms !important; scroll-behavior: auto !important; }
}
`

    function apply(ctx) {
      const t = ctx.locale.bind(NS)
      const store = createUsageStore()
      const badgeStore = createUsageStore({ view: 'badge' })
      const prefs = createDisplayPrefsStore()
      const openSession = (id) => {
        try {
          const uiWorkspace = typeof ctx.get === 'function' ? (ctx.get('uiWorkspace') || ctx.uiWorkspace) : ctx.uiWorkspace
          if (uiWorkspace && typeof uiWorkspace.openSession === 'function') uiWorkspace.openSession(id)
        } catch {}
      }

      ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'local-usage-cost: dictionaries')
      ctx.effect(() => () => {
        badgeStore.dispose()
        store.dispose()
      }, 'local-usage-cost: snapshot store')

      ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
        name: 'sidebar.panellist',
        id: PANEL_ID,
        order: 20,
        label: () => t('panel'),
        locale: NS,
      }, PanelIcon))

      ctx.slots.inject('sidebar.panellist.trailing', () => ctx.slots.register({
        name: 'sidebar.panellist.trailing',
        id: PANEL_ID,
        order: 20,
        locale: NS,
        inject: () => ({ store: badgeStore, prefs }),
      }, SidebarTrailing))

      ctx.slots.inject('main', () => ctx.slots.register({
        name: 'main',
        key: PANEL_ID,
        locale: NS,
        inject: () => ({ store, badgeStore, prefs, openSession }),
      }, UsageDashboard))
    }

    return { inject: ['slots', 'locale'], apply }
  },
})
