# App Service Builder: TanStack Start sample

A server-rendered [TanStack Start](https://tanstack.com/start) (React) application
built with [Nitro](https://nitro.build)'s Node.js server output, for testing how
App Service Builder hosts TanStack Start server features: route loaders,
`notFound()`, request middleware, **POST server functions behind a proxy**, and
**streaming**. No database or external service is required.

**This is a framework-compatibility test fixture, not a production template.**
Every feature below is exercised by `scripts/verify.ps1`, and the proxy-sensitive
ones also by `npm test`. Results in this README come from local runs, including
runs behind a local simulator of the App Service Builder proxy chain. Nothing
here has been qualified on a live App Service Builder deployment yet.

| Component | Version |
|---|---|
| `@tanstack/react-start` | 1.170.1 |
| `@tanstack/react-router` | 1.171.0 |
| React | 19.3.1 |
| Nitro (`nitro`, node-server preset) | 3.0.261103-rc |
| Vite | 8.4.2 |
| Node.js | 24 (`platformVersion: "24"`) |

The project was scaffolded with
`npx @tanstack/cli create --framework React --blank --deployment nitro` and trimmed.
`npm run build` (`vite build`) writes a standalone server to `.output/`;
`npm start` runs `scripts/start.mjs`, which defaults `HOST=0.0.0.0` and `PORT=3000`
and imports `.output/server/index.mjs`.

## Feature test matrix

| Feature | Route | How `verify.ps1` checks it | App Service Builder expectation |
|---|---|---|---|
| Home page | `/` | 200, contains `TanStack Start is running` | Expected to work |
| Health server route | `/api/health` | 200, `"status":"ok"` | Expected to work (health check path) |
| Version server route | `/api/version` | 200, `"app":"tanstack-start"`, framework and runtime versions | Expected to work |
| Route `loader` SSR with request-time data | `/dynamic` | 200, contains `Dynamic server-rendered page` | Expected to work |
| Dynamic route `$slug` | `/products/widget-1` | 200, contains `Widget 1` | Expected to work |
| `notFound()` in a loader + route `notFoundComponent` | `/products/unknown` | 404, contains `TanStack Start product not found` | Expected to work |
| Unknown route, root `notFoundComponent` | `/missing-page` | 404, contains `TanStack Start page not found` | Expected to work |
| Loader error + `errorComponent` | `/boom` | 500, contains `TanStack Start error boundary` | Expected to work |
| `redirect()` in `beforeLoad` | `/legacy` | 308, `Location: /` | Expected to work |
| Global request middleware response header | `/middleware-check` | `x-builder-apps-proxy: active` | Expected to work |
| Static assets from `public/` | `/brand/builder.svg`, `/static-check.txt` | 200 with expected content | Expected to work |
| POST server function from an HTML form (no JavaScript) | `POST /_serverFn/<id>` from `/form` | 303 to `/form?saved=<id>` with `Origin: <BaseUrl origin>`; the message then appears on `/form` | Expected to work **with the origin matcher in `src/start.ts`**; untested on Builder |
| POST server function as client RPC (`useServerFn`) | same, with `x-tsr-serverfn: true` | 200 JSON serialized redirect | Same as above |
| CSRF origin protection | same, `Origin: https://evil.example` | 403 | Expected to work |
| CSRF Fetch Metadata check | same, `Sec-Fetch-Site: cross-site` | 403 | Expected to work |
| Streaming SSR (un-awaited loader promise, `<Await>` + `<Suspense>`) | `/streaming` | Suspense fallback arrives ≥ 1 s before the response completes (~2 s) and the deferred text arrives | Untested on Builder (passes behind simulator) |
| Streaming server route (`ReadableStream`, `text/event-stream`) | `/api/stream` | 5 chunks 500 ms apart; first chunk ≥ 1 s before completion | Untested on Builder (passes behind simulator) |

## Server functions and CSRF behind App Service Builder

TanStack Start protects server functions with `createCsrfMiddleware`. For each
server-function request it checks, in order:

1. `Sec-Fetch-Site`, if present, must be `same-origin`.
2. Otherwise `Origin` must match the app origin, which by default is
   `new URL(request.url).origin`.
3. Otherwise `Referer` must match.
4. Requests with none of these headers are rejected.

Failures return **403 `Forbidden`**.

Behind App Service Builder the app receives an internal `Host`; the public host
arrives only in `X-Forwarded-Host`, with `X-Forwarded-Proto: https`. Nitro builds
`request.url` from `Host`, so the default origin check compares the browser's public
`Origin` with `http://<internal-host>`. Measured locally (multipart POSTs to the
form's server function):

| Configuration | Direct, same origin | Direct, `Origin: https://evil.example` | Via simulator, `Origin` = public origin | Via simulator, `Sec-Fetch-Site: same-origin` |
|---|---|---|---|---|
| No `src/start.ts` (framework default CSRF middleware) | 303 | 403 | **403** | 303 |
| `src/start.ts` without `createCsrfMiddleware` | 303 | **303 (accepted)** | 303 | 303 |
| `src/start.ts` with default `createCsrfMiddleware()` | 303 | 403 | **403** | 303 |
| This sample (`createCsrfMiddleware` with forwarded-host `origin` matcher) | 303 | 403 | 303 | 303 |

Two consequences:

- Modern browsers send `Sec-Fetch-Site`, so they pass the default check even
  behind the proxy. Clients that send only `Origin` (older browsers, scripts, and
  `verify.ps1`) are rejected behind the proxy unless the origin check accepts
  `X-Forwarded-Host`.
- Defining a `src/start.ts` with `createStart()` replaces the default request
  middleware. CSRF protection is silently dropped unless you add
  `createCsrfMiddleware()` yourself (the dev server warns about this once; the
  production server does not).

This sample keeps CSRF on and supplies an `origin` matcher in
[`src/start.ts`](src/start.ts). It accepts the request URL origin, or
`https://` or `http://` plus the first `X-Forwarded-Host` value. `http` is accepted
because the local simulator is plain HTTP. Trust `X-Forwarded-Host` only when a
proxy that overwrites it sits in front of the app, as App Service Builder's does.
If your public URL is fixed, compare with that origin instead. Nitro's srvx server
also has a `trustProxy` option that rewrites `request.url` from forwarded headers;
this sample does not use it.

## Run locally

Requires Node.js 24 and npm.

```sh
npm ci
npm run build
npm test
PORT=3000 npm start
```

```powershell
$env:PORT = "3000"; npm start
```

Open `http://localhost:3000/`. `npm start` listens on `0.0.0.0`; set `HOST` to
override. `npm run dev` starts the Vite dev server for development only;
App Service Builder runs the Nitro output.

## Verify endpoints

PowerShell 7:

```powershell
pwsh -NoProfile -File .\scripts\verify.ps1 -BaseUrl http://localhost:3000
pwsh -NoProfile -File .\scripts\verify.ps1 -BaseUrl https://<your-app-host>
```

The script prints `PASS` lines, throws on the first failure, and ends with
`All TanStack Start endpoint checks passed.` Form POSTs send `Origin` set to the
origin of `-BaseUrl`, which is what a browser sends. Streaming checks use
`HttpClient` with `ResponseHeadersRead` and fail if the response is buffered.

`npm test` (`test/server.test.mjs`) starts the production server and checks health,
the middleware header, 404/500/redirect statuses, and that a server function POST
with forwarded proxy headers is accepted from the public origin and rejected from
`https://evil.example`.

### Local results (2026-12-18, Node.js 26.12.1 locally; CI uses Node.js 24)

| Run | Result |
|---|---|
| Direct (`http://localhost:3105`) | All checks passed; `/streaming` fallback at ~80 ms, complete ~2.03 s; `/api/stream` first chunk ~12 ms, complete ~2.05 s |
| Behind proxy simulator (`http://localhost:9105`) | All checks passed; `/streaming` fallback at ~60 ms, complete ~2.03 s; `/api/stream` first chunk ~9 ms, complete ~2.06 s |

## Deploy to App Service Builder

**Portal:** fork this repository, then follow the
[Portal quickstart](https://builder.appservice.azure.com/docs/quickstarts/portal/):
create an app from your GitHub repository, branch `main`, source directory `/`.
Builder reads `builder.yaml`, installs dependencies, runs `npm run build`, then
starts `HOST=0.0.0.0 PORT=3000 npm start`. Set **Maximum replicas = 1**: submitted
form messages are kept in memory. Deploy explicitly and wait for a successful
terminal status.

**CLI:** see the Builder CLI quickstart and create the app from the repository with
`builder app create`.

After deployment, run `verify.ps1 -BaseUrl https://<your-app-host>`.

## Proxy and hosting caveats

- The server must bind `0.0.0.0` on `run.port` (3000).
- Static files in `public/` and `.output/public/` are served by Nitro before
  TanStack Start runs, so they do not carry the `x-builder-apps-proxy` header.
- Streams: App Service Builder closes a response after **100 s without bytes** and
  limits a stream to about 35 minutes. Send periodic data (for example SSE comments)
  on long-lived streams. Open streams do not keep a scaled-to-zero app awake.
- Responses without `Cache-Control` get `Cache-Control: no-store, no-transform`.
  `/api/stream` sets `no-cache, no-transform` and `X-Accel-Buffering: no`.
- `/form` messages live in process memory and reset on restart or scale-to-zero.

## Repository structure

```text
src/start.ts               global request middleware: response header and CSRF origin check
src/server/functions.ts    createServerFn functions (loaders, POST form handler, slow deferred data)
src/routes/                file routes and server routes (src/routes/api/*)
src/components/            not-found and error components
public/                    static assets
vite.config.ts             TanStack Start, React, and Nitro Vite plugins
scripts/start.mjs          npm start entry (HOST/PORT defaults, runs .output/server/index.mjs)
builder.yaml               App Service Builder component contract
scripts/verify.ps1         HTTP verification (local or deployed)
test/server.test.mjs       Node.js integration tests against the production build
```

## Resources

- [App Service Builder documentation](https://builder.appservice.azure.com/docs/)
- [Manifest guide](https://builder.appservice.azure.com/docs/guides/builder-yaml/)
- [TanStack Start server functions](https://tanstack.com/start/latest/docs/framework/react/guide/server-functions)
- [TanStack Start middleware](https://tanstack.com/start/latest/docs/framework/react/guide/middleware)
- [Contributing](CONTRIBUTING.md) · [Code of Conduct](.github/CODE_OF_CONDUCT.md) ·
  [Security](SECURITY.md) · [Changelog](CHANGELOG.md) · [MIT license](LICENSE.md)
