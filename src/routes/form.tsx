import { createFileRoute } from '@tanstack/react-router'
import { useServerFn } from '@tanstack/react-start'
import { useState, type FormEvent } from 'react'
import { listMessages, submitMessage } from '../server/functions'

export const Route = createFileRoute('/form')({
  validateSearch: (search: Record<string, unknown>): { saved?: string } =>
    typeof search.saved === 'string' ? { saved: search.saved } : {},
  loaderDeps: ({ search }) => ({ saved: search.saved }),
  loader: () => listMessages(),
  component: FormPage,
})

function FormPage() {
  const messages = Route.useLoaderData()
  const { saved } = Route.useSearch()
  const submit = useServerFn(submitMessage)
  const [error, setError] = useState<string>()

  // Without JavaScript the browser posts the form directly to the server function URL
  // and follows its 303 redirect. With JavaScript the same server function is called
  // through the TanStack Start RPC client.
  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(undefined)
    const form = event.currentTarget
    try {
      await submit({ data: new FormData(form) })
      form.reset()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Submission failed')
    }
  }

  return (
    <section>
      <h1>Server function form</h1>
      <p>Submit data to the server with a TanStack Start POST server function.</p>
      <form method="post" action={submitMessage.url} encType="multipart/form-data" onSubmit={onSubmit}>
        <label>
          Message <input name="message" required maxLength={200} />
        </label>{' '}
        <button type="submit">Send</button>
      </form>
      {saved ? <p role="status">Saved message {saved}.</p> : null}
      {error ? <p role="alert">{error}</p> : null}
      <h2>Recent messages</h2>
      <ul>
        {messages.map((message) => (
          <li key={message.id} data-id={message.id}>
            {message.text} <small>({message.at})</small>
          </li>
        ))}
      </ul>
    </section>
  )
}
