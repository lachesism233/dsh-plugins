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
  '/banks',
  '/overview',
  '/pages/tree',
  '/pages/search',
  '/pages/page',
  '/memories/recall',
  '/memories/reflect',
  '/documents',
  '/operations',
]

const POST_ROUTES = new Set(['/memories/recall', '/memories/reflect'])
const BODY_LIMIT = 64 * 1024

const DEFAULT_TIMEOUTS = {
  banks: 20000,
  overview: 20000,
  pages: 20000,
  recall: 45000,
  reflect: 70000,
  documents: 20000,
  operations: 20000,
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

function optionalString(value, max = 1000) {
  return typeof value === 'string' ? value.slice(0, max) : null
}

function stringList(value) {
  return Array.isArray(value) ? value.filter((item) => typeof item === 'string') : []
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

function projectBank(bank) {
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
    totalDocuments: numberOr(s.total_documents),
    totalObservations: numberOr(s.total_observations),
    nodesByFactType: s.nodes_by_fact_type && typeof s.nodes_by_fact_type === 'object' ? s.nodes_by_fact_type : {},
    pendingOperations: numberOr(s.pending_operations),
    failedOperations: numberOr(s.failed_operations),
    operationsByStatus: s.operations_by_status && typeof s.operations_by_status === 'object' ? s.operations_by_status : {},
    lastConsolidatedAt: optionalString(s.last_consolidated_at, 64),
    lastMemoryWriteAt: optionalString(s.last_memory_write_at, 64),
    pendingConsolidation: numberOr(s.pending_consolidation),
    failedConsolidation: numberOr(s.failed_consolidation),
    pausedMentalModels: numberOr(s.paused_mental_models),
  }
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
      description: truncate(node.description, 240),
      tags: stringList(node.tags).slice(0, 24),
      childCount: children.length,
      children,
    })
  }
  return out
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

function projectSearchResults(results) {
  if (!Array.isArray(results)) return []
  return results.slice(0, 100).map((row) => ({
    id: typeof row?.id === 'string' ? row.id : '',
    name: typeof row?.name === 'string' ? row.name : '',
    mentalModelId: typeof row?.mental_model_id === 'string' ? row.mental_model_id : null,
    sourceQuery: truncate(row?.source_query, 240),
    snippet: truncate(row?.snippet, 400),
    scores: row?.scores && typeof row.scores === 'object' ? row.scores : null,
    updatedAt: optionalString(row?.updated_at, 64),
  }))
}

function projectPage(page) {
  const p = page && typeof page === 'object' ? page : {}
  let markdown = typeof p.markdown === 'string' ? p.markdown : ''
  if (!markdown && typeof p.body === 'string') markdown = p.body
  return {
    id: typeof p.id === 'string' ? p.id : '',
    name: typeof p.name === 'string' ? p.name : '',
    type: typeof p.type === 'string' ? p.type : 'page',
    description: truncate(p.description, 2000),
    tags: stringList(p.tags).slice(0, 32),
    timestamp: optionalString(p.timestamp, 64),
    markdown: truncate(markdown, 600000),
  }
}

function projectRecallResults(results) {
  if (!Array.isArray(results)) return []
  return results.slice(0, 80).map((row) => {
    const r = row && typeof row === 'object' ? row : {}
    return {
      id: typeof r.id === 'string' ? r.id : null,
      type: typeof r.type === 'string' ? r.type : null,
      text: truncate(r.text, 8000),
      tags: stringList(r.tags).slice(0, 24),
      scores: r.scores && typeof r.scores === 'object' ? r.scores : null,
      context: optionalString(r.context, 1000),
      documentId: optionalString(r.document_id, 300),
      mentionedAt: optionalString(r.mentioned_at, 64),
    }
  })
}

function projectReflect(data) {
  const d = data && typeof data === 'object' ? data : {}
  return {
    text: typeof d.text === 'string' ? d.text : '',
    abstained: Boolean(d.abstained),
    basedOn: d.based_on && typeof d.based_on === 'object' ? d.based_on : null,
  }
}

function projectDocument(item) {
  const d = item && typeof item === 'object' ? item : {}
  return {
    id: typeof d.id === 'string' ? d.id : '',
    tags: stringList(d.tags).slice(0, 32),
    createdAt: optionalString(d.created_at, 64),
    updatedAt: optionalString(d.updated_at, 64),
    factCount: numberOr(d.memory_unit_count),
  }
}

