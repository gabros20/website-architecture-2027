import { ChangePassword, DeleteAccount } from "../../../features/account/forms.tsx";
import { visitor } from "../../../features/account/page.server.ts";
import { unlisted } from "../../../lib/seo.ts";
import { getWords } from "../../../words/index.ts";

export const generateMetadata = async () => unlisted((await getWords()).account.title);

export default async function Account() {
  const [user, { account: t }] = await Promise.all([visitor("/account"), getWords()]);
  return (
    <div className="page section stack">
      <h1>{t.title}</h1>
      <dl className="facts">
        <dt>{t.name}</dt>
        <dd>{user.name}</dd>
        <dt>{t.email}</dt>
        <dd>{user.email}</dd>
      </dl>
      <ChangePassword t={t.change} />
      <DeleteAccount t={t.leave} />
    </div>
  );
}
