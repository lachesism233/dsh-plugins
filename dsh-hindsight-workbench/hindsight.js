/**
 * Hindsight configuration resolution and read-only HTTP client for the
 * DSH Hindsight Workbench Host module.
 *
 * This module only reads the selected config file and invokes read-only git
 * commands through the injected `runGit` function. It never logs config values.
 */
import { execFile } from 'node:child_process'
import { readFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'

export const DEFAULT_BANK_ID_TEMPLATE = 'coding-agent::{gitProject}'

export class HindsightError extends Error {
  constructor(code, message, details = {}) {
    super(message)
    this.name = 'HindsightError'
    this.code = code
    const safeDetails = details && typeof details === 'object' && !Array.isArray(details)
      ? { ...details }
      : {}
    this.details = safeDetails
    if (Object.prototype.hasOwnProperty.call(safeDetails, 'status') && safeDetails.status !== undefined) {
      this.status = safeDetails.status
    }
  }
}

const CLOUD_API_URL = 'https://api.hindsight.ai'
const DEFAULT_DAEMON_PORT = 9077
const REFLECT_DEFAULT_TIMEOUT_MS = 60000
const DEFAULT_TIMEOUT_MS = 15000
const MAX_WORKSPACE_LENGTH = 4096
const MAX_HTTP_SNIPPET_LENGTH = 300
const ABORTED = Symbol('aborted')

const ENV_KEYS = {
  serverMode: 'HINDSIGHT_SERVER_MODE',
  apiUrl: 'HINDSIGHT_API_URL',
  apiPort: 'HINDSIGHT_API_PORT',
  bankId: 'HINDSIGHT_BANK_ID',
  dynamicBankId: 'HINDSIGHT_DYNAMIC_BANK_ID',
  bankIdTemplate: 'HINDSIGHT_BANK_ID_TEMPLATE',
  optInOnly: 'HINDSIGHT_OPT_IN_ONLY',
  optInPaths: 'HINDSIGHT_OPT_IN_PATHS',
  requireGitRepo: 'HINDSIGHT_REQUIRE_GIT_REPO',
  resolveWorktrees: 'HINDSIGHT_RESOLVE_WORKTREES',
  disabled: 'HINDSIGHT_DISABLED',
}

const BOOLEAN_ENV_KEYS = new Set([
  'dynamicBankId',
  'optInOnly',
  'requireGitRepo',
  'resolveWorktrees',
  'disabled',
])

function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function hasOwn(object, key) {
  return Boolean(object && typeof object === 'object' && Object.prototype.hasOwnProperty.call(object, key))
}

function setOwn(object, key, value) {
  Object.defineProperty(object, key, {
    value,
    enumerable: true,
    configurable: true,
    writable: true,
  })
}

function nonEmptyString(value) {
  if (typeof value !== 'string') return undefined
  const trimmed = value.trim()
  return trimmed === '' ? undefined : trimmed
}

function stripTrailingSlashes(value) {
  return value.replace(/\/+$/, '')
}

function parseBoolean(value) {
  if (typeof value === 'boolean') return value
  if (typeof value === 'number') {
    if (value === 1) return true
    if (value === 0) return false
    return undefined
  }
  if (typeof value !== 'string') return undefined
  const normalized = value.trim().toLowerCase()
  if (['1', 'true', 'yes', 'on'].includes(normalized)) return true
  if (['0', 'false', 'no', 'off'].includes(normalized)) return false
  return undefined
}

function parsePort(value) {
  if (typeof value === 'number') {
    return Number.isInteger(value) && value >= 1 && value <= 65535 ? value : undefined
  }
  if (typeof value === 'string') {
    const trimmed = value.trim()
    if (!/^\d+$/.test(trimmed)) return undefined
    const parsed = Number(trimmed)
    return Number.isInteger(parsed) && parsed >= 1 && parsed <= 65535 ? parsed : undefined
  }
  return undefined
}

function normalizeServerModeStrict(value) {
  if (typeof value !== 'string') return null
  const normalized = value.trim().toLowerCase()
  if (normalized === 'cloud') return 'cloud'
  if (normalized === 'daemon') return 'daemon'
  if (normalized === 'self-hosted' || normalized === 'self_hosted' || normalized === 'selfhosted') {
    return 'self-hosted'
  }
  return null
}

function normalizeServerMode(value) {
  return normalizeServerModeStrict(value) ?? 'cloud'
}

function expandHome(value, home) {
  if (typeof value !== 'string') return value
  if (value === '~') return home
  if (value.startsWith('~/') || value.startsWith('~\\')) return path.join(home, value.slice(2))
  return value
}

function normalizeWorkspace(workspace) {
  if (workspace === undefined || workspace === null) return null
  if (typeof workspace !== 'string' || workspace.trim() === '' || workspace.includes('\0') || workspace.length > MAX_WORKSPACE_LENGTH) {
    throw new HindsightError('invalid-workspace', 'Workspace path is invalid.', { reason: 'invalid' })
  }
  let resolved
  try {
    resolved = path.resolve(workspace)
  } catch {
    throw new HindsightError('invalid-workspace', 'Workspace path is invalid.', { reason: 'invalid' })
  }
  if (resolved.length > MAX_WORKSPACE_LENGTH) {
    throw new HindsightError('invalid-workspace', 'Workspace path is invalid.', { reason: 'too-long' })
  }
  return resolved
}

function canonicalMatchPath(value, home) {
  const expanded = expandHome(value, home)
  const resolved = path.resolve(expanded)
  const parsed = path.parse(resolved)
  let normalized = resolved
  if (normalized.length > parsed.root.length) normalized = normalized.replace(/[\\/]+$/, '')
  if (process.platform === 'win32') normalized = normalized.toLowerCase()
  return normalized
}

function isPathWithin(candidate, prefix, home) {
  try {
    const target = canonicalMatchPath(candidate, home)
    const base = canonicalMatchPath(prefix, home)
    if (target === base) return true
    const withSeparator = base.endsWith(path.sep) ? base : base + path.sep
    return target.startsWith(withSeparator)
  } catch {
    return false
  }
}

function findLongestPrefix(entries, workspace, home) {
  if (!workspace || !isRecord(entries)) return null
  const target = canonicalMatchPath(workspace, home)
  let best = null
  for (const [prefix, value] of Object.entries(entries)) {
    if (typeof prefix !== 'string' || prefix.trim() === '') continue
    let canonical
    try {
      canonical = canonicalMatchPath(prefix, home)
    } catch {
      continue
    }
    if (target !== canonical && !target.startsWith(canonical.endsWith(path.sep) ? canonical : canonical + path.sep)) continue
    // A later entry wins a tie after top-level + harness maps are merged.
    if (!best || canonical.length >= best.length) best = { length: canonical.length, value }
  }
  return best
}

function findPrefixInDirectories(entries, directories, home) {
  for (const directory of directories) {
    const match = findLongestPrefix(entries, directory, home)
    if (match) return match
  }
  return null
}

function sameDirectory(left, right, home) {
  try {
    return canonicalMatchPath(left, home) === canonicalMatchPath(right, home)
  } catch {
    return false
  }
}

function normalizePathList(value) {
  if (Array.isArray(value)) {
    return value
      .filter((entry) => typeof entry === 'string' && entry.trim() !== '')
      .map((entry) => entry.trim())
  }
  if (typeof value === 'string') {
    return value.split(',').map((entry) => entry.trim()).filter(Boolean)
  }
  return []
}

function firstValue(layers, key) {
  for (const layer of layers) {
    if (!isRecord(layer) || !hasOwn(layer, key)) continue
    const value = layer[key]
    if (value !== undefined && value !== null) return value
  }
  return undefined
}

function setHeader(headers, name, value) {
  const lower = name.toLowerCase()
  for (const existing of Object.keys(headers)) {
    if (existing.toLowerCase() === lower) delete headers[existing]
  }
  setOwn(headers, name, value)
}

function mergeHeaders(...sources) {
  const headers = {}
  for (const source of sources) {
    if (!isRecord(source)) continue
    for (const [name, value] of Object.entries(source)) {
      if (!name || typeof value !== 'string') continue
      setHeader(headers, name, value)
    }
  }
  return headers
}

function mergeFlatMaps(...sources) {
  const merged = {}
  for (const source of sources) {
    if (!isRecord(source)) continue
    for (const [key, value] of Object.entries(source)) setOwn(merged, key, value)
  }
  return merged
}

function mergeSectionMaps(...sources) {
  const merged = {}
  for (const source of sources) {
    if (!isRecord(source)) continue
    for (const [key, section] of Object.entries(source)) {
      if (!isRecord(section)) {
        setOwn(merged, key, section)
        continue
      }
      const existing = hasOwn(merged, key) && isRecord(merged[key]) ? merged[key] : {}
      const next = {}
      for (const [field, value] of Object.entries(existing)) setOwn(next, field, value)
      for (const [field, value] of Object.entries(section)) {
        if (field === 'apiHeaders' && isRecord(value)) {
          setOwn(next, field, mergeHeaders(existing.apiHeaders, value))
        } else {
          setOwn(next, field, value)
        }
      }
      setOwn(merged, key, next)
    }
  }
  return merged
}

function recordsOnly(mapping) {
  const out = {}
  if (!isRecord(mapping)) return out
  for (const [key, value] of Object.entries(mapping)) {
    if (isRecord(value)) setOwn(out, key, value)
  }
  return out
}

function nonEmptyMap(mapping) {
  const out = {}
  if (!isRecord(mapping)) return out
  for (const [key, value] of Object.entries(mapping)) {
    const bank = nonEmptyString(value)
    if (bank !== undefined) setOwn(out, key, bank)
  }
  return out
}

function resolveEnvBaseToken(env) {
  const envName = nonEmptyString(env.HINDSIGHT_API_TOKEN_ENV)
  if (envName !== undefined) {
    const named = nonEmptyString(env[envName])
    if (named !== undefined) return named
  }
  return nonEmptyString(env.HINDSIGHT_API_TOKEN) ?? null
}

function applyTokenLayer(current, layer, env) {
  if (!isRecord(layer)) return current
  const token = nonEmptyString(layer.apiToken)
  if (token !== undefined) return token
  const tokenEnv = nonEmptyString(layer.apiTokenEnv)
  if (tokenEnv !== undefined) {
    const named = nonEmptyString(env[tokenEnv])
    if (named !== undefined) return named
  }
  // A more specific apiTokenEnv whose variable is missing/blank falls back to
  // the token that would have been effective without that field.
  return current
}

function normalizeApiUrl(raw, warnings) {
  const value = nonEmptyString(raw)
  if (value === undefined) return undefined
  let parsed
  try {
    parsed = new URL(value)
  } catch {
    // Never echo the URL: it may contain credentials or secret query values.
    throw new HindsightError('config-invalid', 'Hindsight apiUrl is not a valid URL.', { reason: 'invalid-api-url' })
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new HindsightError('config-invalid', 'Hindsight apiUrl must use http or https.', { reason: 'invalid-api-url' })
  }
  if (parsed.username || parsed.password) {
    parsed.username = ''
    parsed.password = ''
    warnings.push('Hindsight apiUrl contained userinfo; it was removed.')
  }
  if (parsed.search || parsed.hash) {
    parsed.search = ''
    parsed.hash = ''
    warnings.push('Hindsight apiUrl contained a query string or fragment; it was removed.')
  }
  return stripTrailingSlashes(parsed.toString())
}

function readEnvLayer(env) {
  const layer = {}
  for (const [key, envName] of Object.entries(ENV_KEYS)) {
    const raw = env[envName]
    if (typeof raw !== 'string' || raw.trim() === '') continue
    if (BOOLEAN_ENV_KEYS.has(key)) {
      const parsed = parseBoolean(raw)
      if (parsed !== undefined) layer[key] = parsed
    } else if (key === 'apiPort') {
      const parsed = parsePort(raw)
      if (parsed !== undefined) layer[key] = parsed
    } else if (key === 'optInPaths') {
      const paths = normalizePathList(raw)
      if (paths.length > 0) layer[key] = paths
    } else {
      layer[key] = raw.trim()
    }
  }
  return layer
}

function loadConfigFile(configPath) {
  let raw
  try {
    raw = readFileSync(configPath, 'utf8')
  } catch (error) {
    if (error && (error.code === 'ENOENT' || error.code === 'ENOTDIR')) {
      return { exists: false, config: {} }
    }
    throw new HindsightError('config-invalid', 'Hindsight config file could not be read.', {
      configPath,
      reason: typeof error?.code === 'string' ? error.code : 'read-error',
    })
  }
  if (raw.charCodeAt(0) === 0xFEFF) raw = raw.slice(1)
  let parsed
  try {
    parsed = JSON.parse(raw)
  } catch {
    // Never include the parser error or file contents: the file may hold a token.
    throw new HindsightError('config-invalid', 'Hindsight config is not valid JSON.', { configPath })
  }
  if (!isRecord(parsed)) {
    throw new HindsightError('config-invalid', 'Hindsight config must be a JSON object.', { configPath })
  }
  return { exists: true, config: parsed }
}

function defaultRunGit(args, cwd) {
  return new Promise((resolve, reject) => {
    execFile(
      'git',
      args,
      { cwd, timeout: 4000, windowsHide: true, maxBuffer: 256 * 1024 },
      (error, stdout, stderr) => {
        if (error) {
          if (error && typeof error === 'object') {
            try {
              if (error.stderr === undefined || error.stderr === null) error.stderr = stderr
              if (error.stdout === undefined || error.stdout === null) error.stdout = stdout
            } catch {
              // Classification falls back to message/code if the error is frozen.
            }
          }
          reject(error)
          return
        }
        resolve(typeof stdout === 'string' ? stdout : String(stdout ?? ''))
      },
    )
  })
}

function parseOriginRemote(value) {
  if (typeof value !== 'string') return null
  const raw = value.trim()
  if (!raw) return null

  let cleaned
  let pathPart
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(raw)) {
    let url
    try {
      url = new URL(raw)
    } catch {
      return null
    }
    if (url.protocol === 'file:') return null
    pathPart = stripTrailingSlashes(url.pathname)
    // protocol + host omit userinfo; search and hash are intentionally dropped.
    cleaned = `${url.protocol}//${url.host}${pathPart}`
  } else {
    // Local drive paths and plain filesystem paths are not remotes.
    if (/^[a-zA-Z]:[\\/]/.test(raw) || raw.startsWith('/') || raw.startsWith('./') || raw.startsWith('.\\')) return null
    const withoutQuery = raw.replace(/[?#].*$/, '')
    const scp = /^(?:[^@/\\]+@)?([^:/\\]+):(.+)$/.exec(withoutQuery)
    if (!scp) return null
    pathPart = stripTrailingSlashes(scp[2].replace(/\\/g, '/'))
    // The scp-like form is normalized to host:path without the userinfo.
    cleaned = `${scp[1]}:${pathPart}`
  }

  const parts = pathPart.replace(/^\/+/, '').split('/').filter(Boolean)
  if (parts.length < 2) return null
  const repo = parts[parts.length - 1].replace(/\.git$/i, '')
  if (!repo) return null
  const owner = parts[0]
  return { owner, fullName: `${owner}/${repo}`, url: cleaned }
}

function classifyGitFailure(error) {
  if (!error) return 'unknown'
  const code = error.code
  if (
    code === 'ENOENT'
    || code === 'EACCES'
    || code === 'EPERM'
    || code === 'ETIMEDOUT'
    || code === 'EINVAL'
    || error.killed
    || error.signal
  ) {
    return 'unknown'
  }
  let stderr = ''
  let stdout = ''
  try {
    if (typeof error.stderr === 'string') stderr = error.stderr
    else if (error.stderr !== undefined && error.stderr !== null) stderr = String(error.stderr)
    if (typeof error.stdout === 'string') stdout = error.stdout
    else if (error.stdout !== undefined && error.stdout !== null) stdout = String(error.stdout)
  } catch {
    stderr = ''
    stdout = ''
  }
  let message = ''
  try {
    message = typeof error.message === 'string' ? error.message : String(error)
  } catch {
    message = ''
  }
  const text = `${stderr}\n${stdout}\n${message}`
  return /not a git (?:repository|repo)\b/i.test(text) ? 'not-repo' : 'unknown'
}

function createGitTools(workspace, runGit) {
  let commonPromise
  let originPromise

  async function invoke(args) {
    if (!workspace) return { ok: false, error: null }
    try {
      const output = await runGit(args, workspace)
      return { ok: true, output: typeof output === 'string' ? output : String(output ?? '') }
    } catch (error) {
      return { ok: false, error }
    }
  }

  function common() {
    if (!commonPromise) {
      commonPromise = (async () => {
        const result = await invoke(['rev-parse', '--git-common-dir'])
        if (!result.ok) {
          return { status: classifyGitFailure(result.error), ok: false, project: null, mainRoot: null }
        }
        const raw = result.output.trim()
        if (!raw) return { status: 'unknown', ok: false, project: null, mainRoot: null }
        try {
          const commonDir = path.resolve(workspace, raw)
          let name = path.basename(commonDir)
          let mainRoot = workspace
          if (name.toLowerCase() === '.git') {
            mainRoot = path.dirname(commonDir)
            name = path.basename(mainRoot)
          }
          name = name.normalize('NFC')
          mainRoot = path.resolve(mainRoot)
          return { status: 'repo', ok: true, project: name || null, mainRoot }
        } catch {
          return { status: 'unknown', ok: false, project: null, mainRoot: null }
        }
      })()
    }
    return commonPromise
  }

  function origin() {
    if (!originPromise) {
      originPromise = (async () => {
        const result = await invoke(['config', '--get', 'remote.origin.url'])
        if (!result.ok) return null
        try {
          return parseOriginRemote(result.output)
        } catch {
          return null
        }
      })()
    }
    return originPromise
  }

  return { common, origin }
}

async function expandBankTemplate(template, { workspace, env, git }) {
  const project = path.basename(workspace).normalize('NFC') || 'unknown'
  const channel = nonEmptyString(env.HINDSIGHT_CHANNEL_ID) ?? 'unknown'
  const user = nonEmptyString(env.HINDSIGHT_USER_ID) ?? 'unknown'

  async function resolvePlaceholder(name) {
    switch (name) {
      case 'project':
        return project
      case 'harness':
        return 'dsh'
      case 'gitProject': {
        const probe = await git.common()
        return probe.ok && probe.project ? probe.project : project
      }
      case 'gitOwner': {
        const origin = await git.origin()
        return origin?.owner ?? 'unknown'
      }
      case 'gitRepoFullName': {
        const origin = await git.origin()
        return origin?.fullName ?? 'unknown'
      }
      case 'repoUrl': {
        const origin = await git.origin()
        return origin?.url ?? 'unknown'
      }
      case 'channel':
        return channel
      case 'user':
        return user
      default:
        return 'unknown'
    }
  }

  const pattern = /\{([^{}]*)\}/g
  let output = ''
  let lastIndex = 0
  let match
  while ((match = pattern.exec(template)) !== null) {
    output += template.slice(lastIndex, match.index)
    let value = 'unknown'
    try {
      value = await resolvePlaceholder(match[1])
    } catch {
      value = 'unknown'
    }
    if (value === undefined || value === null || value === '') value = 'unknown'
    // Every value is one bank-id segment, so any slash in it becomes a colon.
    output += String(value).replaceAll('/', ':')
    lastIndex = match.index + match[0].length
  }
  output += template.slice(lastIndex)
  return output
}

function applyConnectionOverride(connection, section, env) {
  const mode = normalizeServerModeStrict(section.serverMode)
  if (mode !== null) connection.serverMode = mode

  if (typeof section.apiUrl === 'string') {
    const value = section.apiUrl.trim()
    if (value !== '') connection.apiUrlExplicit = value
  }

  const port = parsePort(section.apiPort)
  if (port !== undefined) connection.apiPort = port

  connection.apiToken = applyTokenLayer(connection.apiToken, section, env)

  if (isRecord(section.apiHeaders)) {
    connection.apiHeaders = mergeHeaders(connection.apiHeaders, section.apiHeaders)
  }
}

/**
 * Resolve the effective, read-only Hindsight connection and bank context.
 *
 * Invalid workspace values throw HindsightError('invalid-workspace'); a missing
 * config file is not an error. The returned object may contain a live token and
 * is intended for the Host only.
 */
export async function resolveHindsightContext(options = {}) {
  const opts = isRecord(options) ? options : {}
  const env = opts.env === undefined ? process.env : isRecord(opts.env) ? opts.env : {}
  const homeInput = typeof opts.home === 'string' && opts.home.trim() !== '' ? opts.home : os.homedir()
  const home = path.resolve(homeInput)
  const workspace = normalizeWorkspace(opts.workspace)
  const runGit = typeof opts.runGit === 'function' ? opts.runGit : defaultRunGit

  const configCandidate = nonEmptyString(opts.configPath)
    ?? nonEmptyString(env.HINDSIGHT_CONFIG)
    ?? path.join(home, '.hindsight', 'coding-agent.json')
  const configPath = path.resolve(expandHome(configCandidate, home))
  const { exists: configExists, config: rawConfig } = loadConfigFile(configPath)

  const topConfig = rawConfig
  const harnessConfig = isRecord(rawConfig.harnesses) && isRecord(rawConfig.harnesses.dsh)
    ? rawConfig.harnesses.dsh
    : {}
  const envLayer = readEnvLayer(env)
  const layers = [harnessConfig, topConfig, envLayer]

  const serverMode = normalizeServerMode(firstValue(layers, 'serverMode'))
  const apiUrlRaw = nonEmptyString(firstValue(layers, 'apiUrl'))
  const apiPort = parsePort(firstValue(layers, 'apiPort')) ?? DEFAULT_DAEMON_PORT
  const explicitBankId = nonEmptyString(firstValue(layers, 'bankId'))
  const dynamicBankId = parseBoolean(firstValue(layers, 'dynamicBankId'))
  const template = nonEmptyString(firstValue(layers, 'bankIdTemplate')) ?? DEFAULT_BANK_ID_TEMPLATE
  const optInOnly = parseBoolean(firstValue(layers, 'optInOnly')) === true
  const optInPaths = normalizePathList(firstValue(layers, 'optInPaths'))
  const requireGitRepo = parseBoolean(firstValue(layers, 'requireGitRepo')) === true
  const resolveWorktrees = parseBoolean(firstValue(layers, 'resolveWorktrees')) !== false
  const globallyDisabled = parseBoolean(firstValue(layers, 'disabled')) === true

  const mapPathToBank = nonEmptyMap(mergeFlatMaps(topConfig.mapPathToBank, harnessConfig.mapPathToBank))
  const pathsConfig = mergeSectionMaps(topConfig.paths, harnessConfig.paths)
  const banksConfig = mergeSectionMaps(topConfig.banks, harnessConfig.banks)
  const configuredHeaders = mergeHeaders(topConfig.apiHeaders, harnessConfig.apiHeaders)

  // Resolve token fields from least to most specific. A missing/blank
  // apiTokenEnv falls back to the token effective before that layer.
  let currentToken = resolveEnvBaseToken(env)
  currentToken = applyTokenLayer(currentToken, topConfig, env)
  currentToken = applyTokenLayer(currentToken, harnessConfig, env)

  const git = createGitTools(workspace, runGit)
  const pathEntries = recordsOnly(pathsConfig)
  const needsWorktreeLookup = resolveWorktrees && workspace !== null && (
    Object.keys(mapPathToBank).length > 0
    || Object.keys(pathEntries).length > 0
    || (optInOnly && optInPaths.length > 0)
    || requireGitRepo
  )
  const matchDirectories = []
  if (needsWorktreeLookup) {
    const probe = await git.common()
    if (probe.status === 'repo' && probe.mainRoot) matchDirectories.push(probe.mainRoot)
  }
  if (workspace && !matchDirectories.some((directory) => sameDirectory(directory, workspace, home))) {
    matchDirectories.push(workspace)
  }

  // Path-based matching checks the workspace first, then the main checkout
  // root of a linked worktree (when resolveWorktrees allows it).
  let mappedHit = false
  let bankId = null
  let bankSource = 'none'
  const mapped = findPrefixInDirectories(mapPathToBank, matchDirectories, home)
  if (mapped) {
    mappedHit = true
    bankId = mapped.value
    bankSource = 'mapPathToBank'
  }
  if (!mappedHit) {
    const useDynamic = dynamicBankId === true
      ? true
      : dynamicBankId === false
        ? false
        : explicitBankId === undefined
    if (useDynamic && workspace) {
      bankId = await expandBankTemplate(template, { workspace, env, git })
      bankSource = 'template'
    } else if (explicitBankId !== undefined) {
      bankId = explicitBankId
      bankSource = 'bankId'
    }
  }

  // `banks.<resolvedBankId>` is selected once by the id resolved above; a
  // rename target is literal and the target's own section is not consulted.
  let bankRuleDisabled = false
  let bankRule = null
  if (bankId !== null && hasOwn(banksConfig, bankId) && isRecord(banksConfig[bankId])) {
    bankRule = banksConfig[bankId]
    if (parseBoolean(bankRule.disabled) === true) bankRuleDisabled = true
    if (typeof bankRule.bank === 'string' && bankRule.bank.trim() !== '') bankId = bankRule.bank
  }

  const connection = {
    serverMode,
    apiUrlExplicit: apiUrlRaw,
    apiPort,
    apiToken: currentToken,
    apiHeaders: configuredHeaders,
  }

  const pathSection = findPrefixInDirectories(pathEntries, matchDirectories, home)
  if (pathSection) applyConnectionOverride(connection, pathSection.value, env)
  // Per-bank connection settings win over paths, using the rule selected by
  // the pre-rename id; the rename target's own section is never consulted.
  if (bankRule) applyConnectionOverride(connection, bankRule, env)

  const apiToken = connection.apiToken
  const warnings = []
  let apiUrl
  if (connection.serverMode === 'daemon') {
    const candidate = connection.apiUrlExplicit ?? `http://127.0.0.1:${connection.apiPort}`
    apiUrl = normalizeApiUrl(candidate, warnings)
  } else if (connection.serverMode === 'cloud') {
    apiUrl = normalizeApiUrl(connection.apiUrlExplicit ?? CLOUD_API_URL, warnings)
  } else if (connection.apiUrlExplicit !== undefined) {
    apiUrl = normalizeApiUrl(connection.apiUrlExplicit, warnings)
  } else {
    apiUrl = CLOUD_API_URL
    warnings.push('Hindsight serverMode is "self-hosted" but apiUrl is not configured; falling back to https://api.hindsight.ai.')
  }
  if (!apiUrl) apiUrl = CLOUD_API_URL

  let disabled = false
  let disabledReason = null
  const optedIn = mappedHit || matchDirectories.some((directory) => (
    optInPaths.some((prefix) => isPathWithin(directory, prefix, home))
  ))
  if (globallyDisabled || bankRuleDisabled) {
    disabled = true
    disabledReason = 'disabled'
  } else if (optInOnly && !optedIn) {
    disabled = true
    disabledReason = 'opt-in-only'
  } else if (requireGitRepo && !mappedHit) {
    const probe = workspace ? await git.common() : { status: 'not-repo' }
    if (probe.status === 'not-repo') {
      disabled = true
      disabledReason = 'not-git-repo'
    }
  }
  if (!disabled && connection.serverMode === 'cloud' && !apiToken) {
    disabled = true
    disabledReason = 'missing-token'
  }

  return {
    configPath,
    configExists,
    workspace,
    serverMode: connection.serverMode,
    apiUrl,
    apiToken,
    apiHeaders: connection.apiHeaders,
    bankId,
    bankSource,
    disabled,
    disabledReason,
    warnings,
  }
}

function normalizeTimeout(value, fallback) {
  const parsed = typeof value === 'number' ? value : Number(value)
  if (!Number.isFinite(parsed) || parsed <= 0) return fallback
  return Math.min(2147483647, Math.max(1, Math.floor(parsed)))
}

function clampInteger(value, fallback, min, max) {
  if (value === undefined || value === null || value === '') return fallback
  const parsed = Number(value)
  if (!Number.isFinite(parsed)) return fallback
  return Math.min(max, Math.max(min, Math.trunc(parsed)))
}

function integerOrDefault(value, fallback) {
  if (value === undefined || value === null || value === '') return fallback
  const parsed = Number(value)
  return Number.isFinite(parsed) ? Math.trunc(parsed) : fallback
}

function nonNegativeInteger(value, fallback = 0) {
  if (value === undefined || value === null || value === '') return fallback
  const parsed = Number(value)
  if (!Number.isFinite(parsed)) return fallback
  return Math.max(0, Math.trunc(parsed))
}

function redactHttpText(text, token) {
  let output = typeof text === 'string' ? text : String(text ?? '')
  if (token) {
    output = output.split(token).join('[redacted]')
    let encoded
    try {
      encoded = encodeURIComponent(token)
    } catch {
      encoded = undefined
    }
    if (encoded && encoded !== token) output = output.split(encoded).join('[redacted]')
  }
  return output.replace(/\s+/g, ' ').trim().slice(0, MAX_HTTP_SNIPPET_LENGTH)
}

export function createHindsightClient({
  apiUrl,
  apiToken,
  apiHeaders = {},
  fetchImpl = globalThis.fetch,
  timeoutMs = DEFAULT_TIMEOUT_MS,
} = {}) {
  const baseUrl = typeof apiUrl === 'string' ? stripTrailingSlashes(apiUrl.trim()) : ''
  const token = nonEmptyString(apiToken) ?? ''
  const staticHeaders = mergeHeaders(apiHeaders)
  const configuredTimeoutMs = normalizeTimeout(timeoutMs, DEFAULT_TIMEOUT_MS)
  const requestFetch = typeof fetchImpl === 'function' ? fetchImpl : null

  async function request(method, pathname, options = {}, fallbackTimeoutMs = configuredTimeoutMs) {
    const optionsRecord = isRecord(options) ? options : {}
    const effectiveTimeoutMs = normalizeTimeout(optionsRecord.timeoutMs, fallbackTimeoutMs)
    const headers = mergeHeaders({ Accept: 'application/json' }, staticHeaders)
    const body = Object.prototype.hasOwnProperty.call(optionsRecord, 'body') ? optionsRecord.body : undefined
    if (body !== undefined) setHeader(headers, 'Content-Type', 'application/json')
    if (token) setHeader(headers, 'Authorization', `Bearer ${token}`)

    if (!requestFetch) {
      throw new HindsightError('network', 'Hindsight request failed due to a network error.')
    }

    const callerSignal = optionsRecord.signal
    const controller = new AbortController()
    let abortReason = null
    let resolveAborted
    const abortedPromise = new Promise((resolve) => { resolveAborted = resolve })
    let timer = null
    let onCallerAbort = null

    const triggerAbort = (reason) => {
      if (abortReason !== null) return
      abortReason = reason
      try {
        controller.abort()
      } catch {
        // Ignore an abort implementation failure; the race below still rejects.
      }
      resolveAborted(ABORTED)
    }

    if (callerSignal?.aborted) {
      triggerAbort('aborted')
    } else if (callerSignal && typeof callerSignal.addEventListener === 'function') {
      onCallerAbort = () => triggerAbort('aborted')
      callerSignal.addEventListener('abort', onCallerAbort, { once: true })
    }
    if (abortReason === null) timer = setTimeout(() => triggerAbort('timeout'), effectiveTimeoutMs)

    const abortError = () => {
      if (abortReason === 'timeout') {
        return new HindsightError('timeout', `Hindsight request timed out after ${effectiveTimeoutMs}ms.`, { timeoutMs: effectiveTimeoutMs })
      }
      return new HindsightError('aborted', 'Hindsight request was aborted.')
    }

    const raceWithAbort = async (promise) => {
      promise.catch(() => {})
      const result = await Promise.race([promise, abortedPromise])
      if (result === ABORTED || abortReason !== null) throw abortError()
      return result
    }

    try {
      if (abortReason !== null) throw abortError()
      const url = `${baseUrl}${pathname}`
      const init = { method, headers, signal: controller.signal, redirect: 'error' }
      if (body !== undefined) init.body = JSON.stringify(body)

      let response
      try {
        response = await raceWithAbort(Promise.resolve().then(() => requestFetch(url, init)))
      } catch (error) {
        if (abortReason !== null) throw abortError()
        if (error instanceof HindsightError) throw error
        throw new HindsightError('network', 'Hindsight request failed due to a network error.')
      }
      if (!response || (typeof response !== 'object' && typeof response !== 'function')) {
        throw new HindsightError('network', 'Hindsight request failed due to a network error.')
      }

      const status = Number(response.status)
      const hasStatus = Number.isFinite(status)
      const ok = hasStatus ? status >= 200 && status < 300 : Boolean(response.ok)
      if (!ok) {
        const httpStatus = hasStatus ? status : 0
        let rawText = ''
        try {
          if (typeof response.text === 'function') {
            const value = await raceWithAbort(Promise.resolve().then(() => response.text()))
            rawText = typeof value === 'string' ? value : String(value ?? '')
          } else if (typeof response.json === 'function') {
            const value = await raceWithAbort(Promise.resolve().then(() => response.json()))
            try {
              rawText = typeof value === 'string' ? value : JSON.stringify(value ?? '')
            } catch {
              rawText = ''
            }
          }
        } catch (error) {
          if (abortReason !== null) throw abortError()
          if (error instanceof HindsightError) throw error
        }
        const snippet = redactHttpText(rawText, token)
        const message = snippet
          ? `Hindsight request failed with HTTP ${httpStatus}: ${snippet}`
          : `Hindsight request failed with HTTP ${httpStatus}.`
        throw new HindsightError('http', message, { status: httpStatus })
      }

      try {
        if (typeof response.text === 'function') {
          const rawText = await raceWithAbort(Promise.resolve().then(() => response.text()))
          return JSON.parse(typeof rawText === 'string' ? rawText : String(rawText ?? ''))
        }
        if (typeof response.json === 'function') {
          return await raceWithAbort(Promise.resolve().then(() => response.json()))
        }
        throw new Error('response has no body reader')
      } catch (error) {
        if (abortReason !== null) throw abortError()
        if (error instanceof HindsightError) throw error
        throw new HindsightError('invalid-response', 'Hindsight returned a response that was not valid JSON.')
      }
    } finally {
      if (timer !== null) clearTimeout(timer)
      if (callerSignal && onCallerAbort) callerSignal.removeEventListener('abort', onCallerAbort)
    }
  }

  const bankRoot = (bank) => `/v1/default/banks/${encodeURIComponent(String(bank ?? ''))}`

  async function listBanks(options = {}) {
    return request('GET', '/v1/default/banks', options)
  }

  async function stats(bank, options = {}) {
    return request('GET', `${bankRoot(bank)}/stats`, options)
  }

  async function health(options = {}) {
    return request('GET', '/health', options)
  }

  async function version(options = {}) {
    return request('GET', '/version', options)
  }

  async function timeseries(bank, options = {}) {
    const opts = isRecord(options) ? options : {}
    const period = ['1h', '12h', '1d', '7d', '30d', '90d'].includes(opts.period) ? opts.period : '7d'
    const params = new URLSearchParams()
    params.set('period', period)
    params.set('time_field', 'created_at')
    return request('GET', `${bankRoot(bank)}/stats/memories-timeseries?${params.toString()}`, opts)
  }

  async function memoriesList(bank, options = {}) {
    const opts = isRecord(options) ? options : {}
    const limit = clampInteger(opts.limit, 60, 1, 100)
    const offset = nonNegativeInteger(opts.offset, 0)
    const params = new URLSearchParams()
    params.set('limit', String(limit))
    params.set('offset', String(offset))
    if (opts.q !== undefined && opts.q !== null && String(opts.q) !== '') params.set('q', String(opts.q))
    return request('GET', `${bankRoot(bank)}/memories/list?${params.toString()}`, opts)
  }

  async function pagesTree(bank, options = {}) {
    return request('GET', `${bankRoot(bank)}/pages/tree`, options)
  }

  async function pagesSearch(bank, query, options = {}) {
    const opts = isRecord(options) ? options : {}
    const limit = clampInteger(opts.limit, 20, 1, 50)
    const params = new URLSearchParams()
    params.set('q', String(query ?? ''))
    params.set('limit', String(limit))
    return request('GET', `${bankRoot(bank)}/pages/search?${params.toString()}`, opts)
  }

  async function page(bank, pageId, options = {}) {
    return request('GET', `${bankRoot(bank)}/pages/${encodeURIComponent(String(pageId ?? ''))}`, options)
  }

  async function recall(bank, query, options = {}) {
    const opts = isRecord(options) ? options : {}
    const body = {
      query: String(query ?? ''),
      max_tokens: opts.maxTokens ?? 1000,
    }
    return request('POST', `${bankRoot(bank)}/memories/recall`, { ...opts, body })
  }

  async function reflect(bank, query, options = {}) {
    const opts = isRecord(options) ? options : {}
    const body = { query: String(query ?? ''), include: { facts: {} } }
    return request('POST', `${bankRoot(bank)}/reflect`, { ...opts, body }, REFLECT_DEFAULT_TIMEOUT_MS)
  }

  async function documents(bank, options = {}) {
    const opts = isRecord(options) ? options : {}
    const limit = clampInteger(opts.limit, 50, 1, 100)
    const offset = nonNegativeInteger(opts.offset, 0)
    const params = new URLSearchParams()
    params.set('limit', String(limit))
    params.set('offset', String(offset))
    if (opts.q !== undefined && opts.q !== null && String(opts.q) !== '') params.set('q', String(opts.q))
    return request('GET', `${bankRoot(bank)}/documents?${params.toString()}`, opts)
  }

  async function operations(bank, options = {}) {
    const opts = isRecord(options) ? options : {}
    const limit = Math.max(1, integerOrDefault(opts.limit, 50))
    const offset = nonNegativeInteger(opts.offset, 0)
    const params = new URLSearchParams()
    params.set('limit', String(limit))
    params.set('offset', String(offset))
    return request('GET', `${bankRoot(bank)}/operations?${params.toString()}`, opts)
  }

  return {
    listBanks,
    stats,
    health,
    version,
    timeseries,
    memoriesList,
    pagesTree,
    pagesSearch,
    page,
    recall,
    reflect,
    documents,
    operations,
  }
}
