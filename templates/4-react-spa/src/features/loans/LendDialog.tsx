import { useSuspenseQuery } from "@tanstack/react-query";
import { useRef, useState, type SubmitEvent } from "react";
import { z } from "../../lib/zod.ts";
import { Field } from "../../lib/Field.tsx";
import { toolsQuery } from "../tools/api.ts";
import { useLend } from "./api.ts";
import { NewLoan } from "./loans.ts";

type Wrong = Partial<Record<keyof NewLoan, string[]>>;

export function LendDialog() {
  const dialog = useRef<HTMLDialogElement>(null);
  const [wrong, setWrong] = useState<Wrong>({});
  const { data: tools } = useSuspenseQuery(toolsQuery);
  const lend = useLend();

  function send(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const result = NewLoan.safeParse(Object.fromEntries(new FormData(form)));
    const problems: Wrong = result.success ? {} : z.flattenError(result.error).fieldErrors;
    setWrong(problems);
    if (!result.success) {
      form.querySelector<HTMLElement>(`[name=${Object.keys(problems)[0]}]`)?.focus();
      return;
    }
    lend.mutate(result.data, {
      onSuccess: () => {
        form.reset();
        dialog.current?.close();
      },
    });
  }

  return (
    <>
      <button className="button main" onClick={() => dialog.current?.showModal()}>
        Lend a machine
      </button>
      <dialog className="card" ref={dialog} aria-labelledby="lend-title">
        <form className="stack" noValidate onSubmit={send}>
          <h2 id="lend-title">Lend a machine</h2>
          <Field label="Machine" wrong={wrong.tool?.[0]}>
            {(props) => (
              <select className="input" name="tool" defaultValue="" {...props}>
                <option value="" disabled>
                  Pick one
                </option>
                {tools
                  .filter((tool) => tool.free)
                  .map((tool) => (
                    <option key={tool.id} value={tool.id}>
                      {tool.name}
                    </option>
                  ))}
              </select>
            )}
          </Field>
          <Field label="Member" wrong={wrong.member?.[0]}>
            {(props) => <input className="input" name="member" autoComplete="off" {...props} />}
          </Field>
          <Field label="Days" wrong={wrong.days?.[0]}>
            {(props) => <input className="input" name="days" inputMode="numeric" defaultValue="2" {...props} />}
          </Field>
          {lend.isError && (
            <p className="notice danger" role="alert">
              {lend.error.message}
            </p>
          )}
          <div className="cluster">
            <button className="button main" disabled={lend.isPending}>
              Lend it
            </button>
            <button className="button quiet" type="button" onClick={() => dialog.current?.close()}>
              Cancel
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}
