import { Await, createFileRoute } from '@tanstack/react-router'
import { Suspense } from 'react'
import { getSlowMessage } from '../server/functions'

export const Route = createFileRoute('/streaming')({
  loader: () => ({
    shellRenderedAt: new Date().toISOString(),
    // Not awaited: the SSR shell streams first and this resolves ~2 s later.
    deferred: getSlowMessage(),
  }),
  component: Streaming,
})

function Streaming() {
  const { shellRenderedAt, deferred } = Route.useLoaderData()
  return (
    <section>
      <h1>Streaming SSR</h1>
      <p>Shell rendered at {shellRenderedAt}.</p>
      <Suspense fallback={<p data-testid="fallback">Loading deferred data...</p>}>
        <Await promise={deferred}>
          {(message) => <p data-testid="deferred">{message}</p>}
        </Await>
      </Suspense>
    </section>
  )
}
