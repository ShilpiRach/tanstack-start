import { createFileRoute, redirect } from '@tanstack/react-router'

export const Route = createFileRoute('/legacy')({
  beforeLoad: () => {
    throw redirect({ to: '/', statusCode: 308 })
  },
})
