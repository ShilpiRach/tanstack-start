import { createFileRoute } from '@tanstack/react-router'
import { getRequestInfo } from '../server/functions'

export const Route = createFileRoute('/dynamic')({
  loader: () => getRequestInfo(),
  component: Dynamic,
})

function Dynamic() {
  const info = Route.useLoaderData()
  return (
    <section>
      <h1>Dynamic server-rendered page</h1>
      <p>This data came from a route loader calling a server function at request time.</p>
      <dl>
        <dt>Rendered at</dt>
        <dd data-testid="rendered-at">{info.renderedAt}</dd>
        <dt>Request ID</dt>
        <dd data-testid="request-id">{info.requestId}</dd>
        <dt>Request URL seen by the app</dt>
        <dd>{info.url}</dd>
        <dt>Host / X-Forwarded-Host / X-Forwarded-Proto</dt>
        <dd>
          {info.host ?? '-'} / {info.forwardedHost ?? '-'} / {info.forwardedProto ?? '-'}
        </dd>
        <dt>Node.js</dt>
        <dd>{info.node}</dd>
      </dl>
    </section>
  )
}
