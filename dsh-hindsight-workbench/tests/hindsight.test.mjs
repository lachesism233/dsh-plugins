import { after, test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {
  DEFAULT_BANK_ID_TEMPLATE,
  HindsightError,
  createHindsightClient,
  resolveHindsightContext,
} from '../hindsight.js'

const tempDirs = []

after(() => {
  for (const dir of tempDirs) rmSync(dir, { recursive: true, force: true })
})

function tempRoot() {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'dsh-hindsight-workbench-'))
  tempDirs.push(dir)
  return dir
}

function isolated() {
  const root = tempRoot()
  return {
    root,
    home: path.join(root, 'home'),
    configPath: path.join(root, 'home', '.hindsight', 'coding-agent.json'),
    workspace: path.join(root, 'work', 'project'),
  }
}

function writeConfig(configPath, config) {
  mkdirSync(path.dirname(configPath), { recursive: true })
  writeFileSync(configPath, typeof config === 'string' ? config : JSON.stringify(config))
}

function fakeGit({ commonDir = '.git\n', origin = '', failCommon = false, failOrigin = false } = {}) {
  const calls = []
  const runGit = async (args, cwd) => {
    calls.push({ args: [...args], cwd })
    if (args.length === 2 && args[0] === 'rev-parse' && args[1] === '--git-common-dir') {
      if (failCommon) throw failCommon instanceof Error ? failCommon : new Error('fake git probe failed')
      return commonDir
    }
    if (args.length === 3 && args[0] === 'config' && args[1] === '--get' && args[2] === 'remote.origin.url') {
      if (failOrigin) throw new Error('fake origin missing')
      return origin
    }
    throw new Error(`unexpected fake git arguments: ${args.join(' ')}`)
  }
  return { runGit, calls }
}

function notGitRepoError() {
  const error = new Error('fatal: not a git repository (or any of the parent directories): .git')
  error.code = 128
  error.stderr = 'fatal: not a git repository (or any of the parent directories): .git\n'
  return error
}

function jsonResponse(body, { status = 200, jsonOnly = false } = {}) {
  if (jsonOnly) {
    return {
      ok: status >= 200 && status < 300,
      status,
      async json() { return body },
    }
  }
  return {
    ok: status >= 200 && status < 300,
    status,
    async text() { return JSON.stringify(body) },
  }
}

function textResponse(text, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    async text() { return text },
  }
}

function recordingFetch(responder) {
  const calls = []
  const fetchImpl = async (url, init) => {
    calls.push({
      url,
      method: init.method,
      headers: { ...init.headers },
      body: init.body,
      signal: init.signal,
      redirect: init.redirect,
    })
    return responder(url, init, calls.length - 1)
  }
  return { fetchImpl, calls }
}

async function captureError(promise) {
  try {
    await promise
  } catch (error) {
    return error
  }
  assert.fail('expected the promise to reject')
}

test('missing config yields complete cloud defaults with missing-token', async () => {
  const f = isolated()
  const git = fakeGit()
  const context = await resolveHindsightContext({
    workspace: null,
    env: {},
    home: f.home,
    configPath: f.configPath,
    runGit: git.runGit,
  })
  assert.deepEqual(context, {
    configPath: f.configPath,
    configExists: false,
    workspace: null,
    serverMode: 'cloud',
    apiUrl: 'https://api.hindsight.ai',
    apiToken: null,
    apiHeaders: {},
    bankId: null,
    bankSource: 'none',
    disabled: true,
    disabledReason: 'missing-token',
    warnings: [],
  })
  assert.equal(DEFAULT_BANK_ID_TEMPLATE, 'coding-agent::{gitProject}')
  assert.equal(git.calls.length, 0)
})

test('config path precedence expands ~ and explicit configPath wins over HINDSIGHT_CONFIG', async () => {
  const f = isolated()
  const homeConfig = path.join(f.home, '.hindsight', 'coding-agent.json')
  const envConfig = path.join(f.home, 'alt', 'config.json')
  const explicitConfig = path.join(f.root, 'explicit.json')
  writeConfig(homeConfig, { serverMode: 'self-hosted', apiUrl: 'https://home.example', apiToken: 'fake-home-token', bankId: 'home-bank' })
  writeConfig(envConfig, { serverMode: 'self-hosted', apiUrl: 'https://env-path.example/', apiToken: 'fake-alt-token', bankId: 'alt-bank' })
  writeConfig(explicitConfig, { bankId: 'explicit-bank' })

  const fromEnvPath = await resolveHindsightContext({
    workspace: null,
    env: { HINDSIGHT_CONFIG: '~/alt/config.json' },
    home: f.home,
    runGit: fakeGit().runGit,
  })
  assert.equal(fromEnvPath.configPath, envConfig)
  assert.equal(fromEnvPath.configExists, true)
  assert.equal(fromEnvPath.apiUrl, 'https://env-path.example')
  assert.equal(fromEnvPath.apiToken, 'fake-alt-token')
  assert.equal(fromEnvPath.bankId, 'alt-bank')
  assert.equal(fromEnvPath.disabled, false)

  const fromExplicit = await resolveHindsightContext({
    workspace: null,
    env: { HINDSIGHT_CONFIG: '~/alt/config.json' },
    home: f.home,
    configPath: explicitConfig,
    runGit: fakeGit().runGit,
  })
  assert.equal(fromExplicit.configPath, explicitConfig)
  assert.equal(fromExplicit.configExists, true)
  assert.equal(fromExplicit.bankId, 'explicit-bank')
  assert.equal(fromExplicit.disabled, true)
  assert.equal(fromExplicit.disabledReason, 'missing-token')
})

test('layering applies defaults < env < top-level < harnesses.dsh and filters headers', async () => {
  const f = isolated()
  writeConfig(f.configPath, {
    serverMode: 'self-hosted',
    apiUrl: 'https://top.example/base/',
    apiToken: 'fake-top-token',
    bankId: 'top-bank',
    apiHeaders: { 'X-Top': 'top', 'X-Drop': 7 },
    harnesses: {
      dsh: {
        serverMode: 'self-hosted',
        apiToken: 'fake-harness-token',
        bankId: 'harness-bank',
        apiHeaders: { 'X-Harness': 'yes', 'x-top': 'harness', 'X-Obj': { a: 1 } },
      },
    },
  })
  const context = await resolveHindsightContext({
    workspace: null,
    env: {
      HINDSIGHT_SERVER_MODE: 'cloud',
      HINDSIGHT_API_URL: 'https://env.example',
      HINDSIGHT_API_TOKEN: 'fake-env-token',
      HINDSIGHT_BANK_ID: 'env-bank',
      HINDSIGHT_DISABLED: 'true',
    },
    home: f.home,
    configPath: f.configPath,
    runGit: fakeGit().runGit,
  })
  assert.equal(context.serverMode, 'self-hosted')
  assert.equal(context.apiUrl, 'https://top.example/base')
  assert.equal(context.apiToken, 'fake-harness-token')
  assert.equal(context.bankId, 'harness-bank')
  assert.equal(context.bankSource, 'bankId')
  assert.deepEqual(context.apiHeaders, { 'X-Harness': 'yes', 'x-top': 'harness' })
  assert.equal(context.disabled, true)
  assert.equal(context.disabledReason, 'disabled')
})

