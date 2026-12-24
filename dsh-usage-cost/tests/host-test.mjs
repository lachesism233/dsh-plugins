// Host-level tests: initial scan, inherited-prefix exclusion, live buffering/dedup,
// range queries, authenticated route shape, and manual refresh rescanning.
import fs from 'node:fs'
import { apply, inject, SNAPSHOT_ROUTE } from '../index.js'
import { costNanoFor } from '../ledger.js'
import { createPricingService, parseDeepSeekPricingMarkdown, parseModelsDevCatalog } from '../pricing.js'

let failures = 0
let checks = 0
function check(name, cond, detail = '') {
  checks++
  if (!cond) { failures++; console.log('FAIL', name, detail ? ':: ' + detail : '') }
}
function eq(name, actual, expected) {
  check(name + ' [' + JSON.stringify(actual) + ']', Object.is(actual, expected), 'expected ' + JSON.stringify(expected))
}
const now = Date.now()
const hours = (n) => now - n * 3600 * 1000
const days = (n) => now - n * 24 * 3600 * 1000
const msg = (seq, time, turn, step, provider, model, usage) => ({
  type: 'assistant/message', seq, time,
  data: { turn, step, message: { source: { provider, model } }, usage },
})
const pricingFixture = fs.readFileSync(new URL('./fixtures/deepseek-pricing.md', import.meta.url), 'utf8')
const priceBook = parseDeepSeekPricingMarkdown(pricingFixture, { fetchedAt: now })

function makePricing(initial = {}) {
  let fetchCalls = 0
  let failing = Boolean(initial.failing)
  let payload = initial.payload || pricingFixture
  const pricing = createPricingService({
    cachePath: null,
    logger: { warn() {} },
    fetchImpl: async () => {
      fetchCalls++
      if (failing) throw new Error('simulated pricing network failure')
      return {
        ok: true, status: 200, headers: { get: () => null },
        async text() { return payload },
      }
    },
  })
  return {
    pricing,
    fetchCalls: () => fetchCalls,
    setFailing(value) { failing = Boolean(value) },
    setPayload(value) { payload = value },
  }
}

function makeCatalog(initial = {}) {
  let catalog = initial.catalog || null
  let calls = 0
  let failing = Boolean(initial.failing)
  let error = null
  const service = {
    async ensureFresh() {
      calls += 1
      if (failing) {
        error = 'simulated catalog network failure'
        throw new Error(error)
      }
      error = null
      return service.getState()
    },
    getState() {
      return {
        catalog, status: catalog ? 'fresh' : 'unavailable', error,
        errorAt: error ? now : null, ttlMs: 24 * 60 * 60 * 1000, fetching: false,
      }
    },
    dispose() {},
  }
  return {
    catalog: service,
    calls: () => calls,
    setCatalog(value) { catalog = value },
    setFailing(value) { failing = Boolean(value) },
  }
}

function makeFx(initial = {}) {
  let rateBook = initial.rateBook || null
  let calls = 0
  let error = initial.error || null
  const service = {
    async ensureFresh() {
      calls += 1
      return service.getState()
    },
    getState() {
      return {
        rateBook,
        status: !rateBook ? 'unavailable' : now < rateBook.expiresAt ? 'fresh' : 'stale',
        error,
        errorAt: error ? now : null,
        ttlMs: 6 * 60 * 60 * 1000,
        fetching: false,
      }
    },
    dispose() {},
  }
  return {
    service,
    calls: () => calls,
    setRateBook(value) { rateBook = value },
    setError(value) { error = value },
  }
}

function applyHost(c, pricing = makePricing().pricing, catalog = makeCatalog().catalog) {
  apply(c.ctx, { pricing, catalog, usdCnyRate: 7.2 })
}

function makeContext(entries) {
  const corpus = new Map(entries.map((e) => [e.header.id, e]))
  const state = {
    route: null, listener: null, effects: 0, reads: new Map(), failReads: new Set(),
    listError: null, readGate: null,
  }
  const ctx = {
    webServer: { register(route) { state.route = route; return () => { state.route = null } } },
    on(name, fn) {
      if (name !== 'session/event') throw new Error('unexpected event ' + name)
      state.listener = fn
      return () => { state.listener = null }
    },
    effect(fn) { state.effects++; return fn() },
    sessionQuery: {
      async listSessions() {
        if (state.listError) throw state.listError
        return [...corpus.values()].map((entry) => ({ header: entry.header, live: false, persisted: true }))
      },
      async readSession(id) {
        state.reads.set(id, (state.reads.get(id) || 0) + 1)
        if (state.readGate) await state.readGate(id)
        if (state.failReads.has(id)) throw new Error('simulated read failure: ' + id)
        const entry = corpus.get(id)
        if (!entry) throw new Error('missing session: ' + id)
        return { session: entry.header, events: entry.events, inheritedEventCount: entry.inheritedEventCount || 0 }
      },
    },
  }
  async function call(method, url = '/') {
    let status = 0
    let headers = {}
    let body = ''
    const res = {
      writeHead(s, h) { status = s; headers = h || {} },
      end(chunk) { if (chunk !== undefined) body += chunk },
    }
    await state.route.handler({ method, url }, res)
    return { status, headers, body }
  }
  async function getJson(range = 'all', refresh = false) {
    const r = await call('GET', SNAPSHOT_ROUTE + '?range=' + range + (refresh ? '&refresh=1' : ''))
    return { ...r, json: r.body ? JSON.parse(r.body) : null }
  }
  return { ctx, state, corpus, call, getJson }
}

