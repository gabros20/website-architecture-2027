import { ChangePassword, DeleteAccount, NoPassword } from "../../../features/account/forms.tsx";
import { visitor } from "../../../features/account/page.server.ts";
import { ownPassword } from "../../../features/account/user.server.ts";
import { unlisted } from "../../../lib/seo.ts";
import { mailWorks } from "../../../server/mail.server.ts";
import { getWords } from "../../../words/index.ts";

export const generateMetadata = async () => unlisted((await getWords()).account.title);

export default async function Account() {
  const [user, { account: t }] = await Promise.all([visitor("/account"), getWords()]);
  const hasPassword = await ownPassword();
  return (
    <div className="page section stack">
      <h1>{t.title}</h1>
      <dl className="facts">
        <dt>{t.name}</dt>
        <dd>{user.name}</dd>
        <dt>{t.email}</dt>
        <dd>{user.email}</dd>
      </dl>
      {hasPassword ? <ChangePassword t={t.change} /> : <NoPassword mail={mailWorks()} t={t.google} />}
      <DeleteAccount hasPassword={hasPassword} t={t.leave} />
    </div>
  );
}
