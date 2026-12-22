import { useRouter } from "@tanstack/react-router";
import { useState, type SubmitEvent } from "react";
import { z } from "../../lib/zod.ts";
import { Field } from "../../lib/Field.tsx";
import { makeReservation } from "./functions.ts";
import { NewReservation, today } from "./reservation.ts";

type Wrong = Partial<Record<keyof NewReservation, string[]>>;

export function ReserveForm({ toolId }: { toolId: string }) {
  const router = useRouter();
  const [wrong, setWrong] = useState<Wrong>({});
  const [state, setState] = useState<{ sending?: true; done?: true; error?: string }>({});

  async function send(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const result = NewReservation.safeParse({ toolId, ...Object.fromEntries(new FormData(form)) });
    const problems: Wrong = result.success ? {} : z.flattenError(result.error).fieldErrors;
    setWrong(problems);
    if (!result.success) {
      form.querySelector<HTMLElement>(`[name=${Object.keys(problems)[0]}]`)?.focus();
      return;
    }
    setState({ sending: true });
    try {
      await makeReservation({ data: result.data });
      setState({ done: true });
    } catch (error) {
      setState({ error: error instanceof Error ? error.message : "That did not work." });
    }
    await router.invalidate();
  }

  return (
    <form className="card stack" noValidate onSubmit={(event) => void send(event)}>
      <h2>Reserve it</h2>
      <Field label="Collect on" wrong={wrong.from?.[0]}>
        {(props) => <input className="input" name="from" type="date" min={today()} {...props} />}
      </Field>
      <Field label="Days" wrong={wrong.days?.[0]}>
        {(props) => <input className="input" name="days" inputMode="numeric" defaultValue="2" {...props} />}
      </Field>
      {state.error && (
        <p className="notice danger" role="alert">
          {state.error}
        </p>
      )}
      {state.done && (
        <p className="notice success" role="status">
          Reserved. It is on your list.
        </p>
      )}
      <button className="button main" disabled={state.sending}>
        Reserve
      </button>
    </form>
  );
}
