import { createFileRoute, Link } from "@tanstack/react-router";
import { listTools } from "../../features/catalogue/functions.ts";
import { seo } from "../../lib/seo.ts";

export const Route = createFileRoute("/tools/")({
  loader: () => listTools(),
  head: ({ matches }) =>
    seo({
      matches,
      path: "/tools",
      title: "Machines you can book | Full-stack React",
      description:
        "Six machines of a small print studio, by the day. See what is free, pick your days and book online.",
    }),
  component: Machines,
});

function Machines() {
  const tools = Route.useLoaderData();
  return (
    <div className="page section stack">
      <h1>Book a machine by the day</h1>
      <p className="muted lead">Pick one, pick your days, collect it at the studio.</p>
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
            <p>€{tool.day} a day</p>
          </article>
        ))}
      </div>
    </div>
  );
}
