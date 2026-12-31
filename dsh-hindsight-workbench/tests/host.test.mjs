import test from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import { HindsightError } from '../hindsight.js'
import { ROUTE_PATHS, ROUTE_PREFIX, createRequestHandler } from '../index.js'

const BASE_CONTEXT = {
  configPath: 'C:/Users/example/.hindsight/coding-agent.json',
  configExists: true,
  workspace: 'C:/Users/example/work/repo',
  serverMode: 'self-hosted',
  apiUrl: 'https://hindsight.example',
  apiToken: 'secret-token-value',
  apiHeaders: { 'X-Design-Header': 'header-value' },
  bankId: 'coding-agent::repo',
  bankSource: 'template',
  disabled: false,
  disabledReason: null,
  warnings: [],
}

const okClient = {
  async listBanks() {
    return {
      banks: [
        { bank_id: 'coding-agent::repo', name: 'coding-agent::repo', fact_count: 261, last_document_at: '2026-12-29T15:53:23Z', last_write_at: '2026-12-29T16:09:16Z' },
        { bank_id: 'coding-agent::other', name: 'Other', fact_count: 3, last_write_at: '2026-12-28T10:00:00Z' },
        { bad: true },
      ],
    }
  },
  async stats(bank) {
    return {
      bank_id: bank,
      total_nodes: 261,
      total_links: 4200,
      total_documents: 2,
      total_observations: 181,
      nodes_by_fact_type: { observation: 181, experience: 70, world: 10, ignored: 'x' },
      links_by_link_type: { temporal: 100, entity: 3000, semantic: 1000, caused_by: 100 },
      pending_operations: 1,
      failed_operations: 2,
      nodes_extra: 'should not leak',
      original_text: 'SECRET DOCUMENT TEXT',
      last_memory_write_at: '2026-12-29T16:09:16Z',
      last_consolidated_at: '2026-12-29T16:09:16Z',
      pending_consolidation: 0,
      failed_consolidation: 0,
      paused_mental_models: 0,
      operations_by_status: { failed: 2, pending: 1, bad: 'x' },
    }
  },
  async health() {
    return { status: 'healthy', database: 'connected' }
  },
  async version() {
    return { api_version: '1.4.1', features: { worker: true } }
  },
  async timeseries(bank, options) {
    return {
      bank_id: bank,
      period: options.period,
      trunc: 'day',
      buckets: [
        { time: '2026-12-30T00:00:00Z', world: 2, experience: 3, observation: 4, extra: 'x' },
        { time: '2026-12-31T00:00:00Z', world: 1, experience: 0, observation: 5 },
      ],
      trace: { secret: true },
    }
  },
  async pagesTree() {
    return {
      roots: [
        {
          id: 'kp-1', kind: 'page', name: 'Component map', description: 'x'.repeat(5000), tags: ['knowledge:component'],
          timestamp: '2026-12-29T00:00:00Z', is_stale: true, mental_model_id: 'mm-1', trigger: { secret: true },
          children: [{ id: 'kp-2', kind: 'page', name: 'Child page', description: 'child', tags: [], children: [] }],
        },
      ],
    }
  },
  async memoriesList(bank, options) {
    return {
      items: [
        {
          id: 'm1', text: 'A remembered fact', context: 'chat', date: '2026-12-29T16:00:00Z',
          fact_type: 'observation', document_id: 'doc-1', mentioned_at: '2026-12-29T16:00:00Z',
          occurred_start: '2026-12-29T15:59:00Z', occurred_end: '2026-12-29T16:00:00Z',
          entities: 'DSH, Hindsight, 插件', proof_count: 2, tags: ['source:chat'],
          scores: { final: 0.91 }, metadata: { secret: 'hidden-metadata' },
          source_memory_ids: ['src-1'], state: 'valid',
        },
      ],
      total: 2, limit: options.limit, offset: options.offset,
    }
  },
  async page() {
    return {
      id: 'kp-1', name: 'Component map', type: 'page', description: 'desc', tags: ['knowledge:component'],
      timestamp: '2026-12-29T00:00:00Z', markdown: '---\nid: kp-1\n---\n# Heading\nBody', body: '# Heading\nBody', extra: 'nope',
    }
  },
  async recall(bank, query, options) {
    return {
      results: [{
        id: 'm1', type: 'observation', text: 'A recalled fact', tags: ['source:chat'],
        scores: { final: 0.81, semantic: 0.7 }, document_id: 'doc-1', mentioned_at: '2026-12-29T16:00:00Z',
        entities: ['DSH', 'Hindsight'], proof_count: 3, context: 'ctx', source_fact_ids: ['src-1'],
        trace: 'hidden', attachments: [{ id: 'a' }],
      }],
      trace: { secret: true }, options,
    }
  },
  async reflect() {
    return {
      text: 'The answer.',
      abstained: false,
      based_on: {
        memories: [
          { id: 'm1', type: 'observation', text: 'An observation', context: 'ctx' },
          { id: 'm2', type: 'world', text: 'A world fact' },
          { id: 'm3', type: 'experience', text: 'An experience' },
          { id: 'm4', type: 'observation', text: 'Second observation' },
          { id: 'm5', type: 'weird', text: 'Unknown type' },
        ],
        mental_models: [{ id: 'mm-1', text: 'internal model' }],
        directives: [{ id: 'd-1', content: 'internal directive' }],
      },
      trace: { internal: true },
    }
  },
  async documents() {
    return {
      total: 2,
      items: [{
        id: 'conversation:abc', bank_id: 'coding-agent::repo', tags: ['harness:dsh', 'source:chat'],
        created_at: '2026-12-29T15:53:23Z', updated_at: '2026-12-29T15:53:24Z',
        memory_unit_count: 34, text_length: 4274, original_text: 'SECRET DOCUMENT TEXT',
        retain_params: { context: 'A conversation about plugins', metadata: { secret: 'hidden' } },
        document_metadata: { secret: 'hidden' },
      }],
    }
  },
}

