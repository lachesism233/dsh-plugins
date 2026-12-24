// Pure ledger tests: pricing, fold semantics, range aggregates, and invariants on the real corpus.
import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'
import {
  applyEvent,
  applyHeader,
  beijingDate,
  buildBadgeSnapshot,
  buildSnapshot,
  costNanoFor,
  createLedger,
  isPeakTime,
  priceUsage,
  rangeWindow,
} from '../ledger.js'
import { parseDeepSeekPricingMarkdown, parseModelsDevCatalog, pricingView, resolveModelPrice } from '../pricing.js'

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
const bj = (s) => Date.parse(s + '+08:00')
const hourStartOf = (s) => Math.floor(bj(s) / 3600000) * 3600000
const minuteStartOf = (s) => Math.floor(bj(s) / 60000) * 60000
const pricingFixture = fs.readFileSync(new URL('./fixtures/deepseek-pricing.md', import.meta.url), 'utf8')
const bookTime = bj('2026-12-17T20:00:00')
const priceBook = parseDeepSeekPricingMarkdown(pricingFixture, { fetchedAt: bookTime })
const pricingMeta = () => pricingView({ book: priceBook, status: 'fresh', error: null, errorAt: null }, bookTime + 1000)

// pricing helpers
eq('peak Thu 10:00', isPeakTime(bj('2026-12-17T10:00:00')), true)
eq('offpeak Thu 12:00', isPeakTime(bj('2026-12-17T12:00:00')), false)
eq('peak Thu 14:00', isPeakTime(bj('2026-12-17T14:00:00')), true)
eq('offpeak Thu 18:00', isPeakTime(bj('2026-12-17T18:00:00')), false)
eq('offpeak Thu 20:00', isPeakTime(bj('2026-12-17T20:00:00')), false)
eq('offpeak Sat 10:00', isPeakTime(bj('2026-12-19T10:00:00')), false)
eq('offpeak holiday 2026-10-01 10:00', isPeakTime(bj('2026-10-01T10:00:00')), false)
eq('peak Fri 2026-12-18 09:00', isPeakTime(bj('2026-12-18T09:00:00')), true)
eq('peak 2026-10-08 10:00 (after holiday)', isPeakTime(bj('2026-10-08T10:00:00')), true)
eq('v4.1 flash resolves to official flash column', resolveModelPrice(priceBook, 'deepseek-v4.1-flash').id, 'deepseek-flash')
eq('pro resolves to official pro column', resolveModelPrice(priceBook, 'deepseek-v4-pro').id, 'deepseek-v4-pro')
eq('legacy flash alias resolves', resolveModelPrice(priceBook, 'deepseek-v4-flash').id, 'deepseek-flash')
eq('foreign pro does not borrow DeepSeek prices', resolveModelPrice(priceBook, 'claude-opus-pro'), null)
eq('unknown model is unpriced', resolveModelPrice(priceBook, 'some-model'), null)
eq('missing model is unpriced', resolveModelPrice(priceBook, null), null)

const priced = priceUsage('deepseek-v4.1-flash', { input: 100, read: 1000, write: 20, output: 50 }, bj('2026-12-17T10:00:00'), priceBook)
eq('priced sample flag', priced.priced, true)
eq('priced sample uses flash column', priced.pricingModel, 'deepseek-flash')
eq('peak input bucket', priced.inputNano, 100 * 2 * 1000)
eq('peak cache bucket', priced.cacheReadNano, 1000 * 0.04 * 1000)
eq('peak write bucket', priced.cacheWriteNano, 20 * 2 * 1000)
eq('peak output bucket', priced.outputNano, 50 * 8 * 1000)
eq('buckets sum to total', priced.inputNano + priced.cacheReadNano + priced.cacheWriteNano + priced.outputNano, priced.costNano)
eq('peak flag', priced.peak, true)
eq('saved vs miss', priced.savedNano, Math.round(1000 * (2 - 0.04) * 1000))
eq('costNanoFor wrapper', costNanoFor('deepseek-v4.1-flash', { input: 100, read: 1000, write: 20, output: 50 }, bj('2026-12-17T10:00:00'), priceBook), priced.costNano)
eq('pro offpeak output', costNanoFor('deepseek-v4-pro', { input: 0, read: 0, write: 0, output: 1000000 }, bj('2026-12-17T20:00:00'), priceBook), 13500000000)
const unpricedUsage = priceUsage('claude-opus-pro', { input: 100, read: 1000, write: 20, output: 50 }, bj('2026-12-17T10:00:00'), priceBook)
eq('unknown model is unpriced, not Flash-priced', unpricedUsage.priced, false)
eq('unknown model cost zero', unpricedUsage.costNano, 0)
eq('unknown model saved zero', unpricedUsage.savedNano, 0)
eq('unknown model still has peak flag', unpricedUsage.peak, true)

// fold semantics
const header = { id: 'session-test', createdAt: bj('2026-12-15T09:00:00'), cwd: 'C:\\work\\demo', origin: 'subagent', delegationDepth: 1, parentSession: 'parent', agentPreset: 'standard' }
const ledger = createLedger(header, priceBook)
eq('header id', ledger.meta.id, 'session-test')
eq('header cwd', ledger.meta.cwd, 'C:\\work\\demo')
eq('header depth', ledger.meta.depth, 1)
eq('header origin', ledger.meta.origin, 'subagent')

applyEvent(ledger, { type: 'request/header', seq: 1, time: bj('2026-12-17T10:00:00'), data: { header: { config: { provider: 'opencode-go', model: 'deepseek-v4.1-flash' } } } })
eq('request header sets model', ledger.model, 'deepseek-v4.1-flash')
applyEvent(ledger, { type: 'session/title', seq: 2, time: bj('2026-12-17T10:00:01'), data: { title: '  First title  ', source: { kind: 'fallback' } } })
eq('title is trimmed', ledger.meta.title, 'First title')
applyEvent(ledger, { type: 'session/title', seq: 3, time: bj('2026-12-17T10:00:02'), data: { title: 'Renamed title', source: { kind: 'user' } } })
eq('latest title wins', ledger.meta.title, 'Renamed title')

const baseInput = { inputTokens: 100, outputTokens: 50, cacheReadTokens: 1000, cacheWriteTokens: 0 }
applyEvent(ledger, { type: 'assistant/message', seq: 4, time: bj('2026-12-17T10:00:00'), data: { turn: 1, step: 1, message: { source: { provider: 'opencode-go', model: 'deepseek-v4.1-flash' } }, usage: baseInput } })
eq('first sample stored', ledger.samples.length, 1)
eq('first sample tokens', ledger.samples[0].tokens.totalTokens, 1150)
eq('first sample cost', ledger.samples[0].costNano, costNanoFor('deepseek-v4.1-flash', { input: 100, read: 1000, write: 0, output: 50 }, bj('2026-12-17T10:00:00'), priceBook))
eq('first sample pricing model', ledger.samples[0].pricingModel, 'deepseek-flash')
eq('first sample is peak', ledger.samples[0].peak, true)
eq('first sample model', ledger.samples[0].model, 'deepseek-v4.1-flash')