function day(offset) {
  return dayKey(now - offset * 24 * 3600 * 1000)
}
function dayKey(ms) {
  return new Date(ms + 8 * 3600 * 1000).toISOString().slice(0, 10)
}

const flash = 'deepseek-v4.1-flash'
const baseEntries = () => [
  {
    header: { id: 'session-a', createdAt: days(20), cwd: 'C:\\work\\alpha', origin: undefined, isSeeded: false, version: 4 },
    events: [
      { type: 'model/selection', seq: 0, time: hours(240), data: { provider: 'opencode-go', model: flash } },
      { type: 'session/title', seq: 1, time: hours(240), data: { title: 'Alpha work', source: { kind: 'user' } } },
      msg(2, days(10), 1, 1, 'opencode-go', flash, { inputTokens: 1000000, outputTokens: 500000 }),
      msg(3, days(1), 2, 1, 'opencode-go', flash, { inputTokens: 500000, outputTokens: 100000, cacheReadTokens: 200000 }),
    ],
  },
  {
    header: { id: 'session-b', createdAt: days(2), cwd: 'C:\\work\\beta', origin: 'subagent', delegationDepth: 1, isSeeded: false, version: 4 },
    events: [
      { type: 'session/title', seq: 0, time: days(2), data: { title: 'Beta helper', source: { kind: 'fallback' } } },
      msg(1, days(2), 1, 1, 'opencode-go', flash, { inputTokens: 100000, outputTokens: 50000 }),
    ],
  },
  {
    header: { id: 'session-child', createdAt: days(2), cwd: 'C:\\work\\beta', origin: 'subagent', delegationDepth: 1, parentSession: 'session-a', isSeeded: true, version: 4 },
    inheritedEventCount: 2,
    events: [
      { type: 'session/title', seq: 0, time: days(3), data: { title: 'Inherited title', source: { kind: 'user' } } },
      msg(1, days(3), 1, 1, 'opencode-go', flash, { inputTokens: 9000000, outputTokens: 9000000 }),
      { type: 'session/title', seq: 2, time: days(2), data: { title: 'Owned child', source: { kind: 'user' } } },
      msg(3, days(2), 1, 1, 'opencode-go', flash, { inputTokens: 200000, outputTokens: 100000 }),
    ],
  },
]

