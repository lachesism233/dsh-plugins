import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'

export const PRICE_SCHEMA_VERSION = 1
export const PRICE_SOURCE_URL = 'https://api-docs.deepseek.com/zh-cn/quick_start/pricing'
export const PRICE_MARKDOWN_URL = 'https://api-docs.deepseek.com/zh-cn/quick_start/pricing.md'
export const PRICE_SOURCE_NAME = 'DeepSeek API Docs — Models & pricing'
export const PRICE_TTL_MS = 6 * 60 * 60 * 1000
export const PRICE_RETRY_MS = 2 * 60 * 1000
export const PRICE_FETCH_TIMEOUT_MS = 8000
export const PRICE_MAX_BYTES = 512 * 1024
export const MODEL_CATALOG_URL = 'https://models.dev/api.json'
export const MODEL_CATALOG_SOURCE_NAME = 'models.dev'
export const MODEL_CATALOG_SCHEMA_VERSION = 1
export const MODEL_CATALOG_TTL_MS = 24 * 60 * 60 * 1000
export const MODEL_CATALOG_RETRY_MS = 5 * 60 * 1000
export const MODEL_CATALOG_FETCH_TIMEOUT_MS = 20000
export const MODEL_CATALOG_MAX_BYTES = 20 * 1024 * 1024
export const DEFAULT_USD_CNY_RATE = 7.2
export const FX_PRIMARY_URL = 'https://open.er-api.com/v6/latest/USD'
export const FX_FALLBACK_URL = 'https://api.frankfurter.dev/v1/latest?base=USD&symbols=CNY'
export const FX_SCHEMA_VERSION = 1
export const FX_TTL_MS = 6 * 60 * 60 * 1000
export const FX_RETRY_MS = 2 * 60 * 1000
export const FX_FETCH_TIMEOUT_MS = 8000
export const FX_MAX_BYTES = 64 * 1024

const USER_AGENT = 'dsh-usage-cost/0.13.0'
const BEIJING_OFFSET_MS = 8 * 60 * 60 * 1000
const MODEL_ID_RE = /^[a-z0-9][a-z0-9._-]*-[a-z0-9._-]+$/i

/** Normalize a model name for exact alias lookup. Provider prefixes and version punctuation are ignored. */
export function normalizeModelName(value) {
  let name = String(value ?? '').trim().toLowerCase()
  const slash = Math.max(name.lastIndexOf('/'), name.lastIndexOf('\\'))
  if (slash >= 0) name = name.slice(slash + 1)
  return name
    .replace(/[_\s.]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/[^a-z0-9-]/g, '')
    .replace(/^-+|-+$/g, '')
}

export function resolveModelPrice(book, model) {
  if (!book || !Array.isArray(book.models)) return null
  const wanted = normalizeModelName(model)
  if (!wanted) return null
  for (const entry of book.models) {
    if (normalizeModelName(entry.id) === wanted) return entry
    if (Array.isArray(entry.aliases) && entry.aliases.includes(wanted)) return entry
  }
  return null
}

function nonNegativeNumber(value) {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : undefined
}

export function normalizeProviderName(value) {
  return String(value ?? '').trim().toLowerCase().replace(/[\s_]+/g, '-')
}

function normalizeCatalogCost(raw) {
  if (!raw || typeof raw !== 'object') return null
  const input = nonNegativeNumber(raw.input)
  const output = nonNegativeNumber(raw.output)
  if (input === undefined || output === undefined) return null
  const cacheRead = nonNegativeNumber(raw.cache_read ?? raw.cacheRead) ?? 0
  const cacheWrite = nonNegativeNumber(raw.cache_write ?? raw.cacheWrite) ?? 0
  const tiers = []
  if (Array.isArray(raw.tiers)) {
    for (const tier of raw.tiers) {
      if (!tier || typeof tier !== 'object') continue
      const above = nonNegativeNumber(tier.inputTokensAbove ?? tier.above ?? tier.tier?.size)
      const tierInput = nonNegativeNumber(tier.input)
      const tierOutput = nonNegativeNumber(tier.output)
      if (above === undefined || tierInput === undefined || tierOutput === undefined) continue
      tiers.push({
        inputTokensAbove: above,
        input: tierInput,
        output: tierOutput,
        cacheRead: nonNegativeNumber(tier.cache_read ?? tier.cacheRead) ?? cacheRead,
        cacheWrite: nonNegativeNumber(tier.cache_write ?? tier.cacheWrite) ?? cacheWrite,
      })
    }
  }
  tiers.sort((a, b) => a.inputTokensAbove - b.inputTokensAbove)
  return { input, output, cacheRead, cacheWrite, tiers }
}

export function explicitUsdCnyRate(env = process.env) {
  const raw = env && env.DSH_USAGE_USD_CNY
  const value = Number(raw)
  return raw !== undefined && raw !== null && String(raw).trim() !== ''
    && Number.isFinite(value) && value > 0 && value <= 100
    ? value
    : null
}