// A replacement for the same (turn, step) changes the single stored sample rather than adding one.
const nextInput = { inputTokens: 120, outputTokens: 60, cacheReadTokens: 1200, cacheWriteTokens: 0 }
applyEvent(ledger, { type: 'assistant/message', seq: 5, time: bj('2026-12-17T10:01:00'), data: { turn: 1, step: 1, message: { source: { provider: 'opencode-go', model: 'deepseek-v4.1-flash' } }, usage: nextInput } })
eq('replacement keeps one sample', ledger.samples.length, 1)
eq('replacement total', ledger.samples[0].tokens.totalTokens, 1380)
eq('replacement cost', ledger.samples[0].costNano, costNanoFor('deepseek-v4.1-flash', { input: 120, read: 1200, write: 0, output: 60 }, bj('2026-12-17T10:01:00'), priceBook))

// Retry closes the replacement slot; the attempt after it adds a fresh sample.
applyEvent(ledger, { type: 'llm/retry-started', seq: 6, time: bj('2026-12-17T20:00:00'), data: { turn: 1, step: 1 } })
applyEvent(ledger, { type: 'assistant/attempt', seq: 7, time: bj('2026-12-17T20:00:00'), data: { turn: 1, step: 1, stream: [{ type: 'chunk', time: 1, chunk: { type: 'usage', usage: { inputTokens: 30, outputTokens: 5, cacheReadTokens: 100 } } }] } })
eq('retry attempt adds sample', ledger.samples.length, 2)
eq('retry attempt is off-peak', ledger.samples[1].peak, false)
eq('retry attempt tokens', ledger.samples[1].tokens.totalTokens, 135)
eq('retry attempt cost', ledger.samples[1].costNano, costNanoFor('deepseek-v4.1-flash', { input: 30, read: 100, write: 0, output: 5 }, bj('2026-12-17T20:00:00'), priceBook))

// New step on a Pro route: source model wins and pricing family follows it.
applyEvent(ledger, { type: 'assistant/message', seq: 8, time: bj('2026-12-17T15:00:00'), data: { turn: 1, step: 2, message: { source: { provider: 'opencode-go', model: 'deepseek-v4-pro' } }, usage: { inputTokens: 10, outputTokens: 10, cacheReadTokens: 100, reasoningTokens: 4 } } })
eq('pro route adds sample', ledger.samples.length, 3)
eq('pro route model recorded', ledger.samples[2].model, 'deepseek-v4-pro')
eq('pro route peak cost', ledger.samples[2].costNano, costNanoFor('deepseek-v4-pro', { input: 10, read: 100, write: 0, output: 10 }, bj('2026-12-17T15:00:00'), priceBook))
eq('reasoning tracked inside output', ledger.samples[2].tokens.reasoningTokens, 4)
eq('reasoning not added to total', ledger.samples[2].tokens.totalTokens, 120)
eq('model updated from message source', ledger.model, 'deepseek-v4-pro')

// Malformed or incomplete samples never pollute the ledger.
const beforeMalformed = ledger.samples.length
applyEvent(ledger, { type: 'assistant/message', seq: 9, time: bj('2026-12-17T15:10:00'), data: { turn: 2, step: 1, message: { source: { provider: 'opencode-go', model: 'deepseek-v4.1-flash' } }, usage: { inputTokens: -1, outputTokens: 5 } } })
applyEvent(ledger, { type: 'assistant/message', seq: 10, time: bj('2026-12-17T15:10:00'), data: { turn: 2, step: 1, message: { source: {} }, usage: { inputTokens: 'x', outputTokens: 5 } } })
applyEvent(ledger, { type: 'assistant/message', seq: 11, time: bj('2026-12-17T15:10:00'), data: { turn: '2', step: 1, usage: { inputTokens: 1, outputTokens: 1 } } })
applyEvent(ledger, { type: 'tool/call', seq: 12, time: bj('2026-12-17T15:10:00'), data: {} })
eq('malformed events ignored', ledger.samples.length, beforeMalformed)
eq('maxSeq still advances on ignored events', ledger.maxSeq, 12)

// Message without data.usage falls back to the last stream usage record.
applyEvent(ledger, { type: 'assistant/message', seq: 13, time: bj('2026-12-18T10:00:00'), data: { turn: 3, step: 1, stream: [{ type: 'chunk', chunk: { type: 'usage', usage: { inputTokens: 5, outputTokens: 5 } } }, { type: 'chunk', chunk: { type: 'usage', usage: { inputTokens: 50, outputTokens: 6, cacheReadTokens: 5 } } }], message: { source: { provider: 'opencode-go', model: 'deepseek-v4.1-flash' } } } })
eq('stream fallback uses last usage', ledger.samples.length, 4)
eq('stream fallback tokens', ledger.samples[3].tokens.totalTokens, 61)

// An equal-bucket restatement keeps the first settled sample (same timestamp, route and cost).
{
  const eqLedger = createLedger({ id: 'session-equal' }, priceBook)
  const firstTime = bj('2026-12-17T10:00:00')
  applyEvent(eqLedger, { type: 'assistant/message', seq: 0, time: firstTime, data: { turn: 1, step: 1, message: { source: { provider: 'p', model: 'deepseek-v4.1-flash' } }, usage: { inputTokens: 100, outputTokens: 50, cacheReadTokens: 1000 } } })
  const firstRecord = { ...eqLedger.samples[0], tokens: { ...eqLedger.samples[0].tokens }, costByBucket: { ...eqLedger.samples[0].costByBucket } }
  applyEvent(eqLedger, { type: 'assistant/message', seq: 1, time: bj('2026-12-17T20:00:00'), data: { turn: 1, step: 1, message: { source: { provider: 'p', model: 'deepseek-v4.1-flash' } }, usage: { inputTokens: 100, outputTokens: 50, cacheReadTokens: 1000 } } })
  eq('equal-bucket restatement keeps one sample', eqLedger.samples.length, 1)
  eq('equal-bucket restatement keeps original timestamp', eqLedger.samples[0].time, firstTime)
  eq('equal-bucket restatement keeps original peak pricing', eqLedger.samples[0].costNano, firstRecord.costNano)
  eq('equal-bucket restatement keeps original peak flag', eqLedger.samples[0].peak, true)
  eq('equal-bucket restatement keeps original buckets', eqLedger.samples[0].tokens.totalTokens, firstRecord.tokens.totalTokens)
  applyEvent(eqLedger, { type: 'assistant/message', seq: 2, time: bj('2026-12-17T20:01:00'), data: { turn: 1, step: 1, message: { source: { provider: 'p', model: 'deepseek-v4.1-flash' } }, usage: { inputTokens: 100, outputTokens: 50, cacheReadTokens: 1000, reasoningTokens: 7 } } })
  eq('restatement with only reasoningTokens corrected still keeps billing record', eqLedger.samples[0].costNano, firstRecord.costNano)
  eq('restatement refreshes display-only reasoning subset', eqLedger.samples[0].tokens.reasoningTokens, 7)
  eq('restatement keeps reasoning inside output total', eqLedger.samples[0].tokens.totalTokens, firstRecord.tokens.totalTokens)
  eq('reasoning-only restatement does not append a sample', eqLedger.samples.length, 1)
}

