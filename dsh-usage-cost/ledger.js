/** Pure ledger: folds session usage, prices samples with an official price book, and aggregates snapshots. */
import { DEFAULT_USD_CNY_RATE, pricingView, resolveCatalogPrice, resolveModelPrice } from './pricing.js'

export const CURRENCY = 'CNY'
export const SYMBOL = '¥'
export const TIMEZONE = 'Asia/Shanghai'
export const RANGE_IDS = ['all', '30d', '7d', '24h', 'today']

// Chinese statutory holidays in 2026 are off-peak all day; other years fall back to weekdays.
const HOLIDAYS_2026 = new Set([
  '2026-01-01', '2026-01-02', '2026-01-03',
  '2026-02-15', '2026-02-16', '2026-02-17', '2026-02-18', '2026-02-19',
  '2026-02-20', '2026-02-21', '2026-02-22', '2026-02-23',
  '2026-04-04', '2026-04-05', '2026-04-06',
  '2026-05-01', '2026-05-02', '2026-05-03', '2026-05-04', '2026-05-05',
  '2026-06-19', '2026-06-20', '2026-06-21',
  '2026-09-25', '2026-09-26', '2026-09-27',
  '2026-10-01', '2026-10-02', '2026-10-03', '2026-10-04',
  '2026-10-05', '2026-10-06', '2026-10-07',
])

const BEIJING_OFFSET_MS = 8 * 60 * 60 * 1000
const DAY_MS = 24 * 60 * 60 * 1000
const HOUR_MS = 60 * 60 * 1000
const MINUTE_MS = 60 * 1000
const MAX_DATE_MS = 8.64e15 - BEIJING_OFFSET_MS

/** Real Date instants only; untimed usage is skipped rather than forced onto a day. */
export function validTime(value) {
  return typeof value === 'number' && Number.isFinite(value) && Math.abs(value) <= MAX_DATE_MS
}

/** Beijing peak: Mon–Fri 09:00–12:00 and 14:00–18:00, excluding listed holidays. */
export function isPeakTime(timeMs) {
  const ms = Number(timeMs)
  if (!Number.isFinite(ms)) return false
  const d = new Date(ms + BEIJING_OFFSET_MS)
  const day = d.getUTCDay()
  if (day === 0 || day === 6) return false
  const date = d.toISOString().slice(0, 10)
  if (HOLIDAYS_2026.has(date)) return false
  const minutes = d.getUTCHours() * 60 + d.getUTCMinutes()
  return (minutes >= 9 * 60 && minutes < 12 * 60)
    || (minutes >= 14 * 60 && minutes < 18 * 60)
}

function count(value) {
  if (value === undefined || value === null) return 0
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : undefined
}

/**
 * Price one sample in nano-CNY using the model's exact entry in the official book.
 * Unknown models are returned as unpriced instead of borrowing another model's rates.
 */
