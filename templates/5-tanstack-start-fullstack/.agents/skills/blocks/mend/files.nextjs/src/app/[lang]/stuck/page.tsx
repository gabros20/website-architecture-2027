import { notFound } from "next/navigation";
import { visitor } from "../../../features/account/page.server.ts";
import { Stuck } from "../../../features/mend/Stuck.tsx";
import { jobsInTrouble } from "../../../features/mend/store.server.ts";
import { isStaff } from "../../../features/staff/store.server.ts";
import { unlisted } from "../../../lib/seo.ts";
import { getDb } from "../../../server/db.server.ts";
import { getWords } from "../../../words/index.ts";

export const generateMetadata = async () => unlisted((await getWords()).mend.title);

/** Only for staff. For everybody else there is no such page. */
export default async function Jobs() {
  const [user, { mend: t }, db] = await Promise.all([visitor("/stuck"), getWords(), getDb()]);
  if (!(await isStaff(db, user.id))) notFound();
  return (
    <div className="page section stack">
      <h1>{t.title}</h1>
      <p className="muted readable">{t.lead}</p>
      <Stuck rows={await jobsInTrouble(db, user.id)} t={t} />
    </div>
  );
}
