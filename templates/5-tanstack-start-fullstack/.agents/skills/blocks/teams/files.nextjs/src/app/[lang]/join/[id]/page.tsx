import { visitor } from "../../../../features/account/page.server.ts";
import { Join } from "../../../../features/teams/Join.tsx";
import { invitationPage } from "../../../../features/teams/page.server.ts";
import { unlisted } from "../../../../lib/seo.ts";
import { getDb } from "../../../../server/db.server.ts";
import { getWords } from "../../../../words/index.ts";

export const generateMetadata = async () => unlisted((await getWords()).teams.join.title);

export default async function Page({ params }: PageProps<"/[lang]/join/[id]">) {
  const { id } = await params;
  const [user, { teams: t }, db] = await Promise.all([visitor(`/join/${id}`), getWords(), getDb()]);
  return (
    <div className="page section stack">
      <Join invitation={await invitationPage(db, user.id, id)} t={t.join} />
    </div>
  );
}