export function priceUsage(model, buckets, timeMs, priceBook, provider = null) {
  const entry = resolveModelPrice(priceBook, model)
  const peak = isPeakTime(timeMs)
  const index = peak ? 1 : 0
  if (!entry) {
    const catalogEntry = resolveCatalogPrice(priceBook, provider, model)
    if (catalogEntry) {
      const fx = Number.isFinite(priceBook && priceBook.usdCnyRate) && priceBook.usdCnyRate > 0
        ? priceBook.usdCnyRate
        : DEFAULT_USD_CNY_RATE
      const inputTotal = buckets.input + buckets.read + buckets.write
      let rates = catalogEntry.cost
      let matchedAbove = -1
      for (const tier of rates.tiers || []) {
        if (inputTotal > tier.inputTokensAbove && tier.inputTokensAbove > matchedAbove) {
          rates = tier
          matchedAbove = tier.inputTokensAbove
        }
      }
      const inputNano = Math.round(buckets.input * rates.input * fx * 1000)
      const cacheReadNano = Math.round(buckets.read * rates.cacheRead * fx * 1000)
      const cacheWriteNano = Math.round(buckets.write * rates.cacheWrite * fx * 1000)
      const outputNano = Math.round(buckets.output * rates.output * fx * 1000)
      const savedNano = Math.round(buckets.read * Math.max(0, rates.input - rates.cacheRead) * fx * 1000)
      return {
        costNano: inputNano + cacheReadNano + cacheWriteNano + outputNano,
        inputNano,
        cacheReadNano,
        cacheWriteNano,
        outputNano,
        savedNano,
        peak,
        priced: true,
        pricingModel: catalogEntry.id,
        pricingVersion: catalogEntry.name || null,
      }
    }
    return {
      costNano: 0, inputNano: 0, cacheReadNano: 0, cacheWriteNano: 0, outputNano: 0,
      savedNano: 0, peak, priced: false, pricingModel: null, pricingVersion: null,
    }
  }
  const price = entry.rates
  const inputNano = Math.round(buckets.input * price.miss[index] * 1000)
  const cacheReadNano = Math.round(buckets.read * price.hit[index] * 1000)
  const cacheWriteNano = Math.round(buckets.write * price.write[index] * 1000)
  const outputNano = Math.round(buckets.output * price.out[index] * 1000)
  const savedNano = Math.round(buckets.read * (price.miss[index] - price.hit[index]) * 1000)
  return {
    costNano: inputNano + cacheReadNano + cacheWriteNano + outputNano,
    inputNano,
    cacheReadNano,
    cacheWriteNano,
    outputNano,
    savedNano,
    peak,
    priced: true,
    pricingModel: entry.id,
    pricingVersion: entry.version,
  }
}

/** Estimated cost of one usage sample in nano-CNY (0 when the model is unpriced). */
export function costNanoFor(model, buckets, timeMs, priceBook, provider = null) {
  return priceUsage(model, buckets, timeMs, priceBook, provider).costNano
}

export function emptyTokens() {
  return {
    uncachedInputTokens: 0,
    cacheReadTokens: 0,
    cacheWriteTokens: 0,
    outputTokens: 0,
    reasoningTokens: 0,
    totalTokens: 0,
  }
}

function addTokens(target, source) {
  target.uncachedInputTokens += source.uncachedInputTokens
  target.cacheReadTokens += source.cacheReadTokens
  target.cacheWriteTokens += source.cacheWriteTokens
  target.outputTokens += source.outputTokens
  target.reasoningTokens += source.reasoningTokens
  target.totalTokens += source.totalTokens
  return target
}

/** Create a per-session ledger with an optional SessionHeader and official price book. */
export function createLedger(header, priceBook = null) {
  const ledger = {
    meta: {
      id: null,
      title: '',
      cwd: '',
      origin: 'user',
      depth: 0,
      parentSession: null,
      agentPreset: null,
      createdAt: null,
      inheritedExcluded: false,
    },
    samples: [],
    last: null,
    provider: null,
    model: null,
    priceBook,
    maxSeq: -1,
  }
  if (header) applyHeader(ledger, header)
  return ledger
}

/** Merge title, cwd, origin, timestamps and route metadata from a SessionHeader. */
export function applyHeader(ledger, header) {
  if (!ledger || !header || typeof header !== 'object') return ledger
  const meta = ledger.meta
  if (typeof header.id === 'string' && header.id) meta.id = header.id
  if (Number.isFinite(header.createdAt)) meta.createdAt = header.createdAt
  if (typeof header.cwd === 'string' && header.cwd) meta.cwd = header.cwd
  if (typeof header.origin === 'string' && header.origin) meta.origin = header.origin
  if (Number.isSafeInteger(header.delegationDepth) && header.delegationDepth >= 0) meta.depth = header.delegationDepth
  if (typeof header.parentSession === 'string' && header.parentSession) meta.parentSession = header.parentSession
  if (typeof header.agentPreset === 'string' && header.agentPreset) meta.agentPreset = header.agentPreset
  return ledger
}

