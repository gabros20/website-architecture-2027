import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getUser } from "../../../features/account/user.server.ts";
import { MyReservations } from "../../../features/reservations/MyReservations.tsx";
import { myReservations } from "../../../features/reservations/read.server.ts";
import { Link } from "../../../lib/Link.tsx";
import { getLocale, getWords } from "../../../words/index.ts";
import { localize } from "../../../words/locales.ts";

export const generateMetadata = async (): Promise<Metadata> => ({
  title: (await getWords()).mine.title,
  robots: "noindex",
});

export default async function My() {
  const [user, locale, words] = await Promise.all([getUser(), getLocale(), getWords()]);
  // Only shows the way to the login. myReservations() and every action check again.
  if (!user) redirect(localize(`/sign-in?next=${encodeURIComponent(localize("/my", locale))}`, locale));
  const t = words.mine;
  const date = new Intl.DateTimeFormat(words.intl, { dateStyle: "medium", timeZone: "UTC" });
  const rows = (await myReservations()).map(({ id, toolId, tool, from, days }) => ({
    id,
    machine: words.machines[toolId]?.name ?? tool,
    from,
    date: date.format(new Date(from)),
    days,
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
