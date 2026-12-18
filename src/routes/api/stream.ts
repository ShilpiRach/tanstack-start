import { createFileRoute } from '@tanstack/react-router'

const CHUNKS = 5
const INTERVAL_MS = 500

export const Route = createFileRoute('/api/stream')({
  server: {
    handlers: {
      GET: ({ request }) => {
        const encoder = new TextEncoder()
        let timer: ReturnType<typeof setTimeout> | undefined
        const body = new ReadableStream<Uint8Array>({
          start(controller) {
            let sent = 0
            const send = () => {
              sent += 1
              controller.enqueue(
                encoder.encode(`data: chunk ${sent} of ${CHUNKS} at ${new Date().toISOString()}\n\n`),
              )
              if (sent === CHUNKS) {
                controller.close()
                return
              }
              timer = setTimeout(send, INTERVAL_MS)
            }
            send()
            request.signal.addEventListener('abort', () => clearTimeout(timer))
          },
          cancel() {
            clearTimeout(timer)
          },
        })
        return new Response(body, {
          headers: {
            'content-type': 'text/event-stream; charset=utf-8',
            'cache-control': 'no-cache, no-transform',
            'x-accel-buffering': 'no',
          },
        })
      },
    },
  },
})
