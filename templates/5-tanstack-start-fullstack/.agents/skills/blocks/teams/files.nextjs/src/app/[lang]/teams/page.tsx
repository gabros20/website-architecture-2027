import { visitor } from "../../../features/account/page.server.ts";
import { teamsOf } from "../../../features/teams/store.server.ts";
import { Teams } from "../../../features/teams/Teams.tsx";
import { unlisted } from "../../../lib/seo.ts";
import { getDb } from "../../../server/db.server.ts";
import { getWords } from "../../../words/index.ts";

export const generateMetadata = async () => unlisted((await getWords()).teams.list.title);

export default async function Page() {
  const [user, { teams: t }, db] = await Promise.all([visitor("/teams"), getWords(), getDb()]);
  return (
    <div className="page section stack">
      <h1>{t.list.title}</h1>
      <Teams teams={await teamsOf(db, user.id)} t={t} />
    </div>
  );
}
