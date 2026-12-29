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

function makeFetch(options = {}) {
  const calls = []
  const state = { failRecall: false, failReflect: false, failContext: false, failOverviewFor: null, delayRecallMs: 0, delayReflectMs: 0 }
  const context = {
    configPath: 'C:/Users/example/.hindsight/coding-agent.json',
    configExists: true,
    workspace: 'C:/Users/example/work/repo',
    serverMode: 'self-hosted',
    apiUrl: 'https://hindsight.example',
    tokenConfigured: true,
    bankId: 'coding-agent::repo',
    bankSource: 'template',
    disabled: false,
    disabledReason: null,
    warnings: [],
  }
  async function fetchImpl(url, init = {}) {
    const u = new URL(url, 'http://127.0.0.1:51590/')
    calls.push({ path: u.pathname, query: u.searchParams, method: init.method || 'GET', body: init.body ? JSON.parse(init.body) : undefined })
    if (u.pathname === '/dsh-hindsight-workbench/context') {
      if (state.failContext) return { ok: false, status: 502, async json() { return { ok: false, error: { code: 'network', message: 'nope' } } } }
      return { ok: true, status: 200, async json() { return { ok: true, context } } }
    }
    if (u.pathname === '/dsh-hindsight-workbench/banks') {
      return { ok: true, status: 200, async json() { return { ok: true, banks: [
        { bankId: 'coding-agent::repo', name: 'coding-agent::repo', factCount: 261, lastDocumentAt: '2026-12-29T15:53:23Z', lastWriteAt: '2026-12-29T16:09:16Z' },
        { bankId: 'coding-agent::other', name: 'Other bank', factCount: 12 },
      ], resolvedBankId: 'coding-agent::repo', resolvedDisabled: false } } }
    }
    if (u.pathname === '/dsh-hindsight-workbench/overview') {
      if (state.failOverviewFor === u.searchParams.get('bank')) {
        return { ok: false, status: 504, async json() { return { ok: false, error: { code: 'timeout', message: 'timed out' } } } }
      }
      return { ok: true, status: 200, async json() { return { ok: true, bank: u.searchParams.get('bank'), stats: {
        bankId: u.searchParams.get('bank'), totalNodes: 261, totalDocuments: 2, totalObservations: 181,
        nodesByFactType: { observation: 181, experience: 70, world: 10 }, pendingOperations: 1, failedOperations: 0,
        lastMemoryWriteAt: '2026-12-29T16:09:16Z', lastConsolidatedAt: '2026-12-29T16:09:16Z',
        pendingConsolidation: 0, failedConsolidation: 0,
      }, pagesCount: 1, pagesAvailable: true, fetchedAt: 1798550000000 } } }
    }
    if (u.pathname === '/dsh-hindsight-workbench/pages/tree') {
      return { ok: true, status: 200, async json() { return { ok: true, roots: [{
        id: 'kp-1', kind: 'page', name: 'Component map', description: 'Repository component map', tags: ['knowledge:component'], childCount: 1,
        children: [{ id: 'kp-2', kind: 'page', name: 'Child page', description: 'Child description', tags: [], childCount: 0, children: [] }],
      }] } } }
    }
    if (u.pathname === '/dsh-hindsight-workbench/pages/search') {
      const q = u.searchParams.get('q') || ''
      if (q === 'zzz') return { ok: true, status: 200, async json() { return { ok: true, query: q, total: 0, results: [] } } }
      return { ok: true, status: 200, async json() { return { ok: true, query: q, total: 1, results: [{ id: 'kp-1', name: 'Component map', snippet: 'snippet ' + q, scores: { semantic: 0.9 } }] } } }
    }
    if (u.pathname === '/dsh-hindsight-workbench/pages/page') {
      const id = u.searchParams.get('id')
      const page = id === 'kp-2'
        ? { id: 'kp-2', name: 'Child page', type: 'page', description: 'Child description', tags: ['knowledge:child'], timestamp: '2026-12-29T00:00:00Z', markdown: '# Child page\n\nChild body for kp-2.' }
        : { id: 'kp-1', name: 'Component map', type: 'page', description: 'Repository component map', tags: ['knowledge:component'], timestamp: '2026-12-29T00:00:00Z', markdown: '---\nid: kp-1\n---\n# Component map\n\n- **API** module\n- See [[page:kp-2]]\n\n```js\nconst x = 1\n```' }
      return { ok: true, status: 200, async json() { return { ok: true, page } } }
    }
    if (u.pathname === '/dsh-hindsight-workbench/memories/recall') {
      if (state.delayRecallMs) await delay(state.delayRecallMs)
      if (state.failRecall) return { ok: false, status: 504, async json() { return { ok: false, error: { code: 'timeout', message: 'timed out' } } } }
      const body = JSON.parse(init.body || '{}')
      return { ok: true, status: 200, async json() { return { ok: true, bank: body.bank, query: body.query, results: [
        { id: 'm1', type: 'observation', text: 'A recalled fact', tags: ['source:chat'], scores: { semantic: 0.812 }, mentionedAt: '2026-12-29T16:00:00Z' },
      ] } } }
    }
    if (u.pathname === '/dsh-hindsight-workbench/memories/reflect') {
      if (state.delayReflectMs) await delay(state.delayReflectMs)
      if (state.failReflect) return { ok: false, status: 504, async json() { return { ok: false, error: { code: 'timeout', message: 'timed out' } } } }
      return { ok: true, status: 200, async json() { return { ok: true, answer: { text: 'The answer is 42.', abstained: false, basedOn: { memories: [{ id: 'm1' }] } } } } }
    }
    if (u.pathname === '/dsh-hindsight-workbench/documents') {
      return { ok: true, status: 200, async json() { return { ok: true, total: 2, limit: 30, offset: 0, items: [
        { id: 'conversation:abc', tags: ['harness:dsh', 'source:chat'], createdAt: '2026-12-29T15:53:23Z', updatedAt: '2026-12-29T15:53:24Z', factCount: 34 },
      ] } } }
    }
    if (u.pathname === '/dsh-hindsight-workbench/operations') {
      return { ok: true, status: 200, async json() { return { ok: true, total: 1, limit: 20, offset: 0, operations: [
        { id: 'op-1', status: 'completed', type: 'retain', createdAt: '2026-12-29T15:00:00Z', updatedAt: '2026-12-29T15:01:00Z', errorMessage: null },
      ] } } }
    }
    throw new Error('unexpected fetch ' + u.pathname)
  }
  return { fetchImpl, calls, state, context }
}

