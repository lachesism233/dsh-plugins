import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { JSDOM } from 'jsdom'

const require = createRequire(import.meta.url)
const dom = new JSDOM('<!doctype html><html><body></body></html>', {
  url: 'http://127.0.0.1:51590/',
  pretendToBeVisual: true,
  runScripts: 'outside-only',
})
globalThis.window = dom.window
globalThis.document = dom.window.document
globalThis.HTMLElement = dom.window.HTMLElement
globalThis.Node = dom.window.Node
globalThis.MutationObserver = dom.window.MutationObserver
globalThis.getComputedStyle = dom.window.getComputedStyle
globalThis.IS_REACT_ACT_ENVIRONMENT = true
try { Object.defineProperty(dom.window.document, 'visibilityState', { value: 'visible', configurable: true }) } catch {}
if (typeof dom.window.AbortController === 'undefined') dom.window.AbortController = globalThis.AbortController
if (typeof dom.window.URLSearchParams === 'undefined') dom.window.URLSearchParams = globalThis.URLSearchParams

const React = require('react')
const { createRoot } = require('react-dom/client')
const { act } = React
const delay = (ms = 30) => new Promise((resolve) => setTimeout(resolve, ms))

const here = path.dirname(fileURLToPath(import.meta.url))
const clientCode = fs.readFileSync(path.join(here, '..', 'client.js'), 'utf8')

let activeFetch = null
dom.window.fetch = async (url, init) => {
  if (!activeFetch) throw new Error('no fetch stub')
  return activeFetch(String(url), init)
}
globalThis.fetch = dom.window.fetch

let spec
dom.window.__ModuleLoader__ = { load(value) { spec = value } }
dom.window.eval(clientCode)

const API = '/dsh-hindsight-workbench'
const WORKSPACE = 'C:/Users/example/work/repo'

function abortError() {
  const error = new Error('aborted')
  error.name = 'AbortError'
  return error
}

function waitAbort(ms, signal) {
  return new Promise((resolve, reject) => {
    if (!ms) { resolve(); return }
    if (signal && signal.aborted) { reject(abortError()); return }
    let timer = null
    const onAbort = () => {
      if (timer) clearTimeout(timer)
      reject(abortError())
    }
    if (signal) signal.addEventListener('abort', onAbort, { once: true })
    timer = setTimeout(() => {
      if (signal) signal.removeEventListener('abort', onAbort)
      resolve()
    }, ms)
  })
}

function isoNow(minusMs = 0) {
  return new Date(Date.now() - minusMs).toISOString()
}

function makeMemories() {
  const items = []
  for (let i = 1; i <= 65; i += 1) {
    const type = i % 3 === 0 ? 'world' : i % 3 === 1 ? 'observation' : 'experience'
    let text = '第 ' + i + ' 条普通记忆'
    if (i === 1) text = '插件配置指南：先阅读 README，再运行检查。'
    if (i === 2) text = '插件加载失败时查看 Host 日志。'
    const item = {
      id: 'm' + i, type, text, context: i === 1 ? 'chat session' : '',
      mentionedAt: isoNow(i * 60000), date: isoNow(i * 60000),
      occurredStart: i === 1 ? isoNow(2 * 3600000) : null, occurredEnd: null,
      documentId: i === 1 ? 'doc-1' : null, tags: i === 1 ? ['source:chat'] : [],
      proofCount: i === 1 ? 2 : 1, entities: i === 1 ? ['DSH', 'Hindsight'] : [],
      sourceMemoryIds: i === 1 ? ['src-old', 'src-older'] : [], scores: null,
    }
    items.push(item)
  }
  return items
}

const MEMORY_ITEMS = makeMemories()

function makeDocuments() {
  const docs = []
  for (let i = 1; i <= 27; i += 1) {
    const context = i === 1 ? '会话记录 A' : i === 2 ? '用户租房合同要点' : i === 27 ? '' : '普通文档 ' + i
    docs.push({
      id: 'doc-' + i, context, tags: i === 2 ? ['contract'] : [],
      createdAt: isoNow(i * 3600000), updatedAt: isoNow(i * 3600000),
      textLength: i === 2 ? 483 : 4274 + i, factCount: i === 2 ? 5 : 2,
    })
  }
  return docs
}

const DOC_ITEMS = makeDocuments()

const PAGE_ROOTS = [
  { id: 'kp-1', kind: 'page', name: 'Component map', description: '生成这一页的提示词', tags: [], mentalModelId: 'mm-1', timestamp: isoNow(2 * 3600000), isStale: true, lastRefreshFailedAt: null, childCount: 0, children: [] },
  { id: 'kp-2', kind: 'page', name: '第二页', description: '第二页提示词', tags: [], mentalModelId: 'mm-2', timestamp: isoNow(3 * 3600000), isStale: false, lastRefreshFailedAt: null, childCount: 0, children: [] },
]
const PAGE_ONE = {
  id: 'kp-1', name: 'Component map', type: 'page', description: '生成这一页的提示词', tags: ['knowledge:component'],
  timestamp: isoNow(2 * 3600000),
  body: '---\nid: kp-1\n---\n# Component map\n\n- **API** 模块\n- 读取 [[page:kp-2]]\n- [文档](https://example.com/docs)\n- [坏链接](javascript:alert(1))\n\n```js\nconst x = 1\n```\n\n| 列A | 列B |\n| --- | --- |\n| 1 | 2 |\n\n<img src=x onerror=alert(1)>',
  markdown: '# Component map',
}
const PAGE_TWO = {
  id: 'kp-2', name: '第二页', type: 'page', description: '第二页提示词', tags: [],
  timestamp: isoNow(3 * 3600000),
  body: '## 第二节\n\n这是第二页的正文。\n\n- 条目一\n- 条目二\n- 引用 [[page:missing-page]]',
  markdown: '## 第二节',
}

