import rss from '@astrojs/rss'
import type { APIRoute } from 'astro'
import { catalog } from '../lib/data'
import { words } from '@astraforge/theme'
export function getStaticPaths() {
  return [{ params: { rss: 'rss' } }, { params: { rss: 'en/rss' } }]
}
export const GET: APIRoute = async ({ params, site }) => {
  const lang = params.rss === 'rss' ? 'zh' : 'en'
  const { posts } = await catalog(lang)
  return rss({
    title: words[lang].book,
    description: words[lang].description,
    site: site!,
    items: posts.map((p) => ({
      title: p.title,
      description: p.summary,
      pubDate: new Date(p.date),
      categories: p.tags,
      link: p.href,
    })),
  })
}