export function resolveUsdCnyRate(env = process.env) {
  return explicitUsdCnyRate(env) ?? DEFAULT_USD_CNY_RATE
}

export function parseModelsDevCatalog(value, options = {}) {
  let data = value
  if (typeof value === 'string') {
    try { data = JSON.parse(value) } catch { throw new Error('invalid models.dev catalog JSON') }
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('models.dev catalog must be an object')
  const fetchedAt = Number.isFinite(options.fetchedAt) ? options.fetchedAt : Date.now()
  const ttlMs = Number.isFinite(options.ttlMs) && options.ttlMs > 0 ? options.ttlMs : MODEL_CATALOG_TTL_MS
  const root = data.providers && typeof data.providers === 'object' && !Array.isArray(data.providers) ? data.providers : data
  const providers = {}
  let modelCount = 0
  let pricedModels = 0
  for (const [providerId, provider] of Object.entries(root)) {
    if (!provider || typeof provider !== 'object' || !provider.models || typeof provider.models !== 'object') continue
    const providerKey = normalizeProviderName(providerId)
    if (!providerKey) continue
    const bucket = {}
    for (const [rawId, model] of Object.entries(provider.models)) {
      if (!model || typeof model !== 'object') continue
      modelCount += 1
      const cost = normalizeCatalogCost(model.cost)
      if (!cost) continue
      pricedModels += 1
      const id = typeof model.id === 'string' && model.id ? model.id : rawId
      const entry = { id, name: typeof model.name === 'string' ? model.name : '', cost }
      const lower = rawId.toLowerCase()
      bucket[lower] = entry
      const normalized = normalizeModelName(rawId)
      if (normalized && !bucket[normalized]) bucket[normalized] = entry
      if (id.toLowerCase() !== lower) {
        const idLower = id.toLowerCase()
        if (!bucket[idLower]) bucket[idLower] = entry
      }
    }
    if (Object.keys(bucket).length > 0) providers[providerKey] = bucket
  }
  return {
    schemaVersion: MODEL_CATALOG_SCHEMA_VERSION,
    source: MODEL_CATALOG_SOURCE_NAME,
    sourceUrl: MODEL_CATALOG_URL,
    fetchedAt,
    expiresAt: fetchedAt + ttlMs,
    checkedAt: beijingDate(fetchedAt),
    providerCount: Object.keys(providers).length,
    modelCount,
    pricedModels,
    providers,
  }
}

function normalizeCachedCatalog(raw) {
  if (!raw || typeof raw !== 'object' || raw.schemaVersion !== MODEL_CATALOG_SCHEMA_VERSION) return null
  if (!Number.isFinite(raw.fetchedAt) || !Number.isFinite(raw.expiresAt) || raw.expiresAt <= raw.fetchedAt) return null
  if (!raw.providers || typeof raw.providers !== 'object' || Array.isArray(raw.providers)) return null
  const providers = {}
  for (const [providerKey, bucket] of Object.entries(raw.providers)) {
    if (!bucket || typeof bucket !== 'object' || Array.isArray(bucket)) continue
    const out = {}
    for (const [key, entry] of Object.entries(bucket)) {
      if (!entry || typeof entry !== 'object' || typeof entry.id !== 'string' || !entry.id) continue
      const cost = normalizeCatalogCost(entry.cost)
      if (!cost) continue
      out[String(key).toLowerCase()] = { id: entry.id, name: typeof entry.name === 'string' ? entry.name : '', cost }
    }
    if (Object.keys(out).length > 0) providers[normalizeProviderName(providerKey)] = out
  }
  if (Object.keys(providers).length === 0) return null
  return {
    schemaVersion: MODEL_CATALOG_SCHEMA_VERSION,
    source: MODEL_CATALOG_SOURCE_NAME,
    sourceUrl: MODEL_CATALOG_URL,
    fetchedAt: raw.fetchedAt,
    expiresAt: raw.expiresAt,
    checkedAt: beijingDate(raw.fetchedAt),
    providerCount: Number.isSafeInteger(raw.providerCount) ? raw.providerCount : Object.keys(providers).length,
    modelCount: Number.isSafeInteger(raw.modelCount) ? raw.modelCount : 0,
    pricedModels: Number.isSafeInteger(raw.pricedModels) ? raw.pricedModels : 0,
    providers,
  }
}

export function resolveCatalogPrice(book, provider, model) {
  const catalog = book && book.catalog ? book.catalog : book
  if (!catalog || !catalog.providers) return null
  const bucket = catalog.providers[normalizeProviderName(provider)]
  if (!bucket) return null
  const raw = String(model ?? '').trim()
  if (!raw) return null
  return bucket[raw.toLowerCase()] || bucket[normalizeModelName(raw)] || null
}

export function defaultModelCatalogCachePath(env = process.env) {
  const home = env && env.DSH_HOME ? env.DSH_HOME : path.join(os.homedir(), '.dsh')
  return path.join(home, 'cache', 'dsh-usage-cost', 'models-dev-pricing.json')
}

export function catalogView(state, now = Date.now(), options = {}) {
  const catalog = state && state.catalog ? state.catalog : null
  const status = state && state.status
    ? state.status
    : (!catalog ? 'unavailable' : now < catalog.expiresAt ? 'fresh' : 'stale')
  const usdCnyRate = Number.isFinite(options.usdCnyRate) && options.usdCnyRate > 0 ? options.usdCnyRate : DEFAULT_USD_CNY_RATE
  return {
    currency: 'USD',
    usdCnyRate,
    status,
    source: MODEL_CATALOG_SOURCE_NAME,
    sourceUrl: MODEL_CATALOG_URL,
    fetchedAt: catalog ? catalog.fetchedAt : null,
    expiresAt: catalog ? catalog.expiresAt : null,
    checkedAt: catalog ? catalog.checkedAt : null,
    ttlMs: catalog ? catalog.expiresAt - catalog.fetchedAt : (state && state.ttlMs) || MODEL_CATALOG_TTL_MS,
    refreshError: Boolean(state && state.error),
    errorAt: state && state.errorAt ? state.errorAt : null,
    providerCount: catalog ? catalog.providerCount || 0 : 0,
    modelCount: catalog ? catalog.modelCount || 0 : 0,
    pricedModels: catalog ? catalog.pricedModels || 0 : 0,
  }
}

export function createModelCatalogService(options = {}) {
  const fetchImpl = options.fetchImpl === undefined ? globalThis.fetch : options.fetchImpl
  const now = typeof options.now === 'function' ? options.now : Date.now
  const ttlMs = Number.isFinite(options.ttlMs) && options.ttlMs > 0 ? options.ttlMs : MODEL_CATALOG_TTL_MS
  const retryMs = Number.isFinite(options.retryMs) && options.retryMs >= 0 ? options.retryMs : MODEL_CATALOG_RETRY_MS
  const timeoutMs = Number.isFinite(options.timeoutMs) && options.timeoutMs > 0 ? options.timeoutMs : MODEL_CATALOG_FETCH_TIMEOUT_MS
  const maxBytes = Number.isFinite(options.maxBytes) && options.maxBytes > 0 ? options.maxBytes : MODEL_CATALOG_MAX_BYTES
  const cachePath = options.cachePath === undefined ? defaultModelCatalogCachePath() : options.cachePath
  const logger = options.logger || console

  let catalog = null
  let loaded = false
  let loadPromise = null
  let inflight = null
  let controller = null
  let error = null
  let errorAt = null
  let nextAttemptAt = 0
  let disposed = false

  function state() {
    const at = now()
    const status = !catalog ? 'unavailable' : at < catalog.expiresAt ? 'fresh' : 'stale'
    return { catalog, status, error, errorAt, ttlMs, fetching: Boolean(inflight) }
  }

  async function loadCache() {
    if (!cachePath) return
    try {
      const text = await fs.readFile(cachePath, 'utf8')
      const cached = normalizeCachedCatalog(JSON.parse(text))
      if (cached) catalog = cached
    } catch {}
  }

  async function ensureLoaded() {
    if (loaded) return
    if (!loadPromise) loadPromise = loadCache().finally(() => { loaded = true })
    await loadPromise
  }

  async function saveCache(value) {
    if (!cachePath) return
    await fs.mkdir(path.dirname(cachePath), { recursive: true })
    const temp = cachePath + '.tmp-' + process.pid
    try {
      await fs.writeFile(temp, JSON.stringify(value), 'utf8')
      await fs.rename(temp, cachePath)
    } catch (err) {
      try { await fs.unlink(temp) } catch {}
      throw err
    }
  }

  async function fetchCatalog() {
    if (typeof fetchImpl !== 'function') throw new Error('fetch unavailable')
    const localController = typeof AbortController === 'function' ? new AbortController() : null
    controller = localController
    const timer = localController ? setTimeout(() => localController.abort(), timeoutMs) : null
    try {
      const response = await fetchImpl(MODEL_CATALOG_URL, {
        method: 'GET',
        redirect: 'follow',
        headers: { Accept: 'application/json', 'User-Agent': USER_AGENT },
        signal: localController ? localController.signal : undefined,
      })
      if (!response || !response.ok) throw new Error('HTTP ' + (response ? response.status : 'error'))
      const declared = Number(response.headers && typeof response.headers.get === 'function' ? response.headers.get('content-length') : NaN)
      if (Number.isFinite(declared) && declared > maxBytes) throw new Error('models.dev response too large')
      const text = await response.text()
      if (typeof text !== 'string' || !text) throw new Error('empty models.dev response')
      if (text.length > maxBytes) throw new Error('models.dev response too large')
      return parseModelsDevCatalog(text, { fetchedAt: now(), ttlMs })
    } finally {
      if (timer) clearTimeout(timer)
      controller = null
    }
  }

  async function ensureFresh(optionsArg = {}) {
    await ensureLoaded()
    if (disposed) return state()
    const at = now()
    const force = optionsArg.force === true
    if (!force) {
      if (catalog && at < catalog.expiresAt) return state()
      if (at < nextAttemptAt) return state()
    }
    if (inflight) return inflight
    inflight = (async () => {
      try {
        const fetched = await fetchCatalog()
        catalog = fetched
        error = null
        errorAt = null
        nextAttemptAt = 0
        try {
          await saveCache(fetched)
        } catch (err) {
          logger.warn?.('[local-usage-cost] model catalog cache write failed: ' + (err && err.message ? err.message : String(err)))
        }
      } catch (err) {
        error = err && err.message ? err.message : String(err)
        errorAt = now()
        nextAttemptAt = errorAt + retryMs
        logger.warn?.('[local-usage-cost] model catalog refresh failed: ' + error)
      }
      return state()
    })().finally(() => { inflight = null })
    return inflight
  }

  function dispose() {
    disposed = true
    try { controller?.abort() } catch {}
  }

  return { ensureFresh, getState: state, dispose }
}

export function parseUsdCnyRatePayload(value, options = {}) {
  let data = value
  if (typeof value === 'string') {
    try { data = JSON.parse(value) } catch { throw new Error('invalid exchange-rate JSON') }
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('exchange-rate payload must be an object')
  const url = typeof options.url === 'string' && options.url ? options.url : FX_PRIMARY_URL
  if (/open\.er-api\.com/i.test(url) && typeof data.result === 'string' && data.result !== 'success') {
    throw new Error('exchange-rate provider returned ' + data.result)
  }
  if (typeof data.base_code === 'string' && data.base_code !== 'USD') throw new Error('exchange-rate base is not USD')
  if (typeof data.base === 'string' && data.base !== 'USD') throw new Error('exchange-rate base is not USD')
  const rate = data.rates && typeof data.rates === 'object' ? data.rates.CNY : undefined
  if (typeof rate !== 'number' || !Number.isFinite(rate) || rate <= 0) throw new Error('exchange-rate payload has no valid USD/CNY rate')
  const fetchedAt = Number.isFinite(options.fetchedAt) ? options.fetchedAt : Date.now()
  const ttlMs = Number.isFinite(options.ttlMs) && options.ttlMs > 0 ? options.ttlMs : FX_TTL_MS
  let source = 'exchange-rate API'
  let observedAt = fetchedAt
  if (/open\.er-api\.com/i.test(url)) {
    source = 'open.er-api.com'
    const unix = nonNegativeNumber(data.time_last_update_unix)
    if (unix !== undefined && unix > 0) observedAt = unix * 1000
  } else if (/frankfurter/i.test(url)) {
    source = 'frankfurter.dev (ECB)'
    if (typeof data.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(data.date)) {
      const parsed = Date.parse(data.date + 'T00:00:00Z')
      if (Number.isFinite(parsed)) observedAt = parsed
    }
  } else if (/exchangerate-api\.com/i.test(url)) {
    source = 'exchangerate-api.com'
    const unix = nonNegativeNumber(data.time_last_updated)
    if (unix !== undefined && unix > 0) observedAt = unix * 1000
  } else {
    try { source = new URL(url).hostname } catch {}
  }
  return {
    schemaVersion: FX_SCHEMA_VERSION,
    base: 'USD',
    quote: 'CNY',
    rate,
    source,
    sourceUrl: url,
    observedAt,
    fetchedAt,
    expiresAt: fetchedAt + ttlMs,
  }
}

function normalizeCachedRate(raw) {
  if (!raw || typeof raw !== 'object' || raw.schemaVersion !== FX_SCHEMA_VERSION) return null
  if (raw.base !== 'USD' || raw.quote !== 'CNY') return null
  if (typeof raw.rate !== 'number' || !Number.isFinite(raw.rate) || raw.rate <= 0) return null
  if (!Number.isFinite(raw.fetchedAt) || !Number.isFinite(raw.expiresAt) || raw.expiresAt <= raw.fetchedAt) return null
  return {
    schemaVersion: FX_SCHEMA_VERSION,
    base: 'USD',
    quote: 'CNY',
    rate: raw.rate,
    source: typeof raw.source === 'string' && raw.source ? raw.source : 'exchange-rate cache',
    sourceUrl: typeof raw.sourceUrl === 'string' ? raw.sourceUrl : null,
    observedAt: Number.isFinite(raw.observedAt) ? raw.observedAt : raw.fetchedAt,
    fetchedAt: raw.fetchedAt,
    expiresAt: raw.expiresAt,
  }
}

export function defaultExchangeRateCachePath(env = process.env) {
  const home = env && env.DSH_HOME ? env.DSH_HOME : path.join(os.homedir(), '.dsh')
  return path.join(home, 'cache', 'dsh-usage-cost', 'usd-cny-rate.json')
}

export function exchangeRateView(state, now = Date.now()) {
  const book = state && state.rateBook ? state.rateBook : null
  const status = state && state.status
    ? state.status
    : (!book ? 'unavailable' : now < book.expiresAt ? 'fresh' : 'stale')
  return {
    base: 'USD',
    quote: 'CNY',
    status,
    rate: book ? book.rate : null,
    source: book ? book.source : null,
    sourceUrl: book ? book.sourceUrl : null,
    observedAt: book ? book.observedAt : null,
    fetchedAt: book ? book.fetchedAt : null,
    expiresAt: book ? book.expiresAt : null,
    ttlMs: book ? book.expiresAt - book.fetchedAt : (state && state.ttlMs) || FX_TTL_MS,
    refreshError: Boolean(state && state.error),
    errorAt: state && state.errorAt ? state.errorAt : null,
  }
}

export function createExchangeRateService(options = {}) {
  const fetchImpl = options.fetchImpl === undefined ? globalThis.fetch : options.fetchImpl
  const now = typeof options.now === 'function' ? options.now : Date.now
  const ttlMs = Number.isFinite(options.ttlMs) && options.ttlMs > 0 ? options.ttlMs : FX_TTL_MS
  const retryMs = Number.isFinite(options.retryMs) && options.retryMs >= 0 ? options.retryMs : FX_RETRY_MS
  const timeoutMs = Number.isFinite(options.timeoutMs) && options.timeoutMs > 0 ? options.timeoutMs : FX_FETCH_TIMEOUT_MS
  const maxBytes = Number.isFinite(options.maxBytes) && options.maxBytes > 0 ? options.maxBytes : FX_MAX_BYTES
  const cachePath = options.cachePath === undefined ? defaultExchangeRateCachePath() : options.cachePath
  const logger = options.logger || console
  const urls = (Array.isArray(options.urls) && options.urls.length > 0 ? options.urls : [FX_PRIMARY_URL, FX_FALLBACK_URL])
    .filter((url) => typeof url === 'string' && url)

  let rateBook = null
  let loaded = false
  let loadPromise = null
  let inflight = null
  let controller = null
  let error = null
  let errorAt = null
  let nextAttemptAt = 0
  let disposed = false

  function state() {
    const at = now()
    const status = !rateBook ? 'unavailable' : at < rateBook.expiresAt ? 'fresh' : 'stale'
    return { rateBook, status, error, errorAt, ttlMs, fetching: Boolean(inflight) }
  }

  async function loadCache() {
    if (!cachePath) return
    try {
      const text = await fs.readFile(cachePath, 'utf8')
      const cached = normalizeCachedRate(JSON.parse(text))
      if (cached) rateBook = cached
    } catch {}
  }

  async function ensureLoaded() {
    if (loaded) return
    if (!loadPromise) loadPromise = loadCache().finally(() => { loaded = true })
    await loadPromise
  }

  async function saveCache(value) {
    if (!cachePath) return
    await fs.mkdir(path.dirname(cachePath), { recursive: true })
    const temp = cachePath + '.tmp-' + process.pid
    try {
      await fs.writeFile(temp, JSON.stringify(value), 'utf8')
      await fs.rename(temp, cachePath)
    } catch (err) {
      try { await fs.unlink(temp) } catch {}
      throw err
    }
  }

  async function fetchRateBook() {
    if (typeof fetchImpl !== 'function') throw new Error('fetch unavailable')
    if (urls.length === 0) throw new Error('no exchange-rate endpoints configured')
    let lastError = null
    for (const url of urls) {
      const localController = typeof AbortController === 'function' ? new AbortController() : null
      controller = localController
      const timer = localController ? setTimeout(() => localController.abort(), timeoutMs) : null
      try {
        const response = await fetchImpl(url, {
          method: 'GET',
          redirect: 'follow',
          headers: { Accept: 'application/json', 'User-Agent': USER_AGENT },
          signal: localController ? localController.signal : undefined,
        })
        if (!response || !response.ok) throw new Error('HTTP ' + (response ? response.status : 'error'))
        const declared = Number(response.headers && typeof response.headers.get === 'function' ? response.headers.get('content-length') : NaN)
        if (Number.isFinite(declared) && declared > maxBytes) throw new Error('exchange-rate response too large')
        const text = await response.text()
        if (typeof text !== 'string' || !text) throw new Error('empty exchange-rate response')
        if (text.length > maxBytes) throw new Error('exchange-rate response too large')
        return parseUsdCnyRatePayload(text, { url, fetchedAt: now(), ttlMs })
      } catch (err) {
        lastError = err
      } finally {
        if (timer) clearTimeout(timer)
        if (controller === localController) controller = null
      }
    }
    throw lastError || new Error('exchange-rate fetch failed')
  }

  async function ensureFresh(optionsArg = {}) {
    await ensureLoaded()
    if (disposed) return state()
    const at = now()
    const force = optionsArg.force === true
    if (!force) {
      if (rateBook && at < rateBook.expiresAt) return state()
      if (at < nextAttemptAt) return state()
    }
    if (inflight) return inflight
    inflight = (async () => {
      try {
        const fetched = await fetchRateBook()
        rateBook = fetched
        error = null
        errorAt = null
        nextAttemptAt = 0
        try {
          await saveCache(fetched)
        } catch (err) {
          logger.warn?.('[local-usage-cost] exchange-rate cache write failed: ' + (err && err.message ? err.message : String(err)))
        }
      } catch (err) {
        error = err && err.message ? err.message : String(err)
        errorAt = now()
        nextAttemptAt = errorAt + retryMs
        logger.warn?.('[local-usage-cost] exchange-rate refresh failed: ' + error)
      }
      return state()
    })().finally(() => { inflight = null })
    return inflight
  }

  function dispose() {
    disposed = true
    try { controller?.abort() } catch {}
  }

  return { ensureFresh, getState: state, dispose }
}

function beijingDate(ms) {
  if (!Number.isFinite(ms)) return null
  return new Date(ms + BEIJING_OFFSET_MS).toISOString().slice(0, 10)
}

function cleanCell(value) {
  return String(value ?? '')
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/[*_`]/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function tableCells(line) {
  const trimmed = String(line ?? '').trim()
  if (!trimmed.startsWith('|')) return null
  let body = trimmed.slice(1)
  if (body.endsWith('|')) body = body.slice(0, -1)
  return body.split('|').map((cell) => cell.trim())
}

function isSeparator(cells) {
  return Array.isArray(cells) && cells.length > 0 && cells.every((cell) => /^:?-{3,}:?$/.test(cell.replace(/\s+/g, '')))
}

function parsePrice(text) {
  const cleaned = cleanCell(text)
  if (/\$|USD|美元/i.test(cleaned)) throw new Error('unsupported pricing currency')
  const match = cleaned.replace(/,/g, '').match(/^(?:¥|￥|CNY\s*)?([0-9]+(?:\.[0-9]+)?)\s*(?:元|CNY)?$/i)
  if (!match) return null
  const value = Number(match[1])
  return Number.isFinite(value) && value >= 0 ? value : null
}

function addVersionAliases(target, version) {
  if (!version) return
  const normalized = normalizeModelName(version)
  if (!normalized) return
  target.add(normalized)
  const withoutBuild = normalized.replace(/-\d{4,8}$/, '')
  if (withoutBuild) target.add(withoutBuild)
}

function parseTable(markdown) {
  const lines = markdown.split(/\r?\n/)
  let header = null
  for (let index = 0; index < lines.length; index++) {
    const cells = tableCells(lines[index])
    if (!cells || isSeparator(cells)) continue
    const ids = []
    const footnotes = []
    for (let col = cells.length - 1; col > 0; col--) {
      const raw = cleanCell(cells[col])
      const match = raw.match(/^([a-z0-9][a-z0-9._-]*-[a-z0-9._-]+?)(?:\((\d+)\))?$/i)
      if (!match) break
      ids.unshift(match[1])
      footnotes.unshift(match[2] ? Number(match[2]) : null)
    }
    if (ids.length > 0) {
      header = { index, ids, footnotes }
      break
    }
  }
  if (!header) throw new Error('pricing table header not found')

  const count = header.ids.length
  const rates = header.ids.map(() => ({ hit: [null, null], miss: [null, null], write: [null, null], out: [null, null] }))
  const versions = header.ids.map(() => '')
  let sawPriceRow = false

  for (let index = header.index + 1; index < lines.length; index++) {
    const cells = tableCells(lines[index])
    if (!cells) break
    if (isSeparator(cells) || cells.length < count + 1) continue
    const modelValues = cells.slice(-count)
    const label = cells.slice(0, -count).map(cleanCell).join(' | ')

    if (/模型版本|model\s+version/i.test(label)) {
      modelValues.forEach((value, i) => { versions[i] = cleanCell(value) })
      continue
    }

    const isOffPeak = /空闲|off[\s-]?peak/i.test(label)
    const isPeak = !isOffPeak && /高峰|peak/i.test(label)
    if (!isOffPeak && !isPeak) continue
    if (!/百万\s*tokens|per\s+1m|million/i.test(label)) continue

    const bucket = /缓存未命中|cache\s*miss/i.test(label) ? 'miss'
      : /缓存命中|cache\s*hit/i.test(label) ? 'hit'
        : /输出|output/i.test(label) ? 'out'
          : null
    if (!bucket) continue
    const period = isPeak ? 1 : 0
    modelValues.forEach((raw, i) => {
      const value = parsePrice(raw)
      if (value === null) throw new Error(`invalid price for ${header.ids[i]}: ${raw}`)
      rates[i][bucket][period] = value
      if (bucket === 'miss') rates[i].write[period] = value
      sawPriceRow = true
    })
  }
  if (!sawPriceRow) throw new Error('pricing rows not found')

  const footnotes = new Map()
  for (const line of lines) {
    const match = line.trim().match(/^\((\d+)\)\s+(.+)$/)
    if (match) footnotes.set(Number(match[1]), match[2])
  }

  return header.ids.map((id, i) => {
    for (const bucket of ['hit', 'miss', 'write', 'out']) {
      for (const period of [0, 1]) {
        const value = rates[i][bucket][period]
        if (!Number.isFinite(value) || value < 0) {
          throw new Error(`missing ${bucket} price for ${id}`)
        }
      }
    }
    const aliases = new Set()
    const add = (value) => {
      const normalized = normalizeModelName(value)
      if (normalized) aliases.add(normalized)
    }
    add(id)
    addVersionAliases(aliases, versions[i])
    const footnoteId = header.footnotes[i]
    const footnote = footnoteId !== null ? footnotes.get(footnoteId) : null
    if (footnote) {
      for (const match of footnote.matchAll(/`([^`]+)`/g)) {
        if (MODEL_ID_RE.test(match[1])) add(match[1])
      }
    }
    return {
      id,
      version: versions[i],
      aliases: [...aliases],
      rates: rates[i],
    }
  })
}