function makeFetch(options = {}) {
  const calls = []
  const state = {
    failContext: false,
    failOverview: false,
    failPages: false,
    failPage: false,
    failReflect: false,
    delayOverviewMs: 0,
    delayRecallMs: 0,
    delayReflectMs: 0,
    missingToken: false,
    warnings: [],
    emptyPages: false,
    workspaceBankMap: null,
    resolvedBank: 'coding-agent::repo',
  }
  Object.assign(state, options)

  function overviewPayload() {
    const base = {
      health: { status: 'healthy' },
      version: '1.4.1',
      resolvedBankId: state.resolvedBank,
      resolvedDisabled: false,
      resolvedDisabledReason: null,
      generatedAt: Date.now(),
    }
    return {
      ...base,
      banks: [
        {
          bankId: 'coding-agent::repo', name: 'coding-agent::repo', factCount: 261, lastDocumentAt: isoNow(600000), lastWriteAt: isoNow(300000),
          pagesCount: 1,
          stats: {
            bankId: 'coding-agent::repo', totalNodes: 261, totalLinks: 4200, totalDocuments: 4, totalObservations: 181,
            nodesByFactType: { world: 10, experience: 70, observation: 181 },
            linksByLinkType: { temporal: 100, entity: 3000, semantic: 1000, caused_by: 100 },
            pendingOperations: 1, failedOperations: 2, pendingConsolidation: 0, failedConsolidation: 0,
            lastMemoryWriteAt: isoNow(300000), lastConsolidatedAt: isoNow(300000),
          },
        },
        {
          bankId: 'hermes', name: 'hermes', factCount: 717, lastDocumentAt: isoNow(100000), lastWriteAt: isoNow(60000),
          pagesCount: 3,
          stats: {
            bankId: 'hermes', totalNodes: 717, totalLinks: 12377, totalDocuments: 7, totalObservations: 473,
            nodesByFactType: { world: 70, experience: 174, observation: 473 },
            linksByLinkType: { temporal: 3932, entity: 7396, semantic: 1002, caused_by: 47 },
            pendingOperations: 2, failedOperations: 3, pendingConsolidation: 0, failedConsolidation: 0,
            lastMemoryWriteAt: isoNow(60000), lastConsolidatedAt: isoNow(60000),
          },
        },
      ],
      totals: { banks: 2, nodes: 978, links: 16577, documents: 11, pages: 4 },
    }
  }

  async function fetchImpl(url, init = {}) {
    const u = new URL(url, 'http://127.0.0.1:51590/')
    const query = {}
    for (const [key, value] of u.searchParams) query[key] = value
    const method = init.method || 'GET'
    const body = init.body ? JSON.parse(init.body) : undefined
    calls.push({ path: u.pathname, query, method, body, signal: init.signal })
    const ok = (payload) => ({ ok: true, status: 200, async json() { return { ok: true, ...payload } } })
    const fail = (status, code) => ({ ok: false, status, async json() { return { ok: false, error: { code, message: code } } } })

    if (u.pathname === API + '/context') {
      if (state.failContext) return fail(502, 'network')
      const ws = query.workspace || ''
      let bankId = state.resolvedBank
      if (state.workspaceBankMap && Object.prototype.hasOwnProperty.call(state.workspaceBankMap, ws)) bankId = state.workspaceBankMap[ws]
      return ok({
        context: {
          configPath: 'C:/Users/example/.hindsight/coding-agent.json',
          configExists: true,
          workspace: ws || null,
          serverMode: 'self-hosted',
          apiUrl: 'https://hindsight.example',
          tokenConfigured: !state.missingToken,
          bankId: state.missingToken ? null : bankId,
          bankSource: state.missingToken ? 'none' : 'template',
          disabled: Boolean(state.missingToken),
          disabledReason: state.missingToken ? 'missing-token' : null,
          warnings: state.warnings,
        },
      })
    }
    if (u.pathname === API + '/overview') {
      if (state.delayOverviewMs) await waitAbort(state.delayOverviewMs, init.signal)
      if (state.failOverview) return fail(504, 'timeout')
      return ok(overviewPayload())
    }
    if (u.pathname === API + '/timeseries') {
      return ok({
        bank: query.bank, period: query.period || '7d',
        buckets: [
          { time: new Date(Date.now() - 2 * 86400000).toISOString(), world: 2, experience: 4, observation: 6 },
          { time: new Date(Date.now() - 86400000).toISOString(), world: 1, experience: 3, observation: 10 },
          { time: new Date().toISOString(), world: 0, experience: 0, observation: 5 },
        ],
      })
    }
    if (u.pathname === API + '/memories') {
      const q = (query.q || '').trim()
      let all = MEMORY_ITEMS
      if (q) all = all.filter((item) => item.text.includes(q))
      const offset = Number(query.offset || 0)
      const limit = Number(query.limit || 60)
      return ok({ bank: query.bank, total: all.length, limit, offset, items: all.slice(offset, offset + limit) })
    }
    if (u.pathname === API + '/memories/recall') {
      await waitAbort(state.delayRecallMs, init.signal)
      return ok({
        bank: body.bank, query: body.query,
        results: [
          { id: 'recall-1', type: 'observation', text: '被回忆起的插件配置', scores: { final: 0.91 }, mentionedAt: isoNow(60000), proofCount: 2, entities: ['DSH'], sourceMemoryIds: [] },
          { id: 'recall-2', type: 'world', text: '第二条回忆', scores: { final: 0.42 }, mentionedAt: isoNow(120000) },
        ],
      })
    }
    if (u.pathname === API + '/memories/reflect') {
      await waitAbort(state.delayReflectMs, init.signal)
      if (state.failReflect) return fail(504, 'timeout')
      return ok({
        bank: body.bank, query: body.query,
        answer: {
          text: '## 结论\n\n- **重点**：先读 `README`\n- 参考 [文档](https://example.com/docs)\n- [坏链接](javascript:alert(1))',
          abstained: false,
          basedOn: {
            world: [{ id: 'w1', type: 'world', text: '一条世界知识' }],
            experience: [],
            observation: [{ id: 'o1', type: 'observation', text: '一条观察' }, { id: 'o2', type: 'observation', text: '第二条观察' }],
          },
        },
      })
    }
    if (u.pathname === API + '/pages/tree') {
      if (state.failPages) return fail(504, 'timeout')
      return ok({ bank: query.bank, roots: state.emptyPages ? [] : PAGE_ROOTS })
    }
    if (u.pathname === API + '/pages/page') {
      if (state.failPage) return fail(502, 'network')
      if (query.id === 'kp-2') return ok({ bank: query.bank, page: PAGE_TWO })
      return ok({ bank: query.bank, page: PAGE_ONE })
    }
    if (u.pathname === API + '/documents') {
      const q = (query.q || '').trim()
      let all = DOC_ITEMS
      if (q) all = all.filter((doc) => (doc.context || '').includes(q) || doc.id.includes(q))
      const offset = Number(query.offset || 0)
      const limit = Number(query.limit || 25)
      return ok({ bank: query.bank, total: all.length, limit, offset, items: all.slice(offset, offset + limit) })
    }
    throw new Error('unexpected fetch ' + u.pathname)
  }

  return { fetchImpl, calls, state }
}

