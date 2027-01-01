import { createFileRoute } from "@tanstack/react-router";
import { NextPage } from "../features/account/account.ts";
import { Ask } from "../features/second-step/Ask.tsx";
import { unlisted } from "../lib/seo.ts";

/** The password was right. Without its cookie the code opens nothing, so the page needs no guard. */
export const Route = createFileRoute("/second-step")({
  validateSearch: NextPage,
  head: ({ match }) => unlisted(match.context.words.secondStep.ask.title),
  component: function SecondStepPage() {
    const { words } = Route.useRouteContext();
    return (
      <div className="page section narrow">
        <Ask {...Route.useSearch()} t={words.secondStep.ask} />
      </div>
    );
  },
});
