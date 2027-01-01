import { createFileRoute, Link } from "@tanstack/react-router";
import { getRuns } from "../../../../features/runs/functions.ts";
import { State, useFormats } from "../../../../features/runs/Activity.tsx";
import { useTime } from "../../../../lib/useTime.ts";
import { titled } from "../../../../lib/seo.ts";
import { useWords } from "../../../../words/index.ts";

export const Route = createFileRoute("/_signed-in/assistant/runs/")({
  head: ({ match }) => ({ meta: [{ title: titled(match.context.words.activity.title) }] }),
  loader: () => getRuns(),
  staleTime: 0,
  component: Runs,
});

function Runs() {
  const runs = Route.useLoaderData();
  const words = useWords();
  const t = words.activity;
  const { whole, dollars } = useFormats();
  const { time } = useTime();
  return (
    <>
      <h1>{t.title}</h1>
      <p className="muted readable">{t.lead}</p>
      {runs.length ? (
        <div className="scroll" role="region" tabIndex={0} aria-label={t.title}>
          <table className="table runs">
            <thead>
              <tr>
                <th>{t.answer}</th>
                <th>{t.state}</th>
                <th>{t.when}</th>
                <th className="num">{t.steps}</th>
                <th className="num">{t.cost}</th>
              </tr>
            </thead>
            <tbody>
              {runs.map(({ id, title, status, at, steps, cost }) => (
                <tr key={id}>
                  <td>
                    <Link to="/assistant/runs/$id" params={{ id }}>
                      {title}
                    </Link>
                  </td>
                  <td>
                    <State status={status} />
                  </td>
                  <td>
                    <time dateTime={at.toISOString()}>{time(at)}</time>
                  </td>
                  <td className="num">{whole(steps)}</td>
                  <td className="num">{dollars(cost)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="empty">{t.none}</p>
      )}
    </>
  );
}
