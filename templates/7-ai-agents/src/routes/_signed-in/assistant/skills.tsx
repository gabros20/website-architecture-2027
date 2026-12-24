import { createFileRoute } from "@tanstack/react-router";
import { getSkills } from "../../../features/skills/functions.ts";
import { Skills } from "../../../features/skills/Skills.tsx";
import { titled } from "../../../lib/seo.ts";

export const Route = createFileRoute("/_signed-in/assistant/skills")({
  head: ({ match }) => ({ meta: [{ title: titled(match.context.words.skills.title) }] }),
  loader: () => getSkills(),
  staleTime: 0,
  component: function Page() {
    return <Skills all={Route.useLoaderData()} />;
  },
});
