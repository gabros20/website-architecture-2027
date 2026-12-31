import { visitor } from "../../../features/account/page.server.ts";
import { Purchases } from "../../../features/selling/Purchase.tsx";
import { purchasesOf } from "../../../features/selling/store.server.ts";
import { unlisted } from "../../../lib/seo.ts";
import { getDb } from "../../../server/db.server.ts";
import { getWords } from "../../../words/index.ts";

export const generateMetadata = async () => unlisted((await getWords()).selling.mine.title);

export default async function PurchasesPage() {
  const [user, words, db] = await Promise.all([visitor("/purchases"), getWords(), getDb()]);
  const t = words.selling;
  return (
    <div className="page section stack">
      <h1>{t.mine.title}</h1>
      <Purchases all={await purchasesOf(db, user.id)} t={t} />
    </div>
  );
}
