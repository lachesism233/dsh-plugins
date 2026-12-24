// Official pricing fetch/parser/cache behavior, with a local fixture and injected fetch.
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  DEFAULT_USD_CNY_RATE,
  FX_FALLBACK_URL,
  FX_PRIMARY_URL,
  FX_RETRY_MS,
  FX_TTL_MS,
  MODEL_CATALOG_RETRY_MS,
  MODEL_CATALOG_TTL_MS,
  MODEL_CATALOG_URL,
  PRICE_RETRY_MS,
  PRICE_TTL_MS,
  catalogView,
  createExchangeRateService,
  createModelCatalogService,
  createPricingService,
  exchangeRateView,
  explicitUsdCnyRate,
  normalizeModelName,
  parseDeepSeekPricingMarkdown,
  parseModelsDevCatalog,
  parseUsdCnyRatePayload,
  pricingView,
  resolveCatalogPrice,
  resolveModelPrice,
  resolveUsdCnyRate,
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

// models.dev catalog: normalize provider/model entries, tier prices, free models and cache lifecycle.
const catalogSource = {
  'opencode-go': {
    models: {
      'gpt-6-luna': {
        id: 'gpt-6-luna', name: 'GPT-6 Luna',
        cost: {
          input: 0.1, output: 0.5, cache_read: 0.01, cache_write: 0.125,
          tiers: [{ input: 0.2, output: 0.75, cache_read: 0.02, cache_write: 0.25, tier: { type: 'context', size: 272000 } }],
        },
      },
      'hy4-flash': { id: 'hy4-flash', name: 'Hy4 Flash', cost: { input: 0.07, output: 0.281, cache_read: 0.003 } },
      'free-model': { id: 'free-model', name: 'Free', cost: { input: 0, output: 0, cache_read: 0, cache_write: 0 } },
      'no-price': { id: 'no-price', name: 'No Price' },
    },
  },
  'OpenAI': {
    models: {
      'shared-model': { id: 'shared-model', name: 'Shared', cost: { input: 1, output: 2 } },
      'cache-prefixed': { id: 'cache-prefixed', name: 'Cache', cost: { input: 2, output: 4, cacheRead: 0.5, cacheWrite: 0.25 } },
    },
  },
}
const catalog = parseModelsDevCatalog(catalogSource, { fetchedAt: 1_000, ttlMs: 60_000 })
eq('catalog schema', catalog.schemaVersion, 1)
eq('catalog provider count', catalog.providerCount, 2)
eq('catalog model count', catalog.modelCount, 6)
eq('catalog priced model count', catalog.pricedModels, 5)
eq('catalog normalized provider key', Boolean(catalog.providers['opencode-go']), true)
eq('catalog normalized uppercase provider key', Boolean(catalog.providers.openai), true)
eq('catalog resolves provider + model', resolveCatalogPrice({ catalog }, 'opencode-go', 'gpt-6-luna').id, 'gpt-6-luna')
eq('catalog provider lookup is normalized', resolveCatalogPrice({ catalog }, 'OpenCode_Go', 'gpt-6-luna').id, 'gpt-6-luna')
eq('catalog accepts model prefixed with provider', resolveCatalogPrice({ catalog }, 'opencode-go', 'opencode-go/gpt-6-luna').id, 'gpt-6-luna')
eq('catalog does not cross providers', resolveCatalogPrice({ catalog }, 'opencode-go', 'shared-model'), null)
eq('catalog resolves other provider model', resolveCatalogPrice({ catalog }, 'openai', 'shared-model').cost.input, 1)
eq('catalog missing cost stays unpriced', resolveCatalogPrice({ catalog }, 'opencode-go', 'no-price'), null)
eq('catalog free model is priced at zero', resolveCatalogPrice({ catalog }, 'opencode-go', 'free-model').cost.input, 0)
eq('catalog missing cache_write defaults to zero', resolveCatalogPrice({ catalog }, 'opencode-go', 'hy4-flash').cost.cacheWrite, 0)
eq('catalog camelCase cache rates accepted', resolveCatalogPrice({ catalog }, 'openai', 'cache-prefixed').cost.cacheRead, 0.5)
eq('catalog tier normalized', resolveCatalogPrice({ catalog }, 'opencode-go', 'gpt-6-luna').cost.tiers[0].inputTokensAbove, 272000)
eq('catalog tier input rate', resolveCatalogPrice({ catalog }, 'opencode-go', 'gpt-6-luna').cost.tiers[0].input, 0.2)
eq('catalog fetchedAt preserved', catalog.fetchedAt, 1_000)
eq('catalog expiry follows ttl', catalog.expiresAt, 61_000)
let invalidCatalog = false
try { parseModelsDevCatalog('{bad json') } catch { invalidCatalog = true }
eq('catalog rejects invalid JSON', invalidCatalog, true)
const nestedCatalog = parseModelsDevCatalog({ providers: { x: { models: { m: { cost: { input: 1, output: 2 } } } } } })
eq('catalog accepts wrapped providers payload', Object.keys(nestedCatalog.providers.x).join(','), 'm')
eq('rate defaults to 7.2', resolveUsdCnyRate({}), DEFAULT_USD_CNY_RATE)
eq('rate reads DSH_USAGE_USD_CNY', resolveUsdCnyRate({ DSH_USAGE_USD_CNY: '7.35' }), 7.35)
eq('invalid rate falls back to default', resolveUsdCnyRate({ DSH_USAGE_USD_CNY: '-1' }), DEFAULT_USD_CNY_RATE)

