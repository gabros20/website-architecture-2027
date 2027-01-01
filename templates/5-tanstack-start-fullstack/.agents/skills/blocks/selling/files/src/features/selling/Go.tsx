"use client";

import { type ReactNode, type SubmitEvent, useEffect, useState } from "react";
import { Field } from "../../lib/Field.tsx";
import { Progress } from "../../lib/Progress.tsx";
import { useReady } from "../../lib/ready.ts";
import { useLanguage, useProblem } from "../../words/client.tsx";

type Wrong = Record<string, string[]>;
interface Answer {
  url?: string;
  done?: string;
  problem?: string;
  wrong?: Wrong;
}
interface Props {
  act: "buy" | "open" | "manage" | "withdraw";
  label: string;
  /** What goes with it and nobody has to type. */
  fields?: Record<string, string>;
  /** What to say afterwards, by the word the server answers with. */
  done?: Record<string, string>;
  /** What stands below that, such as where to go now. */
  after?: ReactNode;
  children?: (wrong: (name: string) => string | undefined) => ReactNode;
}

const send = async (body: object): Promise<Answer> => {
  const headers = { "content-type": "application/json" };
  const answer = await fetch("/api/selling", { method: "POST", headers, body: JSON.stringify(body) });
  return (await answer.json()) as Answer;
};

/** A button that asks our server and then goes where it says: to Stripe, or nowhere. */
export function Go({ act, label, fields, done = {}, after, children }: Props) {
  const { locale } = useLanguage();
  const say = useProblem();
  const isReady = useReady();
  const [busy, setBusy] = useState(false);
  const [answer, setAnswer] = useState<Answer>({});

  // Whoever comes back from Stripe with "Back" finds this page as they left it.
  useEffect(() => {
    const back = ({ persisted }: PageTransitionEvent) => persisted && setBusy(false);
    addEventListener("pageshow", back);
    return () => removeEventListener("pageshow", back);
  }, []);

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const typed = Object.fromEntries(new FormData(form));
    setBusy(true);
    const said = await send({ ...typed, ...fields, act, locale }).catch((): Answer => ({ problem: "offline" }));
    // What is wrong stands under its field. One sentence for the whole form is for everything else.
    const first = form.querySelector<HTMLElement>(`[name=${Object.keys(said.wrong ?? {})[0] ?? "none"}]`);
    first?.focus();
    setAnswer(first ? { wrong: said.wrong! } : said);
    if (said.url) location.assign(said.url);
    else setBusy(false);
  }

  if (answer.done)
    return (
      <div className="stack">
        <p className="notice success" role="status">
          {done[answer.done]}
        </p>
        {after}
      </div>
    );
  return (
    <form className="stack" method="post" onSubmit={(event) => void submit(event)} noValidate={!!children}>
      {busy && <Progress leaving={!children} />}
      {children?.((name) => answer.wrong?.[name] && say(answer.wrong[name][0]!))}
      {answer.problem && (
        <p className="notice danger" role="alert">
          {say(answer.problem)}
        </p>
      )}
      <div className="cluster">
        {/* The page of Stripe for a plan is also where it ends, so it isn't the loudest thing here. */}
        <button className={`button ${act === "manage" ? "" : "main"}`} disabled={busy || !isReady}>
          {label}
        </button>
      </div>
    </form>
  );
}

interface WithdrawalProps {
  number: string;
  t: { number: string; name: string; email: string; send: string; back: string; read: string };
}
export const Withdrawal = ({ number, t }: WithdrawalProps) => (
  <Go act="withdraw" label={t.send} done={{ back: t.back, read: t.read }}>
    {(wrong) => (
      <>
        <Field label={t.number} wrong={wrong("number")}>
          {(props) => (
            <input className="input" name="number" defaultValue={number} maxLength={40} autoComplete="off" {...props} />
          )}
        </Field>
        <Field label={t.name} wrong={wrong("name")}>
          {(props) => <input className="input" name="name" autoComplete="name" maxLength={100} {...props} />}
        </Field>
        <Field label={t.email} wrong={wrong("email")}>
          {(props) => (
            <input className="input" name="email" type="email" autoComplete="email" maxLength={200} {...props} />
          )}
        </Field>
      </>
    )}
  </Go>
);
