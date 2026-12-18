import { createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/api/version')({
  server: {
    handlers: {
      GET: () =>
        Response.json({
          app: 'tanstack-start',
          framework: 'TanStack Start',
          frameworkVersion: __TANSTACK_START_VERSION__,
          react: __REACT_VERSION__,
          runtime: 'node',
          runtimeVersion: process.version,
        }),
    },
  },
})
