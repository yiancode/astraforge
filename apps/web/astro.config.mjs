import { defineConfig } from 'astro/config'
import mdx from '@astrojs/mdx'
import rssMap from '@astrojs/sitemap'
import { fileURLToPath } from 'node:url'

export default defineConfig({
  output: 'static',
  site: process.env.SITE_URL || process.env.CF_PAGES_URL || 'http://localhost:4321',
  integrations: [mdx(), rssMap()],
  devToolbar: { enabled: false },
  vite: {
    server: { fs: { allow: [fileURLToPath(new URL('../..', import.meta.url))] } },
    resolve: { alias: { '@site': fileURLToPath(new URL('../../site.config.ts', import.meta.url)) } },
  },
})
