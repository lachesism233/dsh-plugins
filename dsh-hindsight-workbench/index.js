/** Hindsight Workbench — Host half: a read-only, same-origin proxy for the Hindsight HTTP API. */
import {
  HindsightError,
  createHindsightClient,
  resolveHindsightContext,
} from './hindsight.js'

export const inject = ['webServer']

export const ROUTE_PREFIX = '/dsh-hindsight-workbench'

export const ROUTE_PATHS = [
  '/context',
  '/overview',
  '/timeseries',
  '/memories',
  '/memories/recall',
  '/memories/reflect',
  '/pages/tree',
  '/pages/page',
  '/documents',
]

const POST_ROUTES = new Set(['/memories/recall', '/memories/reflect'])
const BODY_LIMIT = 64 * 1024
const PERIODS = new Set(['1h', '12h', '1d', '7d', '30d', '90d'])

const DEFAULT_TIMEOUTS = {
  overview: 30000,
  timeseries: 20000,
  memories: 20000,
  pages: 20000,
  recall: 120000,
  reflect: 300000,
  documents: 20000,
}

class RequestError extends Error {
  constructor(status, code, message) {
    super(message)
    this.status = status
    this.code = code
  }
}

function positiveNumber(value, fallback) {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.trunc(value) : fallback
}

function truncate(value, max) {
  if (typeof value !== 'string') return ''
  return value.length > max ? value.slice(0, max) : value
}

function numberOr(value, fallback = 0) {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback
}

function nonNegative(value, fallback = 0) {
  return Math.max(0, numberOr(value, fallback))
}

function optionalString(value, max = 1000) {
  return typeof value === 'string' ? value.slice(0, max) : null
}

function stringList(value) {
  return Array.isArray(value) ? value.filter((item) => typeof item === 'string') : []
}

function numberMap(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {}
  const out = {}
  for (const [key, item] of Object.entries(value)) {
    if (typeof item === 'number' && Number.isFinite(item)) out[key] = item
  }
  return out
}

function redact(text, token) {
  let message = typeof text === 'string' ? text : String(text ?? '')
  if (typeof token === 'string' && token.length >= 4) {
    message = message.split(token).join('[redacted]')
  }
  message = message.replace(/Bearer\s+[^\s"']+/gi, 'Bearer [redacted]')
  return message.slice(0, 400)
}

function intParam(raw, fallback, min, max) {
  if (raw === null || raw === undefined || raw === '') return fallback
  const parsed = Number(raw)
  if (!Number.isFinite(parsed)) return fallback
  return Math.min(max, Math.max(min, Math.trunc(parsed)))
}

function readJsonBody(req, limit = BODY_LIMIT) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let size = 0
    let tooLarge = false
    const declared = Number(req.headers && req.headers['content-length'])
    if (Number.isFinite(declared) && declared > limit) {
      try { req.resume() } catch {}
      reject(new RequestError(413, 'payload-too-large', 'Request body is too large.'))
      return
    }
    const oversize = () => {
      if (tooLarge) return
      tooLarge = true
      try { req.resume() } catch {}
      reject(new RequestError(413, 'payload-too-large', 'Request body is too large.'))
    }
    req.on('data', (chunk) => {
      size += chunk.length
      if (size > limit) {
        oversize()
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => {
      if (tooLarge) return
      if (chunks.length === 0) {
        resolve({})
        return
      }
      try {
        const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'))
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          reject(new RequestError(400, 'bad-request', 'Request body must be a JSON object.'))
          return
        }
        resolve(parsed)
      } catch {
        reject(new RequestError(400, 'invalid-json', 'Request body is not valid JSON.'))
      }
    })
    req.on('error', () => {
      reject(new RequestError(400, 'bad-request', 'The request could not be read.'))
    })
    req.on('aborted', () => {
      reject(new RequestError(400, 'bad-request', 'The request was aborted.'))
    })
  })
}

