import { queryOptions } from "@tanstack/react-query";
import { z } from "../../lib/zod.ts";
import { http } from "../../lib/http.ts";

export const Tool = z.object({
  id: z.string(),
  name: z.string(),
  group: z.string(),
  day: z.number(),
  weight: z.number(),
  free: z.boolean(),
});
export type Tool = z.infer<typeof Tool>;

export const toolsQuery = queryOptions({
  queryKey: ["tools"],
  queryFn: ({ signal }) => http(z.array(Tool), "/tools", { signal }),
});
