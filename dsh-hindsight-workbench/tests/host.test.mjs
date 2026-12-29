import test from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import { HindsightError } from '../hindsight.js'
import { ROUTE_PREFIX, createRequestHandler } from '../index.js'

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
        { bank_id: 'coding-agent::other', name: 'Other', fact_count: 3 },
        { bad: true },
      ],
    }
  },
  async stats(bank) {
    return {
      bank_id: bank,
      total_nodes: 261,
      total_documents: 2,
      total_observations: 181,
      nodes_by_fact_type: { observation: 181, experience: 70, world: 10 },
      pending_operations: 1,
      failed_operations: 2,
      nodes_extra: 'should not leak',
      original_text: 'SECRET DOCUMENT TEXT',
      last_memory_write_at: '2026-12-29T16:09:16Z',
      last_consolidated_at: '2026-12-29T16:09:16Z',
      pending_consolidation: 0,
      failed_consolidation: 0,
      paused_mental_models: 0,
    }
  },
  async pagesTree() {
    return {
      roots: [
        {
          id: 'kp-1', kind: 'page', name: 'Component map', description: 'x'.repeat(400), tags: ['knowledge:component'],
          children: [{ id: 'kp-2', kind: 'page', name: 'Child page', description: 'child', tags: [] }],
        },
      ],
    }
  },
  async pagesSearch(bank, query, options) {
    return { total: 2, results: [{ id: 'kp-1', name: 'Component map', snippet: 'snippet text', scores: { semantic: 0.9 } }], query, options }
  },
  async page() {
    return { id: 'kp-1', name: 'Component map', type: 'page', description: 'desc', tags: ['knowledge:component'], timestamp: '2026-12-29T00:00:00Z', markdown: '---\nid: kp-1\n---\n# Heading\nBody', body: '' }
  },
  async recall(bank, query, options) {
    return { results: [{ id: 'm1', type: 'observation', text: 'A recalled fact', tags: ['source:chat'], scores: { semantic: 0.81 }, document_id: 'doc-1', trace: 'hidden' }], trace: { secret: true }, options }
  },
  async reflect() {
    return { text: 'The answer.', abstained: false, based_on: { memories: [{ id: 'm1' }] }, trace: { internal: true } }
  },
  async documents() {
    return { total: 2, items: [{ id: 'conversation:abc', tags: ['harness:dsh', 'source:chat'], created_at: '2026-12-29T15:53:23Z', updated_at: '2026-12-29T15:53:24Z', memory_unit_count: 34, original_text: 'SECRET DOCUMENT TEXT' }] }
  },
  async operations() {
    return { total: 1, operations: [{ operation_id: 'op-1', status: 'completed', operation_type: 'retain', created_at: '2026-12-29T15:00:00Z', updated_at: '2026-12-29T15:01:00Z', error_message: null, task_payload: { secret: true } }] }
  },
}

async function requestJson(base, path, { method = 'GET', body } = {}) {
  const response = await fetch(base + ROUTE_PREFIX + path, {
    method,
    headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  })
  const text = await response.text()
  let json = null
  try {
    json = JSON.parse(text)
  } catch {}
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
  let base = ''
  const server = http.createServer(handler)
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  base = `http://127.0.0.1:${server.address().port}`
  return {
    base,
    calls,
    close: async () => {
      server.closeAllConnections?.()
      await new Promise((resolve) => server.close(resolve))
    },
  }
}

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

test('client receives resolved connection settings', async () => {
  const harness = await makeBase()
  try {
    const response = await requestJson(harness.base, '/banks?workspace=C:/work/repo')
    assert.equal(response.status, 200)
    assert.equal(harness.calls.makeClient.length, 1)
    assert.equal(harness.calls.makeClient[0].apiUrl, 'https://hindsight.example')
    assert.equal(harness.calls.makeClient[0].apiToken, 'secret-token-value')
    assert.deepEqual(harness.calls.makeClient[0].apiHeaders, { 'X-Design-Header': 'header-value' })
    assert.equal(response.json.banks.length, 2)
    assert.equal(response.json.banks[0].bankId, 'coding-agent::repo')
    assert.equal(response.json.banks[0].factCount, 261)
    assert.equal(response.json.resolvedBankId, 'coding-agent::repo')
    assert.ok(!response.text.includes('secret-token-value'))
  } finally {
    await harness.close()
  }
})

test('overview projects stats and counts pages', async () => {
  const harness = await makeBase()
  try {
    const response = await requestJson(harness.base, '/overview?bank=coding-agent::repo')
    assert.equal(response.status, 200)
    assert.equal(response.json.ok, true)
    assert.equal(response.json.pagesCount, 2)
    assert.equal(response.json.pagesAvailable, true)
    assert.equal(response.json.stats.totalNodes, 261)
    assert.equal(response.json.stats.totalObservations, 181)
    assert.equal(response.json.stats.failedOperations, 2)
    assert.equal('nodes_extra' in response.json.stats, false)
    assert.equal('original_text' in response.json.stats, false)
    assert.ok(!response.text.includes('SECRET DOCUMENT TEXT'))
  } finally {
    await harness.close()
  }
})