function writeJson(res, status, payload) {
  if (res.writableEnded || res.destroyed) return
  const body = JSON.stringify(payload)
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'Content-Length': String(Buffer.byteLength(body)),
  })
  res.end(body)
}

function sendOk(res, data) {
  writeJson(res, 200, { ok: true, ...data })
}

function sendError(res, status, code, message) {
  writeJson(res, status, { ok: false, error: { code, message } })
}

function publicApiUrl(value) {
  if (typeof value !== 'string' || !value) return ''
  try {
    const url = new URL(value)
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return ''
    url.username = ''
    url.password = ''
    url.search = ''
    url.hash = ''
    return url.toString().replace(/\/+$/, '')
  } catch {
    return ''
  }
}

function sanitizeContext(context) {
  return {
    configPath: context.configPath,
    configExists: Boolean(context.configExists),
    workspace: context.workspace ?? null,
    serverMode: context.serverMode,
    apiUrl: publicApiUrl(context.apiUrl),
    tokenConfigured: Boolean(context.apiToken),
    bankId: context.bankId ?? null,
    bankSource: context.bankSource,
    disabled: Boolean(context.disabled),
    disabledReason: context.disabledReason ?? null,
    warnings: stringList(context.warnings),
  }
}

function projectBankBase(bank) {
  if (!bank || typeof bank !== 'object') return null
  const bankId = bank.bank_id ?? bank.id ?? bank.name
  if (typeof bankId !== 'string' || !bankId) return null
  return {
    bankId,
    name: typeof bank.name === 'string' && bank.name ? bank.name : bankId,
    factCount: numberOr(bank.fact_count, 0),
    lastDocumentAt: optionalString(bank.last_document_at, 64),
    lastWriteAt: optionalString(bank.last_write_at, 64),
  }
}

export function projectStats(stats, fallbackBankId) {
  const s = stats && typeof stats === 'object' ? stats : {}
  return {
    bankId: typeof s.bank_id === 'string' ? s.bank_id : fallbackBankId,
    totalNodes: numberOr(s.total_nodes),
    totalLinks: numberOr(s.total_links),
    totalDocuments: numberOr(s.total_documents),
    totalObservations: numberOr(s.total_observations),
    nodesByFactType: numberMap(s.nodes_by_fact_type),
    linksByLinkType: numberMap(s.links_by_link_type),
    pendingOperations: numberOr(s.pending_operations),
    failedOperations: numberOr(s.failed_operations),
    operationsByStatus: numberMap(s.operations_by_status),
    lastConsolidatedAt: optionalString(s.last_consolidated_at, 64),
    lastMemoryWriteAt: optionalString(s.last_memory_write_at, 64),
    pendingConsolidation: numberOr(s.pending_consolidation),
    failedConsolidation: numberOr(s.failed_consolidation),
    pausedMentalModels: numberOr(s.paused_mental_models),
  }
}

function fallbackStats(bank) {
  return {
    bankId: bank.bankId,
    totalNodes: bank.factCount,
    totalLinks: 0,
    totalDocuments: 0,
    totalObservations: 0,
    nodesByFactType: {},
    linksByLinkType: {},
    pendingOperations: 0,
    failedOperations: 0,
    operationsByStatus: {},
    lastConsolidatedAt: null,
    lastMemoryWriteAt: bank.lastWriteAt,
    pendingConsolidation: 0,
    failedConsolidation: 0,
    pausedMentalModels: 0,
  }
}

export function countTreeNodes(roots) {
  let count = 0
  const stack = Array.isArray(roots) ? [...roots] : []
  let guard = 0
  while (stack.length > 0 && guard < 100000) {
    guard += 1
    const node = stack.pop()
    if (!node || typeof node !== 'object') continue
    count += 1
    if (Array.isArray(node.children)) stack.push(...node.children)
  }
  return count
}