/** Latest usage sample embedded in an AssistantStreamRecord list. */
function streamUsage(stream) {
  if (!Array.isArray(stream)) return undefined
  let usage
  for (const record of stream) {
    if (record && record.type === 'chunk' && record.chunk
      && record.chunk.type === 'usage' && record.chunk.usage) {
      usage = record.chunk.usage
    }
  }
  return usage
}

function setModel(ledger, provider, model) {
  if (typeof provider === 'string' && provider) ledger.provider = provider
  if (typeof model === 'string' && model) ledger.model = model
}

/**
 * Fold one durable session event into a ledger. Samples are kept individually
 * so snapshot ranges can slice them without rereading session logs.
 */
export function applyEvent(ledger, event) {
  if (!ledger || !event || typeof event.type !== 'string') return ledger
  if (typeof event.seq === 'number' && event.seq > ledger.maxSeq) ledger.maxSeq = event.seq

  switch (event.type) {
    case 'request/header': {
      const config = event.data && event.data.header && event.data.header.config
      if (config) setModel(ledger, config.provider, config.model)
      return ledger
    }
    case 'model/selection': {
      const data = event.data || {}
      setModel(ledger, data.provider, data.model)
      return ledger
    }
    case 'session/title': {
      const title = event.data && event.data.title
      if (typeof title === 'string' && title.trim()) ledger.meta.title = title.trim()
      return ledger
    }
    case 'llm/retry-started': {
      const data = event.data || {}
      if (ledger.last && ledger.last.turn === data.turn && ledger.last.step === data.step) {
        ledger.last = null
      }
      return ledger
    }
    case 'assistant/message':
    case 'assistant/attempt':
      break
    default:
      return ledger
  }

  const data = event.data || {}
  if (event.type === 'assistant/message') {
    const source = data.message && data.message.source
    if (source) setModel(ledger, source.provider, source.model)
  }
  const sample = event.type === 'assistant/message'
    ? (data.usage !== undefined ? data.usage : streamUsage(data.stream))
    : streamUsage(data.stream)
  if (!sample || typeof sample !== 'object') return ledger

  const { turn, step } = data
  if (!Number.isSafeInteger(turn) || !Number.isSafeInteger(step) || turn < 0 || step < 0) return ledger

  const input = count(sample.inputTokens)
  const output = count(sample.outputTokens)
  const read = count(sample.cacheReadTokens)
  const write = count(sample.cacheWriteTokens)
  const reasoning = count(sample.reasoningTokens)
  if (input === undefined || output === undefined || read === undefined
    || write === undefined || reasoning === undefined) return ledger
  if (!validTime(event.time)) return ledger

  const buckets = { input, read, write, output }
  const previous = ledger.last && ledger.last.turn === turn && ledger.last.step === step
    ? ledger.last
    : null
  const previousRecord = previous ? ledger.samples[previous.sampleIndex] : null
  // Match the shipped tokenUsage projection: an equal-bucket restatement of the
  // same (turn, step) keeps the first settled sample, timestamp, route and cost.
  if (previousRecord && previousRecord.tokens.uncachedInputTokens === input
    && previousRecord.tokens.cacheReadTokens === read
    && previousRecord.tokens.cacheWriteTokens === write
    && previousRecord.tokens.outputTokens === output) {
    // Only the display-only reasoning count may be corrected later.
    if (reasoning !== previousRecord.tokens.reasoningTokens) {
      ledger.samples[previous.sampleIndex] = {
        ...previousRecord,
        tokens: { ...previousRecord.tokens, reasoningTokens: reasoning },
      }
    }
    return ledger
  }

  const cost = priceUsage(ledger.model, buckets, event.time, ledger.priceBook, ledger.provider)
  const tokens = emptyTokens()
  tokens.uncachedInputTokens = input
  tokens.cacheReadTokens = read
  tokens.cacheWriteTokens = write
  tokens.outputTokens = output
  tokens.reasoningTokens = reasoning
  tokens.totalTokens = input + read + write + output

  const record = {
    time: event.time,
    turn,
    step,
    provider: ledger.provider,
    model: ledger.model,
    tokens,
    costNano: cost.costNano,
    costByBucket: {
      inputNano: cost.inputNano,
      cacheReadNano: cost.cacheReadNano,
      cacheWriteNano: cost.cacheWriteNano,
      outputNano: cost.outputNano,
    },
    savedNano: cost.savedNano,
    peak: cost.peak,
    priced: cost.priced,
    pricingModel: cost.pricingModel,
    pricingVersion: cost.pricingVersion,
  }
  if (previous) {
    ledger.samples[previous.sampleIndex] = record
    ledger.last = { turn, step, sampleIndex: previous.sampleIndex }
  } else {
    const sampleIndex = ledger.samples.length
    ledger.samples.push(record)
    ledger.last = { turn, step, sampleIndex }
  }
  return ledger
}