async function requestJson(base, path, { method = 'GET', body, rawBody, headers: extraHeaders } = {}) {
  const headers = extraHeaders ? { ...extraHeaders } : {}
  let payload
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json'
    payload = JSON.stringify(body)
  } else if (rawBody !== undefined) {
    payload = rawBody
  }
  const response = await fetch(base + ROUTE_PREFIX + path, { method, headers, body: payload })
  const text = await response.text()
  let json = null
  try { json = JSON.parse(text) } catch {}
  return { status: response.status, headers: response.headers, json, text }
}

async function makeBase({ client = okClient, context = BASE_CONTEXT, options = {} } = {}) {
  const calls = { resolve: [], makeClient: [] }
  const handler = createRequestHandler({
    env: {},
    home: 'C:/Users/example',
    config: options.config,
    resolveContext: async (requested) => {
      calls.resolve.push(requested)
      return { ...context }
    },
    makeClient: (args) => {
      calls.makeClient.push(args)
      return client
    },
  })
  const server = http.createServer(handler)
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  const base = `http://127.0.0.1:${server.address().port}`
  return {
    base,
    calls,
    close: async () => {
      server.closeAllConnections?.()
      await new Promise((resolve) => server.close(resolve))
    },
  }
}

test('route table is the read-only observatory surface', () => {
  assert.deepEqual(ROUTE_PATHS, [
    '/context', '/overview', '/timeseries', '/memories',
    '/memories/recall', '/memories/reflect', '/pages/tree', '/pages/page', '/documents',
  ])
})

test('context route returns config summary without credentials', async () => {
  const harness = await makeBase()
  try {
    const response = await requestJson(harness.base, '/context?workspace=C:/work/repo')
    assert.equal(response.status, 200)
    assert.equal(response.json.ok, true)
    const context = response.json.context
    assert.equal(context.bankId, 'coding-agent::repo')
    assert.equal(context.apiUrl, 'https://hindsight.example')
    assert.equal(context.tokenConfigured, true)
    assert.equal('apiToken' in context, false)
    assert.equal('apiHeaders' in context, false)
    assert.ok(!response.text.includes('secret-token-value'))
    assert.ok(!response.text.includes('header-value'))
    assert.equal(harness.calls.resolve[0].workspace, 'C:/work/repo')
  } finally {
    await harness.close()
  }
})

