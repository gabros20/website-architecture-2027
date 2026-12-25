import { createFileRoute } from "@tanstack/react-router";
import { ChangePassword, DeleteAccount, NoPassword } from "../../features/account/forms.tsx";
import { connected, ownPassword } from "../../features/account/functions.ts";
import { titled } from "../../lib/seo.ts";
import { myReservations } from "../../features/reservations/functions.ts"; // example
import { beforeLeaving } from "../../features/reservations/reservation.ts"; // example

export const Route = createFileRoute("/_signed-in/account")({
  head: ({ match }) => ({ meta: [{ title: titled(match.context.words.account.title) }] }),
  loader: async () => {
    const [{ mail }, hasPassword] = await Promise.all([connected(), ownPassword()]);
    return {
      mail,
      hasPassword,
      ...beforeLeaving(await myReservations()), // example
    };
  },
  component: Account,
});

function Account() {
  const { user, words } = Route.useRouteContext();
  const { mail, hasPassword } = Route.useLoaderData();
  const { until, ahead } = Route.useLoaderData(); // example
  const day = new Intl.DateTimeFormat(words.intl, { dateStyle: "long", timeZone: "UTC" }); // example
  const t = words.account;
  return (
    <div className="page section stack">
      <h1>{t.title}</h1>
      <dl className="facts">
        <dt>{t.name}</dt>
        <dd>{user.name}</dd>
        <dt>{t.email}</dt>
        <dd>{user.email}</dd>
      </dl>
      {hasPassword ? <ChangePassword t={t.change} /> : <NoPassword mail={mail} t={t.google} />}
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