test('overview still succeeds when the pages tree fails', async () => {
  const client = {
    ...okClient,
    async pagesTree() {
      throw new HindsightError('timeout', 'timed out')
    },
  }
  const harness = await makeBase({ client })
  try {
    const response = await requestJson(harness.base, '/overview?bank=coding-agent::repo')
    assert.equal(response.status, 200)
    assert.equal(response.json.pagesCount, null)
    assert.equal(response.json.pagesAvailable, false)
    assert.equal(response.json.stats.totalNodes, 261)
  } finally {
    await harness.close()
  }
})

test('pages tree, search and page routes project safe payloads', async () => {
  const harness = await makeBase()
  try {
    const tree = await requestJson(harness.base, '/pages/tree?bank=coding-agent::repo')
    assert.equal(tree.status, 200)
    assert.equal(tree.json.roots.length, 1)
    assert.equal(tree.json.roots[0].children.length, 1)
    assert.equal(tree.json.roots[0].description.length, 240)
    assert.equal(tree.json.roots[0].children[0].childCount, 0)

    const search = await requestJson(harness.base, '/pages/search?bank=coding-agent::repo&q=component&limit=999')
    assert.equal(search.status, 200)
    assert.equal(search.json.total, 2)
    assert.equal(search.json.results[0].name, 'Component map')
    assert.equal(search.json.results[0].scores.semantic, 0.9)

    const invalid = await requestJson(harness.base, '/pages/search?bank=coding-agent::repo&q=')
    assert.equal(invalid.status, 400)
    assert.equal(invalid.json.error.code, 'bad-request')

    const page = await requestJson(harness.base, '/pages/page?bank=coding-agent::repo&id=kp-1')
    assert.equal(page.status, 200)
    assert.equal(page.json.page.id, 'kp-1')
    assert.ok(page.json.page.markdown.includes('# Heading'))
  } finally {
    await harness.close()
  }
})

test('recall is POST only, validates body and strips trace data', async () => {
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
    assert.equal(response.json.results.length, 1)
    assert.equal(response.json.results[0].text, 'A recalled fact')
    assert.equal(response.json.results[0].type, 'observation')
    assert.equal('trace' in response.json.results[0], false)
    assert.equal('trace' in response.json, false)
    assert.ok(!response.text.includes('hidden'))
  } finally {
    await harness.close()
  }
})

test('reflect returns answer and basedOn without internal trace', async () => {
  const harness = await makeBase()
  try {
    const response = await requestJson(harness.base, '/memories/reflect', {
      method: 'POST',
      body: { bank: 'coding-agent::repo', query: 'why', workspace: 'C:/work/repo' },
    })
    assert.equal(response.status, 200)
    assert.equal(response.json.answer.text, 'The answer.')
    assert.equal(response.json.answer.abstained, false)
    assert.deepEqual(response.json.answer.basedOn, { memories: [{ id: 'm1' }] })
    assert.ok(!response.text.includes('internal'))
  } finally {
    await harness.close()
  }
})

test('documents and operations expose metadata only', async () => {
  const harness = await makeBase()
  try {
    const docs = await requestJson(harness.base, '/documents?bank=coding-agent::repo&limit=5&offset=0')
    assert.equal(docs.status, 200)
    assert.equal(docs.json.items.length, 1)
    assert.equal(docs.json.items[0].factCount, 34)
    assert.deepEqual(docs.json.items[0].tags, ['harness:dsh', 'source:chat'])
    assert.ok(!docs.text.includes('SECRET DOCUMENT TEXT'))
    assert.equal('original_text' in docs.json.items[0], false)

    const ops = await requestJson(harness.base, '/operations?bank=coding-agent::repo')
    assert.equal(ops.status, 200)
    assert.equal(ops.json.operations[0].id, 'op-1')
    assert.equal(ops.json.operations[0].status, 'completed')
    assert.equal('task_payload' in ops.json.operations[0], false)
  } finally {
    await harness.close()
  }
})

test('missing bank id is rejected for bank routes', async () => {
  const harness = await makeBase()
  try {
    const response = await requestJson(harness.base, '/overview')
    assert.equal(response.status, 400)
    assert.equal(response.json.error.code, 'bad-request')
  } finally {
    await harness.close()
  }
})

test('unknown route and wrong method are rejected', async () => {
  const harness = await makeBase()
  try {
    const unknown = await requestJson(harness.base, '/does-not-exist')
    assert.equal(unknown.status, 404)
    const wrong = await requestJson(harness.base, '/overview?bank=b', { method: 'POST', body: {} })
    assert.equal(wrong.status, 405)
  } finally {
    await harness.close()
  }
})

test('invalid JSON body is rejected without calling Hindsight', async () => {
  const harness = await makeBase()
  try {
    const response = await fetch(harness.base + ROUTE_PREFIX + '/memories/recall', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{not json',
    })
    assert.equal(response.status, 400)
    const json = await response.json()
    assert.equal(json.error.code, 'invalid-json')
    assert.equal(harness.calls.makeClient.length, 0)
  } finally {
    await harness.close()
  }
})

