import { createFileRoute } from "@tanstack/react-router";
import { boughtPage } from "../../features/selling/functions.ts";
import { Bought } from "../../features/selling/Purchase.tsx";
import { unlisted } from "../../lib/seo.ts";
import { useWords } from "../../words/index.ts";

/** Where Stripe sends somebody after the payment. */
export const Route = createFileRoute("/bought/$number")({
  loader: ({ params }) => boughtPage({ data: { number: params.number } }),
  head: ({ match }) => unlisted(match.context.words.selling.bought.title),
  component: BoughtPage,
});

function BoughtPage() {
  return (
    <div className="page section stack">
      <Bought one={Route.useLoaderData()} t={useWords().selling} />
    </div>
  );
}
