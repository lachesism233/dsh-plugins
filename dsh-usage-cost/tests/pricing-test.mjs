// Official pricing fetch/parser/cache behavior, with a local fixture and injected fetch.
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  PRICE_RETRY_MS,
  PRICE_TTL_MS,
  createPricingService,
  normalizeModelName,
  parseDeepSeekPricingMarkdown,
  pricingView,
  resolveModelPrice,
} from '../pricing.js'
import { costNanoFor, priceUsage } from '../ledger.js'

let failures = 0
let checks = 0
function check(name, cond, detail = '') {
  checks++
  if (!cond) { failures++; console.log('FAIL', name, detail ? ':: ' + detail : '') }
}
function eq(name, actual, expected) {
  const ok = Object.is(actual, expected) || (typeof actual === 'number' && typeof expected === 'number' && Math.abs(actual - expected) < 1e-9)
  check(name + ' [' + actual + ']', ok, 'expected ' + expected)
}

const here = path.dirname(fileURLToPath(import.meta.url))
const fixture = await fs.readFile(path.join(here, 'fixtures', 'deepseek-pricing.md'), 'utf8')
const T0 = Date.parse('2026-12-19T10:00:00+08:00')
const silent = { warn() {} }

function response(text, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: () => null },
    async text() { return text },
  }
}

// Parse + exact model resolution.
const book = parseDeepSeekPricingMarkdown(fixture, { fetchedAt: T0 })
eq('pricing schema version', book.schemaVersion, 1)
eq('pricing currency', book.currency, 'CNY')
eq('pricing checked date (Beijing)', book.checkedAt, '2026-12-19')
eq('pricing fetchedAt', book.fetchedAt, T0)
eq('pricing TTL is six hours', book.expiresAt - book.fetchedAt, 6 * 60 * 60 * 1000)
eq('pricing TTL constant', PRICE_TTL_MS, 6 * 60 * 60 * 1000)
eq('pricing retry constant', PRICE_RETRY_MS, 2 * 60 * 1000)
eq('models parsed', book.models.map((m) => m.id).join(','), 'deepseek-flash,deepseek-v4-pro')
eq('flash version parsed', book.models[0].version, 'DeepSeek-V4.1-Flash-1214')
eq('pro version parsed', book.models[1].version, 'DeepSeek-V4-Pro-0813')
eq('flash rates', JSON.stringify(book.models[0].rates), JSON.stringify({
  hit: [0.02, 0.04], miss: [1, 2], write: [1, 2], out: [4, 8],
}))
eq('pro rates', JSON.stringify(book.models[1].rates), JSON.stringify({
  hit: [0.15, 0.3], miss: [4.5, 9], write: [4.5, 9], out: [13.5, 27],
}))
eq('model normalization handles dots and provider prefix', normalizeModelName('deepseek/deepseek-v4.1-flash'), 'deepseek-v4-1-flash')

const resolved = [
  ['deepseek-flash', 'deepseek-flash'],
  ['deepseek-v4.1-flash', 'deepseek-flash'],
  ['deepseek-v4-flash', 'deepseek-flash'],
  ['deepseek-v4-flash-vision-exp', 'deepseek-flash'],
  ['DeepSeek-V4.1-Flash-1214', 'deepseek-flash'],
  ['openrouter/deepseek-v4.1-flash', 'deepseek-flash'],
  ['deepseek-v4-pro', 'deepseek-v4-pro'],
  ['DeepSeek-V4-Pro-0813', 'deepseek-v4-pro'],
]
for (const [name, expected] of resolved) {
  const entry = resolveModelPrice(book, name)
  eq(`resolve ${name}`, entry ? entry.id : null, expected)
}
for (const name of ['deepseek-v4.1-pro', 'deepseek-chat', 'claude-opus-pro', 'gpt-5', 'some-model', '', null]) {
  eq(`unknown/unsupported model is unpriced: ${name}`, resolveModelPrice(book, name), null)
}