test('overview aggregates banks, stats, page counts, health and version', async () => {
  const harness = await makeBase()
  try {
    const response = await requestJson(harness.base, '/overview?workspace=C:/Users/example/work/repo')
    assert.equal(response.status, 200)
    assert.equal(response.json.ok, true)
    assert.equal(response.json.banks.length, 2)
    const repo = response.json.banks[0]
    assert.equal(repo.bankId, 'coding-agent::repo')
    assert.equal(repo.stats.totalNodes, 261)
    assert.equal(repo.stats.totalLinks, 4200)
    assert.equal(repo.stats.totalObservations, 181)
    assert.equal(repo.stats.failedOperations, 2)
    assert.equal(repo.stats.nodesByFactType.ignored, undefined)
    assert.equal(repo.stats.operationsByStatus.bad, undefined)
    assert.equal('nodes_extra' in repo.stats, false)
    assert.equal('original_text' in repo.stats, false)
    assert.equal(repo.pagesCount, 2)
    assert.equal(response.json.banks[1].pagesCount, 2)
    assert.deepEqual(response.json.totals, { banks: 2, nodes: 522, links: 8400, documents: 4, pages: 4 })
    assert.deepEqual(response.json.health, { status: 'healthy' })
    assert.equal(response.json.version, '1.4.1')
    assert.equal(response.json.resolvedBankId, 'coding-agent::repo')
    assert.equal(typeof response.json.generatedAt, 'number')
    assert.equal(harness.calls.makeClient[0].apiUrl, 'https://hindsight.example')
    assert.equal(harness.calls.makeClient[0].apiToken, 'secret-token-value')
    assert.deepEqual(harness.calls.makeClient[0].apiHeaders, { 'X-Design-Header': 'header-value' })
    assert.ok(!response.text.includes('secret-token-value'))
    assert.ok(!response.text.includes('SECRET DOCUMENT TEXT'))
    assert.ok(!response.text.includes('hidden-metadata'))
  } finally {
    await harness.close()
  }
})

test('overview tolerates per-bank stats, pages, health and version failures', async () => {
  const client = {
    ...okClient,
    async health() { throw new HindsightError('timeout', 'health timed out') },
    async version() { throw new HindsightError('network', 'version failed') },
    async pagesTree() { throw new HindsightError('timeout', 'tree timed out') },
    async stats(bank) {
      if (bank === 'coding-agent::repo') throw new HindsightError('http', 'stats failed', { status: 500 })
      return okClient.stats(bank)
    },
  }
  const harness = await makeBase({ client })
  try {
    const response = await requestJson(harness.base, '/overview')
    assert.equal(response.status, 200)
    assert.equal(response.json.banks.length, 2)
    const repo = response.json.banks[0]
    assert.equal(repo.stats.totalNodes, 261)
    assert.equal(repo.stats.totalLinks, 0)
    assert.equal(repo.stats.totalDocuments, 0)
    assert.equal(repo.pagesCount, null)
    assert.equal(response.json.banks[1].stats.totalNodes, 261)
    assert.equal(response.json.banks[1].pagesCount, null)
    assert.equal(response.json.health, null)
    assert.equal(response.json.version, null)
    assert.equal(response.json.totals.pages, 0)
  } finally {
    await harness.close()
  }
})

test('overview fails with mapped error when the bank list fails', async () => {
  const client = { ...okClient, async listBanks() { throw new HindsightError('http', 'no', { status: 401 }) } }
  const harness = await makeBase({ client })
  try {
    const response = await requestJson(harness.base, '/overview')
    assert.equal(response.status, 502)
    assert.equal(response.json.error.code, 'auth')
  } finally {
    await harness.close()
  }
})