// Catalog price calculation: flat USD rates converted to CNY nano; tier threshold uses input+read+write.
const catalogBook = { models: [], catalog, usdCnyRate: 7.2 }
const sampleTime = Date.parse('2026-12-24T10:00:00+08:00')
const gptQuote = priceUsage('gpt-6-luna', { input: 3, read: 0, write: 71053, output: 9 }, sampleTime, catalogBook, 'opencode-go')
eq('catalog price marks priced', gptQuote.priced, true)
eq('catalog pricingModel', gptQuote.pricingModel, 'gpt-6-luna')
eq('catalog pricingVersion', gptQuote.pricingVersion, 'GPT-6 Luna')
eq('catalog input nanos', gptQuote.inputNano, Math.round(3 * 0.1 * 7.2 * 1000))
eq('catalog cache write nanos', gptQuote.cacheWriteNano, Math.round(71053 * 0.125 * 7.2 * 1000))
eq('catalog output nanos', gptQuote.outputNano, Math.round(9 * 0.5 * 7.2 * 1000))
eq('catalog cost is sum of buckets', gptQuote.costNano, gptQuote.inputNano + gptQuote.cacheReadNano + gptQuote.cacheWriteNano + gptQuote.outputNano)
const tierQuote = priceUsage('gpt-6-luna', { input: 272001, read: 0, write: 0, output: 1 }, sampleTime, catalogBook, 'opencode-go')
eq('catalog tier activates above threshold', tierQuote.inputNano, Math.round(272001 * 0.2 * 7.2 * 1000))
eq('catalog tier output rate applies', tierQuote.outputNano, Math.round(1 * 0.75 * 7.2 * 1000))
const boundaryQuote = priceUsage('gpt-6-luna', { input: 272000, read: 0, write: 0, output: 1 }, sampleTime, catalogBook, 'opencode-go')
eq('catalog tier is strict above threshold', boundaryQuote.inputNano, Math.round(272000 * 0.1 * 7.2 * 1000))
const freeQuote = priceUsage('free-model', { input: 1000, read: 2000, write: 100, output: 500 }, sampleTime, catalogBook, 'opencode-go')
eq('catalog free model is priced', freeQuote.priced, true)
eq('catalog free model zero cost', freeQuote.costNano, 0)
eq('catalog wrong provider remains unpriced', priceUsage('gpt-6-luna', { input: 3, read: 0, write: 0, output: 9 }, sampleTime, catalogBook, 'other-provider').priced, false)
const officialPriorityBook = { ...book, catalog, usdCnyRate: 7.2 }
const officialQuote = priceUsage('deepseek-v4.1-flash', { input: 1_000_000, read: 0, write: 0, output: 1_000_000 }, Date.parse('2026-12-17T10:00:00+08:00'), officialPriorityBook, 'opencode-go')
const officialOnly = priceUsage('deepseek-v4.1-flash', { input: 1_000_000, read: 0, write: 0, output: 1_000_000 }, Date.parse('2026-12-17T10:00:00+08:00'), book, 'opencode-go')
eq('official DeepSeek price wins over catalog', officialQuote.costNano, officialOnly.costNano)
eq('official DeepSeek pricingModel preserved', officialQuote.pricingModel, 'deepseek-flash')