export function parseDeepSeekPricingMarkdown(markdown, options = {}) {
  if (typeof markdown !== 'string' || !markdown.trim()) throw new Error('empty pricing document')
  const fetchedAt = Number.isFinite(options.fetchedAt) ? options.fetchedAt : Date.now()
  const ttlMs = Number.isFinite(options.ttlMs) && options.ttlMs > 0 ? options.ttlMs : PRICE_TTL_MS
  const models = parseTable(markdown)
  const seen = new Map()
  for (const entry of models) {
    for (const alias of entry.aliases) {
      const owner = seen.get(alias)
      if (owner && owner !== entry.id) throw new Error(`ambiguous model alias: ${alias}`)
      seen.set(alias, entry.id)
    }
  }
  return {
    schemaVersion: PRICE_SCHEMA_VERSION,
    currency: 'CNY',
    unit: 'CNY per 1M tokens',
    source: PRICE_SOURCE_NAME,
    sourceUrl: PRICE_SOURCE_URL,
    markdownUrl: PRICE_MARKDOWN_URL,
    fetchedAt,
    expiresAt: fetchedAt + ttlMs,
    checkedAt: beijingDate(fetchedAt),
    models,
  }
}

function normalizeCachedBook(raw) {
  if (!raw || typeof raw !== 'object') return null
  if (raw.schemaVersion !== PRICE_SCHEMA_VERSION) return null
  if (!Number.isFinite(raw.fetchedAt) || !Number.isFinite(raw.expiresAt) || raw.expiresAt <= raw.fetchedAt) return null
  if (!Array.isArray(raw.models) || raw.models.length === 0) return null
  const models = []
  for (const entry of raw.models) {
    if (!entry || typeof entry.id !== 'string' || !entry.rates) return null
    const rates = {}
    for (const bucket of ['hit', 'miss', 'write', 'out']) {
      const pair = entry.rates[bucket]
      if (!Array.isArray(pair) || pair.length !== 2 || pair.some((n) => !Number.isFinite(n) || n < 0)) return null
      rates[bucket] = [pair[0], pair[1]]
    }
    const aliases = Array.isArray(entry.aliases)
      ? entry.aliases.filter((alias) => typeof alias === 'string' && alias)
      : []
    const idKey = normalizeModelName(entry.id)
    if (!aliases.includes(idKey)) aliases.unshift(idKey)
    models.push({ id: entry.id, version: typeof entry.version === 'string' ? entry.version : '', aliases, rates })
  }
  return {
    schemaVersion: PRICE_SCHEMA_VERSION,
    currency: 'CNY',
    unit: 'CNY per 1M tokens',
    source: PRICE_SOURCE_NAME,
    sourceUrl: PRICE_SOURCE_URL,
    markdownUrl: PRICE_MARKDOWN_URL,
    fetchedAt: raw.fetchedAt,
    expiresAt: raw.expiresAt,
    checkedAt: beijingDate(raw.fetchedAt),
    models,
  }
}

