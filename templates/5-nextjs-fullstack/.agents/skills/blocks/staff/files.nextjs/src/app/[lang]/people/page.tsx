import { notFound } from "next/navigation";
import { visitor } from "../../../features/account/page.server.ts";
import { Search } from "../../../features/staff/input.ts";
import { People } from "../../../features/staff/People.tsx";
import { isStaff, people, PEOPLE } from "../../../features/staff/store.server.ts";
import { unlisted } from "../../../lib/seo.ts";
import { getDb } from "../../../server/db.server.ts";
import { getWords } from "../../../words/index.ts";

export const generateMetadata = async () => unlisted((await getWords()).staff.title);

/** Only for staff. For everybody else there is no such page. */
export default async function PeoplePage({ searchParams }: PageProps<"/[lang]/people">) {
  const [user, words, db, search] = await Promise.all([visitor("/people"), getWords(), getDb(), searchParams]);
  if (!(await isStaff(db, user.id))) notFound();
  const { q = "" } = Search.parse(search);
  const found = await people(db, user.id, q);
  return (
    <div className="page section stack">
      <h1>{words.staff.title}</h1>
      <People people={found} q={q} isCut={found.length === PEOPLE} t={words.staff} />
    </div>
  );
}