async function makeApp(options = {}) {
  const fetchState = options.fetchState || makeFetch(options)
  activeFetch = fetchState.fetchImpl
  try { dom.window.localStorage.clear() } catch {}
  let dictionaries = null
  let locale = options.locale || 'zh'
  const missing = new Set()
  const cleanups = []
  const regs = []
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
    slots: {
      inject(slot, callback) { const reg = callback(); regs.push({ slot, ...reg }); return () => {} },
      register(registerOptions, component) { return { options: registerOptions, component } },
    },
  }
  const plugin = spec.factory((name) => { if (name === 'react') return React; throw new Error('unexpected require ' + name) })
  plugin.apply(ctx)
  return { ctx, regs, cleanups, missing, fetchState, setLocale(value) { locale = value } }
}

function workspaceHook(selector) {
  return selector({
    items: [{ workspaceId: 'w1', path: 'C:/Users/example/work/repo', title: 'repo', sessionIds: [], createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z' }],
    state: 'idle', phase: 'ready', error: null, archivedSessionIds: [], pinnedSessionIds: [],
  })
}

async function renderMain(app) {
  const reg = app.regs.find((entry) => entry.slot === 'main')
  assert.ok(reg, 'main slot registered')
  const container = dom.window.document.createElement('div')
  dom.window.document.body.appendChild(container)
  const root = createRoot(container)
  const props = {
    t: app.ctx.locale.bind('hindsightWorkbench'),
    useWorkspaces: workspaceHook,
  }
  await act(async () => {
    root.render(React.createElement(reg.component, props))
    await delay(90)
  })
  return { container, root }
}

async function flush(ms = 50) {
  await act(async () => { await delay(ms) })
}

async function click(element) {
  assert.ok(element, 'click target exists')
  await act(async () => {
    element.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true, cancelable: true, view: dom.window }))
    await delay(60)
  })
}

