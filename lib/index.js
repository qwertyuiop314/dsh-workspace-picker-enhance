/**
 * dsh-workspace-picker-enhance — host half.
 *
 * Adds HTTP routes used by the enhanced workspace directory browser:
 *   GET  /plugins/workspace-picker-enhance/roots
 *   GET  /plugins/workspace-picker-enhance/list?path=...
 *   POST /plugins/workspace-picker-enhance/mkdir   { path, name }
 *
 * The routes are served by the same web server as the DSH GUI, so the browser
 * client can fetch them from the page origin. They provide cross-drive/root
 * enumeration plus per-directory permission and system-directory metadata.
 * The mkdir route is the plugin's only write operation: it creates exactly one
 * child directory under an existing, fully qualified parent and never
 * overwrites, renames, or deletes anything.
 */
import { promises as fs, constants } from 'node:fs'
import { homedir } from 'node:os'
import path, { posix, win32 } from 'node:path'

export const name = 'workspace-picker-enhance'
export const inject = []

/** Maximum directory entries returned in one listing response. */
const MAX_ENTRIES = 1000

/** Maximum accepted JSON body for the directory-creation route (bytes). */
const MAX_BODY_BYTES = 16 * 1024

/** Longest accepted single directory name (Win32 segment limit; POSIX allows more). */
const MAX_NAME_LENGTH = 255

const SENSITIVE = {
  win32: [
    'Windows', 'System32', 'SysWOW64', 'Program Files', 'Program Files (x86)',
    'ProgramData', 'PerfLogs', 'Recovery', '$Recycle.Bin',
    'System Volume Information', 'Config.Msi'
  ],
  linux: [
    'etc', 'boot', 'sys', 'proc', 'dev', 'root', 'lost+found', 'sbin', 'bin',
    'lib', 'lib64', 'usr', 'var', 'run', 'tmp'
  ],
  darwin: [
    'System', 'etc', 'boot', 'sbin', 'bin', 'usr', 'var', 'private',
    'cores'
  ]
}

function isSystemEntry(name, platform) {
  const list = (SENSITIVE[platform] || SENSITIVE.linux).map((item) => item.toLowerCase())
  return list.includes(String(name).toLowerCase())
}

/*
 * Directory creation is this plugin's only write operation. It mirrors the DSH
 * browse capability's semantics — an existing, fully qualified parent plus one
 * non-blank path segment — and refuses to overwrite or touch anything outside
 * that parent directory.
 */

/** Windows device names that can never be a directory name on any drive. */
const WINDOWS_RESERVED_NAME = /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\..*)?$/i

/** Control characters are never a usable folder name on any platform. */
const CONTROL_CHARACTERS = /[\u0000-\u001f\u007f]/

/** Message text of an unknown thrown value. */
function messageOf(error) {
  return String((error && error.message) || error)
}

/** Build a coded failure the route layer maps onto an HTTP status. */
function failure(code, status, message) {
  const error = new Error(message)
  error.code = code
  error.status = status
  return error
}

/**
 * Validate one directory name for the target platform.
 * @param {unknown} name - candidate single path segment.
 * @param {string} platform - host platform.
 * @returns {string | null} failure code, or null when the name is usable.
 */
