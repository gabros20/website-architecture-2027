import { visitor } from "../../../../features/account/page.server.ts";
import { Go } from "../../../../features/selling/Go.tsx";
import { To } from "../../../../features/selling/To.tsx";
import { unlisted } from "../../../../lib/seo.ts";
import { getWords } from "../../../../words/index.ts";

export const generateMetadata = async () => unlisted((await getWords()).selling.open.title);

/** For whoever has the link in the mail. Only the button opens it: programs that check mail open every link. */
export default async function OpenPage({ params }: PageProps<"/[lang]/open/[code]">) {
  const { code } = await params;
  await visitor(`/open/${encodeURIComponent(code)}`);
  const { open: t, mine } = (await getWords()).selling;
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