test('timeseries route validates period and projects only chart buckets', async () => {
  const calls = []
  const client = {
    ...okClient,
    async timeseries(bank, options) { calls.push({ bank, ...options }); return okClient.timeseries(bank, options) },
  }
  const harness = await makeBase({ client })
  try {
    const response = await requestJson(harness.base, '/timeseries?bank=coding-agent::repo&period=30d')
    assert.equal(response.status, 200)
    assert.equal(response.json.bank, 'coding-agent::repo')
    assert.equal(response.json.period, '30d')
    assert.equal(response.json.buckets.length, 2)
    assert.deepEqual(response.json.buckets[0], { time: '2026-12-30T00:00:00Z', world: 2, experience: 3, observation: 4 })
    assert.equal('trace' in response.json, false)
    assert.equal(calls[0].period, '30d')

    const defaulted = await requestJson(harness.base, '/timeseries?bank=coding-agent::repo')
    assert.equal(defaulted.json.period, '7d')
    assert.equal(calls[1].period, '7d')

    const invalid = await requestJson(harness.base, '/timeseries?bank=coding-agent::repo&period=1y')
    assert.equal(invalid.status, 400)
    assert.equal(invalid.json.error.code, 'bad-request')
    const missingBank = await requestJson(harness.base, '/timeseries?period=7d')
    assert.equal(missingBank.status, 400)
  } finally {
    await harness.close()
  }
})

test('memories list route forwards search and projects safe rows', async () => {
  const calls = []
  const client = {
    ...okClient,
    async memoriesList(bank, options) { calls.push({ bank, ...options }); return okClient.memoriesList(bank, options) },
  }
  const harness = await makeBase({ client })
  try {
    const response = await requestJson(harness.base, '/memories?bank=coding-agent::repo&limit=999&offset=5&q=' + encodeURIComponent(' 计划 '.repeat(100)))
    assert.equal(response.status, 200)
    assert.equal(response.json.bank, 'coding-agent::repo')
    assert.equal(response.json.total, 2)
    assert.equal(response.json.limit, 100)
    assert.equal(response.json.offset, 5)
    assert.equal(response.json.items.length, 1)
    const item = response.json.items[0]
    assert.equal(item.id, 'm1')
    assert.equal(item.type, 'observation')
    assert.equal(item.text, 'A remembered fact')
    assert.deepEqual(item.tags, ['source:chat'])
    assert.deepEqual(item.entities, ['DSH', 'Hindsight', '插件'])
    assert.deepEqual(item.scores, { final: 0.91 })
    assert.equal(item.context, 'chat')
    assert.equal(item.documentId, 'doc-1')
    assert.equal(item.mentionedAt, '2026-12-29T16:00:00Z')
    assert.equal(item.occurredStart, '2026-12-29T15:59:00Z')
    assert.equal(item.occurredEnd, '2026-12-29T16:00:00Z')
    assert.equal(item.proofCount, 2)
    assert.deepEqual(item.sourceMemoryIds, ['src-1'])
    assert.equal(item.state, 'valid')
    assert.equal('metadata' in item, false)
    assert.equal('fact_type' in item, false)
    assert.equal(calls[0].limit, 100)
    assert.equal(calls[0].offset, 5)
    assert.equal(calls[0].q.length, 200)
    assert.ok(!response.text.includes('hidden-metadata'))
    assert.ok(!response.text.includes('SECRET DOCUMENT TEXT'))
    assert.equal(harness.calls.resolve[0].workspace, undefined)
  } finally {
    await harness.close()
  }
})