export function validateDirectoryName(name, platform = process.platform) {
  if (typeof name !== 'string') return 'invalid-name'
  if (name.length === 0 || name.length > MAX_NAME_LENGTH) return 'invalid-name'
  if (name.trim() === '' || name !== name.trim()) return 'invalid-name'
  if (name === '.' || name === '..') return 'invalid-name'
  if (/[/\\]/.test(name)) return 'invalid-name'
  if (CONTROL_CHARACTERS.test(name)) return 'invalid-name'
  if (platform === 'win32') {
    if (/[<>:"|?*]/.test(name)) return 'invalid-name'
    if (/[. ]$/.test(name)) return 'invalid-name'
    if (WINDOWS_RESERVED_NAME.test(name)) return 'invalid-name'
  }
  return null
}

/**
 * True when the path names one fixed filesystem location regardless of the
 * process working directory: POSIX-absolute on POSIX; on Windows only
 * drive-qualified (`C:\…`) or complete UNC (`\\server\share…`) forms.
 * @param {unknown} target - candidate parent path.
 * @param {string} platform - host platform.
 * @returns {boolean} whether the parent is fully qualified.
 */
export function isFullyQualifiedPath(target, platform = process.platform) {
  if (typeof target !== 'string' || target === '') return false
  if (platform === 'win32') {
    return win32.isAbsolute(target) && /^(?:[A-Za-z]:[\\/]|[\\/]{2}[^\\/]+[\\/]+[^\\/]+)/.test(target)
  }
  return posix.isAbsolute(target)
}

/**
 * Create one child directory inside an existing parent directory.
 * @param {unknown} parentPath - existing parent directory (host-absolute).
 * @param {unknown} name - single non-blank path segment.
 * @param {string} platform - host platform.
 * @returns {Promise<{ path: string, name: string }>} the created directory.
 */
export async function createDirectory(parentPath, name, platform = process.platform) {
  if (!isFullyQualifiedPath(parentPath, platform)) {
    throw failure('invalid-parent', 400, 'parent path must be fully qualified')
  }
  const nameIssue = validateDirectoryName(name, platform)
  if (nameIssue !== null) {
    throw failure(nameIssue, 400, `"${String(name)}" is not a single valid path segment`)
  }
  const parent = path.resolve(parentPath)
  let info
  try {
    info = await fs.stat(parent)
  } catch {
    throw failure('parent-not-found', 404, `parent directory does not exist: ${parent}`)
  }
  if (!info.isDirectory()) {
    throw failure('parent-not-found', 404, `parent is not a directory: ${parent}`)
  }
  const target = path.join(parent, name)
  try {
    await fs.mkdir(target)
  } catch (error) {
    const code = error && typeof error === 'object' && 'code' in error ? error.code : undefined
    if (code === 'EEXIST') throw failure('directory-exists', 409, `target already exists: ${target}`)
    if (code === 'ENOENT') throw failure('parent-not-found', 404, `parent directory does not exist: ${parent}`)
    if (code === 'EACCES' || code === 'EPERM') throw failure('permission-denied', 403, `not permitted to create: ${target}`)
    if (code === 'ENAMETOOLONG' || code === 'EINVAL') throw failure('invalid-name', 400, `invalid name for: ${target}`)
    throw failure('create-failed', 500, `cannot create ${target}: ${messageOf(error)}`)
  }
  return { path: target, name }
}

/**
 * Read and parse a small JSON request body.
 * @param {object} req - Node request stream.
 * @param {number} limit - maximum accepted body size in bytes.
 * @returns {Promise<unknown>} parsed JSON body.
 */
function readJsonBody(req, limit = MAX_BODY_BYTES) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let size = 0
    let settled = false
    const settle = (fn, value) => {
      if (settled) return
      settled = true
      fn(value)
    }
    req.on('data', (chunk) => {
      if (settled) return
      size += chunk.length
      if (size > limit) {
        settle(reject, failure('invalid-body', 413, 'request body is too large'))
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => {
      try {
        settle(resolve, JSON.parse(Buffer.concat(chunks).toString('utf8')))
      } catch {
        settle(reject, failure('invalid-body', 400, 'request body is not valid JSON'))
      }
    })
    req.on('error', () => settle(reject, failure('invalid-body', 400, 'cannot read request body')))
  })
}

function send(res, status, obj) {
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
  })
  res.end(JSON.stringify(obj))
}

function param(req, key) {
  try {
    return new URL(req.url ?? '/', 'http://x').searchParams.get(key)
  } catch {
    return null
  }
}

/**
 * Minimal same-origin / loopback guard for the file-enumeration routes.
 * This is not a substitute for real authentication: it only reduces
 * drive-by requests when DSH is accidentally bound beyond loopback.
 */
function isTrustedRequest(req) {
  const address = req.socket?.remoteAddress || ''
  if (address === '127.0.0.1' || address === '::1' || address === '::ffff:127.0.0.1') return true
  const host = req.headers?.host || ''
  const origin = req.headers?.origin || ''
  if (!origin) return false
  try {
    return new URL(origin).host === host
  } catch {
    return false
  }
}

