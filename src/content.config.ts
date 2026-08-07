// Content collection definitions.
//
// Three collections only: publications, posts, projects.
// No `news` collection — legacy `_news/` is al-folio placeholder boilerplate
// (Albert Einstein sample content) and is intentionally not migrated.
import { defineCollection, z } from 'astro:content';
import { glob } from 'astro/loaders';

const publications = defineCollection({
  loader: glob({ pattern: '**/*.json', base: './src/content/publications' }),
  schema: z.object({
    title: z.string(),
    authors: z.array(z.string()),
    venue: z.string(),
    year: z.number(),
    month: z.string().optional(),
    volume: z.string().optional(),
    number: z.string().optional(),
    pages: z.string().optional(),
    doi: z.string().optional(),
    arxiv: z.string().optional(),
    abstract: z.string().optional(),
    abbr: z.string().optional(),
    selected: z.boolean().default(false),
    url: z.string().optional(),
    preview: z.string().optional(),
  }),
});

const posts = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/posts' }),
  schema: z.object({
    title: z.string(),
    date: z.date(),
    description: z.string().optional(),
    tags: z.union([z.string(), z.array(z.string())]).optional(),
    categories: z.union([z.string(), z.array(z.string())]).optional(),
    thumbnail: z.string().optional(),
  }),
});

const projects = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/projects' }),
  schema: z.object({
    title: z.string(),
    description: z.string().optional(),
    img: z.string().optional(),
    redirect: z.string().optional(),
    importance: z.number().optional(),
    category: z.string().optional(),
  }),
});

export const collections = { publications, posts, projects };
