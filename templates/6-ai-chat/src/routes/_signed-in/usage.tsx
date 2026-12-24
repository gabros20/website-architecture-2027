import { createFileRoute } from "@tanstack/react-router";
import { getUsage } from "../../features/usage/functions.ts";
import { DOLLAR } from "../../features/usage/cost.ts";
import { useReady } from "../../lib/ready.ts";
import { titled } from "../../lib/seo.ts";
import { useWords } from "../../words/index.ts";

export const Route = createFileRoute("/_signed-in/usage")({
  head: ({ match }) => ({ meta: [{ title: titled(match.context.words.usage.title) }] }),
  loader: () => getUsage(),
  staleTime: 0,
  component: Usage,
});

function Usage() {
  const { limits, days } = Route.useLoaderData();
  const words = useWords();
  const t = words.usage;
  const percent = new Intl.NumberFormat(words.intl, { style: "percent" });
  const whole = new Intl.NumberFormat(words.intl);
  const dollars = new Intl.NumberFormat(words.intl, { style: "currency", currency: "USD", minimumFractionDigits: 4 });
  // The server can't know the visitor's time zone.
  const zone = useReady() ? {} : { timeZone: "UTC" };
  const time = new Intl.DateTimeFormat(words.intl, {
    weekday: "long",
    hour: "numeric",
    minute: "2-digit",
    ...zone,
    timeZoneName: "short",
  });
  return (
    <div className="page section stack usage">
      <h1>{t.title}</h1>
      <p className="muted">{t.lead}</p>
      <ul className="grid limits">
        {limits.map(({ kind, left, until }) => (
          <li key={kind} className="card stack">
            <h2>{t[kind]}</h2>
            <p>
              <meter min={0} max={1} low={0.2} optimum={1} value={left} aria-label={t[kind]} />
              {t.left(percent.format(Math.floor(left * 100) / 100))}
            </p>
            <p className="small muted">{until ? `${t.opens}: ${time.format(until)}` : t.untouched}</p>
          </li>
        ))}
      </ul>
      <h2>{t.history}</h2>
      {days.length ? (
        <div className="scroll" role="region" tabIndex={0} aria-label={t.history}>
          <table className="table">
            <thead>
              <tr>
                <th>{t.date}</th>
                <th>{t.model}</th>
                <th className="num">{t.answers}</th>
                <th className="num">{t.tokens}</th>
                <th className="num">{t.cost}</th>
              </tr>
            </thead>
            <tbody>
              {days.map((d) => (
                <tr key={d.day + d.model}>
                  <td>
                    <time>{d.day}</time>
                  </td>
                  <td>{d.model}</td>
                  <td className="num">{whole.format(d.calls)}</td>
                  <td className="num">{whole.format(d.tokens)}</td>
                  <td className="num">{dollars.format(d.cost / DOLLAR)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="empty">{t.none}</p>
      )}
    </div>
  );
}
