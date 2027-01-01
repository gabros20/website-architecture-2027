import { createFileRoute } from "@tanstack/react-router";
import { Token } from "../features/account/account.ts";
import { ChooseNewPassword } from "../features/account/forms.tsx";
import { unlisted } from "../lib/seo.ts";

export const Route = createFileRoute("/new-password")({
  validateSearch: Token,
  head: ({ match }) => unlisted(match.context.words.links.newPassword.title),
  component: function NewPasswordPage() {
    const { words } = Route.useRouteContext();
    return (
      <div className="page section narrow">
        <ChooseNewPassword {...Route.useSearch()} t={words.links.newPassword} />
      </div>
    );
  },
});
