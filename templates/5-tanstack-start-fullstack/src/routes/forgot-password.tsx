import { createFileRoute, notFound } from "@tanstack/react-router";
import { ForgotPassword } from "../features/account/forms.tsx";
import { connected } from "../features/account/functions.ts";
import { unlisted } from "../lib/seo.ts";

export const Route = createFileRoute("/forgot-password")({
  loader: async () => {
    if (!(await connected()).mail) throw notFound();
  },
  head: ({ match }) => unlisted(match.context.words.links.forgot.title),
  component: function ForgotPasswordPage() {
    const { words } = Route.useRouteContext();
    return (
      <div className="page section narrow">
        <ForgotPassword t={words.links.forgot} />
      </div>
    );
  },
});