test('environment fallback covers scalars, booleans and comma-separated optInPaths', async () => {
  const f = isolated()
  const workspace = path.join(f.home, 'work', 'project')
  const context = await resolveHindsightContext({
    workspace,
    env: {
      HINDSIGHT_SERVER_MODE: 'daemon',
      HINDSIGHT_API_PORT: '9123',
      HINDSIGHT_API_TOKEN: 'fake-env-token',
      HINDSIGHT_BANK_ID: 'env-bank',
      HINDSIGHT_OPT_IN_ONLY: 'yes',
      HINDSIGHT_OPT_IN_PATHS: '~/other, ~/work, ,',
      HINDSIGHT_REQUIRE_GIT_REPO: 'false',
      HINDSIGHT_DISABLED: '0',
    },
    home: f.home,
    configPath: f.configPath,
    runGit: fakeGit().runGit,
  })
  assert.equal(context.serverMode, 'daemon')
  assert.equal(context.apiUrl, 'http://127.0.0.1:9123')
  assert.equal(context.apiToken, 'fake-env-token')
  assert.equal(context.bankId, 'env-bank')
  assert.equal(context.bankSource, 'bankId')
  assert.equal(context.disabled, false)
  assert.equal(context.disabledReason, null)
})

test('apiTokenEnv resolves the named variable, loses to same-layer apiToken and falls back to HINDSIGHT_API_TOKEN', async () => {
  const f = isolated()
  writeConfig(f.configPath, {
    serverMode: 'self-hosted',
    apiUrl: 'https://self.example',
    apiTokenEnv: 'WORK_HINDSIGHT_TOKEN',
  })
  const env = {
    WORK_HINDSIGHT_TOKEN: 'fake-named-token',
    HINDSIGHT_API_TOKEN: 'fake-fallback-token',
    HINDSIGHT_API_TOKEN_ENV: 'OTHER_TOKEN',
    OTHER_TOKEN: 'fake-other-token',
  }
  const named = await resolveHindsightContext({
    workspace: null,
    env,
    home: f.home,
    configPath: f.configPath,
    runGit: fakeGit().runGit,
  })
  assert.equal(named.apiToken, 'fake-named-token')

  writeConfig(f.configPath, {
    serverMode: 'self-hosted',
    apiUrl: 'https://self.example',
    apiToken: 'fake-explicit-token',
    apiTokenEnv: 'WORK_HINDSIGHT_TOKEN',
  })
  const explicit = await resolveHindsightContext({
    workspace: null,
    env,
    home: f.home,
    configPath: f.configPath,
    runGit: fakeGit().runGit,
  })
  assert.equal(explicit.apiToken, 'fake-explicit-token')

  writeConfig(f.configPath, {
    serverMode: 'self-hosted',
    apiUrl: 'https://self.example',
    apiTokenEnv: 'MISSING_WORK_TOKEN',
  })
  const fallback = await resolveHindsightContext({
    workspace: null,
    env: { HINDSIGHT_API_TOKEN: 'fake-fallback-token' },
    home: f.home,
    configPath: f.configPath,
    runGit: fakeGit().runGit,
  })
  assert.equal(fallback.apiToken, 'fake-fallback-token')

  writeConfig(f.configPath, {
    serverMode: 'self-hosted',
    apiUrl: 'https://self.example',
    apiToken: 'fake-base-token',
    paths: {
      '~/work/client': { apiTokenEnv: 'WORK_HINDSIGHT_TOKEN' },
    },
  })
  const pathOverride = await resolveHindsightContext({
    workspace: path.join(f.home, 'work', 'client', 'repo'),
    env: { WORK_HINDSIGHT_TOKEN: 'fake-path-token', HINDSIGHT_API_TOKEN: 'fake-fallback-token' },
    home: f.home,
    configPath: f.configPath,
    runGit: fakeGit().runGit,
  })
  assert.equal(pathOverride.apiToken, 'fake-path-token')
  assert.equal(pathOverride.disabled, false)
})

test('missing or blank more-specific apiTokenEnv falls back to the less-specific token', async () => {
  const f = isolated()
  const env = {
    HINDSIGHT_API_TOKEN: 'fake-global-token',
    MISSING_HARNESS_TOKEN: '   ',
    MISSING_PATH_TOKEN: '',
    HARNESS_TOKEN: 'fake-harness-token',
  }
  writeConfig(f.configPath, {
    serverMode: 'self-hosted',
    apiUrl: 'https://self.example',
    apiToken: 'fake-top-token',
    harnesses: { dsh: { apiTokenEnv: 'MISSING_HARNESS_TOKEN' } },
  })
  const harnessMissing = await resolveHindsightContext({
    workspace: null,
    env,
    home: f.home,
    configPath: f.configPath,
    runGit: fakeGit().runGit,
  })
  assert.equal(harnessMissing.apiToken, 'fake-top-token')
  assert.equal(harnessMissing.disabled, false)

  writeConfig(f.configPath, {
    serverMode: 'self-hosted',
    apiUrl: 'https://self.example',
    apiToken: 'fake-top-token',
    harnesses: { dsh: { apiTokenEnv: 'HARNESS_TOKEN' } },
  })
  const harnessPresent = await resolveHindsightContext({
    workspace: null,
    env,
    home: f.home,
    configPath: f.configPath,
    runGit: fakeGit().runGit,
  })
  assert.equal(harnessPresent.apiToken, 'fake-harness-token')

  writeConfig(f.configPath, {
    serverMode: 'self-hosted',
    apiUrl: 'https://self.example',
    apiToken: 'fake-top-token',
    paths: {
      '~/work/client': { apiTokenEnv: 'MISSING_PATH_TOKEN' },
    },
  })
  const pathMissing = await resolveHindsightContext({
    workspace: path.join(f.home, 'work', 'client', 'repo'),
    env,
    home: f.home,
    configPath: f.configPath,
    runGit: fakeGit().runGit,
  })
  assert.equal(pathMissing.apiToken, 'fake-top-token')
  assert.equal(pathMissing.disabled, false)

  writeConfig(f.configPath, {
    serverMode: 'self-hosted',
    apiUrl: 'https://self.example',
    harnesses: { dsh: { apiTokenEnv: 'MISSING_HARNESS_TOKEN' } },
  })
  const globalFallback = await resolveHindsightContext({
    workspace: null,
    env,
    home: f.home,
    configPath: f.configPath,
    runGit: fakeGit().runGit,
  })
  assert.equal(globalFallback.apiToken, 'fake-global-token')
})

