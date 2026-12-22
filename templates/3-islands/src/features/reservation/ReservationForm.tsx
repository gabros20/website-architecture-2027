import { useId, useState, type SubmitEvent } from "react";
import { problems, type Problems } from "./reservation.ts";

type State = "ready" | "sending" | "sent" | "failed";

/** Sends the reservation as JSON to PUBLIC_RESERVATIONS_URL. Any backend that answers 2xx will do. */
export function ReservationForm({ tool, endpoint }: { tool: string; endpoint: string }) {
  const [state, setState] = useState<State>("ready");
  const [wrong, setWrong] = useState<Problems>({});

  async function send(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const text = (name: string) => (data.get(name) as string | null) ?? "";
    const reservation = { tool, name: text("name"), email: text("email"), from: text("from") };
    const found = problems(reservation, new Date().toLocaleDateString("sv"));
    setWrong(found);
    const first = Object.keys(found)[0];
    if (first) {
      form.querySelector<HTMLInputElement>(`[name=${first}]`)?.focus();
      return;
    }

    setState("sending");
    try {
      const answer = await fetch(endpoint, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(reservation),
        signal: AbortSignal.timeout(10_000),
      });
      setState(answer.ok ? "sent" : "failed");
    } catch {
      setState("failed");
    }
  }

  if (state === "sent")
    return (
      <p className="notice success" role="status">
        Reserved. We wrote to you with the pick-up time.
      </p>
    );

  return (
    <form className="card stack" noValidate onSubmit={(event) => void send(event)}>
      <h2>Reserve it</h2>
      <Field name="name" label="Name" autoComplete="name" wrong={wrong.name} />
      <Field name="email" label="Email" type="email" autoComplete="email" wrong={wrong.email} />
      <Field name="from" label="Collect on" type="date" wrong={wrong.from} />
      {state === "failed" && (
        <p className="notice danger" role="alert">
          It did not go through. Nothing was reserved, so you can safely try again.
        </p>
      )}
      <button className="button main" disabled={state === "sending"}>
        {state === "sending" ? "Sending" : "Reserve"}
      </button>
    </form>
  );
}

interface FieldProps {
  name: string;
  label: string;
  type?: string;
  autoComplete?: string;
  wrong: string | undefined;
}

function Field({ label, wrong, ...input }: FieldProps) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        className="input"
        aria-invalid={wrong ? true : undefined}
        aria-describedby={wrong ? `${id}-wrong` : undefined}
        {...input}
      />
      {wrong && (
        <p className="error" id={`${id}-wrong`}>
          {wrong}
        </p>
      )}
    </div>
  );
}