// Missing, non-numeric, or Date-invalid timestamps cannot be placed on a day/price window.
{
  const badTime = createLedger({ id: 'session-bad-time' }, priceBook)
  applyEvent(badTime, { type: 'assistant/message', seq: 0, time: undefined, data: { turn: 1, step: 1, usage: { inputTokens: 100, outputTokens: 100 } } })
  applyEvent(badTime, { type: 'assistant/message', seq: 1, time: '2026-12-17T10:00:00Z', data: { turn: 1, step: 2, usage: { inputTokens: 100, outputTokens: 100 } } })
  applyEvent(badTime, { type: 'assistant/message', seq: 2, time: 1e20, data: { turn: 1, step: 3, usage: { inputTokens: 100, outputTokens: 100 } } })
  applyEvent(badTime, { type: 'assistant/message', seq: 3, time: NaN, data: { turn: 1, step: 4, usage: { inputTokens: 100, outputTokens: 100 } } })
  eq('invalid timestamps contribute no samples', badTime.samples.length, 0)
  eq('maxSeq advances for skipped invalid-time samples', badTime.maxSeq, 3)
  applyEvent(badTime, { type: 'assistant/message', seq: 4, time: bj('2026-12-17T10:00:00'), data: { turn: 1, step: 1, usage: { inputTokens: 100, outputTokens: 50 } } })
  eq('a valid sample after invalid ones still applies', badTime.samples.length, 1)
}

// snapshot aggregates on synthetic ledgers
const now = bj('2026-12-17T23:00:00')
const ledgers = new Map()
function addSession(id, meta, samples) {
  const l = createLedger({ id, createdAt: bj('2026-12-01T00:00:00'), ...meta }, priceBook)
  samples.forEach((s, index) => {
    applyEvent(l, {
      type: 'assistant/message', seq: index + 1, time: s.time,
      data: {
        turn: s.turn, step: s.step,
        message: { source: { provider: s.provider || 'prov', model: s.model || 'deepseek-v4.1-flash' } },
        usage: s.usage,
      },
    })
  })
  ledgers.set(id, l)
}
addSession('s-main', { cwd: 'C:\\work\\alpha', origin: 'user', title: 'Alpha main' }, [
  { time: bj('2026-12-17T10:00:00'), turn: 1, step: 1, usage: { inputTokens: 1000000, outputTokens: 1000000 } },
  { time: bj('2026-12-16T20:00:00'), turn: 1, step: 2, usage: { inputTokens: 1000000, outputTokens: 1000000 } },
  { time: bj('2026-12-08T10:00:00'), turn: 2, step: 1, usage: { inputTokens: 1000000, outputTokens: 1000000 } },
  { time: bj('2026-11-01T10:00:00'), turn: 3, step: 1, usage: { inputTokens: 1000000, outputTokens: 1000000 } },
])
addSession('s-sub', { cwd: 'C:\\work\\alpha', origin: 'subagent', delegationDepth: 1, title: 'Alpha sub' }, [
  { time: bj('2026-12-17T10:30:00'), turn: 1, step: 1, provider: 'other', model: 'deepseek-v4-pro', usage: { inputTokens: 500000, outputTokens: 1000000 } },
])
addSession('s-other', { cwd: 'C:\\work\\beta', origin: 'user', title: 'Beta' }, [
  { time: bj('2026-12-16T20:30:00'), turn: 1, step: 1, usage: { inputTokens: 1000000, outputTokens: 0, cacheReadTokens: 1000000 } },
])

const all = buildSnapshot(ledgers, { now, range: 'all', pricing: pricingMeta() })
eq('scanned sessions', all.scannedSessions, 3)
eq('all ranged sessions', all.stats.sessions, 3)
eq('all requests', all.stats.requests, 6)
eq('all turns (distinct per session)', all.stats.turns, 5)
eq('all active days', all.stats.activeDays, 4)
eq('all tokens', all.stats.tokens.totalTokens, 11_500_000)
eq('all cost sum equals sessions sum', all.stats.costNano, all.sessions.reduce((sum, s) => sum + s.costNano, 0))
eq('all tokens sum equals sessions sum', all.stats.tokens.totalTokens, all.sessions.reduce((sum, s) => sum + s.tokens.totalTokens, 0))
eq('all bucket cost sum equals total', Object.values(all.stats.costByBucket).reduce((a, b) => a + b, 0), all.stats.costNano)
eq('peak + offpeak cost equals total', all.stats.peakCostNano + all.stats.offPeakCostNano, all.stats.costNano)
eq('peak + offpeak requests equals total', all.stats.peakRequests + all.stats.offPeakRequests, all.stats.requests)
eq('all dates range', all.range.startDate + '..' + all.range.endDate, '2026-11-01..2026-12-17')
eq('days are continuous including empty days', all.days.length, 47)
eq('empty day included', all.days.find((d) => d.date === '2026-12-10').requests, 0)
eq('days tokens sum equals total', all.days.reduce((s, d) => s + d.tokens, 0), all.stats.tokens.totalTokens)
eq('days cost sum equals total', all.days.reduce((s, d) => s + d.costNano, 0), all.stats.costNano)
eq('heat weekday/hour: Thu 10:00 Beijing', all.heatmap.requests[3 * 24 + 10], 2)
eq('heat tokens sum equals total', all.heatmap.tokens.reduce((a, b) => a + b, 0), all.stats.tokens.totalTokens)
eq('heat cost sum equals total', all.heatmap.costNano.reduce((a, b) => a + b, 0), all.stats.costNano)
eq('models count', all.models.length, 2)
eq('models sum equals stats', all.models.reduce((s, m) => s + m.costNano, 0), all.stats.costNano)
eq('model provider kept separate', all.models.map((m) => m.provider + '/' + m.model).sort().join(','), 'other/deepseek-v4-pro,prov/deepseek-v4.1-flash')
eq('pro model resolved to official price column', all.models.find((m) => m.provider === 'other').pricingModel, 'deepseek-v4-pro')
eq('flash model resolved to official price column', all.models.find((m) => m.provider === 'prov').pricingModel, 'deepseek-flash')
eq('all synthetic samples are priced', all.stats.unpricedRequests, 0)
eq('snapshot carries pricing metadata status', all.pricing.status, 'fresh')
eq('snapshot carries official pricing models', all.pricing.models.map((m) => m.id).join(','), 'deepseek-flash,deepseek-v4-pro')
eq('snapshot pricing fetchedAt', all.pricing.fetchedAt, bookTime)
eq('snapshot pricing expiry', all.pricing.expiresAt, bookTime + 6 * 60 * 60 * 1000)
eq('workspaces grouped by cwd', all.workspaces.length, 2)
eq('alpha workspace sessions', all.workspaces.find((w) => w.name === 'alpha').sessions, 2)
eq('workspaces sum equals total', all.workspaces.reduce((s, w) => s + w.costNano, 0), all.stats.costNano)
eq('origins count', all.origins.length, 2)
eq('subagent origins counted', all.origins.find((o) => o.origin === 'subagent').sessions, 1)
eq('origins sum equals total', all.origins.reduce((s, o) => s + o.costNano, 0), all.stats.costNano)
eq('session default sort highest cost first', all.sessions[0].costNano >= all.sessions[1].costNano, true)
check('sessions carry metadata', all.sessions.every((s) => typeof s.id === 'string' && typeof s.title === 'string' && typeof s.modelKey === 'string' && typeof s.createdAt === 'number'))