/** Metadata-only fold for inherited prefixes: keep context, skip parent usage. */
export function applyMetadataEvent(ledger, event) {
  if (!ledger || !event || typeof event.type !== 'string') return ledger
  if (typeof event.seq === 'number' && event.seq > ledger.maxSeq) ledger.maxSeq = event.seq
  const data = event.data || {}
  if (event.type === 'request/header') {
    const config = data.header && data.header.config
    if (config) setModel(ledger, config.provider, config.model)
  } else if (event.type === 'model/selection') {
    setModel(ledger, data.provider, data.model)
  } else if (event.type === 'session/title') {
    const title = data.title
    if (typeof title === 'string' && title.trim()) ledger.meta.title = title.trim()
  } else if (event.type === 'assistant/message') {
    const source = data.message && data.message.source
    if (source) setModel(ledger, source.provider, source.model)
  }
  return ledger
}

// Beijing calendar helpers (fixed UTC+8, no DST).
export function beijingDate(timeMs) {
  const ms = Number(timeMs)
  if (!validTime(ms)) return null
  return new Date(ms + BEIJING_OFFSET_MS).toISOString().slice(0, 10)
}

export function beijingDayStart(date) {
  return Date.parse(`${date}T00:00:00+08:00`)
}

export function shiftDate(date, days) {
  const [year, month, day] = date.split('-').map(Number)
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10)
}

export function listDates(startDate, endDate) {
  const out = []
  if (!startDate || !endDate || startDate > endDate) return out
  let cursor = startDate
  for (let i = 0; i < 36600 && cursor <= endDate; i++) {
    out.push(cursor)
    cursor = shiftDate(cursor, 1)
  }
  return out
}

/** Resolve a range id to its Beijing-date window; `today` is the current calendar day. */
export function rangeWindow(range, now = Date.now()) {
  const at = validTime(now) ? now : Date.now()
  const endDate = beijingDate(at)
  if (range === '24h') {
    const startAt = at - DAY_MS
    return { range: '24h', startDate: beijingDate(startAt), endDate, startAt, endAt: at }
  }
  const days = range === 'today' ? 1 : range === '7d' ? 7 : range === '30d' ? 30 : null
  if (days === null) {
    return { range: 'all', startDate: null, endDate, startAt: null, endAt: at }
  }
  const startDate = shiftDate(endDate, -(days - 1))
  return { range, startDate, endDate, startAt: beijingDayStart(startDate), endAt: at }
}

function emptyCounter() {
  return {
    tokens: emptyTokens(),
    costNano: 0,
    costByBucket: { inputNano: 0, cacheReadNano: 0, cacheWriteNano: 0, outputNano: 0 },
    savedNano: 0,
    peakCostNano: 0,
    offPeakCostNano: 0,
    peakRequests: 0,
    offPeakRequests: 0,
    requests: 0,
    unpricedRequests: 0,
    unpricedTokens: 0,
    firstAt: null,
    lastAt: null,
  }
}

