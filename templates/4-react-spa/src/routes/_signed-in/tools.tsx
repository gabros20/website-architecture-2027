import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { euros, number, useWords, wordsNow } from "../../lib/words/index.ts";
import { toolsQuery } from "../../features/tools/api.ts";

export const Route = createFileRoute("/_signed-in/tools")({
  head: () => ({ meta: [{ title: `${wordsNow().tools.title} | ${wordsNow().title}` }] }),
  loader: ({ context }) => context.queryClient.ensureQueryData(toolsQuery),
  component: Tools,
});

function Tools() {
  const { data: tools } = useSuspenseQuery(toolsQuery);
  const words = useWords();
  return (
    <>
      <h1>{words.tools.title}</h1>
      <ul className="grid plain">
        {tools.map((tool) => (
          <li className="card stack" key={tool.id}>
            <h2>{tool.name}</h2>
            <p className="muted">{words.tools.terms(euros(tool.day), number(tool.weight))}</p>
            <span className={`badge ${tool.free ? "success" : ""}`}>
              {tool.free ? words.tools.free : words.tools.lent}
            </span>
          </li>
        ))}
      </ul>
    </>
  );
}
