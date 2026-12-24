import { createFileRoute, redirect } from "@tanstack/react-router";
import { Allow } from "../../features/apps/Apps.tsx";
import { getAsking } from "../../features/apps/functions.ts";
import { titled } from "../../lib/seo.ts";
import { fallback, z } from "../../lib/zod.ts";
import { useWords } from "../../words/index.ts";

/** Another app wants to use the assistant. Its request comes in `ask`, first as the app wrote it, then signed by us. */
export const Route = createFileRoute("/_signed-in/allow")({
  validateSearch: z.object({ ask: fallback(z.optional(z.string().check(z.maxLength(8_000))), undefined) }),
  loaderDeps: ({ search }) => search,
  loader: ({ deps: { ask = "" } }) => {
    if (ask && !new URLSearchParams(ask).has("sig"))
      throw redirect({ href: `/api/auth/oauth2/authorize?${ask}`, reloadDocument: true });
    return getAsking({ data: ask });
  },
  head: ({ match }) => ({ meta: [{ title: titled(match.context.words.apps.title) }] }),
  staleTime: 0,
  component: function Page() {
    const app = Route.useLoaderData();
    const { ask = "" } = Route.useSearch();
    const t = useWords().apps;
    return <div className="page section narrow">{app ? <Allow app={app} ask={ask} /> : <h1>{t.unknown}</h1>}</div>;
  },
});