function accumulate(counter, sample) {
  addTokens(counter.tokens, sample.tokens)
  counter.costNano += sample.costNano
  counter.costByBucket.inputNano += sample.costByBucket.inputNano
  counter.costByBucket.cacheReadNano += sample.costByBucket.cacheReadNano
  counter.costByBucket.cacheWriteNano += sample.costByBucket.cacheWriteNano
  counter.costByBucket.outputNano += sample.costByBucket.outputNano
  counter.savedNano += sample.savedNano
  if (sample.peak) {
    counter.peakCostNano += sample.costNano
    counter.peakRequests += 1
  } else {
    counter.offPeakCostNano += sample.costNano
    counter.offPeakRequests += 1
  }
  counter.requests += 1
  if (!sample.priced) {
    counter.unpricedRequests += 1
    counter.unpricedTokens += sample.tokens.totalTokens
  }
  if (sample.time !== null) {
    if (counter.firstAt === null || sample.time < counter.firstAt) counter.firstAt = sample.time
    if (counter.lastAt === null || sample.time > counter.lastAt) counter.lastAt = sample.time
  }
  return counter
}

function copyCounter(counter) {
  return {
    tokens: { ...counter.tokens },
    costNano: counter.costNano,
    costByBucket: { ...counter.costByBucket },
    savedNano: counter.savedNano,
    peakCostNano: counter.peakCostNano,
    offPeakCostNano: counter.offPeakCostNano,
    peakRequests: counter.peakRequests,
    offPeakRequests: counter.offPeakRequests,
    requests: counter.requests,
    unpricedRequests: counter.unpricedRequests,
    unpricedTokens: counter.unpricedTokens,
    firstAt: counter.firstAt,
    lastAt: counter.lastAt,
  }
}

function accumulateTimeBucket(map, time, sample) {
  let bucket = map.get(time)
  if (!bucket) {
    bucket = {
      time, costNano: 0, tokens: 0, requests: 0, savedNano: 0,
      unpricedRequests: 0, unpricedTokens: 0,
    }
    map.set(time, bucket)
  }
  bucket.costNano += sample.costNano
  bucket.tokens += sample.tokens.totalTokens
  bucket.requests += 1
  bucket.savedNano += sample.savedNano
  if (!sample.priced) {
    bucket.unpricedRequests += 1
    bucket.unpricedTokens += sample.tokens.totalTokens
  }
}

function sortedTimeBuckets(map) {
  return [...map.values()].sort((a, b) => a.time - b.time)
}

function modelKeyOf(provider, model) {
  return `${provider || ''}::${model || ''}`
}

function workspaceName(cwd) {
  if (!cwd) return ''
  const parts = String(cwd).split(/[\\/]+/).filter(Boolean)
  return parts.length > 0 ? parts[parts.length - 1] : String(cwd)
}

