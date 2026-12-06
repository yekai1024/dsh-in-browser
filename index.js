/**
 * Host side: hands the browser a short-lived URL for DSH, then asks the OS to
 * open it in the default browser.
 */

import { spawn } from 'node:child_process'

export const name = 'dsh-in-browser'
export const inject = ['webServer', 'connection']

const OPEN_PATH = '/dsh-in-browser/open'

/** Strip secrets before handing an environment to a detached child. */
function scrubbedEnv() {
  const env = {}
  for (const [key, value] of Object.entries(process.env)) {
    if (value === undefined) continue
    if (/KEY|PASSWORD|SECRET|TOKEN/i.test(key)) continue
    if (key.toUpperCase().startsWith('DSH_')) continue
    env[key] = value
  }
  return env
}

/** Open a URL in the system browser without waiting for it to exit. */
function openInDefaultBrowser(url, logger) {
  return new Promise((resolve) => {
    let child
    try {
      if (process.platform === 'win32') {
        // `start` is a cmd builtin; the empty string is the window title slot,
        // which keeps a quoted URL from being read as one.
        child = spawn('cmd', ['/c', 'start', '', url], {
          detached: true, stdio: 'ignore', windowsHide: true, env: scrubbedEnv(),
        })
      } else if (process.platform === 'darwin') {
        child = spawn('open', [url], { detached: true, stdio: 'ignore', env: scrubbedEnv() })
      } else {
        child = spawn('xdg-open', [url], { detached: true, stdio: 'ignore', env: scrubbedEnv() })
      }
    } catch (error) {
      logger?.warn?.('dsh-in-browser: spawn threw: %s', String(error))
      resolve({ ok: false, reason: String(error?.message ?? error) })
      return
    }
    let settled = false
    const timers = []
    const finish = (result) => {
      if (settled) return
      settled = true
      for (const timer of timers) clearTimeout(timer)
      child.unref?.()
      resolve(result)
    }
    child.once('error', (error) => finish({ ok: false, reason: String(error?.message ?? error) }))
    // The launcher only has to survive long enough to hand the URL over; a
    // browser that starts slowly is not a failure of this route.
    child.once('spawn', () => timers.push(setTimeout(() => finish({ ok: true }), 400)))
    timers.push(setTimeout(() => finish({ ok: true }), 1200))
  })
}

/** The Host's own already-authenticated URL, or undefined when unavailable. */
function authenticatedUrl(ctx) {
  const connection = Reflect.get(ctx, 'connection')
  const webServer = Reflect.get(ctx, 'webServer')
  if (typeof connection?.authenticatedUrl !== 'function') return undefined
  const port = webServer?.port
  if (typeof port !== 'number') return undefined
  const protocol = typeof webServer?.protocol === 'string' ? webServer.protocol : 'http:'
  return connection.authenticatedUrl(`${protocol}//127.0.0.1:${String(port)}`)
}

/** Reject a request that did not come from an authenticated browser. */
function rejected(ctx, req, res) {
  const connection = Reflect.get(ctx, 'connection')
  const rejection = typeof connection?.requestRejection === 'function'
    ? connection.requestRejection(req)
    : undefined
  if (rejection === undefined) return false
  res.statusCode = rejection
  res.end()
  return true
}

function sendJson(res, status, payload) {
  res.statusCode = status
  res.setHeader('content-type', 'application/json; charset=utf-8')
  res.setHeader('cache-control', 'no-store')
  res.end(JSON.stringify(payload))
}

function registerRoutes(ctx) {
  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: OPEN_PATH,
    handler: async (req, res) => {
      if (rejected(ctx, req, res)) return
      if (req.method !== 'POST') {
        res.statusCode = 405
        res.setHeader('allow', 'POST')
        res.end()
        return
      }

      const url = authenticatedUrl(ctx)
      if (url === undefined) {
        sendJson(res, 503, {
          ok: false,
          code: 'unavailable',
          reason: 'The Host has not bound a web server yet.',
        })
        return
      }

      // Drain the request body so the connection is not left half-read.
      for await (const _chunk of req) { /* no body is expected */ }

      const opened = await openInDefaultBrowser(url, ctx.logger)
      if (!opened.ok) {
        sendJson(res, 500, { ok: false, code: 'launch-failed', reason: opened.reason })
        return
      }
      // The URL carries a bearer credential: never echo it back to the page.
      sendJson(res, 200, { ok: true })
    },
  }), 'dsh-in-browser: POST ' + OPEN_PATH)
}

export function apply(ctx) {
  registerRoutes(ctx)
}
