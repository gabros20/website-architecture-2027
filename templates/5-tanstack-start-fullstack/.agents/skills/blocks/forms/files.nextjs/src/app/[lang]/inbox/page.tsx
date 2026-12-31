import { notFound } from "next/navigation";
import { visitor } from "../../../features/account/page.server.ts";
import { Inbox } from "../../../features/forms/Inbox.tsx";
import { inbox } from "../../../features/forms/store.server.ts";
import { isStaff } from "../../../features/staff/store.server.ts";
import { unlisted } from "../../../lib/seo.ts";
import { getDb } from "../../../server/db.server.ts";
import { getWords } from "../../../words/index.ts";

export const generateMetadata = async () => unlisted((await getWords()).forms.inbox.title);

/** Only for staff. For everybody else there is no such page. */
export default async function Messages() {
  const [user, words, db] = await Promise.all([visitor("/inbox"), getWords(), getDb()]);
  if (!(await isStaff(db, user.id))) notFound();
  const t = words.forms.inbox;
  return (
    <div className="page section stack">
      <h1>{t.title}</h1>
      <Inbox rows={await inbox(db, user.id)} t={t} />
    </div>
  );
}