/** True when a hostname (no port) names the local machine. */
function isLoopbackHostname(hostname) {
  if (typeof hostname !== 'string' || hostname === '') return false
  const value = hostname.toLowerCase().replace(/^\[|\]$/g, '')
  return value === '127.0.0.1' || value === 'localhost' || value === '::1'
}

/** True when a Host header (name plus optional port) names the local machine. */
function hostHeaderIsLoopback(header) {
  if (typeof header !== 'string' || header === '') return false
  try {
    return isLoopbackHostname(new URL('http://' + header).hostname)
  } catch {
    return false
  }
}

/**
 * Stricter guard for the directory-creation route. The read routes keep their
 * original loopback / same-origin check, but a state-changing route also has
 * to resist a page — or a DNS-rebinding host — running on this same machine:
 *   - the request must arrive over loopback;
 *   - the Host header must be a loopback name, so a rebound external domain
 *     cannot address this server as if it were its own origin;
 *   - an Origin header, when present, must be loopback and same-origin, so a
 *     cross-site form or fetch cannot drive a creation;
 *   - the body must be application/json, which forces a CORS preflight for any
 *     cross-origin caller and so keeps browser "simple requests" out.
 */
function isTrustedWriteRequest(req) {
  const address = req.socket?.remoteAddress || ''
  if (address !== '127.0.0.1' && address !== '::1' && address !== '::ffff:127.0.0.1') return false
  const host = req.headers?.host
  if (!hostHeaderIsLoopback(host)) return false
  const origin = req.headers?.origin
  if (origin !== undefined) {
    let parsed
    try {
      parsed = new URL(origin)
    } catch {
      return false
    }
    if (!isLoopbackHostname(parsed.hostname)) return false
    if (parsed.host !== host) return false
  }
  const contentType = String(req.headers?.['content-type'] || '')
  return /^application\/json(?:\s*;|$)/i.test(contentType)
}

async function isReadable(target, platform) {
  try {
    if (platform === 'win32') {
      await fs.access(target, constants.R_OK)
    } else {
      await fs.access(target, constants.R_OK | constants.X_OK)
    }
    return true
  } catch {
    return false
  }
}

function buildCrumbs(target, platform) {
  const crumbs = []
  let current = target
  for (;;) {
    const parent = path.dirname(current)
    const name = parent === current
      ? (platform === 'win32' ? current.replace(/[\\/]+$/, '') || current : current)
      : path.basename(current)
    crumbs.unshift({ name, path: current, kind: 'dir' })
    if (parent === current) break
    current = parent
  }
  return crumbs
}

async function readDirectory(targetPath, platform) {
  const target = path.resolve(targetPath)
  let info
  try {
    info = await fs.stat(target)
  } catch (err) {
    err.status = 404
    throw err
  }
  if (!info.isDirectory()) {
    const err = new Error('not-a-directory')
    err.status = 404
    throw err
  }

  const sep = platform === 'win32' ? '\\' : '/'
  let realTarget
  try {
    realTarget = await fs.realpath(target)
  } catch {
    realTarget = target
  }

  const dirents = await fs.readdir(target, { withFileTypes: true })
  const entries = []

  for (const dirent of dirents) {
    let isDir = dirent.isDirectory()
    let loop = false
    if (!isDir && dirent.isSymbolicLink()) {
      const fullForStat = path.join(target, dirent.name)
      try {
        isDir = (await fs.stat(fullForStat)).isDirectory()
        if (isDir) {
          const realFull = await fs.realpath(fullForStat)
          loop = realFull === realTarget || realTarget.startsWith(realFull + sep)
        }
      } catch {
        isDir = false
      }
    }
    if (!isDir) continue

    const full = path.join(target, dirent.name)
    const readable = await isReadable(full, platform)
    entries.push({
      name: dirent.name,
      path: full,
      type: 'directory',
      hidden: dirent.name.startsWith('.'),
      readable,
      system: isSystemEntry(dirent.name, platform),
      loop,
    })
  }

  entries.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }))

  const truncated = entries.length > MAX_ENTRIES
  if (truncated) entries.length = MAX_ENTRIES

  return {
    path: target,
    sep,
    home: homedir(),
    platform,
    crumbs: buildCrumbs(target, platform),
    entries,
    truncated,
  }
}