/** Build the range-scoped snapshot consumed by the dashboard and sidebar badge. */
export function buildSnapshot(ledgers, options = {}) {
  const now = validTime(options.now) ? options.now : Date.now()
  const range = RANGE_IDS.includes(options.range) ? options.range : 'all'
  const window = rangeWindow(range, now)
  const startAt = window.startAt

  const overall = emptyCounter()
  const allDates = new Set()
  const allTurns = new Set()
  const modelMap = new Map()
  const workspaceMap = new Map()
  const originMap = new Map()
  const dayMap = new Map()
  const heatCostNano = new Array(168).fill(0)
  const heatTokens = new Array(168).fill(0)
  const heatRequests = new Array(168).fill(0)
  const hourMap = new Map()
  const minuteMap = new Map()
  const sessions = []

  for (const [id, ledger] of ledgers) {
    const sessionCounter = emptyCounter()
    const sessionDates = new Set()
    const sessionTurns = new Set()
    const sessionModelMap = new Map()
    let firstSampleTime = null
    let lastSampleTime = null
    const meta = ledger.meta || {}

    for (const sample of ledger.samples) {
      // Closed window [startAt, now]; invalid timestamps never enter totals or days.
      if (!validTime(sample.time) || sample.time > now) continue
      if (startAt !== null && sample.time < startAt) continue
      accumulate(sessionCounter, sample)
      accumulate(overall, sample)
      sessionTurns.add(sample.turn)
      allTurns.add(`${id}:${sample.turn}`)

      const date = beijingDate(sample.time)
      if (date !== null) {
        sessionDates.add(date)
        allDates.add(date)
      }
      if (firstSampleTime === null || sample.time < firstSampleTime) firstSampleTime = sample.time
      if (lastSampleTime === null || sample.time > lastSampleTime) lastSampleTime = sample.time

      const mKey = modelKeyOf(sample.provider, sample.model)
      let m = modelMap.get(mKey)
      if (!m) {
        m = {
          key: mKey,
          provider: sample.provider,
          model: sample.model,
          pricingModel: sample.pricingModel || null,
          pricingVersion: sample.pricingVersion || null,
          ...emptyCounter(),
          sessionIds: new Set(),
        }
        modelMap.set(mKey, m)
      }
      accumulate(m, sample)
      m.sessionIds.add(id)
      let used = sessionModelMap.get(mKey)
      if (!used) {
        used = {
          key: mKey, provider: sample.provider, model: sample.model,
          pricingModel: sample.pricingModel || null, pricingVersion: sample.pricingVersion || null,
          costNano: 0, totalTokens: 0,
        }
        sessionModelMap.set(mKey, used)
      }
      used.costNano += sample.costNano
      used.totalTokens += sample.tokens.totalTokens

      const wKey = meta.cwd || ''
      let w = workspaceMap.get(wKey)
      if (!w) {
        w = { key: wKey, cwd: wKey, name: workspaceName(wKey), ...emptyCounter(), sessionIds: new Set() }
        workspaceMap.set(wKey, w)
      }
      accumulate(w, sample)
      w.sessionIds.add(id)

      const oKey = meta.origin || 'user'
      let o = originMap.get(oKey)
      if (!o) {
        o = { origin: oKey, ...emptyCounter(), sessionIds: new Set() }
        originMap.set(oKey, o)
      }
      accumulate(o, sample)
      o.sessionIds.add(id)

      if (date !== null) {
        let day = dayMap.get(date)
        if (!day) {
          day = {
            date, costNano: 0, tokens: 0, requests: 0, savedNano: 0,
            unpricedRequests: 0, unpricedTokens: 0, sessionIds: new Set(),
          }
          dayMap.set(date, day)
        }
        day.costNano += sample.costNano
        day.tokens += sample.tokens.totalTokens
        day.requests += 1
        day.savedNano += sample.savedNano
        if (!sample.priced) {
          day.unpricedRequests += 1
          day.unpricedTokens += sample.tokens.totalTokens
        }
        day.sessionIds.add(id)

        const local = new Date(sample.time + BEIJING_OFFSET_MS)
        const weekday = (local.getUTCDay() + 6) % 7 // 0 = Monday … 6 = Sunday
        const hour = local.getUTCHours()
        const cell = weekday * 24 + hour
        heatCostNano[cell] += sample.costNano
        heatTokens[cell] += sample.tokens.totalTokens
        heatRequests[cell] += 1
        accumulateTimeBucket(hourMap, Math.floor(sample.time / HOUR_MS) * HOUR_MS, sample)
        if (range === 'today' || range === '24h') accumulateTimeBucket(minuteMap, Math.floor(sample.time / MINUTE_MS) * MINUTE_MS, sample)
      }
    }

    if (sessionCounter.requests === 0) continue
    const turns = sessionTurns.size
    // A session belongs to a model only if that model contributed usage.
    const usedModels = [...sessionModelMap.values()]
      .sort((a, b) => (b.costNano - a.costNano) || (b.totalTokens - a.totalTokens))
      .map((entry) => ({
        key: entry.key,
        provider: entry.provider,
        model: entry.model,
        pricingModel: entry.pricingModel,
        pricingVersion: entry.pricingVersion,
        costNano: entry.costNano,
        totalTokens: entry.totalTokens,
      }))
    const primaryModel = usedModels[0] || null
    const model = primaryModel ? primaryModel.model : null
    const provider = primaryModel ? primaryModel.provider : null
    sessions.push({
      id,
      title: meta.title || '',
      cwd: meta.cwd || '',
      origin: meta.origin || 'user',
      depth: meta.depth || 0,
      parentSession: meta.parentSession || null,
      agentPreset: meta.agentPreset || null,
      createdAt: meta.createdAt ?? null,
      provider,
      model,
      modelKey: modelKeyOf(provider, model),
      modelKeys: usedModels.map((entry) => entry.key),
      models: usedModels,
      mixedModels: usedModels.length > 1,
      pricingModel: primaryModel ? primaryModel.pricingModel : null,
      pricingVersion: primaryModel ? primaryModel.pricingVersion : null,
      inheritedExcluded: meta.inheritedExcluded === true,
      activeDays: sessionDates.size,
      turns,
      ...copyCounter(sessionCounter),
    })
  }

  sessions.sort((a, b) => (b.costNano - a.costNano) || (b.tokens.totalTokens - a.tokens.totalTokens) || ((b.lastAt || 0) - (a.lastAt || 0)))

  const models = [...modelMap.values()].map((entry) => ({
    key: entry.key,
    provider: entry.provider,
    model: entry.model,
    pricingModel: entry.pricingModel,
    pricingVersion: entry.pricingVersion,
    sessions: entry.sessionIds.size,
    ...copyCounter(entry),
  })).sort((a, b) => (b.costNano - a.costNano) || (b.tokens.totalTokens - a.tokens.totalTokens))

  const workspaces = [...workspaceMap.values()].map((entry) => ({
    key: entry.key,
    cwd: entry.cwd,
    name: entry.name,
    sessions: entry.sessionIds.size,
    ...copyCounter(entry),
  })).sort((a, b) => (b.costNano - a.costNano) || (b.tokens.totalTokens - a.tokens.totalTokens))

  const origins = [...originMap.values()].map((entry) => ({
    origin: entry.origin,
    sessions: entry.sessionIds.size,
    ...copyCounter(entry),
  })).sort((a, b) => (b.costNano - a.costNano) || (b.tokens.totalTokens - a.tokens.totalTokens))

  const startDate = window.startDate !== null
    ? window.startDate
    : (overall.firstAt !== null ? beijingDate(overall.firstAt) : window.endDate)
  const endDate = window.endDate
  const days = []
  if (overall.requests > 0) {
    for (const date of listDates(startDate, endDate)) {
      const day = dayMap.get(date)
      days.push({
        date,
        costNano: day ? day.costNano : 0,
        tokens: day ? day.tokens : 0,
        requests: day ? day.requests : 0,
        savedNano: day ? day.savedNano : 0,
        unpricedRequests: day ? day.unpricedRequests : 0,
        unpricedTokens: day ? day.unpricedTokens : 0,
        sessions: day ? day.sessionIds.size : 0,
      })
    }
  }
  const hours = sortedTimeBuckets(hourMap)
  const minutes = (range === 'today' || range === '24h') ? sortedTimeBuckets(minuteMap) : []

  return {
    ok: true,
    snapshotVersion: 5,
    generatedAt: now,
    range: {
      id: range,
      startAt: window.startAt !== null ? window.startAt : overall.firstAt,
      endAt: now,
      startDate,
      endDate,
      timezone: TIMEZONE,
    },
    currency: CURRENCY,
    symbol: SYMBOL,
    timezone: TIMEZONE,
    incomplete: options.incomplete === true,
    failedSessions: Number.isSafeInteger(options.failedSessions) ? options.failedSessions : 0,
    scannedSessions: ledgers.size,
    stats: {
      ...copyCounter(overall),
      sessions: sessions.length,
      turns: allTurns.size,
      activeDays: allDates.size,
    },
    models,
    workspaces,
    origins,
    days,
    hours,
    minutes,
    heatmap: {
      // Monday-first weekday × Beijing hour.
      costNano: heatCostNano,
      tokens: heatTokens,
      requests: heatRequests,
    },
    sessions,
    pricing: options.pricing || pricingView(null),
  }
}

