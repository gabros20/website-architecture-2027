"use client";

import { useState, type ReactNode, type SubmitEvent } from "react";
import { flushSync } from "react-dom";
import { Field } from "../../lib/Field.tsx";
import { Progress } from "../../lib/Progress.tsx";
import { useReady } from "../../lib/ready.ts";
import { z } from "../../lib/zod.ts";
import { useProblem } from "../../words/client.tsx";
import { callAuth, type AuthCall } from "./account.ts";

interface Props {
  call: AuthCall;
  /** Checks the fields before anything is sent. */
  schema: z.ZodMiniObject;
  fields?: { name: string; label: string; type?: "email" | "password"; autoComplete: string }[];
  /** Goes along with the fields. */
  extra?: Record<string, unknown>;
  /** What the button says. */
  send: string;
  done: () => void;
  /** Another page follows. Until it is there, the form stays busy. */
  leaves?: boolean;
  /** More buttons and links, beside it. */
  children?: ReactNode;
}

/** A form that talks to the login service. It shows what is wrong under each field, and one answer for the rest. */
export function AuthForm({ call, schema, fields = [], extra, send, done, leaves, children }: Props) {
  const say = useProblem();
  const ready = useReady();
  const [wrong, setWrong] = useState<Partial<Record<string, string[]>>>({});
  const [failed, setFailed] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const result = schema.safeParse(Object.fromEntries(new FormData(form)));
    const problems: typeof wrong = result.success ? {} : z.flattenError(result.error).fieldErrors;
    // On the page before the field gets the focus, so its error is read too.
    flushSync(() => setWrong(problems));
    if (!result.success) {
      form.querySelector<HTMLElement>(`[name=${Object.keys(problems)[0]}]`)?.focus();
      return;
    }
    setSending(true);
    const problem = await callAuth(call, { ...result.data, ...extra });
    setFailed(problem);
    if (problem || !leaves) setSending(false);
    if (problem) return;
    form.reset();
    done();
  }

  return (
    // post: sent before the scripts have loaded, a form would otherwise put the password into the address.
    <form className="stack" method="post" noValidate onSubmit={(event) => void submit(event)}>
      {sending && <Progress />}
      {fields.map(({ label, ...input }) => (
        <Field key={input.name} label={label} wrong={wrong[input.name] && say(wrong[input.name]![0]!)}>
          {(props) => <input className="input" {...input} {...props} />}
        </Field>
      ))}
      {failed && (
        <p className="notice danger" role="alert">
          {say(failed)}
        </p>
      )}
      <div className="cluster">
        <button className="button main" disabled={!ready || sending}>
          {send}
        </button>
        {children}
      </div>
    </form>
  );
}
