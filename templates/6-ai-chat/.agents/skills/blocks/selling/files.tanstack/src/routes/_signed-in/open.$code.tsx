import { createFileRoute } from "@tanstack/react-router";
import { Go } from "../../features/selling/Go.tsx";
import { To } from "../../features/selling/To.tsx";
import { titled } from "../../lib/seo.ts";
import { useWords } from "../../words/index.ts";

/** For whoever has the link in the mail. Only the button opens it: programs that check mail open every link. */
export const Route = createFileRoute("/_signed-in/open/$code")({
  head: ({ match }) => ({ meta: [{ title: titled(match.context.words.selling.open.title) }] }),
  component: OpenPage,
});

function OpenPage() {
  const { code } = Route.useParams();
  const { open: t, mine } = useWords().selling;
  return (
    <div className="page section stack">
      <h1>{t.title}</h1>
      <p className="lead">{t.text}</p>
      <Go
        act="open"
        label={t.send}
        fields={{ code }}
        done={{ opened: t.done }}
        after={<To path="/purchases">{mine.title}</To>}
      />
    </div>
  );
}