// Lightweight snapshot for the sidebar badge: same range semantics and
// stats/days values as buildSnapshot, without session/model/heatmap payloads.
export function buildBadgeSnapshot(ledgers, options = {}) {
  const now = validTime(options.now) ? options.now : Date.now()
  const range = RANGE_IDS.includes(options.range) ? options.range : 'all'
  const window = rangeWindow(range, now)
  const startAt = window.startAt

  const overall = emptyCounter()
  const dayMap = new Map()
  const activeDays = new Set()
  const activeTurns = new Set()
  const activeSessions = new Set()

  for (const [id, ledger] of ledgers) {
    for (const sample of ledger.samples) {
      if (!validTime(sample.time) || sample.time > now) continue
      if (startAt !== null && sample.time < startAt) continue
      accumulate(overall, sample)
      activeSessions.add(id)
      activeTurns.add(`${id}:${sample.turn}`)
      const date = beijingDate(sample.time)
      if (date === null) continue
      activeDays.add(date)
      let day = dayMap.get(date)
      if (!day) {
        day = {
          date, costNano: 0, tokens: 0, requests: 0, savedNano: 0,
          unpricedRequests: 0, unpricedTokens: 0, sessionIds: new Set(),
        }
        dayMap.set(date, day)
      }
      day.costNano += sample.costNano
      day.tokens += sample.tokens.totalTokens
      day.requests += 1
      day.savedNano += sample.savedNano
      if (!sample.priced) {
        day.unpricedRequests += 1
        day.unpricedTokens += sample.tokens.totalTokens
      }
      day.sessionIds.add(id)
    }
  }

  const startDate = window.startDate !== null
    ? window.startDate
    : (overall.firstAt !== null ? beijingDate(overall.firstAt) : window.endDate)
  const endDate = window.endDate
  const days = []
  if (overall.requests > 0) {
    for (const date of listDates(startDate, endDate)) {
      const day = dayMap.get(date)
      days.push({
        date,
        costNano: day ? day.costNano : 0,
        tokens: day ? day.tokens : 0,
        requests: day ? day.requests : 0,
        savedNano: day ? day.savedNano : 0,
        unpricedRequests: day ? day.unpricedRequests : 0,
        unpricedTokens: day ? day.unpricedTokens : 0,
        sessions: day ? day.sessionIds.size : 0,
      })
    }
  }

  return {
    ok: true,
    compact: true,
    snapshotVersion: 5,
    generatedAt: now,
    range: {
      id: range,
      startAt: window.startAt !== null ? window.startAt : overall.firstAt,
      endAt: now,
      startDate,
      endDate,
      timezone: TIMEZONE,
    },
    currency: CURRENCY,
    symbol: SYMBOL,
    timezone: TIMEZONE,
    incomplete: options.incomplete === true,
    failedSessions: Number.isSafeInteger(options.failedSessions) ? options.failedSessions : 0,
    scannedSessions: ledgers.size,
    stats: {
      ...copyCounter(overall),
      sessions: activeSessions.size,
      turns: activeTurns.size,
      activeDays: activeDays.size,
    },
    days,
    pricing: options.pricing || pricingView(null),
  }
}