test('recall is POST only, validates body, strips traces and keeps scores/entities', async () => {
  const harness = await makeBase()
  try {
    const wrongMethod = await requestJson(harness.base, '/memories/recall?bank=coding-agent::repo&query=x')
    assert.equal(wrongMethod.status, 405)
    assert.equal(wrongMethod.headers.get('allow'), 'POST')

    const bad = await requestJson(harness.base, '/memories/recall', { method: 'POST', body: { bank: 'b', query: '' } })
    assert.equal(bad.status, 400)

    const response = await requestJson(harness.base, '/memories/recall', {
      method: 'POST',
      body: { bank: 'coding-agent::repo', query: '插件 配置', workspace: 'C:/work/repo', maxTokens: 99999 },
    })
    assert.equal(response.status, 200)
    assert.equal(response.json.bank, 'coding-agent::repo')
    assert.equal(response.json.query, '插件 配置')
    assert.equal(response.json.results.length, 1)
    const result = response.json.results[0]
    assert.equal(result.id, 'm1')
    assert.equal(result.type, 'observation')
    assert.equal(result.text, 'A recalled fact')
    assert.deepEqual(result.scores, { final: 0.81, semantic: 0.7 })
    assert.deepEqual(result.entities, ['DSH', 'Hindsight'])
    assert.equal(result.proofCount, 3)
    assert.equal(result.documentId, 'doc-1')
    assert.equal(result.context, 'ctx')
    assert.deepEqual(result.sourceMemoryIds, ['src-1'])
    assert.equal('trace' in result, false)
    assert.equal('attachments' in result, false)
    assert.equal('trace' in response.json, false)
    assert.ok(!response.text.includes('hidden'))
    assert.equal(harness.calls.resolve.at(-1).workspace, 'C:/work/repo')
  } finally {
    await harness.close()
  }
})

test('recall maxTokens defaults and clamps toward the upstream request', async () => {
  const calls = []
  const client = {
    ...okClient,
    async recall(bank, query, options) { calls.push({ bank, query, maxTokens: options.maxTokens }); return okClient.recall(bank, query, options) },
  }
  const harness = await makeBase({ client })
  try {
    await requestJson(harness.base, '/memories/recall', { method: 'POST', body: { bank: 'b', query: 'q' } })
    await requestJson(harness.base, '/memories/recall', { method: 'POST', body: { bank: 'b', query: 'q', maxTokens: 1 } })
    await requestJson(harness.base, '/memories/recall', { method: 'POST', body: { bank: 'b', query: 'q', maxTokens: 99999 } })
    assert.deepEqual(calls.map((call) => call.maxTokens), [1000, 100, 4000])
  } finally {
    await harness.close()
  }
})

test('reflect groups based_on memories by fact type and strips internal trace', async () => {
  const harness = await makeBase()
  try {
    const response = await requestJson(harness.base, '/memories/reflect', {
      method: 'POST',
      body: { bank: 'coding-agent::repo', query: 'why', workspace: 'C:/work/repo' },
    })
    assert.equal(response.status, 200)
    assert.equal(response.json.answer.text, 'The answer.')
    assert.equal(response.json.answer.abstained, false)
    const basedOn = response.json.answer.basedOn
    assert.deepEqual(basedOn.world.map((x) => x.id), ['m2'])
    assert.deepEqual(basedOn.experience.map((x) => x.id), ['m3'])
    assert.deepEqual(basedOn.observation.map((x) => x.id), ['m1', 'm4', 'm5'])
    assert.equal(basedOn.observation[0].text, 'An observation')
    assert.equal(basedOn.observation[0].type, 'observation')
    assert.equal('memories' in basedOn, false)
    assert.equal('mental_models' in basedOn, false)
    assert.ok(!response.text.includes('internal'))
    assert.ok(!response.text.includes('trace'))

    const invalid = await requestJson(harness.base, '/memories/reflect', { method: 'POST', body: { bank: 'b', query: '' } })
    assert.equal(invalid.status, 400)
    const wrongMethod = await requestJson(harness.base, '/memories/reflect?bank=b&query=x')
    assert.equal(wrongMethod.status, 405)
    assert.equal(wrongMethod.headers.get('allow'), 'POST')
  } finally {
    await harness.close()
  }
})