function projectTreeNodes(nodes, depth = 0, budget = { left: 1000 }) {
  if (!Array.isArray(nodes) || depth > 8) return []
  const out = []
  for (const node of nodes) {
    if (!node || typeof node !== 'object') continue
    if (budget.left <= 0) break
    budget.left -= 1
    const children = projectTreeNodes(node.children, depth + 1, budget)
    out.push({
      id: typeof node.id === 'string' ? node.id : '',
      kind: typeof node.kind === 'string' ? node.kind : 'page',
      name: typeof node.name === 'string' ? node.name : '',
      description: truncate(node.description, 4000),
      tags: stringList(node.tags).slice(0, 32),
      mentalModelId: optionalString(node.mental_model_id, 200),
      timestamp: optionalString(node.timestamp, 64),
      isStale: node.is_stale === true,
      lastRefreshFailedAt: optionalString(node.last_refresh_failed_at, 64),
      childCount: children.length,
      children,
    })
  }
  return out
}

function projectPage(page) {
  const p = page && typeof page === 'object' ? page : {}
  const rawBody = typeof p.body === 'string' ? p.body : ''
  const rawMarkdown = typeof p.markdown === 'string' ? p.markdown : ''
  return {
    id: typeof p.id === 'string' ? p.id : '',
    name: typeof p.name === 'string' ? p.name : '',
    type: typeof p.type === 'string' ? p.type : 'page',
    description: truncate(p.description, 4000),
    tags: stringList(p.tags).slice(0, 32),
    timestamp: optionalString(p.timestamp, 64),
    body: truncate(rawBody || rawMarkdown, 600000),
    markdown: truncate(rawMarkdown || rawBody, 600000),
  }
}

function normalizeEntities(value) {
  if (Array.isArray(value)) return value.filter((item) => typeof item === 'string').slice(0, 32)
  if (typeof value === 'string' && value) {
    return value.split(/[,，]/).map((item) => item.trim()).filter(Boolean).slice(0, 32)
  }
  return []
}

function projectMemoryItem(row) {
  const r = row && typeof row === 'object' ? row : {}
  const sourceIds = Array.isArray(r.source_memory_ids)
    ? r.source_memory_ids
    : (Array.isArray(r.source_fact_ids) ? r.source_fact_ids : [])
  const rawType = typeof r.type === 'string' ? r.type : (typeof r.fact_type === 'string' ? r.fact_type : null)
  const proof = typeof r.proof_count === 'number' && Number.isFinite(r.proof_count) ? r.proof_count : null
  return {
    id: typeof r.id === 'string' ? r.id : null,
    type: rawType,
    text: truncate(r.text, 8000),
    tags: stringList(r.tags).slice(0, 32),
    scores: r.scores && typeof r.scores === 'object' ? r.scores : null,
    context: optionalString(r.context, 2000),
    documentId: optionalString(r.document_id, 300),
    mentionedAt: optionalString(r.mentioned_at, 64),
    date: optionalString(r.date, 64),
    occurredStart: optionalString(r.occurred_start, 64),
    occurredEnd: optionalString(r.occurred_end, 64),
    entities: normalizeEntities(r.entities),
    proofCount: proof,
    sourceMemoryIds: sourceIds.filter((item) => typeof item === 'string').slice(0, 32),
    state: optionalString(r.state, 32),
  }
}

function projectBasisItem(item) {
  if (typeof item === 'string') return { id: null, type: null, text: truncate(item, 4000) }
  if (!item || typeof item !== 'object') return { id: null, type: null, text: '' }
  const rawType = typeof item.type === 'string' ? item.type : (typeof item.fact_type === 'string' ? item.fact_type : null)
  return {
    id: optionalString(item.id, 200),
    type: rawType,
    text: truncate(typeof item.text === 'string' ? item.text : (typeof item.content === 'string' ? item.content : ''), 4000),
  }
}

