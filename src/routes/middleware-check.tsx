import { createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/middleware-check')({ component: MiddlewareCheck })

function MiddlewareCheck() {
  return (
    <section>
      <h1>Middleware check</h1>
      <p>
        Request middleware reached this page. The global middleware in <code>src/start.ts</code>{' '}
        adds the <code>x-builder-apps-proxy: active</code> response header.
      </p>
    </section>
  )
}