test('cloud mode without a token disables with missing-token and returns null token', async () => {
  const f = isolated()
  writeConfig(f.configPath, {
    apiUrl: 'https://api.hindsight.ai/',
    apiHeaders: { 'X-One': 'one', 'X-Bad': 1, 'X-Obj': { a: 1 } },
    harnesses: { dsh: { apiHeaders: { 'X-Two': 'two', 'X-One': 'override' } } },
  })
  const context = await resolveHindsightContext({
    workspace: null,
    env: {},
    home: f.home,
    configPath: f.configPath,
    runGit: fakeGit().runGit,
  })
  assert.equal(context.serverMode, 'cloud')
  assert.equal(context.apiUrl, 'https://api.hindsight.ai')
  assert.equal(context.apiToken, null)
  assert.equal(context.disabled, true)
  assert.equal(context.disabledReason, 'missing-token')
  assert.deepEqual(context.apiHeaders, { 'X-Two': 'two', 'X-One': 'override' })
})

test('self-hosted and daemon URLs use explicit URL, env fallback, port and self-hosted warning', async () => {
  const f = isolated()
  writeConfig(f.configPath, {
    serverMode: 'self-hosted',
    apiUrl: 'https://self.example/base///',
  })
  const explicitSelfHosted = await resolveHindsightContext({
    workspace: null,
    env: {},
    home: f.home,
    configPath: f.configPath,
    runGit: fakeGit().runGit,
  })
  assert.equal(explicitSelfHosted.apiUrl, 'https://self.example/base')
  assert.equal(explicitSelfHosted.disabled, false)
  assert.deepEqual(explicitSelfHosted.warnings, [])

  writeConfig(f.configPath, { serverMode: 'self-hosted' })
  const envSelfHosted = await resolveHindsightContext({
    workspace: null,
    env: { HINDSIGHT_API_URL: 'https://env-self.example/' },
    home: f.home,
    configPath: f.configPath,
    runGit: fakeGit().runGit,
  })
  assert.equal(envSelfHosted.apiUrl, 'https://env-self.example')
  assert.deepEqual(envSelfHosted.warnings, [])

  const missingSelfHosted = await resolveHindsightContext({
    workspace: null,
    env: {},
    home: f.home,
    configPath: f.configPath,
    runGit: fakeGit().runGit,
  })
  assert.equal(missingSelfHosted.apiUrl, 'https://api.hindsight.ai')
  assert.equal(missingSelfHosted.warnings.length, 1)
  assert.match(missingSelfHosted.warnings[0], /self-hosted.*apiUrl/i)
  assert.equal(missingSelfHosted.disabled, false)

  writeConfig(f.configPath, { serverMode: 'daemon', apiPort: 9090 })
  const daemon = await resolveHindsightContext({
    workspace: null,
    env: {},
    home: f.home,
    configPath: f.configPath,
    runGit: fakeGit().runGit,
  })
  assert.equal(daemon.apiUrl, 'http://127.0.0.1:9090')
  assert.equal(daemon.disabled, false)
  assert.equal(daemon.disabledReason, null)

  writeConfig(f.configPath, { serverMode: 'daemon', apiPort: 9090, apiUrl: 'http://localhost:7777/' })
  const daemonExplicit = await resolveHindsightContext({
    workspace: null,
    env: {},
    home: f.home,
    configPath: f.configPath,
    runGit: fakeGit().runGit,
  })
  assert.equal(daemonExplicit.apiUrl, 'http://localhost:7777')
})

test('apiUrl strips userinfo, query and fragment with generic warnings and no URL secrets in context', async () => {
  const f = isolated()
  const topSecrets = ['fake-url-user', 'fake-url-password', 'fake-query-secret', 'fake-fragment-secret']
  writeConfig(f.configPath, {
    serverMode: 'self-hosted',
    apiUrl: 'https://fake-url-user:fake-url-password@hindsight.example:8443/base/path/?api_key=fake-query-secret#fake-fragment-secret',
    apiToken: 'fake-token',
  })
  const context = await resolveHindsightContext({
    workspace: null,
    env: {},
    home: f.home,
    configPath: f.configPath,
    runGit: fakeGit().runGit,
  })
  assert.equal(context.apiUrl, 'https://hindsight.example:8443/base/path')
  assert.equal(context.disabled, false)
  assert.equal(context.warnings.length, 2)
  assert.equal(context.warnings.some((warning) => /userinfo|credential/i.test(warning)), true)
  assert.equal(context.warnings.some((warning) => /query|fragment/i.test(warning)), true)
  const serialized = JSON.stringify(context)
  for (const secret of topSecrets) assert.equal(serialized.includes(secret), false)

  const pathSecrets = ['fake-path-user', 'fake-path-password', 'fake-path-query', 'fake-path-fragment']
  writeConfig(f.configPath, {
    serverMode: 'self-hosted',
    apiUrl: 'https://base.example',
    apiToken: 'fake-token',
    paths: {
      '~/work/client': {
        apiUrl: 'https://fake-path-user:fake-path-password@override.example/base/?token=fake-path-query#fake-path-fragment',
      },
    },
  })
  const overridden = await resolveHindsightContext({
    workspace: path.join(f.home, 'work', 'client', 'repo'),
    env: {},
    home: f.home,
    configPath: f.configPath,
    runGit: fakeGit().runGit,
  })
  assert.equal(overridden.apiUrl, 'https://override.example/base')
  assert.equal(overridden.warnings.length, 2)
  const overrideSerialized = JSON.stringify(overridden)
  for (const secret of pathSecrets) assert.equal(overrideSerialized.includes(secret), false)
})

test('apiUrl rejects non-http(s) and malformed values as config-invalid without echoing URL secrets', async () => {
  const f = isolated()
  const badUrls = [
    'file://fake-url-user:fake-url-password@localhost/fake-path?token=fake-query-secret#fake-fragment-secret',
    'ftp://fake-url-user:fake-url-password@example.com/fake-path?token=fake-query-secret#fake-fragment-secret',
    'not a url fake-url-secret',
  ]
  const secrets = [
    'fake-url-user',
    'fake-url-password',
    'fake-query-secret',
    'fake-fragment-secret',
    'fake-url-secret',
  ]
  for (const apiUrl of badUrls) {
    writeConfig(f.configPath, {
      serverMode: 'self-hosted',
      apiUrl,
      apiToken: 'fake-token',
    })
    const error = await captureError(resolveHindsightContext({
      workspace: null,
      env: {},
      home: f.home,
      configPath: f.configPath,
      runGit: fakeGit().runGit,
    }))
    assert.ok(error instanceof HindsightError)
    assert.equal(error.code, 'config-invalid')
    assert.equal(error.details.reason, 'invalid-api-url')
    const serialized = JSON.stringify({ message: error.message, details: error.details, stack: error.stack })
    for (const secret of secrets) assert.equal(serialized.includes(secret), false)
    const messageAndDetails = JSON.stringify({ message: error.message, details: error.details })
    for (const marker of ['file://', 'ftp://', 'not a url']) {
      assert.equal(messageAndDetails.includes(marker), false)
    }
  }
})

