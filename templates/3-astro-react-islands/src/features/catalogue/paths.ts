import { getCollection } from "astro:content";

/** One address for every machine, in every language. */
export async function toolPaths() {
  const tools = await getCollection("tools");
  return tools.map(({ data }) => ({ params: { id: data.id }, props: data }));
}
