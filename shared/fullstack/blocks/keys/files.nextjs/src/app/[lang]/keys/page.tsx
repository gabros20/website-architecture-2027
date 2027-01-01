import { visitor } from "../../../features/account/page.server.ts";
import { isFresh } from "../../../features/account/user.server.ts";
import { Keys } from "../../../features/keys/Keys.tsx";
import { keysOf } from "../../../features/keys/store.server.ts";
import { unlisted } from "../../../lib/seo.ts";
import { getDb } from "../../../server/db.server.ts";
import { getWords } from "../../../words/index.ts";

export const generateMetadata = async () => unlisted((await getWords()).keys.title);

export default async function KeysPage() {
  const [user, { keys: t }, db] = await Promise.all([visitor("/keys"), getWords(), getDb()]);
  return (
    <div className="page section stack">
      <h1>{t.title}</h1>
      <p className="readable">{t.about}</p>
      <Keys keys={await keysOf(db, user.id)} isFresh={await isFresh()} t={t} />
    </div>
  );
}
