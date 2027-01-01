import { Link, useRouter } from "@tanstack/react-router";
import { memo, useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { Copy } from "../../lib/Copy.tsx";
import { useReady } from "../../lib/ready.ts";
import { problem, useWords } from "../../words/index.ts";
import { MadeCard } from "../artifacts/View.tsx";
import { AddFiles, Uploads } from "../files/AddFiles.tsx";
import { useUploads } from "../files/useUploads.ts";
import { ReadAloud } from "../voice/ReadAloud.tsx";
import { useVoice } from "../voice/useVoice.ts";
import { Voice } from "../voice/Voice.tsx";
import { Feedback } from "../feedback/Feedback.tsx";
import { writeMemory } from "../memory/functions.ts";
import { Approval } from "../runs/Approval.tsx";
import { Helpers } from "../team/Tasks.tsx";
import { sayMore, stopAnswer } from "./functions.ts";
import { Markdown, Quoted, SourceLink } from "./Markdown.tsx";
import type { Part } from "./part.ts";
import { quoted, type Source } from "./sources.ts";
import { useAnswer } from "./useAnswer.ts";
import { toEnd, useFollow } from "./useFollow.ts";
import { useTyped } from "./useTyped.ts";
import type { Turn } from "./view.ts";

interface ChatProps {
  id: string;
  saved: Turn[];
  /** What the person thinks of these answers, by run. */
  opinions: Record<string, boolean>;
  models: { id: string; name: string }[];
  /** The model of this conversation. It has none before the first question. */
  model?: string | undefined;
  /** Something here can write down what people say. */
  voice: boolean;
  /** A service reads answers aloud. Without one the device does. */
  speech: boolean;
  /** An answer ended: the list of conversations may have changed. */
  onEnd: () => void;
}

export function Chat({ id, saved, opinions, models, model, voice: hears, speech, onEnd }: ChatProps) {
  const words = useWords();
  const t = words.chat;
  const { turns, failed, send, begun, goOn, busy } = useAnswer(id, saved, onEnd);
  const { uploads, set, busy: reading, ...files } = useUploads();
  const [chosen, setChosen] = useState(model ?? models[0]!.id);
  const box = useRef<HTMLTextAreaElement>(null);
  const [text, setText] = useTyped(box);
  // The words go into the box instead of straight to the model: a name that was heard wrong is easy to correct there.
  const voice = useVoice(useRouter().options.context.locale, (heard) => {
    setText((typed) => (typed.trim() ? `${typed.trimEnd()} ${heard}` : heard));
    box.current?.focus();
  });
  const [added, setAdded] = useState<{ run: string; text: string; taken?: boolean }[]>([]);
  /** How often stop was pressed. Words that were on their way by then are not sent. */
  const stops = useRef(0);
  const now = turns.at(-1);
  /** Said in between. The assistant reads it before its next step, and until then only this page knows it. */
  const notRead = added.filter(
    ({ run, text: mine }) => run === now?.id && !now.parts.some((part) => part.type === "said" && part.text === mine),
  );
  const unread = busy ? notRead : [];
  const waiting = now?.status === "waiting";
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
  // The answer ended early and nobody will read these any more, so the person gets them back.
  const back = busy || waiting ? "" : notRead.flatMap((one) => (one.taken ? [one.text] : [])).join("\n");
  useEffect(() => {
    if (!back) return;
    /* oxlint-disable react-hooks/set-state-in-effect -- the end of an answer comes from outside */
    setText((typed) => [back, typed].filter(Boolean).join("\n"));
    setAdded([]);
    /* oxlint-enable react-hooks/set-state-in-effect */
  }, [back, setText]);

  async function submit(event?: FormEvent) {
    event?.preventDefault();
    const question = text.trim();
    if (!question || reading || listening) return;
    const attached = uploads.filter((u) => u.ready);
    // Who asks from further up wants to see the answer.
    follow();
    setText("");
    // While it works, the words join the answer that is being made. Unless that has just ended.
    if (busy && !attached.length) {
      const more = { run: now!.id, text: question };
      setAdded((all) => [...all, more]);
      // Nothing can be added to a question that is still on its way.
      const before = stops.current;
      await begun.current;
      if (stops.current !== before) return;
      if (await sayMore({ data: more }).catch(() => false)) {
        setAdded((all) => all.map((one) => (one === more ? { ...one, taken: true } : one)));
        return;
      }
      if (stops.current !== before) return;
      setAdded((all) => all.filter((one) => one !== more));
    }
    set([]);
    // A question that was refused comes back with its files, so nobody has to do it twice.
    if (await send(question, chosen, attached)) return;
    setText((typed) => typed || question);
    set(attached);
  }
  function stop() {
    stops.current++;
    // Nobody reads these any more, so the person gets them back.
    setText((typed) => [...unread.map((one) => one.text), typed].filter(Boolean).join("\n"));
    setAdded([]);
    void begun.current.then(() => stopAnswer({ data: now!.id }));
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
                speech={speech}
                turn={turn}
                opinion={opinions[turn.id]}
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
      {unread.map((one, i) => (
        <p key={i} className="question muted">
          <span className="sr">{t.said}: </span>
          {one.text}
        </p>
      ))}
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
            <button key="stop" type="button" className="button" onClick={stop}>
              {t.stop}
            </button>
          ) : (
            // A button of its own. Stop puts words back into the box, and as the same button it would send them.
            <button key="send" className="button main" disabled={!ready || reading || listening || !text.trim()}>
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
  opinion: boolean | undefined;
  speech: boolean;
  known: Map<number, Source>;
  goOn: (id: string) => Promise<void>;
  again?: (() => void) | undefined;
}

const remember = (text: string) => writeMemory({ data: { text } });

/** Kept as it is while another answer grows. Reading a long conversation again with every word would be slow. */
const Answer = memo(({ turn: { id, parts, status }, opinion, speech, known, goOn, again }: AnswerProps) => {
  const words = useWords();
  const t = words.chat;
  const done = new Map(parts.flatMap((p) => (p.type === "result" ? [[p.id, p] as const] : [])));
  // Its helpers are at work, so the answer is still being made.
  const working = status === "working" || status === "away";
  const last = parts.at(-1);
  const text = parts.flatMap((p) => (p.type === "text" ? [p.text] : [])).join("\n\n");
  const sources = quoted(text, known);
  const buttons = (
    <>
      {text && <Copy text={text} label={t.copy} done={t.copied} />}
      {text && <ReadAloud service={speech} />}
      <Link className="button quiet small" to="/assistant/runs/$id" params={{ id }}>
        {t.details}
      </Link>
      {again && status !== "done" && status !== "waiting" && (
        <button type="button" className="button quiet small" onClick={again}>
          {t.tryAgain}
        </button>
      )}
    </>
  );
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
            <Step key={i} run={id} part={part} done={done} />
          ),
        )}
      </Quoted>
      {status === "working" && last?.type !== "text" && <p className="muted pending">{t.thinking}</p>}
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
      {!working &&
        (text && status !== "waiting" ? (
          <Feedback run={id} given={opinion} remember={remember}>
            {buttons}
          </Feedback>
        ) : (
          <div className="cluster">{buttons}</div>
        ))}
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
function Step({ run, part, done }: { run: string; part: Part; done: Map<string, Part & { type: "result" }> }) {
  const t = useWords().chat;
  if (part.type !== "tool") return null;
  const result = done.get(part.id);
  const state = result ? (result.ok ? "success" : "danger") : "";
  // A tool that reads a file by its number says which one it was.
  const about = part.about || [...new Set(result?.sources?.map((s) => s.title))].join(", ");
  // What the app told the assistant at the beginning has no helpers.
  if (part.name === "ask_team" && !part.id.startsWith("given-"))
    return <Helpers run={run} call={part.id} over={!!result} />;
  if (result?.made) return <MadeCard made={result.made} />;
  return (
    <p className="step small">
      <span className={`badge ${state}`}>{t.tools[part.name] ?? part.name}</span> {about}
      {result?.why && <span className="muted"> {t[result.why]}</span>}
    </p>
  );
}