test('mapPathToBank picks the longest directory prefix, expands ~ and counts as opt-in/git exemption', async () => {
  const f = isolated()
  writeConfig(f.configPath, {
    serverMode: 'self-hosted',
    apiUrl: 'http://127.0.0.1:8888',
    bankId: 'static-bank',
    optInOnly: true,
    requireGitRepo: true,
    mapPathToBank: {
      '~/work': 'bank-work',
      '~/work/client': 'bank-client',
    },
  })
  const deep = await resolveHindsightContext({
    workspace: path.join(f.home, 'work', 'client', 'repo'),
    env: {},
    home: f.home,
    configPath: f.configPath,
    runGit: fakeGit({ failCommon: true }).runGit,
  })
  assert.equal(deep.bankId, 'bank-client')
  assert.equal(deep.bankSource, 'mapPathToBank')
  assert.equal(deep.disabled, false)
  assert.equal(deep.disabledReason, null)

  const sibling = await resolveHindsightContext({
    workspace: path.join(f.home, 'work', 'other', 'repo'),
    env: {},
    home: f.home,
    configPath: f.configPath,
    runGit: fakeGit({ failCommon: true }).runGit,
  })
  assert.equal(sibling.bankId, 'bank-work')
  assert.equal(sibling.bankSource, 'mapPathToBank')
  assert.equal(sibling.disabled, false)

  const boundaryMiss = await resolveHindsightContext({
    workspace: path.join(f.home, 'work-other', 'repo'),
    env: {},
    home: f.home,
    configPath: f.configPath,
    runGit: fakeGit({ failCommon: true }).runGit,
  })
  assert.equal(boundaryMiss.bankId, 'static-bank')
  assert.equal(boundaryMiss.bankSource, 'bankId')
  assert.equal(boundaryMiss.disabled, true)
  assert.equal(boundaryMiss.disabledReason, 'opt-in-only')
})

test('mapPathToBank matches Windows paths case-insensitively', { skip: process.platform !== 'win32' }, async () => {
  const f = isolated()
  writeConfig(f.configPath, {
    serverMode: 'self-hosted',
    apiUrl: 'http://127.0.0.1:8888',
    optInOnly: true,
    mapPathToBank: {
      '~/CaseWork': 'bank-case',
    },
  })
  const context = await resolveHindsightContext({
    workspace: path.join(f.home, 'casework', 'repo'),
    env: {},
    home: f.home,
    configPath: f.configPath,
    runGit: fakeGit({ failCommon: true }).runGit,
  })
  assert.equal(context.bankId, 'bank-case')
  assert.equal(context.bankSource, 'mapPathToBank')
  assert.equal(context.disabled, false)
})

test('linked worktree inherits mapPathToBank and optInPaths from the main checkout', async () => {
  const f = isolated()
  const mainCheckout = path.join(f.root, 'main-checkout')
  const linkedWorktree = path.join(f.root, 'worktrees', 'feature')
  const commonDir = `${path.join(mainCheckout, '.git')}\n`
  writeConfig(f.configPath, {
    serverMode: 'self-hosted',
    apiUrl: 'https://base.example',
    bankId: 'static-bank',
    optInOnly: true,
    requireGitRepo: true,
    mapPathToBank: { [mainCheckout]: 'mapped-bank' },
  })
  const git = fakeGit({ commonDir })
  const mapped = await resolveHindsightContext({
    workspace: linkedWorktree,
    env: {},
    home: f.home,
    configPath: f.configPath,
    runGit: git.runGit,
  })
  assert.equal(mapped.bankId, 'mapped-bank')
  assert.equal(mapped.bankSource, 'mapPathToBank')
  assert.equal(mapped.disabled, false)
  assert.equal(mapped.disabledReason, null)
  assert.deepEqual(git.calls[0], {
    args: ['rev-parse', '--git-common-dir'],
    cwd: linkedWorktree,
  })

  writeConfig(f.configPath, {
    serverMode: 'self-hosted',
    apiUrl: 'https://base.example',
    bankId: 'static-bank',
    optInOnly: true,
    optInPaths: [mainCheckout],
  })
  const optedIn = await resolveHindsightContext({
    workspace: linkedWorktree,
    env: {},
    home: f.home,
    configPath: f.configPath,
    runGit: fakeGit({ commonDir }).runGit,
  })
  assert.equal(optedIn.bankId, 'static-bank')
  assert.equal(optedIn.bankSource, 'bankId')
  assert.equal(optedIn.disabled, false)
  assert.equal(optedIn.disabledReason, null)
})

test('linked worktree inherits paths overrides unless resolveWorktrees is false', async () => {
  const f = isolated()
  const mainCheckout = path.join(f.root, 'main-checkout')
  const linkedWorktree = path.join(f.root, 'worktrees', 'feature')
  const commonDir = `${path.join(mainCheckout, '.git')}\n`
  writeConfig(f.configPath, {
    serverMode: 'self-hosted',
    apiUrl: 'https://base.example',
    apiToken: 'fake-base-token',
    apiHeaders: { 'X-Base': '1' },
    bankId: 'static-bank',
    paths: {
      [mainCheckout]: {
        apiUrl: 'https://main.example/base/',
        apiToken: 'fake-main-token',
        apiHeaders: { 'X-Main': 'yes' },
      },
    },
  })
  const inherited = await resolveHindsightContext({
    workspace: linkedWorktree,
    env: {},
    home: f.home,
    configPath: f.configPath,
    runGit: fakeGit({ commonDir }).runGit,
  })
  assert.equal(inherited.bankId, 'static-bank')
  assert.equal(inherited.apiUrl, 'https://main.example/base')
  assert.equal(inherited.apiToken, 'fake-main-token')
  assert.deepEqual(inherited.apiHeaders, { 'X-Base': '1', 'X-Main': 'yes' })
  assert.equal(inherited.disabled, false)

  writeConfig(f.configPath, {
    serverMode: 'self-hosted',
    apiUrl: 'https://base.example',
    apiToken: 'fake-base-token',
    apiHeaders: { 'X-Base': '1' },
    mapPathToBank: { [mainCheckout]: 'mapped-bank' },
    optInOnly: true,
    optInPaths: [mainCheckout],
    paths: {
      [mainCheckout]: {
        apiUrl: 'https://main.example/base/',
        apiToken: 'fake-main-token',
        apiHeaders: { 'X-Main': 'yes' },
      },
    },
    resolveWorktrees: false,
  })
  const notInherited = await resolveHindsightContext({
    workspace: linkedWorktree,
    env: {},
    home: f.home,
    configPath: f.configPath,
    runGit: fakeGit({ commonDir }).runGit,
  })
  assert.equal(notInherited.bankId, `coding-agent::${path.basename(mainCheckout)}`)
  assert.equal(notInherited.bankSource, 'template')
  assert.equal(notInherited.disabled, true)
  assert.equal(notInherited.disabledReason, 'opt-in-only')
  assert.equal(notInherited.apiUrl, 'https://base.example')
  assert.equal(notInherited.apiToken, 'fake-base-token')
  assert.deepEqual(notInherited.apiHeaders, { 'X-Base': '1' })
})