async function listRoots(platform) {
  const home = homedir()
  const roots = []

  if (platform === 'win32') {
    for (let i = 65; i <= 90; i++) {
      const letter = String.fromCharCode(i)
      const root = `${letter}:\\`
      try {
        await fs.access(root)
        roots.push({
          name: `${letter}:`,
          path: root,
          kind: 'drive',
          readable: true,
          system: false,
        })
      } catch {
        // skip unavailable drives
      }
    }
  } else {
    roots.push({
      name: '/',
      path: '/',
      kind: 'root',
      readable: true,
      system: false,
    })
    const mountPoints = platform === 'darwin' ? ['/Volumes'] : ['/mnt', '/media']
    for (const mount of mountPoints) {
      try {
        const st = await fs.stat(mount)
        if (st.isDirectory()) {
          roots.push({
            name: mount,
            path: mount,
            kind: 'mount',
            readable: await isReadable(mount, platform),
            system: false,
          })
        }
      } catch {
        // optional mount directories may not exist
      }
    }
  }

  return {
    platform,
    separator: platform === 'win32' ? '\\' : '/',
    home,
    roots,
  }
}

export function apply(ctx) {
  const platform = process.platform

  let registered = false
  const registerWeb = () => {
    if (registered) return
    const webServer = ctx.get('webServer') ?? ctx.get('httpServer')
    if (webServer === undefined) return
    registered = true

    const route = (pathname, handler) => {
      ctx.effect(() => webServer.register({ kind: 'exact', path: pathname, handler }), 'workspace-picker-enhance: ' + pathname)
    }

    route('/plugins/workspace-picker-enhance/roots', async (req, res) => {
      if (!isTrustedRequest(req)) {
        send(res, 403, { error: 'forbidden' })
        return
      }
      try {
        send(res, 200, await listRoots(platform))
      } catch (err) {
        send(res, 500, { error: messageOf(err) })
      }
    })

    route('/plugins/workspace-picker-enhance/list', async (req, res) => {
      if (!isTrustedRequest(req)) {
        send(res, 403, { error: 'forbidden' })
        return
      }
      const target = param(req, 'path')
      if (!target) {
        send(res, 400, { error: 'missing path' })
        return
      }
      try {
        send(res, 200, await readDirectory(target, platform))
      } catch (err) {
        const status = err.status || 500
        send(res, status, { error: messageOf(err) })
      }
    })

    route('/plugins/workspace-picker-enhance/mkdir', async (req, res) => {
      if (req.method !== 'POST') {
        send(res, 405, { error: 'method-not-allowed' })
        return
      }
      if (!isTrustedWriteRequest(req)) {
        send(res, 403, { error: 'forbidden' })
        return
      }
      let body
      try {
        body = await readJsonBody(req)
      } catch (err) {
        send(res, err.status || 400, { error: err.code || 'invalid-body', message: messageOf(err) })
        return
      }
      if (body === null || typeof body !== 'object' || Array.isArray(body)) {
        send(res, 400, { error: 'invalid-body', message: 'expected a JSON object body' })
        return
      }
      try {
        send(res, 200, await createDirectory(body.path, body.name, platform))
      } catch (err) {
        send(res, err.status || 500, { error: err.code || 'create-failed', message: messageOf(err) })
      }
    })
  }

  // Some host versions expose the web server only after startup; retry on the
  // next tick if it is not available yet.
  if (ctx.get('webServer') ?? ctx.get('httpServer')) {
    registerWeb()
  } else {
    ctx.effect(() => {
      const timer = setInterval(() => {
        if (ctx.get('webServer') ?? ctx.get('httpServer')) {
          clearInterval(timer)
          registerWeb()
        }
      }, 250)
      return () => clearInterval(timer)
    }, 'workspace-picker-enhance: wait for web server')
  }
}
