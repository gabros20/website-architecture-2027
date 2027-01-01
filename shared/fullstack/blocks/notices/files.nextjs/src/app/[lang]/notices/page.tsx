import { visitor } from "../../../features/account/page.server.ts";
import { Notices } from "../../../features/notices/Notices.tsx";
import { noticesOf } from "../../../features/notices/store.server.ts";
import { unlisted } from "../../../lib/seo.ts";
import { getDb } from "../../../server/db.server.ts";
import { getWords } from "../../../words/index.ts";

export const generateMetadata = async () => unlisted((await getWords()).notices.title);

export default async function NoticesPage() {
  const [user, { notices: t }, db] = await Promise.all([visitor("/notices"), getWords(), getDb()]);
  return (
    <div className="page section stack">
      <h1>{t.title}</h1>
      <Notices notices={await noticesOf(db, user.id)} t={t} />
    </div>
  );
}
