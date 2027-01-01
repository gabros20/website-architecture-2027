import { notFound } from "next/navigation";
import { visitor } from "../../../../features/account/page.server.ts";
import { Person } from "../../../../features/staff/Person.tsx";
import { personPage } from "../../../../features/staff/store.server.ts";
import { unlisted } from "../../../../lib/seo.ts";
import { getDb } from "../../../../server/db.server.ts";
import { getWords } from "../../../../words/index.ts";

export const generateMetadata = async () => unlisted((await getWords()).staff.title);

/** Only for staff. For everybody else there is no such page. */
export default async function PersonPage({ params }: PageProps<"/[lang]/people/[id]">) {
  const { id } = await params;
  const [user, words, db] = await Promise.all([visitor(`/people/${id}`), getWords(), getDb()]);
  const person = await personPage(db, user.id, id);
  if (!person) notFound();
  return (
    <div className="page section stack">
      <Person person={person} t={words.staff} />
    </div>
  );
}
