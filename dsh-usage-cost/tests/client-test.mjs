// Client integration tests: real React + jsdom against local DSH snapshots.
import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { JSDOM } from 'jsdom'
import { applyEvent, buildBadgeSnapshot, buildSnapshot, costNanoFor, createLedger } from '../ledger.js'
import { PRICE_TTL_MS, catalogView, parseDeepSeekPricingMarkdown, parseModelsDevCatalog, pricingView } from '../pricing.js'

const require = createRequire(import.meta.url)
const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'http://127.0.0.1:51790/', pretendToBeVisual: true })
globalThis.window = dom.window
globalThis.document = dom.window.document
globalThis.HTMLElement = dom.window.HTMLElement
globalThis.Node = dom.window.Node
globalThis.MutationObserver = dom.window.MutationObserver
globalThis.getComputedStyle = dom.window.getComputedStyle
globalThis.IS_REACT_ACT_ENVIRONMENT = true
const React = require('react')
const { createRoot } = require('react-dom/client')
const { act } = React

const delay = (ms = 15) => new Promise((resolve) => setTimeout(resolve, ms))

let failures = 0
let checks = 0
function check(name, cond, detail = '') {
  checks++
  if (!cond) { failures++; console.log('FAIL', name, detail ? ':: ' + detail : '') }
}
function eq(name, actual, expected) {
  check(name + ' [' + JSON.stringify(actual) + ']', Object.is(actual, expected), 'expected ' + JSON.stringify(expected))
}

// input data
const now = Date.now()
const pricingFixture = fs.readFileSync(new URL('./fixtures/deepseek-pricing.md', import.meta.url), 'utf8')
const catalogFixture = fs.readFileSync(new URL('./fixtures/models-dev-opencode-go.json', import.meta.url), 'utf8')
const catalog = parseModelsDevCatalog(catalogFixture, { fetchedAt: now })
const officialPriceBook = parseDeepSeekPricingMarkdown(pricingFixture, { fetchedAt: now })
const priceBook = { ...officialPriceBook, catalog, usdCnyRate: 7.2 }
const catalogState = { catalog, status: 'fresh', error: null, errorAt: null }
const pricingMeta = {
  ...pricingView({ book: officialPriceBook, status: 'fresh', error: null, errorAt: null }, now),
  catalog: catalogView(catalogState, now, { usdCnyRate: 7.2 }),
  fx: {
    base: 'USD', quote: 'CNY', status: 'fresh', rate: 7.2, source: 'open.er-api.com',
    sourceUrl: 'https://open.er-api.com/v6/latest/USD', observedAt: now - 900_000,
    fetchedAt: now - 1000, expiresAt: now + 6 * 60 * 60 * 1000 - 1000,
    ttlMs: 6 * 60 * 60 * 1000, refreshError: false, errorAt: null,
  },
}
const rootDir = path.join(process.env.DSH_HOME, 'sessions')
const files = []
function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const f = path.join(dir, e.name)
    if (e.isDirectory()) walk(f)
    else if (/^session\.v\d+\.jsonl(\.zstd)?$/.test(e.name)) files.push(f)
  }
}
walk(rootDir)
const ledgers = new Map()
for (const file of files) {
  const raw = fs.readFileSync(file)
  const text = file.endsWith('.zstd') ? zlib.zstdDecompressSync(raw).toString('utf8') : raw.toString('utf8')
  const events = []
  for (const line of text.split('\n')) if (line) { try { events.push(JSON.parse(line)) } catch {} }
  const header = events.find((e) => e.type === 'session')
  const id = header?.id || path.basename(path.dirname(file))
  const ledger = createLedger(header, priceBook)
  for (const ev of events) if (ev.type !== 'session') applyEvent(ledger, ev)
  ledgers.set(id, ledger)
}
const snaps = {
  all: buildSnapshot(ledgers, { now, range: 'all', pricing: pricingMeta }),
  today: buildSnapshot(ledgers, { now, range: 'today', pricing: pricingMeta }),
  '24h': buildSnapshot(ledgers, { now, range: '24h', pricing: pricingMeta }),
  '7d': buildSnapshot(ledgers, { now, range: '7d', pricing: pricingMeta }),
  '30d': buildSnapshot(ledgers, { now, range: '30d', pricing: pricingMeta }),
}
const badgeSnaps = {
  all: buildBadgeSnapshot(ledgers, { now, range: 'all', pricing: pricingMeta }),
  today: buildBadgeSnapshot(ledgers, { now, range: 'today', pricing: pricingMeta }),
  '24h': buildBadgeSnapshot(ledgers, { now, range: '24h', pricing: pricingMeta }),
  '7d': buildBadgeSnapshot(ledgers, { now, range: '7d', pricing: pricingMeta }),
  '30d': buildBadgeSnapshot(ledgers, { now, range: '30d', pricing: pricingMeta }),
}
check('test corpus has usage', snaps.all.stats.requests > 0 && snaps.all.sessions.length > 0)

function yuan(costNano) {
  const v = costNano / 1e9
  if (v === 0) return '¥0.00'
  if (v < 0.001) return '¥' + v.toFixed(5)
  if (v < 0.01) return '¥' + v.toFixed(4)
  if (v < 1) return '¥' + v.toFixed(3)
  return '¥' + v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}
function compact(n) {
  if (n <= 0) return '0'
  if (n < 1000) return String(Math.round(n))
  if (n < 999950) return (n / 1e3).toFixed(1) + 'K'
  if (n < 999950000) return (n / 1e6).toFixed(2) + 'M'
  return (n / 1e9).toFixed(2) + 'B'
}
function pct(part, total) { return (part / total * 100).toFixed(1) + '%' }
function shiftDateForTest(date, delta) {
  const [year, month, day] = date.split('-').map(Number)
  return new Date(Date.UTC(year, month - 1, day + delta)).toISOString().slice(0, 10)
}
function compactDatesForTest(from, to) {
  const sameYear = from.slice(0, 4) === to.slice(0, 4)
  const one = (date) => sameYear ? date.slice(5).replace('-', '/') : date.replace(/-/g, '/')
  return from === to ? one(from) : one(from) + '–' + one(to)
}

// jsdom + module harness
const textNodes = new WeakMap()
dom.window.fetch = async (url, init) => {
  if (!activeFetch) throw new Error('no fetch stub')
  return activeFetch(String(url), init)
}
globalThis.fetch = dom.window.fetch
const intervals = []
let nextInterval = 1
dom.window.setInterval = (fn, ms) => { const id = nextInterval++; intervals.push({ id, fn, ms, cleared: false }); return id }
dom.window.clearInterval = (id) => { const entry = intervals.find((x) => x.id === id); if (entry) entry.cleared = true }
globalThis.setInterval = dom.window.setInterval
globalThis.clearInterval = dom.window.clearInterval

let activeFetch = null
let spec
dom.window.__ModuleLoader__ = { load(value) { spec = value } }
const here = path.dirname(fileURLToPath(import.meta.url))
const clientCode = fs.readFileSync(path.join(here, '..', 'client.js'), 'utf8')
const cssStart = clientCode.indexOf('const CSS = `') + 'const CSS = `'.length
const clientCss = clientCode.slice(cssStart, clientCode.indexOf('\n`\n', cssStart))
dom.window.eval(clientCode)
eq('module id', spec.id, '@local/dsh-usage-cost')
check('factory is a function', typeof spec.factory === 'function')
check('no Harness client package is required', !/require\(['"]@deepseek-ai\//.test(clientCode))
check('CSS has no raw hex/rgb/hsl colour literals', !/#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(/.test(clientCss))
check('CSS references theme alias tokens', clientCss.includes('var(--dsw-alias-bg-base)') && clientCss.includes('var(--dsw-alias-brand-primary)') && clientCss.includes('var(--dsw-alias-label-primary)'))

const apps = []
const consoleErrors = []
const originalConsoleError = console.error
console.error = (...args) => { consoleErrors.push(args.map(String).join(' ')); originalConsoleError(...args) }

function makeFetch(options = {}) {
  let failing = Boolean(options.fail)
  const calls = []
  async function fetchImpl(url, init) {
    calls.push({ url: String(url), init })
    if (fetchImpl.handler) {
      const custom = await fetchImpl.handler(String(url), init)
      if (custom) return custom
    }
    const u = new URL(String(url), 'http://127.0.0.1:51790/')
    const range = u.searchParams.get('range') || 'all'
    const view = u.searchParams.get('view')
    if (failing) throw new Error('simulated network failure')
    const source = (view === 'badge' ? badgeSnaps[range] : snaps[range]) || snaps.all
    const payload = JSON.parse(JSON.stringify(source))
    payload.generatedAt = Date.now()
    return { ok: true, status: 200, async json() { return payload } }
  }
  return { fetchImpl, calls, setFailing(value) { failing = value }, setHandler(fn) { fetchImpl.handler = fn } }
}

async function makeApp(options = {}) {
  const fetchState = options.fetchState || makeFetch(options)
  activeFetch = fetchState.fetchImpl
  if (!options.keepStorage) {
    try { dom.window.localStorage.clear() } catch {}
  }
  let dictionaries = null
  let locale = options.locale || 'zh'
  const missing = new Set()
  const cleanups = []
  const regs = []
  const layout = { selected: null, selectPanel(id) { this.selected = id } }
  const ui = { opened: null, openSession(id) { this.opened = id } }
  const roots = []
  const ctx = {
    effect(fn) { const disposer = fn(); if (typeof disposer === 'function') cleanups.push(disposer); return disposer },
    locale: {
      register(ns, dicts) { dictionaries = { ns, dicts }; return () => { dictionaries = null } },
      bind(ns) {
        return (key, params) => {
          let value = dictionaries?.dicts?.[locale]?.[key]
          if (value === undefined) value = dictionaries?.dicts?.en?.[key]
          if (value === undefined) { missing.add(key); value = key }
          if (params) for (const [k, v] of Object.entries(params)) value = value.split('{' + k + '}').join(String(v))
          return value
        }
      },
    },
    get(name) { return name === 'layout' ? layout : name === 'uiWorkspace' ? ui : undefined },
    slots: {
      inject(slot, callback) { const reg = callback(); regs.push({ slot, ...reg }); return () => {} },
      register(registerOptions, component) { return { options: registerOptions, component } },
    },
  }
  const plugin = spec.factory((name) => { if (name === 'react') return React; throw new Error('unexpected require ' + name) })
  plugin.apply(ctx)
  const app = {
    ctx, regs, roots, cleanups, layout, ui, missing, fetchState, fetchCalls: fetchState.calls,
    dictionaries: () => dictionaries,
    setLocale(value) { locale = value },
  }
  apps.push(app)
  return app
}

function regOf(app, slot, predicate) {
  return app.regs.find((r) => r.slot === slot && (!predicate || predicate(r)))
}

async function render(app, reg, owner = {}) {
  const container = dom.window.document.createElement('div')
  container.setAttribute('data-test-root', reg.slot)
  dom.window.document.body.appendChild(container)
  const root = createRoot(container)
  const injected = typeof reg.options.inject === 'function' ? reg.options.inject(owner) : {}
  const props = {
    ...owner,
    ...(reg.options.locale ? { t: app.ctx.locale.bind(reg.options.locale) } : {}),
    ...injected,
  }
  app.roots.push({ root, container })
  await act(async () => { root.render(React.createElement(reg.component, props)); await delay(35) })
  return { container, root, props }
}

async function renderSlot(app, slot, owner = {}, predicate) {
  const reg = regOf(app, slot, predicate)
  if (!reg) throw new Error('no registration for ' + slot)
  return render(app, reg, owner)
}

async function flush(ms = 35) {
  await act(async () => { await delay(ms) })
}

async function click(app, element) {
  if (!element) throw new Error('click target missing')
  await act(async () => {
    element.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true, cancelable: true, view: dom.window }))
    await delay(30)
  })
}

async function hover(app, element, type = 'mouseover') {
  if (!element) throw new Error('hover target missing')
  await act(async () => {
    element.dispatchEvent(new dom.window.MouseEvent(type, { bubbles: true, cancelable: true, view: dom.window }))
    await delay(20)
  })
}

async function focusElement(app, element) {
  if (!element) throw new Error('focus target missing')
  await act(async () => {
    element.focus()
    await delay(25)
  })
}

async function keyDown(app, element, key) {
  if (!element) throw new Error('key target missing')
  await act(async () => {
    element.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }))
    await delay(25)
  })
}

async function typeInput(app, input, value) {
  const setter = Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype, 'value').set
  await act(async () => {
    setter.call(input, value)
    input.dispatchEvent(new dom.window.Event('input', { bubbles: true }))
    await delay(25)
  })
}

let fakeResizeObservers = []
let fakeResizeWidth = 960
const NativeResizeObserver = dom.window.ResizeObserver
function installResizeObserver() {
  fakeResizeObservers = []
  fakeResizeWidth = 960
  dom.window.ResizeObserver = class FakeResizeObserver {
    constructor(callback) {
      this.callback = callback
      this.disconnected = false
      fakeResizeObservers.push(this)
    }
    observe() { this.callback([{ contentRect: { width: fakeResizeWidth } }]) }
    unobserve() {}
    disconnect() { this.disconnected = true }
  }
}
function uninstallResizeObserver() {
  dom.window.ResizeObserver = NativeResizeObserver
  fakeResizeObservers = []
}
async function resizeChart(width) {
  fakeResizeWidth = width
  await act(async () => {
    for (const observer of fakeResizeObservers.slice()) {
      if (!observer.disconnected) observer.callback([{ contentRect: { width } }])
    }
    await delay(30)
  })
}

async function cleanupApp(app) {
  for (const { root, container } of app.roots) {
    await act(async () => { root.unmount() })
    container.remove()
  }
  for (const disposer of app.cleanups.splice(0).reverse()) {
    try { await disposer() } catch (error) { console.log('cleanup error', error) }
  }
  activeFetch = null
}

function textOf(element) {
  const clone = element.cloneNode(true)
  for (const style of clone.querySelectorAll('style')) style.remove()
  return clone.textContent.replace(/\s+/g, ' ').trim()
}
function byText(root, selector, text) {
  return Array.from(root.querySelectorAll(selector)).find((el) => el.textContent.trim() === text || el.textContent.includes(text))
}
function btnText(root, selector, text) {
  return Array.from(root.querySelectorAll(selector)).find((el) => el.textContent.trim() === text)
}