const catalogTemp = await fs.mkdtemp(path.join(os.tmpdir(), 'dsh-usage-cost-catalog-'))
const catalogCache = path.join(catalogTemp, 'models-dev-pricing.json')
let catalogClock = 1_000_000
let catalogFetches = 0
let catalogPayload = JSON.stringify(catalogSource)
let catalogFail = false
const catalogSvc = createModelCatalogService({
  cachePath: catalogCache, now: () => catalogClock, logger: { warn() {} },
  fetchImpl: async (url) => {
    catalogFetches += 1
    eq('catalog fetch URL', url, MODEL_CATALOG_URL)
    if (catalogFail) throw new Error('simulated catalog failure')
    return { ok: true, status: 200, headers: { get: () => null }, async text() { return catalogPayload } }
  },
})
eq('catalog initially unavailable', catalogSvc.getState().status, 'unavailable')
const firstCatalog = await catalogSvc.ensureFresh()
eq('catalog fetched once', catalogFetches, 1)
eq('catalog state fresh', firstCatalog.status, 'fresh')
eq('catalog loaded providers', firstCatalog.catalog.providerCount, 2)
const persistedCatalog = JSON.parse(await fs.readFile(catalogCache, 'utf8'))
eq('catalog cache schema', persistedCatalog.schemaVersion, 1)
eq('catalog cache fetchedAt', persistedCatalog.fetchedAt, catalogClock)
eq('catalog cache expiry uses catalog ttl', persistedCatalog.expiresAt, catalogClock + MODEL_CATALOG_TTL_MS)
const secondCatalog = await catalogSvc.ensureFresh()
eq('fresh catalog reused without fetch', catalogFetches, 1)
eq('fresh catalog keeps same object', secondCatalog.catalog, firstCatalog.catalog)
let cachedFetches = 0
const cachedSvc = createModelCatalogService({
  cachePath: catalogCache, now: () => catalogClock, logger: { warn() {} },
  fetchImpl: async () => {
    cachedFetches += 1
    return { ok: true, status: 200, headers: { get: () => null }, async text() { return catalogPayload } }
  },
})
const loadedCached = await cachedSvc.ensureFresh()
eq('fresh catalog cache survives restart without network', cachedFetches, 0)
eq('cached catalog resolves prices', resolveCatalogPrice(loadedCached, 'opencode-go', 'gpt-6-luna').id, 'gpt-6-luna')
const catalogMeta = catalogView(firstCatalog, catalogClock, { usdCnyRate: 7.3 })
eq('catalog view rate', catalogMeta.usdCnyRate, 7.3)
eq('catalog view source', catalogMeta.source, 'models.dev')
eq('catalog view priced count', catalogMeta.pricedModels, 5)
eq('catalog view currency', catalogMeta.currency, 'USD')

catalogClock += MODEL_CATALOG_TTL_MS + 1
catalogPayload = JSON.stringify({ ...catalogSource, 'opencode-go': { models: { ...catalogSource['opencode-go'].models, 'new-model': { id: 'new-model', cost: { input: 0.2, output: 0.4 } } } } })
const expired = await cachedSvc.ensureFresh()
eq('expired catalog fetches again', cachedFetches, 1)
eq('expired catalog refreshed to fresh', expired.status, 'fresh')
eq('refreshed catalog includes new model', resolveCatalogPrice(expired, 'opencode-go', 'new-model').id, 'new-model')
catalogFail = true
catalogClock += MODEL_CATALOG_TTL_MS + 1
const failedRefresh = await catalogSvc.ensureFresh()
eq('failed catalog refresh keeps stale catalog', failedRefresh.catalog.providerCount, 2)
eq('failed catalog refresh marks stale', failedRefresh.status, 'stale')
eq('failed catalog refresh records error', Boolean(failedRefresh.error), true)
const failedCount = catalogFetches
await catalogSvc.ensureFresh()
eq('catalog retry respects cooldown', catalogFetches, failedCount)
catalogClock += MODEL_CATALOG_RETRY_MS + 1
catalogFail = false
const recovered = await catalogSvc.ensureFresh()
eq('catalog recovers after cooldown', recovered.status, 'fresh')
eq('catalog recovery clears error', recovered.error, null)
const forcedBefore = catalogFetches
await catalogSvc.ensureFresh({ force: true })
eq('forced catalog refresh bypasses fresh cache', catalogFetches, forcedBefore + 1)
catalogSvc.dispose()
cachedSvc.dispose()
await fs.rm(catalogTemp, { recursive: true, force: true })

