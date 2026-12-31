import { createFileRoute } from "@tanstack/react-router";
import { Withdrawal } from "../features/selling/Go.tsx";
import { seo } from "../lib/seo.ts";
import { fallback, z } from "../lib/zod.ts";
import { useWords } from "../words/index.ts";

/** The law wants this to be easy to find, and to work without an account. */
export const Route = createFileRoute("/withdraw")({
  validateSearch: z.object({ number: fallback(z.optional(z.string().check(z.maxLength(40))), undefined) }),
  head: ({ matches, match }) => {
    const { title, text: description } = match.context.words.selling.withdraw;
    return seo({ matches, match, path: "/withdraw", title, description });
  },
  component: WithdrawPage,
});

function WithdrawPage() {
  const t = useWords().selling.withdraw;
  return (
    <div className="page section narrow">
      <div className="card stack">
        <h1>{t.title}</h1>
        <p>{t.text}</p>
        <Withdrawal number={Route.useSearch().number ?? ""} t={t} />
      </div>
    </div>
  );
}