// 1. registration + dictionaries + sidebar badge
{
  const app = await makeApp()
  const dicts = app.dictionaries()
  check('dictionaries registered under plugin namespace', dicts && dicts.ns === 'localUsageCost')
  eq('baseline locales registered', Object.keys(dicts.dicts).sort().join(','), 'en,zh')
  const zk = Object.keys(dicts.dicts.zh).sort()
  const ek = Object.keys(dicts.dicts.en).sort()
  check('zh and en have identical key sets', JSON.stringify(zk) === JSON.stringify(ek), 'zh=' + zk.length + ' en=' + ek.length)
  check('all zh values are non-empty strings', zk.every((k) => typeof dicts.dicts.zh[k] === 'string' && dicts.dicts.zh[k].length > 0))
  check('all en values are non-empty strings', ek.every((k) => typeof dicts.dicts.en[k] === 'string' && dicts.dicts.en[k].length > 0))

  const iconReg = regOf(app, 'sidebar.panellist')
  const trailingReg = regOf(app, 'sidebar.panellist.trailing')
  const mainReg = regOf(app, 'main')
  check('sidebar icon registration exists', Boolean(iconReg))
  check('sidebar trailing registration exists', Boolean(trailingReg))
  check('main panel registration exists', Boolean(mainReg))
  check('composer dock is not overridden (built-in usage readout stays in place)', !regOf(app, 'conversation.composer.dock'))
  eq('icon slot id', iconReg.options.id, 'usage-cost')
  eq('icon slot name', iconReg.options.name, 'sidebar.panellist')
  eq('icon slot locale namespace', iconReg.options.locale, 'localUsageCost')
  check('icon sidebar label in zh', iconReg.options.label() === '用量与费用')
  eq('trailing shares panel id', trailingReg.options.id, 'usage-cost')
  eq('main uses keyed panel id', mainReg.options.key, 'usage-cost')
  eq('main slot name', mainReg.options.name, 'main')
  check('dashboard inject supplies store + prefs + openSession', typeof mainReg.options.inject().openSession === 'function' && mainReg.options.inject().store && mainReg.options.inject().prefs)
  check('sidebar trailing inject supplies store + prefs', Boolean(trailingReg.options.inject().store) && Boolean(trailingReg.options.inject().prefs))
  eq('plugin registers exactly three slots (no composer takeover)', app.regs.map((r) => r.slot).sort().join(','), 'main,sidebar.panellist,sidebar.panellist.trailing')

  app.setLocale('en')
  check('sidebar label follows active locale (en)', iconReg.options.label() === 'Usage & cost')
  app.setLocale('zh')

  const icon = await render(app, iconReg, { size: 16, active: true })
  const svg = icon.container.querySelector('svg')
  check('sidebar icon renders an svg', Boolean(svg) && svg.getAttribute('width') === '16' && svg.getAttribute('aria-hidden') === 'true')
  eq('icon has no click handler of its own (sidebar owns the row)', icon.props.onClick, undefined)

  const trailing = await render(app, trailingReg, { wide: true, active: false })
  await flush()
  const costEl = trailing.container.querySelector('[data-luc-sidebar-cost]')
  check('sidebar trailing displays local estimated cost', Boolean(costEl))
  eq('sidebar trailing defaults to all-time cost with visible range', costEl.textContent, '全部 · ' + yuan(snaps.all.stats.costNano))
  eq('sidebar trailing exposes default metric in data attribute', costEl.getAttribute('data-luc-sidebar-metric'), 'cost')
  eq('sidebar trailing exposes default range in data attribute', costEl.getAttribute('data-luc-sidebar-range'), 'all')
  check('sidebar trailing tooltip names range, cost, estimate caveat and customization hint', costEl.title.includes('范围：全部') && costEl.title.includes('估算费用：' + yuan(snaps.all.stats.costNano)) && costEl.title.includes('不是实际账单') && costEl.title.includes('自定义角标'), costEl.title)
  eq('badge fetch uses authenticated same-origin compact URL', app.fetchCalls[0].url, '/dsh-local-usage/snapshot?range=all&view=badge')
  eq('fetch credentials same-origin', app.fetchCalls[0].init.credentials, 'same-origin')
  eq('fetch cache no-store', app.fetchCalls[0].init.cache, 'no-store')
  check('one shared polling interval at 15s for trailing subscribers', intervals.filter((i) => !i.cleared && i.ms === 15000).length === 1, JSON.stringify(intervals))
  const trailingNarrow = await render(app, trailingReg, { wide: false, active: false })
  await flush()
  eq('collapsed sidebar has no trailing cost', trailingNarrow.container.textContent, '')
  eq('no missing locale keys so far', app.missing.size, 0)
  await cleanupApp(app)
  check('cleanup clears polling interval', intervals.every((i) => i.cleared))
  eq('no console errors in registration/sidebar test', consoleErrors.length, 0)
}