// Live USD/CNY exchange rate: payload parsing, primary/fallback endpoints, cache and failure behavior.
eq('explicit FX override absent', explicitUsdCnyRate({}), null)
eq('explicit FX override read', explicitUsdCnyRate({ DSH_USAGE_USD_CNY: '7.35' }), 7.35)
eq('invalid explicit FX override ignored', explicitUsdCnyRate({ DSH_USAGE_USD_CNY: 'abc' }), null)
eq('resolved FX default remains 7.2 without override', resolveUsdCnyRate({}), DEFAULT_USD_CNY_RATE)
const openErPayload = JSON.stringify({
  result: 'success', base_code: 'USD', time_last_update_unix: 1_798_070_000,
  rates: { USD: 1, CNY: 6.711443 },
})
const openErBook = parseUsdCnyRatePayload(openErPayload, { url: FX_PRIMARY_URL, fetchedAt: 1_000, ttlMs: 60_000 })
eq('open.er-api rate parsed', openErBook.rate, 6.711443)
eq('open.er-api base/quote', openErBook.base + '/' + openErBook.quote, 'USD/CNY')
eq('open.er-api source', openErBook.source, 'open.er-api.com')
eq('open.er-api observed time from provider', openErBook.observedAt, 1_798_070_000_000)
eq('FX book fetchedAt', openErBook.fetchedAt, 1_000)
eq('FX book expiry follows TTL', openErBook.expiresAt, 61_000)
eq('FX book schema version', openErBook.schemaVersion, 1)
const frankfurtPayload = JSON.stringify({ amount: 1, base: 'USD', date: '2026-12-23', rates: { CNY: 6.703 } })
const frankfurtBook = parseUsdCnyRatePayload(frankfurtPayload, { url: FX_FALLBACK_URL, fetchedAt: 2_000 })
eq('frankfurter rate parsed', frankfurtBook.rate, 6.703)
eq('frankfurter source', frankfurtBook.source, 'frankfurter.dev (ECB)')
eq('frankfurter observed date parsed', frankfurtBook.observedAt, Date.parse('2026-12-23T00:00:00Z'))
let fxInvalid = 0
for (const bad of ['{bad', '{}', '{"base":"EUR","rates":{"CNY":7}}', '{"result":"error","rates":{"CNY":7}}', '{"base":"USD","rates":{"CNY":-1}}']) {
  try { parseUsdCnyRatePayload(bad, { url: FX_PRIMARY_URL }) } catch { fxInvalid++ }
}
eq('FX parser rejects invalid payloads', fxInvalid, 5)
const fxViewBase = exchangeRateView({ rateBook: openErBook, status: 'fresh', error: null, errorAt: null }, 2_000)
eq('FX view fresh rate', fxViewBase.rate, 6.711443)
eq('FX view source', fxViewBase.source, 'open.er-api.com')
eq('FX view status', fxViewBase.status, 'fresh')
eq('FX view refreshError false', fxViewBase.refreshError, false)

