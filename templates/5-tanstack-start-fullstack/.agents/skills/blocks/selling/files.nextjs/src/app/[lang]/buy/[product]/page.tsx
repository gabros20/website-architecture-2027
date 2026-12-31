import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Buy } from "../../../../features/selling/Buy.tsx";
import { readProduct } from "../../../../features/selling/page.server.ts";
import { isProduct } from "../../../../features/selling/products.ts";
import { seo } from "../../../../lib/seo.ts";
import { getWords } from "../../../../words/index.ts";

type Props = PageProps<"/[lang]/buy/[product]">;

export async function generateMetadata({ params }: Props) {
  const [{ product }, words] = await Promise.all([params, getWords()]);
  return isProduct(product) ? seo({ path: `/buy/${product}`, ...words.selling.products[product] }) : {};
}

export default async function BuyPage({ params, searchParams }: Props) {
  await connection();
  const [{ product: name }, { code }, words] = await Promise.all([params, searchParams, getWords()]);
  const found = await readProduct(name);
  if (!found) notFound();
  const { products, buy } = words.selling;
  return (
    <div className="page section stack">
      <h1>{products[found.product].title}</h1>
      <p className="muted lead">{products[found.product].description}</p>
      <Buy {...found} code={typeof code === "string" ? code.slice(0, 60) : ""} t={buy} />
    </div>
  );
}