function projectReflect(data) {
  const d = data && typeof data === 'object' ? data : {}
  const out = {
    text: typeof d.text === 'string' ? d.text : '',
    abstained: Boolean(d.abstained),
    basedOn: null,
  }
  const raw = d.based_on
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out
  const hasGrouped = Array.isArray(raw.world) || Array.isArray(raw.experience) || Array.isArray(raw.observation)
  if (hasGrouped) {
    const grouped = {}
    for (const key of ['world', 'experience', 'observation']) {
      grouped[key] = (Array.isArray(raw[key]) ? raw[key] : []).slice(0, 50).map(projectBasisItem)
    }
    out.basedOn = grouped
    return out
  }
  if (Array.isArray(raw.memories)) {
    const grouped = { world: [], experience: [], observation: [] }
    for (const item of raw.memories.slice(0, 150)) {
      const basis = projectBasisItem(item)
      const key = basis.type === 'world' || basis.type === 'experience' || basis.type === 'observation'
        ? basis.type
        : 'observation'
      if (grouped[key].length < 50) grouped[key].push(basis)
    }
    out.basedOn = grouped
  }
  return out
}

function projectDocument(item) {
  const d = item && typeof item === 'object' ? item : {}
  const retain = d.retain_params && typeof d.retain_params === 'object' ? d.retain_params : {}
  return {
    id: typeof d.id === 'string' ? d.id : '',
    context: truncate(typeof retain.context === 'string' ? retain.context : '', 1000),
    tags: stringList(d.tags).slice(0, 32),
    createdAt: optionalString(d.created_at, 64),
    updatedAt: optionalString(d.updated_at, 64),
    textLength: nonNegative(d.text_length),
    factCount: nonNegative(d.memory_unit_count),
  }
}

async function mapWithConcurrency(items, limit, mapper) {
  const list = Array.isArray(items) ? items : []
  const out = new Array(list.length)
  let cursor = 0
  async function worker() {
    while (cursor < list.length) {
      const index = cursor
      cursor += 1
      out[index] = await mapper(list[index], index)
    }
  }
  const workers = Math.min(Math.max(1, limit), list.length)
  await Promise.all(Array.from({ length: workers }, () => worker()))
  return out
}

async function buildOverview(client, context, signal, timeouts) {
  const healthPromise = typeof client.health === 'function'
    ? client.health({ signal, timeoutMs: timeouts.overview })
    : Promise.reject(new Error('health is unavailable'))
  const versionPromise = typeof client.version === 'function'
    ? client.version({ signal, timeoutMs: timeouts.overview })
    : Promise.reject(new Error('version is unavailable'))
  const [banksResult, healthResult, versionResult] = await Promise.allSettled([
    client.listBanks({ signal, timeoutMs: timeouts.overview }),
    healthPromise,
    versionPromise,
  ])
  if (banksResult.status === 'rejected') throw banksResult.reason
  const rawBanks = Array.isArray(banksResult.value?.banks) ? banksResult.value.banks : []
  const rows = await mapWithConcurrency(rawBanks, 4, async (raw) => {
    const base = projectBankBase(raw)
    if (!base) return null
    if (signal?.aborted) throw new HindsightError('aborted', 'Hindsight request was aborted.')
    const [statsResult, treeResult] = await Promise.allSettled([
      client.stats(base.bankId, { signal, timeoutMs: timeouts.overview }),
      client.pagesTree(base.bankId, { signal, timeoutMs: timeouts.overview }),
    ])
    for (const result of [statsResult, treeResult]) {
      if (result.status === 'rejected' && result.reason instanceof HindsightError && result.reason.code === 'aborted') {
        throw result.reason
      }
    }
    if (signal?.aborted) throw new HindsightError('aborted', 'Hindsight request was aborted.')
    const stats = statsResult.status === 'fulfilled'
      ? projectStats(statsResult.value, base.bankId)
      : fallbackStats(base)
    const pagesCount = treeResult.status === 'fulfilled' ? countTreeNodes(treeResult.value?.roots) : null
    return { ...base, stats, pagesCount }
  })
  const banks = rows.filter(Boolean)
  const totals = banks.reduce((acc, bank) => {
    acc.nodes += bank.stats.totalNodes
    acc.links += bank.stats.totalLinks
    acc.documents += bank.stats.totalDocuments
    if (bank.pagesCount !== null) acc.pages += bank.pagesCount
    return acc
  }, { banks: banks.length, nodes: 0, links: 0, documents: 0, pages: 0 })
  return {
    banks,
    totals,
    health: healthResult.status === 'fulfilled' && healthResult.value && typeof healthResult.value.status === 'string'
      ? { status: healthResult.value.status }
      : null,
    version: versionResult.status === 'fulfilled' && typeof versionResult.value?.api_version === 'string'
      ? versionResult.value.api_version
      : null,
    resolvedBankId: context.bankId ?? null,
    resolvedDisabled: Boolean(context.disabled),
    resolvedDisabledReason: context.disabledReason ?? null,
    generatedAt: Date.now(),
  }
}