const peakExpected = costNanoFor('deepseek-v4.1-flash', { input: 1_000_000, read: 0, write: 0, output: 1_000_000 }, bj('2026-12-17T10:00:00'), priceBook)
const offpeakExpected = costNanoFor('deepseek-v4.1-flash', { input: 1_000_000, read: 0, write: 0, output: 1_000_000 }, bj('2026-12-16T20:00:00'), priceBook)
eq('synthetic peak cost', all.stats.peakCostNano, peakExpected * 2 + costNanoFor('deepseek-v4-pro', { input: 500000, read: 0, write: 0, output: 1_000_000 }, bj('2026-12-17T10:30:00'), priceBook))
eq('synthetic offpeak cost', all.stats.offPeakCostNano, offpeakExpected * 2 + costNanoFor('deepseek-v4.1-flash', { input: 1_000_000, read: 1_000_000, write: 0, output: 0 }, bj('2026-12-16T20:30:00'), priceBook))

const week = buildSnapshot(ledgers, { now, range: '7d', pricing: pricingMeta() })
eq('7d window start', week.range.startDate + '..' + week.range.endDate, '2026-12-11..2026-12-17')
eq('7d includes only last week', week.stats.requests, 4)
eq('7d sessions active in week', week.stats.sessions, 3)
eq('7d days length', week.days.length, 7)
eq('7d first day empty', week.days[0].requests, 0)
eq('7d excludes older sample', week.stats.tokens.totalTokens, 7_500_000)
eq('7d model sum equals stats', week.models.reduce((s, m) => s + m.costNano, 0), week.stats.costNano)
eq('7d origins sum equals stats', week.origins.reduce((s, o) => s + o.costNano, 0), week.stats.costNano)
eq('7d heat sum equals stats', week.heatmap.requests.reduce((a, b) => a + b, 0), week.stats.requests)

const month = buildSnapshot(ledgers, { now, range: '30d', pricing: pricingMeta() })
eq('30d window start', month.range.startDate + '..' + month.range.endDate, '2026-11-18..2026-12-17')
eq('30d includes Nov 1? no', month.stats.requests, 5)
eq('30d days length', month.days.length, 30)
eq('30d excludes Nov 1 sample', month.stats.tokens.totalTokens, 9_500_000)
eq('30d sessions', month.stats.sessions, 3)
eq('startsAt helper', rangeWindow('7d', now).startAt, bj('2026-12-11T00:00:00'))

const todaySnap = buildSnapshot(ledgers, { now, range: 'today', pricing: pricingMeta() })
eq('today window start', todaySnap.range.startDate + '..' + todaySnap.range.endDate, '2026-12-17..2026-12-17')
eq('today range id', todaySnap.range.id, 'today')
eq('today requests', todaySnap.stats.requests, 2)
eq('today sessions', todaySnap.stats.sessions, 2)
eq('today tokens', todaySnap.stats.tokens.totalTokens, 3_500_000)
eq('today turns', todaySnap.stats.turns, 2)
eq('today active days', todaySnap.stats.activeDays, 1)
eq('today cost', todaySnap.stats.costNano, 41_500_000_000)
eq('today days length', todaySnap.days.length, 1)
eq('today single day date', todaySnap.days[0].date, '2026-12-17')
eq('today single day requests', todaySnap.days[0].requests, 2)
eq('today single day tokens', todaySnap.days[0].tokens, todaySnap.stats.tokens.totalTokens)
eq('today single day cost', todaySnap.days[0].costNano, todaySnap.stats.costNano)
eq('today heat requests', todaySnap.heatmap.requests.reduce((a, b) => a + b, 0), 2)
eq('today model sum', todaySnap.models.reduce((s, m) => s + m.costNano, 0), todaySnap.stats.costNano)
eq('today origin sum', todaySnap.origins.reduce((s, o) => s + o.costNano, 0), todaySnap.stats.costNano)
eq('startsAt today helper', rangeWindow('today', now).startAt, bj('2026-12-17T00:00:00'))
eq('today sparse hour buckets', todaySnap.hours.length, 1)
eq('today sparse hour bucket time', todaySnap.hours[0].time, hourStartOf('2026-12-17T10:00:00'))
eq('today hour requests', todaySnap.hours[0].requests, 2)
eq('today hour tokens', todaySnap.hours[0].tokens, 3_500_000)
eq('today hour cost', todaySnap.hours[0].costNano, todaySnap.stats.costNano)
eq('today sparse minute buckets', todaySnap.minutes.length, 2)
eq('today first minute bucket time', todaySnap.minutes[0].time, minuteStartOf('2026-12-17T10:00:00'))
eq('today second minute bucket time', todaySnap.minutes[1].time, minuteStartOf('2026-12-17T10:30:00'))
eq('today minute sum tokens', todaySnap.minutes.reduce((s, m) => s + m.tokens, 0), todaySnap.stats.tokens.totalTokens)
eq('today minute sum requests', todaySnap.minutes.reduce((s, m) => s + m.requests, 0), todaySnap.stats.requests)
eq('ranged sparse hour sum tokens equals all stats', all.hours.reduce((s, h) => s + h.tokens, 0), all.stats.tokens.totalTokens)
eq('ranged sparse hour sum cost equals all stats', all.hours.reduce((s, h) => s + h.costNano, 0), all.stats.costNano)
eq('ranged sparse hour bucket count', all.hours.length, 4)
eq('ranged sparse hours ascending', all.hours.map((h) => h.time).join(','), all.hours.map((h) => h.time).slice().sort((a, b) => a - b).join(','))
eq('ranged hour 10:00 on Dec 17 requests', all.hours.find((h) => h.time === hourStartOf('2026-12-17T10:00:00')).requests, 2)
eq('ranged hour 10:00 on Dec 17 tokens', all.hours.find((h) => h.time === hourStartOf('2026-12-17T10:00:00')).tokens, 3_500_000)
eq('ranged hour 20:00 tokens', all.hours.find((h) => h.time === hourStartOf('2026-12-16T20:00:00')).tokens, 4_000_000)
eq('non-today/non-24h ranges omit minute buckets', all.minutes.length, 0)
eq('7d omits minute buckets', week.minutes.length, 0)

