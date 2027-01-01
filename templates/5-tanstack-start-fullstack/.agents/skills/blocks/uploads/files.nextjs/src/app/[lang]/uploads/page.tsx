import { visitor } from "../../../features/account/page.server.ts";
import { uploadsOf } from "../../../features/uploads/store.server.ts";
import { Uploads } from "../../../features/uploads/Uploads.tsx";
import { unlisted } from "../../../lib/seo.ts";
import { getDb } from "../../../server/db.server.ts";
import { getWords } from "../../../words/index.ts";

export const generateMetadata = async () => unlisted((await getWords()).uploads.title);

export default async function UploadsPage() {
  const [user, { uploads: t }, db] = await Promise.all([visitor("/uploads"), getWords(), getDb()]);
  return (
    <div className="page section stack">
      <h1>{t.title}</h1>
      <Uploads uploads={await uploadsOf(db, `user:${user.id}`)} t={t} />
    </div>
  );
}