test('static bankId, one-hop banks rename and banks.<id>.disabled', async () => {
  const f = isolated()
  writeConfig(f.configPath, {
    serverMode: 'self-hosted',
    apiUrl: 'http://127.0.0.1:8888',
    bankId: 'orig',
    banks: {
      orig: { bank: 'target', disabled: true },
      target: { bank: 'second-hop', disabled: false },
    },
  })
  const renamedAndDisabled = await resolveHindsightContext({
    workspace: null,
    env: {},
    home: f.home,
    configPath: f.configPath,
    runGit: fakeGit().runGit,
  })
  assert.equal(renamedAndDisabled.bankId, 'target')
  assert.equal(renamedAndDisabled.bankSource, 'bankId')
  assert.equal(renamedAndDisabled.disabled, true)
  assert.equal(renamedAndDisabled.disabledReason, 'disabled')

  writeConfig(f.configPath, {
    serverMode: 'self-hosted',
    apiUrl: 'http://127.0.0.1:8888',
    bankId: 'orig',
    banks: {
      orig: { bank: 'target' },
      target: { bank: 'second-hop', disabled: true },
    },
  })
  const oneHopOnly = await resolveHindsightContext({
    workspace: null,
    env: {},
    home: f.home,
    configPath: f.configPath,
    runGit: fakeGit().runGit,
  })
  assert.equal(oneHopOnly.bankId, 'target')
  assert.equal(oneHopOnly.disabled, false)
  assert.equal(oneHopOnly.disabledReason, null)
})

test('banks.<id> applies connection fields once and does not consult the rename target section', async () => {
  const f = isolated()
  writeConfig(f.configPath, {
    serverMode: 'self-hosted',
    bankId: 'orig',
    apiToken: 'fake-base-token',
    apiHeaders: { 'X-Base': 'base' },
    banks: {
      orig: {
        bank: 'target',
        serverMode: 'daemon',
        apiPort: 9666,
        apiToken: 'fake-orig-token',
        apiHeaders: { 'X-Orig': 'yes', 'X-Base': 'orig' },
      },
      target: {
        bank: 'second-hop',
        disabled: true,
        serverMode: 'cloud',
        apiUrl: 'https://target.example/base/',
        apiToken: 'fake-target-token',
      },
    },
  })
  const context = await resolveHindsightContext({
    workspace: null,
    env: {},
    home: f.home,
    configPath: f.configPath,
    runGit: fakeGit().runGit,
  })
  assert.equal(context.bankId, 'target')
  assert.equal(context.bankSource, 'bankId')
  assert.equal(context.serverMode, 'daemon')
  assert.equal(context.apiUrl, 'http://127.0.0.1:9666')
  assert.equal(context.apiToken, 'fake-orig-token')
  assert.deepEqual(context.apiHeaders, { 'X-Base': 'orig', 'X-Orig': 'yes' })
  assert.equal(context.disabled, false)
  assert.equal(context.disabledReason, null)
  assert.deepEqual(context.warnings, [])
})

test('banks connection override wins over paths and a missing bank apiTokenEnv falls back to the path token', async () => {
  const f = isolated()
  const workspace = path.join(f.home, 'work', 'client', 'repo')
  const env = {
    HINDSIGHT_API_TOKEN: 'fake-global-token',
    MISSING_BANK_TOKEN: '   ',
    BANK_TOKEN: 'fake-bank-token',
  }
  const baseConfig = {
    serverMode: 'self-hosted',
    apiUrl: 'https://base.example',
    apiToken: 'fake-top-token',
    bankId: 'orig',
    paths: {
      '~/work/client': {
        apiUrl: 'https://path.example/base/',
        apiToken: 'fake-path-token',
        apiHeaders: { 'X-From': 'path' },
      },
    },
    banks: {
      orig: {
        bank: 'target',
        apiUrl: 'https://bank.example/base/',
        apiTokenEnv: 'MISSING_BANK_TOKEN',
        apiHeaders: { 'X-From': 'bank', 'X-Bank': '1' },
      },
      target: {
        bank: 'second-hop',
        apiUrl: 'https://target.example/base/',
        apiToken: 'fake-target-token',
      },
    },
  }
  writeConfig(f.configPath, baseConfig)
  const fallback = await resolveHindsightContext({
    workspace,
    env,
    home: f.home,
    configPath: f.configPath,
    runGit: fakeGit().runGit,
  })
  assert.equal(fallback.bankId, 'target')
  assert.equal(fallback.bankSource, 'bankId')
  assert.equal(fallback.apiUrl, 'https://bank.example/base')
  assert.equal(fallback.apiToken, 'fake-path-token')
  assert.deepEqual(fallback.apiHeaders, { 'X-From': 'bank', 'X-Bank': '1' })
  assert.equal(fallback.disabled, false)

  const withNamedToken = structuredClone(baseConfig)
  withNamedToken.banks.orig.apiTokenEnv = 'BANK_TOKEN'
  writeConfig(f.configPath, withNamedToken)
  const named = await resolveHindsightContext({
    workspace,
    env,
    home: f.home,
    configPath: f.configPath,
    runGit: fakeGit().runGit,
  })
  assert.equal(named.apiToken, 'fake-bank-token')
  assert.equal(named.apiUrl, 'https://bank.example/base')
  assert.equal(named.bankId, 'target')
})

test('default template resolves gitProject worktree-aware and falls back to workspace basename', async () => {
  const f = isolated()
  writeConfig(f.configPath, {
    serverMode: 'self-hosted',
    apiUrl: 'http://127.0.0.1:8888',
  })
  const workspace = path.join(f.root, 'repos', 'app-worktree')
  const commonDir = path.join(f.root, 'main-checkouts', 'app', '.git')
  const git = fakeGit({ commonDir: `${commonDir}\n` })
  const worktree = await resolveHindsightContext({
    workspace,
    env: {},
    home: f.home,
    configPath: f.configPath,
    runGit: git.runGit,
  })
  assert.equal(worktree.bankId, 'coding-agent::app')
  assert.equal(worktree.bankSource, 'template')
  assert.equal(worktree.disabled, false)
  assert.deepEqual(git.calls, [{ args: ['rev-parse', '--git-common-dir'], cwd: workspace }])

  const localRepo = path.join(f.root, 'repos', 'local-repo')
  const dotGit = await resolveHindsightContext({
    workspace: localRepo,
    env: {},
    home: f.home,
    configPath: f.configPath,
    runGit: fakeGit({ commonDir: '.git\n' }).runGit,
  })
  assert.equal(dotGit.bankId, 'coding-agent::local-repo')

  const fallback = await resolveHindsightContext({
    workspace,
    env: {},
    home: f.home,
    configPath: f.configPath,
    runGit: fakeGit({ failCommon: true }).runGit,
  })
  assert.equal(fallback.bankId, 'coding-agent::app-worktree')
  assert.equal(fallback.bankSource, 'template')
})

test('template supports project/harness/channel/user, unknown placeholders and slash escaping', async () => {
  const f = isolated()
  writeConfig(f.configPath, {
    serverMode: 'self-hosted',
    apiUrl: 'http://127.0.0.1:8888',
    bankIdTemplate: '{harness}-{project}-{channel}-{user}-{unknownThing}',
  })
  const git = fakeGit()
  const context = await resolveHindsightContext({
    workspace: path.join(f.root, 'my-project'),
    env: { HINDSIGHT_CHANNEL_ID: 'team/alpha', HINDSIGHT_USER_ID: 'alice/bob' },
    home: f.home,
    configPath: f.configPath,
    runGit: git.runGit,
  })
  assert.equal(context.bankId, 'dsh-my-project-team:alpha-alice:bob-unknown')
  assert.equal(context.bankSource, 'template')
  assert.equal(git.calls.length, 0)
})