// 2. dashboard initial render, content, methodology
const all = snaps.all
{
  const app = await makeApp()
  const view = await renderSlot(app, 'main')
  const root = view.container
  await flush()
  eq('dashboard issues one full range=all fetch', app.fetchCalls.filter((c) => c.url === '/dsh-local-usage/snapshot?range=all').length, 1)
  eq('dashboard header badge preview issues one compact range=all fetch', app.fetchCalls.filter((c) => c.url === '/dsh-local-usage/snapshot?range=all&view=badge').length, 1)
  check('dashboard title', root.querySelector('.luc-title').textContent === '用量与费用')
  check('eyebrow present', root.querySelector('.luc-eyebrow').textContent.includes('本机用量账本'))
  check('range labels present', ['今天', '近 24 小时', '近 7 天', '近 30 天', '全部'].every((label) => btnText(root.querySelector('.luc-toolbar'), '.luc-seg-btn', label)))
  check('range summary shows Beijing date span', root.querySelector('.luc-toolbar-range').textContent.includes(all.range.startDate) && root.querySelector('.luc-toolbar-range').textContent.includes(all.range.endDate) && root.querySelector('.luc-toolbar-range').textContent.includes('北京时间'))
  eq('estimated total cost rendered', root.querySelector('.luc-hero-value').textContent, yuan(all.stats.costNano))
  check('estimate disclaimer is visible', textOf(root.querySelector('.luc-hero-cost')).includes('不是实际账单'))
  const heroText = textOf(root.querySelector('.luc-hero-cost'))
  check('hero labels active-day average with its denominator', heroText.includes(`活跃日均花费 ${yuan(all.stats.costNano / Math.max(1, all.stats.activeDays))}（${all.stats.activeDays} 个有用量日）`) && heroText.includes('平均每会话'), heroText)
  const kpis = textOf(root.querySelector('.luc-hero-grid'))
  check('total tokens compact and exact shown', kpis.includes(compact(all.stats.tokens.totalTokens)) && kpis.includes(all.stats.tokens.totalTokens.toLocaleString('en-US')))
  const prompt = all.stats.tokens.uncachedInputTokens + all.stats.tokens.cacheReadTokens + all.stats.tokens.cacheWriteTokens
  check('cache hit rate shown', kpis.includes(pct(all.stats.tokens.cacheReadTokens, prompt)))
  check('cache savings shown', kpis.includes(yuan(all.stats.savedNano)))
  check('sessions/turns/calls shown', kpis.includes(String(all.stats.sessions)) && kpis.includes(all.stats.stats ? '' : all.stats.turns.toLocaleString('en-US')) && kpis.includes(all.stats.requests.toLocaleString('en-US')))
  eq('four insight tiles', root.querySelectorAll('.luc-insight').length, 4)
  eq('three KPI cards plus hero cost', root.querySelectorAll('.luc-kpi').length, 3)
  check('trend chart has one bar per day including zeros', root.querySelectorAll('.luc-bar-col').length === all.days.length && all.days.length > 0)
  check('trend bars expose per-day aria labels', Array.from(root.querySelectorAll('.luc-bar-col')).every((col) => {
    return col.getAttribute('role') === 'button' && col.getAttribute('aria-pressed') === 'false'
      && typeof col.getAttribute('aria-label') === 'string' && col.getAttribute('aria-label').length > 10
      && col.querySelector('.luc-bar') && col.querySelector('.luc-bar').getAttribute('aria-hidden') === 'true'
  }))
  const initialBars = Array.from(root.querySelectorAll('.luc-trend-card .luc-bar-col'))
  const initialRoving = initialBars.filter((col) => col.getAttribute('tabindex') === '0')
  const initialPeakDay = all.days.find((day) => day.costNano === Math.max(...all.days.map((entry) => entry.costNano)))
  eq('trend chart uses one roving tab stop', initialRoving.length, 1)
  eq('trend default roving tab stop is the peak day bucket', initialRoving[0].getAttribute('data-date'), initialPeakDay.date)
  eq('all other trend buckets are untabbable', initialBars.filter((col) => col.getAttribute('tabindex') === '-1').length, initialBars.length - 1)
  check('trend buckets carry sequential chart indices', initialBars.every((col, index) => col.getAttribute('data-chart-index') === String(index)))
  check('chart readout defaults to peak day', textOf(root.querySelector('.luc-chart-readout')).includes('峰值') && textOf(root.querySelector('.luc-chart-readout')).includes(all.days.find((d) => d.costNano === Math.max(...all.days.map((x) => x.costNano))).date))
  const initialFooter = textOf(root.querySelector('.luc-chart-footer'))
  check('chart footer labels calendar-day average with day count and peak', initialFooter.includes('自然日日均') && initialFooter.includes(`· ${all.days.length} 天（含无用量日）`) && initialFooter.includes('单日最高') && initialFooter.includes(yuan(all.stats.costNano / all.days.length)), initialFooter)
  const expectedDonutSegments = ['inputNano', 'cacheReadNano', 'cacheWriteNano', 'outputNano']
    .filter((key) => (all.stats.costByBucket[key] || 0) > 0).length
  check('composition donut has one nonzero segment per cost bucket', expectedDonutSegments >= 3 && root.querySelectorAll('.luc-donut-seg').length === expectedDonutSegments, `${root.querySelectorAll('.luc-donut-seg').length} vs ${expectedDonutSegments}`)
  check('donut aria label describes cost mix', root.querySelector('.luc-donut').getAttribute('aria-label').includes('费用构成环形图'))
  check('cost mix legend includes bucket labels, shares, compact tokens, cost', ['未缓存输入', '缓存读取', '输出', '%', 'tok', '¥'].every((s) => textOf(root.querySelector('.luc-mix-card')).includes(s)))
  check('savings callout mentions saved value and cache hit rate', textOf(root.querySelector('.luc-callout')).includes(yuan(all.stats.savedNano)) && textOf(root.querySelector('.luc-callout')).includes('缓存命中率'))
  eq('rank cards present (models + workspaces)', root.querySelectorAll('.luc-rank-card').length, 2)
  eq('model rows match models', root.querySelectorAll('.luc-rank-card')[0].querySelectorAll('.luc-rank-row').length, all.models.length)
  eq('workspace rows match workspaces', root.querySelectorAll('.luc-rank-card')[1].querySelectorAll('.luc-rank-row').length, all.workspaces.length)
  check('origin breakdown present', textOf(root.querySelector('.luc-mix-card')) !== '' && textOf(root.querySelectorAll('.luc-rank-card')[0]).includes('会话来源'))
  check('origin stack accessible', root.querySelector('.luc-stack').getAttribute('role') === 'img' && root.querySelector('.luc-stack').getAttribute('aria-label').includes('会话来源'))
  const originBlock = root.querySelector('.luc-origin-block')
  check('origin is a real subsection heading', originBlock.querySelector('h3').textContent === '会话来源')
  check('origin legend shows visible cost and share, not just counts', all.origins.every((origin) => textOf(originBlock).includes(yuan(origin.costNano)) && textOf(originBlock).includes((origin.costNano / all.stats.costNano * 100).toFixed(1) + '%')))
  check('origin stack accessible label summarizes costs', all.origins.every((origin) => root.querySelector('.luc-stack').getAttribute('aria-label').includes(yuan(origin.costNano))))
  eq('heatmap renders 7 x 24 cells', root.querySelectorAll('.luc-heat-cell').length, 168)
  check('heatmap has filled cells and accessible labels', root.querySelectorAll('.luc-heat-cell-filled').length > 0 && Array.from(root.querySelectorAll('.luc-heat-cell')).every((c) => c.getAttribute('role') === 'img' && c.getAttribute('aria-label').includes('¥')))
  eq('heatmap uses one roving tab stop', Array.from(root.querySelectorAll('.luc-heat-cell')).filter((c) => c.getAttribute('tabindex') === '0').length, 1)
  check('heatmap readout names busiest weekday/hour', root.querySelector('.luc-heat-readout').textContent.includes(':00'))
  check('session table renders every session in range', root.querySelectorAll('.luc-table-row').length === all.sessions.length && all.sessions.length > 0)
  eq('table result count text', root.querySelector('.luc-table-result').textContent, `显示 ${all.sessions.length} / ${all.sessions.length} 个会话`)
  const firstTitle = root.querySelector('.luc-table-row .luc-session-title-text').textContent
  eq('table default order is cost desc', firstTitle, all.sessions[0].title)
  check('table shows origin badge for subagent rows', all.sessions.some((s) => s.origin === 'subagent') ? textOf(root.querySelector('.luc-table')).includes('子代理') : true)
  check('methodology is collapsed initially', root.querySelector('details.luc-method').open === false)
  check('methodology summary present', textOf(root.querySelector('.luc-method-summary')).includes('数据口径、牌价、模型目录与已知限制'))
  await click(app, root.querySelector('.luc-method-summary'))
  check('methodology opens on click', root.querySelector('details.luc-method').open === true)
  const methodText = textOf(root.querySelector('details.luc-method'))
  check('methodology covers sources, tokens, cost, limits', methodText.includes('数据从哪来') && methodText.includes('Token 怎么算') && methodText.includes('费用怎么算') && methodText.includes('已知限制'))
  check('methodology price table lists exact official models and rates', root.querySelectorAll('.luc-price-table tbody tr').length === 2 && methodText.includes('deepseek-flash') && methodText.includes('DeepSeek-V4.1-Flash-1214') && methodText.includes('deepseek-v4-pro') && methodText.includes('DeepSeek-V4-Pro-0813') && methodText.includes('0.02 / 0.04') && methodText.includes('0.15 / 0.3'))
  check('methodology shows rate fetch/expiry times and cache TTL', textOf(root.querySelector('.luc-method-foot')).includes('抓取于') && textOf(root.querySelector('.luc-method-foot')).includes('缓存至') && textOf(root.querySelector('.luc-method-foot')).includes('有效期 6 小时'))
  check('methodology explains exact model matching and unpriced behavior', methodText.includes('按模型名精确匹配') && methodText.includes('不套用其他模型价格'))
  check('methodology notes local-only computation apart from official rates', methodText.includes('不发送遥测') && methodText.includes('除抓取 DeepSeek 官方牌价与 models.dev 模型目录外'))
  eq('all locale keys resolved on initial dashboard', app.missing.size, 0)
  eq('no React console errors on initial dashboard', consoleErrors.length, 0)

  const table = () => root.querySelector('.luc-table')
  const rowTitles = () => Array.from(root.querySelectorAll('.luc-table-row .luc-session-title-text')).map((el) => el.textContent)

  const targetSession = all.sessions[0]
  const search = root.querySelector('.luc-search-input')
  await typeInput(app, search, targetSession.id.slice(-8))
  eq('search narrows the table to the matching session', root.querySelectorAll('.luc-table-row').length, 1)
  eq('search finds by session id suffix', rowTitles()[0], targetSession.title)
  check('search clear button appears', Boolean(root.querySelector('.luc-search-clear')))
  await click(app, root.querySelector('.luc-search-clear'))
  eq('clearing search restores all rows', root.querySelectorAll('.luc-table-row').length, all.sessions.length)

  const tokenHeader = Array.from(root.querySelectorAll('.luc-sort-btn')).find((b) => b.textContent.includes('Token'))
  await click(app, tokenHeader)
  const tokenDesc = all.sessions.slice().sort((a, b) => (b.tokens.totalTokens - a.tokens.totalTokens) || (b.costNano - a.costNano))
  eq('token header sorts descending by total tokens', rowTitles()[0], tokenDesc[0].title)
  eq('token header aria-sort reflects descending', tokenHeader.closest('th').getAttribute('aria-sort'), 'descending')
  await click(app, tokenHeader)
  const tokenAsc = all.sessions.slice().sort((a, b) => (a.tokens.totalTokens - b.tokens.totalTokens) || (b.costNano - a.costNano))
  eq('token header toggles ascending', rowTitles()[0], tokenAsc[0].title)
  const costHeader = Array.from(root.querySelectorAll('.luc-sort-btn')).find((b) => b.textContent.includes('估算费用'))
  await click(app, costHeader)
  const costDesc = all.sessions.slice().sort((a, b) => (b.costNano - a.costNano) || (b.tokens.totalTokens - a.tokens.totalTokens))
  eq('cost header restores default desc order', rowTitles()[0], costDesc[0].title)

  const workspace = all.workspaces[0]
  const wsButton = Array.from(root.querySelectorAll('.luc-rank-card')[1].querySelectorAll('.luc-rank-row')).find((el) => el.getAttribute('title') === workspace.cwd)
  check('top workspace row exists', Boolean(wsButton))
  await click(app, wsButton)
  const wsSessions = all.sessions.filter((s) => s.cwd === workspace.cwd)
  eq('workspace filter narrows table to its sessions', root.querySelectorAll('.luc-table-row').length, wsSessions.length)
  check('workspace filter chip appears', textOf(root.querySelector('.luc-filter-chip')).includes('工作区') && textOf(root.querySelector('.luc-filter-chip')).includes(workspace.name))
  eq('active workspace row is pressed', wsButton.getAttribute('aria-pressed'), 'true')
  check('table result reflects filtered count', root.querySelector('.luc-table-result').textContent.includes(`显示 ${wsSessions.length} / ${all.sessions.length}`))
  await typeInput(app, root.querySelector('.luc-search-input'), 'zzzz-no-such-session-zzzz')
  eq('search + filter can produce zero rows', root.querySelectorAll('.luc-table-row').length, 0)
  check('empty state explains and offers clear all', textOf(root.querySelector('.luc-table-empty')).includes('没有符合条件的会话') && Boolean(root.querySelector('.luc-table-empty button')))
  await click(app, root.querySelector('.luc-table-empty button'))
  eq('clear all restores all rows', root.querySelectorAll('.luc-table-row').length, all.sessions.length)
  check('clear all removes filter chip', !root.querySelector('.luc-filter-chip'))
  eq('workspace row no longer pressed', wsButton.getAttribute('aria-pressed'), 'false')

  const model = all.models[0]
  const modelButton = Array.from(root.querySelectorAll('.luc-rank-card')[0].querySelectorAll('.luc-rank-row')).find((el) => el.textContent.includes(model.model))
  await click(app, modelButton)
  eq('model filter leaves sessions that contributed to that model', root.querySelectorAll('.luc-table-row').length, all.sessions.filter((s) => (s.modelKeys || [s.modelKey]).includes(model.key)).length)
  await click(app, modelButton)
  eq('clicking active model clears filter', root.querySelectorAll('.luc-table-row').length, all.sessions.length)

  const firstRow = root.querySelector('.luc-table-row')
  const toggle = firstRow.querySelector('.luc-session-toggle')
  await click(app, toggle)
  check('expanded row shows detail row', root.querySelectorAll('.luc-detail-row').length === 1)
  eq('toggle aria-expanded is true', toggle.getAttribute('aria-expanded'), 'true')
  const detailText = textOf(root.querySelector('.luc-detail-row'))
  check('detail shows token/cost breakdown and facts', detailText.includes('Token 与费用分项') && detailText.includes('会话档案') && detailText.includes('未缓存输入') && detailText.includes('合计'))
  check('detail shows session id and model', detailText.includes(targetSession.id) && detailText.includes(targetSession.model))
  const openBtn = root.querySelector('.luc-open-session')
  check('detail has open-session action', Boolean(openBtn) && openBtn.textContent.includes('打开会话'))
  await click(app, openBtn)
  eq('open session delegates to uiWorkspace', app.ui.opened, targetSession.id)
  await click(app, toggle)
  eq('collapsing removes detail row', root.querySelectorAll('.luc-detail-row').length, 0)

  const trendTokenBtn = btnText(root.querySelector('.luc-trend-card'), '.luc-seg-btn', 'Token')
  await click(app, trendTokenBtn)
  eq('trend toggle switches to tokens', trendTokenBtn.getAttribute('aria-pressed'), 'true')
  eq('token bars all rendered with token styling', root.querySelectorAll('.luc-trend-card .luc-bar-token').length, all.days.length)
  const tokenPeak = all.days.reduce((a, b) => b.tokens > a.tokens ? b : a)
  const tokenAvg = all.stats.tokens.totalTokens / all.days.length
  const tokenFooter = textOf(root.querySelector('.luc-chart-footer'))
  check('token-mode footer uses token average and token peak, never currency', tokenFooter.includes(`自然日日均 ${compact(tokenAvg)} tok`) && tokenFooter.includes(`单日最高 ${tokenPeak.date} · ${compact(tokenPeak.tokens)} tok`) && !tokenFooter.includes('¥'), tokenFooter)
  check('token-mode default readout is the token peak, not the cost peak', textOf(root.querySelector('.luc-chart-readout')).startsWith('峰值') && textOf(root.querySelector('.luc-chart-readout')).includes(tokenPeak.date), textOf(root.querySelector('.luc-chart-readout')))
  const tokenPeakCol = root.querySelector('.luc-trend-card .luc-bar-col[data-date="' + tokenPeak.date + '"]')
  await hover(app, tokenPeakCol, 'mouseover')
  check('hovering a day updates chart readout without peak prefix', textOf(root.querySelector('.luc-chart-readout')).includes(tokenPeak.date) && !textOf(root.querySelector('.luc-chart-readout')).startsWith('峰值'))
  await hover(app, tokenPeakCol, 'mouseout')
  check('leaving a bar restores the token peak readout', textOf(root.querySelector('.luc-chart-readout')).startsWith('峰值') && textOf(root.querySelector('.luc-chart-readout')).includes(tokenPeak.date))

  const latestDay = all.days[all.days.length - 1]
  const latestCol = root.querySelector('.luc-trend-card .luc-bar-col[data-date="' + latestDay.date + '"]')
  const rovingBeforeFocus = root.querySelector('.luc-trend-card .luc-bar-col[tabindex="0"]')
  await focusElement(app, latestCol)
  check('focusing a bar via keyboard shows that day in the readout', textOf(root.querySelector('.luc-chart-readout')).includes(latestDay.date) && !textOf(root.querySelector('.luc-chart-readout')).startsWith('峰值'), textOf(root.querySelector('.luc-chart-readout')))
  await keyDown(app, latestCol, 'Enter')
  eq('Enter toggles a bar pinned state', latestCol.getAttribute('aria-pressed'), 'true')
  await act(async () => { latestCol.blur(); await delay(25) })
  const pinnedReadout = textOf(root.querySelector('.luc-chart-readout'))
  check('pinned bar keeps its readout after blur', latestCol.getAttribute('aria-pressed') === 'true' && pinnedReadout.includes(latestDay.date), pinnedReadout)
  check('pinned bar is labeled 已固定, never 峰值', pinnedReadout.startsWith('已固定') && !pinnedReadout.startsWith('峰值'), pinnedReadout)
  await click(app, latestCol)
  eq('clicking the pinned bar unpins it', latestCol.getAttribute('aria-pressed'), 'false')
  check('unpinning restores the token peak label', textOf(root.querySelector('.luc-chart-readout')).startsWith('峰值') && textOf(root.querySelector('.luc-chart-readout')).includes(tokenPeak.date))
  eq('focusing a bar moves the roving tab stop to it', latestCol.getAttribute('tabindex'), '0')
  if (rovingBeforeFocus !== latestCol) eq('previous roving bar becomes untabbable after focus', rovingBeforeFocus.getAttribute('tabindex'), '-1')
  const previousDay = all.days[all.days.length - 2]
  const previousCol = root.querySelector('.luc-trend-card .luc-bar-col[data-date="' + previousDay.date + '"]')
  await keyDown(app, latestCol, 'ArrowLeft')
  check('ArrowLeft moves focus to the previous bucket and updates readout', dom.window.document.activeElement === previousCol && textOf(root.querySelector('.luc-chart-readout')).includes(previousDay.date), textOf(root.querySelector('.luc-chart-readout')))
  eq('ArrowLeft moves roving tabindex', previousCol.getAttribute('tabindex') + ':' + latestCol.getAttribute('tabindex'), '0:-1')
  await keyDown(app, previousCol, 'ArrowRight')
  check('ArrowRight moves focus back to the next bucket', dom.window.document.activeElement === latestCol)
  await keyDown(app, latestCol, 'ArrowRight')
  check('ArrowRight clamps at the last bucket', dom.window.document.activeElement === latestCol)
  await keyDown(app, latestCol, 'Home')
  const firstCol = root.querySelector('.luc-trend-card .luc-bar-col[data-chart-index="0"]')
  check('Home moves focus and readout to the first bucket', dom.window.document.activeElement === firstCol && textOf(root.querySelector('.luc-chart-readout')).includes(all.days[0].date) && firstCol.getAttribute('tabindex') === '0')
  await keyDown(app, firstCol, 'ArrowLeft')
  check('ArrowLeft clamps at the first bucket', dom.window.document.activeElement === firstCol)
  await keyDown(app, firstCol, 'End')
  check('End moves focus back to the last bucket', dom.window.document.activeElement === latestCol && latestCol.getAttribute('tabindex') === '0')
  await act(async () => { latestCol.blur(); await delay(20) })

  const mixTokenBtn = btnText(root.querySelector('.luc-mix-card'), '.luc-seg-btn', 'Token 构成')
  await click(app, mixTokenBtn)
  eq('composition toggle switches to tokens', mixTokenBtn.getAttribute('aria-pressed'), 'true')
  eq('donut centre shows compact token total', root.querySelector('.luc-donut-value').textContent, compact(all.stats.tokens.totalTokens))

  const heatBefore = root.querySelector('.luc-heat-readout').textContent
  const heatCells = root.querySelectorAll('.luc-heat-cell-filled')
  await hover(app, heatCells[0], 'mouseover')
  const heatAfter = root.querySelector('.luc-heat-readout').textContent
  check('hovering a heat cell shows its exact label', heatAfter === heatCells[0].getAttribute('aria-label'), heatAfter + ' vs ' + heatCells[0].getAttribute('aria-label'))
  await hover(app, root.querySelector('.luc-heat-grid'), 'mouseout')
  eq('leaving the heatmap restores busiest readout', root.querySelector('.luc-heat-readout').textContent, heatBefore)
  const topIndex = all.heatmap.costNano.reduce((best, value, index) => value > all.heatmap.costNano[best] ? index : best, 0)
  const topCell = root.querySelector('.luc-heat-cell[data-heat-index="' + topIndex + '"]')
  await focusElement(app, topCell)
  eq('focusing a heat cell updates the readout', root.querySelector('.luc-heat-readout').textContent, topCell.getAttribute('aria-label'))
  eq('focused heat cell becomes the roving tab stop', topCell.getAttribute('tabindex'), '0')
  await keyDown(app, topCell, 'ArrowRight')
  const rightIndex = Math.floor(topIndex / 24) * 24 + Math.min(23, topIndex % 24 + 1)
  const rightCell = root.querySelector('.luc-heat-cell[data-heat-index="' + rightIndex + '"]')
  check('ArrowRight moves focus to the next cell and updates the readout', dom.window.document.activeElement === rightCell && root.querySelector('.luc-heat-readout').textContent === rightCell.getAttribute('aria-label'), root.querySelector('.luc-heat-readout').textContent)
  if (rightIndex !== topIndex) eq('previous roving cell becomes untabbable', topCell.getAttribute('tabindex'), '-1')
  await act(async () => { dom.window.document.activeElement.blur(); await delay(25) })
  eq('blurring the heatmap restores the busiest readout', root.querySelector('.luc-heat-readout').textContent, heatBefore)

  await click(app, btnText(root.querySelector('.luc-trend-card'), '.luc-seg-btn', '费用'))
  const rangeToday = btnText(root.querySelector('.luc-toolbar'), '.luc-seg-btn', '今天')
  await click(app, rangeToday)
  await flush(60)
  check('switching range requests range=today', app.fetchCalls.some((c) => c.url.endsWith('range=today')))
  eq('range today active state', rangeToday.getAttribute('aria-pressed'), 'true')
  check('today range summary shows today for start and end', root.querySelector('.luc-toolbar-range').textContent.includes(snaps.today.range.startDate) && root.querySelector('.luc-toolbar-range').textContent.includes(snaps.today.range.endDate) && snaps.today.range.startDate === snaps.today.range.endDate)
  check('today snapshot provides sparse hour and minute buckets', snaps.today.hours.length > 0 && snaps.today.minutes.length > 0)
  if (snaps.today.stats.requests > 0) {
    eq('today total cost rendered', root.querySelector('.luc-hero-value').textContent, yuan(snaps.today.stats.costNano))
    eq('today table rows match snapshot', root.querySelectorAll('.luc-table-row').length, snaps.today.sessions.length)
    const todayBars = Array.from(root.querySelectorAll('.luc-trend-card .luc-bar-col'))
    eq('today chart adapts to 30-minute buckets at the fallback chart width', root.querySelector('.luc-trend-card').getAttribute('data-grain'), '30')
    eq('today chart renders 48 half-hour bars', todayBars.length, 48)
    check('today bars are ordered by start time without fixed day labels', todayBars.every((bar, index) => Number(bar.getAttribute('data-start')) > (index > 0 ? Number(todayBars[index - 1].getAttribute('data-start')) : 0)) && todayBars.every((bar) => !bar.hasAttribute('data-date')))
    const todayChartText = textOf(root.querySelector('.luc-trend-card'))
    check('today chart shows adaptive half-hour labels including first and last', todayChartText.includes('00:00') && todayChartText.includes('23:30') && todayChartText.includes('12:00'))
    check('today chart subtitle names the 30-minute grain', textOf(root.querySelector('.luc-trend-card .luc-card-sub')).includes('每 30 分钟汇总'), textOf(root.querySelector('.luc-trend-card .luc-card-sub')))
    const todayAria = root.querySelector('.luc-trend-card .luc-chart-plot').getAttribute('aria-label')
    check('today chart aria describes adaptive grain, chart kind and count', todayAria.includes('费用 柱状图') && todayAria.includes('30 分钟') && todayAria.includes('48 个时段'), todayAria)
    const todayReadout = textOf(root.querySelector('.luc-chart-readout'))
    check('today readout defaults to peak half-hour bucket', todayReadout.startsWith('峰值') && todayReadout.includes(snaps.today.range.endDate) && /\d{2}:\d{2}–\d{2}:\d{2}/.test(todayReadout), todayReadout)
    const todayFooter = textOf(root.querySelector('.luc-chart-footer'))
    check('today footer uses bucket average and peak bucket wording', todayFooter.includes('时段均') && todayFooter.includes('48 个时段') && todayFooter.includes('峰值时段') && todayFooter.includes(yuan(snaps.today.stats.costNano / 48)), todayFooter)
    const otherBar = todayBars.find((bar) => !bar.classList.contains('luc-bar-col-active'))
    const otherRange = (otherBar.getAttribute('aria-label').match(/\d{2}:\d{2}–\d{2}:\d{2}/) || [''])[0]
    await hover(app, otherBar)
    check('hovering a half-hour bar updates the readout to that bucket', !textOf(root.querySelector('.luc-chart-readout')).startsWith('峰值') && textOf(root.querySelector('.luc-chart-readout')).includes(otherRange), textOf(root.querySelector('.luc-chart-readout')))
    await hover(app, otherBar, 'mouseout')
    check('leaving a half-hour bar restores the peak readout', textOf(root.querySelector('.luc-chart-readout')).startsWith('峰值'))
    await click(app, otherBar)
    check('clicking a half-hour bar pins it', otherBar.getAttribute('aria-pressed') === 'true' && textOf(root.querySelector('.luc-chart-readout')).startsWith('已固定'), textOf(root.querySelector('.luc-chart-readout')))
    await click(app, otherBar)
    await click(app, btnText(root.querySelector('.luc-trend-card'), '.luc-seg-btn', 'Token'))
    const tokenHourFooter = textOf(root.querySelector('.luc-chart-footer'))
    check('today token mode footer uses adaptive bucket average and peak bucket', tokenHourFooter.includes(`时段均 ${compact(snaps.today.stats.tokens.totalTokens / 48)} tok`) && tokenHourFooter.includes('峰值时段') && !tokenHourFooter.includes('¥'), tokenHourFooter)
    check('today token mode readout defaults to the token peak bucket', textOf(root.querySelector('.luc-chart-readout')).startsWith('峰值') && /\d{2}:\d{2}–\d{2}:\d{2}/.test(textOf(root.querySelector('.luc-chart-readout'))), textOf(root.querySelector('.luc-chart-readout')))
    eq('today token bars all use token styling', root.querySelectorAll('.luc-trend-card .luc-bar-token').length, 48)
    await click(app, btnText(root.querySelector('.luc-trend-card'), '.luc-seg-btn', '费用'))
  } else {
    check('today empty state renders when no usage recorded today', textOf(root.querySelector('.luc-empty-card')).includes('这段时间还没有用量记录'))
  }

  const range7 = btnText(root.querySelector('.luc-toolbar'), '.luc-seg-btn', '近 7 天')
  await click(app, range7)
  await flush(60)
  check('switching range requests range=7d', app.fetchCalls.some((c) => c.url.includes('range=7d')))
  eq('range 7d active state', range7.getAttribute('aria-pressed'), 'true')
  eq('7d total cost rendered', root.querySelector('.luc-hero-value').textContent, yuan(snaps['7d'].stats.costNano))
  eq('7d table rows match snapshot', root.querySelectorAll('.luc-table-row').length, snaps['7d'].sessions.length)
  eq('7d chart adapts to 2-hour buckets at the fallback chart width', root.querySelector('.luc-trend-card').getAttribute('data-grain'), '120')
  eq('7d chart renders 84 two-hour bars', root.querySelectorAll('.luc-trend-card .luc-bar-col').length, 84)
  check('7d chart subtitle names the 2-hour grain and bars are timestamped', textOf(root.querySelector('.luc-trend-card .luc-card-sub')).includes('每 2 小时汇总') && root.querySelectorAll('.luc-trend-card .luc-bar-col[data-start]').length === 84)
  check('7d range summary updated', root.querySelector('.luc-toolbar-range').textContent.includes(snaps['7d'].range.startDate))
  const range30 = btnText(root.querySelector('.luc-toolbar'), '.luc-seg-btn', '近 30 天')
  await click(app, range30)
  await flush(60)
  check('switching range requests range=30d', app.fetchCalls.some((c) => c.url.includes('range=30d')))
  eq('30d table rows match snapshot', root.querySelectorAll('.luc-table-row').length, snaps['30d'].sessions.length)
  eq('30d chart adapts to 8-hour buckets at the fallback chart width', root.querySelector('.luc-trend-card').getAttribute('data-grain'), '480')
  eq('30d chart renders 90 eight-hour bars', root.querySelectorAll('.luc-trend-card .luc-bar-col').length, 90)
  check('30d chart subtitle names the 8-hour grain', textOf(root.querySelector('.luc-trend-card .luc-card-sub')).includes('每 8 小时汇总'))
  const rangeAll = btnText(root.querySelector('.luc-toolbar'), '.luc-seg-btn', '全部')
  await click(app, rangeAll)
  await flush(60)
  eq('returning to all restores all-time rows', root.querySelectorAll('.luc-table-row').length, all.sessions.length)
  eq('returning to all restores all-time cost', root.querySelector('.luc-hero-value').textContent, yuan(all.stats.costNano))
  eq('no missing keys after interactions', app.missing.size, 0)
  eq('no React console errors after interactions', consoleErrors.length, 0)
  await cleanupApp(app)
}