export function pricingView(state, now = Date.now()) {
  const book = state && state.book ? state.book : null
  const status = state && state.status
    ? state.status
    : (!book ? 'unavailable' : now < book.expiresAt ? 'fresh' : 'stale')
  return {
    currency: 'CNY',
    symbol: '¥',
    unit: 'CNY per 1M tokens',
    timezone: 'Asia/Shanghai',
    holidayYears: [2026],
    status,
    source: PRICE_SOURCE_NAME,
    sourceUrl: PRICE_SOURCE_URL,
    markdownUrl: PRICE_MARKDOWN_URL,
    checkedAt: book ? book.checkedAt : null,
    fetchedAt: book ? book.fetchedAt : null,
    expiresAt: book ? book.expiresAt : null,
    ttlMs: book ? book.expiresAt - book.fetchedAt : (state && state.ttlMs) || PRICE_TTL_MS,
    refreshError: Boolean(state && state.error),
    errorAt: state && state.errorAt ? state.errorAt : null,
    models: book
      ? book.models.map((entry) => ({
        id: entry.id,
        version: entry.version,
        rates: {
          hit: [...entry.rates.hit],
          miss: [...entry.rates.miss],
          write: [...entry.rates.write],
          out: [...entry.rates.out],
        },
      }))
      : [],
  }
}