test('origin placeholders strip credentials/query/fragment and escape slashes', async () => {
  const f = isolated()
  writeConfig(f.configPath, {
    serverMode: 'self-hosted',
    apiUrl: 'http://127.0.0.1:8888',
    bankIdTemplate: '{gitOwner}|{gitRepoFullName}|{repoUrl}',
  })
  const git = fakeGit({
    origin: 'https://fake-user:fake-password@github.com/acme/tools.git?access=fake-query#fragment\n',
  })
  const context = await resolveHindsightContext({
    workspace: path.join(f.root, 'repo'),
    env: {},
    home: f.home,
    configPath: f.configPath,
    runGit: git.runGit,
  })
  assert.equal(context.bankId, 'acme|acme:tools|https:::github.com:acme:tools.git')
  assert.equal(context.bankId.includes('fake-user'), false)
  assert.equal(context.bankId.includes('fake-password'), false)
  assert.equal(context.bankId.includes('fake-query'), false)
  assert.equal(context.bankId.includes('fragment'), false)
  assert.deepEqual(git.calls, [{
    args: ['config', '--get', 'remote.origin.url'],
    cwd: path.join(f.root, 'repo'),
  }])

  writeConfig(f.configPath, {
    serverMode: 'self-hosted',
    apiUrl: 'http://127.0.0.1:8888',
    bankIdTemplate: '{gitOwner}-{gitRepoFullName}-{repoUrl}',
  })
  const unknownOrigin = await resolveHindsightContext({
    workspace: path.join(f.root, 'repo'),
    env: {},
    home: f.home,
    configPath: f.configPath,
    runGit: fakeGit({ failOrigin: true }).runGit,
  })
  assert.equal(unknownOrigin.bankId, 'unknown-unknown-unknown')
})

test('optInOnly accepts tilde optInPaths by directory boundary but a static bankId does not opt in', async () => {
  const f = isolated()
  writeConfig(f.configPath, {
    serverMode: 'self-hosted',
    apiUrl: 'http://127.0.0.1:8888',
    bankId: 'static-bank',
    optInOnly: true,
    optInPaths: ['~/work'],
  })
  const approved = await resolveHindsightContext({
    workspace: path.join(f.home, 'work', 'project'),
    env: {},
    home: f.home,
    configPath: f.configPath,
    runGit: fakeGit().runGit,
  })
  assert.equal(approved.bankId, 'static-bank')
  assert.equal(approved.bankSource, 'bankId')
  assert.equal(approved.disabled, false)
  assert.equal(approved.disabledReason, null)

  const outside = await resolveHindsightContext({
    workspace: path.join(f.home, 'work-other', 'project'),
    env: {},
    home: f.home,
    configPath: f.configPath,
    runGit: fakeGit().runGit,
  })
  assert.equal(outside.bankId, 'static-bank')
  assert.equal(outside.bankSource, 'bankId')
  assert.equal(outside.disabled, true)
  assert.equal(outside.disabledReason, 'opt-in-only')
})

test('requireGitRepo disables only an explicit not-a-repo answer; probe failures stay enabled and mapped wins', async () => {
  const f = isolated()
  writeConfig(f.configPath, {
    serverMode: 'self-hosted',
    apiUrl: 'http://127.0.0.1:8888',
    requireGitRepo: true,
    mapPathToBank: { '~/mapped': 'mapped-bank' },
  })
  const nonGit = await resolveHindsightContext({
    workspace: path.join(f.home, 'loose', 'repo'),
    env: {},
    home: f.home,
    configPath: f.configPath,
    runGit: fakeGit({ failCommon: notGitRepoError() }).runGit,
  })
  assert.equal(nonGit.bankId, 'coding-agent::repo')
  assert.equal(nonGit.bankSource, 'template')
  assert.equal(nonGit.disabled, true)
  assert.equal(nonGit.disabledReason, 'not-git-repo')

  const unknown = await resolveHindsightContext({
    workspace: path.join(f.home, 'loose', 'repo'),
    env: {},
    home: f.home,
    configPath: f.configPath,
    runGit: fakeGit({ failCommon: Object.assign(new Error('spawn git ENOENT'), { code: 'ENOENT' }) }).runGit,
  })
  assert.equal(unknown.bankId, 'coding-agent::repo')
  assert.equal(unknown.bankSource, 'template')
  assert.equal(unknown.disabled, false)
  assert.equal(unknown.disabledReason, null)

  const genericFailure = await resolveHindsightContext({
    workspace: path.join(f.home, 'loose', 'repo'),
    env: {},
    home: f.home,
    configPath: f.configPath,
    runGit: fakeGit({ failCommon: true }).runGit,
  })
  assert.equal(genericFailure.bankId, 'coding-agent::repo')
  assert.equal(genericFailure.bankSource, 'template')
  assert.equal(genericFailure.disabled, false)
  assert.equal(genericFailure.disabledReason, null)

  const gitRepo = await resolveHindsightContext({
    workspace: path.join(f.home, 'loose', 'repo'),
    env: {},
    home: f.home,
    configPath: f.configPath,
    runGit: fakeGit({ commonDir: '.git\n' }).runGit,
  })
  assert.equal(gitRepo.bankId, 'coding-agent::repo')
  assert.equal(gitRepo.bankSource, 'template')
  assert.equal(gitRepo.disabled, false)
  assert.equal(gitRepo.disabledReason, null)

  const mappedGit = fakeGit({ failCommon: true })
  const mapped = await resolveHindsightContext({
    workspace: path.join(f.home, 'mapped', 'sub'),
    env: {},
    home: f.home,
    configPath: f.configPath,
    runGit: mappedGit.runGit,
  })
  assert.equal(mapped.bankId, 'mapped-bank')
  assert.equal(mapped.bankSource, 'mapPathToBank')
  assert.equal(mapped.disabled, false)
  assert.equal(mappedGit.calls.length, 1)
  assert.deepEqual(mappedGit.calls[0].args, ['rev-parse', '--git-common-dir'])
})