const fxTemp = await fs.mkdtemp(path.join(os.tmpdir(), 'dsh-usage-cost-fx-'))
const fxCache = path.join(fxTemp, 'usd-cny-rate.json')
let fxClock = 1_000_000
let fxCalls = []
let fxPrimaryFails = false
let fxFallbackFails = false
let fxPrimaryRate = 6.711443
let fxFallbackRate = 6.703
const fxFetch = async (url) => {
  fxCalls.push(url)
  if (url === FX_PRIMARY_URL) {
    if (fxPrimaryFails) throw new Error('simulated primary FX failure')
    return { ok: true, status: 200, headers: { get: () => null }, async text() { return JSON.stringify({ result: 'success', base_code: 'USD', time_last_update_unix: Math.floor(fxClock / 1000), rates: { CNY: fxPrimaryRate } }) } }
  }
  if (url === FX_FALLBACK_URL) {
    if (fxFallbackFails) throw new Error('simulated fallback FX failure')
    return { ok: true, status: 200, headers: { get: () => null }, async text() { return JSON.stringify({ base: 'USD', date: '2026-12-23', rates: { CNY: fxFallbackRate } }) } }
  }
  throw new Error('unexpected FX endpoint ' + url)
}
const fxSvc = createExchangeRateService({ fetchImpl: fxFetch, cachePath: fxCache, now: () => fxClock, logger: { warn() {} } })
eq('FX service initially unavailable', fxSvc.getState().status, 'unavailable')
const firstFx = await fxSvc.ensureFresh()
eq('FX service fetches primary once', fxCalls.length, 1)
eq('FX service first call uses primary URL', fxCalls[0], FX_PRIMARY_URL)
eq('FX service state fresh', firstFx.status, 'fresh')
eq('FX service state rate', firstFx.rateBook.rate, 6.711443)
const persistedFx = JSON.parse(await fs.readFile(fxCache, 'utf8'))
eq('FX cache rate persisted', persistedFx.rate, 6.711443)
eq('FX cache schema persisted', persistedFx.schemaVersion, 1)
eq('FX cache expiry uses FX TTL', persistedFx.expiresAt, fxClock + FX_TTL_MS)
const reuseFx = await fxSvc.ensureFresh()
eq('fresh FX reused without fetch', fxCalls.length, 1)
eq('fresh FX keeps book object', reuseFx.rateBook, firstFx.rateBook)
let cachedFxFetches = 0
const cachedFxSvc = createExchangeRateService({ cachePath: fxCache, now: () => fxClock, fetchImpl: async () => { cachedFxFetches += 1; throw new Error('must not fetch fresh FX cache') }, logger: { warn() {} } })
const loadedFx = await cachedFxSvc.ensureFresh()
eq('fresh FX cache survives restart without network', cachedFxFetches, 0)
eq('cached FX rate loaded', loadedFx.rateBook.rate, 6.711443)

fxCalls = []
fxPrimaryFails = true
const fallbackFx = await fxSvc.ensureFresh({ force: true })
eq('FX force refresh bypasses fresh primary', fxCalls.join('|'), FX_PRIMARY_URL + '|' + FX_FALLBACK_URL)
eq('FX fallback handles primary failure', fallbackFx.status, 'fresh')
eq('FX fallback rate used', fallbackFx.rateBook.rate, 6.703)
eq('FX fallback source recorded', fallbackFx.rateBook.source, 'frankfurter.dev (ECB)')
eq('FX success clears previous error', fallbackFx.error, null)

fxCalls = []
fxFallbackFails = true
fxClock += FX_TTL_MS + 1
const failedFx = await fxSvc.ensureFresh()
eq('FX expired refresh tries both endpoints', fxCalls.length, 2)
eq('FX failure keeps stale rate', failedFx.status, 'stale')
eq('FX failure retains previous rate', failedFx.rateBook.rate, 6.703)
eq('FX failure records error', Boolean(failedFx.error), true)
const fxFailedCount = fxCalls.length
await fxSvc.ensureFresh()
eq('FX retry respects cooldown', fxCalls.length, fxFailedCount)
fxClock += FX_RETRY_MS + 1
fxPrimaryFails = false
fxFallbackFails = false
fxPrimaryRate = 6.75
const recoveredFx = await fxSvc.ensureFresh()
eq('FX recovers after cooldown', recoveredFx.status, 'fresh')
eq('FX recovered rate updated', recoveredFx.rateBook.rate, 6.75)
eq('FX recovery clears error', recoveredFx.error, null)
const fxForced = fxCalls.length
await fxSvc.ensureFresh({ force: true })
eq('forced FX refresh bypasses fresh cache', fxCalls.length, fxForced + 1)

const noFxSvc = createExchangeRateService({
  cachePath: null, fetchImpl: async () => { throw new Error('offline') }, logger: { warn() {} },
})
const noFx = await noFxSvc.ensureFresh()
eq('FX unavailable without cache', noFx.status, 'unavailable')
eq('FX unavailable has no rate', noFx.rateBook, null)
eq('FX unavailable records error', Boolean(noFx.error), true)
const noFxView = exchangeRateView(noFx, Date.now())
eq('FX view unavailable rate null', noFxView.rate, null)
eq('FX view unavailable status', noFxView.status, 'unavailable')
fxSvc.dispose()
cachedFxSvc.dispose()
noFxSvc.dispose()
await fs.rm(fxTemp, { recursive: true, force: true })

console.log(`pricing checks: ${checks - failures}/${checks} passed`)
if (failures > 0) { console.log('FAILURES', failures); process.exit(1) }
console.log('PRICING TESTS PASSED')
