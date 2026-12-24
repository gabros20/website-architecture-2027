import { createFileRoute, getRouteApi, Link } from "@tanstack/react-router";
import { getTool } from "../../features/catalogue/functions.ts";
import { daysOf, today } from "../../features/reservations/reservation.ts";
import { ReserveForm } from "../../features/reservations/ReserveForm.tsx";
import { seo } from "../../lib/seo.ts";
import { machine } from "../../features/catalogue/machine.ts";
import { money, useWords } from "../../words/index.ts";

export const Route = createFileRoute("/tools/$id")({
  loader: ({ params }) => getTool({ data: { id: params.id } }),
  head: ({ loaderData, matches, match }) => {
    if (!loaderData) return {};
    const { words } = match.context;
    const tool = machine(words, loaderData.tool);
    return seo({
      matches,
      match,
      path: `/tools/${tool.id}`,
      title: words.tool.title(tool.name),
      description: words.tool.description(tool.note, money(words, tool.day), money(words, tool.deposit)),
    });
  },
  component: ToolPage,
});

const root = getRouteApi("__root__");
function ToolPage() {
  const { tool: row, taken } = Route.useLoaderData();
  const { user } = root.useLoaderData();
  const words = useWords();
  const t = words.tool;
  const tool = machine(words, row);
  const dayName = new Intl.DateTimeFormat(words.intl, { day: "numeric", month: "short", timeZone: "UTC" });
  return (
    <div className="page section split">
      <div className="stack">
        <h1>{tool.name}</h1>
        <p className="muted">{tool.note}</p>
        <img className="photo" src={`/photos/${tool.id}.webp`} alt="" width="960" height="640" fetchPriority="high" />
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
        <ReserveForm toolId={tool.id} />
      ) : (
        <div className="card stack">
          <h2>{words.form.heading}</h2>
          <p className="muted">{t.needAccount}</p>
          <Link className="button main" to="/sign-in" search={{ next: `/tools/${tool.id}` }}>
            {t.signIn}
          </Link>
        </div>
      )}
    </div>
  );
}
