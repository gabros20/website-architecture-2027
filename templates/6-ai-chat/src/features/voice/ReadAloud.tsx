import { useReady } from "../../lib/ready.ts";
import { useLanguage } from "../../words/client.tsx";
import { problem, useWords } from "../../words/index.ts";
import { useSpeech } from "./useSpeech.ts";

/** Reads the answer aloud that it stands in, and stops again. */
export function ReadAloud({ service }: { service: boolean }) {
  const words = useWords();
  const t = words.chat;
  const { state, failed, start, stop } = useSpeech(useLanguage().locale, service);
  const ready = useReady();
  if (ready && !service && !("speechSynthesis" in window)) return null;
  return (
    <>
      <button
        type="button"
        className="button quiet small"
        disabled={!ready}
        onClick={(event) => (state === "off" ? start(event.currentTarget.closest(".answer")!) : stop())}
      >
        {state === "off" ? t.readAloud : t.beQuiet}
      </button>
      {!!failed && (
        <span className="small" role="alert">
          {problem(words, failed)}
        </span>
      )}
    </>
  );
}
