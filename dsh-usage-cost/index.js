/** Usage & cost — Host half: builds local ledgers and serves a read-only snapshot. */
import {
  RANGE_IDS,
  applyEvent,
  applyHeader,
  applyMetadataEvent,
  buildSnapshot,
  createLedger,
} from './ledger.js'
import { createPricingService, pricingView } from './pricing.js'

export const inject = ['webServer', 'sessionQuery']

/** Authenticated same-origin snapshot endpoint. */
export const SNAPSHOT_ROUTE = '/dsh-local-usage/snapshot'

function messageOf(error) {
  return error && error.message ? error.message : String(error)
}

export function apply(ctx, config = {}) {
  const pricing = config && config.pricing ? config.pricing : createPricingService()
  let ledgers = new Map()
  let ledgerPriceBook = null
  // Events seen during a scan, replayed after the ledger swap.
  let scanBuffer = []
  let ready = false
  let scanFailed = false
  let failedSessions = 0
  let rebuildingPromise = null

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

  function applyLive(id, header, event, priceBook = pricing.getState().book || null) {
    if (!id || !event) return
    let ledger = ledgers.get(id)
    if (!ledger) {
      ledger = createLedger(header || { id }, priceBook)
      if (!ledger.meta.id) ledger.meta.id = id
      ledgers.set(id, ledger)
    } else if (header) {
      applyHeader(ledger, header)
    }
    if (typeof event.seq === 'number' && event.seq <= ledger.maxSeq) return
    applyEvent(ledger, event)
  }

  /**
   * Rebuild from a full corpus pass for both initial load and refresh. Events
   * arriving mid-scan are buffered and replayed by seq after the swap, so sessions
   * that closed, were removed, or were only partially read get reconciled too.
   */
  function startRebuild() {
    if (rebuildingPromise) return rebuildingPromise
    const priceBook = pricing.getState().book || null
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
      const current = pricing.getState().book || null
      if (!ready || ledgerPriceBook !== current) {
        const ok = await startRebuild()
        if (!ok) return
        continue
      }
      return
    }
  }

  async function prepare({ forcePrice = false, rescan = false } = {}) {
    try {
      await pricing.ensureFresh({ force: forcePrice })
    } catch (error) {
      console.warn(`[local-usage-cost] pricing unavailable: ${messageOf(error)}`)
    }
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
    return buildSnapshot(ledgers, {
      range: options.range || 'all',
      now: Date.now(),
      incomplete: incompleteNow(),
      failedSessions: failedSessions + (scanFailed ? 1 : 0),
      pricing: pricingView(pricing.getState(), Date.now()),
    })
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
      await prepare({ forcePrice: force, rescan: force })
      const body = JSON.stringify(snapshot({ range }))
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
  ctx.effect(() => () => pricing.dispose?.(), 'local-usage-cost: pricing')

  void prepare()
}