function projectOperation(item) {
  const o = item && typeof item === 'object' ? item : {}
  return {
    id: typeof o.operation_id === 'string' ? o.operation_id : (typeof o.id === 'string' ? o.id : ''),
    status: typeof o.status === 'string' ? o.status : null,
    type: optionalString(o.operation_type ?? o.task_type, 120),
    createdAt: optionalString(o.created_at, 64),
    updatedAt: optionalString(o.updated_at ?? o.completed_at, 64),
    errorMessage: optionalString(o.error_message, 400),
    progress: o.progress && typeof o.progress === 'object' ? o.progress : null,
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
    banks: positiveNumber(pluginConfig.banksTimeoutMs, DEFAULT_TIMEOUTS.banks),
    overview: positiveNumber(pluginConfig.overviewTimeoutMs, DEFAULT_TIMEOUTS.overview),
    pages: positiveNumber(pluginConfig.pagesTimeoutMs, DEFAULT_TIMEOUTS.pages),
    recall: positiveNumber(pluginConfig.recallTimeoutMs, DEFAULT_TIMEOUTS.recall),
    reflect: positiveNumber(pluginConfig.reflectTimeoutMs, DEFAULT_TIMEOUTS.reflect),
    documents: positiveNumber(pluginConfig.documentsTimeoutMs, DEFAULT_TIMEOUTS.documents),
    operations: positiveNumber(pluginConfig.operationsTimeoutMs, DEFAULT_TIMEOUTS.operations),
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

      if (route === '/banks') {
        const data = await client.listBanks({ signal, timeoutMs: timeouts.banks })
        const banks = Array.isArray(data?.banks) ? data.banks.map(projectBank).filter(Boolean) : []
        sendOk(res, {
          banks,
          resolvedBankId: context.bankId ?? null,
          resolvedDisabled: Boolean(context.disabled),
          resolvedDisabledReason: context.disabledReason ?? null,
          configExists: Boolean(context.configExists),
        })
        return
      }

      if (route === '/overview') {
        const bank = bankOf(url.searchParams.get('bank'))
        const [statsResult, treeResult] = await Promise.allSettled([
          client.stats(bank, { signal, timeoutMs: timeouts.overview }),
          client.pagesTree(bank, { signal, timeoutMs: timeouts.overview }),
        ])
        if (statsResult.status === 'rejected') throw statsResult.reason
        const pagesCount = treeResult.status === 'fulfilled'
          ? countTreeNodes(treeResult.value?.roots)
          : null
        sendOk(res, {
          bank,
          stats: projectStats(statsResult.value, bank),
          pagesCount,
          pagesAvailable: treeResult.status === 'fulfilled',
          fetchedAt: Date.now(),
        })
        return
      }

      if (route === '/pages/tree') {
        const bank = bankOf(url.searchParams.get('bank'))
        const data = await client.pagesTree(bank, { signal, timeoutMs: timeouts.pages })
        sendOk(res, { bank, roots: projectTreeNodes(data?.roots) })
        return
      }

      if (route === '/pages/search') {
        const bank = bankOf(url.searchParams.get('bank'))
        const query = queryText(url.searchParams.get('q'), 200, 'query')
        const limit = intParam(url.searchParams.get('limit'), 20, 1, 50)
        const data = await client.pagesSearch(bank, query, { limit, signal, timeoutMs: timeouts.pages })
        sendOk(res, {
          bank,
          query,
          total: Number.isFinite(data?.total) ? data.total : null,
          results: projectSearchResults(data?.results),
        })
        return
      }

      if (route === '/pages/page') {
        const bank = bankOf(url.searchParams.get('bank'))
        const pageId = identifier(url.searchParams.get('id'), 'page id', 300)
        const page = await client.page(bank, pageId, { signal, timeoutMs: timeouts.pages })
        sendOk(res, { bank, page: projectPage(page) })
        return
      }

      if (route === '/memories/recall') {
        const bank = bankOf(body?.bank)
        const query = queryText(body?.query, 2000, 'query')
        const maxTokens = intParam(body?.maxTokens, 1000, 100, 4000)
        const data = await client.recall(bank, query, { maxTokens, signal, timeoutMs: timeouts.recall })
        sendOk(res, { bank, query, results: projectRecallResults(data?.results) })
        return
      }

      if (route === '/memories/reflect') {
        const bank = bankOf(body?.bank)
        const query = queryText(body?.query, 2000, 'query')
        const data = await client.reflect(bank, query, { signal, timeoutMs: timeouts.reflect })
        sendOk(res, { bank, query, answer: projectReflect(data) })
        return
      }

      if (route === '/documents') {
        const bank = bankOf(url.searchParams.get('bank'))
        const limit = intParam(url.searchParams.get('limit'), 30, 1, 100)
        const offset = intParam(url.searchParams.get('offset'), 0, 0, 100000)
        const rawQuery = (url.searchParams.get('q') || '').trim()
        const q = rawQuery ? rawQuery.slice(0, 200) : undefined
        const data = await client.documents(bank, { limit, offset, q, signal, timeoutMs: timeouts.documents })
        sendOk(res, {
          bank,
          total: Number.isFinite(data?.total) ? data.total : null,
          limit,
          offset,
          items: (Array.isArray(data?.items) ? data.items : []).map(projectDocument),
        })
        return
      }

      if (route === '/operations') {
        const bank = bankOf(url.searchParams.get('bank'))
        const limit = intParam(url.searchParams.get('limit'), 20, 1, 100)
        const offset = intParam(url.searchParams.get('offset'), 0, 0, 100000)
        const data = await client.operations(bank, { limit, offset, signal, timeoutMs: timeouts.operations })
        sendOk(res, {
          bank,
          total: Number.isFinite(data?.total) ? data.total : null,
          limit,
          offset,
          operations: (Array.isArray(data?.operations) ? data.operations : []).map(projectOperation),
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
