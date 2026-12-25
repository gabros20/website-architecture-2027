import { ChangePassword, DeleteAccount, NoPassword } from "../../../features/account/forms.tsx";
import { visitor } from "../../../features/account/page.server.ts";
import { ownPassword } from "../../../features/account/user.server.ts";
import { unlisted } from "../../../lib/seo.ts";
import { mailWorks } from "../../../server/mail.server.ts";
import { getWords } from "../../../words/index.ts";
import { myReservations } from "../../../features/reservations/read.server.ts"; // example
import { beforeLeaving } from "../../../features/reservations/reservation.ts"; // example

export const generateMetadata = async () => unlisted((await getWords()).account.title);

export default async function Account() {
  const [user, words] = await Promise.all([visitor("/account"), getWords()]);
  const t = words.account;
  const hasPassword = await ownPassword();
  const { until, ahead } = beforeLeaving(await myReservations()); // example
  const day = new Intl.DateTimeFormat(words.intl, { dateStyle: "long", timeZone: "UTC" }); // example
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
      <DeleteAccount
        hasPassword={hasPassword}
        // `also` says what goes with the account, `notYet` why it has to stay: see `beforeLeaving` in auth.server.ts.
        notYet={until && words.leaving.notYet(day.format(new Date(until)))} // example
        also={ahead ? words.leaving.also(ahead) : undefined} // example
        t={t.leave}
      />
    </div>
  );
}
