import { createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/boom')({
  loader: () => {
    throw new Error('Intentional loader failure for the error component test')
  },
  component: () => null,
})
