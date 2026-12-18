import type { ErrorComponentProps } from '@tanstack/react-router'

export function NotFound() {
  return (
    <section>
      <h1>TanStack Start page not found</h1>
      <p>The requested page does not exist.</p>
    </section>
  )
}

export function RouteError({ error }: ErrorComponentProps) {
  return (
    <section role="alert">
      <h1>TanStack Start error boundary</h1>
      <p>{error instanceof Error ? error.message : 'Unexpected error'}</p>
    </section>
  )
}
