import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { Readable } from 'node:stream'
import os from 'node:os'
import path from 'node:path'
import { apply, createDirectory, isFullyQualifiedPath, validateDirectoryName } from '../lib/index.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const rootDir = path.resolve(__dirname, '..')

function makeCtx() {
  const routes = new Map()
  const ctx = {
    get(key) {
      if (key === 'webServer') {
        return {
          register({ path, handler }) {
            routes.set(path, handler)
          },
        }
      }
      return undefined
    },
    effect(fn) {
      fn()
      return () => {}
    },
  }
  apply(ctx)
  return routes
}

function makeRes() {
  const state = { status: undefined, body: undefined }
  const res = {
    writeHead(code) { state.status = code },
    end(text) { state.body = JSON.parse(text) },
  }
  return { res, state }
}

async function callRoute(routes, pathname, query) {
  const handler = routes.get(pathname)
  assert.ok(handler, `route ${pathname} should be registered`)
  const req = {
    url: pathname + (query ? '?' + new URLSearchParams(query) : ''),
    socket: { remoteAddress: '127.0.0.1' },
  }
  const { res, state } = makeRes()
  await handler(req, res)
  return { status: state.status, body: state.body }
}

/**
 * POST one JSON body to a registered route. The fake request is a real
 * Readable stream, so the route's body reader sees genuine data/end events.
 * Default headers mimic the same-origin DSH page: loopback Host, JSON body.
 */
async function callPost(routes, pathname, rawBody, { remoteAddress = '127.0.0.1', headers = {} } = {}) {
  const handler = routes.get(pathname)
  assert.ok(handler, `route ${pathname} should be registered`)
  const req = Readable.from([Buffer.from(rawBody, 'utf8')])
  Object.assign(req, {
    url: pathname,
    method: 'POST',
    socket: { remoteAddress },
    headers: {
      host: '127.0.0.1:58584',
      'content-type': 'application/json',
      ...headers,
    },
  })
  const { res, state } = makeRes()
  await handler(req, res)
  return { status: state.status, body: state.body }
}

/** A throwaway directory under the OS temp root, removed by the caller. */
function tempDir() {
  return mkdtempSync(path.join(os.tmpdir(), 'wpe-test-'))
}

test('host routes are registered', () => {
  const routes = makeCtx()
  assert.ok(routes.has('/plugins/workspace-picker-enhance/roots'))
  assert.ok(routes.has('/plugins/workspace-picker-enhance/list'))
  assert.ok(routes.has('/plugins/workspace-picker-enhance/mkdir'))
})

test('roots returns platform, separator and at least the POSIX root on linux/darwin', async () => {
  const routes = makeCtx()
  const { status, body } = await callRoute(routes, '/plugins/workspace-picker-enhance/roots')
  assert.equal(status, 200)
  assert.equal(typeof body.platform, 'string')
  assert.ok(body.separator === '/' || body.separator === '\\')
  assert.ok(Array.isArray(body.roots))
  assert.ok(body.roots.length > 0)
  if (body.platform !== 'win32') {
    assert.ok(body.roots.some((r) => r.path === '/'))
  }
})

test('list returns directory metadata with permission and system flags', async () => {
  const routes = makeCtx()
  const root = process.platform === 'win32' ? path.parse(process.cwd()).root : '/'
  const { status, body } = await callRoute(routes, '/plugins/workspace-picker-enhance/list', { path: root })
  assert.equal(status, 200)
  assert.equal(body.path, path.resolve(root))
  assert.ok(Array.isArray(body.crumbs))
  assert.ok(Array.isArray(body.entries))
  for (const entry of body.entries) {
    assert.equal(entry.type, 'directory')
    assert.equal(typeof entry.readable, 'boolean')
    assert.equal(typeof entry.system, 'boolean')
    assert.equal(typeof entry.hidden, 'boolean')
    assert.equal(typeof entry.loop, 'boolean')
  }
  const etc = body.entries.find((e) => e.name === 'etc')
  if (etc) {
    assert.equal(etc.system, true)
  }
})

