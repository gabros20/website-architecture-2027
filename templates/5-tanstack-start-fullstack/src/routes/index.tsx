import { createFileRoute, Link } from "@tanstack/react-router";
import { listTools } from "../features/catalogue/functions.ts";
import { seo } from "../lib/seo.ts";

export const Route = createFileRoute("/")({
  loader: () => listTools(),
  head: ({ matches }) =>
    seo({
      matches,
      path: "/",
      title: "Toolshed: borrow the tool, not the clutter",
      description: "A tool library for the neighbourhood. See what is on the shelf, pick your days and reserve online.",
    }),
  component: Home,
});

function Home() {
  const tools = Route.useLoaderData();
  return (
    <>
      <section className="page section stack">
        <h1>Borrow the tool. Skip the clutter.</h1>
        <p className="muted lead">Pick a tool, pick your days, collect it at the desk.</p>
      </section>
      <section className="page stack">
        <h2>On the shelf</h2>
        <div className="grid">
          {tools.map((tool) => (
            <article className="card stack" key={tool.id}>
              <h3>
                <Link to="/tools/$id" params={{ id: tool.id }}>
                  {tool.name}
                </Link>
              </h3>
              <p className="small muted">{tool.note}</p>
              <p>€{tool.day} a day</p>
            </article>
          ))}
        </div>
      </section>
    </>
  );
}