async function makeApp(options = {}) {
  const fetchState = options.fetchState || makeFetch(options)
  activeFetch = fetchState.fetchImpl
  try { dom.window.localStorage.clear() } catch {}
  let locale = options.locale || 'zh'
  let dicts = null
  const missing = new Set()
  const cleanups = []
  const regs = []
  const ctx = {
    effect(fn) { const disposer = fn(); if (typeof disposer === 'function') cleanups.push(disposer); return disposer },
    locale: {
      register(ns, dictionaries) { dicts = dictionaries; return () => { dicts = null } },
      bind() {
        return (key, params) => {
          let value = dicts ? dicts[locale]?.[key] : undefined
          if (value === undefined) value = dicts ? dicts.en?.[key] : undefined
          if (value === undefined) { missing.add(key); value = key }
          if (params) {
            for (const [name, replacement] of Object.entries(params)) value = value.split('{' + name + '}').join(String(replacement))
          }
          return value
        }
      },
    },
    slots: {
      inject(slot, callback) { const reg = callback(); regs.push({ slot, ...reg }); return () => {} },
      register(registerOptions, component) { return { options: registerOptions, component } },
    },
  }
  const plugin = spec.factory((name) => { if (name === 'react') return React; throw new Error('unexpected require ' + name) })
  plugin.apply(ctx)
  return { ctx, regs, cleanups, missing, fetchState, dicts, setLocale(value) { locale = value } }
}

const DEFAULT_WORKSPACES = [{ workspaceId: 'w1', path: WORKSPACE, title: 'repo' }]

async function flush(ms = 35) {
  await act(async () => { await delay(ms) })
}

async function renderMain(app, options = {}) {
  const reg = app.regs.find((entry) => entry.slot === 'main')
  assert.ok(reg, 'main slot registered')
  const container = dom.window.document.createElement('div')
  dom.window.document.body.appendChild(container)
  const root = createRoot(container)
  const workspaces = options.workspaces || DEFAULT_WORKSPACES
  const sessionsById = options.sessionsById || {}
  const props = {
    t: app.ctx.locale.bind('hindsightWorkbench'),
    useWorkspaces: (selector) => selector({
      items: workspaces, state: 'idle', phase: 'ready', error: null, archivedSessionIds: [], pinnedSessionIds: [],
    }),
    useSessions: (selector) => selector({ byId: sessionsById }),
  }
  await act(async () => { root.render(React.createElement(reg.component, props)) })
  await flush(25)
  await flush(35)
  await flush(35)
  return {
    container,
    root,
    workspaces,
    unmount: async () => {
      await act(async () => { root.unmount() })
      container.remove()
    },
  }
}

async function click(element) {
  assert.ok(element, 'click target exists')
  await act(async () => {
    element.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true, cancelable: true, view: dom.window }))
    await delay(25)
  })
}

async function clickAndFlush(element, ms = 40) {
  await click(element)
  await flush(ms)
}

async function typeInput(element, value) {
  assert.ok(element, 'input exists')
  const proto = element.tagName === 'TEXTAREA' ? dom.window.HTMLTextAreaElement.prototype : dom.window.HTMLInputElement.prototype
  const setter = Object.getOwnPropertyDescriptor(proto, 'value').set
  await act(async () => {
    setter.call(element, value)
    element.dispatchEvent(new dom.window.Event('input', { bubbles: true }))
    await delay(20)
  })
}

async function submitForm(form) {
  assert.ok(form, 'form exists')
  await act(async () => {
    form.dispatchEvent(new dom.window.Event('submit', { bubbles: true, cancelable: true }))
    await delay(25)
  })
}

function buttonByText(root, selector, text) {
  return Array.from(root.querySelectorAll(selector)).find((el) => String(el.textContent).includes(text))
}

function view(container) {
  return container.querySelector('.hd-viewinner') || container
}

async function goto(container, id) {
  const button = container.querySelector('[data-nav="' + id + '"]')
  assert.ok(button, 'nav ' + id)
  await clickAndFlush(button, 35)
  await flush(35)
  if (id === 'pages') await flush(40)
}

function callsFor(state, path) {
  return state.calls.filter((call) => call.path === API + path)
}

