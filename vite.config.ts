import { readFileSync } from 'node:fs'
import { defineConfig } from 'vite'
import { tanstackStart } from '@tanstack/react-start/plugin/vite'
import viteReact from '@vitejs/plugin-react'
import { nitro } from 'nitro/vite'

function packageVersion(name: string): string {
  const manifest = readFileSync(new URL(`./node_modules/${name}/package.json`, import.meta.url), 'utf8')
  return JSON.parse(manifest).version
}

export default defineConfig({
  resolve: { tsconfigPaths: true },
  define: {
    __TANSTACK_START_VERSION__: JSON.stringify(packageVersion('@tanstack/react-start')),
    __REACT_VERSION__: JSON.stringify(packageVersion('react')),
  },
  plugins: [nitro(), tanstackStart(), viteReact()],
})
