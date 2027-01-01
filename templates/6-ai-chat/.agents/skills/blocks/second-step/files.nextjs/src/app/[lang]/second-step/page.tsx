import { NextPage } from "../../../features/account/account.ts";
import { Ask } from "../../../features/second-step/Ask.tsx";
import { unlisted } from "../../../lib/seo.ts";
import { getWords } from "../../../words/index.ts";

export const generateMetadata = async () => unlisted((await getWords()).secondStep.ask.title);

/** The password was right. Without its cookie the code opens nothing, so the page needs no guard. */
export default async function SecondStepPage({ searchParams }: PageProps<"/[lang]/second-step">) {
  const [words, search] = await Promise.all([getWords(), searchParams]);
  return (
    <div className="page section narrow">
      <Ask {...NextPage.parse(search)} t={words.secondStep.ask} />
    </div>
  );
}