// 2b. the dashboard remembers the last selected range
{
  const rangeKey = 'dsh.localUsageCost.dashboardRange.v1'
  const app1 = await makeApp()
  const view1 = await renderSlot(app1, 'main')
  await flush(60)
  await click(app1, btnText(view1.container.querySelector('.luc-toolbar'), '.luc-seg-btn', '今天'))
  await flush(60)
  eq('changing dashboard range stores the selected option', dom.window.localStorage.getItem(rangeKey), 'today')
  eq('today remains active before leaving', btnText(view1.container.querySelector('.luc-toolbar'), '.luc-seg-btn', '今天').getAttribute('aria-pressed'), 'true')
  await cleanupApp(app1)

  const app2 = await makeApp({ keepStorage: true })
  const view2 = await renderSlot(app2, 'main')
  await flush(60)
  const todayButton = btnText(view2.container.querySelector('.luc-toolbar'), '.luc-seg-btn', '今天')
  const allButton = btnText(view2.container.querySelector('.luc-toolbar'), '.luc-seg-btn', '全部')
  eq('re-entering restores saved Today instead of defaulting to all', todayButton.getAttribute('aria-pressed'), 'true')
  eq('all button is not selected when a saved range exists', allButton.getAttribute('aria-pressed'), 'false')
  check('restored dashboard loads saved range data', app2.fetchCalls.some((call) => call.url.endsWith('range=today')))
  if (snaps.today.stats.requests > 0) {
    eq('restored Today shows today cost', view2.container.querySelector('.luc-hero-value').textContent, yuan(snaps.today.stats.costNano))
  eq('restored Today renders adaptive half-hour chart', view2.container.querySelectorAll('.luc-trend-card .luc-bar-col').length, 48)
  } else {
    check('restored empty Today renders its empty state', textOf(view2.container.querySelector('.luc-empty-card')).includes('这段时间还没有用量记录'))
  }
  await click(app2, btnText(view2.container.querySelector('.luc-toolbar'), '.luc-seg-btn', '近 7 天'))
  await flush(60)
  eq('next selection overwrites remembered range', dom.window.localStorage.getItem(rangeKey), '7d')
  await cleanupApp(app2)

  const app3 = await makeApp({ keepStorage: true })
  const view3 = await renderSlot(app3, 'main')
  await flush(60)
  eq('latest remembered range wins on re-entry', btnText(view3.container.querySelector('.luc-toolbar'), '.luc-seg-btn', '近 7 天').getAttribute('aria-pressed'), 'true')
  eq('restored 7d shows 7d cost', view3.container.querySelector('.luc-hero-value').textContent, yuan(snaps['7d'].stats.costNano))
  eq('restored 7d uses adaptive two-hour bars', view3.container.querySelectorAll('.luc-trend-card .luc-bar-col').length, 84)
  await cleanupApp(app3)

  dom.window.localStorage.setItem(rangeKey, 'not-a-range')
  const app4 = await makeApp({ keepStorage: true })
  const view4 = await renderSlot(app4, 'main')
  await flush(60)
  eq('invalid saved range falls back to all', btnText(view4.container.querySelector('.luc-toolbar'), '.luc-seg-btn', '全部').getAttribute('aria-pressed'), 'true')
  check('fallback still loads all data', app4.fetchCalls.some((call) => call.url.endsWith('range=all')))
  eq('no missing keys during range memory test', app4.missing.size, 0)
  eq('no errors during range memory test', consoleErrors.length, 0)
  await cleanupApp(app4)
}

// 2c. the dashboard remembers trend metric, chart type, and composition metric
{
  const trendKey = 'dsh.localUsageCost.dashboardTrendMetric.v1'
  const chartKey = 'dsh.localUsageCost.dashboardChartType.v1'
  const compositionKey = 'dsh.localUsageCost.dashboardCompositionMetric.v1'
  const app1 = await makeApp()
  const view1 = await renderSlot(app1, 'main')
  await flush(60)
  const root1 = view1.container
  eq('default trend metric is cost', btnText(root1.querySelector('.luc-trend-card'), '.luc-seg-btn', '费用').getAttribute('aria-pressed'), 'true')
  eq('default chart type is bars', root1.querySelector('.luc-trend-card').getAttribute('data-chart-type'), 'bar')
  eq('default composition metric is cost', btnText(root1.querySelector('.luc-mix-card'), '.luc-seg-btn', '费用构成').getAttribute('aria-pressed'), 'true')
  await click(app1, btnText(root1.querySelector('.luc-trend-card'), '.luc-seg-btn', 'Token'))
  await click(app1, btnText(root1.querySelector('.luc-trend-card'), '.luc-seg-btn', '折线'))
  await click(app1, btnText(root1.querySelector('.luc-mix-card'), '.luc-seg-btn', 'Token 构成'))
  await flush(60)
  eq('trend metric selection is persisted', dom.window.localStorage.getItem(trendKey), 'tokens')
  eq('chart type selection is persisted', dom.window.localStorage.getItem(chartKey), 'line')
  eq('composition metric selection is persisted', dom.window.localStorage.getItem(compositionKey), 'tokens')
  eq('selected chart type is line before leaving', root1.querySelector('.luc-trend-card').getAttribute('data-chart-type'), 'line')
  await cleanupApp(app1)

  const app2 = await makeApp({ keepStorage: true })
  const view2 = await renderSlot(app2, 'main')
  await flush(60)
  const root2 = view2.container
  eq('re-entering restores trend Token selection', btnText(root2.querySelector('.luc-trend-card'), '.luc-seg-btn', 'Token').getAttribute('aria-pressed'), 'true')
  eq('re-entering restores line chart type', root2.querySelector('.luc-trend-card').getAttribute('data-chart-type'), 'line')
  eq('re-entering renders restored line chart', root2.querySelectorAll('.luc-trend-card .luc-line-svg').length, 1)
  eq('re-entering restores token line styling', root2.querySelectorAll('.luc-trend-card .luc-line-token').length, 1)
  eq('re-entering restores composition Token selection', btnText(root2.querySelector('.luc-mix-card'), '.luc-seg-btn', 'Token 构成').getAttribute('aria-pressed'), 'true')
  eq('restored composition shows token donut total', root2.querySelector('.luc-donut-value').textContent, compact(all.stats.tokens.totalTokens))
  await click(app2, btnText(root2.querySelector('.luc-trend-card'), '.luc-seg-btn', '费用'))
  await click(app2, btnText(root2.querySelector('.luc-trend-card'), '.luc-seg-btn', '柱状'))
  await click(app2, btnText(root2.querySelector('.luc-mix-card'), '.luc-seg-btn', '费用构成'))
  await flush(60)
  eq('switching trend metric back persists cost', dom.window.localStorage.getItem(trendKey), 'cost')
  eq('switching chart type back persists bars', dom.window.localStorage.getItem(chartKey), 'bar')
  eq('switching composition metric back persists cost', dom.window.localStorage.getItem(compositionKey), 'cost')
  await cleanupApp(app2)

  dom.window.localStorage.setItem(trendKey, 'bogus')
  dom.window.localStorage.setItem(chartKey, 'pie')
  dom.window.localStorage.setItem(compositionKey, 'bogus')
  const app3 = await makeApp({ keepStorage: true })
  const view3 = await renderSlot(app3, 'main')
  await flush(60)
  const root3 = view3.container
  eq('invalid saved trend metric falls back to cost', btnText(root3.querySelector('.luc-trend-card'), '.luc-seg-btn', '费用').getAttribute('aria-pressed'), 'true')
  eq('invalid saved chart type falls back to bars', root3.querySelector('.luc-trend-card').getAttribute('data-chart-type'), 'bar')
  eq('invalid saved composition metric falls back to cost', btnText(root3.querySelector('.luc-mix-card'), '.luc-seg-btn', '费用构成').getAttribute('aria-pressed'), 'true')
  eq('no missing keys during chart choice memory test', app3.missing.size, 0)
  eq('no errors during chart choice memory test', consoleErrors.length, 0)
  await cleanupApp(app3)
}

// 2d. rolling 24h range: dashboard, trend window, and remembered range
{
  const formatShortTime = (ms) => {
    const d = new Date(ms + 8 * 60 * 60 * 1000)
    return d.toISOString().slice(5, 10) + ' ' + String(d.getUTCHours()).padStart(2, '0') + ':' + String(d.getUTCMinutes()).padStart(2, '0')
  }
  const rolling = snaps['24h']
  const grainMs = 30 * 60000
  const dayStartMs = Date.parse(rolling.range.startDate + 'T00:00:00+08:00')
  const gridStart = dayStartMs + Math.floor((rolling.range.startAt - dayStartMs) / grainMs) * grainMs
  const expectedHourlyBuckets = Math.ceil((rolling.range.endAt - gridStart) / grainMs)
  const fetchState = makeFetch()
  const app = await makeApp({ fetchState })
  const view = await renderSlot(app, 'main')
  const root = view.container
  await flush(60)
  const range24 = btnText(root.querySelector('.luc-toolbar'), '.luc-seg-btn', '近 24 小时')
  check('dashboard toolbar includes Last 24 hours option', Boolean(range24))
  await click(app, range24)
  await flush(60)
  check('switching range requests range=24h', app.fetchCalls.some((call) => call.url.endsWith('range=24h')))
  eq('24h range button is active', range24.getAttribute('aria-pressed'), 'true')
  eq('dashboard range memory stores 24h', dom.window.localStorage.getItem('dsh.localUsageCost.dashboardRange.v1'), '24h')
  const summaryText = root.querySelector('.luc-toolbar-range').textContent
  check('24h toolbar summary shows exact rolling timestamps', summaryText.includes('滚动 24 小时') && summaryText.includes(formatShortTime(rolling.range.startAt)) && summaryText.includes(formatShortTime(rolling.range.endAt)), summaryText)
  if (rolling.stats.requests > 0) {
    eq('24h dashboard total cost matches rolling snapshot', root.querySelector('.luc-hero-value').textContent, yuan(rolling.stats.costNano))
    eq('24h dashboard session rows match rolling snapshot', root.querySelectorAll('.luc-table-row').length, rolling.sessions.length)
    eq('24h trend keeps 30-minute grain at fallback width', root.querySelector('.luc-trend-card').getAttribute('data-grain'), '30')
    eq('24h trend bucket count follows rolling window span', root.querySelectorAll('.luc-trend-card .luc-bar-col').length, expectedHourlyBuckets)
    check('24h trend first bucket aligns to a Beijing 30-minute clock boundary', Number(root.querySelector('.luc-trend-card .luc-bar-col').getAttribute('data-start')) === gridStart && (gridStart - dayStartMs) % grainMs === 0 && gridStart <= rolling.range.startAt && gridStart > rolling.range.startAt - grainMs, `${gridStart} vs ${rolling.range.startAt}`)
    check('24h trend labels include both dates and time', /\d{2}-\d{2} \d{2}:\d{2}/.test(textOf(root.querySelector('.luc-trend-card'))))
    check('24h trend footer reports dynamic bucket count', textOf(root.querySelector('.luc-chart-footer')).includes('时段均') && textOf(root.querySelector('.luc-chart-footer')).includes(`${expectedHourlyBuckets} 个时段`), textOf(root.querySelector('.luc-chart-footer')))
    check('24h readout includes a clock bucket range', /\d{2}:\d{2}–\d{2}:\d{2}/.test(textOf(root.querySelector('.luc-chart-readout'))), textOf(root.querySelector('.luc-chart-readout')))
    const pinBar = Array.from(root.querySelectorAll('.luc-trend-card .luc-bar-col')).find((bar) => !bar.classList.contains('luc-bar-col-active'))
    const pinStart = pinBar.getAttribute('data-start')
    await click(app, pinBar)
    check('24h bucket selected before refresh is pinned', pinBar.getAttribute('aria-pressed') === 'true' && textOf(root.querySelector('.luc-chart-readout')).startsWith('已固定'))
    const phase = ((rolling.range.startAt - gridStart) % grainMs + grainMs) % grainMs
    const remaining = grainMs - phase
    const shiftMs = remaining > 2 ? Math.max(1, Math.min(1000, Math.floor(remaining / 2))) : 0
    fetchState.setHandler(async (url) => {
      const u = new URL(url, 'http://127.0.0.1:51790/')
      if (u.searchParams.get('range') !== '24h' || u.searchParams.get('view') === 'badge') return null
      const shifted = JSON.parse(JSON.stringify(rolling))
      shifted.range.startAt += shiftMs
      shifted.range.endAt += shiftMs
      shifted.generatedAt = Date.now()
      return { ok: true, status: 200, async json() { return shifted } }
    })
    await click(app, root.querySelector('.luc-refresh'))
    await flush(100)
    check('24h window refreshes with a moving now', app.fetchCalls.slice(-4).some((call) => call.url.includes('range=24h') && call.url.includes('refresh=1')))
    eq('24h clock grid stays put after refresh', Number(root.querySelector('.luc-trend-card .luc-bar-col').getAttribute('data-start')), gridStart)
    const refreshedPin = root.querySelector('.luc-trend-card .luc-bar-col[data-start="' + pinStart + '"]')
    check('pinned 24h bucket survives a rolling-window refresh', refreshedPin && refreshedPin.getAttribute('aria-pressed') === 'true' && textOf(root.querySelector('.luc-chart-readout')).startsWith('已固定'))
    await click(app, refreshedPin)
    await click(app, btnText(root.querySelector('.luc-trend-card'), '.luc-seg-btn', '折线'))
    eq('24h line chart renders smooth SVG path', root.querySelectorAll('.luc-trend-card .luc-line-stroke').length, 1)
    eq('24h line chart point count follows rolling buckets', root.querySelectorAll('.luc-trend-card .luc-line-dot').length, expectedHourlyBuckets)
    eq('24h line chart has one fewer cubic segment', root.querySelector('.luc-trend-card .luc-line-stroke').getAttribute('d').split(' C ').length - 1, expectedHourlyBuckets - 1)
  } else {
    check('24h empty dashboard renders empty state', textOf(root.querySelector('.luc-empty-card')).includes('这段时间还没有用量记录'))
  }
  eq('no missing keys in 24h dashboard test', app.missing.size, 0)
  eq('no errors in 24h dashboard test', consoleErrors.length, 0)
  await cleanupApp(app)

  const app2 = await makeApp({ keepStorage: true })
  const view2 = await renderSlot(app2, 'main')
  const root2 = view2.container
  await flush(60)
  eq('re-entering restores remembered 24h range', btnText(root2.querySelector('.luc-toolbar'), '.luc-seg-btn', '近 24 小时').getAttribute('aria-pressed'), 'true')
  check('restored 24h dashboard loads range=24h', app2.fetchCalls.some((call) => call.url.endsWith('range=24h')))
  if (rolling.stats.requests > 0) eq('restored 24h dashboard shows rolling cost', root2.querySelector('.luc-hero-value').textContent, yuan(rolling.stats.costNano))
  else check('restored empty 24h dashboard renders empty state', textOf(root2.querySelector('.luc-empty-card')).includes('这段时间还没有用量记录'))
  await cleanupApp(app2)
}