/**
 * Create the Host request handler. Exported for tests; `apply` registers it on DSH's web server.
 */
export function createRequestHandler(options = {}) {
  const env = options.env ?? process.env
  const resolveContext = options.resolveContext ?? resolveHindsightContext
  const makeClient = options.makeClient ?? createHindsightClient
  const fetchImpl = options.fetchImpl
  const pluginConfig = options.config && typeof options.config === 'object' ? options.config : {}
  const timeouts = {
    overview: positiveNumber(pluginConfig.overviewTimeoutMs, DEFAULT_TIMEOUTS.overview),
    timeseries: positiveNumber(pluginConfig.timeseriesTimeoutMs, DEFAULT_TIMEOUTS.timeseries),
    memories: positiveNumber(pluginConfig.memoriesTimeoutMs, DEFAULT_TIMEOUTS.memories),
    pages: positiveNumber(pluginConfig.pagesTimeoutMs, DEFAULT_TIMEOUTS.pages),
    recall: positiveNumber(pluginConfig.recallTimeoutMs, DEFAULT_TIMEOUTS.recall),
    reflect: positiveNumber(pluginConfig.reflectTimeoutMs, DEFAULT_TIMEOUTS.reflect),
    documents: positiveNumber(pluginConfig.documentsTimeoutMs, DEFAULT_TIMEOUTS.documents),
  }

  async function contextFor(workspace) {
    let workspaceValue
    if (workspace !== undefined && workspace !== null) {
      if (typeof workspace !== 'string' || workspace.length > 4096 || /[\u0000-\u001f\u007f]/.test(workspace)) {
        throw new RequestError(400, 'bad-request', 'Workspace path is invalid.')
      }
      const trimmed = workspace.trim()
      if (trimmed) workspaceValue = trimmed
    }
    try {
      return await resolveContext({
        workspace: workspaceValue,
        env,
        home: options.home,
        configPath: options.configPath,
      })
    } catch (error) {
      if (error instanceof HindsightError && error.code === 'invalid-workspace') {
        throw new RequestError(400, 'bad-request', 'Workspace path is invalid.')
      }
      throw error
    }
  }

  function requireToken(context) {
    if (context.disabledReason === 'missing-token') {
      throw new HindsightError('missing-token', context.configExists
        ? 'Hindsight is disabled: no API token is configured for the cloud server.'
        : 'Hindsight configuration was not found. Set HINDSIGHT_CONFIG or create ~/.hindsight/coding-agent.json.')
    }
  }

  async function connectionFor(workspace, tokenRef) {
    const context = await contextFor(workspace)
    if (tokenRef) tokenRef.value = context.apiToken
    requireToken(context)
    const client = makeClient({
      apiUrl: context.apiUrl,
      apiToken: context.apiToken,
      apiHeaders: context.apiHeaders,
      fetchImpl,
      timeoutMs: 15000,
    })
    return { context, client }
  }

  function identifier(value, label, maxLength) {
    const text = typeof value === 'string' ? value.trim() : ''
    if (!text || text.length > maxLength || text === '.' || text === '..' || /[\u0000-\u001f\u007f]/.test(text)) {
      throw new RequestError(400, 'bad-request', `A valid ${label} is required.`)
    }
    return text
  }

  function bankOf(source) {
    return identifier(source, 'bank id', 200)
  }

  function queryText(value, maxLength, label) {
    const text = typeof value === 'string' ? value.trim() : ''
    if (!text) throw new RequestError(400, 'bad-request', `${label} is required.`)
    if (text.length > maxLength) throw new RequestError(400, 'bad-request', `${label} is too long.`)
    return text
  }

  function optionalQuery(value, maxLength) {
    const text = typeof value === 'string' ? value.trim() : ''
    return text ? text.slice(0, maxLength) : undefined
  }

  return async function handler(req, res) {
    const controller = new AbortController()
    const tokenRef = { value: null }
    res.on('close', () => {
      if (!res.writableEnded) controller.abort()
    })

    try {
      const method = String(req.method || 'GET').toUpperCase()
      const url = new URL(req.url || '/', 'http://localhost')
      let route = url.pathname || '/'
      if (route.startsWith(ROUTE_PREFIX)) route = route.slice(ROUTE_PREFIX.length)
      if (route.length > 1 && route.endsWith('/')) route = route.slice(0, -1)
      if (!ROUTE_PATHS.includes(route)) {
        sendError(res, 404, 'not-found', 'Unknown Hindsight workbench route.')
        return
      }
      const expected = POST_ROUTES.has(route) ? 'POST' : 'GET'
      if (method !== expected) {
        res.setHeader('Allow', expected)
        sendError(res, 405, 'method-not-allowed', `Use ${expected} for this route.`)
        return
      }

      const urlWorkspace = url.searchParams.get('workspace') || undefined
      let body = null
      if (expected === 'POST') body = await readJsonBody(req)
      const bodyWorkspace = body && typeof body.workspace === 'string' ? body.workspace : undefined
      const workspace = bodyWorkspace || urlWorkspace
      const signal = controller.signal

      if (route === '/context') {
        const context = await contextFor(workspace)
        tokenRef.value = context.apiToken
        sendOk(res, { context: sanitizeContext(context) })
        return
      }

      const { context, client } = await connectionFor(workspace, tokenRef)

      if (route === '/overview') {
        const overview = await buildOverview(client, context, signal, timeouts)
        sendOk(res, overview)
        return
      }

      if (route === '/timeseries') {
        const bank = bankOf(url.searchParams.get('bank'))
        const rawPeriod = url.searchParams.get('period')
        const period = rawPeriod === null || rawPeriod === '' ? '7d' : rawPeriod
        if (!PERIODS.has(period)) {
          throw new RequestError(400, 'bad-request', 'A valid period is required.')
        }
        const data = await client.timeseries(bank, { period, signal, timeoutMs: timeouts.timeseries })
        const buckets = Array.isArray(data?.buckets)
          ? data.buckets.slice(0, 500).map((bucket) => ({
            time: optionalString(bucket?.time, 64) ?? '',
            world: nonNegative(bucket?.world),
            experience: nonNegative(bucket?.experience),
            observation: nonNegative(bucket?.observation),
          }))
          : []
        sendOk(res, { bank, period, buckets })
        return
      }

      if (route === '/memories') {
        const bank = bankOf(url.searchParams.get('bank'))
        const limit = intParam(url.searchParams.get('limit'), 60, 1, 100)
        const offset = intParam(url.searchParams.get('offset'), 0, 0, 100000)
        const q = optionalQuery(url.searchParams.get('q'), 200)
        const data = await client.memoriesList(bank, { limit, offset, q, signal, timeoutMs: timeouts.memories })
        const items = (Array.isArray(data?.items) ? data.items : []).slice(0, limit).map(projectMemoryItem)
        sendOk(res, {
          bank,
          total: Number.isFinite(data?.total) ? Math.max(0, data.total) : null,
          limit,
          offset,
          items,
        })
        return
      }

      if (route === '/memories/recall') {
        const bank = bankOf(body?.bank)
        const query = queryText(body?.query, 2000, 'query')
        const maxTokens = intParam(body?.maxTokens, 1000, 100, 4000)
        const data = await client.recall(bank, query, { maxTokens, signal, timeoutMs: timeouts.recall })
        sendOk(res, {
          bank,
          query,
          results: (Array.isArray(data?.results) ? data.results : []).slice(0, 80).map(projectMemoryItem),
        })
        return
      }

      if (route === '/memories/reflect') {
        const bank = bankOf(body?.bank)
        const query = queryText(body?.query, 2000, 'query')
        const data = await client.reflect(bank, query, { signal, timeoutMs: timeouts.reflect })
        sendOk(res, { bank, query, answer: projectReflect(data) })
        return
      }

      if (route === '/pages/tree') {
        const bank = bankOf(url.searchParams.get('bank'))
        const data = await client.pagesTree(bank, { signal, timeoutMs: timeouts.pages })
        sendOk(res, { bank, roots: projectTreeNodes(data?.roots) })
        return
      }

      if (route === '/pages/page') {
        const bank = bankOf(url.searchParams.get('bank'))
        const pageId = identifier(url.searchParams.get('id'), 'page id', 300)
        const page = await client.page(bank, pageId, { signal, timeoutMs: timeouts.pages })
        sendOk(res, { bank, page: projectPage(page) })
        return
      }

      if (route === '/documents') {
        const bank = bankOf(url.searchParams.get('bank'))
        const limit = intParam(url.searchParams.get('limit'), 25, 1, 100)
        const offset = intParam(url.searchParams.get('offset'), 0, 0, 100000)
        const q = optionalQuery(url.searchParams.get('q'), 200)
        const data = await client.documents(bank, { limit, offset, q, signal, timeoutMs: timeouts.documents })
        sendOk(res, {
          bank,
          total: Number.isFinite(data?.total) ? Math.max(0, data.total) : null,
          limit,
          offset,
          items: (Array.isArray(data?.items) ? data.items : []).slice(0, limit).map(projectDocument),
        })
        return
      }

      sendError(res, 404, 'not-found', 'Unknown Hindsight workbench route.')
    } catch (error) {
      if (res.destroyed || res.writableEnded) return
      if (error instanceof RequestError) {
        sendError(res, error.status, error.code, error.message)
        return
      }
      const token = tokenRef.value
      if (error instanceof HindsightError) {
        if (error.code === 'aborted') return
        if (error.code === 'timeout') {
          sendError(res, 504, 'timeout', 'Hindsight did not answer in time.')
          return
        }
        if (error.code === 'network') {
          sendError(res, 502, 'network', 'Could not reach the Hindsight server.')
          return
        }
        if (error.code === 'missing-token') {
          sendError(res, 503, 'missing-token', redact(error.message, token))
          return
        }
        if (error.code === 'config-invalid') {
          sendError(res, 500, 'config-invalid', redact(error.message, token))
          return
        }
        if (error.code === 'invalid-response') {
          sendError(res, 502, 'invalid-response', 'Hindsight returned an invalid response.')
          return
        }
        if (error.code === 'http') {
          const status = numberOr(error.status, 0)
          if (status === 401 || status === 403) {
            sendError(res, 502, 'auth', 'Hindsight rejected the credentials. Check the API token in the Hindsight configuration.')
            return
          }
          if (status === 404) {
            sendError(res, 404, 'not-found', 'The requested Hindsight resource was not found.')
            return
          }
          sendError(res, 502, 'upstream-error', `Hindsight returned HTTP ${status}.`)
          return
        }
        sendError(res, 502, 'upstream-error', redact(error.message, token))
        return
      }
      // Never leak a token through an unexpected error message.
      sendError(res, 500, 'error', redact(error && error.message ? error.message : error, token))
    }
  }
}

/** Register the exact same-origin routes on DSH's web server. */
export function apply(ctx, config = {}) {
  const handler = createRequestHandler({ config })
  for (const route of ROUTE_PATHS) {
    const path = `${ROUTE_PREFIX}${route}`
    ctx.effect(
      () => ctx.webServer.register({ kind: 'exact', path, handler }),
      `hindsight-workbench: route ${route}`,
    )
  }
}