// baseline scan
{
  const c = makeContext(baseEntries())
  const price = makePricing()
  check('inject declares webServer + sessionQuery', Array.isArray(inject) && inject.includes('webServer') && inject.includes('sessionQuery'))
  applyHost(c, price.pricing)
  await Promise.resolve()
  check('route and pricing disposal effects registered', c.state.effects === 2)
  check('exact snapshot route registered', c.state.route && c.state.route.path === SNAPSHOT_ROUTE && c.state.route.kind === 'exact')
  check('route keeps default authenticated policy', c.state.route && c.state.route.auth === undefined)
  check('session/event listener registered', typeof c.state.listener === 'function')

  const res = await c.getJson('all')
  eq('GET status', res.status, 200)
  check('content type json', String(res.headers['Content-Type']).includes('application/json'))
  eq('cache-control no-store', res.headers['Cache-Control'], 'no-store')
  eq('content-length matches body', Number(res.headers['Content-Length']), Buffer.byteLength(res.body))
  const snap = res.json
  check('snapshot ok', snap.ok === true)
  eq('snapshot version', snap.snapshotVersion, 5)
  eq('scanned all sessions', snap.scannedSessions, 3)
  eq('counted sessions', snap.stats.sessions, 3)
  eq('incomplete false', snap.incomplete, false)
  eq('failed sessions 0', snap.failedSessions, 0)
  eq('all token total excludes inherited prefix', snap.stats.tokens.totalTokens, 2_750_000)
  eq('inherited 9M+9M excluded', snap.sessions.find((s) => s.id === 'session-child').tokens.totalTokens, 300000)
  check('child flagged inheritedExcluded', snap.sessions.find((s) => s.id === 'session-child').inheritedExcluded === true)
  check('parent not flagged', snap.sessions.find((s) => s.id === 'session-a').inheritedExcluded === false)
  eq('child title comes from owned title event', snap.sessions.find((s) => s.id === 'session-child').title, 'Owned child')
  eq('normal title retained', snap.sessions.find((s) => s.id === 'session-a').title, 'Alpha work')
  eq('cwd metadata captured', snap.sessions.find((s) => s.id === 'session-a').cwd, 'C:\\work\\alpha')
  eq('subagent origin captured', snap.sessions.find((s) => s.id === 'session-b').origin, 'subagent')
  eq('origin aggregate includes user + subagent', snap.origins.map((o) => o.origin).sort().join(','), 'subagent,user')
  eq('model aggregate', snap.models.length, 1)
  eq('model name', snap.models[0].model, flash)
  eq('provider captured via model/selection', snap.models[0].provider, 'opencode-go')
  eq('workspace alpha + beta', snap.workspaces.map((w) => w.name).sort().join(','), 'alpha,beta')
  eq('filter request budget: three sessions read once', [...c.state.reads.values()].reduce((a, b) => a + b, 0), 3)

  const week = (await c.getJson('7d')).json
  const month = (await c.getJson('30d')).json
  eq('7d excludes 10-day-old sample', week.stats.tokens.totalTokens, snap.stats.tokens.totalTokens - 1500000)
  eq('30d includes 10-day-old sample', month.stats.tokens.totalTokens, snap.stats.tokens.totalTokens)
  eq('7d sessions still 3 (a has recent usage)', week.stats.sessions, 3)
  eq('7d days length', week.days.length, 7)
  eq('30d days length', month.days.length, 30)
  eq('all range id', snap.range.id, 'all')
  eq('7d range id', week.range.id, '7d')
  check('7d cost < all cost', week.stats.costNano < snap.stats.costNano)
  check('snapshot includes fetched official pricing', snap.pricing && snap.pricing.status === 'fresh' && snap.pricing.models.map((m) => m.id).join(',') === 'deepseek-flash,deepseek-v4-pro')
  eq('pricing fetched once for initial and subsequent ranges', price.fetchCalls(), 1)
  eq('snapshot pricing checked date', snap.pricing.checkedAt, dayKey(now))
  check('snapshot pricing has fetched/expiry times', Number.isFinite(snap.pricing.fetchedAt) && snap.pricing.expiresAt - snap.pricing.fetchedAt === 6 * 60 * 60 * 1000)
  eq('official model names resolved for observed usage', snap.models[0].pricingModel, 'deepseek-flash')
  eq('priced usage has no unpriced calls', snap.stats.unpricedRequests, 0)
  check('sparse hour buckets present for all range', snap.hours.length > 0)
  eq('sparse hours sum tokens equals stats', snap.hours.reduce((s, h) => s + h.tokens, 0), snap.stats.tokens.totalTokens)
  eq('sparse hours sum requests equals stats', snap.hours.reduce((s, h) => s + h.requests, 0), snap.stats.requests)
  check('sparse hours are ascending', snap.hours.every((h, i) => i === 0 || snap.hours[i - 1].time < h.time))
  eq('minute buckets omitted outside today range', snap.minutes.length, 0)
  check('snapshot day labels use Beijing date', snap.days.at(-1).date === dayKey(now) || snap.days.at(-1).date === day(0))

  const head = await c.call('HEAD', SNAPSHOT_ROUTE)
  eq('HEAD status', head.status, 200)
  eq('HEAD empty body', head.body, '')
  check('HEAD content-length present', Number(head.headers['Content-Length']) > 0)
  const post = await c.call('POST', SNAPSHOT_ROUTE)
  eq('POST rejected 405', post.status, 405)
  eq('405 Allow header', post.headers.Allow, 'GET, HEAD')
  const bad = await c.getJson('1y')
  eq('invalid range 400', bad.status, 400)
eq('invalid range error code', bad.json.error, 'invalid-range')
eq('invalid range allowed list', bad.json.allowed.join(','), 'all,30d,7d,24h,today')
const badView = await c.call('GET', SNAPSHOT_ROUTE + '?range=all&view=everything')
eq('invalid view 400', badView.status, 400)
eq('invalid view error code', JSON.parse(badView.body).error, 'invalid-view')
const badgeRes = await c.call('GET', SNAPSHOT_ROUTE + '?range=all&view=badge')
const badge = JSON.parse(badgeRes.body)
eq('badge view status', badgeRes.status, 200)
eq('badge view marks compact payload', badge.compact, true)
eq('badge view stats match full snapshot', JSON.stringify(badge.stats), JSON.stringify(snap.stats))
eq('badge view days match full snapshot', JSON.stringify(badge.days), JSON.stringify(snap.days))
check('badge view omits heavy arrays', ['sessions', 'models', 'workspaces', 'origins', 'heatmap', 'hours', 'minutes'].every((key) => !(key in badge)))
check('badge response is smaller than full snapshot', Number(badgeRes.headers['Content-Length']) < Number(res.headers['Content-Length']), `${badgeRes.headers['Content-Length']} vs ${res.headers['Content-Length']}`)
const badgeHead = await c.call('HEAD', SNAPSHOT_ROUTE + '?range=all&view=badge')
eq('HEAD badge view status', badgeHead.status, 200)
eq('HEAD badge view empty body', badgeHead.body, '')

  const liveHeader = { id: 'session-live', createdAt: now, cwd: 'C:\\live', origin: 'user', version: 4 }
  const liveEvents = [
    { type: 'session/title', seq: 0, time: hours(1), data: { title: 'Live session', source: { kind: 'user' } } },
    msg(1, hours(1), 1, 1, 'opencode-go', flash, { inputTokens: 7000, outputTokens: 3000 }),
  ]
  c.corpus.set('session-live', { header: liveHeader, events: liveEvents })
  c.state.listener({ id: 'session-live', header: liveHeader }, liveEvents[0])
  c.state.listener({ id: 'session-live', header: liveHeader }, liveEvents[1])
  const afterLive = (await c.getJson('all')).json
  eq('live new session added', afterLive.scannedSessions, 4)
  eq('live session present', afterLive.sessions.some((s) => s.id === 'session-live'), true)
  eq('live session title', afterLive.sessions.find((s) => s.id === 'session-live').title, 'Live session')
  eq('live session cwd', afterLive.sessions.find((s) => s.id === 'session-live').cwd, 'C:\\live')
  eq('live tokens added', afterLive.stats.tokens.totalTokens, snap.stats.tokens.totalTokens + 10000)
  c.state.listener({ id: 'session-live', header: liveHeader }, msg(1, hours(1), 1, 1, 'opencode-go', flash, { inputTokens: 7000, outputTokens: 3000 }))
  const afterDup = (await c.getJson('all')).json
  eq('duplicate live seq ignored', afterDup.stats.tokens.totalTokens, afterLive.stats.tokens.totalTokens)

  const extra = {
    header: { id: 'session-external', createdAt: now, cwd: 'C:\\external', origin: 'user', version: 4 },
    events: [{ type: 'session/title', seq: 0, time: hours(2), data: { title: 'Other process', source: { kind: 'user' } } }, msg(1, hours(2), 1, 1, 'opencode-go', flash, { inputTokens: 2000, outputTokens: 1000 })],
  }
  c.corpus.set(extra.header.id, extra)
  c.corpus.get('session-a').events.push(msg(4, hours(1), 3, 1, 'opencode-go', flash, { inputTokens: 1000, outputTokens: 500 }))
  c.corpus.delete('session-b')
  const refreshed = (await c.getJson('all', true)).json
  check('refresh discovers external session', refreshed.sessions.some((s) => s.id === 'session-external'))
  check('refresh removes non-live deleted session', !refreshed.sessions.some((s) => s.id === 'session-b'))
  check('refresh keeps a current live session reported by listSessions', refreshed.sessions.some((s) => s.id === 'session-live'))
  eq('refresh scanned count after delete/add', refreshed.scannedSessions, 4)
  eq('refresh picks up appended external event', refreshed.sessions.find((s) => s.id === 'session-a').tokens.totalTokens, 1000000 + 500000 + 500000 + 100000 + 200000 + 1000 + 500)
  eq('full rebuild reads the live session through live-preferred readSession', c.state.reads.get('session-live') || 0, 1)
  check('refresh re-reads historical sessions', (c.state.reads.get('session-a') || 0) >= 2)

  liveEvents.push(msg(2, hours(0.5), 2, 1, 'opencode-go', flash, { inputTokens: 1000, outputTokens: 500 }))
  c.state.listener({ id: 'session-live', header: liveHeader }, liveEvents[2])
  const liveClosed = (await c.getJson('all', true)).json
  eq('closed live session is re-read from the corpus on refresh', liveClosed.sessions.find((s) => s.id === 'session-live').tokens.totalTokens, 10000 + 1500)
  c.corpus.delete('session-live')
  const liveDeleted = (await c.getJson('all', true)).json
  check('session removed from corpus disappears even after live events', !liveDeleted.sessions.some((s) => s.id === 'session-live'))
  eq('scanned count updates after removal', liveDeleted.scannedSessions, 3)
}

