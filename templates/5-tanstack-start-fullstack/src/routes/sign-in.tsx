import { createFileRoute } from "@tanstack/react-router";
import { NextPage } from "../features/account/account.ts";
import { SignIn } from "../features/account/forms.tsx";
import { canMail } from "../features/account/functions.ts";
import { seo } from "../lib/seo.ts";

export const Route = createFileRoute("/sign-in")({
  validateSearch: NextPage,
  loader: () => canMail(),
  head: ({ matches, match }) => {
    const { title, description } = match.context.words.signIn;
    return seo({ matches, match, path: "/sign-in", title, description });
  },
  component: function SignInPage() {
    const { words } = Route.useRouteContext();
    return (
      <div className="page section narrow">
        <SignIn {...Route.useSearch()} mail={Route.useLoaderData()} t={words.signIn} />
      </div>
    );
  },
});
