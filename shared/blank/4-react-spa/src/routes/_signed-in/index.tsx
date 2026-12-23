import { createFileRoute } from "@tanstack/react-router";
import { useWords, wordsNow } from "../../lib/words/index.ts";

export const Route = createFileRoute("/_signed-in/")({
  head: () => ({ meta: [{ title: `${wordsNow().start} | ${wordsNow().title}` }] }),
  component: Start,
});

function Start() {
  const { session } = Route.useRouteContext();
  const words = useWords();
  return (
    <>
      <h1>{words.hello(session.name)}</h1>
      <p className="muted">{words.lead}</p>
    </>
  );
}
