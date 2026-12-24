import { createFileRoute, Link } from "@tanstack/react-router";
import { seo } from "../lib/seo.ts";
import { useWords } from "../words/index.ts";

export const Route = createFileRoute("/")({
  head: ({ matches, match }) => {
    const { title, description } = match.context.words.home;
    return seo({ matches, match, path: "/", title, description });
  },
  component: Home,
});

function Home() {
  const words = useWords().home;
  return (
    <section className="page section stack">
      <h1>{words.title}</h1>
      <p className="muted lead">{words.lead}</p>
      <Link className="button main" to="/sign-in">
        {words.start}
      </Link>
    </section>
  );
}
