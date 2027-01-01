import { createFileRoute } from "@tanstack/react-router";
import { Token } from "../features/account/account.ts";
import { ConfirmEmail } from "../features/account/forms.tsx";
import { unlisted } from "../lib/seo.ts";

/** The link in the mail to the address of today. The new one gets the mail of every new account. */
export const Route = createFileRoute("/new-email")({
  validateSearch: Token,
  head: ({ match }) => unlisted(match.context.words.profile.agree.title),
  component: function NewEmailPage() {
    const { words } = Route.useRouteContext();
    return (
      <div className="page section narrow">
        <ConfirmEmail {...Route.useSearch()} t={words.profile.agree} />
      </div>
    );
  },
});