// partial failure and failed list
{
  const entries = baseEntries()
  const c = makeContext(entries)
  c.state.failReads.add('session-b')
  applyHost(c)
  const snap = (await c.getJson('all')).json
  eq('partial failure still returns ok', snap.ok, true)
  eq('partial failure incomplete flag', snap.incomplete, true)
  eq('partial failure failed count', snap.failedSessions, 1)
  eq('partial failure scanned excludes unreadable', snap.scannedSessions, 2)
  check('partial failure keeps readable sessions', snap.sessions.length === 2)
  c.state.failReads.delete('session-b')
  const fixed = (await c.getJson('all', true)).json
  eq('recovered refresh clears incomplete', fixed.incomplete, false)
  eq('recovered refresh includes session', fixed.stats.sessions, 3)
}
{
  const c = makeContext(baseEntries())
  c.state.listError = new Error('listing unavailable')
  applyHost(c)
  const snap = (await c.getJson('all')).json
  eq('list failure returns ok + incomplete', snap.incomplete, true)
  eq('list failure no counted sessions', snap.stats.sessions, 0)
  eq('list failure scannedSessions 0', snap.scannedSessions, 0)
  eq('list failure failedSessions reports scan', snap.failedSessions, 1)
  c.state.listError = null
  const fixed = (await c.getJson('all', true)).json
  eq('refresh after list failure recovers', fixed.incomplete, false)
  eq('refresh after list failure finds sessions', fixed.stats.sessions, 3)
}

// A failed initial read plus a live event must not leave a permanently partial ledger:
// the next successful refresh rebuilds it in full and clears the warning.
{
  const entries = baseEntries()
  const c = makeContext(entries)
  c.state.failReads.add('session-a')
  applyHost(c)
  const initial = (await c.getJson('all')).json
  eq('initial partial scan has warning', initial.incomplete, true)
  eq('unreadable session is absent from initial snapshot', initial.sessions.some((s) => s.id === 'session-a'), false)
  const late = msg(4, hours(1), 3, 1, 'opencode-go', flash, { inputTokens: 1234, outputTokens: 4321 })
  c.corpus.get('session-a').events.push(late)
  c.state.listener({ id: 'session-a', header: baseEntries()[0].header }, late)
  const partial = (await c.getJson('all')).json
  check('live event creates a partial ledger while prior read failure is unresolved', partial.sessions.some((s) => s.id === 'session-a'))
  eq('partial ledger shows warning', partial.incomplete, true)
  c.state.failReads.delete('session-a')
  const fixed = (await c.getJson('all', true)).json
  eq('successful refresh clears partial-read warning', fixed.incomplete, false)
  eq('refresh replaces partial live ledger with complete log including prefix usage', fixed.sessions.find((s) => s.id === 'session-a').tokens.totalTokens, 2300000 + 1234 + 4321)
}

// buffered live events during a slow initial scan
{
  const c = makeContext(baseEntries())
  let release
  const gate = new Promise((resolve) => { release = resolve })
  c.state.readGate = async (id) => { if (id === 'session-a') await gate }
  applyHost(c)
  await Promise.resolve()
  await Promise.resolve()
  const liveEvent = msg(4, days(1) + 1000, 3, 1, 'opencode-go', flash, { inputTokens: 111111, outputTokens: 222222 })
  c.state.listener({ id: 'session-a', header: baseEntries()[0].header }, liveEvent)
  c.state.listener({ id: 'session-a', header: baseEntries()[0].header }, liveEvent)
  release()
  const snap = (await c.getJson('all')).json
  const a = snap.sessions.find((s) => s.id === 'session-a')
  eq('buffered live event added once after initial snapshot', a.tokens.totalTokens, 2_300_000 + 111_111 + 222_222)
  eq('buffered duplicate seq falls out once', a.requests, 3)
}

