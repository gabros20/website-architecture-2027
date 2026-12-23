import { Token } from "../../../features/account/account.ts";
import { ChooseNewPassword } from "../../../features/account/forms.tsx";
import { unlisted } from "../../../lib/seo.ts";
import { getWords } from "../../../words/index.ts";

export const generateMetadata = async () => unlisted((await getWords()).links.newPassword.title);

export default async function NewPasswordPage({ searchParams }: PageProps<"/[lang]/new-password">) {
  const [words, search] = await Promise.all([getWords(), searchParams]);
  return (
    <div className="page section narrow">
      <ChooseNewPassword {...Token.parse(search)} t={words.links.newPassword} />
    </div>
  );
}
