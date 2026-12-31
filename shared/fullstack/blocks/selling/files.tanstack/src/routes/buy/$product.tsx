import { createFileRoute } from "@tanstack/react-router";
import { Buy } from "../../features/selling/Buy.tsx";
import { productPage } from "../../features/selling/functions.ts";
import { seo } from "../../lib/seo.ts";
import { fallback, z } from "../../lib/zod.ts";
import { useWords } from "../../words/index.ts";

export const Route = createFileRoute("/buy/$product")({
  validateSearch: z.object({ code: fallback(z.optional(z.string().check(z.maxLength(60))), undefined) }),
  loader: ({ params }) => productPage({ data: { product: params.product } }),
  head: ({ loaderData, matches, match }) =>
    loaderData
      ? seo({
          matches,
          match,
          path: `/buy/${loaderData.product}`,
          ...match.context.words.selling.products[loaderData.product],
        })
      : {},
  component: BuyPage,
});

function BuyPage() {
  const { product, offers } = Route.useLoaderData();
  const t = useWords().selling;
  return (
    <div className="page section stack">
      <h1>{t.products[product].title}</h1>
      <p className="muted lead">{t.products[product].description}</p>
      <Buy product={product} offers={offers} code={Route.useSearch().code ?? ""} t={t.buy} />
    </div>
  );
}
