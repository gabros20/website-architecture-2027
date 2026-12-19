// Collections point at content/ and validate with the plain-zod schemas in schema/.
// Only case-study bodies need Astro's MDX rendering; JSON content is loaded by lib/content.ts.
import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { WorkProseSchema } from '../schema/work.ts';

const works = defineCollection({
  loader: glob({
    pattern: '*/*.mdx',
    base: './content/works',
    // keep "<id>/<locale>" as the entry id (the default would use the frontmatter slug)
    generateId: ({ entry }) => entry.replace(/\.mdx$/, ''),
  }),
  schema: WorkProseSchema,
});

export const collections = { works };
