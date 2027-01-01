export type Lang = 'zh' | 'en'
type Entry = {
  title: string
  summary: string
  tags: string[]
  date: string
  slug: string
  href: string
  image: string
}
export type Work = Entry & { tagline: string; url: string }
export type Post = Entry & { category: string; series: string; work: string }

export function path(lang: Lang, section = '') {
  return (lang === 'en' ? '/en/' : '/') + (section ? section + '/' : '')
}
export function ensurePairs(entries: string[], langs: readonly Lang[]) {
  const keys = new Set(entries.map((id) => id.split('/')[1]))
  for (const slug of keys)
    for (const lang of langs)
      if (!entries.includes(lang + '/' + slug))
        throw Error('Translation missing for ' + lang + '/' + slug)
}
export type FeatureApi = {
  gallery: (lang: Lang) => Promise<{ title: string; link: string; source: string }[]>
  footprints: (slug: string) => Promise<{ count: number }>
  summaries: (sourceId: string, lang: Lang) => Promise<{ summary: string; citations: string[] }>
  speech: (sourceId: string, lang: Lang) => Promise<URL>
}
