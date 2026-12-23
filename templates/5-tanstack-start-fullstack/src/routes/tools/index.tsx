import { createFileRoute, Link } from "@tanstack/react-router";
import { listTools } from "../../features/catalogue/functions.ts";
import { seo } from "../../lib/seo.ts";
import { machine } from "../../features/catalogue/machine.ts";
import { money, useWords } from "../../words/index.ts";

export const Route = createFileRoute("/tools/")({
  loader: () => listTools(),
  head: ({ matches, match }) => {
    const { title, description } = match.context.words.tools;
    return seo({ matches, match, path: "/tools", title, description });
  },
  component: Machines,
});

function Machines() {
  const rows = Route.useLoaderData();
  const words = useWords();
  // The database sorts by its own names, so sort again by the ones shown.
  const tools = rows.map((row) => machine(words, row)).sort((a, b) => a.name.localeCompare(b.name, words.intl));
  return (
    <div className="page section stack">
      <h1>{words.tools.heading}</h1>
      <p className="muted lead">{words.tools.lead}</p>
      <div className="grid machines">
        {tools.map((tool) => (
          <article className="stack" key={tool.id}>
            <img src={`/photos/${tool.id}.webp`} alt="" width="960" height="640" loading="lazy" />
            <h2>
              <Link to="/tools/$id" params={{ id: tool.id }}>
                {tool.name}
              </Link>
            </h2>
            <p className="muted">{tool.note}</p>
            <p>{words.tool.perDay(money(words, tool.day))}</p>
          </article>
        ))}
      </div>
    </div>
  );
}
