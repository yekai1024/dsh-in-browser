/**
 * Host side: hands the browser a short-lived URL for DSH, then asks the OS to
 * open it in the default browser.
 */

import { spawn } from 'node:child_process'

export const name = 'dsh-in-browser'
export const inject = ['webServer']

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

/**
 * Collect the Host's signed entry URL from the credential providers mounted on
 * this composition. Since DSH 0.3.0-rc.1 the signed URL is contributed by the
 * Token provider over the `webserver/entry-url` event — the same mechanism the
 * WebApp uses to hand off the browser at startup — and authentication of this
 * route itself is enforced by the web server's admission layer.
 * Returns undefined when the listener has not bound a port yet or no provider
 * contributed a URL.
 */
function authenticatedUrl(ctx) {
  const webServer = Reflect.get(ctx, 'webServer')
  if (typeof webServer?.getOrigin !== 'function') return undefined
  let origin
  try {
    origin = webServer.getOrigin()
  } catch {
    return undefined // the listener has not bound a port yet
  }
  const entries = []
  try {
    ctx.emit(webServer, 'webserver/entry-url', origin, entries)
  } catch (error) {
    ctx.logger?.warn?.('dsh-in-browser: entry-url collection failed: %s', String(error))
    return undefined
  }
  return entries.find((entry) => typeof entry?.url === 'string')?.url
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