test('paths overrides connection fields after bank resolution, longest prefix wins and non-connection fields are ignored', async () => {
  const f = isolated()
  writeConfig(f.configPath, {
    serverMode: 'cloud',
    apiToken: 'fake-base-token',
    bankId: 'top-bank',
    paths: {
      '~/work': {
        serverMode: 'self-hosted',
        apiUrl: 'https://work.example/base/',
        apiToken: 'fake-work-token',
        apiHeaders: { 'X-Work': '1', 'X-Bad': 9 },
        bankId: 'ignored-path-bank',
      },
      '~/work/client': {
        serverMode: 'daemon',
        apiPort: 9555,
      },
    },
  })
  const daemonPath = await resolveHindsightContext({
    workspace: path.join(f.home, 'work', 'client', 'repo'),
    env: {},
    home: f.home,
    configPath: f.configPath,
    runGit: fakeGit().runGit,
  })
  assert.equal(daemonPath.bankId, 'top-bank')
  assert.equal(daemonPath.bankSource, 'bankId')
  assert.equal(daemonPath.serverMode, 'daemon')
  assert.equal(daemonPath.apiUrl, 'http://127.0.0.1:9555')
  assert.equal(daemonPath.apiToken, 'fake-base-token')
  assert.deepEqual(daemonPath.apiHeaders, {})
  assert.equal(daemonPath.disabled, false)

  const workPath = await resolveHindsightContext({
    workspace: path.join(f.home, 'work', 'other', 'repo'),
    env: {},
    home: f.home,
    configPath: f.configPath,
    runGit: fakeGit().runGit,
  })
  assert.equal(workPath.bankId, 'top-bank')
  assert.equal(workPath.bankSource, 'bankId')
  assert.equal(workPath.serverMode, 'self-hosted')
  assert.equal(workPath.apiUrl, 'https://work.example/base')
  assert.equal(workPath.apiToken, 'fake-work-token')
  assert.deepEqual(workPath.apiHeaders, { 'X-Work': '1' })
  assert.equal(workPath.disabled, false)
})

test('workspace resolves relative paths and invalid values throw invalid-workspace', async () => {
  const f = isolated()
  const context = await resolveHindsightContext({
    workspace: 'relative/project',
    env: {},
    home: f.home,
    configPath: f.configPath,
    runGit: fakeGit({ failCommon: true }).runGit,
  })
  assert.equal(context.workspace, path.resolve('relative/project'))
  assert.equal(context.configExists, false)

  for (const workspace of [42, '', '   ', 'x'.repeat(4097), 'bad\0path']) {
    const error = await captureError(resolveHindsightContext({
      workspace,
      env: {},
      home: f.home,
      configPath: f.configPath,
      runGit: fakeGit().runGit,
    }))
    assert.ok(error instanceof HindsightError)
    assert.equal(error.code, 'invalid-workspace')
  }
})

test('invalid config JSON and non-object configs throw config-invalid without leaking tokens', async () => {
  const f = isolated()
  const secret = 'fake-config-secret-token'
  writeConfig(f.configPath, `{"apiToken":"${secret}",`)
  const invalid = await captureError(resolveHindsightContext({
    workspace: null,
    env: {},
    home: f.home,
    configPath: f.configPath,
    runGit: fakeGit().runGit,
  }))
  assert.ok(invalid instanceof HindsightError)
  assert.equal(invalid.code, 'config-invalid')
  assert.equal(invalid.details.configPath, f.configPath)
  assert.equal(String(invalid.message).includes(secret), false)
  assert.equal(JSON.stringify({ message: invalid.message, details: invalid.details, stack: invalid.stack }).includes(secret), false)

  writeConfig(f.configPath, `["${secret}"]`)
  const nonObject = await captureError(resolveHindsightContext({
    workspace: null,
    env: {},
    home: f.home,
    configPath: f.configPath,
    runGit: fakeGit().runGit,
  }))
  assert.ok(nonObject instanceof HindsightError)
  assert.equal(nonObject.code, 'config-invalid')
  assert.equal(String(nonObject.message).includes(secret), false)
  assert.equal(JSON.stringify(nonObject.details).includes(secret), false)
})

test('client methods use expected methods, URLs, bodies and protected headers (including URL encoding)', async () => {
  const base = 'https://hindsight.example.test/prefix/'
  const token = 'fake-client-secret-token'
  const payloads = [
    { banks: [] },
    { bank_id: 'team/repo:1' },
    { roots: [] },
    { results: [], total: 0 },
    { results: [], total: 0 },
    { id: 'folder/page#1?x', body: 'hello' },
    { results: ['recalled'] },
    { results: [] },
    { answer: 'because' },
    { items: [], total: 0 },
    { items: [], total: 0 },
    { operations: [], total: 0 },
    { operations: [], total: 0 },
  ]
  const { fetchImpl, calls } = recordingFetch((_url, _init, index) => {
    if (index === 0) return jsonResponse(payloads[index], { jsonOnly: true })
    return jsonResponse(payloads[index])
  })
  const client = createHindsightClient({
    apiUrl: base,
    apiToken: token,
    apiHeaders: {
      'X-Custom': 'yes',
      'X-Number': 7,
      Authorization: 'Bearer bogus-value',
    },
    fetchImpl,
    timeoutMs: 1000,
  })

  const bank = 'team/repo:1'
  const encodedBank = 'team%2Frepo%3A1'
  const results = []
  results.push(await client.listBanks())
  results.push(await client.stats(bank))
  results.push(await client.pagesTree(bank))
  results.push(await client.pagesSearch(bank, 'hello world & more', { limit: 999 }))
  results.push(await client.pagesSearch(bank, 'second', { limit: 0 }))
  results.push(await client.page(bank, 'folder/page#1?x'))
  results.push(await client.recall(bank, 'what now?', { maxTokens: 321 }))
  results.push(await client.recall(bank, 'default budget'))
  results.push(await client.reflect(bank, 'why did it change?'))
  results.push(await client.documents(bank))
  results.push(await client.documents(bank, { limit: 999, offset: 7, q: 'needle in/hay' }))
  results.push(await client.operations(bank))
  results.push(await client.operations(bank, { limit: 10, offset: 3 }))

  assert.deepEqual(results, payloads)

  const root = 'https://hindsight.example.test/prefix'
  const bankRoot = `${root}/v1/default/banks/${encodedBank}`
  assert.deepEqual(calls.map((call) => [call.method, call.url]), [
    ['GET', `${root}/v1/default/banks`],
    ['GET', `${bankRoot}/stats`],
    ['GET', `${bankRoot}/pages/tree`],
    ['GET', `${bankRoot}/pages/search?q=hello+world+%26+more&limit=50`],
    ['GET', `${bankRoot}/pages/search?q=second&limit=1`],
    ['GET', `${bankRoot}/pages/${encodeURIComponent('folder/page#1?x')}`],
    ['POST', `${bankRoot}/memories/recall`],
    ['POST', `${bankRoot}/memories/recall`],
    ['POST', `${bankRoot}/reflect`],
    ['GET', `${bankRoot}/documents?limit=50&offset=0`],
    ['GET', `${bankRoot}/documents?limit=100&offset=7&q=needle+in%2Fhay`],
    ['GET', `${bankRoot}/operations?limit=50&offset=0`],
    ['GET', `${bankRoot}/operations?limit=10&offset=3`],
  ])
  assert.equal(calls[6].body, JSON.stringify({ query: 'what now?', max_tokens: 321 }))
  assert.equal(calls[7].body, JSON.stringify({ query: 'default budget', max_tokens: 1000 }))
  assert.equal(calls[8].body, JSON.stringify({ query: 'why did it change?', include: { facts: {} } }))

  for (const call of calls) {
    assert.equal(call.redirect, 'error')
    const lowerNames = Object.keys(call.headers).map((name) => name.toLowerCase())
    assert.equal(lowerNames.filter((name) => name === 'authorization').length, 1)
    assert.equal(call.headers.Authorization, `Bearer ${token}`)
    assert.equal(call.headers.Accept, 'application/json')
    assert.equal(call.headers['X-Custom'], 'yes')
    assert.equal('X-Number' in call.headers, false)
    if (call.method === 'POST') {
      assert.equal(call.headers['Content-Type'], 'application/json')
    } else {
      assert.equal('Content-Type' in call.headers, false)
    }
  }
})

