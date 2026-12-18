import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { request } from 'node:http'
import { createServer } from 'node:net'
import { after, before, test } from 'node:test'

let server
let port

function freePort() {
  return new Promise((resolve, reject) => {
    const probe = createServer()
    probe.unref()
    probe.on('error', reject)
    probe.listen(0, '127.0.0.1', () => {
      const { port: value } = probe.address()
      probe.close(() => resolve(value))
    })
  })
}

function send(path, { method = 'GET', headers = {}, body } = {}) {
  return new Promise((resolve, reject) => {
    const req = request({ host: '127.0.0.1', port, path, method, headers }, (res) => {
      const chunks = []
      res.on('data', (chunk) => chunks.push(chunk))
      res.on('end', () =>
        resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks).toString() }),
      )
    })
    req.on('error', reject)
    req.end(body)
  })
}

function multipart(fields) {
  const boundary = 'tanstack-start-test'
  const body =
    Object.entries(fields)
      .map(([name, value]) => `--${boundary}\r\nContent-Disposition: form-data; name="${name}"\r\n\r\n${value}\r\n`)
      .join('') + `--${boundary}--\r\n`
  return { body, contentType: `multipart/form-data; boundary=${boundary}` }
}

async function serverFunctionAction() {
  const page = await send('/form')
  const action = page.body.match(/action="(\/_serverFn\/[^"]+)"/)?.[1]
  assert.ok(action, 'form renders a server function action')
  return action
}

before(async () => {
  port = await freePort()
  server = spawn(process.execPath, ['scripts/start.mjs'], {
    env: { ...process.env, PORT: String(port), HOST: '127.0.0.1' },
    stdio: ['ignore', 'pipe', 'inherit'],
  })
  await new Promise((resolve, reject) => {
    server.once('exit', (code) => reject(new Error(`server exited with ${code}`)))
    server.stdout.on('data', (data) => {
      if (data.toString().includes('Listening')) resolve()
    })
  })
})

after(() => server?.kill())

test('serves health, SSR pages, and middleware header', async () => {
  const health = await send('/api/health')
  assert.equal(health.status, 200)
  assert.deepEqual(JSON.parse(health.body), { status: 'ok' })

  const page = await send('/middleware-check')
  assert.equal(page.status, 200)
  assert.equal(page.headers['x-builder-apps-proxy'], 'active')
})

test('returns real 404, 500, and redirect statuses', async () => {
  assert.equal((await send('/products/unknown')).status, 404)
  assert.match((await send('/boom')).body, /TanStack Start error boundary/)
  const legacy = await send('/legacy')
  assert.equal(legacy.status, 308)
  assert.equal(legacy.headers.location, '/')
})

test('accepts server function POSTs from the forwarded public origin and rejects other origins', async () => {
  const action = await serverFunctionAction()
  const proxied = {
    host: 'adc-internal.builder.invalid:8080',
    'x-forwarded-host': 'sample.example.test',
    'x-forwarded-proto': 'https',
  }

  const accepted = multipart({ message: 'from proxy' })
  const ok = await send(action, {
    method: 'POST',
    body: accepted.body,
    headers: { ...proxied, 'content-type': accepted.contentType, origin: 'https://sample.example.test' },
  })
  assert.equal(ok.status, 303)
  assert.match(ok.headers.location, /\/form\?saved=/)

  const rejected = multipart({ message: 'from evil' })
  const denied = await send(action, {
    method: 'POST',
    body: rejected.body,
    headers: { ...proxied, 'content-type': rejected.contentType, origin: 'https://evil.example' },
  })
  assert.equal(denied.status, 403)
})