test('reflect accepts already grouped based_on and drops non-object values', async () => {
  const groupedClient = {
    ...okClient,
    async reflect() {
      return {
        text: 'Grouped.', abstained: true,
        based_on: { world: ['World string'], experience: [{ id: 'e1', text: 'Exp' }], observation: [], directives: [{ id: 'd' }] },
      }
    },
  }
  const harness = await makeBase({ client: groupedClient })
  try {
    const response = await requestJson(harness.base, '/memories/reflect', { method: 'POST', body: { bank: 'b', query: 'q' } })
    assert.equal(response.status, 200)
    assert.equal(response.json.answer.abstained, true)
    assert.deepEqual(response.json.answer.basedOn.world, [{ id: null, type: null, text: 'World string' }])
    assert.equal(response.json.answer.basedOn.experience[0].text, 'Exp')
    assert.equal(response.json.answer.basedOn.observation.length, 0)
    assert.equal('directives' in response.json.answer.basedOn, false)
  } finally {
    await harness.close()
  }

  const emptyClient = { ...okClient, async reflect() { return { text: '', abstained: true, based_on: null } } }
  const harness2 = await makeBase({ client: emptyClient })
  try {
    const response = await requestJson(harness2.base, '/memories/reflect', { method: 'POST', body: { bank: 'b', query: 'q' } })
    assert.equal(response.json.answer.basedOn, null)
    assert.equal(response.json.answer.abstained, true)
  } finally {
    await harness2.close()
  }
})

test('pages tree and page routes expose stale state, prompt text and body safely', async () => {
  const harness = await makeBase()
  try {
    const tree = await requestJson(harness.base, '/pages/tree?bank=coding-agent::repo')
    assert.equal(tree.status, 200)
    assert.equal(tree.json.roots.length, 1)
    const root = tree.json.roots[0]
    assert.equal(root.children.length, 1)
    assert.equal(root.description.length, 4000)
    assert.equal(root.isStale, true)
    assert.equal(root.mentalModelId, 'mm-1')
    assert.equal(root.timestamp, '2026-12-29T00:00:00Z')
    assert.equal(root.children[0].childCount, 0)
    assert.equal('trigger' in root, false)
    assert.ok(!tree.text.includes('secret'))

    const page = await requestJson(harness.base, '/pages/page?bank=coding-agent::repo&id=kp-1')
    assert.equal(page.status, 200)
    assert.equal(page.json.page.id, 'kp-1')
    assert.equal(page.json.page.body, '# Heading\nBody')
    assert.equal(page.json.page.description, 'desc')
    assert.ok(page.json.page.markdown.includes('# Heading'))
    assert.equal('extra' in page.json.page, false)

    const missingId = await requestJson(harness.base, '/pages/page?bank=coding-agent::repo')
    assert.equal(missingId.status, 400)
  } finally {
    await harness.close()
  }
})

test('documents expose metadata, context, character counts and fact counts only', async () => {
  const harness = await makeBase()
  try {
    const docs = await requestJson(harness.base, '/documents?bank=coding-agent::repo&limit=5&offset=0&q=plugins')
    assert.equal(docs.status, 200)
    assert.equal(docs.json.items.length, 1)
    const doc = docs.json.items[0]
    assert.equal(doc.id, 'conversation:abc')
    assert.equal(doc.context, 'A conversation about plugins')
    assert.equal(doc.factCount, 34)
    assert.equal(doc.textLength, 4274)
    assert.equal(doc.updatedAt, '2026-12-29T15:53:24Z')
    assert.deepEqual(doc.tags, ['harness:dsh', 'source:chat'])
    assert.ok(!docs.text.includes('SECRET DOCUMENT TEXT'))
    assert.equal('original_text' in doc, false)
    assert.equal('retain_params' in doc, false)
    assert.equal('document_metadata' in doc, false)

    const invalidQ = await requestJson(harness.base, '/documents?bank=b&q=' + 'x'.repeat(300))
    assert.equal(invalidQ.status, 200)
  } finally {
    await harness.close()
  }
})

test('unknown routes, removed operations route and wrong methods are rejected', async () => {
  const harness = await makeBase()
  try {
    for (const path of ['/does-not-exist', '/operations', '/banks', '/pages/search']) {
      const response = await requestJson(harness.base, path)
      assert.equal(response.status, 404, path)
      assert.equal(response.json.error.code, 'not-found')
    }
    const postOverview = await requestJson(harness.base, '/overview', { method: 'POST', body: {} })
    assert.equal(postOverview.status, 405)
    assert.equal(postOverview.headers.get('allow'), 'GET')
    const postMemories = await requestJson(harness.base, '/memories', { method: 'POST', body: {} })
    assert.equal(postMemories.status, 405)
    assert.equal(postMemories.headers.get('allow'), 'GET')
    const getRecall = await requestJson(harness.base, '/memories/recall')
    assert.equal(getRecall.status, 405)
    assert.equal(getRecall.headers.get('allow'), 'POST')
  } finally {
    await harness.close()
  }
})