const rolling24 = buildSnapshot(ledgers, { now, range: '24h', pricing: pricingMeta() })
eq('24h helper startAt', rangeWindow('24h', now).startAt, now - 86400000)
eq('24h helper endAt', rangeWindow('24h', now).endAt, now)
eq('24h helper dates span two Beijing dates', rangeWindow('24h', now).startDate + '..' + rangeWindow('24h', now).endDate, '2026-12-16..2026-12-17')
eq('24h range id', rolling24.range.id, '24h')
eq('24h snapshot dates', rolling24.range.startDate + '..' + rolling24.range.endDate, '2026-12-16..2026-12-17')
eq('24h snapshot startAt', rolling24.range.startAt, now - 86400000)
eq('24h snapshot endAt', rolling24.range.endAt, now)
eq('24h requests', rolling24.stats.requests, 2)
eq('24h tokens', rolling24.stats.tokens.totalTokens, 3_500_000)
eq('24h sessions', rolling24.stats.sessions, 2)
eq('24h days span both dates', rolling24.days.length, 2)
eq('24h first date empty (sample before rolling start)', rolling24.days[0].date + ':' + rolling24.days[0].requests, '2026-12-16:0')
eq('24h second date carries in-window samples', rolling24.days[1].date + ':' + rolling24.days[1].requests, '2026-12-17:2')
eq('24h days tokens sum', rolling24.days.reduce((s, d) => s + d.tokens, 0), rolling24.stats.tokens.totalTokens)
eq('24h hours tokens sum', rolling24.hours.reduce((s, h) => s + h.tokens, 0), rolling24.stats.tokens.totalTokens)
eq('24h minutes tokens sum', rolling24.minutes.reduce((s, m) => s + m.tokens, 0), rolling24.stats.tokens.totalTokens)
eq('24h minutes requests sum', rolling24.minutes.reduce((s, m) => s + m.requests, 0), rolling24.stats.requests)
eq('24h minute buckets populated', rolling24.minutes.length, 2)
eq('24h cost sum', rolling24.stats.costNano, todaySnap.stats.costNano)

const emptySnap = buildSnapshot(new Map(), { now, range: '30d', incomplete: true, failedSessions: 2, pricing: pricingMeta() })
eq('empty request count', emptySnap.stats.requests, 0)
eq('empty sessions', emptySnap.stats.sessions, 0)
eq('empty days is empty', emptySnap.days.length, 0)
eq('incomplete propagates', emptySnap.incomplete, true)
eq('failedSessions propagates', emptySnap.failedSessions, 2)

for (const range of ['all', '30d', '7d', '24h', 'today']) {
  const full = buildSnapshot(ledgers, { now, range, incomplete: true, failedSessions: 2, pricing: pricingMeta() })
  const badge = buildBadgeSnapshot(ledgers, { now, range, incomplete: true, failedSessions: 2, pricing: pricingMeta() })
  eq(`badge ${range} compact marker`, badge.compact, true)
  eq(`badge ${range} stats match full snapshot`, JSON.stringify(badge.stats), JSON.stringify(full.stats))
  eq(`badge ${range} days match full snapshot`, JSON.stringify(badge.days), JSON.stringify(full.days))
  eq(`badge ${range} range matches full snapshot`, JSON.stringify(badge.range), JSON.stringify(full.range))
  eq(`badge ${range} incomplete flags`, badge.incomplete + ':' + badge.failedSessions, true + ':2')
  eq(`badge ${range} pricing metadata matches`, JSON.stringify(badge.pricing), JSON.stringify(full.pricing))
  check(`badge ${range} omits heavy analytics arrays`, ['sessions', 'models', 'workspaces', 'origins', 'heatmap', 'hours', 'minutes'].every((key) => !(key in badge)))
  check(`badge ${range} payload smaller than full snapshot`, Buffer.byteLength(JSON.stringify(badge)) < Buffer.byteLength(JSON.stringify(full)))
}

