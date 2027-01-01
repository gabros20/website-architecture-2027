"use client";

import { useState, type ComponentProps, type ReactNode, type SubmitEvent } from "react";
import { flushSync } from "react-dom";
import { useProblem } from "../words/client.tsx";
import { Field } from "./Field.tsx";
import { Progress } from "./Progress.tsx";
import { useReady } from "./ready.ts";
import { z } from "./zod.ts";

interface FormProps<S extends z.ZodMiniObject> {
  /** Checks the fields before anything is sent. The server checks again. */
  schema: S;
  /** What an input takes, and its label. autoComplete says what the browser may fill in: "off" for nothing. */
  fields?: (ComponentProps<"input"> & {
    name: string;
    label: string;
    autoComplete: string;
    /** One of these, each with its words. The first is an empty one, so nobody sends what they never chose. */
    choices?: Record<string, string>;
  })[];
  /** Sends it, and gives the code of a problem or null: see useCall.ts. */
  run: (fields: z.output<S>) => Promise<string | null>;
  /** What the button says. */
  send: string;
  /** What stands below once it worked, until the next try. */
  said?: string;
  done?: () => void;
  /** Another page follows. Until it is there, the form stays busy. */
  leaves?: boolean;
  /** More buttons and links, beside it. */
  children?: ReactNode;
}

/** A form that shows what is wrong under each field, and one answer for the rest. */
export function Form<S extends z.ZodMiniObject>(props: FormProps<S>) {
  const { schema, fields = [], run, send, said, done, leaves, children } = props;
  const say = useProblem();
  const ready = useReady();
  const [wrong, setWrong] = useState<Partial<Record<string, string[]>>>({});
  const [failed, setFailed] = useState<string | null>(null);
  const [state, setState] = useState<"open" | "sending" | "done">("open");

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const result = schema.safeParse(Object.fromEntries(new FormData(form)));
    const problems: typeof wrong = result.success ? {} : z.flattenError(result.error).fieldErrors;
    // On the page before the field gets the focus, so its error is read too. What the last try said is over.
    flushSync(() => {
      setWrong(problems);
      setFailed(null);
      setState("open");
    });
    if (!result.success) {
      form.querySelector<HTMLElement>(`[name=${Object.keys(problems)[0]}]`)?.focus();
      return;
    }
    setState("sending");
    const problem = await run(result.data);
    setFailed(problem);
    if (problem) return setState("open");
    if (!leaves) setState("done");
    form.reset();
    return done?.();
  }

  return (
    // post: sent before the scripts have loaded, a form would otherwise put a password into the address.
    <form className="stack" method="post" noValidate onSubmit={(event) => void submit(event)}>
      {state === "sending" && <Progress />}
      {fields.map(({ label, choices, ...input }) => (
        <Field key={input.name} label={label} wrong={wrong[input.name] && say(wrong[input.name]![0]!)}>
          {(field) =>
            choices ? (
              <select className="input" name={input.name} defaultValue={input.defaultValue ?? ""} {...field}>
                <option value="">…</option>
                {Object.entries(choices).map(([value, words]) => (
                  <option key={value} value={value}>
                    {words}
                  </option>
                ))}
              </select>
            ) : (
              <input className="input" {...input} {...field} />
            )
          }
        </Field>
      ))}
      {failed && (
        <p className="notice danger" role="alert">
          {say(failed)}
        </p>
      )}
      {said && state === "done" && (
        <p className="notice success" role="status">
          {said}
        </p>
      )}
      <div className="cluster">
        <button className="button main" disabled={!ready || state === "sending"}>
          {send}
        </button>
        {children}
      </div>
    </form>
  );
}
