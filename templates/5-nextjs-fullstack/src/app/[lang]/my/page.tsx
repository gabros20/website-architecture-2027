import { visitor } from "../../../features/account/page.server.ts";
import { MyReservations } from "../../../features/reservations/MyReservations.tsx";
import { myReservations } from "../../../features/reservations/read.server.ts";
import { Link } from "../../../lib/Link.tsx";
import { unlisted } from "../../../lib/seo.ts";
import { getWords } from "../../../words/index.ts";

export const generateMetadata = async () => unlisted((await getWords()).mine.title);

export default async function My() {
  await visitor("/my");
  const words = await getWords();
  const t = words.mine;
  const date = new Intl.DateTimeFormat(words.intl, { dateStyle: "medium", timeZone: "UTC" });
  const rows = (await myReservations()).map(({ id, toolId, tool, from, days, out }) => ({
    id,
    machine: words.machines[toolId]?.name ?? tool,
    from,
    date: date.format(new Date(from)),
    days,
    out,
  }));
  return (
    <div className="page section stack">
      <h1>{t.heading}</h1>
      <MyReservations rows={rows} t={t} />
      {rows.length === 0 && (
        <div className="empty stack">
          <h2>{t.empty}</h2>
          <Link className="button main" href="/tools">
            {t.see}
          </Link>
        </div>
      )}
    </div>
  );
}