// Pricing uses exact rates; unknown models are flagged unpriced and never fall back to Flash.
const flashPeak = priceUsage('deepseek-v4.1-flash', { input: 100, read: 1000, write: 20, output: 50 }, Date.parse('2026-12-17T10:00:00+08:00'), book)
eq('flash peak priced flag', flashPeak.priced, true)
eq('flash peak pricing model', flashPeak.pricingModel, 'deepseek-flash')
eq('flash peak pricing version', flashPeak.pricingVersion, 'DeepSeek-V4.1-Flash-1214')
eq('flash peak input bucket', flashPeak.inputNano, 100 * 2 * 1000)
eq('flash peak cache bucket', flashPeak.cacheReadNano, 1000 * 0.04 * 1000)
eq('flash peak write bucket', flashPeak.cacheWriteNano, 20 * 2 * 1000)
eq('flash peak output bucket', flashPeak.outputNano, 50 * 8 * 1000)
eq('flash peak saved', flashPeak.savedNano, Math.round(1000 * (2 - 0.04) * 1000))
eq('flash peak wrapper', costNanoFor('deepseek-v4.1-flash', { input: 100, read: 1000, write: 20, output: 50 }, Date.parse('2026-12-17T10:00:00+08:00'), book), flashPeak.costNano)
const proOffpeak = priceUsage('deepseek-v4-pro', { input: 0, read: 0, write: 0, output: 1_000_000 }, Date.parse('2026-12-17T20:00:00+08:00'), book)
eq('pro offpeak output cost', proOffpeak.costNano, 13_500_000_000)
eq('pro offpeak priced flag', proOffpeak.priced, true)

const unknownPeak = priceUsage('claude-opus-pro', { input: 1000, read: 500, write: 200, output: 800 }, Date.parse('2026-12-17T10:00:00+08:00'), book)
eq('unknown model cost is zero (not Flash)', unknownPeak.costNano, 0)
eq('unknown model priced flag', unknownPeak.priced, false)
eq('unknown model pricing id', unknownPeak.pricingModel, null)
eq('unknown model still records peak window', unknownPeak.peak, true)
eq('unknown model saved is zero', unknownPeak.savedNano, 0)
eq('unknown cost wrapper is zero', costNanoFor('some-model', { input: 1000, read: 0, write: 0, output: 1000 }, Date.parse('2026-12-17T10:00:00+08:00'), book), 0)
eq('missing price book prices nothing', priceUsage('deepseek-v4.1-flash', { input: 1, read: 0, write: 0, output: 1 }, T0, null).priced, false)

// Parsing follows changed official values rather than a baked-in table.
const changed = parseDeepSeekPricingMarkdown(fixture.replace('0.02元', '0.03元').replace('| 4元 |', '| 4.5元 |'), { fetchedAt: T0 })
eq('changed official hit price parsed', changed.models[0].rates.hit[0], 0.03)
eq('changed official output price parsed', changed.models[0].rates.out[0], 4.5)
eq('unchanged pro output price parsed', changed.models[1].rates.out[0], 13.5)
let invalidThrown = false
try { parseDeepSeekPricingMarkdown(fixture.replace('| 价格(2) | 百万tokens输出 | 高峰时段 | 8元 | 27.0元 |\n', ''), { fetchedAt: T0 }) } catch { invalidThrown = true }
check('missing price row is rejected', invalidThrown)
invalidThrown = false
try { parseDeepSeekPricingMarkdown('| 模型 | deepseek-flash |\n| --- | --- |\n| 价格 | 空闲时段 | 1元 |', { fetchedAt: T0 }) } catch { invalidThrown = true }
check('incomplete pricing table is rejected', invalidThrown)

// pricingView exposes UI metadata without resolver aliases.
const view = pricingView({ book, status: 'fresh', error: null, errorAt: null }, T0 + 1000)
eq('pricing view status', view.status, 'fresh')
eq('pricing view fetchedAt', view.fetchedAt, T0)
eq('pricing view expiresAt', view.expiresAt, book.expiresAt)
eq('pricing view models', view.models.map((m) => m.id).join(','), 'deepseek-flash,deepseek-v4-pro')
check('pricing view omits aliases', view.models.every((m) => !('aliases' in m)))
eq('unavailable pricing view status', pricingView({ book: null, status: 'unavailable' }, T0).status, 'unavailable')
eq('stale pricing view has no models', pricingView({ book: null, status: 'stale' }, T0).models.length, 0)