// 3. stale warning + successful refresh
{
  const fetchState = makeFetch()
  const app = await makeApp({ fetchState })
  const view = await renderSlot(app, 'main')
  const root = view.container
  const trailingView = await renderSlot(app, 'sidebar.panellist.trailing', { wide: true, active: false })
  await flush()
  check('initial no warning banner', !root.querySelector('.luc-banner'))
  eq('sidebar cost healthy before failure', trailingView.container.querySelector('[data-luc-sidebar-cost]').textContent, '全部 · ' + yuan(all.stats.costNano))
  const beforeCalls = app.fetchCalls.length
  fetchState.setFailing(true)
  await click(app, root.querySelector('.luc-refresh'))
  await flush(50)
  check('refresh request carries refresh=1', app.fetchCalls.slice(beforeCalls).some((c) => c.url.includes('refresh=1')))
  check('stale warning shown after failed refresh', root.querySelector('.luc-banner') && textOf(root.querySelector('.luc-banner')).includes('刷新失败'), textOf(root.querySelector('.luc-banner') || root).slice(0, 200))
  eq('previous cost remains visible while stale', root.querySelector('.luc-hero-value').textContent, yuan(snaps.all.stats.costNano))
  check('header sync dot turns to warning colour when stale', root.querySelector('.luc-synced-dot').className.includes('luc-synced-dot-busy'))
  const staleCost = trailingView.container.querySelector('[data-luc-sidebar-cost]')
  check('sidebar trailing visibly marks stale data', staleCost.hasAttribute('data-luc-sidebar-stale') && staleCost.textContent.startsWith('! 全部 · ') && staleCost.textContent.includes(yuan(all.stats.costNano)), staleCost.textContent)
  check('sidebar trailing tooltip/accessible name explains stale data', staleCost.title.includes('刷新失败') && staleCost.getAttribute('aria-label').includes('刷新失败') && staleCost.getAttribute('aria-label').includes(yuan(all.stats.costNano)), staleCost.title)
  await click(app, root.querySelector('.luc-display-trigger'))
  eq('open display preview mirrors the stale badge including its marker', root.querySelector('[data-luc-display-preview]').textContent, staleCost.textContent)
  check('stale preview visibly and semantically warns', root.querySelector('[data-luc-display-preview]').textContent.startsWith('! 全部 · '))
  await act(async () => {
    dom.window.document.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))
    await delay(25)
  })
  fetchState.setFailing(false)
  await click(app, root.querySelector('.luc-refresh'))
  await flush(50)
  check('successful refresh clears warning', !root.querySelector('.luc-banner'))
  check('refresh button not disabled after completion', root.querySelector('.luc-refresh').disabled === false)
  check('successful refresh removes stale marker from sidebar', !trailingView.container.querySelector('[data-luc-sidebar-cost]').hasAttribute('data-luc-sidebar-stale') && trailingView.container.querySelector('[data-luc-sidebar-cost]').textContent === '全部 · ' + yuan(all.stats.costNano))
  check('header sync dot returns to normal', !root.querySelector('.luc-synced-dot').className.includes('luc-synced-dot-busy'))
  await click(app, root.querySelector('.luc-display-trigger'))
  check('display preview clears stale marker after recovery', root.querySelector('[data-luc-display-preview]').textContent === '全部 · ' + yuan(all.stats.costNano) && !root.querySelector('[data-luc-display-preview]').textContent.startsWith('!'))
  await cleanupApp(app)
}

// 4. initial failure → error card → retry success
{
  const fetchState = makeFetch({ fail: true })
  const app = await makeApp({ fetchState })
  const view = await renderSlot(app, 'main')
  const root = view.container
  await flush(50)
  check('initial failure renders error card', Boolean(root.querySelector('.luc-state-error')))
  check('error copy explains logs are untouched', textOf(root.querySelector('.luc-state-error')).includes('会话日志没有被修改'))
  check('header sync indicator does not claim success on error', root.querySelector('.luc-synced').textContent === '')
  fetchState.setFailing(false)
  const retry = btnText(root, '.luc-state-error button', '重试')
  await click(app, retry)
  await flush(60)
  check('retry loads dashboard after failure', Boolean(root.querySelector('.luc-hero-grid')))
  check('error card removed after retry', !root.querySelector('.luc-state-error'))
  eq('tokens shown after retry', root.querySelector('.luc-kpi-value').textContent, compact(all.stats.tokens.totalTokens))
  await cleanupApp(app)
}

// 5. customizable sidebar badge + persisted display preferences
{
  const app = await makeApp()
  const mainView = await renderSlot(app, 'main')
  const root = mainView.container
  const trailingView = await renderSlot(app, 'sidebar.panellist.trailing', { wide: true, active: false })
  await flush()

  const costEl = () => trailingView.container.querySelector('[data-luc-sidebar-cost]')
  const details = () => root.querySelector('details.luc-display-settings')
  const trigger = () => root.querySelector('.luc-display-trigger')
  const popover = () => root.querySelector('.luc-display-popover')
  const preview = () => popover().querySelector('[data-luc-display-preview]')
  const valueButton = (rowLabel, text) => {
    const row = Array.from(popover().querySelectorAll('.luc-display-row'))
      .find((el) => el.querySelector('.luc-display-label').textContent === rowLabel)
    return row ? btnText(row, '.luc-seg-btn', text) : null
  }
  const dateInputs = () => Array.from(popover().querySelectorAll('.luc-display-date-input'))
  const stored = () => JSON.parse(dom.window.localStorage.getItem('dsh.localUsageCost.sidebarDisplay.v1') || 'null')
  const endDate = all.range.endDate
  const start7 = shiftDateForTest(endDate, -6)
  const start30 = shiftDateForTest(endDate, -29)
  const sumDays = (from, to) => all.days
    .filter((day) => day.date >= from && day.date <= to)
    .reduce((acc, day) => ({ costNano: acc.costNano + day.costNano, tokens: acc.tokens + day.tokens }), { costNano: 0, tokens: 0 })
  const formatShortTime = (ms) => {
    const d = new Date(ms + 8 * 60 * 60 * 1000)
    return d.toISOString().slice(5, 10) + ' ' + String(d.getUTCHours()).padStart(2, '0') + ':' + String(d.getUTCMinutes()).padStart(2, '0')
  }

  eq('customization shares one all snapshot fetch', app.fetchCalls.filter((c) => c.url === '/dsh-local-usage/snapshot?range=all').length, 1)
  eq('sidebar badge and preview share one compact all fetch', app.fetchCalls.filter((c) => c.url === '/dsh-local-usage/snapshot?range=all&view=badge').length, 1)
  eq('default badge includes visible range and cost', costEl().textContent, '全部 · ' + yuan(all.stats.costNano))
  eq('default display preferences are not persisted until changed', dom.window.localStorage.getItem('dsh.localUsageCost.sidebarDisplay.v1'), null)
  check('display settings start closed', details() && details().open === false)
  check('header trigger action label summarizes default sidebar display', trigger().textContent.includes('自定义角标') && trigger().textContent.includes('全部 · 费用'), trigger().textContent)
  eq('trigger accessible name keeps label and state when the visual label is hidden on narrow screens', trigger().getAttribute('aria-label'), '自定义角标：全部 · 费用')

  await click(app, trigger())
  check('clicking trigger opens the display popover', details().open === true)
  check('popover names the sidebar badge and explains scope', textOf(popover()).includes('侧边栏角标') && textOf(popover()).includes('只改变侧边栏入口的角标') && textOf(popover()).includes('看板自己的时间范围仍由上方工具栏单独控制'))
  const costBtn = valueButton('显示指标', '费用')
  const tokenBtn = valueButton('显示指标', 'Token')
  check('metric options rendered', Boolean(costBtn) && Boolean(tokenBtn))
  eq('cost metric selected by default', costBtn.getAttribute('aria-pressed'), 'true')
  await click(app, tokenBtn)
  eq('Token metric selected', tokenBtn.getAttribute('aria-pressed'), 'true')
  eq('Token metric changes sidebar badge from currency to tokens', costEl().textContent, '全部 · ' + compact(all.stats.tokens.totalTokens) + ' tok')
  eq('sidebar badge data attribute records token metric', costEl().getAttribute('data-luc-sidebar-metric'), 'tokens')
  check('token badge title gives compact + exact tokens and estimate caveat', costEl().title.includes('Token 用量：' + compact(all.stats.tokens.totalTokens) + '（精确 ' + all.stats.tokens.totalTokens.toLocaleString('en-US') + ' tokens）') && costEl().title.includes('不是实际账单'), costEl().title)
  check('header trigger summary follows metric', trigger().textContent.includes('全部 · Token'), trigger().textContent)
  eq('popover preview matches the sidebar badge', preview().textContent, costEl().textContent)
  eq('token metric persisted to localStorage', stored().metric, 'tokens')
  eq('stored range defaults to all', stored().range, 'all')

  const today = sumDays(endDate, endDate)
  const seven = sumDays(start7, endDate)
  const thirty = sumDays(start30, endDate)
  check('sidebar today ledger sum reconciles with host today snapshot', today.tokens === snaps.today.stats.tokens.totalTokens && today.costNano === snaps.today.stats.costNano, JSON.stringify({ today, hostTokens: snaps.today.stats.tokens.totalTokens, hostCost: snaps.today.stats.costNano }))
  check('sidebar 7d ledger sum reconciles with host 7d snapshot', seven.tokens === snaps['7d'].stats.tokens.totalTokens && seven.costNano === snaps['7d'].stats.costNano, JSON.stringify({ seven, hostTokens: snaps['7d'].stats.tokens.totalTokens, hostCost: snaps['7d'].stats.costNano }))
  check('sidebar 30d ledger sum reconciles with host 30d snapshot', thirty.tokens === snaps['30d'].stats.tokens.totalTokens && thirty.costNano === snaps['30d'].stats.costNano, JSON.stringify({ thirty, hostTokens: snaps['30d'].stats.tokens.totalTokens, hostCost: snaps['30d'].stats.costNano }))

  await click(app, valueButton('统计范围', '今天'))
  eq('today token badge shows range + tokens', costEl().textContent, '今天 · ' + compact(today.tokens) + ' tok')
  eq('sidebar badge data attribute records today', costEl().getAttribute('data-luc-sidebar-range'), 'today')
  eq('today range preference persisted', stored().range, 'today')
  check('today badge title has range name, today date and token value', costEl().title.includes('范围：今天（' + endDate + ' → ' + endDate + '，北京时间）') && costEl().title.includes('Token 用量：' + compact(today.tokens)), costEl().title)
  eq('popover preview follows today selection', preview().textContent, costEl().textContent)
  await click(app, valueButton('显示指标', '费用'))
  eq('today cost badge shows range + estimated cost', costEl().textContent, '今天 · ' + yuan(today.costNano))
  check('today cost badge title gives estimated cost for the single day', costEl().title.includes('估算费用：' + yuan(today.costNano)) && costEl().title.includes('不是实际账单'), costEl().title)
  await click(app, valueButton('显示指标', 'Token'))

  await click(app, valueButton('统计范围', '近 7 天'))
  eq('7d token badge shows range + tokens', costEl().textContent, '近7天 · ' + compact(seven.tokens) + ' tok')
  eq('sidebar badge data attribute records 7d', costEl().getAttribute('data-luc-sidebar-range'), '7d')
  check('7d badge title has range name, both dates and token value', costEl().title.includes('范围：近 7 天（' + start7 + ' → ' + endDate + '，北京时间）') && costEl().title.includes('Token 用量：' + compact(seven.tokens)), costEl().title)
  eq('popover preview follows 7d selection', preview().textContent, costEl().textContent)

  await click(app, valueButton('统计范围', '近 30 天'))
  eq('30d token badge shows range + tokens', costEl().textContent, '近30天 · ' + compact(thirty.tokens) + ' tok')
  eq('preferences persisted range 30d', stored().range, '30d')
  await click(app, valueButton('显示指标', '费用'))
  eq('30d cost badge shows range + estimated cost', costEl().textContent, '近30天 · ' + yuan(thirty.costNano))
  check('30d cost badge title gives estimated cost and caveat', costEl().title.includes('估算费用：' + yuan(thirty.costNano)) && costEl().title.includes('按公开牌价与模型目录价估算，不是实际账单'), costEl().title)

  const rolling = snaps['24h']
  await click(app, valueButton('统计范围', '近 24 小时'))
  await flush(60)
  eq('24h cost badge uses exact rolling snapshot stats', costEl().textContent, '近24小时 · ' + yuan(rolling.stats.costNano))
  eq('sidebar badge data attribute records 24h', costEl().getAttribute('data-luc-sidebar-range'), '24h')
  eq('24h range preference persisted', stored().range, '24h')
  check('sidebar loads compact rolling 24h snapshot when selected', app.fetchCalls.some((call) => call.url === '/dsh-local-usage/snapshot?range=24h&view=badge'))
  check('sidebar 24h selection does not request the full 24h payload', !app.fetchCalls.some((call) => call.url === '/dsh-local-usage/snapshot?range=24h'))
  check('24h badge title names rolling range with exact window times', costEl().title.includes(`范围：近 24 小时（${formatShortTime(rolling.range.startAt)} → ${formatShortTime(rolling.range.endAt)}，北京时间）`) && costEl().title.includes('估算费用：' + yuan(rolling.stats.costNano)), costEl().title)
  eq('popover preview follows 24h selection', preview().textContent, costEl().textContent)
  await click(app, valueButton('显示指标', 'Token'))
  eq('24h token badge shows rolling snapshot token total', costEl().textContent, '近24小时 · ' + compact(rolling.stats.tokens.totalTokens) + ' tok')
  check('24h token badge title includes exact total and window', costEl().title.includes(`范围：近 24 小时（${formatShortTime(rolling.range.startAt)} → ${formatShortTime(rolling.range.endAt)}，北京时间）`) && costEl().title.includes('Token 用量：' + compact(rolling.stats.tokens.totalTokens)), costEl().title)
  await click(app, valueButton('显示指标', '费用'))
  eq('returning to cost keeps 24h rolling range', costEl().textContent, '近24小时 · ' + yuan(rolling.stats.costNano))

  await click(app, valueButton('统计范围', '自定义'))
  const allSummary = sumDays(all.range.startDate, endDate)
  const fullLabel = compactDatesForTest(all.range.startDate, endDate)
  check('choosing custom reveals two date inputs prefilled with the available range', dateInputs().length === 2 && dateInputs()[0].value === all.range.startDate && dateInputs()[1].value === endDate, dateInputs().map((d) => d.value).join(','))
  check('custom date inputs are bounded to recorded coverage', dateInputs().every((input) => input.getAttribute('min') === all.range.startDate && input.getAttribute('max') === endDate))
  eq('custom mode initially covers the full available range', costEl().textContent, fullLabel + ' · ' + yuan(allSummary.costNano))
  const fromDate = all.days[2].date
  const toDate = all.days[9].date
  const custom = sumDays(fromDate, toDate)
  const customLabel = compactDatesForTest(fromDate, toDate)
  await typeInput(app, dateInputs()[0], fromDate)
  await typeInput(app, dateInputs()[1], toDate)
  eq('custom start/end dates update the badge with compact range + cost', costEl().textContent, customLabel + ' · ' + yuan(custom.costNano))
  eq('popover preview follows custom dates', preview().textContent, costEl().textContent)
  eq('custom range stored in localStorage', stored().range + ':' + stored().from + ':' + stored().to, 'custom:' + fromDate + ':' + toDate)
  check('custom badge title names the custom range and both dates', costEl().title.includes('范围：自定义（' + fromDate + ' → ' + toDate + '，北京时间）') && costEl().title.includes('估算费用：' + yuan(custom.costNano)), costEl().title)

  await typeInput(app, dateInputs()[0], all.days[20].date)
  const badAlert = popover().querySelector('[role="alert"]')
  check('start date after end date shows an inline error', Boolean(badAlert) && badAlert.textContent.includes('开始日期不能晚于结束日期'), badAlert ? badAlert.textContent : 'no alert')
  check('invalid date inputs are tied to the alert for assistive tech', Boolean(badAlert) && badAlert.id === 'luc-display-date-error' && dateInputs().every((input) => input.getAttribute('aria-invalid') === 'true' && input.getAttribute('aria-describedby') === 'luc-display-date-error'))
  eq('invalid custom range keeps last valid badge', costEl().textContent, customLabel + ' · ' + yuan(custom.costNano))
  eq('invalid custom range is not persisted', stored().from, fromDate)
  await typeInput(app, dateInputs()[0], '')
  check('clearing a custom date shows an incomplete-date error', Boolean(popover().querySelector('[role="alert"]')) && popover().querySelector('[role="alert"]').textContent.includes('完整的开始日期和结束日期'))
  eq('incomplete dates do not overwrite saved range', stored().from, fromDate)
  await typeInput(app, dateInputs()[0], fromDate)
  check('fixing the custom dates clears the error', !popover().querySelector('[role="alert"]'))
  check('fixing the custom dates clears input invalid/describedby state', dateInputs().every((input) => input.getAttribute('aria-invalid') === null && input.getAttribute('aria-describedby') === null))
  eq('fixed custom dates restore the expected badge', costEl().textContent, customLabel + ' · ' + yuan(custom.costNano))

  const beforeCoverage = shiftDateForTest(all.range.startDate, -1)
  await typeInput(app, dateInputs()[0], beforeCoverage)
  let coverageAlert = popover().querySelector('[role="alert"]')
  check('start date before recorded coverage is rejected with the coverage range', Boolean(coverageAlert) && coverageAlert.textContent.includes(`自定义日期需在已有记录范围内：${all.range.startDate} 至 ${endDate}`), coverageAlert ? coverageAlert.textContent : 'no alert')
  eq('out-of-coverage start keeps last valid badge', costEl().textContent, customLabel + ' · ' + yuan(custom.costNano))
  eq('out-of-coverage start is not persisted', stored().from, fromDate)
  check('out-of-coverage start marks both inputs invalid for AT', dateInputs().every((input) => input.getAttribute('aria-invalid') === 'true' && input.getAttribute('aria-describedby') === 'luc-display-date-error'))
  await typeInput(app, dateInputs()[0], fromDate)
  check('restoring the start date clears the coverage error', !popover().querySelector('[role="alert"]'))
  const afterCoverage = shiftDateForTest(endDate, 1)
  await typeInput(app, dateInputs()[1], afterCoverage)
  coverageAlert = popover().querySelector('[role="alert"]')
  check('end date after recorded coverage is rejected with the coverage range', Boolean(coverageAlert) && coverageAlert.textContent.includes(`自定义日期需在已有记录范围内：${all.range.startDate} 至 ${endDate}`), coverageAlert ? coverageAlert.textContent : 'no alert')
  eq('out-of-coverage end keeps last valid badge', costEl().textContent, customLabel + ' · ' + yuan(custom.costNano))
  eq('out-of-coverage end is not persisted', stored().to, toDate)
  await typeInput(app, dateInputs()[1], toDate)
  check('restoring the end date clears the coverage error', !popover().querySelector('[role="alert"]'))

  await click(app, valueButton('显示指标', 'Token'))
  const customTokenText = customLabel + ' · ' + compact(custom.tokens) + ' tok'
  eq('custom-range token badge shows compact range + tokens', costEl().textContent, customTokenText)

  await act(async () => {
    dom.window.document.body.dispatchEvent(new dom.window.Event('pointerdown', { bubbles: true }))
    await delay(25)
  })
  eq('outside pointerdown closes the display popover', details().open, false)
  await click(app, trigger())
  eq('trigger reopens the popover', details().open, true)
  await act(async () => {
    dom.window.document.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))
    await delay(25)
  })
  eq('Escape closes the display popover', details().open, false)
  check('Escape returns focus to the trigger', dom.window.document.activeElement === trigger())
  eq('no missing locale keys in customization test', app.missing.size, 0)
  eq('no React errors in customization test', consoleErrors.length, 0)
  await cleanupApp(app)

  const app2 = await makeApp({ keepStorage: true })
  const trailing2 = await renderSlot(app2, 'sidebar.panellist.trailing', { wide: true, active: false })
  const main2 = await renderSlot(app2, 'main')
  await flush()
  const cost2 = trailing2.container.querySelector('[data-luc-sidebar-cost]')
  eq('persisted custom token badge restored after reload', cost2.textContent, customTokenText)
  eq('persisted metric/range attrs restored', cost2.getAttribute('data-luc-sidebar-metric') + ':' + cost2.getAttribute('data-luc-sidebar-range'), 'tokens:custom')
  check('persisted trigger summary restored', main2.container.querySelector('.luc-display-trigger').textContent.includes(customLabel + ' · Token'))
  eq('persisted settings do not trigger an extra all fetch on mount', app2.fetchCalls.filter((c) => c.url === '/dsh-local-usage/snapshot?range=all').length, 1)
  await cleanupApp(app2)

  dom.window.localStorage.setItem('dsh.localUsageCost.sidebarDisplay.v1', JSON.stringify({ metric: 'tokens', range: 'custom', from: '2026-12-17', to: '2026-12-01' }))
  const appInvalid = await makeApp({ keepStorage: true })
  const trailingInvalid = await renderSlot(appInvalid, 'sidebar.panellist.trailing', { wide: true, active: false })
  await flush()
  const invalidCost = trailingInvalid.container.querySelector('[data-luc-sidebar-cost]')
  eq('invalid stored custom range falls back to all-time cost default', invalidCost.textContent, '全部 · ' + yuan(all.stats.costNano))
  eq('invalid stored custom range resets metric and range attributes', invalidCost.getAttribute('data-luc-sidebar-metric') + ':' + invalidCost.getAttribute('data-luc-sidebar-range'), 'cost:all')
  await cleanupApp(appInvalid)

  const outsideFrom = shiftDateForTest(all.range.startDate, -12)
  const outsideTo = shiftDateForTest(all.range.startDate, -7)
  const outsideLabel = compactDatesForTest(outsideFrom, outsideTo)
  dom.window.localStorage.setItem('dsh.localUsageCost.sidebarDisplay.v1', JSON.stringify({ metric: 'tokens', range: 'custom', from: outsideFrom, to: outsideTo }))
  const appOutside = await makeApp({ keepStorage: true })
  const trailingOutside = await renderSlot(appOutside, 'sidebar.panellist.trailing', { wide: true, active: false })
  const mainOutside = await renderSlot(appOutside, 'main')
  await flush()
  const outsideCost = trailingOutside.container.querySelector('[data-luc-sidebar-cost]')
  eq('stored custom range outside coverage shows em dash instead of partial/zero tokens', outsideCost.textContent, outsideLabel + ' · —')
  check('out-of-coverage badge explains the recorded range instead of quoting a total', outsideCost.title.includes(`自定义范围超出已有记录（${all.range.startDate} 至 ${endDate}），角标暂显示 —`) && !outsideCost.title.includes('Token 用量：'), outsideCost.title)
  await click(appOutside, mainOutside.container.querySelector('.luc-display-trigger'))
  check('settings panel flags saved out-of-coverage dates and explains coverage', textOf(mainOutside.container.querySelector('.luc-display-popover')).includes(`自定义范围超出已有记录（${all.range.startDate} 至 ${endDate}），角标暂显示 —`))
  eq('settings preview also shows em dash for out-of-coverage custom range', mainOutside.container.querySelector('[data-luc-display-preview]').textContent, outsideLabel + ' · —')
  check('out-of-coverage date inputs expose aria-invalid/describedby', Array.from(mainOutside.container.querySelectorAll('.luc-display-date-input')).every((input) => input.getAttribute('aria-invalid') === 'true' && input.getAttribute('aria-describedby') === 'luc-display-date-error'))
  await cleanupApp(appOutside)

  dom.window.localStorage.setItem('dsh.localUsageCost.sidebarDisplay.v1', '{broken json')
  const app3 = await makeApp({ keepStorage: true })
  const trailing3 = await renderSlot(app3, 'sidebar.panellist.trailing', { wide: true, active: false })
  await flush()
  eq('malformed display preferences fall back to all-time cost', trailing3.container.querySelector('[data-luc-sidebar-cost]').textContent, '全部 · ' + yuan(all.stats.costNano))
  await cleanupApp(app3)
}


