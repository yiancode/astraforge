import { defineCollection, z } from 'astro:content'
import { glob } from 'astro/loaders'
const base = z.object({
  title: z.string().min(1),
  summary: z.string(),
  date: z.coerce.date(),
  tags: z.array(z.string()),
})
export const collections = {
  posts: defineCollection({
    loader: glob({ pattern: '*/**.mdx', base: '../../content/posts' }),
    schema: base.extend({ category: z.string(), series: z.string(), work: z.string() }),
  }),
  works: defineCollection({
    loader: glob({ pattern: '*/**.mdx', base: '../../content/works' }),
    schema: base.extend({ tagline: z.string(), url: z.string().url() }),
  }),
}
