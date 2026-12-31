import { createFileRoute } from "@tanstack/react-router";
import { myPurchases } from "../../features/selling/functions.ts";
import { Purchases } from "../../features/selling/Purchase.tsx";
import { titled } from "../../lib/seo.ts";
import { useWords } from "../../words/index.ts";

export const Route = createFileRoute("/_signed-in/purchases")({
  head: ({ match }) => ({ meta: [{ title: titled(match.context.words.selling.mine.title) }] }),
  loader: () => myPurchases(),
  component: PurchasesPage,
});

function PurchasesPage() {
  const t = useWords().selling;
  return (
    <div className="page section stack">
      <h1>{t.mine.title}</h1>
      <Purchases all={Route.useLoaderData()} t={t} />
    </div>
  );
}