// Range filtering is a closed window: future-dated samples do not leak into 7d/30d totals
// while disappearing from days/heatmap; totals, days and heatmap stay in agreement.
{
  const timed = createLedger({ id: 'session-time-window', cwd: 'C:\\time', origin: 'user' }, priceBook)
  applyEvent(timed, { type: 'assistant/message', seq: 0, time: bj('2026-12-16T10:00:00'), data: { turn: 1, step: 1, usage: { inputTokens: 1000, outputTokens: 500 } } })
  applyEvent(timed, { type: 'assistant/message', seq: 1, time: bj('2026-12-17T10:00:00'), data: { turn: 2, step: 1, usage: { inputTokens: 2000, outputTokens: 700 } } })
  applyEvent(timed, { type: 'assistant/message', seq: 2, time: bj('2026-12-20T10:00:00'), data: { turn: 3, step: 1, usage: { inputTokens: 9000, outputTokens: 9000 } } })
  for (const range of ['all', '30d', '7d']) {
    const s = buildSnapshot(new Map([['session-time-window', timed]]), { now: bj('2026-12-17T23:00:00'), range, pricing: pricingMeta() })
    eq(`time window ${range} excludes future sample tokens`, s.stats.tokens.totalTokens, 4200)
    eq(`time window ${range} requests`, s.stats.requests, 2)
    eq(`time window ${range} days sum tokens`, s.days.reduce((a, d) => a + d.tokens, 0), s.stats.tokens.totalTokens)
    eq(`time window ${range} days sum cost`, s.days.reduce((a, d) => a + d.costNano, 0), s.stats.costNano)
    eq(`time window ${range} heat sum tokens`, s.heatmap.tokens.reduce((a, b) => a + b, 0), s.stats.tokens.totalTokens)
  }
  const todayTimed = buildSnapshot(new Map([['session-time-window', timed]]), { now: bj('2026-12-17T23:00:00'), range: 'today', pricing: pricingMeta() })
  eq('time window today excludes yesterday and future samples', todayTimed.stats.tokens.totalTokens, 2700)
  eq('time window today requests', todayTimed.stats.requests, 1)
  eq('time window today one day', todayTimed.days.length, 1)
  eq('time window today days sum tokens', todayTimed.days.reduce((a, d) => a + d.tokens, 0), todayTimed.stats.tokens.totalTokens)
  eq('time window today days sum cost', todayTimed.days.reduce((a, d) => a + d.costNano, 0), todayTimed.stats.costNano)
  eq('time window today sparse hour request', todayTimed.hours[0].time, hourStartOf('2026-12-17T10:00:00'))
  eq('time window today sparse hour requests', todayTimed.hours[0].requests, 1)
  eq('time window today sparse hour tokens', todayTimed.hours[0].tokens, 2700)
  eq('time window today sparse minute time', todayTimed.minutes[0].time, minuteStartOf('2026-12-17T10:00:00'))
  eq('time window today sparse hour sum requests', todayTimed.hours.reduce((s, h) => s + h.requests, 0), todayTimed.stats.requests)
  const rollingTimed = buildSnapshot(new Map([['session-time-window', timed]]), { now: bj('2026-12-17T23:00:00'), range: '24h', pricing: pricingMeta() })
  eq('time window rolling 24h excludes samples 25h+ ago and future', rollingTimed.stats.tokens.totalTokens, 2700)
  eq('time window rolling 24h requests', rollingTimed.stats.requests, 1)
  eq('time window rolling 24h days span two dates', rollingTimed.days.length, 2)
  eq('time window rolling 24h days sum tokens', rollingTimed.days.reduce((a, d) => a + d.tokens, 0), rollingTimed.stats.tokens.totalTokens)
  eq('time window rolling 24h hours sum tokens', rollingTimed.hours.reduce((a, h) => a + h.tokens, 0), rollingTimed.stats.tokens.totalTokens)
  eq('time window rolling 24h minutes sum tokens', rollingTimed.minutes.reduce((a, m) => a + m.tokens, 0), rollingTimed.stats.tokens.totalTokens)
}

// Mixed-model sessions: membership for model-filter drilldown follows the samples that contributed,
// and a trailing model selection without a new call does not relabel the session.
{
  const mixed = createLedger({ id: 'session-mixed', cwd: 'C:\\mixed', origin: 'user' }, priceBook)
  applyEvent(mixed, { type: 'assistant/message', seq: 0, time: bj('2026-12-17T10:00:00'), data: { turn: 1, step: 1, message: { source: { provider: 'prov-a', model: 'deepseek-v4.1-flash' } }, usage: { inputTokens: 1000, outputTokens: 1000, cacheReadTokens: 500 } } })
  applyEvent(mixed, { type: 'assistant/message', seq: 1, time: bj('2026-12-17T11:00:00'), data: { turn: 1, step: 2, message: { source: { provider: 'prov-b', model: 'deepseek-v4-pro' } }, usage: { inputTokens: 100, outputTokens: 1000 } } })
  applyEvent(mixed, { type: 'model/selection', seq: 2, time: bj('2026-12-17T11:30:00'), data: { provider: 'prov-c', model: 'selection-only-model' } })
  const s = buildSnapshot(new Map([['session-mixed', mixed]]), { now: bj('2026-12-17T23:00:00'), range: 'all', pricing: pricingMeta() })
  const row = s.sessions[0]
  eq('mixed-model session listed once', s.sessions.length, 1)
  eq('mixed-model keys include both contributed routes', row.modelKeys.length, 2)
  check('flash key in session modelKeys', row.modelKeys.includes('prov-a::deepseek-v4.1-flash'))
  check('pro key in session modelKeys', row.modelKeys.includes('prov-b::deepseek-v4-pro'))
  eq('trailing selection-only model is not part of the session usage models', row.models.some((m) => m.model === 'selection-only-model'), false)
  eq('session primary model is the highest-cost contributed model (pro here)', row.model, 'deepseek-v4-pro')
  eq('session provider follows primary contributed model', row.provider, 'prov-b')
  eq('mixedModels flag is true', row.mixedModels, true)
  eq('both model rows include this mixed session', s.models.length, 2)
  check('both model rows count the mixed session', s.models.every((m) => m.sessions === 1))
  eq('sum of per-session model costs equals session cost', row.models.reduce((a, m) => a + m.costNano, 0), row.costNano)
  eq('sum of per-session model tokens equals session tokens', row.models.reduce((a, m) => a + m.totalTokens, 0), row.tokens.totalTokens)
}

// An inherited prefix is excluded by the Host before folding; the pure ledger just folds supplied events.
const inherited = createLedger({ id: 'child', origin: 'subagent' }, priceBook)
applyHeader(inherited, { cwd: 'C:\\x' })
applyEvent(inherited, { type: 'assistant/message', seq: 10, time: bj('2026-12-17T10:00:00'), data: { turn: 1, step: 1, usage: { inputTokens: 1, outputTokens: 1 } } })
eq('owned event applies normally', inherited.samples.length, 1)