export function defaultPriceCachePath(env = process.env) {
  const home = env && env.DSH_HOME ? env.DSH_HOME : path.join(os.homedir(), '.dsh')
  return path.join(home, 'cache', 'dsh-usage-cost', 'deepseek-pricing.json')
}

export function createPricingService(options = {}) {
  const fetchImpl = options.fetchImpl === undefined ? globalThis.fetch : options.fetchImpl
  const now = typeof options.now === 'function' ? options.now : Date.now
  const ttlMs = Number.isFinite(options.ttlMs) && options.ttlMs > 0 ? options.ttlMs : PRICE_TTL_MS
  const retryMs = Number.isFinite(options.retryMs) && options.retryMs >= 0 ? options.retryMs : PRICE_RETRY_MS
  const timeoutMs = Number.isFinite(options.timeoutMs) && options.timeoutMs > 0 ? options.timeoutMs : PRICE_FETCH_TIMEOUT_MS
  const cachePath = options.cachePath === undefined ? defaultPriceCachePath() : options.cachePath
  const logger = options.logger || console

  let book = null
  let loaded = false
  let loadPromise = null
  let inflight = null
  let controller = null
  let error = null
  let errorAt = null
  let nextAttemptAt = 0
  let disposed = false

  function state() {
    const at = now()
    const status = !book ? 'unavailable' : at < book.expiresAt ? 'fresh' : 'stale'
    return { book, status, error, errorAt, ttlMs, fetching: Boolean(inflight) }
  }

  async function loadCache() {
    if (!cachePath) return
    try {
      const text = await fs.readFile(cachePath, 'utf8')
      const cached = normalizeCachedBook(JSON.parse(text))
      if (cached) book = cached
    } catch {}
  }

  async function ensureLoaded() {
    if (loaded) return
    if (!loadPromise) {
      loadPromise = loadCache().finally(() => { loaded = true })
    }
    await loadPromise
  }

  async function saveCache(value) {
    if (!cachePath) return
    await fs.mkdir(path.dirname(cachePath), { recursive: true })
    const temp = cachePath + '.tmp-' + process.pid
    try {
      await fs.writeFile(temp, JSON.stringify(value), 'utf8')
      await fs.rename(temp, cachePath)
    } catch (err) {
      try { await fs.unlink(temp) } catch {}
      throw err
    }
  }

  async function fetchBook() {
    if (typeof fetchImpl !== 'function') throw new Error('fetch unavailable')
    const localController = typeof AbortController === 'function' ? new AbortController() : null
    controller = localController
    const timer = localController ? setTimeout(() => localController.abort(), timeoutMs) : null
    try {
      const response = await fetchImpl(PRICE_MARKDOWN_URL, {
        method: 'GET',
        redirect: 'follow',
        headers: {
          Accept: 'text/markdown, text/plain;q=0.9, */*;q=0.1',
          'User-Agent': USER_AGENT,
        },
        signal: localController ? localController.signal : undefined,
      })
      if (!response || !response.ok) throw new Error('HTTP ' + (response ? response.status : 'error'))
      const declared = Number(response.headers && typeof response.headers.get === 'function' ? response.headers.get('content-length') : NaN)
      if (Number.isFinite(declared) && declared > PRICE_MAX_BYTES) throw new Error('pricing response too large')
      const text = await response.text()
      if (typeof text !== 'string' || !text) throw new Error('empty pricing response')
      if (text.length > PRICE_MAX_BYTES) throw new Error('pricing response too large')
      return parseDeepSeekPricingMarkdown(text, { fetchedAt: now(), ttlMs })
    } finally {
      if (timer) clearTimeout(timer)
      controller = null
    }
  }

  async function ensureFresh(options = {}) {
    await ensureLoaded()
    if (disposed) return state()
    const at = now()
    const force = options.force === true
    if (!force) {
      if (book && at < book.expiresAt) return state()
      if (at < nextAttemptAt) return state()
    }
    if (inflight) return inflight
    inflight = (async () => {
      try {
        const fetched = await fetchBook()
        book = fetched
        error = null
        errorAt = null
        nextAttemptAt = 0
        try {
          await saveCache(fetched)
        } catch (err) {
          logger.warn?.('[local-usage-cost] pricing cache write failed: ' + (err && err.message ? err.message : String(err)))
        }
      } catch (err) {
        error = err && err.message ? err.message : String(err)
        errorAt = now()
        nextAttemptAt = errorAt + retryMs
        logger.warn?.('[local-usage-cost] pricing refresh failed: ' + error)
      }
      return state()
    })().finally(() => { inflight = null })
    return inflight
  }

  function dispose() {
    disposed = true
    try { controller?.abort() } catch {}
  }

  return { ensureFresh, getState: state, dispose }
}