test('missing token context answers 503 without credentials', async () => {
  const context = { ...BASE_CONTEXT, apiToken: null, configExists: false, disabled: true, disabledReason: 'missing-token', bankId: null }
  const harness = await makeBase({ context })
  try {
    const response = await requestJson(harness.base, '/banks')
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

test('upstream auth and timeout errors map to stable codes', async () => {
  const authClient = {
    ...okClient,
    async stats() {
      throw new HindsightError('http', 'upstream said no', { status: 401 })
    },
  }
  const harnessAuth = await makeBase({ client: authClient })
  try {
    const response = await requestJson(harnessAuth.base, '/overview?bank=b')
    assert.equal(response.status, 502)
    assert.equal(response.json.error.code, 'auth')
  } finally {
    await harnessAuth.close()
  }

  const timeoutClient = {
    ...okClient,
    async stats() {
      throw new HindsightError('timeout', 'timed out')
    },
  }
  const harnessTimeout = await makeBase({ client: timeoutClient })
  try {
    const response = await requestJson(harnessTimeout.base, '/overview?bank=b')
    assert.equal(response.status, 504)
    assert.equal(response.json.error.code, 'timeout')
  } finally {
    await harnessTimeout.close()
  }
})

test('unexpected errors never leak the configured token', async () => {
  const leakyClient = {
    ...okClient,
    async listBanks() {
      throw new Error('boom with secret-token-value and Bearer abcdef')
    },
  }
  const harness = await makeBase({ client: leakyClient })
  try {
    const response = await requestJson(harness.base, '/banks')
    assert.equal(response.status, 500)
    assert.equal(response.json.error.code, 'error')
    assert.ok(!response.text.includes('secret-token-value'))
    assert.ok(!response.text.includes('abcdef'))
    assert.ok(response.text.includes('[redacted]'))
  } finally {
    await harness.close()
  }
})

test('workspace is forwarded to the context resolver', async () => {
  const harness = await makeBase()
  try {
    await requestJson(harness.base, '/context?workspace=' + encodeURIComponent('C:/Users/example/work/repo'))
    assert.equal(harness.calls.resolve[0].workspace, 'C:/Users/example/work/repo')
    await requestJson(harness.base, '/memories/recall', { method: 'POST', body: { bank: 'b', query: 'q', workspace: 'D:/other' } })
    assert.equal(harness.calls.resolve.at(-1).workspace, 'D:/other')
  } finally {
    await harness.close()
  }
})

test('config invalid error maps to 500 config-invalid', async () => {
  const handler = createRequestHandler({
    env: {},
    home: 'C:/Users/example',
    resolveContext: async () => {
      throw new HindsightError('config-invalid', 'bad config')
    },
    makeClient: () => okClient,
  })
  const server = http.createServer(handler)
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  const base = `http://127.0.0.1:${server.address().port}`
  try {
    const response = await requestJson(base, '/context')
    assert.equal(response.status, 500)
    assert.equal(response.json.error.code, 'config-invalid')
  } finally {
    server.closeAllConnections?.()
    await new Promise((resolve) => server.close(resolve))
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

test('dot-segment identifiers, control characters and overlong workspaces are rejected', async () => {
  const harness = await makeBase()
  try {
    for (const path of ['/overview?bank=..', '/pages/page?bank=b&id=.', '/pages/page?bank=b&id=..']) {
      const response = await requestJson(harness.base, path)
      assert.equal(response.status, 400, path)
      assert.equal(response.json.error.code, 'bad-request')
    }
    const nul = await requestJson(harness.base, '/context?workspace=' + encodeURIComponent('bad\0path'))
    assert.equal(nul.status, 400)
    const tooLong = await requestJson(harness.base, '/context?workspace=' + 'a'.repeat(5000))
    assert.equal(tooLong.status, 400)
  } finally {
    await harness.close()
  }
})

test('invalid-workspace from the resolver maps to 400 and body over 64 KiB maps to 413', async () => {
  const handler = createRequestHandler({
    env: {},
    home: 'C:/Users/example',
    resolveContext: async () => {
      throw new HindsightError('invalid-workspace', 'bad workspace')
    },
    makeClient: () => okClient,
  })
  const server = http.createServer(handler)
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  const base = `http://127.0.0.1:${server.address().port}`
  try {
    const invalid = await requestJson(base, '/context?workspace=x')
    assert.equal(invalid.status, 400)
    assert.equal(invalid.json.error.code, 'bad-request')
  } finally {
    server.closeAllConnections?.()
    await new Promise((resolve) => server.close(resolve))
  }

  const harness = await makeBase()
  try {
    const big = await fetch(harness.base + ROUTE_PREFIX + '/memories/recall', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ bank: 'b', query: 'x'.repeat(70000) }),
    })
    assert.equal(big.status, 413)
    const json = await big.json()
    assert.equal(json.error.code, 'payload-too-large')
    assert.equal(harness.calls.makeClient.length, 0)
  } finally {
    await harness.close()
  }
})