// 6. official pricing states, unpriced models, and stale/error notices
{
  function scenarioSnap({ includeKnown = true, includeUnknown = true, override = null } = {}) {
    const at = Date.now()
    const sampleTime = at - 1000
    const map = new Map()
    if (includeKnown) {
      const known = createLedger({ id: 'session-priced', cwd: 'C:\\work\\priced', origin: 'user', title: 'Priced session' }, priceBook)
      known.meta.title = 'Priced session'
      applyEvent(known, {
        type: 'assistant/message', seq: 0, time: sampleTime,
        data: { turn: 1, step: 1, message: { source: { provider: 'opencode-go', model: 'deepseek-v4.1-flash' } }, usage: { inputTokens: 1_000_000, outputTokens: 500_000, cacheReadTokens: 200_000 } },
      })
      map.set('session-priced', known)
    }
    if (includeUnknown) {
      const unknown = createLedger({ id: 'session-unpriced', cwd: 'C:\\work\\unpriced', origin: 'user', title: 'Unpriced session' }, priceBook)
      unknown.meta.title = 'Unpriced session'
      applyEvent(unknown, {
        type: 'assistant/message', seq: 0, time: sampleTime,
        data: { turn: 1, step: 1, message: { source: { provider: 'anthropic', model: 'claude-opus-pro' } }, usage: { inputTokens: 1000, outputTokens: 500 } },
      })
      map.set('session-unpriced', unknown)
    }
    const snap = buildSnapshot(map, { now: at, range: 'all', pricing: pricingMeta })
    if (override) snap.pricing = { ...snap.pricing, ...override }
    return { snap, sampleTime }
  }

  async function pricingApp(snap) {
    const fetchState = makeFetch()
    fetchState.setHandler(async () => ({
      ok: true, status: 200,
      async json() { return JSON.parse(JSON.stringify(snap)) },
    }))
    const app = await makeApp({ fetchState })
    const view = await renderSlot(app, 'main')
    const trailing = await renderSlot(app, 'sidebar.panellist.trailing', { wide: true, active: false })
    await flush()
    return { app, root: view.container, trailing: trailing.container }
  }

  // Known + unknown model in one range: cost includes only the priced model and is marked ≥.
  {
    const { snap, sampleTime } = scenarioSnap()
    const knownCost = costNanoFor('deepseek-v4.1-flash', { input: 1_000_000, read: 200_000, write: 0, output: 500_000 }, sampleTime, priceBook)
    eq('mixed scenario priced cost counts only known model', snap.stats.costNano, knownCost)
    eq('mixed scenario unpriced request count', snap.stats.unpricedRequests, 1)
    eq('mixed scenario unpriced tokens', snap.stats.unpricedTokens, 1500)
    check('mixed scenario unknown model has zero cost', snap.sessions.find((s) => s.id === 'session-unpriced').costNano === 0)
    const { app, root, trailing } = await pricingApp(snap)
    const warnings = Array.from(root.querySelectorAll('.luc-banner')).map(textOf).join('\n')
    check('dashboard warns about unpriced calls and tokens', warnings.includes('有 1 次调用（1.5K tok）未匹配到可用牌价') && warnings.includes('费用仅合计已定价部分'), warnings)
    eq('hero cost is marked as a partial total', root.querySelector('.luc-hero-value').textContent, '≥ ' + yuan(knownCost))
    const badge = trailing.querySelector('[data-luc-sidebar-cost]')
    eq('sidebar cost badge marks partial pricing', badge.textContent, '全部 · ≥ ' + yuan(knownCost))
    check('sidebar title explains partial unpriced calls', badge.title.includes('其中 1 次调用未匹配到可用牌价，费用仅合计已定价部分') && badge.title.includes('按公开牌价与模型目录价估算，不是实际账单'), badge.title)
    const modelRows = Array.from(root.querySelectorAll('.luc-rank-card')[0].querySelectorAll('.luc-rank-row'))
    const knownModelRow = modelRows.find((row) => textOf(row).includes('deepseek-v4.1-flash'))
    const unknownModelRow = modelRows.find((row) => textOf(row).includes('claude-opus-pro'))
    check('known model row carries its matched official pricing id', knownModelRow && knownModelRow.querySelector('.luc-family-chip').textContent === 'deepseek-flash')
    check('unknown model row is labeled unpriced and shows — cost', unknownModelRow && unknownModelRow.querySelector('.luc-family-chip').textContent === '未定价' && unknownModelRow.querySelector('.luc-rank-cost').textContent === '—', unknownModelRow ? textOf(unknownModelRow) : 'missing')
    const tableRows = Array.from(root.querySelectorAll('.luc-table-row'))
    const unknownRow = tableRows.find((row) => textOf(row).includes('Unpriced session'))
    const pricedRow = tableRows.find((row) => textOf(row).includes('Priced session'))
    eq('unpriced session cost cell shows —', unknownRow.querySelector('.luc-cost-cell').textContent, '—')
    eq('priced session cost cell shows known cost', pricedRow.querySelector('.luc-cost-cell').textContent, yuan(knownCost))
    await click(app, unknownRow.querySelector('.luc-session-toggle'))
    const detail = root.querySelector('.luc-detail-row')
    check('expanded unpriced session explains excluded cost', textOf(detail).includes('其中 1 次调用未匹配到可用牌价，费用未计入'))
    eq('unpriced session detail total shows —', detail.querySelector('.luc-detail-total .luc-detail-cost').textContent, '—')
    await click(app, root.querySelector('.luc-display-trigger'))
    eq('settings preview mirrors the partial-priced badge', root.querySelector('[data-luc-display-preview]').textContent, badge.textContent)
    await click(app, root.querySelector('.luc-method-summary'))
    const methodText = textOf(root.querySelector('.luc-method'))
    check('methodology price table only lists official models', !methodText.includes('claude-opus-pro') && methodText.includes('deepseek-flash') && methodText.includes('DeepSeek-V4.1-Flash-1214'))
    eq('no missing keys with unpriced pricing UI', app.missing.size, 0)
    eq('no errors with unpriced pricing UI', consoleErrors.length, 0)
    await cleanupApp(app)
  }

  // All calls unpriced: cost is unavailable rather than ¥0.00.
  {
    const { snap } = scenarioSnap({ includeKnown: false, includeUnknown: true })
    eq('all-unpriced snapshot cost is zero', snap.stats.costNano, 0)
    eq('all-unpriced snapshot request count', snap.stats.unpricedRequests, 1)
    const { app, root, trailing } = await pricingApp(snap)
    eq('all-unpriced hero shows —', root.querySelector('.luc-hero-value').textContent, '—')
    const warnings = Array.from(root.querySelectorAll('.luc-banner')).map(textOf).join('\n')
    check('all-unpriced dashboard warning shown', warnings.includes('未匹配到可用牌价') && warnings.includes('费用仅合计已定价部分'), warnings)
    const badge = trailing.querySelector('[data-luc-sidebar-cost]')
    eq('all-unpriced sidebar badge shows —', badge.textContent, '全部 · —')
    check('all-unpriced sidebar title explains unavailable cost', badge.title.includes('所选范围的调用均未匹配到可用牌价，费用暂不可用'), badge.title)
    await click(app, root.querySelector('.luc-display-trigger'))
    eq('all-unpriced preview matches —', root.querySelector('[data-luc-display-preview]').textContent, '全部 · —')
    eq('no missing keys with all-unpriced UI', app.missing.size, 0)
    eq('no errors with all-unpriced UI', consoleErrors.length, 0)
    await cleanupApp(app)
  }

  // Expired pricing after a failed refresh is warned in the dashboard, badge, and methodology.
  {
    const { snap } = scenarioSnap({ includeKnown: true, includeUnknown: false })
    const fetchedAt = Date.now() - 7 * 60 * 60 * 1000
    const stale = { status: 'stale', fetchedAt, expiresAt: fetchedAt + PRICE_TTL_MS, refreshError: true }
    snap.pricing = { ...snap.pricing, ...stale }
    const { app, root, trailing } = await pricingApp(snap)
    const warnings = Array.from(root.querySelectorAll('.luc-banner')).map(textOf).join('\n')
    check('stale pricing warning shown on dashboard', warnings.includes('官方牌价刷新失败') && warnings.includes('已过期'), warnings)
    const badge = trailing.querySelector('[data-luc-sidebar-cost]')
    eq('stale pricing still shows the cached official cost', badge.textContent, '全部 · ' + yuan(snap.stats.costNano))
    check('sidebar title explains stale pricing', badge.title.includes('官方牌价缓存已过期且刷新失败，费用按上次抓取的牌价估算'), badge.title)
    await click(app, root.querySelector('.luc-display-trigger'))
    eq('stale pricing preview mirrors the badge', root.querySelector('[data-luc-display-preview]').textContent, badge.textContent)
    check('stale pricing preview keeps range label', root.querySelector('.luc-display-trigger').getAttribute('aria-label').includes('全部'))
    await click(app, root.querySelector('.luc-method-summary'))
    check('methodology notes stale pricing cache', textOf(root.querySelector('.luc-method')).includes('牌价缓存已过期且刷新失败'))
    eq('no missing keys with stale pricing UI', app.missing.size, 0)
    eq('no errors with stale pricing UI', consoleErrors.length, 0)
    await cleanupApp(app)
  }

  // A failed manual refresh while the cache is still valid keeps fresh cost and reports the refresh error.
  {
    const { snap } = scenarioSnap({ includeKnown: true, includeUnknown: false, override: { status: 'fresh', refreshError: true } })
    const { app, root, trailing } = await pricingApp(snap)
    const warnings = Array.from(root.querySelectorAll('.luc-banner')).map(textOf).join('\n')
    check('fresh-cache refresh error is surfaced', warnings.includes('官方牌价刷新失败') && warnings.includes('继续使用'), warnings)
    check('badge title reports cached rates after refresh error', trailing.querySelector('[data-luc-sidebar-cost]').title.includes('官方牌价刷新失败，费用按当前缓存牌价估算'))
    check('fresh-cache refresh error is not labeled expired', !warnings.includes('已过期'))
    await click(app, root.querySelector('.luc-method-summary'))
    check('methodology reports failed refresh while cache valid', textOf(root.querySelector('.luc-method')).includes('上次牌价刷新失败，继续使用'))
    eq('no missing keys with refresh-error UI', app.missing.size, 0)
    await cleanupApp(app)
  }

  // Non-DeepSeek models priced from the models.dev catalog (with tier pricing and USD→CNY conversion).
  {
    const at = Date.now()
    const sampleTime = at - 1000
    const session = createLedger({ id: 'session-catalog-price', cwd: 'C:\\work\\catalog', origin: 'user' }, priceBook)
    session.meta.title = 'Catalog priced session'
    applyEvent(session, {
      type: 'assistant/message', seq: 0, time: sampleTime,
      data: {
        turn: 1, step: 1,
        message: { source: { provider: 'opencode-go', model: 'gpt-6-luna' } },
        usage: { inputTokens: 3, outputTokens: 9, cacheWriteTokens: 71053 },
      },
    })
    const snap = buildSnapshot(new Map([['session-catalog-price', session]]), { now: at, range: 'all', pricing: pricingMeta })
    const expected = Math.round((3 * 0.1 + 71053 * 0.125 + 9 * 0.5) * 7.2 * 1000)
    eq('catalog scenario has no unpriced calls', snap.stats.unpricedRequests, 0)
    eq('catalog scenario cost matches USD list prices converted at 7.2', snap.stats.costNano, expected)
    eq('catalog scenario model pricingVersion', snap.models[0].pricingVersion, 'GPT-6 Luna')
    const { app, root, trailing } = await pricingApp(snap)
    eq('catalog scenario hero shows full estimated cost', root.querySelector('.luc-hero-value').textContent, yuan(expected))
    check('catalog scenario shows no unpriced warning', !root.querySelector('.luc-banner'))
    eq('catalog scenario sidebar badge shows full cost without ≥', trailing.querySelector('[data-luc-sidebar-cost]').textContent, '全部 · ' + yuan(expected))
    const row = Array.from(root.querySelectorAll('.luc-rank-card')[0].querySelectorAll('.luc-rank-row')).find((el) => textOf(el).includes('gpt-6-luna'))
    check('catalog scenario model chip shows its catalog pricing id', row && row.querySelector('.luc-family-chip').textContent === 'gpt-6-luna' && row.querySelector('.luc-family-chip').title === 'GPT-6 Luna', row ? textOf(row) : 'missing')
    await click(app, root.querySelector('.luc-method-summary'))
    const methodText = textOf(root.querySelector('.luc-method'))
    const catalogBlock = root.querySelector('.luc-method-catalog')
    check('methodology explains models.dev tier pricing and exchange rate', methodText.includes('models.dev 公共目录') && methodText.includes('1 USD = 7.2 CNY') && methodText.includes('阶梯') && methodText.includes('DSH_USAGE_USD_CNY'), methodText.slice(0, 300))
    check('methodology renders catalog metadata block', Boolean(catalogBlock) && catalogBlock.getAttribute('data-luc-catalog') === 'fresh' && textOf(catalogBlock).includes('其他模型目录（models.dev）') && textOf(catalogBlock).includes('56 个已定价模型') && textOf(catalogBlock).includes('models.dev/api.json'), catalogBlock ? textOf(catalogBlock) : 'missing')
    check('methodology footer names both fetched sources', methodText.includes('DeepSeek 官方牌价与 models.dev 模型目录') && textOf(root.querySelector('.luc-price-table')).includes('deepseek-flash'))
    eq('no missing keys with catalog pricing UI', app.missing.size, 0)
    eq('no errors with catalog pricing UI', consoleErrors.length, 0)
    await cleanupApp(app)
  }

  // Live USD/CNY exchange-rate metadata is shown in the methodology card with source and timestamps.
  {
    const { snap } = scenarioSnap({ includeKnown: true, includeUnknown: false })
    snap.pricing = {
      ...snap.pricing,
      fx: {
        ...snap.pricing.fx, status: 'fresh', rate: 6.711443, source: 'open.er-api.com',
        observedAt: Date.now() - 3_600_000, fetchedAt: Date.now() - 60_000,
        expiresAt: Date.now() + 6 * 60 * 60 * 1000 - 60_000,
      },
      catalog: { ...snap.pricing.catalog, usdCnyRate: 6.711443 },
    }
    const { app, root } = await pricingApp(snap)
    await click(app, root.querySelector('.luc-method-summary'))
    const fxBlock = root.querySelector('.luc-method-fx')
    const fxText = textOf(fxBlock)
    const methodText = textOf(root.querySelector('.luc-method'))
    check('methodology shows live FX rate, source, and observation/fetch/expiry times', Boolean(fxBlock) && fxBlock.getAttribute('data-luc-fx') === 'fresh' && fxText.includes('实时汇率：1 USD = 6.711443 CNY') && fxText.includes('open.er-api.com') && fxText.includes('数据时间') && fxText.includes('缓存至'), fxText)
    check('catalog summary and cost methodology reflect live FX conversion', textOf(root.querySelector('.luc-method-catalog')).includes('1 USD = 6.711443 CNY') && methodText.includes('实时 USD→CNY 汇率') && methodText.includes('DSH_USAGE_USD_CNY'), methodText.slice(0, 260))
    eq('no missing keys with live FX metadata', app.missing.size, 0)
    await cleanupApp(app)
  }

  // FX stale, refresh-error, fallback and explicit override states have explanatory copy.
  {
    const { snap } = scenarioSnap({ includeKnown: true, includeUnknown: false })
    snap.pricing = { ...snap.pricing, fx: { ...snap.pricing.fx, status: 'stale', rate: 6.703, source: 'frankfurter.dev (ECB)' } }
    const { app, root } = await pricingApp(snap)
    await click(app, root.querySelector('.luc-method-summary'))
    const fxBlock = root.querySelector('.luc-method-fx')
    check('methodology shows stale FX fallback source and retry cadence', fxBlock.getAttribute('data-luc-fx') === 'stale' && textOf(fxBlock).includes('汇率缓存已过期且刷新失败') && textOf(fxBlock).includes('1 USD = 6.703 CNY') && textOf(fxBlock).includes('frankfurter.dev (ECB)') && textOf(fxBlock).includes('2 分钟'), textOf(fxBlock))
    eq('no missing keys with stale FX metadata', app.missing.size, 0)
    await cleanupApp(app)
  }
  {
    const { snap } = scenarioSnap({ includeKnown: true, includeUnknown: false })
    snap.pricing = { ...snap.pricing, fx: { ...snap.pricing.fx, status: 'fallback', rate: 7.2, source: null, refreshError: true } }
    const { app, root } = await pricingApp(snap)
    await click(app, root.querySelector('.luc-method-summary'))
    const fxBlock = root.querySelector('.luc-method-fx')
    check('methodology explains FX fallback to 7.2', fxBlock.getAttribute('data-luc-fx') === 'fallback' && textOf(fxBlock).includes('尚未取得实时汇率') && textOf(fxBlock).includes('1 USD = 7.2 CNY') && textOf(fxBlock).includes('自动重算'), textOf(fxBlock))
    eq('no missing keys with fallback FX metadata', app.missing.size, 0)
    await cleanupApp(app)
  }
  {
    const { snap } = scenarioSnap({ includeKnown: true, includeUnknown: false })
    snap.pricing = { ...snap.pricing, fx: { ...snap.pricing.fx, status: 'override', rate: 7.35, source: 'env', observedAt: null, fetchedAt: null, expiresAt: null, ttlMs: null } }
    const { app, root } = await pricingApp(snap)
    await click(app, root.querySelector('.luc-method-summary'))
    const fxBlock = root.querySelector('.luc-method-fx')
    check('methodology explains explicit env FX override', fxBlock.getAttribute('data-luc-fx') === 'override' && textOf(fxBlock).includes('手动固定汇率') && textOf(fxBlock).includes('1 USD = 7.35 CNY') && textOf(fxBlock).includes('DSH_USAGE_USD_CNY'), textOf(fxBlock))
    eq('no missing keys with override FX metadata', app.missing.size, 0)
    await cleanupApp(app)
  }

  // Official DeepSeek rates unavailable does not hide catalog-priced non-DeepSeek cost.
  {
    const at = Date.now()
    const session = createLedger({ id: 'session-catalog-only', cwd: 'C:\\work\\catalog', origin: 'user' }, priceBook)
    applyEvent(session, {
      type: 'assistant/message', seq: 0, time: at - 1000,
      data: {
        turn: 1, step: 1,
        message: { source: { provider: 'opencode-go', model: 'hy4-flash' } },
        usage: { inputTokens: 94911, outputTokens: 70 },
      },
    })
    const snap = buildSnapshot(new Map([['session-catalog-only', session]]), { now: at, range: 'all', pricing: pricingMeta })
    snap.pricing = { ...snap.pricing, status: 'unavailable', fetchedAt: null, expiresAt: null, models: [], checkedAt: null }
    const expected = Math.round((94911 * 0.07 + 70 * 0.281) * 7.2 * 1000)
    eq('catalog-only cost independent of official book', snap.stats.costNano, expected)
    const { app, root, trailing } = await pricingApp(snap)
    eq('official unavailable still shows catalog-priced hero cost', root.querySelector('.luc-hero-value').textContent, yuan(expected))
    check('official unavailable warning remains visible', textOf(root.querySelector('.luc-banner')).includes('DeepSeek 官方牌价暂不可用'))
    eq('official unavailable still shows catalog-priced sidebar badge', trailing.querySelector('[data-luc-sidebar-cost]').textContent, '全部 · ' + yuan(expected))
    await click(app, root.querySelector('.luc-method-summary'))
    check('methodology keeps catalog metadata when official rates unavailable',
      Boolean(root.querySelector('.luc-method-catalog')) && root.querySelector('.luc-method-catalog').getAttribute('data-luc-catalog') === 'fresh' && textOf(root.querySelector('.luc-method')).includes('当前没有可用的 DeepSeek 官方牌价'),
      (root.querySelector('.luc-method-catalog') ? root.querySelector('.luc-method-catalog').getAttribute('data-luc-catalog') : 'no catalog') + ' | ' + textOf(root.querySelector('.luc-method')).slice(0, 600))
    eq('no missing keys with official unavailable + catalog', app.missing.size, 0)
    await cleanupApp(app)
  }
}