// A forked child inherits title/model metadata but not the parent's billed usage.
{
  const events = [
    { type: 'request/header', seq: 0, time: hours(3), data: { header: { config: { provider: 'inherited-provider', model: 'deepseek-v4-pro' } } } },
    { type: 'session/title', seq: 1, time: hours(3), data: { title: 'Inherited title', source: { kind: 'user' } } },
    msg(2, hours(3), 1, 1, 'inherited-provider', 'deepseek-v4-pro', { inputTokens: 9000000, outputTokens: 9000000 }),
    { type: 'assistant/attempt', seq: 3, time: hours(1), data: { turn: 1, step: 1, stream: [{ type: 'chunk', chunk: { type: 'usage', usage: { inputTokens: 1000, outputTokens: 1000 } } }] } },
  ]
  const c = makeContext([{
    header: { id: 'session-fork-meta', createdAt: days(2), cwd: 'C:\\work\\fork', origin: 'subagent', parentSession: 'session-a', isSeeded: true, version: 4 },
    inheritedEventCount: 3,
    events,
  }])
  applyHost(c)
  const snap = (await c.getJson('all')).json
  const child = snap.sessions.find((s) => s.id === 'session-fork-meta')
  check('forked child exists', Boolean(child))
  eq('inherited title is retained when child never renames', child.title, 'Inherited title')
  eq('inherited route is retained when child has no own header', child.model, 'deepseek-v4-pro')
  eq('inherited provider is retained', child.provider, 'inherited-provider')
eq('inherited route resolves to official pro pricing', snap.models[0].pricingModel, 'deepseek-v4-pro')
  eq('inherited usage is excluded from child tokens', child.tokens.totalTokens, 2000)
eq('first owned attempt is priced with inherited Pro rates', child.costNano, costNanoFor('deepseek-v4-pro', { input: 1000, read: 0, write: 0, output: 1000 }, hours(1), priceBook))
  check('child marked inheritedExcluded', child.inheritedExcluded === true)
}

// Today range only counts samples from the current Beijing calendar day.
{
  const todaySampleTime = now - 1000
  const c = makeContext([
    {
      header: { id: 'session-today', createdAt: days(3), cwd: 'C:\\work\\today', origin: 'user', version: 4 },
      events: [
        { type: 'session/title', seq: 0, time: todaySampleTime, data: { title: 'Today work', source: { kind: 'user' } } },
        msg(1, days(1), 1, 1, 'opencode-go', flash, { inputTokens: 5000, outputTokens: 500 }),
        msg(2, todaySampleTime, 2, 1, 'opencode-go', flash, { inputTokens: 1000, outputTokens: 100 }),
      ],
    },
    {
      header: { id: 'session-older', createdAt: days(45), cwd: 'C:\\work\\old', origin: 'user', version: 4 },
      events: [msg(0, days(40), 1, 1, 'opencode-go', flash, { inputTokens: 7000, outputTokens: 700 })],
    },
  ])
  applyHost(c)
  const today = (await c.getJson('today')).json
  eq('today range id', today.range.id, 'today')
  eq('today window is one Beijing date', today.range.startDate + '..' + today.range.endDate, day(0) + '..' + day(0))
  eq('today range requests', today.stats.requests, 1)
  eq('today range sessions', today.stats.sessions, 1)
  eq('today range tokens', today.stats.tokens.totalTokens, 1100)
eq('today range cost', today.stats.costNano, costNanoFor(flash, { input: 1000, read: 0, write: 0, output: 100 }, todaySampleTime, priceBook))
  eq('today range days length', today.days.length, 1)
  eq('today range single day date', today.days[0].date, day(0))
  eq('today range day tokens', today.days[0].tokens, today.stats.tokens.totalTokens)
  eq('today model sum', today.models.reduce((s, m) => s + m.costNano, 0), today.stats.costNano)
  eq('today origin sum', today.origins.reduce((s, o) => s + o.costNano, 0), today.stats.costNano)
  const todayHour = new Date(todaySampleTime + 8 * 60 * 60 * 1000).getUTCHours()
  const todayHourStart = Math.floor(todaySampleTime / 3600000) * 3600000
  const todayMinuteStart = Math.floor(todaySampleTime / 60000) * 60000
  eq('today sparse hours length', today.hours.length, 1)
  eq('today sparse hour time', today.hours[0].time, todayHourStart)
  eq('today sparse hour requests', today.hours[0].requests, 1)
  eq('today sparse hour tokens', today.hours[0].tokens, 1100)
  eq('today sparse hour cost', today.hours[0].costNano, today.stats.costNano)
  eq('today sparse hours sum requests equals today stats', today.hours.reduce((s, h) => s + h.requests, 0), today.stats.requests)
  eq('today sparse minutes length', today.minutes.length, 1)
  eq('today sparse minute time', today.minutes[0].time, todayMinuteStart)
  eq('today sparse minute tokens', today.minutes[0].tokens, 1100)
  eq('today sample hour matches Beijing clock', new Date(today.hours[0].time + 8 * 3600000).getUTCHours(), todayHour)
  const week = (await c.getJson('7d')).json
  eq('7d includes yesterday plus today only', week.stats.tokens.totalTokens, 1100 + 5500)
  eq('7d has more requests than today', week.stats.requests, 2)
  const all = (await c.getJson('all')).json
  eq('all also includes older session', all.stats.tokens.totalTokens, 1100 + 5500 + 7700)
}

