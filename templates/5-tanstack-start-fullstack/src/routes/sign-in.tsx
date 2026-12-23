import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useState, type SubmitEvent } from "react";
import { z } from "../lib/zod.ts";
import { callAuth, Credentials, NewAccount, NextPage } from "../features/account/account.ts";
import { Field } from "../lib/Field.tsx";
import { useReady } from "../lib/ready.ts";
import { seo } from "../lib/seo.ts";
import { problem, useWords } from "../words/index.ts";

export const Route = createFileRoute("/sign-in")({
  validateSearch: NextPage,
  head: ({ matches, match }) => {
    const { title, description } = match.context.words.signIn;
    return seo({ matches, match, path: "/sign-in", title, description });
  },
  component: SignIn,
});

function SignIn() {
  const { next = "/account" } = Route.useSearch();
  const router = useRouter();
  const words = useWords();
  const t = words.signIn;
  const ready = useReady();
  const [isNew, setIsNew] = useState(false);
  const [wrong, setWrong] = useState<Partial<Record<"name" | "email" | "password", string[]>>>({});
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  async function send(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const result = (isNew ? NewAccount : Credentials).safeParse(Object.fromEntries(new FormData(form)));
    const problems = result.success ? {} : z.flattenError(result.error).fieldErrors;
    setWrong(problems);
    if (!result.success) {
      form.querySelector<HTMLElement>(`[name=${Object.keys(problems)[0]}]`)?.focus();
      return;
    }
    setSending(true);
    const failed = await callAuth(isNew ? "sign-up/email" : "sign-in/email", result.data);
    setError(failed);
    setSending(false);
    if (failed) return;
    await router.invalidate();
    await router.navigate({ href: next });
  }

  return (
    <div className="page section narrow">
      {/* post: sent before the scripts have loaded, a form would otherwise put the password into the address. */}
      <form className="card stack" method="post" noValidate onSubmit={(event) => void send(event)}>
        <h1>{isNew ? t.create : t.signIn}</h1>
        {isNew && (
          <Field label={t.name} wrong={wrong.name && problem(words, wrong.name[0])}>
            {(props) => <input className="input" name="name" autoComplete="name" {...props} />}
          </Field>
        )}
        <Field label={t.email} wrong={wrong.email && problem(words, wrong.email[0])}>
          {(props) => <input className="input" name="email" type="email" autoComplete="username" {...props} />}
        </Field>
        <Field label={t.password} wrong={wrong.password && problem(words, wrong.password[0])}>
          {(props) => (
            <input
              className="input"
              name="password"
              type="password"
              autoComplete={isNew ? "new-password" : "current-password"}
              {...props}
            />
          )}
        </Field>
        {error && (
          <p className="notice danger" role="alert">
            {problem(words, error)}
          </p>
        )}
        <div className="cluster">
          <button className="button main" disabled={!ready || sending}>
            {isNew ? t.send : t.signIn}
          </button>
          <button className="button quiet" type="button" disabled={!ready} onClick={() => setIsNew(!isNew)}>
            {isNew ? t.haveOne : t.isNew}
          </button>
        </div>
      </form>
    </div>
  );
}
