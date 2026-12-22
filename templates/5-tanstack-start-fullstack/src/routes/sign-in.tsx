import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useState, type SubmitEvent } from "react";
import { z } from "../lib/zod.ts";
import { callAuth, Credentials, NewAccount, NextPage } from "../features/account/account.ts";
import { Field } from "../lib/Field.tsx";
import { seo } from "../lib/seo.ts";

export const Route = createFileRoute("/sign-in")({
  validateSearch: NextPage,
  head: ({ matches }) =>
    seo({
      matches,
      path: "/sign-in",
      title: "Sign in | Full-stack React",
      description: "Sign in or create an account to book a machine at the print studio.",
    }),
  component: SignIn,
});

function SignIn() {
  const { next = "/my" } = Route.useSearch();
  const router = useRouter();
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
    const problem = await callAuth(isNew ? "sign-up/email" : "sign-in/email", result.data);
    setError(problem);
    setSending(false);
    if (problem) return;
    await router.invalidate();
    await router.navigate({ href: next });
  }

  return (
    <div className="page section narrow">
      <form className="card stack" noValidate onSubmit={(event) => void send(event)}>
        <h1>{isNew ? "Create an account" : "Sign in"}</h1>
        {isNew && (
          <Field label="Name" wrong={wrong.name?.[0]}>
            {(props) => <input className="input" name="name" autoComplete="name" {...props} />}
          </Field>
        )}
        <Field label="Email" wrong={wrong.email?.[0]}>
          {(props) => <input className="input" name="email" type="email" autoComplete="username" {...props} />}
        </Field>
        <Field label="Password" wrong={wrong.password?.[0]}>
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
            {error}
          </p>
        )}
        <div className="cluster">
          <button className="button main" disabled={sending}>
            {isNew ? "Create account" : "Sign in"}
          </button>
          <button className="button quiet" type="button" onClick={() => setIsNew(!isNew)}>
            {isNew ? "I have an account" : "I am new here"}
          </button>
        </div>
      </form>
    </div>
  );
}