test('client sets redirect:error in fetch init so custom headers are never forwarded to a redirect target', async () => {
  const { fetchImpl, calls } = recordingFetch(() => jsonResponse({ banks: [] }))
  const client = createHindsightClient({
    apiUrl: 'https://h.example',
    apiToken: 'fake-client-secret-token',
    apiHeaders: { 'X-Custom': 'secret-header-value' },
    fetchImpl,
  })
  assert.deepEqual(await client.listBanks(), { banks: [] })
  assert.equal(calls.length, 1)
  assert.equal(calls[0].redirect, 'error')
})

test('HTTP errors expose status, redact and bound token-bearing response text', async () => {
  const token = 'fake-client-secret-token'
  const secretBody = `denied for Bearer ${token} ${'x'.repeat(500)} ${token}`
  const { fetchImpl } = recordingFetch(() => textResponse(secretBody, 401))
  const client = createHindsightClient({ apiUrl: 'https://h.example', apiToken: token, fetchImpl })
  const error = await captureError(client.stats('bank'))
  assert.ok(error instanceof HindsightError)
  assert.equal(error.code, 'http')
  assert.equal(error.status, 401)
  assert.equal(error.details.status, 401)
  assert.match(error.message, /HTTP 401/)
  assert.match(error.message, /\[redacted\]/)
  assert.equal(error.message.includes(token), false)
  assert.equal(error.message.length <= 400, true)
  assert.equal(JSON.stringify({ message: error.message, details: error.details, stack: error.stack }).includes(token), false)

  const direct = new HindsightError('sample', 'sample message', { status: 418, extra: true })
  assert.equal(direct.code, 'sample')
  assert.equal(direct.status, 418)
  assert.equal(direct.details.status, 418)
  assert.equal(new HindsightError('sample', 'no details').status, undefined)
})

test('timeout and caller abort use HindsightError codes and do not leak tokens or hang', async () => {
  const token = 'fake-client-secret-token'
  const client = createHindsightClient({
    apiUrl: 'https://h.example',
    apiToken: token,
    fetchImpl: () => new Promise(() => {}),
    timeoutMs: 5000,
  })

  const started = Date.now()
  const timeout = await captureError(client.stats('bank', { timeoutMs: 25 }))
  assert.ok(Date.now() - started < 1500)
  assert.ok(timeout instanceof HindsightError)
  assert.equal(timeout.code, 'timeout')
  assert.equal(timeout.details.timeoutMs, 25)
  assert.equal(JSON.stringify({ message: timeout.message, details: timeout.details }).includes(token), false)

  const controller = new AbortController()
  const abortStarted = Date.now()
  const abortPromise = client.stats('bank', { signal: controller.signal, timeoutMs: 5000 })
  setTimeout(() => controller.abort(), 20)
  const aborted = await captureError(abortPromise)
  assert.ok(Date.now() - abortStarted < 1500)
  assert.ok(aborted instanceof HindsightError)
  assert.equal(aborted.code, 'aborted')
  assert.equal(JSON.stringify({ message: aborted.message, details: aborted.details }).includes(token), false)

  controller.abort()
  const calls = []
  const preAborted = createHindsightClient({
    apiUrl: 'https://h.example',
    apiToken: token,
    fetchImpl: async (...args) => { calls.push(args); return jsonResponse({}) },
  })
  const alreadyAborted = await captureError(preAborted.stats('bank', { signal: controller.signal }))
  assert.equal(alreadyAborted.code, 'aborted')
  assert.equal(calls.length, 0)
})

test('invalid JSON and network errors are coded without propagating raw errors or tokens', async () => {
  const token = 'fake-client-secret-token'
  const invalidClient = createHindsightClient({
    apiUrl: 'https://h.example',
    apiToken: token,
    fetchImpl: async () => textResponse(`{not json ${token}`, 200),
  })
  const invalid = await captureError(invalidClient.stats('bank'))
  assert.ok(invalid instanceof HindsightError)
  assert.equal(invalid.code, 'invalid-response')
  assert.equal(JSON.stringify({ message: invalid.message, details: invalid.details, stack: invalid.stack }).includes(token), false)

  const networkClient = createHindsightClient({
    apiUrl: 'https://h.example',
    apiToken: token,
    fetchImpl: async () => { throw new Error(`socket failed while sending ${token}`) },
  })
  const network = await captureError(networkClient.stats('bank'))
  assert.ok(network instanceof HindsightError)
  assert.equal(network.code, 'network')
  assert.equal(JSON.stringify({ message: network.message, details: network.details, stack: network.stack }).includes(token), false)
})

test('client exposes health, version, timeseries and memory list endpoints for the observatory', async () => {
  const payloads = {
    health: { status: 'healthy' },
    version: { api_version: '1.4.1' },
    timeseries: { bank_id: 'team/repo:1', period: '30d', buckets: [] },
    memories: { items: [], total: 0, limit: 100, offset: 5 },
  }
  const { fetchImpl, calls } = recordingFetch((url) => {
    if (url.endsWith('/health')) return jsonResponse(payloads.health)
    if (url.endsWith('/version')) return jsonResponse(payloads.version)
    if (url.includes('/stats/memories-timeseries')) return jsonResponse(payloads.timeseries)
    if (url.includes('/memories/list')) return jsonResponse(payloads.memories)
    throw new Error('unexpected url ' + url)
  })
  const client = createHindsightClient({ apiUrl: 'https://hindsight.example.test/', apiToken: 'token-1234', fetchImpl })
  assert.deepEqual(await client.health(), payloads.health)
  assert.deepEqual(await client.version(), payloads.version)
  assert.deepEqual(await client.timeseries('team/repo:1', { period: '30d' }), payloads.timeseries)
  assert.deepEqual(await client.timeseries('team/repo:1', { period: 'weird' }), payloads.timeseries)
  assert.deepEqual(await client.memoriesList('team/repo:1', { limit: 999, offset: 5, q: 'a b' }), payloads.memories)
  const root = 'https://hindsight.example.test'
  const bankRoot = `${root}/v1/default/banks/team%2Frepo%3A1`
  assert.deepEqual(calls.map((call) => [call.method, call.url]), [
    ['GET', `${root}/health`],
    ['GET', `${root}/version`],
    ['GET', `${bankRoot}/stats/memories-timeseries?period=30d&time_field=created_at`],
    ['GET', `${bankRoot}/stats/memories-timeseries?period=7d&time_field=created_at`],
    ['GET', `${bankRoot}/memories/list?limit=100&offset=5&q=a+b`],
  ])
  for (const call of calls) {
    assert.equal(call.headers.Authorization, 'Bearer token-1234')
    assert.equal(call.redirect, 'error')
  }
})
