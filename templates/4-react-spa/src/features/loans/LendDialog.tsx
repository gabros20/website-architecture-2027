import { useSuspenseQuery } from "@tanstack/react-query";
import { useRef, useState, type SubmitEvent } from "react";
import { flushSync } from "react-dom";
import { z } from "../../lib/zod.ts";
import { Field } from "../../lib/Field.tsx";
import { problem, wrongFields } from "../../lib/problem.ts";
import { useWords } from "../../words/index.ts";
import { toolsQuery } from "../tools/api.ts";
import { useLend } from "./api.ts";
import { NewLoan } from "./loans.ts";

type Wrong = Partial<Record<keyof NewLoan, string[]>>;

export function LendDialog() {
  const dialog = useRef<HTMLDialogElement>(null);
  const [wrong, setWrong] = useState<Wrong>({});
  const { data: tools } = useSuspenseQuery(toolsQuery);
  const lend = useLend();
  const words = useWords();
  // Kept here, or the browser would pick another machine by itself when this one leaves the list.
  const [machine, setMachine] = useState("");
  const free = tools.filter((tool) => tool.free);
  const why = (codes?: string[]) =>
    codes?.[0] ? (words.lend.wrong[codes[0] as keyof typeof words.lend.wrong] ?? words.errors.other) : undefined;

  function show(problems: Wrong, form: HTMLFormElement) {
    // On the page before the field gets the focus, so its error is read too.
    flushSync(() => setWrong(problems));
    const [first] = Object.keys(problems);
    if (first) form.querySelector<HTMLElement>(`[name="${CSS.escape(first)}"]`)?.focus();
  }

  function send(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const result = NewLoan.safeParse(Object.fromEntries(new FormData(form)));
    show(result.success ? {} : z.flattenError(result.error).fieldErrors, form);
    if (!result.success) return;
    lend.mutate(result.data, {
      onSuccess: () => {
        form.reset();
        setMachine("");
        dialog.current?.close();
      },
      onError: (error) => show(wrongFields(error), form),
    });
  }

  return (
    <>
      <button className="button main" onClick={() => dialog.current?.showModal()}>
        {words.lend.open}
      </button>
      <dialog
        className="card"
        ref={dialog}
        aria-labelledby="lend-title"
        // Also after Esc. What went wrong the last time says nothing about the next.
        onClose={() => {
          setWrong({});
          lend.reset();
        }}
      >
        <form className="stack" noValidate onSubmit={send}>
          <h2 id="lend-title">{words.lend.open}</h2>
          <Field label={words.lend.machine} wrong={why(wrong.tool)}>
            {(props) => (
              <select
                className="input"
                name="tool"
                value={free.some(({ id }) => id === machine) ? machine : ""}
                onChange={(event) => setMachine(event.target.value)}
                {...props}
              >
                <option value="" disabled>
                  {words.lend.pick}
                </option>
                {free.map((tool) => (
                  <option key={tool.id} value={tool.id}>
                    {tool.name}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <Field label={words.lend.member} wrong={why(wrong.member)}>
            {(props) => <input className="input" name="member" autoComplete="off" {...props} />}
          </Field>
          <Field label={words.lend.days} wrong={why(wrong.days)}>
            {(props) => <input className="input" name="days" inputMode="numeric" defaultValue="2" {...props} />}
          </Field>
          {lend.isError && (
            <p className="notice danger" role="alert">
              {problem(lend.error, words.errors)}
            </p>
          )}
          <div className="cluster">
            <button className="button main" disabled={lend.isPending}>
              {words.lend.send}
            </button>
            <button className="button quiet" type="button" onClick={() => dialog.current?.close()}>
              {words.lend.cancel}
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}