function buttonByText(root, selector, text) {
  return Array.from(root.querySelectorAll(selector)).find((el) => String(el.textContent).includes(text))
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
    await delay(80)
  })
}

function textOf(element) {
  const clone = element.cloneNode(true)
  for (const style of clone.querySelectorAll('style')) style.remove()
  return clone.textContent.replace(/\s+/g, ' ').trim()
}

async function dispose(rendered) {
  await act(async () => { rendered.root.unmount() })
  rendered.container.remove()
}

test('module metadata, slots, dictionaries and safe styling', async () => {
  assert.equal(spec.id, '@local/dsh-hindsight-workbench')
  assert.equal(typeof spec.factory, 'function')
  assert.ok(!/require\(['"]@deepseek-ai\//.test(clientCode))
  assert.ok(!/dangerouslySetInnerHTML|innerHTML\s*=|document\.body\.append/.test(clientCode))
  const css = clientCode.slice(clientCode.indexOf('const CSS = `'))
  assert.ok(!/#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(/.test(css), 'CSS should not use raw colours')
  assert.ok(css.includes('var(--dsw-alias-bg-base)') && css.includes('var(--dsw-alias-brand-primary)') && css.includes('var(--dsw-alias-label-primary)'))
  const app = await makeApp()
  const main = app.regs.find((entry) => entry.slot === 'main')
  const icon = app.regs.find((entry) => entry.slot === 'sidebar.panellist')
  assert.ok(main && icon)
  assert.equal(main.options.key, 'hindsight-workbench')
  assert.equal(main.options.name, 'main')
  assert.equal(main.options.locale, 'hindsightWorkbench')
  assert.equal(icon.options.id, 'hindsight-workbench')
  assert.equal(icon.options.name, 'sidebar.panellist')
  assert.equal(icon.options.order, 30)
  assert.equal(icon.options.label(), 'Hindsight 记忆')
  app.setLocale('en')
  assert.equal(icon.options.label(), 'Hindsight memory')
  app.setLocale('zh')
  assert.equal(app.missing.size, 0)
  const rendered = await renderMain(app)
  try {
    const headerText = textOf(rendered.container)
    assert.ok(headerText.includes('Hindsight 记忆'))
    assert.ok(app.missing.size === 0)
  } finally {
    await dispose(rendered)
  }
})

test('overview loads context, banks and stats; no missing locale keys', async () => {
  const app = await makeApp()
  const rendered = await renderMain(app)
  try {
    const text = textOf(rendered.container)
    assert.ok(text.includes('261'), text)
    assert.ok(text.includes('观察 181') || text.includes('181'), text)
    assert.ok(text.includes('2 份') || text.includes('文档'), text)
    assert.ok(text.includes('Token 已配置'), text)
    assert.ok(text.includes('跟随工作区 · coding-agent::repo'), text)
    assert.ok(text.includes('mapPathToBank') === false)
    assert.equal(app.missing.size, 0, [...app.missing].join(','))
    assert.equal(rendered.container.querySelectorAll('[data-hw-tab]').length, 5)
    const calls = app.fetchState.calls
    assert.ok(calls.some((call) => call.path.endsWith('/context') && call.query.get('workspace') === 'C:/Users/example/work/repo'))
    assert.ok(calls.some((call) => call.path.endsWith('/banks')))
    assert.ok(calls.some((call) => call.path.endsWith('/overview') && call.query.get('bank') === 'coding-agent::repo'))
    assert.ok(!calls.some((call) => call.path.endsWith('/memories/reflect') || call.path.endsWith('/memories/recall')))
  } finally {
    await dispose(rendered)
  }
})

test('pages tab lists tree, reads markdown safely and follows page references', async () => {
  const app = await makeApp()
  const rendered = await renderMain(app)
  try {
    await click(rendered.container.querySelector('[data-hw-tab="pages"]'))
    await flush(80)
    const reader = rendered.container.querySelector('[data-hw-page-reader]')
    assert.ok(reader, 'reader exists')
    const readerText = textOf(reader)
    assert.ok(readerText.includes('Component map'), readerText)
    assert.ok(readerText.includes('API'), readerText)
    assert.ok(!readerText.includes('id: kp-1'), 'frontmatter should be stripped')
    const pageRef = reader.querySelector('.hw-page-ref')
    assert.ok(pageRef, 'page reference rendered')
    await click(pageRef)
    await flush(80)
    assert.ok(textOf(reader).includes('Child body for kp-2.'), textOf(reader))
    const searchInput = rendered.container.querySelector('input[type="search"]')
    await typeInput(searchInput, 'component')
    await submitForm(searchInput.closest('form'))
    await flush(90)
    assert.ok(app.fetchState.calls.some((call) => call.path.endsWith('/pages/search') && call.query.get('q') === 'component'))
    assert.ok(textOf(rendered.container.querySelector('[data-hw-page-list]')).includes('Component map'))
    assert.ok(textOf(reader).includes('Component map'), 'search selects the first result in the reader')
    assert.ok(!textOf(reader).includes('Child body for kp-2.'), 'old page content is replaced by the search selection')
    const readerRef = rendered.container.querySelector('[data-hw-page-reader]')
    await typeInput(rendered.container.querySelector('input[type="search"]'), 'zzz')
    await submitForm(rendered.container.querySelector('input[type="search"]').closest('form'))
    await flush(90)
    assert.ok(textOf(rendered.container.querySelector('[data-hw-page-list]')).includes('没有匹配的 Pages'))
    assert.ok(textOf(readerRef).includes('选择左侧的 Page 阅读'), 'no results clears the old reader')
    await click(buttonByText(rendered.container, 'button', '清空搜索'))
    await flush(60)
    await flush(90)
    assert.ok(textOf(readerRef).includes('Component map'), 'clearing search restores the first page')
    assert.ok(app.missing.size === 0, [...app.missing].join(','))
  } finally {
    await dispose(rendered)
  }
})

test('memories tab runs an explicit recall, cancels and reports errors', async () => {
  const app = await makeApp()
  const rendered = await renderMain(app)
  try {
    await click(rendered.container.querySelector('[data-hw-tab="memories"]'))
    await flush(40)
    const input = rendered.container.querySelector('[data-hw-memories] input[type="search"]')
    assert.ok(input)
    assert.ok(!app.fetchState.calls.some((call) => call.path.endsWith('/memories/recall')))
    await typeInput(input, '配置')
    await submitForm(input.closest('form'))
    await flush(80)
    const text = textOf(rendered.container)
    assert.ok(text.includes('A recalled fact'), text)
    assert.ok(text.includes('相关度 0.81'), text)
    assert.ok(text.includes('source:chat'), text)
    assert.ok(text.includes('检索词：配置'), text)
    assert.ok(app.fetchState.calls.some((call) => call.path.endsWith('/memories/recall') && call.body?.query === '配置' && call.body?.workspace === 'C:/Users/example/work/repo'))

    // error next time
    app.fetchState.state.failRecall = true
    await typeInput(rendered.container.querySelector('[data-hw-memories] input[type="search"]'), 'again')
    await submitForm(rendered.container.querySelector('[data-hw-memories] form'))
    await flush(80)
    assert.ok(textOf(rendered.container).includes('Hindsight 超时了。'), textOf(rendered.container))
    app.fetchState.state.failRecall = false

    // cancel a slow request
    app.fetchState.state.delayRecallMs = 400
    await typeInput(rendered.container.querySelector('[data-hw-memories] input[type="search"]'), 'slow')
    await act(async () => {
      rendered.container.querySelector('[data-hw-memories] form').dispatchEvent(new dom.window.Event('submit', { bubbles: true, cancelable: true }))
      await delay(40)
    })
    assert.ok(textOf(rendered.container).includes('正在检索记忆'), textOf(rendered.container))
    await click(buttonByText(rendered.container, '[data-hw-memories] button', '取消'))
    await flush(60)
    assert.ok(!textOf(rendered.container).includes('Hindsight 超时了。'))
    assert.ok(textOf(rendered.container).includes('已取消检索'), 'cancel leaves a clear status message')
    app.fetchState.state.delayRecallMs = 0
    assert.equal(app.missing.size, 0, [...app.missing].join(','))
  } finally {
    await dispose(rendered)
  }
})

test('documents and reflect tabs load only on demand', async () => {
  const app = await makeApp()
  const rendered = await renderMain(app)
  try {
    await click(rendered.container.querySelector('[data-hw-tab="documents"]'))
    await flush(90)
    let text = textOf(rendered.container)
    assert.ok(text.includes('conversation:abc'), text)
    assert.ok(text.includes('source:chat'), text)
    assert.ok(text.includes('completed'), text)
    assert.ok(text.includes('retain'), text)

    await click(rendered.container.querySelector('[data-hw-tab="reflect"]'))
    await flush(40)
    assert.ok(!app.fetchState.calls.some((call) => call.path.endsWith('/memories/reflect')))
    const textarea = rendered.container.querySelector('[data-hw-reflect] textarea')
    await typeInput(textarea, 'why?')
    await submitForm(textarea.closest('form'))
    await flush(100)
    text = textOf(rendered.container)
    assert.ok(text.includes('The answer is 42.'), text)
    assert.ok(text.includes('m1'), text)
    assert.ok(text.includes('问题 · why?'), 'the answer displays the question it answers')
    assert.ok(!text.includes('internal'))
    assert.equal(app.missing.size, 0, [...app.missing].join(','))
  } finally {
    await dispose(rendered)
  }
})

test('manual bank switch, localStorage and missing-token state', async () => {
  const app = await makeApp()
  const rendered = await renderMain(app)
  try {
    const select = rendered.container.querySelector('[data-hw-bank-select]')
    assert.ok(select)
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(dom.window.HTMLSelectElement.prototype, 'value').set
      setter.call(select, 'coding-agent::other')
      select.dispatchEvent(new dom.window.Event('change', { bubbles: true }))
      await delay(80)
    })
    assert.ok(app.fetchState.calls.some((call) => call.path.endsWith('/overview') && call.query.get('bank') === 'coding-agent::other'))
    assert.equal(dom.window.localStorage.getItem('dsh.hindsightWorkbench.bank.v1'), 'coding-agent::other')
  } finally {
    await dispose(rendered)
  }

  const fetchState = makeFetch()
  fetchState.context.disabledReason = 'missing-token'
  fetchState.context.disabled = true
  fetchState.context.tokenConfigured = false
  fetchState.context.bankId = null
  fetchState.context.configExists = false
  const app2 = await makeApp({ fetchState })
  const rendered2 = await renderMain(app2)
  try {
    const text = textOf(rendered2.container)
    assert.ok(text.includes('尚未配置 Hindsight API Token'), text)
    assert.ok(text.includes('还没有可浏览的银行'), text)
    assert.ok(!fetchState.calls.some((call) => call.path.endsWith('/overview')))
    assert.ok(!fetchState.calls.some((call) => call.path.endsWith('/banks')))
    // A token can be configured while the panel is open: refresh must re-read the context and recover in place.
    fetchState.context.disabledReason = null
    fetchState.context.disabled = false
    fetchState.context.tokenConfigured = true
    fetchState.context.bankId = 'coding-agent::repo'
    fetchState.context.configExists = true
    await click(buttonByText(rendered2.container, 'button', '刷新'))
    await flush(240)
    const recovered = textOf(rendered2.container)
    assert.ok(recovered.includes('261'), recovered)
    assert.ok(fetchState.calls.some((call) => call.path.endsWith('/banks')))
    assert.ok(fetchState.calls.some((call) => call.path.endsWith('/overview') && call.query.get('bank') === 'coding-agent::repo'))
  } finally {
    await dispose(rendered2)
  }
})

test('switching bank does not keep statistics of the previous bank when the new request fails', async () => {
  const app = await makeApp()
  const rendered = await renderMain(app)
  try {
    assert.ok(textOf(rendered.container).includes('261'))
    app.fetchState.state.failOverviewFor = 'coding-agent::other'
    const select = rendered.container.querySelector('[data-hw-bank-select]')
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(dom.window.HTMLSelectElement.prototype, 'value').set
      setter.call(select, 'coding-agent::other')
      select.dispatchEvent(new dom.window.Event('change', { bubbles: true }))
      await delay(130)
    })
    const text = textOf(rendered.container)
    assert.ok(text.includes('Hindsight 超时了。'), text)
    assert.ok(!text.includes('261'), 'old bank statistics must not remain visible')
  } finally {
    await dispose(rendered)
  }
})
