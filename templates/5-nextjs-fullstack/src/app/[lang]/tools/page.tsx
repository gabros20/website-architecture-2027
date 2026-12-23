import { listTools } from "../../../features/catalogue/read.server.ts";
import { Link } from "../../../lib/Link.tsx";
import { seo } from "../../../lib/seo.ts";
import { machine } from "../../../features/catalogue/machine.ts";
import { getWords, money } from "../../../words/index.ts";

export async function generateMetadata() {
  const { title, description } = (await getWords()).tools;
  return seo({ path: "/tools", title, description });
}

export default async function Machines() {
  const [words, rows] = await Promise.all([getWords(), listTools()]);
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
              <Link href={`/tools/${tool.id}`}>{tool.name}</Link>
            </h2>
            <p className="muted">{tool.note}</p>
            <p>{words.tool.perDay(money(words, tool.day))}</p>
          </article>
        ))}
      </div>
    </div>
  );
}
