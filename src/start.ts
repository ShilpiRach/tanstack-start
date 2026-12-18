import { createCsrfMiddleware, createMiddleware, createStart } from '@tanstack/react-start'
import { setResponseHeader } from '@tanstack/react-start/server'

// Adds a response header to every request handled by TanStack Start
// (SSR pages, server routes, and server functions).
const proxyHeaderMiddleware = createMiddleware().server(({ next }) => {
  setResponseHeader('x-builder-apps-proxy', 'active')
  return next()
})

// App Service Builder (and most reverse proxies) forward the public host only in
// X-Forwarded-Host, while Host is an internal name. TanStack Start's CSRF middleware
// compares Origin with the request URL origin by default, so it would reject every
// same-origin server function call behind the proxy. Accept the forwarded public
// origin as well as the direct request origin. Browsers that send Sec-Fetch-Site are
// still validated with the stricter 'same-origin' rule.
function isAllowedOrigin(origin: string, request: Request): boolean {
  if (origin === new URL(request.url).origin) return true
  const forwardedHost = request.headers.get('x-forwarded-host')?.split(',')[0]?.trim()
  if (!forwardedHost) return false
  const forwardedProto =
    request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim() || 'https'
  const candidates = new Set([`${forwardedProto}://${forwardedHost}`])
  // The local proxy simulator is plain HTTP but reports X-Forwarded-Proto: https.
  candidates.add(`http://${forwardedHost}`)
  candidates.add(`https://${forwardedHost}`)
  return candidates.has(origin)
}

const csrfMiddleware = createCsrfMiddleware({
  filter: (ctx) => ctx.handlerType === 'serverFn',
  origin: (origin, ctx) => isAllowedOrigin(origin, ctx.request),
})

export const startInstance = createStart(() => ({
  requestMiddleware: [proxyHeaderMiddleware, csrfMiddleware],
}))
