import { createFileRoute } from "@tanstack/react-router";
import { ChangePassword, DeleteAccount } from "../../features/account/forms.tsx";
import { titled } from "../../lib/seo.ts";

export const Route = createFileRoute("/_signed-in/account")({
  head: ({ match }) => ({ meta: [{ title: titled(match.context.words.account.title) }] }),
  component: Account,
});

function Account() {
  const { user, words } = Route.useRouteContext();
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
      <ChangePassword t={t.change} />
      <DeleteAccount t={t.leave} />
    </div>
  );
}
