import { Token } from "../../../features/account/account.ts";
import { ConfirmEmail } from "../../../features/account/forms.tsx";
import { unlisted } from "../../../lib/seo.ts";
import { getWords } from "../../../words/index.ts";

export const generateMetadata = async () => unlisted((await getWords()).profile.agree.title);

/** The link in the mail to the address of today. The new one gets the mail of every new account. */
export default async function NewEmailPage({ searchParams }: PageProps<"/[lang]/new-email">) {
  const [words, search] = await Promise.all([getWords(), searchParams]);
  return (
    <div className="page section narrow">
      <ConfirmEmail {...Token.parse(search)} t={words.profile.agree} />
    </div>
  );
}
