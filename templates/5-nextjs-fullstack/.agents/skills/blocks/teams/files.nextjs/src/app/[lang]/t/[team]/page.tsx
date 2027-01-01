import { notFound } from "next/navigation";
import { visitor } from "../../../../features/account/page.server.ts";
import { teamPage } from "../../../../features/teams/page.server.ts";
import { Team } from "../../../../features/teams/Team.tsx";
import { unlisted } from "../../../../lib/seo.ts";
import { getDb } from "../../../../server/db.server.ts";
import { getWords } from "../../../../words/index.ts";

export const generateMetadata = async () => unlisted((await getWords()).teams.list.title);

export default async function Page({ params }: PageProps<"/[lang]/t/[team]">) {
  const { team: id } = await params;
  const [user, { teams: t }, db] = await Promise.all([visitor(`/t/${id}`), getWords(), getDb()]);
  const team = await teamPage(db, user.id, id);
  if (!team) notFound();
  return (
    <div className="page section stack">
      <Team team={team} t={t} />
    </div>
  );
}
