import { useEffect, useRef, useState } from "react";
import { Expected } from "../../lib/expected.ts";
import type { Locale, Problem } from "../../words/index.ts";
import { PIECE } from "./limits.ts";
import { cutUp, languageOf, textsIn } from "./pieces.ts";

type State = "off" | "loading" | "on";

/** The one that reads now. Two voices at once would be noise. */
let reads: AbortController | undefined;
function taking(over: AbortController) {
  reads?.abort();
  reads = over;
  return over;
}

/** A tenth of a second of silence. Safari only lets a sound play that began with a click, so this one begins at once. */
const SILENCE = `data:audio/wav;base64,UklGRkMDAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YR8DAACA${"gICA".repeat(266)}`;

async function fetchSound(text: string, signal: AbortSignal) {
  const response = await fetch("/api/speech", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text }),
    signal,
  }).catch((error: unknown) => {
    throw signal.aborted ? error : new Expected("offline");
  });
  if (response.ok) return URL.createObjectURL(await response.blob());
  const { code = "speechDown" } = (await response.json().catch(() => ({}))) as { code?: Problem };
  throw new Expected(code);
}

/** Reads an answer aloud: with a service when there is one, otherwise with the voices of the device. */
export function useSpeech(page: Locale, service: boolean) {
  const [state, setState] = useState<State>("off");
  const [failed, setFailed] = useState<unknown>();
  // What was paid for once can be heard again.
  const kept = useRef(new Map<string, Promise<string>>());
  const mine = useRef<AbortController>(undefined);

  const stop = () => mine.current?.abort();
  useEffect(() => {
    const sounds = kept.current;
    return () => {
      mine.current?.abort();
      for (const sound of sounds.values()) void sound.then((url) => URL.revokeObjectURL(url)).catch(() => {});
      sounds.clear();
    };
  }, []);

  function start(answer: Element) {
    const going = taking(new AbortController());
    mine.current = going;
    const { signal } = going;
    setFailed(undefined);
    setState("loading");
    const texts = textsIn(answer);
    const work = service ? withService(texts, signal) : withDevice(texts, signal);
    void work
      .catch((error: unknown) => {
        if (!signal.aborted) setFailed(error);
      })
      .finally(() => {
        if (mine.current === going) setState("off");
      });
  }

  async function withService(texts: string[], signal: AbortSignal) {
    const player = new Audio(SILENCE);
    signal.addEventListener("abort", () => player.pause());
    void player.play().catch(() => {});
    // Short lines together, so a list isn't twenty requests. The first piece stays short and is there soon.
    const pieces = cutUp(texts.map((text) => (/[.!?…:;,]$/.test(text) ? text : `${text}.`)).join(" "), PIECE);
    const [first = "", ...rest] = pieces;
    const all = [...cutUp(first, PIECE / 3), ...rest];
    const load = (text: string | undefined) => {
      if (!text) return undefined;
      const sound = kept.current.get(text) ?? fetchSound(text, signal);
      kept.current.set(text, sound);
      // One that failed is asked for again next time.
      sound.catch(() => kept.current.delete(text));
      return sound;
    };
    for (const [i, text] of all.entries()) {
      const now = load(text)!;
      void load(all[i + 1]);
      player.src = await now;
      signal.throwIfAborted();
      await new Promise<void>((done, fail) => {
        const once = { once: true };
        player.addEventListener("ended", () => done(), once);
        player.addEventListener("error", () => fail(new Expected("speechDown")), once);
        signal.addEventListener("abort", () => done(), once);
        player.play().then(() => setState("on"), fail);
      });
      signal.throwIfAborted();
    }
  }

  async function withDevice(texts: string[], signal: AbortSignal) {
    speechSynthesis.cancel();
    signal.addEventListener("abort", () => speechSynthesis.cancel());
    const lang = languageOf(texts.join(" "), page);
    // Chrome goes silent in the middle of a piece that takes longer than about 15 seconds.
    const pieces = texts.flatMap((text) => cutUp(text, 200));
    await Promise.all(
      pieces.map(
        (text) =>
          new Promise<void>((done, fail) => {
            const line = new SpeechSynthesisUtterance(text);
            line.lang = lang;
            line.addEventListener("start", () => setState("on"));
            line.addEventListener("end", () => done());
            line.addEventListener("error", () => fail(new Expected("speechDown")));
            speechSynthesis.speak(line);
          }),
      ),
    );
  }

  return { state, failed, start, stop };
}