// 6b. synthetic drilldown regressions
{
  const mixed = JSON.parse(JSON.stringify(snaps.all))
  const firstDay = mixed.days[0]
  const secondDay = mixed.days[1]
  firstDay.costNano = 1e12 // ¥1000
  firstDay.tokens = 100
  secondDay.costNano = 1
  secondDay.tokens = 1e9
  mixed.stats.costNano = mixed.days.reduce((sum, day) => sum + day.costNano, 0)
  mixed.stats.tokens.totalTokens = mixed.days.reduce((sum, day) => sum + day.tokens, 0)

  const multi = mixed.sessions[0]
  const secondaryKey = 'fake-provider::deepseek-v4-pro'
  const primary = {
    key: multi.modelKey, provider: multi.provider, model: multi.model,
    pricingModel: multi.pricingModel || 'deepseek-flash', pricingVersion: multi.pricingVersion || 'DeepSeek-V4.1-Flash-1214',
    costNano: multi.costNano, totalTokens: multi.tokens.totalTokens,
  }
  const secondary = {
    key: secondaryKey, provider: 'fake-provider', model: 'deepseek-v4-pro', pricingModel: 'deepseek-v4-pro', pricingVersion: 'DeepSeek-V4-Pro-0813',
    costNano: 1, totalTokens: 10,
  }
  multi.models = [primary, secondary]
  multi.modelKeys = [primary.key, secondaryKey]
  multi.mixedModels = true
  mixed.models.push({
    ...secondary, sessions: 1, requests: 1,
    tokens: { uncachedInputTokens: 1, cacheReadTokens: 0, cacheWriteTokens: 0, outputTokens: 9, reasoningTokens: 0, totalTokens: 10 },
  })

  const fetchState = makeFetch()
  fetchState.fetchImpl.handler = async () => {
    const payload = JSON.parse(JSON.stringify(mixed))
    payload.generatedAt = Date.now()
    return { ok: true, status: 200, async json() { return payload } }
  }
  const app = await makeApp({ fetchState })
  const view = await renderSlot(app, 'main')
  const root = view.container
  await flush()

  check('cost mode readout starts from the cost peak day', textOf(root.querySelector('.luc-chart-readout')).includes(firstDay.date) && textOf(root.querySelector('.luc-chart-readout')).startsWith('峰值'), textOf(root.querySelector('.luc-chart-readout')))
  await click(app, btnText(root.querySelector('.luc-trend-card'), '.luc-seg-btn', 'Token'))
  const switchedReadout = textOf(root.querySelector('.luc-chart-readout'))
  const switchedFooter = textOf(root.querySelector('.luc-chart-footer'))
  check('token mode switches the peak readout to the token peak day, not the cost peak day', switchedReadout.startsWith('峰值') && switchedReadout.includes(secondDay.date) && !switchedReadout.includes(firstDay.date), switchedReadout)
  check('token mode footer uses token average and token peak and never currency', switchedFooter.includes(`自然日日均 ${compact(mixed.stats.tokens.totalTokens / mixed.days.length)} tok`) && switchedFooter.includes(`单日最高 ${secondDay.date} · ${compact(secondDay.tokens)} tok`) && !switchedFooter.includes('¥'), switchedFooter)

  const proButton = Array.from(root.querySelectorAll('.luc-rank-card')[0].querySelectorAll('.luc-rank-row')).find((el) => el.textContent.includes('deepseek-v4-pro'))
  check('secondary model row rendered', Boolean(proButton))
  await click(app, proButton)
  eq('model filter uses contributed modelKeys instead of only the primary model', root.querySelectorAll('.luc-table-row').length, 1)
  eq('mixed-model session remains visible under its secondary model', root.querySelector('.luc-table-row .luc-session-title-text').textContent, multi.title)
  check('mixed-model row says how many models contributed', textOf(root.querySelector('.luc-table-row')).includes('共 2 个模型') || Array.from(root.querySelectorAll('.luc-table-row')).some((row) => textOf(row).includes('共 2 个模型')))
  await click(app, proButton)
  await typeInput(app, root.querySelector('.luc-search-input'), 'fake-provider')
  eq('search matches a mixed-model session by its secondary model name', root.querySelectorAll('.luc-table-row').length, 1)
  eq('search hit is the mixed-model session', root.querySelector('.luc-table-row .luc-session-title-text').textContent, multi.title)
  eq('no missing keys in synthetic regression pass', app.missing.size, 0)
  eq('no errors in synthetic regression pass', consoleErrors.length, 0)
  await cleanupApp(app)
}

