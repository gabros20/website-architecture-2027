import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { toolsQuery } from "../../features/tools/api.ts";

export const Route = createFileRoute("/_staff/tools")({
  head: () => ({ meta: [{ title: "Machines | Print studio desk" }] }),
  loader: ({ context }) => context.queryClient.ensureQueryData(toolsQuery),
  component: Tools,
});

function Tools() {
  const { data: tools } = useSuspenseQuery(toolsQuery);
  return (
    <>
      <h1>Machines</h1>
      <ul className="grid plain">
        {tools.map((tool) => (
          <li className="card stack" key={tool.id}>
            <h2>{tool.name}</h2>
            <p className="muted">
              €{tool.day} a day, {tool.weight} kg
            </p>
            <span className={`badge ${tool.free ? "success" : ""}`}>{tool.free ? "On the shelf" : "Lent out"}</span>
          </li>
        ))}
      </ul>
    </>
  );
}
