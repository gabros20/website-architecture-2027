"use client";

import { type SubmitEvent, useState } from "react";
import { flushSync } from "react-dom";
import { Field } from "../../lib/Field.tsx";
import { Progress } from "../../lib/Progress.tsx";
import { z } from "../../lib/zod.ts";
import { useProblem } from "../../words/client.tsx";
import type { Words } from "../../words/index.ts";
import { forms, TRAP } from "./form.ts";

type Answer = { problem: string | null; wrong?: Partial<Record<string, string[]>> };

const send = async (body: URLSearchParams): Promise<Answer> => {
  const answer = await fetch("/api/forms/contact", { method: "POST", headers: { accept: "application/json" }, body });
  return (await answer.json()) as Answer;
};

const limit = (name: "name" | "email" | "message", most: number) => ({ name, maxLength: most, required: true });

/** Works without scripts too: then the browser sends it, and comes back to #sent or #unsent on this page. */
export function ContactForm({ t }: { t: Words["forms"]["contact"] }) {
  const say = useProblem();
  const [wrong, setWrong] = useState<Answer["wrong"]>({});
  const [failed, setFailed] = useState<string | null>(null);
  const [state, setState] = useState<"open" | "sending" | "sent">("open");

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = [...new FormData(form)].filter((field): field is [string, string] => typeof field[1] === "string");
    const checked = forms.contact.safeParse(Object.fromEntries(fields));
    const problems: Answer["wrong"] = checked.success ? {} : z.flattenError(checked.error).fieldErrors;
    // On the page before the field gets the focus, so its error is read too.
    flushSync(() => setWrong(problems));
    setFailed(null);
    if (!checked.success) {
      form.querySelector<HTMLElement>(`[name=${Object.keys(problems)[0]}]`)?.focus();
      return;
    }
    setState("sending");
    // What somebody wrote stays in the form until we have it.
    const answer = await send(new URLSearchParams(fields)).catch((): Answer => ({ problem: "offline" }));
    setWrong(answer.wrong ?? {});
    setFailed(answer.problem);
    setState(answer.problem ? "open" : "sent");
  }

  if (state === "sent")
    return (
      <p className="notice success" role="status">
        {t.sent}
      </p>
    );
  const error = (name: string) => wrong?.[name] && say(wrong[name][0]!);
  return (
    <form
      className="card stack"
      method="post"
      action="/api/forms/contact"
      // The browser checks only while there is no script: its messages are in its own language.
      onSubmit={(event) => void submit(event)}
      ref={(form) => form?.setAttribute("novalidate", "")}
    >
      {state === "sending" && <Progress />}
      <p className="notice success came-back" id="sent">
        {t.sent}
      </p>
      <p className="notice danger came-back" id="unsent">
        {t.unsent}
      </p>
      <Field label={t.name} wrong={error("name")}>
        {(props) => <input className="input" autoComplete="name" {...limit("name", 100)} {...props} />}
      </Field>
      <Field label={t.email} wrong={error("email")}>
        {(props) => <input className="input" type="email" autoComplete="email" {...limit("email", 200)} {...props} />}
      </Field>
      <Field label={t.message} wrong={error("message")}>
        {(props) => <textarea className="input" rows={6} {...limit("message", 5000)} {...props} />}
      </Field>
      <label className="trap" aria-hidden="true">
        {t.trap}
        <input name={TRAP} tabIndex={-1} autoComplete="off" />
      </label>
      {failed && (
        <p className="notice danger" role="alert">
          {say(failed)}
        </p>
      )}
      <div className="cluster">
        <button className="button main" disabled={state === "sending"}>
          {t.send}
        </button>
      </div>
    </form>
  );
}
