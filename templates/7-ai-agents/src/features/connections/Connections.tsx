import { useRouter } from "@tanstack/react-router";
import { useId, useState } from "react";
import { useReady } from "../../lib/ready.ts";
import { problem, useWords } from "../../words/index.ts";
import { Added, type Mode } from "./connection.ts";
import { addConnection, askAgain, chooseMode, removeConnection, type getConnections } from "./functions.ts";

type Connection = Awaited<ReturnType<typeof getConnections>>[number];

/** Runs one change, says what went wrong, and shows the new state. */
function useChange() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<unknown>(null);
  async function change(run: () => Promise<{ go?: string } | void>) {
    setBusy(true);
    setFailed(null);
    try {
      const answer = await run();
      // The login of the service. The server has checked the address.
      if (answer?.go) location.assign(answer.go);
      else await router.invalidate();
    } catch (error) {
      setFailed(error);
    }
    setBusy(false);
  }
  return { busy, failed, fail: setFailed, change };
}

function Problem({ failed }: { failed: unknown }) {
  const words = useWords();
  return failed ? (
    <p className="notice danger" role="alert">
      {problem(words, failed)}
    </p>
  ) : null;
}

export function AddConnection() {
  const t = useWords().connections;
  const { busy, failed, fail, change } = useChange();
  const id = useId();
  const ready = useReady();
  return (
    <form
      className="card stack"
      method="post"
      onSubmit={(event) => {
        event.preventDefault();
        const form = event.currentTarget;
        const data = Added.safeParse({ ...Object.fromEntries(new FormData(form)), back: location.pathname });
        if (!data.success) fail(data.error.issues[0]!.message);
        else
          void change(async () => {
            const answer = await addConnection({ data: data.data });
            form.reset();
            return answer;
          });
      }}
    >
      <Problem failed={failed} />
      <div className="field">
        <label htmlFor={`${id}url`}>{t.address}</label>
        <input
          id={`${id}url`}
          className="input"
          name="url"
          type="url"
          required
          placeholder="https://"
          autoComplete="off"
          aria-describedby={`${id}hint`}
        />
        <p id={`${id}hint`} className="hint">
          {t.hint}
        </p>
      </div>
      <div className="field">
        <label htmlFor={`${id}key`}>{t.key}</label>
        <input id={`${id}key`} className="input" name="token" type="password" autoComplete="off" />
      </div>
      <p>
        <button className="button main" disabled={!ready || busy}>
          {t.add}
        </button>
      </p>
    </form>
  );
}

export function ConnectionCard({ connection: { id, name, url, status, tools } }: { connection: Connection }) {
  const t = useWords().connections;
  const { busy, failed, change } = useChange();
  const [sure, setSure] = useState(false);
  const title = useId();
  const off = !useReady() || busy;
  const again = () => void change(() => askAgain({ data: { id, back: location.pathname } }));
  return (
    <section className="card stack connection" aria-labelledby={title}>
      <h2 id={title}>{name}</h2>
      <p className="small muted">{url}</p>
      <Problem failed={failed} />
      {status === "signIn" ? (
        <div className="notice stack">
          <p>{t.away}</p>
          <p>
            <button className="button main" disabled={off} onClick={again}>
              {t.signIn}
            </button>
          </p>
        </div>
      ) : (
        <>
          <h3>{t.tools}</h3>
          <p className="small muted">{tools.length ? t.choose : t.empty}</p>
          <ul className="files">
            {tools.map((tool) => (
              <Tool
                key={tool.name}
                tool={tool}
                off={off}
                choose={(mode) => void change(() => chooseMode({ data: { id, name: tool.name, mode } }))}
              />
            ))}
          </ul>
        </>
      )}
      <div className="cluster small">
        {sure ? (
          <>
            {t.sure}
            <button className="button" disabled={off} onClick={() => void change(() => removeConnection({ data: id }))}>
              {t.yes}
            </button>
            <button className="button quiet" onClick={() => setSure(false)}>
              {t.no}
            </button>
          </>
        ) : (
          <>
            {status === "ready" && (
              <button className="button" disabled={off} onClick={again}>
                {t.look}
              </button>
            )}
            <button className="button quiet" disabled={off} aria-label={t.remove(name)} onClick={() => setSure(true)}>
              {t.yes}
            </button>
          </>
        )}
      </div>
    </section>
  );
}

interface ToolProps {
  tool: Connection["tools"][number];
  off: boolean;
  choose: (mode: Mode) => void;
}

function Tool({ tool, off, choose }: ToolProps) {
  const t = useWords().connections;
  const id = useId();
  return (
    <li className="cluster between">
      <div id={id} className="stack">
        <code>{tool.name}</code>
        {/* In full: the model reads exactly this. */}
        <p className="small muted">{tool.about}</p>
        {tool.reads && <p className="small muted">{t.reads}</p>}
        {tool.changed && <p className="notice small">{t.changed}</p>}
      </div>
      <select
        className="input"
        aria-labelledby={id}
        disabled={off}
        value={tool.mode}
        onChange={(event) => choose(event.target.value as Mode)}
      >
        {(["off", "ask", "read"] as const).map((mode) => (
          <option key={mode} value={mode}>
            {t.modes[mode]}
          </option>
        ))}
      </select>
    </li>
  );
}