// 7. English locale renders without missing keys
{
  const app = await makeApp({ locale: 'en' })
  const view = await renderSlot(app, 'main')
  const trailing = await renderSlot(app, 'sidebar.panellist.trailing', { wide: true, active: false })
  await flush()
  const text = textOf(view.container)
  check('English dashboard title', view.container.querySelector('.luc-title').textContent === 'Usage & cost')
  check('English KPI copy', text.includes('Estimated total cost') && text.includes('Total tokens') && text.includes('Cache hit rate') && text.includes('Sessions & calls'))
  check('English chart/composition copy', text.includes('Spend trend') && text.includes('Where it goes') && text.includes('Session ledger'))
  eq('English sidebar badge shows range + cost', trailing.container.querySelector('[data-luc-sidebar-cost]').textContent, 'All · ' + yuan(all.stats.costNano))
  check('English display settings trigger', view.container.querySelector('.luc-display-trigger').textContent.includes('Customize badge') && view.container.querySelector('.luc-display-trigger').textContent.includes('All · Cost'))
  await click(app, view.container.querySelector('.luc-display-trigger'))
  const settingsText = textOf(view.container.querySelector('.luc-display-popover'))
  check('English customization panel copy', settingsText.includes('Sidebar badge') && settingsText.includes('Metric') && settingsText.includes('Period') && settingsText.includes('Custom') && settingsText.includes('Badge preview') && settingsText.includes('Changes only the sidebar badge'))
  check('English Today option available in both dashboard and badge settings', Boolean(btnText(view.container.querySelector('.luc-toolbar'), '.luc-seg-btn', 'Today')) && Boolean(btnText(view.container.querySelector('.luc-display-popover'), '.luc-seg-btn', 'Today')))
  check('English Last 24 hours option available in both dashboard and badge settings', Boolean(btnText(view.container.querySelector('.luc-toolbar'), '.luc-seg-btn', 'Last 24 hours')) && Boolean(btnText(view.container.querySelector('.luc-display-popover'), '.luc-seg-btn', 'Last 24 hours')))
  await click(app, btnText(view.container.querySelector('.luc-toolbar'), '.luc-seg-btn', 'Today'))
  await flush(60)
  if (snaps.today.stats.requests > 0) {
    const englishHourlyFooter = textOf(view.container.querySelector('.luc-chart-footer'))
    check('English adaptive grain trend copy', englishHourlyFooter.includes('Bucket average') && englishHourlyFooter.includes('Peak bucket') && view.container.querySelector('.luc-chart-plot').getAttribute('aria-label').includes('Cost bar chart in Beijing time, 30 min buckets'), englishHourlyFooter + ' || ' + view.container.querySelector('.luc-chart-plot').getAttribute('aria-label'))
    eq('English Today chart renders adaptive half-hour bars', view.container.querySelectorAll('.luc-trend-card .luc-bar-col').length, 48)
    check('English chart type options available', Boolean(btnText(view.container.querySelector('.luc-trend-card'), '.luc-seg-btn', 'Bars')) && Boolean(btnText(view.container.querySelector('.luc-trend-card'), '.luc-seg-btn', 'Line')))
  }
  check('English remembered range button is selected', btnText(view.container.querySelector('.luc-toolbar'), '.luc-seg-btn', 'Today').getAttribute('aria-pressed') === 'true')
  await click(app, btnText(view.container.querySelector('.luc-display-popover'), '.luc-seg-btn', 'Tokens'))
  eq('English token badge shows range + tokens', trailing.container.querySelector('[data-luc-sidebar-cost]').textContent, 'All · ' + compact(all.stats.tokens.totalTokens) + ' tok')
  check('English token trigger summary', view.container.querySelector('.luc-display-trigger').textContent.includes('All · Tokens'))
  await click(app, btnText(view.container.querySelector('.luc-display-popover'), '.luc-seg-btn', 'Custom'))
  check('English custom date fields', textOf(view.container.querySelector('.luc-display-popover')).includes('Start date') && textOf(view.container.querySelector('.luc-display-popover')).includes('End date'))
  eq('no missing English keys', app.missing.size, 0)
  eq('no errors in English render', consoleErrors.length, 0)
  await cleanupApp(app)
}

// 8. adaptive trend granularity and line-chart toggle
{
  installResizeObserver()
  const app = await makeApp()
  const view = await renderSlot(app, 'main')
  const root = view.container
  await flush(60)
  const trend = () => root.querySelector('.luc-trend-card')
  const barCols = () => Array.from(root.querySelectorAll('.luc-trend-card .luc-bar-col'))
  const grain = () => trend().getAttribute('data-grain')
  const toolbarButton = (label) => btnText(root.querySelector('.luc-toolbar'), '.luc-seg-btn', label)

  check('bar and line chart toggles are rendered', Boolean(btnText(trend(), '.luc-seg-btn', '柱状')) && Boolean(btnText(trend(), '.luc-seg-btn', '折线')))
  eq('all-time range keeps daily grain at fallback width', grain(), '1440')
  eq('all-time range renders one bar per day at fallback width', barCols().length, all.days.length)

  if (snaps.today.stats.requests > 0) {
    await click(app, toolbarButton('今天'))
    await flush(60)
    eq('Today starts at 30-minute grain on fallback 960 content width', grain(), '30')
    eq('Today fallback renders 48 bars', barCols().length, 48)
    await resizeChart(1100)
    eq('wider chart refines Today to 15-minute grain', grain(), '15')
    eq('Today at 1100 content width renders 96 bars', barCols().length, 96)
    check('Today 15-minute subtitle updates', textOf(trend().querySelector('.luc-card-sub')).includes('每 15 分钟汇总'), textOf(trend().querySelector('.luc-card-sub')))
    check('Today 15-minute footer updates to 96 buckets', textOf(trend().querySelector('.luc-chart-footer')).includes('96 个时段') && textOf(trend().querySelector('.luc-chart-footer')).includes('峰值时段'), textOf(trend().querySelector('.luc-chart-footer')))
    check('Today 15-minute aria names grain and count', trend().querySelector('.luc-chart-plot').getAttribute('aria-label').includes('15 分钟') && trend().querySelector('.luc-chart-plot').getAttribute('aria-label').includes('96 个时段'))
    await resizeChart(480)
    eq('narrow chart coarsens Today to 1-hour grain', grain(), '60')
    eq('Today at 480 content width renders 24 bars', barCols().length, 24)
  }

  await resizeChart(480)
  await click(app, toolbarButton('近 7 天'))
  await flush(60)
  eq('narrow 7-day chart uses 4-hour grain', grain(), '240')
  eq('narrow 7-day chart renders 42 bars', barCols().length, 42)
  check('7-day narrow subtitle names 4-hour grain', textOf(trend().querySelector('.luc-card-sub')).includes('每 4 小时汇总'))
  await resizeChart(960)
  eq('standard-width 7-day chart refines to 2-hour grain', grain(), '120')
  eq('standard-width 7-day chart renders 84 bars', barCols().length, 84)
  await resizeChart(1800)
  eq('wide 7-day chart refines to hourly grain', grain(), '60')
  eq('wide 7-day chart renders 168 bars', barCols().length, 168)
  const hourlyLabels = textOf(trend())
  check('wide 7-day hourly chart labels include date + clock', /\d{2}-\d{2} \d{2}:\d{2}/.test(hourlyLabels), hourlyLabels.slice(0, 160))
  check('wide 7-day hourly readout is a peak bucket with hour range', textOf(trend().querySelector('.luc-chart-readout')).startsWith('峰值') && /\d{2}:\d{2}–\d{2}:\d{2}/.test(textOf(trend().querySelector('.luc-chart-readout'))), textOf(trend().querySelector('.luc-chart-readout')))

  // Line chart toggle on the 168-point hourly view.
  const lineButton = btnText(trend(), '.luc-seg-btn', '折线')
  await click(app, lineButton)
  eq('line toggle becomes pressed', lineButton.getAttribute('aria-pressed'), 'true')
  eq('chart type attribute switches to line', trend().getAttribute('data-chart-type'), 'line')
  eq('line chart renders one SVG over 168 hourly buckets', trend().querySelectorAll('.luc-line-svg').length, 1)
  const lineStroke = trend().querySelector('.luc-line-stroke')
  const linePathData = lineStroke.getAttribute('d')
  eq('line stroke is an SVG path', lineStroke.tagName.toLowerCase(), 'path')
  check('smoothed line has one cubic segment per bucket interval', linePathData.startsWith('M ') && linePathData.split(' C ').length - 1 === 167, linePathData.slice(0, 120))
  const lineArea = trend().querySelector('.luc-line-area')
  eq('line area is an SVG path', lineArea.tagName.toLowerCase(), 'path')
  check('line area follows the smoothed curve and closes to the baseline', lineArea.getAttribute('d').startsWith(linePathData) && lineArea.getAttribute('d').endsWith(' Z'))
  const lineNumbers = linePathData.match(/-?\d+(?:\.\d+)?/g).map(Number)
  const lineYs = [lineNumbers[1]]
  const lineXs = [lineNumbers[0]]
  for (let offset = 2; offset < lineNumbers.length; offset += 6) {
    lineXs.push(lineNumbers[offset], lineNumbers[offset + 2], lineNumbers[offset + 4])
    lineYs.push(lineNumbers[offset + 1], lineNumbers[offset + 3], lineNumbers[offset + 5])
  }
  check('smoothed curve control points stay inside the plot bounds', lineYs.every((value) => value >= 0 && value <= 100) && lineXs.every((value) => value >= 0 && value <= 1000))
  check('smoothed curve x coordinates advance monotonically', lineXs.every((value, index) => index === 0 || value >= lineXs[index - 1]))
  check('smoothed curve path has finite numbers', !/NaN|Infinity/.test(linePathData))
  eq('line chart renders one point marker per bucket', trend().querySelectorAll('.luc-line-dot').length, 168)
  eq('line chart replaces bar rectangles', trend().querySelectorAll('.luc-bar').length, 0)
  eq('line chart keeps bucket interaction targets', barCols().length, 168)
  check('line chart aria names line kind and grain', trend().querySelector('.luc-chart-plot').getAttribute('aria-label').includes('费用 折线图') && trend().querySelector('.luc-chart-plot').getAttribute('aria-label').includes('1 小时') && trend().querySelector('.luc-chart-plot').getAttribute('aria-label').includes('168 个时段'), trend().querySelector('.luc-chart-plot').getAttribute('aria-label'))
  const lineOther = barCols().find((bar) => !bar.classList.contains('luc-bar-col-active'))
  const lineOtherRange = (lineOther.getAttribute('aria-label').match(/\d{2}:\d{2}–\d{2}:\d{2}/) || [''])[0]
  await hover(app, lineOther)
  check('hovering an hourly hit target updates line readout', !textOf(trend().querySelector('.luc-chart-readout')).startsWith('峰值') && textOf(trend().querySelector('.luc-chart-readout')).includes(lineOtherRange), textOf(trend().querySelector('.luc-chart-readout')))
  eq('active line marker follows the hovered bucket', trend().querySelectorAll('.luc-line-dot-active').length, 1)
  await hover(app, lineOther, 'mouseout')
  await click(app, lineOther)
  check('clicking a bucket pins it in line mode', lineOther.getAttribute('aria-pressed') === 'true' && textOf(trend().querySelector('.luc-chart-readout')).startsWith('已固定'))
  await click(app, lineOther)
  await click(app, btnText(trend(), '.luc-seg-btn', 'Token'))
  eq('token line chart uses token stroke styling', trend().querySelectorAll('.luc-line-stroke.luc-line-token').length, 1)
  eq('token line chart uses token area styling', trend().querySelectorAll('.luc-line-area.luc-line-area-token').length, 1)
  eq('token line chart uses token point styling', trend().querySelectorAll('.luc-line-dot-token').length, 168)
  check('token line chart aria names Token and line kind', trend().querySelector('.luc-chart-plot').getAttribute('aria-label').includes('Token 折线图') && trend().querySelector('.luc-chart-plot').getAttribute('aria-label').includes('168 个时段'), trend().querySelector('.luc-chart-plot').getAttribute('aria-label'))
  await click(app, btnText(trend(), '.luc-seg-btn', '费用'))
  await resizeChart(960)
  eq('line chart respects reduced width and coarsens to 2-hour grain', grain(), '120')
  eq('line chart keeps one point per bucket after resize', trend().querySelectorAll('.luc-line-dot').length, 84)
  const resizedLineData = trend().querySelector('.luc-line-stroke').getAttribute('d')
  check('smoothed line segment count follows resized grain', resizedLineData.split(' C ').length - 1 === 83, resizedLineData.slice(0, 120))

  await resizeChart(1800)
  await click(app, toolbarButton('近 30 天'))
  await flush(60)
  eq('wide 30-day chart uses 6-hour grain', grain(), '360')
  eq('wide 30-day chart renders 120 buckets', barCols().length, 120)
  eq('chart type remains line across range and loading remount', trend().getAttribute('data-chart-type'), 'line')
  eq('line chart on 30-day range has 120 points', trend().querySelectorAll('.luc-line-dot').length, 120)
  await resizeChart(960)
  eq('standard-width 30-day chart coarsens to 8-hour grain', grain(), '480')
  eq('standard-width 30-day chart renders 90 buckets', barCols().length, 90)
  eq('resized 30-day line chart has 90 points', trend().querySelectorAll('.luc-line-dot').length, 90)
  await click(app, btnText(trend(), '.luc-seg-btn', '柱状'))
  eq('switching back to bar restores bar chart', trend().getAttribute('data-chart-type'), 'bar')
  eq('switching back removes line SVG', trend().querySelectorAll('.luc-line-svg').length, 0)
  eq('switching back renders one bar per 30-day bucket', trend().querySelectorAll('.luc-bar').length, 90)
  check('bar chart toggle is pressed again', btnText(trend(), '.luc-seg-btn', '柱状').getAttribute('aria-pressed') === 'true')
  check('bar chart aria names bar kind again', trend().querySelector('.luc-chart-plot').getAttribute('aria-label').includes('费用 柱状图'))
  eq('no missing keys during adaptive chart tests', app.missing.size, 0)
  eq('no React errors during adaptive chart tests', consoleErrors.length, 0)
  await cleanupApp(app)
  uninstallResizeObserver()
}

// 9. background polling stays quiet and badge uses its own compact channel
{
  const fetchState = makeFetch()
  const app = await makeApp({ fetchState })
  const view = await renderSlot(app, 'main')
  const root = view.container
  const trailing = await renderSlot(app, 'sidebar.panellist.trailing', { wide: true, active: false })
  await flush(60)
  check('background poll test has compact sidebar request', fetchState.calls.some((call) => call.url === '/dsh-local-usage/snapshot?range=all&view=badge'))
  check('sidebar compact snapshot renders full badge value', trailing.container.querySelector('[data-luc-sidebar-cost]').textContent === '全部 · ' + yuan(all.stats.costNano))
  const timer = intervals.find((entry) => !entry.cleared && entry.ms === 15000)
  check('background poll timer is active', Boolean(timer))
  let release = null
  const gate = new Promise((resolve) => { release = resolve })
  fetchState.setHandler(async (url) => {
    if (!url.includes('view=badge') && url.endsWith('range=all')) await gate
    return null
  })
  const before = fetchState.calls.length
  await act(async () => {
    timer.fn()
    await delay(25)
  })
  check('background poll issued pending requests', fetchState.calls.length > before)
  check('background poll keeps dashboard controls idle while in flight', root.querySelector('.luc-refresh').disabled === false && !textOf(root.querySelector('.luc-synced')).includes('正在同步'), textOf(root.querySelector('.luc-synced')))
  release()
  await flush(60)
  check('background poll completes without stale or error banner', !root.querySelector('.luc-banner') && root.querySelector('.luc-refresh').disabled === false)
  eq('no console errors after background polling', consoleErrors.length, 0)
  await cleanupApp(app)
}

console.log(`client checks: ${checks - failures}/${checks} passed`)
if (failures > 0) { console.log('FAILURES', failures); process.exit(1) }
console.log('CLIENT TESTS PASSED')
