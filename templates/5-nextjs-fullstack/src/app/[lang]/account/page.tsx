import { privately, visitor } from "../../../features/account/page.server.ts";
import { getWords } from "../../../words/index.ts";

export const generateMetadata = async () => privately((await getWords()).account.title);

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
    </div>
  );
}
