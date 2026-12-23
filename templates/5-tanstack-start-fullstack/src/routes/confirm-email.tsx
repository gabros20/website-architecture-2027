import { createFileRoute } from "@tanstack/react-router";
import { NextPage, Token } from "../features/account/account.ts";
import { ConfirmEmail } from "../features/account/forms.tsx";
import { unlisted } from "../lib/seo.ts";
import { z } from "../lib/zod.ts";

export const Route = createFileRoute("/confirm-email")({
  validateSearch: z.extend(Token, NextPage.shape),
  head: ({ match }) => unlisted(match.context.words.links.confirm.title),
  component: function ConfirmEmailPage() {
    const { words } = Route.useRouteContext();
    return (
      <div className="page section narrow">
        <ConfirmEmail {...Route.useSearch()} t={words.links.confirm} />
      </div>
    );
  },
});