// Rolling 24h range: includes samples within now-24h..now, even across midnight.
{
  const recentTime = hours(12)
  const tooOldTime = hours(25)
  const c = makeContext([
    {
      header: { id: 'session-rolling', createdAt: days(3), cwd: 'C:\\work\\rolling', origin: 'user', version: 4 },
      events: [
        { type: 'session/title', seq: 0, time: recentTime, data: { title: 'Rolling 24h', source: { kind: 'user' } } },
        msg(1, tooOldTime, 1, 1, 'opencode-go', flash, { inputTokens: 9000, outputTokens: 900 }),
        msg(2, recentTime, 2, 1, 'opencode-go', flash, { inputTokens: 2000, outputTokens: 200 }),
      ],
    },
  ])
  applyHost(c)
  const rolling = (await c.getJson('24h')).json
  eq('24h range id', rolling.range.id, '24h')
  eq('24h range duration is exactly 24h', rolling.range.endAt - rolling.range.startAt, 24 * 60 * 60 * 1000)
  check('24h range end is near request time', rolling.range.endAt >= now && rolling.range.endAt <= Date.now())
  eq('24h range requests only inside rolling window', rolling.stats.requests, 1)
  eq('24h range sessions', rolling.stats.sessions, 1)
  eq('24h range tokens only inside rolling window', rolling.stats.tokens.totalTokens, 2200)
  eq('24h range cost', rolling.stats.costNano, costNanoFor(flash, { input: 2000, read: 0, write: 0, output: 200 }, recentTime, priceBook))
  eq('24h range days span two Beijing dates', rolling.days.length, 2)
  eq('24h range days sum tokens', rolling.days.reduce((s, d) => s + d.tokens, 0), rolling.stats.tokens.totalTokens)
  eq('24h range hours sum tokens', rolling.hours.reduce((s, h) => s + h.tokens, 0), rolling.stats.tokens.totalTokens)
  eq('24h range minutes sum tokens', rolling.minutes.reduce((s, m) => s + m.tokens, 0), rolling.stats.tokens.totalTokens)
  eq('24h range minute buckets populated', rolling.minutes.length, 1)
  eq('24h range minute bucket tokens', rolling.minutes[0].tokens, 2200)
  check('24h range minute bucket time is minute aligned', rolling.minutes[0].time % 60000 === 0)
}

// Manual refresh re-fetches official prices; changed rates reprice the rebuilt ledgers.
{
  const c = makeContext(baseEntries())
  const price = makePricing()
  applyHost(c, price.pricing)
  const first = (await c.getJson('all')).json
  eq('initial snapshot fetches official prices once', price.fetchCalls(), 1)
  eq('first snapshot uses flash official column', first.models[0].pricingModel, 'deepseek-flash')
  const oldPeak = '| 价格(2) | 百万tokens输入 / （缓存未命中） | 高峰时段 | 2元 | 9.0元 |'
  const oldOffPeak = '| 价格(2) | 百万tokens输入 / （缓存未命中） | 空闲时段 | 1元 | 4.5元 |'
  check('fixture rows present for price change', pricingFixture.includes(oldPeak) && pricingFixture.includes(oldOffPeak))
  price.setPayload(
    pricingFixture
      .replace(oldPeak, '| 价格(2) | 百万tokens输入 / （缓存未命中） | 高峰时段 | 3元 | 9.0元 |')
      .replace(oldOffPeak, '| 价格(2) | 百万tokens输入 / （缓存未命中） | 空闲时段 | 2元 | 4.5元 |'),
  )
  const refreshed = (await c.getJson('all', true)).json
  eq('manual refresh re-fetches official prices', price.fetchCalls(), 2)
  check('changed official input prices reprice ledger totals', refreshed.stats.costNano > first.stats.costNano, `${first.stats.costNano} -> ${refreshed.stats.costNano}`)
  eq('manual refresh pricing remains fresh', refreshed.pricing.status, 'fresh')
  const unchanged = (await c.getJson('all')).json
  eq('normal request reuses fresh price cache', price.fetchCalls(), 2)
  eq('cached refresh keeps repriced totals', unchanged.stats.costNano, refreshed.stats.costNano)

  price.setFailing(true)
  const failed = (await c.getJson('all', true)).json
  eq('failed manual price refresh still attempts fetch', price.fetchCalls(), 3)
  eq('failed manual refresh keeps price book usable', failed.pricing.status, 'fresh')
  eq('failed manual refresh is flagged', failed.pricing.refreshError, true)
  eq('failed manual refresh keeps previous prices', failed.stats.costNano, refreshed.stats.costNano)
  price.setFailing(false)
}

