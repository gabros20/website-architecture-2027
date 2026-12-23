import { connection } from "next/server";
import { getUser } from "../../../../features/account/user.server.ts";
import { getTool } from "../../../../features/catalogue/read.server.ts";
import { daysOf, today } from "../../../../features/reservations/reservation.ts";
import { ReserveForm } from "../../../../features/reservations/ReserveForm.tsx";
import { Link } from "../../../../lib/Link.tsx";
import { seo } from "../../../../lib/seo.ts";
import { machine } from "../../../../features/catalogue/machine.ts";
import { getLocale, getWords, money } from "../../../../words/index.ts";
import { localize } from "../../../../words/locales.ts";

type Props = PageProps<"/[lang]/tools/[id]">;

export async function generateMetadata({ params }: Props) {
  await connection();
  const [words, { tool: row }] = await Promise.all([getWords(), params.then(({ id }) => getTool(id))]);
  const tool = machine(words, row);
  return seo({
    path: `/tools/${tool.id}`,
    title: words.tool.title(tool.name),
    description: words.tool.description(tool.note, money(words, tool.day), money(words, tool.deposit)),
  });
}

export default async function ToolPage({ params }: Props) {
  const { id } = await params;
  const [locale, words, { tool: row, taken }, user] = await Promise.all([
    getLocale(),
    getWords(),
    getTool(id),
    getUser(),
  ]);
  const t = words.tool;
  const tool = machine(words, row);
  const dayName = new Intl.DateTimeFormat(words.intl, { day: "numeric", month: "short", timeZone: "UTC" });
  return (
    <div className="page section split">
      <div className="stack">
        <img className="photo" src={`/photos/${tool.id}.webp`} alt="" width="960" height="640" fetchPriority="high" />
        <h1>{tool.name}</h1>
        <p className="muted">{tool.note}</p>
        <dl className="facts">
          <dt>{t.price}</dt>
          <dd>{t.perDay(money(words, tool.day))}</dd>
          <dt>{t.deposit}</dt>
          <dd>{money(words, tool.deposit)}</dd>
          <dt>{t.weight}</dt>
          <dd>{tool.weight.toLocaleString(words.intl)} kg</dd>
        </dl>
        <h2>{t.next}</h2>
        <ol className="days">
          {daysOf(today(), 14).map((day) => (
            <li key={day} className={taken.includes(day) ? "taken" : ""}>
              <time dateTime={day}>{dayName.format(new Date(day))}</time>
              <span className="sr">{` ${taken.includes(day) ? t.taken : t.free}`}</span>
            </li>
          ))}
        </ol>
      </div>
      {user ? (
        <ReserveForm toolId={tool.id} t={words.form} />
      ) : (
        <div className="card stack">
          <h2>{words.form.heading}</h2>
          <p className="muted">{t.needAccount}</p>
          <Link
            className="button main"
            href={`/sign-in?next=${encodeURIComponent(localize(`/tools/${tool.id}`, locale))}`}
          >
            {t.signIn}
          </Link>
        </div>
      )}
    </div>
  );
}
