/** Usage & cost — Host half: builds local ledgers and serves a read-only snapshot. */
import {
  RANGE_IDS,
  applyEvent,
  applyHeader,
  applyMetadataEvent,
  buildBadgeSnapshot,
  buildSnapshot,
  createLedger,
} from './ledger.js'
import {
  DEFAULT_USD_CNY_RATE,
  catalogView,
  createExchangeRateService,
  createModelCatalogService,
  createPricingService,
  exchangeRateView,
  explicitUsdCnyRate,
  pricingView,
} from './pricing.js'

export const inject = ['webServer', 'sessionQuery']

/** Authenticated same-origin snapshot endpoint. */
export const SNAPSHOT_ROUTE = '/dsh-local-usage/snapshot'

function messageOf(error) {
  return error && error.message ? error.message : String(error)
}

export function apply(ctx, config = {}) {
  const pricing = config && config.pricing ? config.pricing : createPricingService()
  const catalog = config && config.catalog ? config.catalog : createModelCatalogService()
  const configuredRate = config && Number.isFinite(config.usdCnyRate) && config.usdCnyRate > 0 ? config.usdCnyRate : null
  const envRate = explicitUsdCnyRate()
  const fxOverrideRate = configuredRate ?? envRate
  const fx = config && config.fx ? config.fx : (fxOverrideRate === null ? createExchangeRateService() : null)
  let ledgers = new Map()
  let ledgerPriceBook = null
  // Events seen during a scan, replayed after the ledger swap.
  let scanBuffer = []
  let ready = false
  let scanFailed = false
  let failedSessions = 0
  let rebuildingPromise = null
  let cacheRevision = 0
  const snapshotCache = new Map()
  const priceIds = new WeakMap()
  let nextPriceId = 1
  const catalogIds = new WeakMap()
  let nextCatalogId = 1
  const rateIds = new WeakMap()
  let nextRateId = 1
  let combinedPriceBook = null
  let combinedParts = { official: undefined, catalog: undefined, rate: NaN, fxKey: null }

  function rateVersionOf(value) {
    if (!value || typeof value !== 'object') return 0
    let id = rateIds.get(value)
    if (!id) {
      id = nextRateId
      nextRateId += 1
      rateIds.set(value, id)
    }
    return id
  }

  function currentFx() {
    if (fxOverrideRate !== null) {
      return {
        rate: fxOverrideRate,
        key: 'override:' + fxOverrideRate,
        meta: {
          base: 'USD', quote: 'CNY', status: 'override', rate: fxOverrideRate,
          source: configuredRate !== null ? 'config' : 'env',
          sourceUrl: null, observedAt: null, fetchedAt: null, expiresAt: null,
          ttlMs: null, refreshError: false, errorAt: null,
        },
      }
    }
    const state = fx.getState()
    const view = exchangeRateView(state, Date.now())
    if (view.rate !== null) {
      return {
        rate: view.rate,
        key: 'fx:' + rateVersionOf(state.rateBook) + ':' + view.status + ':' + (view.refreshError ? 1 : 0) + ':' + (view.errorAt || 0),
        meta: view,
      }
    }
    return {
      rate: DEFAULT_USD_CNY_RATE,
      key: 'fallback:' + view.status + ':' + (view.errorAt || 0),
      meta: { ...view, status: 'fallback', rate: DEFAULT_USD_CNY_RATE },
    }
  }

  function currentPriceBook() {
    const official = pricing.getState().book || null
    const catalogBook = catalog.getState().catalog || null
    const fxNow = currentFx()
    if (combinedPriceBook
      && combinedParts.official === official
      && combinedParts.catalog === catalogBook
      && combinedParts.rate === fxNow.rate
      && combinedParts.fxKey === fxNow.key) return combinedPriceBook
    combinedPriceBook = {
      ...(official && typeof official === 'object' ? official : {}),
      models: Array.isArray(official && official.models) ? official.models : [],
      catalog: catalogBook,
      usdCnyRate: fxNow.rate,
    }
    combinedParts = { official, catalog: catalogBook, rate: fxNow.rate, fxKey: fxNow.key }
    return combinedPriceBook
  }

  function invalidateSnapshots() {
    cacheRevision += 1
    snapshotCache.clear()
  }

  function priceVersionOf(book) {
    if (!book || typeof book !== 'object') return 0
    let id = priceIds.get(book)
    if (!id) {
      id = nextPriceId
      nextPriceId += 1
      priceIds.set(book, id)
    }
    return id
  }

  function catalogVersionOf(value) {
    if (!value || typeof value !== 'object') return 0
    let id = catalogIds.get(value)
    if (!id) {
      id = nextCatalogId
      nextCatalogId += 1
      catalogIds.set(value, id)
    }
    return id
  }

  // Inherited history supplies metadata only; its usage already belongs to the parent.
  async function readLedger(record, priceBook) {
    const id = record && record.header && record.header.id
    const snapshot = await ctx.sessionQuery.readSession(id)
    const header = (snapshot && snapshot.session) || (record && record.header)
    const ledger = createLedger(header, priceBook)
    if (header && typeof header.id === 'string' && !ledger.meta.id) ledger.meta.id = header.id
    if (!ledger.meta.id && typeof id === 'string') ledger.meta.id = id
    const inherited = snapshot && Number.isSafeInteger(snapshot.inheritedEventCount)
      ? Math.max(0, snapshot.inheritedEventCount)
      : 0
    ledger.meta.inheritedExcluded = inherited > 0
    const events = snapshot && Array.isArray(snapshot.events) ? snapshot.events : []
    for (let index = 0; index < events.length; index++) {
      const event = events[index]
      if (typeof event.seq === 'number' && event.seq > ledger.maxSeq) ledger.maxSeq = event.seq
      if (index < inherited) {
        applyMetadataEvent(ledger, event)
        continue
      }
      applyEvent(ledger, event)
    }
    return ledger
  }

  function applyLive(id, header, event, priceBook = currentPriceBook()) {
    if (!id || !event) return
    let ledger = ledgers.get(id)
    let changed = false
    if (!ledger) {
      ledger = createLedger(header || { id }, priceBook)
      if (!ledger.meta.id) ledger.meta.id = id
      ledgers.set(id, ledger)
      changed = true
    } else if (header) {
      applyHeader(ledger, header)
      changed = true
    }
    if (typeof event.seq === 'number' && event.seq <= ledger.maxSeq) {
      if (changed) invalidateSnapshots()
      return
    }
    applyEvent(ledger, event)
    invalidateSnapshots()
  }

  /**
   * Rebuild from a full corpus pass for both initial load and refresh. Events
   * arriving mid-scan are buffered and replayed by seq after the swap, so sessions
   * that closed, were removed, or were only partially read get reconciled too.
   */
  function startRebuild() {
    if (rebuildingPromise) return rebuildingPromise
    const priceBook = currentPriceBook()
    const promise = (async () => {
      let records = []
      let listOk = true
      try {
        records = await ctx.sessionQuery.listSessions()
      } catch (error) {
        listOk = false
        scanFailed = true
        console.warn(`[local-usage-cost] session list failed: ${messageOf(error)}`)
      }
      if (!listOk) return false

      const previous = ledgers
      const next = new Map()
      let failures = 0
      for (const record of records) {
        const id = record && record.header && record.header.id
        if (!id || next.has(id)) continue
        try {
          next.set(id, await readLedger(record, priceBook))
        } catch (error) {
          failures += 1
          // Keep the last readable view when a refresh read fails.
          const fallback = previous.get(id)
          if (fallback) next.set(id, fallback)
          console.warn(`[local-usage-cost] skipped session ${id}: ${messageOf(error)}`)
        }
      }
      ledgers = next
      ledgerPriceBook = priceBook
      failedSessions = failures
      scanFailed = false
      return true
    })().finally(() => {
      ready = true
      const pending = scanBuffer
      scanBuffer = []
      for (const [id, header, event] of pending) applyLive(id, header, event, ledgerPriceBook || priceBook)
      invalidateSnapshots()
      rebuildingPromise = null
    })
    rebuildingPromise = promise
    return promise
  }

  async function ensureLedgers() {
    for (let attempt = 0; attempt < 2; attempt++) {
      if (rebuildingPromise) {
        await rebuildingPromise
        continue
      }
      const current = currentPriceBook()
      if (!ready || ledgerPriceBook !== current) {
        const ok = await startRebuild()
        if (!ok) return
        continue
      }
      return
    }
  }

  async function prepare({ forcePrice = false, rescan = false } = {}) {
    const tasks = [
      Promise.resolve()
        .then(() => pricing.ensureFresh({ force: forcePrice }))
        .catch((error) => console.warn(`[local-usage-cost] pricing unavailable: ${messageOf(error)}`)),
      Promise.resolve()
        .then(() => catalog.ensureFresh({ force: forcePrice }))
        .catch((error) => console.warn(`[local-usage-cost] model catalog unavailable: ${messageOf(error)}`)),
    ]
    if (fx) {
      tasks.push(Promise.resolve()
        .then(() => fx.ensureFresh({ force: forcePrice }))
        .catch((error) => console.warn(`[local-usage-cost] exchange rate unavailable: ${messageOf(error)}`)))
    }
    await Promise.all(tasks)
    if (rescan) await startRebuild()
    await ensureLedgers()
  }

  // Register before the first scan so nothing slips between the swap and the next event.
  ctx.on('session/event', (session, event) => {
    const id = session && session.id
    if (!id || !event) return
    if (!ready || rebuildingPromise) {
      scanBuffer.push([id, session.header || null, event])
      return
    }
    applyLive(id, session.header || null, event)
  })

  function incompleteNow() {
    return scanFailed || failedSessions > 0
  }

  function snapshot(options = {}) {
    const now = Date.now()
    const range = options.range || 'all'
    const view = options.view === 'badge' ? 'badge' : 'full'
    const pState = pricing.getState()
    const cState = catalog.getState()
    const fxNow = currentFx()
    const pricingMeta = () => ({
      ...pricingView(pState, now),
      catalog: catalogView(cState, now, { usdCnyRate: fxNow.rate }),
      fx: fxNow.meta,
    })
    const build = () => (view === 'badge' ? buildBadgeSnapshot : buildSnapshot)(ledgers, {
      range,
      now,
      incomplete: incompleteNow(),
      failedSessions: failedSessions + (scanFailed ? 1 : 0),
      pricing: pricingMeta(),
    })
    if (range === '24h') return build()
    const dayKey = new Date(now + 8 * 60 * 60 * 1000).toISOString().slice(0, 10)
    const key = [
      range, view, cacheRevision, priceVersionOf(pState.book),
      pState.status || '', pState.error ? 1 : 0, pState.errorAt || 0, dayKey,
      catalogVersionOf(cState.catalog), cState.status || '', cState.error ? 1 : 0, cState.errorAt || 0,
      fxNow.key, fxNow.rate,
    ].join('|')
    const cached = snapshotCache.get(key)
    if (cached) {
      return {
        ...cached,
        generatedAt: now,
        range: { ...cached.range, endAt: now },
        pricing: pricingMeta(),
      }
    }
    const fresh = build()
    snapshotCache.set(key, fresh)
    if (snapshotCache.size > 24) {
      const oldest = snapshotCache.keys().next().value
      snapshotCache.delete(oldest)
    }
    return fresh
  }

  function sendJson(res, status, payload, extraHeaders = {}) {
    const body = JSON.stringify(payload)
    res.writeHead(status, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'Content-Length': String(Buffer.byteLength(body)),
      ...extraHeaders,
    })
    res.end(body)
  }

  async function handle(req, res) {
    const method = req && req.method ? req.method : 'GET'
    try {
      if (method !== 'GET' && method !== 'HEAD') {
        res.writeHead(405, { Allow: 'GET, HEAD', 'Content-Type': 'text/plain; charset=utf-8' })
        res.end('Method Not Allowed')
        return
      }
      let url
      try {
        url = new URL((req && req.url) || '/', 'http://localhost')
      } catch {
        sendJson(res, 400, { ok: false, error: 'invalid-url' })
        return
      }
      const range = url.searchParams.get('range') || 'all'
      if (!RANGE_IDS.includes(range)) {
        sendJson(res, 400, { ok: false, error: 'invalid-range', allowed: RANGE_IDS })
        return
      }
      const refresh = url.searchParams.get('refresh')
      const force = refresh === '1' || refresh === 'true'
      const view = url.searchParams.get('view')
      if (view !== null && view !== 'badge' && view !== 'full') {
        sendJson(res, 400, { ok: false, error: 'invalid-view', allowed: ['full', 'badge'] })
        return
      }
      await prepare({ forcePrice: force, rescan: force })
      const body = JSON.stringify(snapshot({ range, view: view === 'badge' ? 'badge' : 'full' }))
      res.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        'Content-Length': String(Buffer.byteLength(body)),
      })
      res.end(method === 'HEAD' ? undefined : body)
    } catch (error) {
      console.warn(`[local-usage-cost] snapshot failed: ${messageOf(error)}`)
      try {
        sendJson(res, 500, { ok: false, error: 'snapshot-unavailable' })
      } catch {}
    }
  }

  ctx.effect(
    () => ctx.webServer.register({ kind: 'exact', path: SNAPSHOT_ROUTE, handler: handle }),
    'local-usage-cost: snapshot route',
  )
  ctx.effect(() => () => {
    pricing.dispose?.()
    catalog.dispose?.()
    fx?.dispose?.()
  }, 'local-usage-cost: pricing, model catalog & exchange rate')

  void prepare()
}