// Unknown model names are counted as unpriced, never guessed at Flash rates.
{
  const entries = baseEntries()
  entries.push({
    header: { id: 'session-unknown-model', createdAt: days(2), cwd: 'C:\\work\\unknown', origin: 'user', version: 4 },
    events: [msg(0, days(1), 1, 1, 'anthropic', 'claude-opus-pro', { inputTokens: 1000, outputTokens: 500 })],
  })
  const c = makeContext(entries)
  applyHost(c)
  const snap = (await c.getJson('all')).json
  const unknown = snap.sessions.find((s) => s.id === 'session-unknown-model')
  const unknownModel = snap.models.find((m) => m.model === 'claude-opus-pro')
  eq('unknown model session tokens retained', unknown.tokens.totalTokens, 1500)
  eq('unknown model session cost is zero', unknown.costNano, 0)
  eq('unknown model session unpriced requests', unknown.unpricedRequests, 1)
  eq('unknown model session unpriced tokens', unknown.unpricedTokens, 1500)
  eq('unknown model aggregate pricing id', unknownModel.pricingModel, null)
  eq('unknown model aggregate unpriced requests', unknownModel.unpricedRequests, 1)
  eq('snapshot unpriced request total', snap.stats.unpricedRequests, 1)
  eq('snapshot unpriced token total', snap.stats.unpricedTokens, 1500)
  eq('priced cost excludes unknown model', snap.stats.costNano, snap.sessions.filter((s) => s.id !== 'session-unknown-model').reduce((sum, s) => sum + s.costNano, 0))
  check('priced models still carry official pricing ids', snap.models.some((m) => m.pricingModel === 'deepseek-flash'))
}

// Non-DeepSeek models are priced from the models.dev catalog (USD list price × USD/CNY rate).
{
  const catalogBook = parseModelsDevCatalog({
    'opencode-go': {
      models: {
        'gpt-6-luna': {
          id: 'gpt-6-luna', name: 'GPT-6 Luna',
          cost: {
            input: 0.1, output: 0.5, cache_read: 0.01, cache_write: 0.125,
            tiers: [{ input: 0.2, output: 0.75, cache_read: 0.02, cache_write: 0.25, tier: { type: 'context', size: 272000 } }],
          },
        },
        'claude-haiku-5-5': {
          id: 'claude-haiku-5-5', name: 'Claude Haiku 5.5',
          cost: {
            input: 0.1, output: 0.5, cache_read: 0.01, cache_write: 0.125,
            tiers: [{ input: 0.5, output: 2.5, cache_read: 0.05, cache_write: 0.625, tier: { type: 'context', size: 100000 } }],
          },
        },
      },
    },
  }, { fetchedAt: now - 1000 })
  const cat = makeCatalog({ catalog: catalogBook })
  const c = makeContext([
    {
      header: { id: 'session-opencode-go', createdAt: days(2), cwd: 'C:\\work\\catalog', origin: 'user', version: 4 },
      events: [
        msg(1, days(1), 1, 1, 'opencode-go', 'gpt-6-luna', { inputTokens: 3, outputTokens: 9, cacheWriteTokens: 71053 }),
        msg(2, days(1), 2, 1, 'opencode-go', 'claude-haiku-5-5', { inputTokens: 4, outputTokens: 588, cacheWriteTokens: 145302 }),
      ],
    },
  ])
  applyHost(c, makePricing().pricing, cat.catalog)
  const snap = (await c.getJson('all')).json
  eq('catalog-backed session is fully priced', snap.stats.unpricedRequests, 0)
  eq('catalog-backed token total intact', snap.stats.tokens.totalTokens, 71065 + 145894)
  const gptExpected = Math.round((3 * 0.1 + 71053 * 0.125 + 9 * 0.5) * 7.2 * 1000)
  const haikuExpected = Math.round((4 * 0.5 + 145302 * 0.625 + 588 * 2.5) * 7.2 * 1000)
  eq('catalog-backed total cost in CNY nano', snap.stats.costNano, gptExpected + haikuExpected)
  eq('catalog-backed gpt pricingModel', snap.models.find((m) => m.model === 'gpt-6-luna').pricingModel, 'gpt-6-luna')
  eq('catalog-backed gpt pricingVersion', snap.models.find((m) => m.model === 'gpt-6-luna').pricingVersion, 'GPT-6 Luna')
  eq('catalog-backed haiku tier pricingVersion', snap.models.find((m) => m.model === 'claude-haiku-5-5').pricingVersion, 'Claude Haiku 5.5')
  eq('catalog metadata exposed on snapshot', snap.pricing.catalog.status + ':' + snap.pricing.catalog.source + ':' + snap.pricing.catalog.usdCnyRate, 'fresh:models.dev:7.2')
  eq('catalog provider/model count exposed', snap.pricing.catalog.pricedModels, 2)
  const badge = (await c.call('GET', SNAPSHOT_ROUTE + '?range=all&view=badge')).body
  eq('badge payload also prices catalog models', JSON.parse(badge).stats.unpricedRequests, 0)
  eq('badge pricing metadata includes catalog', JSON.parse(badge).pricing.catalog.status, 'fresh')
}

// Catalog refreshes reprice non-DeepSeek samples; a failed refresh keeps the last catalog price.
{
  const catalogWith = (inputRate) => parseModelsDevCatalog({
    'opencode-go': { models: { 'gpt-6-luna': { id: 'gpt-6-luna', name: 'GPT-6 Luna', cost: { input: inputRate, output: 0.5, cache_read: 0.01, cache_write: 0.125 } } } },
  }, { fetchedAt: now - 1000 })
  const cat = makeCatalog({ catalog: catalogWith(0.1) })
  const c = makeContext([
    {
      header: { id: 'session-catalog-refresh', createdAt: days(2), cwd: 'C:\\work\\catalog', origin: 'user', version: 4 },
      events: [msg(1, days(1), 1, 1, 'opencode-go', 'gpt-6-luna', { inputTokens: 3, outputTokens: 9 })],
    },
  ])
  applyHost(c, makePricing().pricing, cat.catalog)
  const first = (await c.getJson('all')).json
  eq('catalog initial price uses first input rate', first.stats.costNano, Math.round((3 * 0.1 + 9 * 0.5) * 7.2 * 1000))
  cat.setCatalog(catalogWith(0.2))
  const refreshed = (await c.getJson('all', true)).json
  eq('catalog refresh reprices non-DeepSeek samples', refreshed.stats.costNano, Math.round((3 * 0.2 + 9 * 0.5) * 7.2 * 1000))
  cat.setFailing(true)
  const failed = (await c.getJson('all', true)).json
  eq('failed catalog refresh keeps previous catalog price', failed.stats.costNano, refreshed.stats.costNano)
  eq('failed catalog refresh is flagged in snapshot metadata', failed.pricing.catalog.refreshError, true)
  eq('failed catalog refresh retains usable catalog stats', failed.pricing.catalog.pricedModels, 1)
}

