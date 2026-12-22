import { defineCollection } from "astro:content";
import { file } from "astro/loaders";
import { z } from "astro/zod";

// A wrong price or a missing note stops the build. To move to a CMS, change the loader and keep the schema.
const tools = defineCollection({
  loader: file("src/data/tools.json"),
  schema: z.object({
    id: z.string().regex(/^[a-z0-9-]+$/),
    name: z.string().min(2),
    group: z.string(),
    day: z.number().positive(),
    deposit: z.number().nonnegative(),
    weight: z.number().positive(),
    note: z.string().max(90),
  }),
});

export const collections = { tools };
