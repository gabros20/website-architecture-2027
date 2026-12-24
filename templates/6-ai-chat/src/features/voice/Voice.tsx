import { useReady } from "../../lib/ready.ts";
import { useWords } from "../../words/index.ts";
import type { useVoice } from "./useVoice.ts";

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

/** The button that listens. The same one ends it, so the keyboard stays where it is, and a second one forgets it all. */
export function Voice({ state, seconds, start, cancel, done }: ReturnType<typeof useVoice>) {
  const t = useWords().chat;
  const on = state === "on";
  const waits = state === "asking" || state === "writing";
  return (
    <>
      <button
        type="button"
        className={`button ${on ? "recording" : ""}`}
        disabled={!useReady()}
        aria-disabled={waits}
        onClick={() => (on ? done() : !waits && void start())}
      >
        {on ? t.spoken : state === "writing" ? t.writingDown : t.speak}
        {on && <span aria-hidden="true">{clock(seconds)}</span>}
      </button>
      {on && (
        <button type="button" className="button quiet" onClick={cancel}>
          {t.forget}
        </button>
      )}
    </>
  );
}