// Live USD/CNY rate is refreshed alongside prices/catalog; repricing and fallback metadata follow it.
{
  const rateBookAt = (rate, fetchedAt = now - 1000) => ({
    schemaVersion: 1, base: 'USD', quote: 'CNY', rate, source: 'test FX provider',
    sourceUrl: 'https://example.invalid/usd-cny', observedAt: fetchedAt - 2000,
    fetchedAt, expiresAt: fetchedAt + 6 * 60 * 60 * 1000,
  })
  const catalogBook = parseModelsDevCatalog({
    'opencode-go': { models: { 'gpt-6-luna': { id: 'gpt-6-luna', name: 'GPT-6 Luna', cost: { input: 0.1, output: 0.5, cache_read: 0.01, cache_write: 0.125 } } } },
  }, { fetchedAt: now - 1000 })
  const cat = makeCatalog({ catalog: catalogBook })
  const fx = makeFx({ rateBook: rateBookAt(6.7) })
  const c = makeContext([
    {
      header: { id: 'session-live-fx', createdAt: days(2), cwd: 'C:\\work\\fx', origin: 'user', version: 4 },
      events: [msg(1, days(1), 1, 1, 'opencode-go', 'gpt-6-luna', { inputTokens: 3, outputTokens: 9 })],
    },
  ])
  apply(c.ctx, { pricing: makePricing().pricing, catalog: cat.catalog, fx: fx.service })
  const snap = (await c.getJson('all')).json
  check('FX service refreshed in parallel on startup', fx.calls() >= 1, 'calls=' + fx.calls())
  eq('snapshot exposes live FX metadata', snap.pricing.fx.status + ':' + snap.pricing.fx.rate + ':' + snap.pricing.fx.source, 'fresh:6.7:test FX provider')
  eq('snapshot catalog metadata uses live FX rate', snap.pricing.catalog.usdCnyRate, 6.7)
  eq('non-DeepSeek cost uses live FX rate', snap.stats.costNano, Math.round((3 * 0.1 + 9 * 0.5) * 6.7 * 1000))
  fx.setRateBook(rateBookAt(6.8, now - 500))
  const fxCallsBeforeRefresh = fx.calls()
  const repriced = (await c.getJson('all', true)).json
  check('manual refresh refreshes FX service', fx.calls() > fxCallsBeforeRefresh, `${fxCallsBeforeRefresh} -> ${fx.calls()}`)
  eq('FX change reprices non-DeepSeek samples', repriced.stats.costNano, Math.round((3 * 0.1 + 9 * 0.5) * 6.8 * 1000))
  eq('repriced snapshot exposes updated FX rate', repriced.pricing.fx.rate, 6.8)
  eq('repriced catalog metadata uses updated FX rate', repriced.pricing.catalog.usdCnyRate, 6.8)
  const badge = (await c.call('GET', SNAPSHOT_ROUTE + '?range=all&view=badge')).body
  eq('badge snapshot exposes FX metadata', JSON.parse(badge).pricing.fx.rate, 6.8)
}

// When no live FX rate is available and no cached rate exists, pricing falls back to 7.2 and marks it.
{
  const catalogBook = parseModelsDevCatalog({
    'opencode-go': { models: { 'gpt-6-luna': { id: 'gpt-6-luna', name: 'GPT-6 Luna', cost: { input: 0.1, output: 0.5, cache_read: 0.01, cache_write: 0.125 } } } },
  }, { fetchedAt: now - 1000 })
  const cat = makeCatalog({ catalog: catalogBook })
  const fx = makeFx({ error: 'simulated FX outage' })
  const c = makeContext([
    {
      header: { id: 'session-fx-fallback', createdAt: days(2), cwd: 'C:\\work\\fx', origin: 'user', version: 4 },
      events: [msg(1, days(1), 1, 1, 'opencode-go', 'gpt-6-luna', { inputTokens: 3, outputTokens: 9 })],
    },
  ])
  apply(c.ctx, { pricing: makePricing().pricing, catalog: cat.catalog, fx: fx.service })
  const snap = (await c.getJson('all')).json
  eq('FX outage falls back to 7.2', snap.pricing.fx.status + ':' + snap.pricing.fx.rate, 'fallback:7.2')
  eq('FX outage fallback flags refresh error', snap.pricing.fx.refreshError, true)
  eq('FX outage still prices catalog model at fallback rate', snap.stats.costNano, Math.round((3 * 0.1 + 9 * 0.5) * 7.2 * 1000))
  eq('catalog metadata exposes fallback rate', snap.pricing.catalog.usdCnyRate, 7.2)
}

console.log(`host checks: ${checks - failures}/${checks} passed`)
if (failures > 0) { console.log('FAILURES', failures); process.exit(1) }
console.log('HOST TESTS PASSED')
