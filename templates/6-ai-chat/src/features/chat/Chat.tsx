import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { useReady } from "../../lib/ready.ts";
import { problem, useWords } from "../../words/index.ts";
import { AddFiles, Uploads } from "../files/AddFiles.tsx";
import { useUploads } from "../files/useUploads.ts";
import { stopAnswer } from "./functions.ts";
import { Copy, Markdown, Quoted, SourceLink } from "./Markdown.tsx";
import type { Part } from "./part.ts";
import { quoted, type Source } from "./sources.ts";
import { useAnswer } from "./useAnswer.ts";
import type { Turn } from "./view.ts";

interface ChatProps {
  id: string;
  saved: Turn[];
  models: { id: string; name: string }[];
  /** The model of this conversation. It has none before the first question. */
  model?: string | undefined;
  /** An answer ended: the list of conversations may have changed. */
  onEnd: () => void;
}

export function Chat({ id, saved, models, model, onEnd }: ChatProps) {
  const words = useWords();
  const t = words.chat;
  const { turns, failed, send, busy } = useAnswer(id, saved, onEnd);
  const { uploads, set, busy: reading, ...files } = useUploads();
  const [text, setText] = useState("");
  const [chosen, setChosen] = useState(model ?? models[0]!.id);
  const ready = useReady();
  useFollow();

  async function submit(event?: FormEvent) {
    event?.preventDefault();
    const question = text.trim();
    if (!question || busy || reading) return;
    const added = uploads.filter((u) => u.ready);
    setText("");
    set([]);
    // A question that was refused comes back with its files, so nobody has to do it twice.
    if (await send(question, chosen, added)) return;
    setText((now) => now || question);
    set(added);
  }
  /** Enter sends. Not while an input method, such as for Japanese, is choosing a word. */
  function keys(event: KeyboardEvent) {
    if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
    event.preventDefault();
    void submit();
  }

  // A later answer may quote what an earlier one found.
  const known = new Map(
    turns
      .flatMap((turn) => turn.parts.flatMap((p) => (p.type === "result" ? (p.sources ?? []) : [])))
      .map((s) => [s.n, s]),
  );
  return (
    <div className="chat">
      <h1 className={turns.length ? "sr" : undefined}>{turns[0]?.question.slice(0, 80) ?? t.empty}</h1>
      {turns.length ? (
        <ol className="turns">
          {turns.map((turn, i) => (
            <li key={turn.id} className="stack">
              <h2 className="sr">{t.you}</h2>
              <div className="question">
                {turn.question}
                {!!turn.files?.length && <p className="small muted">{turn.files.join(", ")}</p>}
              </div>
              <h2 className="sr">{t.answer}</h2>
              <Answer
                turn={turn}
                known={known}
                again={i === turns.length - 1 && !busy ? () => void send(turn.question, chosen) : undefined}
              />
            </li>
          ))}
        </ol>
      ) : (
        <p className="muted">{t.hint}</p>
      )}
      <form className="ask stack" method="post" onSubmit={(event) => void submit(event)}>
        {failed && (
          <p className="notice danger" role="alert">
            {problem(words, failed)}
          </p>
        )}
        <label className="sr" htmlFor="question">
          {t.label}
        </label>
        <textarea
          id="question"
          name="question"
          className="input"
          rows={2}
          maxLength={50_000}
          placeholder={t.label}
          enterKeyHint="send"
          value={text}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={keys}
        />
        <Uploads uploads={uploads} leaveOut={files.leaveOut} />
        <div className="cluster between">
          <AddFiles add={files.add} />
          {models.length > 1 && !turns.length ? (
            <label className="cluster small">
              {t.model}
              <select className="input" value={chosen} onChange={(event) => setChosen(event.target.value)}>
                {models.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <span className="small muted">{models.find((m) => m.id === chosen)?.name}</span>
          )}
          {busy ? (
            <button type="button" className="button" onClick={() => void stopAnswer({ data: turns.at(-1)!.id })}>
              {t.stop}
            </button>
          ) : (
            <button className="button main" disabled={!ready || reading || !text.trim()}>
              {t.send}
            </button>
          )}
        </div>
        {/* Read aloud once, instead of every word as it comes. */}
        <p className="sr" role="status">
          {busy ? t.writing : turns.length ? t.ready : ""}
        </p>
      </form>
    </div>
  );
}

interface AnswerProps {
  turn: Turn;
  known: Map<number, Source>;
  again?: (() => void) | undefined;
}

function Answer({ turn: { parts, status }, known, again }: AnswerProps) {
  const words = useWords();
  const t = words.chat;
  const done = new Map(parts.flatMap((p) => (p.type === "result" ? [[p.id, p] as const] : [])));
  const working = status === "working";
  const last = parts.at(-1);
  const text = parts.flatMap((p) => (p.type === "text" ? [p.text] : [])).join("\n\n");
  const sources = quoted(text, known);
  return (
    <div className="answer stack" aria-busy={working}>
      <Quoted value={sources}>
        {parts.map((part, i) =>
          part.type === "text" ? <Markdown key={i} text={part.text} /> : <Step key={i} part={part} done={done} />,
        )}
      </Quoted>
      {working && last?.type !== "text" && <p className="muted pending">{t.thinking}</p>}
      {status === "stopped" && <p className="small muted">{t.stopped}</p>}
      {status !== "stopped" && status !== "done" && !working && <p className="notice">{problem(words, status)}</p>}
      {!working && sources.length > 0 && (
        <div className="small sources">
          <h3>{t.sources}</h3>
          <ol>
            {sources.map((source) => (
              <li key={source.n}>
                <SourceLink source={source}>{t.place(source.title, source.page)}</SourceLink>
              </li>
            ))}
          </ol>
        </div>
      )}
      {!working && (
        <div className="cluster">
          {text && <Copy text={text} label={t.copy} done={t.copied} />}
          {again && status !== "done" && (
            <button type="button" className="button quiet small" onClick={again}>
              {t.tryAgain}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/** What a tool did, in one line. */
function Step({ part, done }: { part: Part; done: Map<string, Part & { type: "result" }> }) {
  const t = useWords().chat;
  if (part.type !== "tool") return null;
  const result = done.get(part.id);
  const state = result ? (result.ok ? "success" : "danger") : "";
  // A tool that reads a file by its number says which one it was.
  const about = part.about || [...new Set(result?.sources?.map((s) => s.title))].join(", ");
  return (
    <p className="step small">
      <span className={`badge ${state}`}>{t.tools[part.name] ?? part.name}</span> {about}
    </p>
  );
}

/** Keeps the end of the answer in view, unless the reader scrolled up. */
function useFollow() {
  const near = useRef(true);
  useEffect(() => {
    const look = () => (near.current = innerHeight + scrollY > document.documentElement.scrollHeight - 160);
    addEventListener("scroll", look, { passive: true });
    return () => removeEventListener("scroll", look);
  }, []);
  useEffect(() => {
    if (near.current) scrollTo({ top: document.documentElement.scrollHeight, behavior: "instant" });
  });
}