// Unknown models keep their tokens but are flagged unpriced instead of borrowing Flash rates.
{
  const unbook = new Map()
  const unknownSession = createLedger({ id: 'session-unknown', cwd: 'C:\\work\\unknown', origin: 'user' }, priceBook)
  applyEvent(unknownSession, { type: 'assistant/message', seq: 0, time: bj('2026-12-17T10:00:00'), data: { turn: 1, step: 1, message: { source: { provider: 'anthropic', model: 'claude-opus-pro' } }, usage: { inputTokens: 1000, outputTokens: 500, cacheReadTokens: 200, cacheWriteTokens: 100 } } })
  const mixedSession = createLedger({ id: 'session-mixed-price', cwd: 'C:\\work\\mixedprice', origin: 'user' }, priceBook)
  applyEvent(mixedSession, { type: 'assistant/message', seq: 0, time: bj('2026-12-17T10:00:00'), data: { turn: 1, step: 1, message: { source: { provider: 'prov', model: 'deepseek-v4.1-flash' } }, usage: { inputTokens: 100, outputTokens: 100 } } })
  applyEvent(mixedSession, { type: 'assistant/message', seq: 1, time: bj('2026-12-17T10:05:00'), data: { turn: 1, step: 2, message: { source: { provider: 'anthropic', model: 'claude-opus-pro' } }, usage: { inputTokens: 500, outputTokens: 200, cacheReadTokens: 100, cacheWriteTokens: 50 } } })
  unbook.set('session-unknown', unknownSession)
  unbook.set('session-mixed-price', mixedSession)
  const snap = buildSnapshot(unbook, { now, range: 'all', pricing: pricingMeta() })
  const unknownRow = snap.sessions.find((s) => s.id === 'session-unknown')
  const mixedRow = snap.sessions.find((s) => s.id === 'session-mixed-price')
  const unknownModel = snap.models.find((m) => m.model === 'claude-opus-pro')
  const flashCost = costNanoFor('deepseek-v4.1-flash', { input: 100, read: 0, write: 0, output: 100 }, bj('2026-12-17T10:00:00'), priceBook)
  eq('unpriced sample tokens still counted', unknownRow.tokens.totalTokens, 1800)
  eq('unpriced-only session cost is not Flash-priced', unknownRow.costNano, 0)
  eq('unpriced-only session records requests', unknownRow.unpricedRequests, 1)
  eq('unpriced-only session records tokens', unknownRow.unpricedTokens, 1800)
  eq('unpriced-only session has no pricing model', unknownRow.pricingModel, null)
  eq('mixed session cost includes only the priced model', mixedRow.costNano, flashCost)
  eq('mixed session records unpriced request count', mixedRow.unpricedRequests, 1)
  eq('mixed session records unpriced tokens', mixedRow.unpricedTokens, 850)
  eq('mixed session primary pricing model is the priced model', mixedRow.pricingModel, 'deepseek-flash')
  check('mixed session model list marks unknown model unpriced', mixedRow.models.some((m) => m.model === 'claude-opus-pro' && m.pricingModel === null))
  eq('unknown model aggregate cost stays zero', unknownModel.costNano, 0)
  eq('unknown model aggregate unpriced requests', unknownModel.unpricedRequests, 2)
  eq('unknown model aggregate unpriced tokens', unknownModel.unpricedTokens, 2650)
  eq('unknown model aggregate has no pricing model', unknownModel.pricingModel, null)
  eq('snapshot unpriced request total', snap.stats.unpricedRequests, 2)
  eq('snapshot unpriced token total', snap.stats.unpricedTokens, 2650)
  eq('snapshot cost total excludes unpriced calls', snap.stats.costNano, flashCost)
  eq('day includes unpriced requests', snap.days[0].unpricedRequests, 2)
  eq('day includes unpriced tokens', snap.days[0].unpricedTokens, 2650)
  eq('hour includes unpriced requests', snap.hours[0].unpricedRequests, 2)
  eq('hour includes unpriced tokens', snap.hours[0].unpricedTokens, 2650)
  eq('hour priced request count excludes unpriced', snap.hours[0].requests, 3)
  eq('pricing metadata lists official models, not observed unknown model', snap.pricing.models.some((m) => m.id === 'claude-opus-pro'), false)
}

// Non-DeepSeek models use the provider/model catalog when the official DeepSeek book has no match.
{
  const catalog = parseModelsDevCatalog({
    'opencode-go': {
      models: {
        'gpt-6-luna': {
          id: 'gpt-6-luna', name: 'GPT-6 Luna',
          cost: {
            input: 0.1, output: 0.5, cache_read: 0.01, cache_write: 0.125,
            tiers: [{ input: 0.2, output: 0.75, cache_read: 0.02, cache_write: 0.25, tier: { type: 'context', size: 272000 } }],
          },
        },
        'claude-haiku-5-5': {
          id: 'claude-haiku-5-5', name: 'Claude Haiku 5.5',
          cost: {
            input: 0.1, output: 0.5, cache_read: 0.01, cache_write: 0.125,
            tiers: [{ input: 0.5, output: 2.5, cache_read: 0.05, cache_write: 0.625, tier: { type: 'context', size: 100000 } }],
          },
        },
      },
    },
  }, { fetchedAt: bj('2026-12-24T00:00:00') })
  const catalogBook = { ...priceBook, catalog, usdCnyRate: 7.2 }
  const providerSession = createLedger({ id: 'session-catalog-price', cwd: 'C:\\work\\catalog', origin: 'user' }, catalogBook)
  applyEvent(providerSession, {
    type: 'assistant/message', seq: 0, time: bj('2026-12-24T10:00:00'),
    data: { turn: 1, step: 1, message: { source: { provider: 'opencode-go', model: 'gpt-6-luna' } }, usage: { inputTokens: 3, outputTokens: 9, cacheWriteTokens: 71053 } },
  })
  applyEvent(providerSession, {
    type: 'assistant/message', seq: 1, time: bj('2026-12-24T10:05:00'),
    data: { turn: 1, step: 2, message: { source: { provider: 'opencode-go', model: 'claude-haiku-5-5' } }, usage: { inputTokens: 4, outputTokens: 588, cacheWriteTokens: 145302 } },
  })
  eq('catalog priced sample count', providerSession.samples.filter((s) => s.priced).length, 2)
  eq('catalog sample pricingModel', providerSession.samples[0].pricingModel, 'gpt-6-luna')
  eq('catalog sample pricingVersion', providerSession.samples[0].pricingVersion, 'GPT-6 Luna')
  eq('catalog sample cost', providerSession.samples[0].costNano, Math.round((3 * 0.1 + 71053 * 0.125 + 9 * 0.5) * 7.2 * 1000))
  eq('catalog tier sample cost', providerSession.samples[1].costNano, Math.round((4 * 0.5 + 145302 * 0.625 + 588 * 2.5) * 7.2 * 1000))
  eq('catalog sample peak flag', providerSession.samples[0].peak, true)
  const providerSnap = buildSnapshot(new Map([['session-catalog-price', providerSession]]), { now: bj('2026-12-24T12:00:00'), range: 'all', pricing: pricingMeta() })
  eq('catalog models are priced in snapshot', providerSnap.stats.unpricedRequests, 0)
  eq('catalog models carry pricingModel in aggregates', providerSnap.models.find((m) => m.model === 'gpt-6-luna').pricingModel, 'gpt-6-luna')
  eq('catalog providers stay distinct', providerSnap.models.find((m) => m.model === 'gpt-6-luna').provider, 'opencode-go')
  const wrongProvider = createLedger({ id: 'session-catalog-other', cwd: 'C:\\work\\catalog', origin: 'user' }, catalogBook)
  applyEvent(wrongProvider, {
    type: 'assistant/message', seq: 0, time: bj('2026-12-24T10:00:00'),
    data: { turn: 1, step: 1, message: { source: { provider: 'other-provider', model: 'gpt-6-luna' } }, usage: { inputTokens: 3, outputTokens: 9 } },
  })
  eq('catalog does not price a different provider', wrongProvider.samples[0].priced, false)
  eq('catalog default rate applies when book omits fx', priceUsage('gpt-6-luna', { input: 1_000_000, read: 0, write: 0, output: 0 }, bj('2026-12-24T10:00:00'), { models: [], catalog }, 'opencode-go').costNano, Math.round(0.2 * 7.2 * 1e9))
}

