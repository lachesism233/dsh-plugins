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
          'User-Agent': 'dsh-usage-cost/0.5.0',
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