test('module metadata, slots, dictionaries and DSH theme usage are complete', async () => {
  const app = await makeApp()
  assert.equal(spec.id, '@local/dsh-hindsight-workbench')
  assert.deepEqual(app.regs.map((entry) => entry.slot).sort(), ['main', 'sidebar.panellist'])
  const sidebar = app.regs.find((entry) => entry.slot === 'sidebar.panellist')
  assert.equal(sidebar.options.id, 'hindsight-workbench')
  assert.equal(sidebar.options.label(), 'Hindsight 记忆')
  assert.ok(app.dicts.zh)
  assert.ok(app.dicts.en)
  const keys = new Set()
  for (const match of clientCode.matchAll(/\bt\('([^']+)'\)/g)) keys.add(match[1])
  for (const key of [
    'nav.overview', 'nav.memories', 'nav.pages', 'nav.docs', 'nav.ask',
    'banner.disabled.disabled', 'banner.disabled.opt-in-only', 'banner.disabled.not-git-repo', 'banner.disabled.missing-token',
    'fact.world', 'fact.experience', 'fact.observation', 'link.temporal', 'link.entity', 'link.semantic', 'link.caused_by',
    'error.config-missing', 'error.missing-token', 'error.config-invalid', 'error.timeout', 'error.network',
    'error.auth', 'error.not-found', 'error.upstream-error', 'error.invalid-response', 'error.bad-request',
  ]) keys.add(key)
  for (const key of keys) {
    assert.equal(typeof app.dicts.zh[key], 'string', 'zh key ' + key)
    assert.equal(typeof app.dicts.en[key], 'string', 'en key ' + key)
  }
  assert.equal(clientCode.includes('data-theme'), false)
  assert.equal(clientCode.includes('切到墨色主题'), false)
  assert.ok(clientCode.includes('--dsw-alias-bg-base'))
  assert.ok(clientCode.includes('--dsw-alias-brand-primary'))
  assert.ok(clientCode.includes('--dsw-alias-border-l1'))
})

test('overview renders hero, composition, 7-day chart, recent memories and switches banks', async () => {
  const app = await makeApp()
  const rendered = await renderMain(app)
  try {
    const { container } = rendered
    const state = app.fetchState
    assert.equal(container.querySelector('.hd-brand-name').textContent, 'Hindsight')
    assert.equal(container.querySelector('.hd-viewinner h1').textContent, '概览')
    assert.equal(container.querySelector('#hd-bank-select').value, 'coding-agent::repo')
    const heroStats = Array.from(container.querySelectorAll('.hd-hero-stats .hd-hstat')).map((node) => node.textContent)
    assert.equal(heroStats.length, 4)
    assert.ok(heroStats[0].includes('261') && heroStats[0].includes('记忆节点'))
    assert.ok(heroStats[1].includes('4,200') && heroStats[1].includes('关联'))
    assert.ok(heroStats[2].includes('4') && heroStats[2].includes('文档'))
    assert.ok(heroStats[3].includes('1') && heroStats[3].includes('Pages'))
    const flags = Array.from(container.querySelectorAll('.hd-hero-flags .hd-chip')).map((node) => node.textContent)
    assert.deepEqual(flags, ['待处理操作 1', '失败操作 2'])
    assert.equal(container.querySelectorAll('.hd-distbar').length, 2)
    assert.equal(container.querySelectorAll('.hd-drow').length, 7)
    assert.equal(container.querySelectorAll('.hd-c-col').length, 3)
    assert.equal(container.querySelectorAll('.hd-bankrow').length, 2)
    assert.equal(container.querySelectorAll('.hd-mem').length, 6)
    assert.ok(container.querySelector('.hd-sectionhead h2').textContent.includes('构成与活跃'))
    assert.ok(container.textContent.includes('7 天共 31 条'))
    assert.ok(container.textContent.includes('更新于'))
    assert.ok(container.textContent.includes('服务健康'))
    assert.ok(container.textContent.includes('版本 v1.4.1'))
    assert.ok(container.querySelector('.hd-livebtn'))
    assert.equal(container.querySelectorAll('.hd-actions .hd-iconbtn').length, 1)
    assert.equal(container.querySelector('[aria-label="切到墨色主题"]'), null)
    const mem = container.querySelector('.hd-mem')
    assert.ok(mem.querySelector('.hd-mtext').textContent.includes('插件配置指南'))
    assert.ok(mem.querySelector('.hd-mmeta').textContent.includes('观察'))
    assert.ok(mem.querySelector('.hd-ft.hd-observation'))
    assert.ok(container.querySelector('.hd-ft.hd-experience'))
    assert.ok(container.querySelector('.hd-ft.hd-world'))
    assert.ok(clientCode.includes('.hd-ft.hd-observation'))
    assert.ok(mem.querySelector('.hd-mmeta').textContent.includes('印证 ×2'))
    assert.ok(mem.querySelector('.hd-mdetail').textContent.includes('记忆 ID'))
    assert.ok(mem.querySelector('.hd-mdetail').textContent.includes('m1'))
    assert.ok(mem.querySelector('.hd-mdetail').textContent.includes('chat session'))
    assert.ok(mem.querySelector('.hd-mdetail').textContent.includes('source:chat'))
    assert.ok(mem.querySelector('.hd-mdetail').textContent.includes('src-old'))
    await click(mem.querySelector('summary'))
    assert.equal(mem.open, true)
    assert.deepEqual(state.calls.slice(0, 4).map((call) => call.path), [
      API + '/context', API + '/overview', API + '/timeseries', API + '/memories',
    ])
    assert.deepEqual(state.calls[0].query, { workspace: WORKSPACE })
    assert.equal(state.calls[2].query.bank, 'coding-agent::repo')
    assert.equal(state.calls[2].query.period, '7d')
    assert.equal(state.calls[3].query.limit, '6')
    assert.equal(state.calls[3].query.offset, '0')

    const rows = container.querySelectorAll('.hd-bankrow')
    await clickAndFlush(rows[1], 45)
    assert.equal(container.querySelector('#hd-bank-select').value, 'hermes')
    assert.ok(container.querySelector('.hd-hero-stats').textContent.includes('717'))
    assert.ok(container.querySelector('.hd-hero-stats').textContent.includes('12,377'))
    assert.equal(dom.window.localStorage.getItem('dsh.hindsightWorkbench.bank.v1'), 'hermes')
    const tsCalls = callsFor(state, '/timeseries')
    assert.equal(tsCalls.at(-1).query.bank, 'hermes')
    const recentCalls = callsFor(state, '/memories')
    assert.equal(recentCalls.at(-1).query.bank, 'hermes')
    assert.equal(container.querySelectorAll('.hd-mem').length, 6)
    assert.equal(app.missing.size, 0, 'no missing translation keys: ' + Array.from(app.missing).join(','))
  } finally {
    await rendered.unmount()
  }
})

test('live polling refreshes overview every 5 seconds and can be paused', async () => {
  const app = await makeApp()
  const intervals = []
  const origSetInterval = dom.window.setInterval
  const origClearInterval = dom.window.clearInterval
  dom.window.setInterval = (fn, ms) => {
    const record = { fn, ms, cleared: false }
    intervals.push(record)
    return record
  }
  dom.window.clearInterval = (handle) => { if (handle && typeof handle === 'object') handle.cleared = true }
  const rendered = await renderMain(app)
  try {
    const state = app.fetchState
    const liveInterval = intervals.find((entry) => entry.ms === 5000)
    assert.ok(liveInterval, '5s live interval registered')
    assert.equal(callsFor(state, '/overview').length, 1)
    await act(async () => {
      await liveInterval.fn()
      await delay(40)
    })
    await flush(40)
    assert.equal(callsFor(state, '/overview').length, 2)
    assert.ok(callsFor(state, '/overview')[1].query.workspace === WORKSPACE)
    const liveBtn = rendered.container.querySelector('.hd-livebtn')
    assert.equal(liveBtn.getAttribute('aria-pressed'), 'true')
    await clickAndFlush(liveBtn, 15)
    assert.equal(rendered.container.querySelector('.hd-livebtn').getAttribute('aria-pressed'), 'false')
    assert.ok(rendered.container.querySelector('.hd-livebtn').textContent.includes('已暂停'))
    assert.equal(liveInterval.cleared, true)
    assert.equal(dom.window.localStorage.getItem('dsh.hindsightWorkbench.live.v1'), '0')
  } finally {
    dom.window.setInterval = origSetInterval
    dom.window.clearInterval = origClearInterval
    await rendered.unmount()
  }
})

test('manual refresh reloads context, overview, timeseries and recent memories', async () => {
  const app = await makeApp()
  const rendered = await renderMain(app)
  try {
    const state = app.fetchState
    const flags = state.state
    flags.delayOverviewMs = 80
    const refreshBtn = rendered.container.querySelector('.hd-actions .hd-iconbtn')
    assert.ok(refreshBtn)
    await click(refreshBtn)
    assert.equal(refreshBtn.getAttribute('aria-busy'), 'true')
    assert.equal(refreshBtn.disabled, true)
    await flush(140)
    assert.equal(refreshBtn.getAttribute('aria-busy'), null)
    assert.equal(refreshBtn.disabled, false)
    assert.equal(callsFor(state, '/context').length, 2)
    assert.equal(callsFor(state, '/overview').length, 2)
    assert.equal(callsFor(state, '/timeseries').length, 2)
    assert.equal(callsFor(state, '/memories').length, 2)
  } finally {
    await rendered.unmount()
  }
})

test('memories view paginates, expands details, debounces search and handles empty matches', async () => {
  const app = await makeApp()
  const rendered = await renderMain(app)
  try {
    const { container } = rendered
    const state = app.fetchState
    await goto(container, 'memories')
    assert.equal(view(container).querySelector('h1').textContent, '记忆')
    assert.equal(container.querySelectorAll('.hd-mem').length, 60)
    assert.ok(container.querySelector('.hd-resultline').textContent.includes('共 65 条'))
    assert.equal(container.querySelector('.hd-segbtn[aria-pressed="true"]').textContent, '浏览')
    const listCalls = callsFor(state, '/memories').filter((call) => call.query.limit === '60')
    assert.deepEqual(listCalls[0].query, { bank: 'coding-agent::repo', workspace: WORKSPACE, limit: '60', offset: '0' })
    const more = buttonByText(container, '.hd-more .hd-btn', '加载更多')
    await clickAndFlush(more, 45)
    assert.equal(callsFor(state, '/memories').filter((call) => call.query.limit === '60').length, 2)
    assert.equal(callsFor(state, '/memories').filter((call) => call.query.limit === '60')[1].query.offset, '60')
    assert.equal(container.querySelectorAll('.hd-mem').length, 65)
    assert.equal(buttonByText(container, '.hd-more .hd-btn', '加载更多'), undefined)

    const input = container.querySelector('.hd-searchbox input')
    await typeInput(input, '插件')
    await flush(520)
    await flush(40)
    const searched = callsFor(state, '/memories').filter((call) => call.query.limit === '60').at(-1)
    assert.equal(searched.query.q, '插件')
    assert.equal(searched.query.offset, '0')
    assert.equal(container.querySelectorAll('.hd-mem').length, 2)
    assert.ok(container.querySelector('.hd-resultline').textContent.includes('搜索 “插件” · 2 条'))

    await typeInput(input, 'zzz')
    await flush(520)
    await flush(35)
    assert.equal(container.querySelectorAll('.hd-mem').length, 0)
    assert.ok(container.querySelector('.hd-empty').textContent.includes('没找到 “zzz”'))
    assert.ok(container.querySelector('.hd-resultline').textContent.includes('没有匹配的记忆'))
    assert.equal(callsFor(state, '/memories/recall').length, 0)
    assert.equal(app.missing.size, 0, 'no missing translation keys: ' + Array.from(app.missing).join(','))
  } finally {
    await rendered.unmount()
  }
})

test('semantic recall only runs on submit, shows a waiting state and renders scores', async () => {
  const app = await makeApp()
  const rendered = await renderMain(app)
  try {
    const { container } = rendered
    const state = app.fetchState
    const flags = state.state
    await goto(container, 'memories')
    const recallMode = buttonByText(container, '.hd-segbtn', '语义回忆')
    await clickAndFlush(recallMode, 20)
    assert.equal(buttonByText(container, '.hd-segbtn', '语义回忆').getAttribute('aria-pressed'), 'true')
    assert.equal(callsFor(state, '/memories/recall').length, 0)
    assert.ok(container.querySelector('.hd-empty').textContent.includes('输入一句话，把相关记忆回忆出来'))
    const input = container.querySelector('.hd-searchbox input')
    assert.ok(input.placeholder.includes('用一句话描述'))
    await typeInput(input, '插件配置')
    await flush(480)
    assert.equal(callsFor(state, '/memories/recall').length, 0)
    flags.delayRecallMs = 80
    await submitForm(container.querySelector('.hd-searchbox'))
    assert.ok(container.querySelector('.hd-askwait').textContent.includes('正在按语义回忆…'))
    assert.ok(container.querySelector('.hd-resultline').textContent.includes('语义回忆中'))
    await flush(120)
    assert.equal(callsFor(state, '/memories/recall').length, 1)
    assert.deepEqual(callsFor(state, '/memories/recall')[0].body, {
      bank: 'coding-agent::repo', query: '插件配置', workspace: WORKSPACE, maxTokens: 2000,
    })
    assert.equal(container.querySelectorAll('.hd-mem').length, 2)
    assert.ok(container.querySelector('.hd-mem').textContent.includes('被回忆起的插件配置'))
    assert.ok(container.querySelector('.hd-score').textContent.includes('相关度 0.91'))
    assert.ok(container.querySelector('.hd-resultline').textContent.includes('找到 2 条'))
    assert.equal(buttonByText(container, '.hd-more .hd-btn', '加载更多'), undefined)

    // Refresh in recall mode re-runs the last submitted query, never the unsubmitted draft text.
    await typeInput(input, '未提交的新问题')
    await flush(480)
    assert.equal(callsFor(state, '/memories/recall').length, 1)
    flags.delayRecallMs = 60
    await clickAndFlush(container.querySelector('.hd-actions .hd-iconbtn'), 90)
    await flush(40)
    assert.equal(callsFor(state, '/memories/recall').length, 2)
    assert.equal(callsFor(state, '/memories/recall')[1].body.query, '插件配置')
    assert.equal(container.querySelector('.hd-searchbox input').value, '未提交的新问题')

    // Switching back to browse while a recall is pending aborts the request and clears the waiting state.
    flags.delayRecallMs = 250
    await submitForm(container.querySelector('.hd-searchbox'))
    assert.ok(container.querySelector('.hd-askwait'))
    const thirdRecall = callsFor(state, '/memories/recall')[2]
    assert.equal(thirdRecall.body.query, '未提交的新问题')
    await clickAndFlush(buttonByText(container, '.hd-segbtn', '浏览'), 45)
    assert.equal(thirdRecall.signal.aborted, true)
    assert.equal(container.querySelector('.hd-askwait'), null)
    await flush(300)
    assert.equal(container.querySelector('.hd-segbtn[aria-pressed="true"]').textContent, '浏览')
    assert.equal(container.querySelector('.hd-errbar'), null)
  } finally {
    await rendered.unmount()
  }
})

test('pages view shows stale state, safely renders markdown, follows wikilinks and switches pages', async () => {
  const app = await makeApp()
  const rendered = await renderMain(app)
  try {
    const { container } = rendered
    const state = app.fetchState
    await goto(container, 'pages')
    const links = container.querySelectorAll('.hd-pagelink')
    assert.equal(links.length, 2)
    assert.equal(links[0].getAttribute('aria-current'), 'true')
    assert.ok(links[0].textContent.includes('Component map'))
    assert.ok(links[0].textContent.includes('待刷新'))
    assert.ok(links[1].textContent.includes('第二页'))
    assert.ok(container.querySelector('.hd-pageread h1').textContent.includes('Component map'))
    assert.ok(container.querySelector('.hd-pmeta').textContent.includes('有新记忆 · 待刷新'))
    assert.ok(container.querySelector('.hd-pmeta').textContent.includes('由模型从记忆提炼'))
    assert.ok(container.querySelector('.hd-pagedesc summary').textContent.includes('生成提示词'))
    assert.ok(container.querySelector('.hd-pagedesc').textContent.includes('生成这一页的提示词'))
    const prose = container.querySelector('.hd-prose')
    assert.ok(prose.querySelector('h2').textContent.includes('Component map'))
    assert.ok(prose.querySelector('strong').textContent.includes('API'))
    assert.ok(prose.querySelector('code'))
    assert.ok(prose.querySelector('pre'))
    assert.ok(prose.querySelector('table'))
    assert.ok(prose.querySelector('ul'))
    assert.equal(prose.querySelector('img'), null)
    assert.equal(prose.querySelector('script'), null)
    assert.ok(prose.textContent.includes('<img src=x onerror=alert(1)>'))
    const anchors = Array.from(prose.querySelectorAll('a'))
    assert.equal(anchors.length, 1)
    assert.equal(anchors[0].getAttribute('href'), 'https://example.com/docs')
    assert.equal(anchors[0].getAttribute('target'), '_blank')
    assert.ok(anchors[0].getAttribute('rel').includes('noopener'))
    assert.ok(prose.textContent.includes('[坏链接](javascript:alert(1))'))
    const wikilink = prose.querySelector('.hd-wikilink')
    assert.ok(wikilink)
    assert.ok(wikilink.textContent.includes('kp-2'))
    await clickAndFlush(wikilink, 55)
    assert.equal(callsFor(state, '/pages/page').at(-1).query.id, 'kp-2')
    assert.equal(container.querySelector('.hd-pageread h1').textContent, '第二页')
    assert.ok(container.querySelector('.hd-pmeta').textContent.includes('最新'))
    assert.ok(container.querySelector('.hd-crumb').textContent.includes('Pages · 第二页'))
    assert.equal(container.querySelectorAll('.hd-pagelink')[1].getAttribute('aria-current'), 'true')

    // Leaving and returning to Pages through navigation must not reuse the consumed wikilink target.
    await goto(container, 'overview')
    await goto(container, 'pages')
    assert.equal(container.querySelector('.hd-pageread h1').textContent, 'Component map')
    assert.equal(container.querySelectorAll('.hd-pagelink')[0].getAttribute('aria-current'), 'true')

    // A wikilink whose target is absent from the current tree reports the problem instead of silently opening page one.
    await clickAndFlush(container.querySelectorAll('.hd-pagelink')[1], 55)
    assert.equal(container.querySelector('.hd-pageread h1').textContent, '第二页')
    const missingLink = buttonByText(container.querySelector('.hd-prose'), '.hd-wikilink', 'missing-page')
    assert.ok(missingLink)
    await clickAndFlush(missingLink, 45)
    assert.ok(container.querySelector('.hd-errbar').textContent.includes('未找到 Page “missing-page”'))
    assert.equal(container.querySelector('.hd-pageread h1').textContent, '第二页')
    assert.equal(callsFor(state, '/pages/page').at(-1).query.id, 'kp-2')

    await clickAndFlush(container.querySelectorAll('.hd-pagelink')[0], 55)
    assert.equal(container.querySelector('.hd-pageread h1').textContent, 'Component map')
    assert.equal(callsFor(state, '/pages/page').at(-1).query.id, 'kp-1')
    assert.equal(container.querySelector('.hd-errbar'), null)
  } finally {
    await rendered.unmount()
  }
})

test('pages view handles empty trees and retries failed tree loads', async () => {
  const app = await makeApp()
  const rendered = await renderMain(app)
  try {
    const { container } = rendered
    const state = app.fetchState
    const flags = state.state
    flags.failPages = true
    await goto(container, 'pages')
    assert.equal(container.querySelectorAll('.hd-pagelink').length, 0)
    assert.ok(container.querySelector('.hd-errbar').textContent.includes('Pages 加载失败'))
    flags.failPages = false
    await clickAndFlush(buttonByText(container, '.hd-errbar .hd-btn', '重试'), 55)
    await flush(35)
    assert.equal(container.querySelectorAll('.hd-pagelink').length, 2)
    flags.emptyPages = true
    const refresh = container.querySelector('.hd-actions .hd-iconbtn')
    await clickAndFlush(refresh, 55)
    await flush(35)
    assert.equal(container.querySelectorAll('.hd-pagelink').length, 0)
    assert.ok(container.querySelector('.hd-empty').textContent.includes('这个记忆库还没有 Pages'))
  } finally {
    await rendered.unmount()
  }
})

test('documents view paginates, shows metadata and searches', async () => {
  const app = await makeApp()
  const rendered = await renderMain(app)
  try {
    const { container } = rendered
    const state = app.fetchState
    await goto(container, 'docs')
    assert.equal(view(container).querySelector('h1').textContent, '文档')
    assert.equal(container.querySelectorAll('.hd-docrow').length, 25)
    assert.ok(container.querySelector('.hd-resultline').textContent.includes('27 份'))
    const docsCalls = () => callsFor(state, '/documents')
    assert.deepEqual(docsCalls()[0].query, { bank: 'coding-agent::repo', workspace: WORKSPACE, limit: '25', offset: '0' })
    const row = container.querySelector('.hd-docrow')
    assert.ok(row.querySelector('.hd-docctx').textContent.includes('会话记录 A'))
    assert.ok(row.querySelector('.hd-docmeta').textContent.includes('2 条记忆'))
    assert.ok(row.querySelector('.hd-docmeta').textContent.includes('字符'))
    assert.ok(row.querySelector('.hd-docid').textContent.includes('doc-1'))
    await clickAndFlush(buttonByText(container, '.hd-more .hd-btn', '加载更多'), 45)
    assert.equal(container.querySelectorAll('.hd-docrow').length, 27)
    assert.equal(docsCalls()[1].query.offset, '25')
    assert.ok(Array.from(container.querySelectorAll('.hd-docrow')).some((node) => node.textContent.includes('（无上下文）')))
    assert.equal(buttonByText(container, '.hd-more .hd-btn', '加载更多'), undefined)
    const input = container.querySelector('.hd-searchbox input')
    await typeInput(input, '合同')
    await flush(520)
    await flush(40)
    assert.equal(container.querySelectorAll('.hd-docrow').length, 1)
    assert.ok(container.querySelector('.hd-resultline').textContent.includes('搜索 “合同” · 1 份'))
    assert.ok(container.querySelector('.hd-docctx').textContent.includes('用户租房合同要点'))
    await typeInput(input, 'zzz')
    await flush(520)
    await flush(40)
    assert.equal(container.querySelectorAll('.hd-docrow').length, 0)
    assert.ok(container.querySelector('.hd-empty').textContent.includes('没找到 “zzz”'))
  } finally {
    await rendered.unmount()
  }
})

test('ask view suggests questions, reflects on submit, renders basis and supports cancel/error', async () => {
  const app = await makeApp()
  const rendered = await renderMain(app)
  try {
    const { container } = rendered
    const state = app.fetchState
    const flags = state.state
    await goto(container, 'ask')
    assert.equal(view(container).querySelector('h1').textContent, '提问')
    assert.equal(container.querySelector('.hd-livebtn'), null)
    assert.equal(container.querySelector('.hd-actions .hd-iconbtn'), null)
    assert.equal(callsFor(state, '/memories/reflect').length, 0)
    const suggestions = container.querySelectorAll('.hd-suggbtn')
    assert.equal(suggestions.length, 3)
    await clickAndFlush(suggestions[1], 15)
    const textarea = container.querySelector('#hd-ask-q')
    assert.equal(textarea.value, '有哪些没做完的事？')
    assert.equal(callsFor(state, '/memories/reflect').length, 0)
    await typeInput(textarea, '我的问题')
    flags.delayReflectMs = 70
    await submitForm(container.querySelector('.hd-askform'))
    assert.ok(container.querySelector('.hd-askwait').textContent.includes('正在翻阅记忆…'))
    assert.ok(container.querySelector('.hd-askwait').textContent.includes('0s'))
    assert.ok(container.querySelector('.hd-askwait .hd-btn').textContent.includes('取消'))
    const askSubmit = container.querySelector('.hd-askform button[type="submit"]')
    assert.equal(askSubmit.disabled, true)
    assert.equal(askSubmit.textContent, '提问中…')
    assert.equal(textarea.disabled, true)
    assert.equal(Array.from(container.querySelectorAll('.hd-suggbtn')).every((button) => button.disabled), true)
    await flush(120)
    assert.equal(callsFor(state, '/memories/reflect').length, 1)
    assert.deepEqual(callsFor(state, '/memories/reflect')[0].body, {
      bank: 'coding-agent::repo', query: '我的问题', workspace: WORKSPACE,
    })
    assert.equal(container.querySelector('.hd-askform button[type="submit"]').disabled, false)
    assert.equal(container.querySelector('.hd-askform button[type="submit"]').textContent, '提问')
    assert.equal(textarea.disabled, false)
    assert.equal(Array.from(container.querySelectorAll('.hd-suggbtn')).every((button) => button.disabled), false)
    const answer = container.querySelector('.hd-answer')
    assert.ok(answer)
    assert.ok(answer.querySelector('.hd-ahead').textContent.includes('我的问题'))
    const prose = answer.querySelector('.hd-prose')
    assert.ok(prose.querySelector('h3').textContent.includes('结论'))
    assert.ok(prose.querySelector('strong').textContent.includes('重点'))
    assert.ok(prose.querySelector('code'))
    const anchors = Array.from(prose.querySelectorAll('a'))
    assert.equal(anchors.length, 1)
    assert.equal(anchors[0].getAttribute('href'), 'https://example.com/docs')
    assert.ok(prose.textContent.includes('[坏链接](javascript:alert(1))'))
    assert.ok(answer.querySelector('.hd-basis').textContent.includes('依据'))
    assert.ok(answer.querySelector('.hd-basis').textContent.includes('世界 · 1'))
    assert.ok(answer.querySelector('.hd-basis').textContent.includes('观察 · 2'))
    assert.equal(answer.querySelectorAll('.hd-basisitem').length, 3)
    assert.ok(answer.querySelector('.hd-basis').textContent.includes('一条世界知识'))
    assert.equal(answer.querySelector('.hd-basis').textContent.includes('经历 ·'), false)

    flags.delayReflectMs = 300
    await submitForm(container.querySelector('.hd-askform'))
    assert.ok(container.querySelector('.hd-askwait'))
    await click(container.querySelector('.hd-askwait .hd-btn'))
    await flush(30)
    assert.ok(container.querySelector('.hd-resultline').textContent.includes('已取消这次提问'))
    assert.equal(container.querySelector('.hd-errbar'), null)
    assert.equal(callsFor(state, '/memories/reflect').length, 2)

    flags.delayReflectMs = 0
    flags.failReflect = true
    await submitForm(container.querySelector('.hd-askform'))
    await flush(40)
    assert.ok(container.querySelector('.hd-errbar').textContent.includes('Hindsight 超时了'))
    assert.equal(app.missing.size, 0, 'no missing translation keys: ' + Array.from(app.missing).join(','))
  } finally {
    await rendered.unmount()
  }
})

test('missing token shows a dedicated retry state, skips overview, and recovers on retry; warnings show too', async () => {
  const app = await makeApp()
  app.fetchState.state.missingToken = true
  const rendered = await renderMain(app)
  try {
    const { container } = rendered
    const state = app.fetchState
    const flags = state.state
    assert.equal(callsFor(state, '/overview').length, 0)
    assert.equal(container.querySelector('.hd-banner'), null)
    assert.equal(container.querySelector('#hd-bank-select').disabled, true)
    const empty = container.querySelector('.hd-empty')
    assert.ok(empty.textContent.includes('无法读取 Hindsight 记忆'))
    assert.ok(empty.textContent.includes('尚未配置 Hindsight API Token'))
    assert.ok(empty.querySelector('.hd-btn').textContent.includes('重试'))
    flags.missingToken = false
    flags.warnings = ['配置测试提示']
    await clickAndFlush(empty.querySelector('.hd-btn'), 60)
    await flush(35)
    assert.equal(callsFor(state, '/context').length, 2)
    assert.equal(callsFor(state, '/overview').length, 1)
    assert.ok(container.querySelector('.hd-hero'))
    assert.ok(container.querySelector('.hd-banner').textContent.includes('配置提示：配置测试提示'))
    assert.equal(container.querySelector('#hd-bank-select').disabled, false)
    assert.equal(container.querySelector('#hd-bank-select').value, 'coding-agent::repo')
  } finally {
    await rendered.unmount()
  }
})

test('context failure shows a retryable error and recovers', async () => {
  const app = await makeApp()
  app.fetchState.state.failContext = true
  const rendered = await renderMain(app)
  try {
    const { container } = rendered
    const state = app.fetchState
    const flags = state.state
    assert.equal(callsFor(state, '/overview').length, 0)
    const errbar = container.querySelector('.hd-errbar')
    assert.ok(errbar)
    assert.ok(errbar.textContent.includes('加载失败：无法连接 Hindsight 服务'))
    flags.failContext = false
    await clickAndFlush(buttonByText(errbar, '.hd-btn', '重试'), 60)
    await flush(35)
    assert.ok(container.querySelector('.hd-hero'))
    assert.equal(container.querySelector('.hd-errbar'), null)
    assert.equal(callsFor(state, '/overview').length, 1)
  } finally {
    await rendered.unmount()
  }
})

test('workspace selection resolves its bank, clears manual bank and persists choices', async () => {
  const app = await makeApp({
    workspaceBankMap: { 'C:/work/alpha': 'hermes', 'C:/work/beta': 'coding-agent::repo' },
  })
  const workspaces = [
    { workspaceId: 'w1', path: 'C:/work/alpha', title: 'Alpha' },
    { workspaceId: 'w2', path: 'C:/work/beta', title: 'Beta' },
  ]
  const rendered = await renderMain(app, { workspaces })
  try {
    const { container } = rendered
    const state = app.fetchState
    assert.equal(container.querySelector('.hd-ws-label').textContent, '工作区')
    assert.equal(container.querySelector('#hd-ws-select').value, 'w1')
    assert.equal(container.querySelector('#hd-bank-select').value, 'hermes')
    assert.ok(container.querySelector('.hd-hero-stats').textContent.includes('717'))
    await act(async () => {
      const select = container.querySelector('#hd-bank-select')
      const setter = Object.getOwnPropertyDescriptor(dom.window.HTMLSelectElement.prototype, 'value').set
      setter.call(select, 'coding-agent::repo')
      select.dispatchEvent(new dom.window.Event('change', { bubbles: true }))
      await delay(25)
    })
    await flush(40)
    assert.equal(container.querySelector('#hd-bank-select').value, 'coding-agent::repo')
    assert.equal(dom.window.localStorage.getItem('dsh.hindsightWorkbench.bank.v1'), 'coding-agent::repo')
    assert.ok(container.querySelector('.hd-hero-stats').textContent.includes('261'))
    assert.equal(callsFor(state, '/timeseries').at(-1).query.bank, 'coding-agent::repo')
    await act(async () => {
      const select = container.querySelector('#hd-ws-select')
      const setter = Object.getOwnPropertyDescriptor(dom.window.HTMLSelectElement.prototype, 'value').set
      setter.call(select, 'w2')
      select.dispatchEvent(new dom.window.Event('change', { bubbles: true }))
      await delay(25)
    })
    await flush(50)
    await flush(40)
    assert.equal(container.querySelector('#hd-ws-select').value, 'w2')
    assert.equal(dom.window.localStorage.getItem('dsh.hindsightWorkbench.bank.v1'), null)
    assert.equal(dom.window.localStorage.getItem('dsh.hindsightWorkbench.workspace.v1'), 'w2')
    assert.equal(callsFor(state, '/context').at(-1).query.workspace, 'C:/work/beta')
    assert.equal(callsFor(state, '/overview').at(-1).query.workspace, 'C:/work/beta')
    assert.equal(container.querySelector('#hd-bank-select').value, 'coding-agent::repo')
    assert.ok(container.querySelector('.hd-hero-stats').textContent.includes('261'))
    assert.equal(app.missing.size, 0, 'no missing translation keys: ' + Array.from(app.missing).join(','))
  } finally {
    await rendered.unmount()
  }
})

test('the viewed DSH session workspace is preferred until the user picks a workspace manually', async () => {
  const workspaces = [
    { workspaceId: 'w1', path: 'C:/work/alpha', title: 'Alpha', sessionIds: ['s1'] },
    { workspaceId: 'w2', path: 'C:/work/beta', title: 'Beta', sessionIds: ['s2'] },
  ]
  const sessionsById = {
    s1: { id: 's1', retainedBy: { mainView: 0 } },
    s2: { id: 's2', retainedBy: { mainView: 1 } },
  }
  const app = await makeApp({
    workspaceBankMap: { 'C:/work/alpha': 'hermes', 'C:/work/beta': 'coding-agent::repo' },
  })
  const rendered = await renderMain(app, { workspaces, sessionsById })
  try {
    const { container } = rendered
    const state = app.fetchState
    assert.equal(container.querySelector('#hd-ws-select').value, 'w2')
    assert.equal(container.querySelector('#hd-bank-select').value, 'coding-agent::repo')
    assert.ok(container.querySelector('.hd-hero-stats').textContent.includes('261'))
    assert.equal(callsFor(state, '/context')[0].query.workspace, 'C:/work/beta')
    await act(async () => {
      const select = container.querySelector('#hd-ws-select')
      const setter = Object.getOwnPropertyDescriptor(dom.window.HTMLSelectElement.prototype, 'value').set
      setter.call(select, 'w1')
      select.dispatchEvent(new dom.window.Event('change', { bubbles: true }))
      await delay(25)
    })
    await flush(55)
    await flush(40)
    assert.equal(container.querySelector('#hd-ws-select').value, 'w1')
    assert.equal(container.querySelector('#hd-bank-select').value, 'hermes')
    assert.ok(container.querySelector('.hd-hero-stats').textContent.includes('717'))
    assert.equal(callsFor(state, '/context').at(-1).query.workspace, 'C:/work/alpha')
    assert.equal(dom.window.localStorage.getItem('dsh.hindsightWorkbench.workspace.v1'), 'w1')
  } finally {
    await rendered.unmount()
  }
})