test('missing or invalid bank identifiers and page ids are rejected', async () => {
  const harness = await makeBase()
  try {
    for (const path of ['/timeseries', '/memories', '/pages/tree', '/documents', '/pages/page?bank=b']) {
      const response = await requestJson(harness.base, path)
      assert.equal(response.status, 400, path)
      assert.equal(response.json.error.code, 'bad-request')
    }
    for (const path of [
      '/memories?bank=..', '/timeseries?bank=.', '/documents?bank=%00bad',
      '/pages/page?bank=b&id=.', '/pages/page?bank=b&id=..', '/pages/page?bank=b&id=%01',
    ]) {
      const response = await requestJson(harness.base, path)
      assert.equal(response.status, 400, path)
      assert.equal(response.json.error.code, 'bad-request')
    }
    const nul = await requestJson(harness.base, '/context?workspace=' + encodeURIComponent('bad\0path'))
    assert.equal(nul.status, 400)
    const tooLong = await requestJson(harness.base, '/context?workspace=' + 'a'.repeat(5000))
    assert.equal(tooLong.status, 400)
    const tooLongBank = await requestJson(harness.base, '/memories?bank=' + 'b'.repeat(201))
    assert.equal(tooLongBank.status, 400)
  } finally {
    await harness.close()
  }
})

test('invalid JSON, non-object bodies and oversized payloads are rejected before Hindsight', async () => {
  const harness = await makeBase()
  try {
    const invalid = await fetch(harness.base + ROUTE_PREFIX + '/memories/recall', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{not json',
    })
    assert.equal(invalid.status, 400)
    assert.equal((await invalid.json()).error.code, 'invalid-json')

    const arrayBody = await requestJson(harness.base, '/memories/recall', { method: 'POST', body: ['not', 'object'] })
    assert.equal(arrayBody.status, 400)
    assert.equal(arrayBody.json.error.code, 'bad-request')

    const big = await fetch(harness.base + ROUTE_PREFIX + '/memories/recall', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ bank: 'b', query: 'x'.repeat(70000) }),
    })
    assert.equal(big.status, 413)
    assert.equal((await big.json()).error.code, 'payload-too-large')
    assert.equal(harness.calls.makeClient.length, 0)
  } finally {
    await harness.close()
  }
})

test('missing token context answers 503 without creating a client', async () => {
  const context = { ...BASE_CONTEXT, apiToken: null, configExists: false, disabled: true, disabledReason: 'missing-token', bankId: null }
  const harness = await makeBase({ context })
  try {
    const response = await requestJson(harness.base, '/overview')
    assert.equal(response.status, 503)
    assert.equal(response.json.error.code, 'missing-token')
    assert.equal(harness.calls.makeClient.length, 0)

    const contextResponse = await requestJson(harness.base, '/context')
    assert.equal(contextResponse.status, 200)
    assert.equal(contextResponse.json.context.tokenConfigured, false)
    assert.equal(contextResponse.json.context.disabledReason, 'missing-token')
  } finally {
    await harness.close()
  }
})

