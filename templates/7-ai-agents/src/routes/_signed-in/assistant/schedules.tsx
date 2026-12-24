import { createFileRoute } from "@tanstack/react-router";
import { getSchedules } from "../../../features/schedules/functions.ts";
import { Schedules } from "../../../features/schedules/Schedules.tsx";
import { titled } from "../../../lib/seo.ts";

export const Route = createFileRoute("/_signed-in/assistant/schedules")({
  head: ({ match }) => ({ meta: [{ title: titled(match.context.words.schedules.title) }] }),
  loader: () => getSchedules(),
  staleTime: 0,
  component: function Page() {
    return <Schedules {...Route.useLoaderData()} />;
  },
});
