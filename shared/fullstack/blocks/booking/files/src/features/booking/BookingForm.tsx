"use client";

import { type SubmitEvent, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Field } from "../../lib/Field.tsx";
import { Progress } from "../../lib/Progress.tsx";
import { z } from "../../lib/zod.ts";
import { useProblem } from "../../words/client.tsx";
import type { Words } from "../../words/index.ts";
import { NewBooking, TRAP } from "./booking.ts";
import { Times } from "./Times.tsx";

type Wrong = Partial<Record<string, string[]>>;
type Answer = { problem: string | null; state?: "asked" | "booked"; wrong?: Wrong; times?: string[] };

const send = async (action: string, body: URLSearchParams): Promise<Answer> => {
  const answer = await fetch(action, { method: "POST", headers: { accept: "application/json" }, body });
  return (await answer.json()) as Answer;
};

const limit = (name: string, most: number) => ({ name, maxLength: most });

interface Props {
  offer: string;
  times: Date[];
  zone: string;
  t: Words["booking"]["form"];
}
/** Works without scripts too: then the browser sends it, and comes back to #booked, #asked or #unsent on this page. */
export function BookingForm({ offer, times: first, zone, t }: Props) {
  const say = useProblem();
  const id = useRef<string>(undefined);
  const [times, setTimes] = useState(first);
  const [wrong, setWrong] = useState<Wrong>({});
  const [failed, setFailed] = useState<string | null>(null);
  const [state, setState] = useState<"open" | "sending" | "asked" | "booked">("open");
  const action = `/api/book/${offer}`;

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = [...new FormData(form)].filter((field): field is [string, string] => typeof field[1] === "string");
    const checked = NewBooking.safeParse(Object.fromEntries(fields));
    const problems: Wrong = checked.success ? {} : z.flattenError(checked.error).fieldErrors;
    // On the page before the field gets the focus, so its error is read too.
    flushSync(() => setWrong(problems));
    setFailed(null);
    if (!checked.success) {
      const selector = `:is(input, textarea)[name=${Object.keys(problems)[0]}]`;
      [...form.querySelectorAll<HTMLElement>(selector)].find((field) => field.offsetParent)?.focus();
      return;
    }
    setState("sending");
    // The same number until we have an answer: a second try after a lost one is not a second booking.
    id.current ??= crypto.randomUUID();
    const body = new URLSearchParams([...fields, ["id", id.current]]);
    const answer = await send(action, body).catch((): Answer => ({ problem: "offline" }));
    if (answer.times) setTimes(answer.times.map((time) => new Date(time)));
    setWrong(answer.wrong ?? {});
    setFailed(answer.problem);
    setState(answer.state ?? "open");
  }

  if (state === "booked" || state === "asked")
    return (
      <p className="notice success" role="status">
        {t[state]}
      </p>
    );
  // Who has typed something already keeps it, and sees that there is nothing left.
  if (!first.length) return <p className="empty">{t.none}</p>;
  const error = (name: string) => wrong[name] && say(wrong[name][0]!);
  return (
    <form
      className="card stack"
      method="post"
      action={action}
      onSubmit={(event) => void submit(event)}
      ref={(form) => form?.setAttribute("novalidate", "")}
    >
      {state === "sending" && <Progress />}
      {(["booked", "asked", "unsent"] as const).map((name) => (
        <p className={`notice came-back ${name === "unsent" ? "danger" : "success"}`} id={name} key={name}>
          {t[name]}
        </p>
      ))}
      <Times times={times} zone={zone} t={t} />
      {wrong.starts && (
        <p className="notice danger" role="alert">
          {t.choose}
        </p>
      )}
      <Field label={t.name} wrong={error("name")}>
        {(props) => <input className="input" autoComplete="name" required {...limit("name", 100)} {...props} />}
      </Field>
      <Field label={t.email} wrong={error("email")}>
        {(props) => (
          <input className="input" type="email" autoComplete="email" required {...limit("email", 200)} {...props} />
        )}
      </Field>
      <Field label={t.note} wrong={error("note")}>
        {(props) => <textarea className="input" rows={3} {...limit("note", 2000)} {...props} />}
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
        <button className="button main" disabled={state === "sending" || !times.length}>
          {t.send}
        </button>
      </div>
    </form>
  );
}
