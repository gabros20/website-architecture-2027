import { useRouter } from "@tanstack/react-router";
import { memo, useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { useReady } from "../../lib/ready.ts";
import { problem, useWords } from "../../words/index.ts";
import { AddFiles, Uploads } from "../files/AddFiles.tsx";
import { useUploads } from "../files/useUploads.ts";
import { useVoice } from "../voice/useVoice.ts";
import { Voice } from "../voice/Voice.tsx";
import { Approval } from "../runs/Approval.tsx";
import { sayMore, stopAnswer } from "./functions.ts";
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
  /** Something here can write down what people say. */
  voice: boolean;
  /** An answer ended: the list of conversations may have changed. */
  onEnd: () => void;
}

export function Chat({ id, saved, models, model, voice: hears, onEnd }: ChatProps) {
  const words = useWords();
  const t = words.chat;
  const { turns, failed, send, goOn, busy } = useAnswer(id, saved, onEnd);
  const { uploads, set, busy: reading, ...files } = useUploads();
  const [text, setText] = useState("");
  const [chosen, setChosen] = useState(model ?? models[0]!.id);
  const box = useRef<HTMLTextAreaElement>(null);
  // The words go into the box instead of straight to the model: a name that was heard wrong is easy to correct there.
  const voice = useVoice(useRouter().options.context.locale, (heard) => {
    setText((now) => (now.trim() ? `${now.trimEnd()} ${heard}` : heard));
    box.current?.focus();
  });
  const waiting = turns.at(-1)?.status === "waiting";
  const listening = voice.state !== "off";
  const ready = useReady();
  const said =
    voice.state === "on"
      ? t.listening
      : voice.state === "writing"
        ? t.writingDown
        : busy
          ? t.writing
          : waiting
            ? t.waiting
            : turns.length && !listening
              ? t.ready
              : "";
  const { away, follow } = useFollow();

  async function submit(event?: FormEvent) {
    event?.preventDefault();
    const question = text.trim();
    if (!question || reading || listening) return;
    const added = uploads.filter((u) => u.ready);
    // Who asks from further up wants to see the answer.
    follow();
    setText("");
    // While it works, the words join the answer that is being made. Unless that has just ended.
    if (
      busy &&
      !added.length &&
      (await sayMore({ data: { run: turns.at(-1)!.id, text: question } }).catch(() => false))
    )
      return;
    set([]);
    // A question that was refused comes back with its files, so nobody has to do it twice.
    if (await send(question, chosen, added)) return;
    setText((now) => now || question);
    set(added);
  }
  /** Enter sends, except on a phone, where it is the only way to a new line. Not while an input method, such as for Japanese, is choosing a word. */
  function keys(event: KeyboardEvent) {
    if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
    if (matchMedia("(hover: none) and (pointer: coarse)").matches) return;
    event.preventDefault();
    void submit();
  }

  const known = useKnown(turns);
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
                goOn={goOn}
                again={i === turns.length - 1 && !busy ? () => void send(turn.question, chosen) : undefined}
              />
            </li>
          ))}
        </ol>
      ) : (
        <p className="muted">{t.hint}</p>
      )}
      <form className="ask stack" method="post" onSubmit={(event) => void submit(event)}>
        {away && turns.length > 0 && (
          <button type="button" className="button small to-end" onClick={toEnd}>
            {t.toEnd}
          </button>
        )}
        {(failed ?? voice.failed) && (
          <p className="notice danger" role="alert">
            {problem(words, failed ?? voice.failed)}
          </p>
        )}
        <label className="sr" htmlFor="question">
          {t.label}
        </label>
        <textarea
          ref={box}
          id="question"
          name="question"
          className="input"
          rows={2}
          maxLength={50_000}
          placeholder={busy ? t.more : t.label}
          value={text}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={keys}
        />
        <Uploads uploads={uploads} leaveOut={files.leaveOut} />
        <div className="cluster between">
          <div className="cluster">
            <AddFiles add={files.add} />
            {hears && <Voice {...voice} />}
          </div>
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
          {busy && !text.trim() ? (
            <button type="button" className="button" onClick={() => void stopAnswer({ data: turns.at(-1)!.id })}>
              {t.stop}
            </button>
          ) : (
            <button className="button main" disabled={!ready || reading || listening || !text.trim()}>
              {t.send}
            </button>
          )}
        </div>
        {/* Read aloud once, instead of every word as it comes. */}
        <p className="sr" role="status">
          {said}
        </p>
      </form>
    </div>
  );
}

interface AnswerProps {
  turn: Turn;
  known: Map<number, Source>;
  goOn: (id: string) => Promise<void>;
  again?: (() => void) | undefined;
}

/** Kept as it is while another answer grows. Reading a long conversation again with every word would be slow. */
const Answer = memo(({ turn: { id, parts, status }, known, goOn, again }: AnswerProps) => {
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
          part.type === "text" ? (
            <Markdown key={i} text={part.text} />
          ) : part.type === "said" ? (
            <p key={i} className="question">
              <span className="sr">{t.said}: </span>
              {part.text}
            </p>
          ) : part.type === "ask" ? (
            (working || status === "waiting") &&
            !done.has(part.id) && <Approval key={part.id} run={id} part={part} goOn={() => void goOn(id)} />
          ) : (
            <Step key={i} part={part} done={done} />
          ),
        )}
      </Quoted>
      {working && last?.type !== "text" && <p className="muted pending">{t.thinking}</p>}
      {status === "stopped" && <p className="small muted">{t.stopped}</p>}
      {!["stopped", "done", "waiting", "working"].includes(status) && (
        <p className="notice">{problem(words, status)}</p>
      )}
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
          {again && status !== "done" && status !== "waiting" && (
            <button type="button" className="button quiet small" onClick={again}>
              {t.tryAgain}
            </button>
          )}
        </div>
      )}
    </div>
  );
});

/** Every source of the conversation by its number. A later answer may quote what an earlier one found. */
function useKnown(turns: Turn[]) {
  const found = turns.flatMap((turn) => turn.parts.flatMap((p) => (p.type === "result" ? (p.sources ?? []) : [])));
  // The same sources give the same map, so the answers above don't change with every word below.
  const key = JSON.stringify(found);
  return useMemo(() => new Map((JSON.parse(key) as Source[]).map((s) => [s.n, s])), [key]);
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
      {result?.why && <span className="muted"> {t[result.why]}</span>}
    </p>
  );
}

const toEnd = () => scrollTo({ top: document.documentElement.scrollHeight, behavior: "instant" });

/** Keeps the end of the answer in view, unless the reader scrolled up. Then there is a button that goes back. */
function useFollow() {
  const near = useRef(true);
  const place = useRef(0);
  const [away, setAway] = useState(false);
  useEffect(() => {
    const look = () => {
      place.current = scrollY;
      near.current = innerHeight + scrollY > document.documentElement.scrollHeight - 160;
      setAway(!near.current);
    };
    addEventListener("scroll", look, { passive: true });
    return () => removeEventListener("scroll", look);
  }, []);
  useEffect(() => {
    // The browser reports scrolling a moment later. A word that comes in between must not pull the reader back.
    if (near.current && scrollY >= place.current) toEnd();
    place.current = scrollY;
  });
  return { away, follow: () => (near.current = true) };
}
