import { createFileRoute } from "@tanstack/react-router";
import { getMemories } from "../../../features/memory/functions.ts";
import { Memory } from "../../../features/memory/Memory.tsx";
import { titled } from "../../../lib/seo.ts";

export const Route = createFileRoute("/_signed-in/assistant/memory")({
  head: ({ match }) => ({ meta: [{ title: titled(match.context.words.memory.title) }] }),
  loader: () => getMemories(),
  staleTime: 0,
  component: function Page() {
    return <Memory all={Route.useLoaderData()} />;
  },
});
