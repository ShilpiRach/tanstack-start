import { notFound, redirect } from '@tanstack/react-router'
import { createServerFn } from '@tanstack/react-start'
import { getRequest } from '@tanstack/react-start/server'

export const products: Record<string, { name: string; price: string }> = {
  'widget-1': { name: 'Widget 1', price: '$19.00' },
  'gadget-2': { name: 'Gadget 2', price: '$42.00' },
}

export const getRequestInfo = createServerFn({ method: 'GET' }).handler(() => {
  const request = getRequest()
  return {
    renderedAt: new Date().toISOString(),
    requestId: crypto.randomUUID(),
    method: request.method,
    url: request.url,
    host: request.headers.get('host'),
    forwardedHost: request.headers.get('x-forwarded-host'),
    forwardedProto: request.headers.get('x-forwarded-proto'),
    node: process.version,
  }
})

export const getProduct = createServerFn({ method: 'GET' })
  .validator((slug: string) => slug)
  .handler(({ data: slug }) => {
    const product = products[slug]
    if (!product) throw notFound()
    return { slug, ...product }
  })

export const getSlowMessage = createServerFn({ method: 'GET' }).handler(async () => {
  await new Promise((resolve) => setTimeout(resolve, 2000))
  return `Deferred data resolved on the server at ${new Date().toISOString()}`
})

// In-memory store: use Maximum replicas = 1 on App Service Builder to keep it consistent.
const messages: Array<{ id: string; text: string; at: string }> = []

export const listMessages = createServerFn({ method: 'GET' }).handler(() =>
  messages.slice(-10).reverse(),
)

export const submitMessage = createServerFn({ method: 'POST' })
  .validator((data: unknown) => {
    if (!(data instanceof FormData)) throw new Error('Expected FormData')
    const text = data.get('message')?.toString().trim() ?? ''
    if (!text || text.length > 200) throw new Error('Message must be 1-200 characters')
    return { text }
  })
  .handler(({ data }) => {
    const id = crypto.randomUUID().slice(0, 8)
    messages.push({ id, text: data.text, at: new Date().toISOString() })
    if (messages.length > 100) messages.shift()
    throw redirect({ to: '/form', search: { saved: id }, statusCode: 303 })
  })