test('list returns 404 for a missing path', async () => {
  const routes = makeCtx()
  const { status, body } = await callRoute(routes, '/plugins/workspace-picker-enhance/list', { path: '/definitely-not-a-real-dsh-test-path-12345' })
  assert.equal(status, 404)
  assert.ok(body.error)
})

test('routes reject non-loopback requests without same-origin header', async () => {
  const routes = makeCtx()
  const handler = routes.get('/plugins/workspace-picker-enhance/roots')
  const { res, state } = makeRes()
  const req = {
    url: '/plugins/workspace-picker-enhance/roots',
    socket: { remoteAddress: '192.168.1.20' },
    headers: {},
  }
  await handler(req, res)
  assert.equal(state.status, 403)
  assert.equal(state.body.error, 'forbidden')
})

test('validateDirectoryName accepts ordinary folder names on both platforms', () => {
  for (const name of ['project', 'my folder', 'v1.2', '数据', 'a-b_c']) {
    assert.equal(validateDirectoryName(name, 'win32'), null, `${name} should be valid on win32`)
    assert.equal(validateDirectoryName(name, 'linux'), null, `${name} should be valid on linux`)
  }
  assert.equal(validateDirectoryName('a'.repeat(255), 'linux'), null)
})

test('validateDirectoryName rejects blank, traversal and separator names everywhere', () => {
  for (const name of ['', '   ', '.', '..', 'a/b', 'a\\b', 'x\u0000y', 'line\nbreak', 'a'.repeat(256), 42, null, undefined]) {
    assert.equal(validateDirectoryName(name, 'linux'), 'invalid-name', `expected ${String(name)} to be rejected`)
    assert.equal(validateDirectoryName(name, 'win32'), 'invalid-name', `expected ${String(name)} to be rejected on win32`)
  }
})

test('validateDirectoryName applies Win32-only restrictions', () => {
  for (const name of ['con', 'PRN', 'aux.txt', 'com1', 'LPT9', 'a?b', 'a*b', 'a<b', 'a>b', 'a:b', 'a"b', 'a|b', 'trailing.', 'trailing ', ' lead']) {
    assert.equal(validateDirectoryName(name, 'win32'), 'invalid-name', `expected ${name} to be rejected on win32`)
  }
  // POSIX allows these Win32-illegal characters; only the process/platform rules apply.
  for (const name of ['a?b', 'a*b', 'con', 'trailing.']) {
    assert.equal(validateDirectoryName(name, 'linux'), null, `expected ${name} to stay valid on linux`)
  }
})

test('isFullyQualifiedPath distinguishes fixed locations from cwd-relative forms', () => {
  assert.equal(isFullyQualifiedPath('C:\\Users', 'win32'), true)
  assert.equal(isFullyQualifiedPath('C:/Users', 'win32'), true)
  assert.equal(isFullyQualifiedPath('\\\\server\\share\\dir', 'win32'), true)
  assert.equal(isFullyQualifiedPath('\\rooted-without-drive', 'win32'), false)
  assert.equal(isFullyQualifiedPath('relative\\dir', 'win32'), false)
  assert.equal(isFullyQualifiedPath('/tmp/place', 'linux'), true)
  assert.equal(isFullyQualifiedPath('tmp/place', 'linux'), false)
  assert.equal(isFullyQualifiedPath('', 'linux'), false)
  assert.equal(isFullyQualifiedPath(undefined, 'linux'), false)
})

