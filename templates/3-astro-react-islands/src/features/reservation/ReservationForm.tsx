import { useId, useState, type SubmitEvent } from "react";
import type { StudioWords } from "../../words/studio.en.ts";
import { useReady } from "../../lib/ready.ts";
import { problems, send, usesSampleData, type Problems } from "./reservation.ts";

type State = "ready" | "sending" | "sent" | "failed";

/** Sends the reservation as JSON to PUBLIC_RESERVATIONS_URL. Any backend that answers 2xx will do. */
export function ReservationForm(props: { tool: string; endpoint: string; words: StudioWords["form"] }) {
  const { tool, endpoint, words } = props;
  const ready = useReady();
  const [state, setState] = useState<State>("ready");
  const [wrong, setWrong] = useState<Problems>({});

  async function submit(event: SubmitEvent<HTMLFormElement>) {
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
      setState((await send(endpoint, reservation)) ? "sent" : "failed");
    } catch {
      setState("failed");
    }
  }

  if (state === "sent")
    return (
      <p className="notice success" role="status">
        {usesSampleData ? words.sample : words.sent}
      </p>
    );

  return (
    <form className="card stack" method="post" noValidate onSubmit={(event) => void submit(event)}>
      <h2>{words.title}</h2>
      <Field name="name" label={words.name} autoComplete="name" wrong={wrong.name && words.problems[wrong.name]} />
      <Field
        name="email"
        label={words.email}
        type="email"
        autoComplete="email"
        wrong={wrong.email && words.problems[wrong.email]}
      />
      <Field name="from" label={words.from} type="date" wrong={wrong.from && words.problems[wrong.from]} />
      {state === "failed" && (
        <p className="notice danger" role="alert">
          {words.failed}
        </p>
      )}
      <button className="button main" disabled={!ready || state === "sending"}>
        {state === "sending" ? words.sending : words.submit}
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
