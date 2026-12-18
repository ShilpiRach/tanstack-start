// Production entry for `npm start`: binds all interfaces on PORT (default 3000)
// and then runs the Nitro node-server build produced by `npm run build`.
process.env.HOST ??= '0.0.0.0'
process.env.PORT ??= '3000'

await import('../.output/server/index.mjs')
