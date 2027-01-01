import { Link } from "@tanstack/react-router";
import { useEffect, useId, useRef, useState } from "react";
import { useChange } from "../../lib/useChange.tsx";
import { useWords } from "../../words/index.ts";
import { acceptMemory, forgetMemory, writeMemory, type getMemories } from "./functions.ts";

type Known = Awaited<ReturnType<typeof getMemories>>[number];

export function Memory({ all }: { all: Known[] }) {
  const t = useWords().memory;
  const { change, off, wrong } = useChange();
  const [editing, setEditing] = useState<string>();
  const forget = (id: string) => void change(() => forgetMemory({ data: id }));
  const suggested = all.filter((m) => m.state === "suggested");
  const known = all.filter((m) => m.state === "active");
  return (
    <>
      <h1>{t.title}</h1>
      <p className="muted readable">{t.lead}</p>
      {wrong}
      {!!suggested.length && (
        <section className="card stack">
          <h2>{t.suggestions}</h2>
          <p className="small muted readable">{t.guessed}</p>
          <ul className="files">
            {suggested.map((m) => (
              <li key={m.id} className="cluster between">
                <Told known={m} />
                <span className="cluster small">
                  <button
                    className="button"
                    disabled={off}
                    aria-describedby={m.id}
                    onClick={() => void change(() => acceptMemory({ data: m.id }))}
                  >
                    {t.accept}
                  </button>
                  <button className="button quiet" disabled={off} aria-describedby={m.id} onClick={() => forget(m.id)}>
                    {t.dismiss}
                  </button>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
      <h2>{t.known}</h2>
      {known.length ? (
        <ul className="files">
          {known.map((m) => (
            <li key={m.id} className="cluster between">
              {editing === m.id ? (
                <Write
                  text={m.text}
                  label={t.save}
                  off={off}
                  cancel={() => setEditing(undefined)}
                  save={async (text) => {
                    const isSaved = await change(() => writeMemory({ data: { text, instead: m.id } }));
                    if (isSaved) setEditing(undefined);
                    return isSaved;
                  }}
                />
              ) : (
                <>
                  <Told known={m} />
                  <span className="cluster small">
                    <button
                      className="button quiet"
                      disabled={off}
                      aria-describedby={m.id}
                      onClick={() => setEditing(m.id)}
                    >
                      {t.edit}
                    </button>
                    <button
                      className="button quiet"
                      disabled={off}
                      aria-describedby={m.id}
                      onClick={() => forget(m.id)}
                    >
                      {t.forget}
                    </button>
                  </span>
                </>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="empty">{t.none}</p>
      )}
      <Write label={t.add} off={off} save={(text) => change(() => writeMemory({ data: { text } }))} />
      <p className="small muted readable">{t.gone}</p>
    </>
  );
}

/** What it says, and why the assistant believes it. */
function Told({ known: { id, text, quote, threadId } }: { known: Known }) {
  const t = useWords().memory;
  return (
    <div className="stack">
      <p id={id}>{text}</p>
      <p className="small muted">
        {quote && `${t.quote(quote)} `}
        {threadId ? (
          <Link to="/chat/$id" params={{ id: threadId }}>
            {t.conversation}
          </Link>
        ) : (
          t.own
        )}
      </p>
    </div>
  );
}

interface WriteProps {
  text?: string;
  label: string;
  off: boolean;
  save: (text: string) => Promise<boolean>;
  cancel?: () => void;
}

function Write({ text = "", label, off, save, cancel }: WriteProps) {
  const t = useWords().memory;
  const id = useId();
  const box = useRef<HTMLInputElement>(null);
  // The person has just pressed "Change".
  const changing = !!cancel;
  useEffect(() => {
    if (changing) box.current?.focus();
  }, [changing]);
  return (
    <form
      className="stack write"
      method="post"
      onSubmit={(event) => {
        event.preventDefault();
        const form = event.currentTarget;
        void save(box.current!.value).then((isSaved) => isSaved && !cancel && form.reset());
      }}
    >
      <div className="field">
        <label htmlFor={id}>{t.text}</label>
        <input
          id={id}
          ref={box}
          className="input"
          name="text"
          required
          maxLength={500}
          defaultValue={text}
          autoComplete="off"
        />
      </div>
      <p className="cluster">
        <button className="button main" disabled={off}>
          {label}
        </button>
        {cancel && (
          <button type="button" className="button quiet" onClick={cancel}>
            {t.cancel}
          </button>
        )}
      </p>
    </form>
  );
}
