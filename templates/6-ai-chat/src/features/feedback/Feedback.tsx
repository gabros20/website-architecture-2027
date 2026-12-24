import { useId, useState, type ReactNode } from "react";
import { useReady } from "../../lib/ready.ts";
import { problem, useWords } from "../../words/index.ts";
import { rateAnswer } from "./functions.ts";

interface FeedbackProps {
  run: string;
  /** What the person said before. */
  given: boolean | undefined;
  /** Keeps what was wrong for later conversations. Without it nobody is asked. */
  remember?: (text: string) => Promise<unknown>;
  /** The other buttons below an answer. */
  children: ReactNode;
}

/** What just appeared goes on from where the person was, and is read aloud. */
const focus = (here: HTMLElement | null) => here?.focus();

/** Was this right? If not, what was wrong, and what would have been right. */
export function Feedback({ run, given, remember, children }: FeedbackProps) {
  const words = useWords();
  const t = words.feedback;
  const id = useId();
  const off = !useReady();
  const [good, setGood] = useState(given);
  const [open, setOpen] = useState(false);
  const [thanks, setThanks] = useState(false);
  const [failed, setFailed] = useState<unknown>(null);

  /** The button shows at once what was pressed, and goes back when it couldn't be saved. */
  async function say(now: boolean | undefined, more?: { reason: string; better: string }) {
    const before = good;
    setGood(now);
    setFailed(null);
    try {
      await rateAnswer({ data: { run, opinion: now === undefined ? undefined : { good: now, ...more } } });
      return true;
    } catch (error) {
      setGood(before);
      setFailed(error);
      return false;
    }
  }
  async function press(now: boolean) {
    const next = good === now ? undefined : now;
    setThanks(false);
    setOpen(next === false);
    await say(next);
  }
  async function send(form: HTMLFormElement) {
    const data = new FormData(form);
    const [reason, better] = ["reason", "better"].map((name) => (data.get(name) as string).trim());
    if (!(await say(false, { reason: reason!, better: better! }))) return;
    try {
      if (data.has("remember") && reason) await remember?.(reason);
      setOpen(false);
      setThanks(true);
    } catch (error) {
      setFailed(error);
    }
  }
  return (
    <>
      <div className="cluster">
        {children}
        {[true, false].map((which) => (
          <button
            key={String(which)}
            type="button"
            className="button quiet small"
            aria-pressed={good === which}
            disabled={off}
            onClick={() => void press(which)}
          >
            {which ? t.good : t.bad}
          </button>
        ))}
        {thanks && (
          <span ref={focus} className="small muted" tabIndex={-1}>
            {t.thanks}
          </span>
        )}
      </div>
      {!!failed && (
        <p className="notice danger" role="alert">
          {problem(words, failed)}
        </p>
      )}
      {open && (
        <form
          className="card stack"
          method="post"
          onSubmit={(event) => {
            event.preventDefault();
            void send(event.currentTarget);
          }}
        >
          <div className="field">
            <label htmlFor={`${id}reason`}>{t.reason}</label>
            <input ref={focus} id={`${id}reason`} className="input" name="reason" maxLength={500} autoComplete="off" />
          </div>
          {remember && (
            <label className="cluster small">
              <input type="checkbox" name="remember" />
              {t.remember}
            </label>
          )}
          <div className="field">
            <label htmlFor={`${id}better`}>{t.better}</label>
            <textarea id={`${id}better`} className="input" name="better" rows={4} maxLength={10_000} />
          </div>
          <p className="small muted">{t.read}</p>
          <p className="cluster">
            <button className="button main" disabled={off}>
              {t.send}
            </button>
            <button type="button" className="button quiet" onClick={() => setOpen(false)}>
              {t.close}
            </button>
          </p>
        </form>
      )}
    </>
  );
}