// Service: fetch, persist, reuse valid cache, refresh after expiry, then retry stale failures.
const temp = await fs.mkdtemp(path.join(os.tmpdir(), 'dsh-usage-cost-pricing-'))
const cachePath = path.join(temp, 'cache', 'deepseek-pricing.json')
let clock = T0
let calls = 0
let fail = false
let payload = fixture
const fetchImpl = async (url, init) => {
  calls++
  eq('fetch targets official markdown', url, 'https://api-docs.deepseek.com/zh-cn/quick_start/pricing.md')
  eq('fetch uses GET', init.method, 'GET')
  if (fail) throw new Error('network down')
  return response(payload)
}

const svc = createPricingService({ fetchImpl, cachePath, now: () => clock, logger: silent })
let state = await svc.ensureFresh()
eq('first load performs one fetch', calls, 1)
eq('first load status fresh', state.status, 'fresh')
eq('first load parsed book', state.book.models[0].rates.miss[1], 2)
const cachedFile = JSON.parse(await fs.readFile(cachePath, 'utf8'))
eq('cache file persisted fetchedAt', cachedFile.fetchedAt, T0)
eq('cache file persisted expiry', cachedFile.expiresAt, T0 + PRICE_TTL_MS)

// A fresh cache survives a process restart without network.
clock = T0 + 60 * 60 * 1000
let calls2 = 0
const svc2 = createPricingService({
  fetchImpl: async () => { calls2++; throw new Error('must not fetch while cache is fresh') },
  cachePath, now: () => clock, logger: silent,
})
state = await svc2.ensureFresh()
eq('fresh cache uses zero fetches', calls2, 0)
eq('fresh cache keeps original fetchedAt', state.book.fetchedAt, T0)
eq('fresh cache status fresh', state.status, 'fresh')

// Expiry triggers a live refetch and persists the changed official price.
clock = T0 + PRICE_TTL_MS
payload = fixture.replace('0.02元', '0.03元')
let expiredCalls = 0
const expiredSvc2 = createPricingService({
  fetchImpl: async (url, init) => { expiredCalls++; return fetchImpl(url, init) },
  cachePath, now: () => clock, logger: silent,
})
state = await expiredSvc2.ensureFresh()
eq('expired cache fetches once', expiredCalls, 1)
eq('expired cache is refreshed to new price', state.book.models[0].rates.hit[0], 0.03)
eq('refreshed expiry moves to now + TTL', state.book.expiresAt, clock + PRICE_TTL_MS)
eq('refreshed cache status fresh', state.status, 'fresh')
eq('refreshed cache persisted', JSON.parse(await fs.readFile(cachePath, 'utf8')).models[0].rates.hit[0], 0.03)

// A manual refresh bypasses a fresh cache; failure keeps the still-valid cache and reports the error.
clock += 1000
let manualCalls = 0
let manualFail = true
let manualPayload = fixture
const manualSvc = createPricingService({
  fetchImpl: async () => {
    manualCalls++
    if (manualFail) throw new Error('manual refresh failed')
    return response(manualPayload)
  },
  cachePath, now: () => clock, logger: silent,
})
await manualSvc.ensureFresh()
const beforeManual = manualSvc.getState().book
state = await manualSvc.ensureFresh({ force: true })
eq('manual refresh fetches despite fresh cache', manualCalls, 1)
eq('manual failure keeps previous book', state.book, beforeManual)
eq('manual failure on valid cache stays fresh', state.status, 'fresh')
eq('manual failure is exposed', state.error, 'manual refresh failed')
eq('pricing view exposes refreshError', pricingView(state, clock).refreshError, true)
manualFail = false
state = await manualSvc.ensureFresh({ force: true })
eq('successful manual refresh clears error', state.error, null)
eq('successful manual refresh updates book', state.book.models[0].rates.hit[0], 0.02)
eq('manual success fetches again', manualCalls, 2)