test('mkdir route creates one directory and returns its absolute path', async () => {
  const routes = makeCtx()
  const root = tempDir()
  try {
    const { status, body } = await callPost(routes, '/plugins/workspace-picker-enhance/mkdir', JSON.stringify({ path: root, name: 'new-folder' }))
    assert.equal(status, 200)
    assert.equal(body.name, 'new-folder')
    assert.equal(body.path, path.join(path.resolve(root), 'new-folder'))
    assert.ok(existsSync(body.path))
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('mkdir route rejects a duplicate with 409 directory-exists', async () => {
  const routes = makeCtx()
  const root = tempDir()
  try {
    const first = await callPost(routes, '/plugins/workspace-picker-enhance/mkdir', JSON.stringify({ path: root, name: 'dup' }))
    assert.equal(first.status, 200)
    const second = await callPost(routes, '/plugins/workspace-picker-enhance/mkdir', JSON.stringify({ path: root, name: 'dup' }))
    assert.equal(second.status, 409)
    assert.equal(second.body.error, 'directory-exists')
    assert.ok(second.body.message)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('mkdir route rejects invalid names and invalid parents', async () => {
  const routes = makeCtx()
  const root = tempDir()
  try {
    for (const name of ['', '  ', '..', 'a/b', 'a\\b']) {
      const { status, body } = await callPost(routes, '/plugins/workspace-picker-enhance/mkdir', JSON.stringify({ path: root, name }))
      assert.equal(status, 400, `name ${JSON.stringify(name)} should be rejected`)
      assert.equal(body.error, 'invalid-name')
    }
    const relative = await callPost(routes, '/plugins/workspace-picker-enhance/mkdir', JSON.stringify({ path: 'relative/place', name: 'x' }))
    assert.equal(relative.status, 400)
    assert.equal(relative.body.error, 'invalid-parent')
    const missing = await callPost(routes, '/plugins/workspace-picker-enhance/mkdir', JSON.stringify({ path: path.join(root, 'missing-parent'), name: 'x' }))
    assert.equal(missing.status, 404)
    assert.equal(missing.body.error, 'parent-not-found')
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('mkdir route refuses a non-directory parent', async () => {
  const routes = makeCtx()
  const root = tempDir()
  try {
    const filePath = path.join(root, 'plain-file')
    writeFileSync(filePath, 'x')
    const { status, body } = await callPost(routes, '/plugins/workspace-picker-enhance/mkdir', JSON.stringify({ path: filePath, name: 'child' }))
    assert.equal(status, 404)
    assert.equal(body.error, 'parent-not-found')
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('mkdir route rejects malformed bodies', async () => {
  const routes = makeCtx()
  for (const raw of ['not json', '[]', 'null']) {
    const { status, body } = await callPost(routes, '/plugins/workspace-picker-enhance/mkdir', raw)
    assert.equal(status, 400, `body ${raw} should be rejected`)
    assert.equal(body.error, 'invalid-body')
  }
  const huge = JSON.stringify({ path: '/tmp', name: 'a'.repeat(17 * 1024) })
  const oversized = await callPost(routes, '/plugins/workspace-picker-enhance/mkdir', huge)
  assert.equal(oversized.status, 413)
  assert.equal(oversized.body.error, 'invalid-body')
})

test('mkdir route is POST-only and rejects untrusted callers', async () => {
  const routes = makeCtx()
  const handler = routes.get('/plugins/workspace-picker-enhance/mkdir')
  const getState = makeRes()
  await handler({ url: '/plugins/workspace-picker-enhance/mkdir', method: 'GET', socket: { remoteAddress: '127.0.0.1' } }, getState.res)
  assert.equal(getState.state.status, 405)
  assert.equal(getState.state.body.error, 'method-not-allowed')
  const untrusted = await callPost(routes, '/plugins/workspace-picker-enhance/mkdir', JSON.stringify({ path: '/tmp', name: 'x' }), { remoteAddress: '192.168.1.20' })
  assert.equal(untrusted.status, 403)
  assert.equal(untrusted.body.error, 'forbidden')
})

test('mkdir route refuses cross-origin, rebound-host and non-JSON write attempts', async () => {
  const routes = makeCtx()
  const root = tempDir()
  const body = JSON.stringify({ path: root, name: 'attacker-folder' })
  try {
    const attacks = [
      ['cross-origin JSON fetch', { origin: 'https://evil.example' }],
      ['cross-origin simple request', { origin: 'https://evil.example', 'content-type': 'text/plain' }],
      ['DNS-rebound Host', { host: 'evil.example:58584', origin: 'http://evil.example:58584' }],
      ['non-JSON body type', { 'content-type': 'text/plain' }],
      ['missing Host header', { host: '' }],
      ['opaque origin', { origin: 'null' }],
    ]
    for (const [label, headers] of attacks) {
      const { status, body: responseBody } = await callPost(routes, '/plugins/workspace-picker-enhance/mkdir', body, { headers })
      assert.equal(status, 403, `${label} must be refused`)
      assert.equal(responseBody.error, 'forbidden')
      assert.equal(existsSync(path.join(root, 'attacker-folder')), false, `${label} must not create anything`)
    }
    const sameOrigin = await callPost(routes, '/plugins/workspace-picker-enhance/mkdir', JSON.stringify({ path: root, name: 'browser-created' }), { headers: { origin: 'http://127.0.0.1:58584' } })
    assert.equal(sameOrigin.status, 200)
    const localhost = await callPost(routes, '/plugins/workspace-picker-enhance/mkdir', JSON.stringify({ path: root, name: 'localhost-created' }), { headers: { host: 'localhost:58584', origin: 'http://localhost:58584' } })
    assert.equal(localhost.status, 200)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('createDirectory helper mirrors the route contract', async () => {
  const root = tempDir()
  try {
    const created = await createDirectory(root, 'helper-folder', process.platform)
    assert.equal(created.path, path.join(path.resolve(root), 'helper-folder'))
    await assert.rejects(createDirectory(root, 'helper-folder', process.platform), (error) => error.code === 'directory-exists' && error.status === 409)
    await assert.rejects(createDirectory('relative', 'x', process.platform), (error) => error.code === 'invalid-parent')
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('client file exists and contains required registration points', () => {
  const clientPath = path.join(rootDir, 'lib/client.js')
  assert.ok(existsSync(clientPath))
  const source = readFileSync(clientPath, 'utf8')
  assert.match(source, /conversation\.hero\.workspace\.directoryFlow/)
  assert.match(source, /sidebar\.workspaces\.directoryFlow/)
  assert.match(source, /priority:\s*-1/)
  assert.match(source, /无法访问此文件夹/)
  assert.match(source, /系统目录，修改可能影响系统稳定性/)
  // New-folder surface: API call, both dictionaries, dialog copy and helper wiring.
  assert.match(source, /workspace-picker-enhance\/mkdir/)
  assert.match(source, /'browser\.newFolder': '新建文件夹'/)
  assert.match(source, /'browser\.newFolder': 'New folder'/)
  assert.match(source, /createDirectory: \(path, name\) => api\.mkdir/)
  assert.doesNotMatch(source, /new folder is not available in enhanced mode/)
  // IME confirmation must not submit a half-composed folder name.
  assert.match(source, /onCompositionStart/)
  assert.match(source, /composingFolderName\.current/)
  // A replaced bundle must refresh the existing style tag instead of skipping CSS.
  assert.match(source, /style\.textContent = CSS/)
})

test('package metadata is complete for a DSH bundle plugin', () => {
  const pkg = JSON.parse(readFileSync(path.join(rootDir, 'package.json'), 'utf8'))
  assert.equal(pkg.name, 'dsh-workspace-picker-enhance')
  assert.ok(pkg.main)
  assert.ok(pkg.exports['./client'])
  assert.ok(pkg.dsh.bundle.patch)
  assert.ok(pkg.dsh.client.platform === 'web')
  assert.ok(existsSync(path.join(rootDir, 'cordis.patch.yml')))
})
