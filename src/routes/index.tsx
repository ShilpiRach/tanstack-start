import { Link, createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/')({ component: Home })

function Home() {
  return (
    <section>
      <h1>TanStack Start is running</h1>
      <p>
        A TanStack Start (React) SSR sample built for a standalone Node.js server and used to test
        App Service Builder hosting.
      </p>
      <ul>
        <li><Link to="/dynamic">SSR loader with request-time data</Link></li>
        <li><Link to="/products/$slug" params={{ slug: 'widget-1' }}>Product: widget-1</Link></li>
        <li><a href="/products/unknown">Unknown product (404)</a></li>
        <li><a href="/legacy">Legacy redirect</a></li>
        <li><Link to="/middleware-check">Request middleware header</Link></li>
        <li><Link to="/form">Server function form</Link></li>
        <li><Link to="/streaming">Streaming SSR (deferred loader data)</Link></li>
        <li><a href="/boom">Error component</a></li>
        <li><a href="/api/stream">Streaming API</a></li>
        <li><a href="/api/health">Health</a></li>
        <li><a href="/api/version">Version</a></li>
        <li><a href="/brand/builder.svg">Static asset</a></li>
      </ul>
    </section>
  )
}
