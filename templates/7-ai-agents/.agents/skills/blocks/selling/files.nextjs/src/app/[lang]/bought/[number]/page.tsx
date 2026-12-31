import { notFound } from "next/navigation";
import { connection } from "next/server";
import { readBought } from "../../../../features/selling/page.server.ts";
import { Bought } from "../../../../features/selling/Purchase.tsx";
import { unlisted } from "../../../../lib/seo.ts";
import { getDb } from "../../../../server/db.server.ts";
import { getWords } from "../../../../words/index.ts";

export const generateMetadata = async () => unlisted((await getWords()).selling.bought.title);

/** Where Stripe sends somebody after the payment. */
export default async function BoughtPage({ params }: PageProps<"/[lang]/bought/[number]">) {
  await connection();
  const [{ number }, words, db] = await Promise.all([params, getWords(), getDb()]);
  const one = await readBought(db, number);
  if (!one) notFound();
  return (
    <div className="page section stack">
      <Bought one={one} t={words.selling} />
    </div>
  );
}
