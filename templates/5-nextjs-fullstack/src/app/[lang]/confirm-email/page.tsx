import { NextPage, Token } from "../../../features/account/account.ts";
import { ConfirmEmail } from "../../../features/account/forms.tsx";
import { unlisted } from "../../../lib/seo.ts";
import { getWords } from "../../../words/index.ts";

export const generateMetadata = async () => unlisted((await getWords()).links.confirm.title);

export default async function ConfirmEmailPage({ searchParams }: PageProps<"/[lang]/confirm-email">) {
  const [words, search] = await Promise.all([getWords(), searchParams]);
  return (
    <div className="page section narrow">
      <ConfirmEmail {...Token.parse(search)} {...NextPage.parse(search)} t={words.links.confirm} />
    </div>
  );
}
