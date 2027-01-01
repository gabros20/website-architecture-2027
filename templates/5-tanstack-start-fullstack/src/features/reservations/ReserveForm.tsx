import { useRouter } from "@tanstack/react-router";
import { useState, type SubmitEvent } from "react";
import { flushSync } from "react-dom";
import { z } from "../../lib/zod.ts";
import { Field } from "../../lib/Field.tsx";
import { Progress } from "../../lib/Progress.tsx";
import { useReady } from "../../lib/ready.ts";
import { problem, useWords } from "../../words/index.ts";
import { makeReservation } from "./functions.ts";
import { NewReservation, today } from "./reservation.ts";

type Wrong = Partial<Record<keyof NewReservation, string[]>>;

export function ReserveForm({ toolId }: { toolId: string }) {
  const router = useRouter();
  const words = useWords();
  const ready = useReady();
  const [wrong, setWrong] = useState<Wrong>({});
  const [state, setState] = useState<{ sending?: true; done?: true; error?: string }>({});

  async function send(event: SubmitEvent<HTMLFormElement>) {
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
    try {
      await makeReservation({ data: result.data });
      setState({ done: true });
    } catch (error) {
      setState({ error: problem(words, error) });
    }
    await router.invalidate();
  }

  return (
    <form className="card stack" method="post" noValidate onSubmit={(event) => void send(event)}>
      <h2>{words.form.heading}</h2>
      {state.sending && <Progress />}
      <Field label={words.form.from} wrong={wrong.from && problem(words, wrong.from[0])}>
        {(props) => <input className="input" name="from" type="date" min={today()} {...props} />}
      </Field>
      <Field label={words.form.days} wrong={wrong.days && problem(words, wrong.days[0])}>
        {(props) => <input className="input" name="days" inputMode="numeric" defaultValue="2" {...props} />}
      </Field>
      {state.error && (
        <p className="notice danger" role="alert">
          {state.error}
        </p>
      )}
      {state.done && (
        <p className="notice success" role="status">
          {words.form.done}
        </p>
      )}
      <button className="button main" disabled={!ready || state.sending}>
        {words.form.send}
      </button>
    </form>
  );
}
