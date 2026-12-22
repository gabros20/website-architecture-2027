import { defineCollection } from "astro:content";
import { file } from "astro/loaders";
import { z } from "astro/zod";
import hungarian from "./data/tools.hu.json";

// What a visitor reads about a machine. English comes from tools.json, Hungarian from tools.hu.json by id.
const text = { name: z.string().min(2), note: z.string().max(90) };

// A wrong price or a missing note stops the build. To move to a CMS, change the loader and keep the schema.
const tools = defineCollection({
  loader: file("src/data/tools.json", {
    parser: (json) =>
      (JSON.parse(json) as { id: keyof typeof hungarian }[]).map((t) => ({ ...t, hu: hungarian[t.id] })),
  }),
  schema: z.object({
    id: z.string().regex(/^[a-z0-9-]+$/),
    ...text,
    hu: z.object(text),
    group: z.string(),
    day: z.number().positive(),
    deposit: z.number().nonnegative(),
    weight: z.number().positive(),
  }),
});

export const collections = { tools };