// real corpus invariants
const root = path.join(process.env.DSH_HOME, 'sessions')
const files = []
function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const f = path.join(dir, e.name)
    if (e.isDirectory()) walk(f)
    else if (/^session\.v\d+\.jsonl(\.zstd)?$/.test(e.name)) files.push(f)
  }
}
walk(root)
const realLedgers = new Map()
for (const file of files) {
  const raw = fs.readFileSync(file)
  const text = file.endsWith('.zstd') ? zlib.zstdDecompressSync(raw).toString('utf8') : raw.toString('utf8')
  const events = []
  for (const line of text.split('\n')) if (line) { try { events.push(JSON.parse(line)) } catch {} }
  const header = events.find((e) => e.type === 'session')
  const id = header?.id || path.basename(path.dirname(file))
  const l = createLedger(header, priceBook)
  for (const ev of events) if (ev.type !== 'session') applyEvent(l, ev)
  realLedgers.set(id, l)
}
const realNow = Date.now()
const realAll = buildSnapshot(realLedgers, { now: realNow, range: 'all', pricing: pricingMeta() })
check('real corpus has usage', realAll.stats.requests > 1000)
eq('real all cost = bucket sum', Object.values(realAll.stats.costByBucket).reduce((a, b) => a + b, 0), realAll.stats.costNano)
eq('real all peak+offpeak = total', realAll.stats.peakCostNano + realAll.stats.offPeakCostNano, realAll.stats.costNano)
eq('real all sessions sum = stats tokens', realAll.sessions.reduce((s, x) => s + x.tokens.totalTokens, 0), realAll.stats.tokens.totalTokens)
eq('real all sessions sum = stats cost', realAll.sessions.reduce((s, x) => s + x.costNano, 0), realAll.stats.costNano)
eq('real model sum tokens', realAll.models.reduce((s, x) => s + x.tokens.totalTokens, 0), realAll.stats.tokens.totalTokens)
eq('real model sum cost', realAll.models.reduce((s, x) => s + x.costNano, 0), realAll.stats.costNano)
eq('real workspace sum cost', realAll.workspaces.reduce((s, x) => s + x.costNano, 0), realAll.stats.costNano)
eq('real origin sum cost', realAll.origins.reduce((s, x) => s + x.costNano, 0), realAll.stats.costNano)
eq('real day sum tokens', realAll.days.reduce((s, x) => s + x.tokens, 0), realAll.stats.tokens.totalTokens)
eq('real day sum requests', realAll.days.reduce((s, x) => s + x.requests, 0), realAll.stats.requests)
eq('real heat sum tokens', realAll.heatmap.tokens.reduce((a, b) => a + b, 0), realAll.stats.tokens.totalTokens)
eq('real heat sum cost', realAll.heatmap.costNano.reduce((a, b) => a + b, 0), realAll.stats.costNano)
eq('real all turns <= requests', realAll.stats.turns <= realAll.stats.requests, true)
eq('real all recorded sessions', realAll.stats.sessions, realAll.sessions.length)
eq('real all days length matches calendar span', realAll.days.length, Math.round((Date.parse(realAll.range.endDate + 'T00:00:00Z') - Date.parse(realAll.range.startDate + 'T00:00:00Z')) / 86400000) + 1)
eq('real scanned sessions', realAll.scannedSessions, files.length)
check('real active days <= days length', realAll.stats.activeDays <= realAll.days.length)
check('real dates are ascending', realAll.days.every((d, i) => i === 0 || realAll.days[i - 1].date < d.date))
const realWeek = buildSnapshot(realLedgers, { now: realNow, range: '7d', pricing: pricingMeta() })
const realMonth = buildSnapshot(realLedgers, { now: realNow, range: '30d', pricing: pricingMeta() })
const realToday = buildSnapshot(realLedgers, { now: realNow, range: 'today', pricing: pricingMeta() })
const real24h = buildSnapshot(realLedgers, { now: realNow, range: '24h', pricing: pricingMeta() })
eq('real 7d days length', realWeek.days.length, 7)
eq('real 30d days length', realMonth.days.length, 30)
eq('real today days length', realToday.days.length, realToday.stats.requests > 0 ? 1 : 0)
eq('real 24h range id', real24h.range.id, '24h')
eq('real 24h window length', real24h.range.endAt - real24h.range.startAt, 24 * 60 * 60 * 1000)
eq('real 24h minutes sum tokens', real24h.minutes.reduce((s, m) => s + m.tokens, 0), real24h.stats.tokens.totalTokens)
check('real today cost <= 24h cost <= 7d cost', realToday.stats.costNano <= real24h.stats.costNano && real24h.stats.costNano <= realWeek.stats.costNano)
check('real today requests <= 24h requests <= 7d requests', realToday.stats.requests <= real24h.stats.requests && real24h.stats.requests <= realWeek.stats.requests)
check('real today cost <= 7d cost <= 30d cost <= all cost', realToday.stats.costNano <= realWeek.stats.costNano && realWeek.stats.costNano <= realMonth.stats.costNano && realMonth.stats.costNano <= realAll.stats.costNano)
check('real today requests <= 7d requests <= 30d requests <= all', realToday.stats.requests <= realWeek.stats.requests && realWeek.stats.requests <= realMonth.stats.requests && realMonth.stats.requests <= realAll.stats.requests)
eq('real 7d sums', realWeek.sessions.reduce((s, x) => s + x.costNano, 0), realWeek.stats.costNano)
eq('real 30d sums', realMonth.sessions.reduce((s, x) => s + x.costNano, 0), realMonth.stats.costNano)
eq('real today sums', realToday.sessions.reduce((s, x) => s + x.costNano, 0), realToday.stats.costNano)

console.log(`synthetic + real ledger checks: ${checks - failures}/${checks} passed`)
console.log(`real corpus: ${realAll.scannedSessions} logs, ${realAll.stats.sessions} with usage, ${realAll.stats.requests} calls, ${realAll.stats.tokens.totalTokens} tokens, CNY ${(realAll.stats.costNano / 1e9).toFixed(2)}, saved CNY ${(realAll.stats.savedNano / 1e9).toFixed(2)}`)
console.log(`range cost CNY: today ${(realToday.stats.costNano / 1e9).toFixed(2)}, 24h ${(real24h.stats.costNano / 1e9).toFixed(2)}, 7d ${(realWeek.stats.costNano / 1e9).toFixed(2)}, 30d ${(realMonth.stats.costNano / 1e9).toFixed(2)}, all ${(realAll.stats.costNano / 1e9).toFixed(2)}`)
if (failures > 0) { console.log('FAILURES', failures); process.exit(1) }
console.log('LEDGER TESTS PASSED')
