import { getCollection } from 'astro:content'
import { path, ensurePairs, type Lang, type Post, type Work } from '@astraforge/content'
import { site } from '@site'
export async function catalog(lang: Lang) {
  const [articles, projects] = await Promise.all([getCollection('posts'), getCollection('works')])
  for (const collection of [articles, projects]) {
    if (!collection.length) throw Error('Empty content collection')
    ensurePairs(
      collection.map((e) => e.id),
      site.languages,
    )
  }
  const local = (e: { id: string }) => e.id.startsWith(lang + '/')
  function meta(p: { id: string; data: { date: Date } }, area: string) {
    const slug = p.id.slice(3)
    return {
      slug,
      href: path(lang, area + '/' + slug),
      date: p.data.date.toISOString().slice(0, 10),
      image: '/art/' + slug + '.webp',
    }
  }
  const featured: string[] = [...site.featured]
  const rank = (s: string) => (featured.includes(s) ? featured.indexOf(s) : featured.length)
  const works: Work[] = projects
    .filter(local)
    .map((e) => ({ ...e.data, ...meta(e, 'works') }))
    .sort((a, b) => rank(a.slug) - rank(b.slug))
  const posts: Post[] = articles
    .filter(local)
    .map((e) => ({ ...e.data, ...meta(e, 'blog') }))
    .sort((a, b) => b.date.localeCompare(a.date))
  for (const p of posts)
    if (!works.some((w) => w.slug === p.work)) throw Error('Missing case for ' + p.slug)
  return { posts, works }
}
