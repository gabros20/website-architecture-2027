import { notFound } from "next/navigation";
import { visitor } from "../../../features/account/page.server.ts";
import { Plan } from "../../../features/booking/Plan.tsx";
import { plan } from "../../../features/booking/store.server.ts";
import { isStaff } from "../../../features/staff/store.server.ts";
import { unlisted } from "../../../lib/seo.ts";
import { getDb } from "../../../server/db.server.ts";
import { getWords } from "../../../words/index.ts";

export const generateMetadata = async () => unlisted((await getWords()).booking.plan.title);

/** Only for staff. For everybody else there is no such page. */
export default async function Bookings() {
  const [user, words, db] = await Promise.all([visitor("/bookings"), getWords(), getDb()]);
  if (!(await isStaff(db, user.id))) notFound();
  const t = words.booking;
  return (
    <div className="page section stack">
      <h1>{t.plan.title}</h1>
      <Plan rows={await plan(db, user.id)} t={t} />
    </div>
  );
}
