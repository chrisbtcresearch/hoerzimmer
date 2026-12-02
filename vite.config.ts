import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { readdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig, type Plugin } from 'vite'

const root = fileURLToPath(new URL('.', import.meta.url))
/** GitHub Pages project site: https://chrisbtcresearch.github.io/hoerzimmer/ */
const base = '/hoerzimmer/'

async function walk(dir: string): Promise<string[]> {
  const entries = await readdir(dir, { withFileTypes: true })
  const files: string[] = []
  for (const entry of entries) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      if (entry.name === 'audio') continue
      files.push(...(await walk(full)))
    } else {
      files.push(full)
    }
  }
  return files
}

function precacheServiceWorker(): Plugin {
  return {
    name: 'hoerzimmer-precache',
    apply: 'build',
    async closeBundle() {
      const dist = path.join(root, 'dist')
      const indexHtml = await readFile(path.join(dist, 'index.html'))
      await writeFile(path.join(dist, '404.html'), indexHtml)
      const prefix = base.endsWith('/') ? base.slice(0, -1) : base
      const files = await walk(dist)
      const urls = new Set<string>([`${prefix}/`, `${prefix}/index.html`])
      for (const file of files) {
        const relative = path.relative(dist, file).split(path.sep).join('/')
        if (relative === 'sw.js' || relative.endsWith('.map')) continue
        urls.add(`${prefix}/${relative}`)
      }
      const swPath = path.join(dist, 'sw.js')
      const source = await readFile(swPath, 'utf8')
      const marker = 'const PRECACHE = []'
      if (!source.includes(marker)) {
        throw new Error('public/sw.js is missing the PRECACHE marker')
      }
      const list = [...urls].sort()
      await writeFile(swPath, source.replace(marker, `const PRECACHE = ${JSON.stringify(list)}`))
    },
  }
}

export default defineConfig({
  base,
  appType: 'spa',
  plugins: [react(), tailwindcss(), precacheServiceWorker()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  server: { host: true, port: 47321, strictPort: true },
  preview: { host: true, port: 47321, strictPort: true },
})