test('upstream auth, timeout, not-found, network and invalid-response errors map to stable codes', async () => {
  const cases = [
    [{ listBanks: async () => { throw new HindsightError('http', 'upstream said no', { status: 401 }) } }, '/overview', 502, 'auth'],
    [{ memoriesList: async () => { throw new HindsightError('http', 'forbidden', { status: 403 }) } }, '/memories?bank=b', 502, 'auth'],
    [{ memoriesList: async () => { throw new HindsightError('timeout', 'timed out') } }, '/memories?bank=b', 504, 'timeout'],
    [{ memoriesList: async () => { throw new HindsightError('network', 'offline') } }, '/memories?bank=b', 502, 'network'],
    [{ memoriesList: async () => { throw new HindsightError('invalid-response', 'bad json') } }, '/memories?bank=b', 502, 'invalid-response'],
    [{ page: async () => { throw new HindsightError('http', 'missing', { status: 404 }) } }, '/pages/page?bank=b&id=x', 404, 'not-found'],
    [{ documents: async () => { throw new HindsightError('http', 'boom', { status: 500 }) } }, '/documents?bank=b', 502, 'upstream-error'],
  ]
  for (const [override, path, status, code] of cases) {
    const harness = await makeBase({ client: { ...okClient, ...override } })
    try {
      const response = await requestJson(harness.base, path)
      assert.equal(response.status, status, path)
      assert.equal(response.json.error.code, code, path)
    } finally {
      await harness.close()
    }
  }
})

test('unexpected errors never leak the configured token or bearer headers', async () => {
  const leakyClient = {
    ...okClient,
    async listBanks() { throw new Error('boom with secret-token-value and Bearer abcdef') },
  }
  const harness = await makeBase({ client: leakyClient })
  try {
    const response = await requestJson(harness.base, '/overview')
    assert.equal(response.status, 500)
    assert.equal(response.json.error.code, 'error')
    assert.ok(!response.text.includes('secret-token-value'))
    assert.ok(!response.text.includes('abcdef'))
    assert.ok(response.text.includes('[redacted]'))
  } finally {
    await harness.close()
  }
})

test('workspace is forwarded to the context resolver from query and body', async () => {
  const harness = await makeBase()
  try {
    await requestJson(harness.base, '/context?workspace=' + encodeURIComponent('C:/Users/example/work/repo'))
    assert.equal(harness.calls.resolve[0].workspace, 'C:/Users/example/work/repo')
    await requestJson(harness.base, '/overview?workspace=' + encodeURIComponent('C:/work/two'))
    assert.equal(harness.calls.resolve.at(-1).workspace, 'C:/work/two')
    await requestJson(harness.base, '/memories/recall', { method: 'POST', body: { bank: 'b', query: 'q', workspace: 'D:/other' } })
    assert.equal(harness.calls.resolve.at(-1).workspace, 'D:/other')
    await requestJson(harness.base, '/memories?bank=b&workspace=' + encodeURIComponent('E:/three'))
    assert.equal(harness.calls.resolve.at(-1).workspace, 'E:/three')
  } finally {
    await harness.close()
  }
})

test('config-invalid and invalid-workspace map to stable statuses', async () => {
  const cases = [
    [new HindsightError('config-invalid', 'bad config'), 500, 'config-invalid'],
    [new HindsightError('invalid-workspace', 'bad workspace'), 400, 'bad-request'],
  ]
  for (const [error, status, code] of cases) {
    const handler = createRequestHandler({
      env: {}, home: 'C:/Users/example',
      resolveContext: async () => { throw error },
      makeClient: () => okClient,
    })
    const server = http.createServer(handler)
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
    const base = `http://127.0.0.1:${server.address().port}`
    try {
      const response = await requestJson(base, '/context')
      assert.equal(response.status, status)
      assert.equal(response.json.error.code, code)
    } finally {
      server.closeAllConnections?.()
      await new Promise((resolve) => server.close(resolve))
    }
  }
})

test('context sanitizes credentials and query data embedded in apiUrl', async () => {
  const context = { ...BASE_CONTEXT, apiUrl: 'https://user:pass@hindsight.example/base?api_key=query-secret#frag' }
  const harness = await makeBase({ context })
  try {
    const response = await requestJson(harness.base, '/context')
    assert.equal(response.status, 200)
    assert.equal(response.json.context.apiUrl, 'https://hindsight.example/base')
    assert.ok(!response.text.includes('pass'))
    assert.ok(!response.text.includes('query-secret'))
    assert.ok(!response.text.includes('frag'))
  } finally {
    await harness.close()
  }
})