// Expired cache + failed fetch: serve stale book, apply retry cooldown, then recover.
clock = state.book.expiresAt + 1
let staleCalls = 0
let staleFail = true
const staleSvc = createPricingService({
  fetchImpl: async () => {
    staleCalls++
    if (staleFail) throw new Error('offline')
    return response(fixture.replace('0.02元', '0.015元'))
  },
  cachePath, now: () => clock, logger: silent,
})
state = await staleSvc.ensureFresh()
eq('expired refresh attempts fetch', staleCalls, 1)
eq('failed expired refresh keeps last book', state.book.models[0].rates.hit[0], 0.02)
eq('failed expired refresh status stale', state.status, 'stale')
eq('stale error recorded', state.error, 'offline')
const nextRetryAt = clock + PRICE_RETRY_MS
clock += 15 * 1000
state = await staleSvc.ensureFresh()
eq('stale cache retry waits for cooldown', staleCalls, 1)
eq('still stale during cooldown', state.status, 'stale')
clock = nextRetryAt + 1
state = await staleSvc.ensureFresh()
eq('stale cache retries after cooldown', staleCalls, 2)
staleFail = false
clock = nextRetryAt + PRICE_RETRY_MS + 2
state = await staleSvc.ensureFresh()
eq('recovered book status fresh', state.status, 'fresh')
eq('recovered book uses fetched price', state.book.models[0].rates.hit[0], 0.015)
eq('refresh success clears stale error', state.error, null)

// Corrupt cache is ignored and replaced by a successful fetch.
const badCache = path.join(temp, 'bad.json')
await fs.writeFile(badCache, '{not json', 'utf8')
let badCalls = 0
const badSvc = createPricingService({
  fetchImpl: async () => { badCalls++; return response(fixture) },
  cachePath: badCache, now: () => T0, logger: silent,
})
state = await badSvc.ensureFresh()
eq('corrupt cache triggers fetch', badCalls, 1)
eq('corrupt cache status fresh', state.status, 'fresh')
eq('corrupt cache replaced', JSON.parse(await fs.readFile(badCache, 'utf8')).schemaVersion, 1)

// Non-OK response and oversize body leave no book.
let failCalls = 0
let errorClock = T0
const errorSvc = createPricingService({
  fetchImpl: async () => { failCalls++; return response('nope', 503) },
  cachePath: null, now: () => errorClock, logger: silent,
})
state = await errorSvc.ensureFresh()
eq('HTTP failure triggers one fetch', failCalls, 1)
eq('HTTP failure leaves unavailable state', state.status, 'unavailable')
eq('HTTP failure keeps no book', state.book, null)
check('HTTP failure records error', Boolean(state.error))
errorClock = T0 + PRICE_RETRY_MS + 1
state = await errorSvc.ensureFresh()
eq('unavailable pricing retries after cooldown', failCalls, 2)
const bigSvc = createPricingService({
  fetchImpl: async () => response('x'.repeat(600 * 1024)),
  cachePath: null, now: () => T0, logger: silent,
})
state = await bigSvc.ensureFresh()
eq('oversize pricing response rejected', state.book, null)
check('oversize pricing response records error', Boolean(state.error))

// Concurrent callers share one in-flight fetch.
let concurrentCalls = 0
let release
const gate = new Promise((resolve) => { release = resolve })
const concurrentSvc = createPricingService({
  fetchImpl: async () => { concurrentCalls++; await gate; return response(fixture) },
  cachePath: null, now: () => T0, logger: silent,
})
const pendingFirst = concurrentSvc.ensureFresh()
const pendingSecond = concurrentSvc.ensureFresh()
await new Promise((resolve) => setTimeout(resolve, 0))
release()
const [first, second] = await Promise.all([pendingFirst, pendingSecond])
const third = await concurrentSvc.ensureFresh()
eq('concurrent callers issue one fetch', concurrentCalls, 1)
eq('first concurrent caller gets fresh', first.status, 'fresh')
eq('second concurrent caller gets fresh', second.status, 'fresh')
eq('later caller reuses book', third.book, first.book)

await fs.rm(temp, { recursive: true, force: true })

console.log(`pricing checks: ${checks - failures}/${checks} passed`)
if (failures > 0) { console.log('FAILURES', failures); process.exit(1) }
console.log('PRICING TESTS PASSED')
