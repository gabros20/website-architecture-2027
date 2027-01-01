"use client";

import { startTransition, useState, type SubmitEvent } from "react";
import { flushSync } from "react-dom";
import { z } from "../../lib/zod.ts";
import { Field } from "../../lib/Field.tsx";
import { Progress } from "../../lib/Progress.tsx";
import { lost } from "../../lib/lost.ts";
import { useReady } from "../../lib/ready.ts";
import { useProblem } from "../../words/client.tsx";
import type { Words } from "../../words/index.ts";
import { makeReservation } from "./actions.ts";
import { NewReservation, today } from "./reservation.ts";

type Wrong = Partial<Record<keyof NewReservation, string[]>>;

export function ReserveForm({ toolId, t }: { toolId: string; t: Words["form"] }) {
  const say = useProblem();
  const ready = useReady();
  const [wrong, setWrong] = useState<Wrong>({});
  const [state, setState] = useState<{ sending?: true; done?: true; error?: string }>({});

  function send(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const result = NewReservation.safeParse({ toolId, ...Object.fromEntries(new FormData(form)) });
    const problems: Wrong = result.success ? {} : z.flattenError(result.error).fieldErrors;
    // On the page before the field gets the focus, so its error is read too.
    flushSync(() => setWrong(problems));
    if (!result.success) {
      form.querySelector<HTMLElement>(`[name=${Object.keys(problems)[0]}]`)?.focus();
      return;
    }
    setState({ sending: true });
    startTransition(async () => {
      const error = await makeReservation(result.data).catch(lost);
      setState(error ? { error } : { done: true });
    });
  }

  return (
    <form className="card stack" method="post" noValidate onSubmit={send}>
      <h2>{t.heading}</h2>
      {state.sending && <Progress />}
      <Field label={t.from} wrong={wrong.from && say(wrong.from[0]!)}>
        {(props) => <input className="input" name="from" type="date" min={today()} {...props} />}
      </Field>
      <Field label={t.days} wrong={wrong.days && say(wrong.days[0]!)}>
        {(props) => <input className="input" name="days" inputMode="numeric" defaultValue="2" {...props} />}
      </Field>
      {state.error && (
        <p className="notice danger" role="alert">
          {say(state.error)}
        </p>
      )}
      {state.done && (
        <p className="notice success" role="status">
          {t.done}
        </p>
      )}
      <button className="button main" disabled={!ready || state.sending}>
        {t.send}
      </button>
    </form>
  );
}
