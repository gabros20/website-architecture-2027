"use client";

import { useState, type SubmitEvent } from "react";
import { z } from "../../lib/zod.ts";
import { Field } from "../../lib/Field.tsx";
import { useReady } from "../../lib/ready.ts";
import { useProblem } from "../../words/client.tsx";
import type { Words } from "../../words/index.ts";
import { callAuth, Credentials, NewAccount } from "./account.ts";

/** `next` is an address on this site: the page has checked it. */
export function SignInForm({ next, t }: { next: string; t: Words["account"] }) {
  const say = useProblem();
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
    // A new document: pages kept in the memory of the tab were made for a visitor without an account.
    if (!failed) location.replace(next);
  }

  return (
    // post: sent before the scripts have loaded, a form would otherwise put the password into the address.
    <form className="card stack" method="post" noValidate onSubmit={(event) => void send(event)}>
      <h1>{isNew ? t.create : t.signIn}</h1>
      {isNew && (
        <Field label={t.name} wrong={wrong.name && say(wrong.name[0]!)}>
          {(props) => <input className="input" name="name" autoComplete="name" {...props} />}
        </Field>
      )}
      <Field label={t.email} wrong={wrong.email && say(wrong.email[0]!)}>
        {(props) => <input className="input" name="email" type="email" autoComplete="username" {...props} />}
      </Field>
      <Field label={t.password} wrong={wrong.password && say(wrong.password[0]!)}>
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
          {say(error)}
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
  );
}
