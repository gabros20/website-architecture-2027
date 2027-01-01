import { Mine } from "../../../features/access/Mine.tsx";
import { myAccess } from "../../../features/access/rights.server.ts";
import { visitor } from "../../../features/account/page.server.ts";
import { unlisted } from "../../../lib/seo.ts";
import { getDb } from "../../../server/db.server.ts";
import { getWords } from "../../../words/index.ts";

export const generateMetadata = async () => unlisted((await getWords()).access.title);

export default async function MinePage() {
  const [user, { access: t }, db] = await Promise.all([visitor("/mine"), getWords(), getDb()]);
  return (
    <div className="page section stack">
      <h1>{t.title}</h1>
      <Mine {...await myAccess(db, user.id)} t={t} />
    </div>
  );
}
