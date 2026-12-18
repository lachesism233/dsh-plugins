/**
 * Usage & cost — Host half.
 *
 * Reads the local DSH session corpus through the public session-query service,
 * folds provider-reported token usage into per-session ledgers, and serves one
 * read-only authenticated snapshot to the sidebar, dashboard and composer
 * readout in client.js. No external network access and no credentials.
 */
import {
  RANGE_IDS,
  applyEvent,
  applyHeader,
  applyMetadataEvent,
  buildSnapshot,
  createLedger,
} from './ledger.js'

/** Services this plugin needs from the Host composition. */
export const inject = ['webServer', 'sessionQuery']

/** Authenticated same-origin snapshot endpoint (WebRoute defaults to auth: required). */
export const SNAPSHOT_ROUTE = '/dsh-local-usage/snapshot'

function messageOf(error) {
  return error && error.message ? error.message : String(error)
}

/**
 * @param {any} ctx - Host plugin context.
 */
export function apply(ctx) {
  /** @type {Map<string, ReturnType<typeof createLedger>>} */
  let ledgers = new Map()
  /** Events observed while a scan runs; replayed with seq de-duplication after the swap. */
  let scanBuffer = []
  let ready = false
  let scanFailed = false
  let failedSessions = 0
  let rebuildingPromise = null

  /**
   * Read one complete logical log. Inherited parent history keeps its metadata
   * (title, request route, selected model) but never contributes billed usage:
   * those events belong to the parent's own ledger, so counting them again
   * would double-bill the same tokens.
   */
  async function readLedger(record) {
    const id = record && record.header && record.header.id
    const snapshot = await ctx.sessionQuery.readSession(id)
    const header = (snapshot && snapshot.session) || (record && record.header)
    const ledger = createLedger(header)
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

  function applyLive(id, header, event) {
    if (!id || !event) return
    let ledger = ledgers.get(id)
    if (!ledger) {
      ledger = createLedger(header || { id })
      if (!ledger.meta.id) ledger.meta.id = id
      ledgers.set(id, ledger)
    } else if (header) {
      applyHeader(ledger, header)
    }
    if (typeof event.seq === 'number' && event.seq <= ledger.maxSeq) return
    applyEvent(ledger, event)
  }

  /**
   * Rebuild every ledger from one complete logical corpus pass. This same path
   * runs for the initial load and for an explicit refresh. Live events arriving
   * during a pass are buffered and replayed after the map swap, deduplicated by
   * seq: events already in a read snapshot are skipped, later ones are applied.
   *
   * A full rebuild is what lets refresh reconcile sessions that were live when
   * first seen and have since closed, removed, or been partially read: they are
   * no longer special-cased forever.
   */
  function startRebuild() {
    if (rebuildingPromise) return rebuildingPromise
    const promise = (async () => {
      scanBuffer = []
      let records = []
      let listOk = true
      try {
        records = await ctx.sessionQuery.listSessions()
      } catch (error) {
        listOk = false
        scanFailed = true
        console.warn(`[local-usage-cost] session list failed: ${messageOf(error)}`)
      }
      if (!listOk) return

      const previous = ledgers
      const next = new Map()
      let failures = 0
      for (const record of records) {
        const id = record && record.header && record.header.id
        if (!id || next.has(id)) continue
        try {
          next.set(id, await readLedger(record))
        } catch (error) {
          failures += 1
          // Keep the previously readable view of a session that fails on a
          // refresh; a later successful scan will replace it. New unreadable
          // sessions simply contribute no ledger, and the count warns the user.
          const fallback = previous.get(id)
          if (fallback) next.set(id, fallback)
          console.warn(`[local-usage-cost] skipped session ${id}: ${messageOf(error)}`)
        }
      }
      ledgers = next
      failedSessions = failures
      scanFailed = false
    })().finally(() => {
      ready = true
      const pending = scanBuffer
      scanBuffer = []
      for (const [id, header, event] of pending) applyLive(id, header, event)
      rebuildingPromise = null
    })
    rebuildingPromise = promise
    return promise
  }

  /** Wait for the initial load, or for an in-flight refresh, before reading ledgers. */
  function ensureReady() {
    if (rebuildingPromise) return rebuildingPromise
    if (!ready) return startRebuild()
    return Promise.resolve()
  }

  // Register before scanning so every append observed during a pass is either
  // already inside a read snapshot (skipped by seq) or replayed from the buffer.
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
      if (refresh === '1' || refresh === 'true') await startRebuild()
      else await ensureReady()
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

  // Warm the ledger while the page is still loading so the first read is fast.
  void ensureReady()
}
