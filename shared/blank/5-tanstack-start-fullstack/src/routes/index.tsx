import { createFileRoute, Link } from "@tanstack/react-router";
import { seo } from "../lib/seo.ts";

export const Route = createFileRoute("/")({
  head: ({ matches }) =>
    seo({
      matches,
      path: "/",
      title: "Your new project",
      description: "One sentence that says what this site is for and who it is for. Search engines show it.",
    }),
  component: Home,
});

function Home() {
  return (
    <section className="page section stack">
      <h1>Your new project</h1>
      <p className="muted lead">Say what a visitor can do here, in one sentence.</p>
      <Link className="button main" to="/tools">
        See the machines
      </Link>
    </section>
  );
}
