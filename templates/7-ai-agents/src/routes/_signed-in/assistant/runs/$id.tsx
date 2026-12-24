import { createFileRoute, notFound } from "@tanstack/react-router";
import { Activity } from "../../../../features/runs/Activity.tsx";
import { getTrace } from "../../../../features/runs/functions.ts";
import { titled } from "../../../../lib/seo.ts";
import { z } from "../../../../lib/zod.ts";

export const Route = createFileRoute("/_signed-in/assistant/runs/$id")({
  loader: ({ params }) => {
    if (!z.uuid().safeParse(params.id).success) throw notFound();
    return getTrace({ data: params.id });
  },
  head: ({ match, loaderData }) => ({
    meta: [{ title: titled(loaderData?.title ?? match.context.words.activity.title) }],
  }),
  staleTime: 0,
  component: function Page() {
    return <Activity trace={Route.useLoaderData()} />;
  },
});
